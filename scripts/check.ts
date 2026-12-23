/**
 * Everything a pull request must pass: type check, tests and build.
 *
 *   npm run check [-- <pack> ...]
 *
 * With packs, such as `l8a`, the proof covers only their challenges.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('..', import.meta.url)), packs = process.argv.slice(2);
const known = readdirSync(`${cwd}src/packs`, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const unknown = packs.filter((p) => !known.includes(p));
if (unknown.length > 0) {
  console.error(`No pack named ${unknown.join(', ')}. Known: ${known.join(', ')}`);
  process.exit(2);
}
for (const command of ['tsc --noEmit', 'vitest run', 'vite build']) {
  const { status } = spawnSync(`npx ${command}`, { cwd, shell: true, stdio: 'inherit', env: { ...process.env, PACKS: packs.join(' ') } });
  if (status !== 0) process.exit(status ?? 1);
}
