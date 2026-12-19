import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = relative => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  root: here('./injury-demo/'),
  base: './',
  server: { fs: { allow: [here('./')] }, allowedHosts: ['.e2b.app'] },
  build: { outDir: here('./dist/injury-demo/'), emptyOutDir: true },
});
