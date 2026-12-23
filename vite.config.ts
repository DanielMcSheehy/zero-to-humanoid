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

/** The licence texts of everything we ship go into the build as licenses.txt. */
function licenses(): Plugin {
  const read = (path: string) => readFileSync(at(path), 'utf8');
  return {
    name: 'licenses',
    apply: 'build',
    generateBundle() {
      const { dependencies } = JSON.parse(read('./package.json')) as { dependencies: Record<string, string> };
      const texts = Object.keys(dependencies).map((name) => {
        const { version, license } = JSON.parse(read(`./node_modules/${name}/package.json`)) as { version: string; license: string };
        const text = read(name === '@mujoco/mujoco' ? './third-party/mujoco.txt' : `./node_modules/${name}/LICENSE`);
        return `===== ${name} ${version} (${license}) =====\n\n${text.trim()}\n`;
      });
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: texts.join('\n\n') });
    },
  };
}

export default defineConfig({
  base: './', // relative URLs: the same build works at a domain root or under any sub-path
  plugins: [curriculum(), licenses()],
  resolve: { alias: { '@kit': at('./src/kit.ts'), '@lesson': at('./src/lesson-kit.ts') } },
  optimizeDeps: { exclude: ['@mujoco/mujoco'] }, // pre-bundling breaks its .wasm lookup
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
