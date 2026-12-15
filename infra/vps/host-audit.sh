#!/usr/bin/env bash
# Monthly host audit (docs/security-wiki.md step 25): Lynis (CIS-style Ubuntu host checks) + docker-bench-security (CIS Docker daemon/runtime).
# Run as root on the VPS:
#   host-audit.sh enable   once: installs lynis + git, clones docker-bench at a pinned tag, writes /etc/cron.d/carsua-host-audit (1st of the month, 05:40)
#   host-audit.sh run      the audit itself (what cron calls): reports -> /opt/carsua/audit/<stamp>/, diff of the Hardening Index vs the previous run
#   host-audit.sh status   last runs and index history
# Reports are never uploaded: they list open ports, services and weak settings. Keep them on the box (mode 700).
# Config (optional): /opt/carsua/env/audit.env -> HC_PING_AUDIT (healthchecks.io ping URL; period 35 days, grace 2 days), created by hand, never in CI.
# A run never fails because of findings (Lynis exits 0 on warnings); it fails only when a tool cannot run, which pings /fail.
set -euo pipefail

cmd="${1:-run}"
[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }

AUDIT_DIR=/opt/carsua/audit
BENCH_DIR=/opt/carsua/audit/docker-bench-security
# Pinned (never a branch): bump by hand after reading the release notes.
BENCH_TAG=v1.6.0
HISTORY="$AUDIT_DIR/index-history.csv"
SELF=/opt/carsua/compose/host-audit.sh

