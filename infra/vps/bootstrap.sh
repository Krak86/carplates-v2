#!/usr/bin/env bash
# One-time VPS setup. Run as root on a fresh Ubuntu 24.04:
#   scp infra/vps/bootstrap.sh root@<ip>:/root/ && ssh root@<ip> 'DEPLOY_PUBKEY="ssh-ed25519 AAAA… you" CI_PUBKEY="ssh-ed25519 AAAA… ci" bash /root/bootstrap.sh'
# DEPLOY_PUBKEY = your own key, CI_PUBKEY = the key GitHub Actions uses (generate a separate one: ssh-keygen -t ed25519 -f ci_key).
# Idempotent: safe to re-run. It locks root SSH login, so check `ssh deploy@<ip>` in a SECOND terminal before closing this session.
set -euo pipefail

: "${DEPLOY_PUBKEY:?set DEPLOY_PUBKEY}"
: "${CI_PUBKEY:?set CI_PUBKEY}"
[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends ca-certificates curl gnupg ufw ipset fail2ban unattended-upgrades rsync rclone auditd logrotate age btop

# --- Docker Engine + compose plugin (official repo) ---
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi

# --- deploy user (docker group = effectively root on this box; that is the trade for push-to-deploy) ---
id deploy >/dev/null 2>&1 || adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
# CI key: no forwarding / pty (restrict) plus a forced command that only lets through what the deploy workflows run.
# Your own DEPLOY_PUBKEY stays unrestricted.
cat > /usr/local/bin/carsua-ci-gate <<'GATE'
#!/bin/sh
# Forced command of the CI key. Allowlist = the remote commands in .github/workflows/*.
# Honest limit: `bash -s` runs the script on stdin, so a stolen CI key can still deploy arbitrary code; the gate removes
# interactive shells, port/agent forwarding and every other command shape.
case "$SSH_ORIGINAL_COMMAND" in
  "bash -s -- "*) exec sh -c "$SSH_ORIGINAL_COMMAND" ;;
  "rsync --server "*) exec sh -c "$SSH_ORIGINAL_COMMAND" ;;
  "umask 077; cat > /opt/carsua/env/certs/origin.pem" | "umask 077; cat > /opt/carsua/env/certs/origin.key" | "umask 077; cat > /opt/carsua/env/certs/cf-aop.pem")
    exec sh -c "$SSH_ORIGINAL_COMMAND" ;;
  ". /opt/carsua/compose/lib.sh && docker compose up -d postgres") exec bash -c "$SSH_ORIGINAL_COMMAND" ;;
esac
# push_env (infra/ci/lib.sh): atomic write of one env file directly inside /opt/carsua/env (no slash in the name, nothing else after it).
if printf '%s' "$SSH_ORIGINAL_COMMAND" | grep -Eq "^umask 077; cat > '/opt/carsua/env/[A-Za-z0-9._-]+\.new' && mv '/opt/carsua/env/[A-Za-z0-9._-]+\.new' '/opt/carsua/env/[A-Za-z0-9._-]+'$"; then
  exec sh -c "$SSH_ORIGINAL_COMMAND"
fi
echo "carsua-ci-gate: command not allowed" >&2; exit 126
GATE
chmod 755 /usr/local/bin/carsua-ci-gate
printf '%s\n%s\n' "$DEPLOY_PUBKEY" "restrict,command=\"/usr/local/bin/carsua-ci-gate\" $CI_PUBKEY" > /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

# --- SSH hardening ---
# 00- so it is read first: sshd keeps the first value, and a provider file (50-cloud-init.conf: PasswordAuthentication yes) would win over 99-.
rm -f /etc/ssh/sshd_config.d/99-carsua.conf
cat > /etc/ssh/sshd_config.d/00-carsua.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowUsers deploy
MaxAuthTries 3
LoginGraceTime 30
EOF
sshd -t && systemctl reload ssh

# --- firewall: SSH + web only. Docker publishes only Caddy's ports; DB/ALPR are on the internal network. ---
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 443/tcp
ufw --force enable
# Note: Docker-published ports bypass ufw, so the Cloudflare-only allowlist for 80/443 lives in iptables DOCKER-USER (cf-firewall.sh, delivered by the api deploy).
# Never add `ports:` to postgres/alpr. The boot unit, daily refresh cron and the flag are NOT created here (no script on the host yet):
# after the first deploy, as root, run ONCE `bash /opt/carsua/compose/cf-firewall.sh enable` (docs/deploy.md), then check a direct hit times out.

