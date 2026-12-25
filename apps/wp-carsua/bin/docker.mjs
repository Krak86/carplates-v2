// Runs PHP tooling in a pinned image: this repo needs no local PHP or Composer.
// Usage: node bin/docker.mjs <composer|floor|wpcli> <command...>
//        node bin/docker.mjs image <composer|floor|wpcli>  (prints the image reference, CI pulls it first)
import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const IMAGES = {
  composer: 'composer:2.11.4',
  // The oldest PHP the plugin supports.
  floor: 'php:8.1.34-cli-alpine',
  wpcli: 'wordpress:cli-2.12.0-php8.3'
}

const [key, ...command] = process.argv.slice(2)
if (key === 'image' && IMAGES[command[0]]) {
  process.stdout.write(`${IMAGES[command[0]]}\n`)
  process.exit(0)
}
const image = IMAGES[key]
if (!image || command.length === 0) {
  process.stderr.write(`Usage: node bin/docker.mjs <${Object.keys(IMAGES).join('|')}> <command...>\n`)
  process.exit(1)
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// On Linux (CI) files written to the mount would otherwise belong to root.
const user = process.getuid ? ['--user', `${process.getuid()}:${process.getgid()}`] : []

const { status } = spawnSync(
  'docker',
  ['run', '--rm', ...user, '-e', 'COMPOSER_HOME=/tmp/composer', '-v', `${root}:/app`, '-w', '/app', image, ...command],
  { stdio: 'inherit' }
)
process.exit(status ?? 1)
