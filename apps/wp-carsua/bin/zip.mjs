// Packs the built plugin into dist/carsua.zip and unpacks it to dist/unpacked/carsua, which the e2e mounts: CI tests what ships.
// An allowlist, so tests, sources and tooling never reach a partner site. Run `npm run build` first.
import { cpSync, existsSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import AdmZip from 'adm-zip'

const SLUG = 'carsua'
const SHIPPED = [`${SLUG}.php`, 'uninstall.php', 'readme.txt', 'includes', 'build', 'languages']
// Fails the build when a shipped folder gains something unexpected, or the build is incomplete.
const EXTENSIONS = /\.(php|js|css|json|txt|po|pot)$/
const REQUIRED = [
  `${SLUG}.php`,
  'uninstall.php',
  'readme.txt',
  'build/check/block.json',
  'build/check/view.js',
  'build/region-stats/block.json',
  'languages/carsua-uk.l10n.php',
  'languages/carsua-ru_RU.l10n.php'
]

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const unpacked = join(dist, 'unpacked')
const zipPath = join(dist, `${SLUG}.zip`)

function fail(message) {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

const missing = SHIPPED.filter(path => !existsSync(join(root, path)))
if (missing.length) {
  fail(`Missing: ${missing.join(', ')}. Run \`npm run build\` first.`)
}

rmSync(dist, { recursive: true, force: true })
for (const path of SHIPPED) {
  cpSync(join(root, path), join(dist, 'staged', SLUG, path), { recursive: true })
}

const zip = new AdmZip()
zip.addLocalFolder(join(dist, 'staged'))
zip.writeZip(zipPath)
rmSync(join(dist, 'staged'), { recursive: true })

// Everything below reads the written zip, not the source tree.
const written = new AdmZip(zipPath)
const files = written
  .getEntries()
  .filter(entry => !entry.isDirectory)
  .map(entry => entry.entryName)
  .sort()

const unexpected = files.filter(file => !file.startsWith(`${SLUG}/`) || !EXTENSIONS.test(file))
const absent = REQUIRED.filter(file => !files.includes(`${SLUG}/${file}`))
if (unexpected.length || absent.length) {
  fail(`Bad zip. Unexpected: ${unexpected.join(', ') || '-'}. Absent: ${absent.join(', ') || '-'}.`)
}

written.extractAllTo(unpacked, true)
process.stdout.write(`${files.join('\n')}\n\n${files.length} files in ${zipPath}\n`)