# Ubuntu defaults ban for 10 min after 5 tries; attackers rotate IPs, so ban longer and escalate repeat offenders (log noise only: password login is off).
install -d /etc/fail2ban/jail.d
cat > /etc/fail2ban/jail.d/carsua.conf <<'EOF'
[DEFAULT]
bantime = 1h
bantime.increment = true
bantime.maxtime = 1w
findtime = 1h
maxretry = 3
EOF
systemctl enable --now fail2ban
systemctl reload fail2ban || true
dpkg-reconfigure -f noninteractive unattended-upgrades
# Kernel patches need a reboot (Dirty Pipe class): reboot at 04:00 when an upgrade asks for it (containers come back via restart policy).
cat > /etc/apt/apt.conf.d/52carsua-unattended <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF

# --- Docker daemon: no-new-privileges, live-restore, no default-bridge icc (compose uses its own networks), log rotation ---
# dockerd restarts only when the file changed (the first switch restarts running containers once).
install -d /etc/docker
cat > /etc/docker/daemon.json.new <<'EOF'
{
  "no-new-privileges": true,
  "live-restore": true,
  "icc": false,
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "5" }
}
EOF
if ! cmp -s /etc/docker/daemon.json.new /etc/docker/daemon.json 2>/dev/null; then
  mv /etc/docker/daemon.json.new /etc/docker/daemon.json
  systemctl restart docker
else
  rm -f /etc/docker/daemon.json.new
fi

# --- auditd: identity files, sshd config, deploy keys, cron, docker ---
cat > /etc/audit/rules.d/carsua.rules <<'EOF'
-w /etc/passwd -p wa -k identity
-w /etc/shadow -p wa -k identity
-w /etc/sudoers -p wa -k identity
-w /etc/sudoers.d -p wa -k identity
-w /etc/ssh/sshd_config -p wa -k sshd
-w /etc/ssh/sshd_config.d -p wa -k sshd
-w /home/deploy/.ssh -p wa -k deploy-ssh
-w /etc/cron.d -p wa -k cron
-w /etc/docker -p wa -k docker
EOF
systemctl enable --now auditd
augenrules --load >/dev/null || true

# --- logrotate for the job logs the cron jobs append to ---
cat > /etc/logrotate.d/carsua <<'EOF'
/opt/carsua/backups/backup.log /opt/carsua/compose/cf-firewall.log /var/log/cf-firewall.log /opt/carsua/audit/audit.log {
  weekly
  rotate 8
  compress
  missingok
  notifempty
  copytruncate
}
EOF

# --- swap (the ingest index rebuild can spike memory) ---
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
sysctl -w vm.swappiness=10 >/dev/null
echo 'vm.swappiness=10' > /etc/sysctl.d/99-carsua.conf

# --- app tree (see PLAN.md "Deploy" / docs/deploy.md for what each folder is) ---
install -d -o deploy -g deploy /opt/carsua /opt/carsua/{compose,env,web,backups,archive,ingest-data,ingest-cache}
install -d -o deploy -g deploy -m 700 /opt/carsua/env/certs
install -d -o deploy -g deploy /opt/carsua/compose/flags /opt/carsua/web/releases
# nightly off-box backup (script + credentials are delivered by the api deploy; until then the job just fails harmlessly)
cat > /etc/cron.d/carsua-backup <<'EOF'
30 3 * * * deploy bash /opt/carsua/compose/backup.sh nightly >> /opt/carsua/backups/backup.log 2>&1
50 3 * * * deploy bash /opt/carsua/compose/backup.sh logs >> /opt/carsua/backups/backup.log 2>&1
EOF
chmod 644 /etc/cron.d/carsua-backup
# monthly host audit (lynis + docker-bench, wiki step 25): host-audit.sh arrives with the api deploy, so as with cf-firewall.sh run
# ONCE after the first deploy, as root: `bash /opt/carsua/compose/host-audit.sh enable`, then `run` for the baseline.
# scheduled ingest jobs: the ingest deploy installs infra/vps/ingest.cron as the deploy user's crontab (no root needed)
# pgdata is owned by the postgres container's uid (set on first start); leave it root-owned.
install -d /opt/carsua/pgdata

echo
echo "Done. Next: in a NEW terminal run  ssh deploy@$(hostname -I | awk '{print $1}')  — only then close this session."