case "$cmd" in
  enable)
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends lynis git
    install -d -m 700 "$AUDIT_DIR"
    if [ ! -d "$BENCH_DIR/.git" ]; then
      git clone --depth 1 --branch "$BENCH_TAG" https://github.com/docker/docker-bench-security.git "$BENCH_DIR"
    fi
    # Runs as root from a deploy-writable path (rsynced by the api deploy), the same trust level as cf-firewall.sh.
    echo "0 5 1 * * root /usr/bin/flock -n /run/carsua-host-audit.lock bash $SELF run >> $AUDIT_DIR/audit.log 2>&1" > /etc/cron.d/carsua-host-audit
    chmod 644 /etc/cron.d/carsua-host-audit
    echo "enabled. Baseline now: bash $SELF run   (then record accepted waivers in docs/security-wiki.md)"
    ;;

  status)
    [ -r "$HISTORY" ] && cat "$HISTORY" || echo "no runs yet"
    find "$AUDIT_DIR" -mindepth 1 -maxdepth 1 -type d -name '2*T*Z' 2>/dev/null | sort | tail -n 5 || true
    ;;

  run)
    command -v lynis >/dev/null || { echo "lynis missing: run '$0 enable' first" >&2; exit 1; }
    [ -d "$BENCH_DIR" ] || { echo "docker-bench missing: run '$0 enable' first" >&2; exit 1; }

    HC_URL=""
    # shellcheck disable=SC1091
    [ ! -r /opt/carsua/env/audit.env ] || . /opt/carsua/env/audit.env
    HC_URL="${HC_PING_AUDIT:-}"
    ping() { [ -z "$HC_URL" ] || curl -fsS -m 10 --retry 3 "$HC_URL$1" >/dev/null 2>&1 || true; }
    trap 'ping /fail' ERR
    ping /start

    STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
    OUT="$AUDIT_DIR/$STAMP"
    install -d -m 700 "$AUDIT_DIR" "$OUT"

    # Previous run = newest stamped directory before this one (lexical = chronological).
    PREV="$(find "$AUDIT_DIR" -mindepth 1 -maxdepth 1 -type d -name '2*T*Z' ! -name "$STAMP" | sort | tail -n 1)"

    lynis audit system --quick --cronjob --no-colors \
      --logfile "$OUT/lynis.log" --report-file "$OUT/lynis-report.dat" > "$OUT/lynis.txt" 2>&1 || true
    (cd "$BENCH_DIR" && bash docker-bench-security.sh -l "$OUT/docker-bench.log" > "$OUT/docker-bench.txt" 2>&1) || true

    # Both tools must have produced their report, or the run is a failure (a silent empty report would look like "all clear").
    [ -s "$OUT/lynis-report.dat" ] || { echo "lynis produced no report" >&2; false; }
    [ -s "$OUT/docker-bench.log" ] || { echo "docker-bench produced no report" >&2; false; }

    idx() { grep -m1 '^hardening_index=' "$1/lynis-report.dat" 2>/dev/null | cut -d= -f2 || true; }
    warns() { grep -c '^warning\[\]=' "$1/lynis-report.dat" 2>/dev/null || true; }
    sugg() { grep -c '^suggestion\[\]=' "$1/lynis-report.dat" 2>/dev/null || true; }
    bench_warn() { grep -c '\[WARN\]' "$1/docker-bench.txt" 2>/dev/null || true; }

    NEW_IDX="$(idx "$OUT")"
    [ -n "$NEW_IDX" ] || { echo "no hardening_index in the lynis report" >&2; false; }
    echo "$STAMP,$NEW_IDX,$(warns "$OUT"),$(sugg "$OUT"),$(bench_warn "$OUT")" >> "$HISTORY"

    # SSH + fail2ban snapshot: key-only login, no root, and an active sshd jail. A weaker value is a regression.
    SSHD="$(sshd -T 2>/dev/null | grep -E '^(passwordauthentication|permitrootlogin|pubkeyauthentication) ' | sort || true)"
    F2B="$(fail2ban-client status sshd 2>&1 || true)"
    printf '%s\n%s\n' "$SSHD" "$F2B" > "$OUT/ssh-fail2ban.txt"

    # REGRESSION=1 when the index dropped or a finding appeared that the previous run did not have (">" lines of the diffs).
    REGRESSION=0
    grep -qx 'passwordauthentication no' <<< "$SSHD" || REGRESSION=1
    grep -qx 'permitrootlogin no' <<< "$SSHD" || REGRESSION=1
    grep -q 'Currently banned' <<< "$F2B" || REGRESSION=1
    {
      echo "SSH: $(tr '\n' ',' <<< "$SSHD" | sed 's/,$//'); fail2ban sshd: $(grep -E 'Currently banned|Total banned' <<< "$F2B" | sed 's/.*:[[:space:]]*//' | paste -sd/ -) (currently/total banned)"
      echo "Hardening Index: $NEW_IDX  (lynis warnings $(warns "$OUT"), suggestions $(sugg "$OUT"), docker-bench WARN $(bench_warn "$OUT"))"
      if [ -n "$PREV" ] && [ -r "$PREV/lynis-report.dat" ]; then
        OLD_IDX="$(idx "$PREV")"
        echo "vs $(basename "$PREV"): ${OLD_IDX:-?} -> $NEW_IDX ($((NEW_IDX - ${OLD_IDX:-$NEW_IDX})))"
        [ "$NEW_IDX" -ge "${OLD_IDX:-$NEW_IDX}" ] || REGRESSION=1
        # Changed findings only: test ids (and docker-bench check ids); "<" = resolved, ">" = new.
        LDIFF="$(diff <(grep -E '^(warning|suggestion)\[\]=' "$PREV/lynis-report.dat" | cut -d'|' -f1 | sort -u) \
                      <(grep -E '^(warning|suggestion)\[\]=' "$OUT/lynis-report.dat" | cut -d'|' -f1 | sort -u) | grep '^[<>]' || true)"
        BDIFF="$(diff <(grep -o '\[WARN\] [0-9.]* ' "$PREV/docker-bench.txt" | sort -u) \
                      <(grep -o '\[WARN\] [0-9.]* ' "$OUT/docker-bench.txt" | sort -u) | grep '^[<>]' || true)"
        echo "${LDIFF:-no lynis finding changes}"
        echo "${BDIFF:-no docker-bench finding changes}"
        ! grep -q '^>' <<< "$LDIFF"$'\n'"$BDIFF" || REGRESSION=1
      else
        echo "first run: this is the baseline (no previous report to diff)"
      fi
      [ "$REGRESSION" = 0 ] || echo "REGRESSION: the host got worse since the previous run, see the lines above"
    } > "$OUT/summary.txt"
    cat "$OUT/summary.txt"

    # Keep the last 12 reports (a year); the CSV history stays.
    find "$AUDIT_DIR" -mindepth 1 -maxdepth 1 -type d -name '2*T*Z' | sort | head -n -12 | xargs -r rm -rf

    if [ "$REGRESSION" = 1 ]; then
      # healthchecks.io stores the body of a /fail ping and includes it in the alert, so the summary reaches you without a login.
      trap - ERR
      [ -z "$HC_URL" ] || curl -fsS -m 10 --retry 3 --data-binary @"$OUT/summary.txt" "$HC_URL/fail" >/dev/null 2>&1 || true
    else
      ping ""
    fi
    ;;

  *)
    echo "usage: host-audit.sh enable|run|status" >&2
    exit 2
    ;;
esac
