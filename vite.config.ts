import { defineConfig, type Plugin } from 'vite';

/**
 * Dev only: never reload the page on its own. Phaser scenes can't hot-swap, so Vite's default
 * is a full page reload on every save, which throws you back to the title mid-playtest
 * (and fires constantly while several agents edit). Instead the page is told something
 * changed and shows a small "reload" badge; you reload when you're ready.
 */
function manualReload(): Plugin {
  return {
    name: 'manual-reload',
    apply: 'serve',
    handleHotUpdate({ server, file }) {
      server.ws.send({ type: 'custom', event: 'thefive:changed', data: { file: file.replace(server.config.root, '') } });
      return [];
    },
  };
}

export default defineConfig({
  plugins: [manualReload()],
  base: './',
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
  build: { target: 'es2022', sourcemap: true },
});
