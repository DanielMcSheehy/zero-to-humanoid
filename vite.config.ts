import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { parseCurriculum } from './src/curriculum/parse.ts';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** docs/CURRICULUM.md is the single source of levels, ids, names and one-line lessons. */
function curriculum(): Plugin {
  const file = at('./docs/CURRICULUM.md');
  return {
    name: 'curriculum',
    resolveId: (id) => (id === 'virtual:curriculum' ? '\0curriculum' : undefined),
    load(id) {
      if (id !== '\0curriculum') return undefined;
      this.addWatchFile(file);
      return `export default ${JSON.stringify(parseCurriculum(readFileSync(file, 'utf8')))}`;
    },
  };
}

export default defineConfig({
  base: './', // relative URLs: the same build works at a domain root or under any sub-path
  plugins: [curriculum()],
  resolve: { alias: { '@kit': at('./src/kit.ts') } },
  optimizeDeps: { exclude: ['@mujoco/mujoco'] }, // pre-bundling breaks its .wasm lookup
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
