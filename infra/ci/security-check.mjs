// Local equivalent of .github/workflows/security.yml (wiki step 23): `pnpm security:check`.
// Needs Docker. Scanner versions mirror the workflow env block; bump them together.
// Opengrep and CodeQL run in CI only (no official image / needs the CodeQL CLI).
import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdtempSync, openSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const GITLEAKS = 'ghcr.io/gitleaks/gitleaks:v8.30.1'
const TRIVY = 'aquasec/trivy:0.76.2'
const OSV = 'ghcr.io/google/osv-scanner:v2.7.1'

const repo = process.cwd()
const mount = ['-v', `${repo}:/repo:ro`, '-w', '/repo']
const docker = (image, args) => ['docker', ['run', '--rm', ...mount, image, ...args]]

const trivyChecks = [
  [
    'trivy fs',
    [
      'fs',
      '--scanners',
      'vuln,secret',
      '--severity',
      'HIGH,CRITICAL',
      '--ignore-unfixed',
      '--exit-code',
      '1',
      '--ignorefile',
      '.trivyignore.yaml',
      '--skip-dirs',
      '**/node_modules',
      '--skip-dirs',
      '.claude',
      '.'
    ]
  ],
  [
    'trivy config',
    ['config', '--severity', 'HIGH,CRITICAL', '--exit-code', '1', '--ignorefile', '.trivyignore.yaml', '.']
  ]
]

const checks = [
  ['gitleaks (full history)', ...docker(GITLEAKS, ['git', '--redact', '--no-banner', '--exit-code', '1', '.'])],
  ['pnpm audit', 'pnpm', ['audit', '--audit-level=high']]
]

const failed = []

// osv-scanner has no severity flag: capture its JSON and apply the shared baseline (CVSS >= 7.0) in osv-gate.mjs.
console.log('\n=== osv-scanner ===')
const [, osvArgs] = docker(OSV, [
  'scan',
  'source',
  '-L',
  'pnpm-lock.yaml',
  '-L',
  'services/alpr/requirements.txt',
  '-L',
  'services/asr/Cargo.lock',
  '-L',
  'services/dotnet/src/Carsua.Partners/packages.lock.json',
  '-L',
  'services/dotnet/tests/Carsua.Partners.Tests/packages.lock.json',
  '--format',
  'json'
])
const osv = spawnSync('docker', osvArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
if (osv.status === 0 || osv.status === 1) {
  const gate = spawnSync('node', ['infra/ci/osv-gate.mjs'], {
    input: osv.stdout,
    stdio: ['pipe', 'inherit', 'inherit']
  })
  if (gate.status !== 0) failed.push('osv-scanner')
} else {
  console.log(osv.stderr)
  failed.push('osv-scanner')
}
for (const [name, cmd, args] of checks) {
  console.log(`\n=== ${name} ===`)
  // nosemgrep: javascript.lang.security.audit.spawn-shell-true - fixed args from the local checks table; shell only on Windows for the pnpm .cmd shim
  const { status } = spawnSync(cmd, args, { stdio: 'inherit', shell: cmd === 'pnpm' && process.platform === 'win32' })
  if (status !== 0) failed.push(name)
}

// trivy reads a tarball of what CI would check out (tracked + not yet committed, nothing ignored), not a bind mount:
// on Docker Desktop for Windows its walk over the mount hung for good (a 9p stat that never returned).
const listed = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024
})
if (listed.status !== 0) throw new Error(`git ls-files failed: ${listed.stderr}`)
const files = listed.stdout.split('\0').filter(p => p && existsSync(p))
const tmp = mkdtempSync(join(tmpdir(), 'security-check-'))
try {
  const tarball = join(tmp, 'repo.tar')
  const out = openSync(tarball, 'w')
  const tar = spawnSync('tar', ['-cf', '-', '--null', '-T', '-'], {
    input: files.join('\0'),
    stdio: ['pipe', out, 'inherit']
  })
  closeSync(out)
  if (tar.status !== 0) throw new Error('tar failed')

  for (const [name, args] of trivyChecks) {
    console.log(`\n=== ${name} ===`)
    const input = openSync(tarball, 'r')
    const unpackAndScan = 'mkdir /tmp/repo && tar -xf - -C /tmp/repo && cd /tmp/repo && exec trivy "$@"'
    const { status } = spawnSync(
      'docker',
      ['run', '--rm', '-i', '--entrypoint', 'sh', TRIVY, '-c', unpackAndScan, 'sh', ...args],
      { stdio: [input, 'inherit', 'inherit'] }
    )
    closeSync(input)
    if (status !== 0) failed.push(name)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : '\nAll security checks passed.')
process.exit(failed.length ? 1 : 0)
