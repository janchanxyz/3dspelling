import { defineConfig } from 'vite';

/** Inject world3d modulepreload and move the entry script to the end of
 *  <body>, after the inline boot script (so the stage-loading watchdog is
 *  installed even if the module tag is parsed first in source). */
function preloadWorld3d() {
  return {
    name: 'preload-world3d',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle;
        let out = html;
        if (bundle) {
          const tags = [];
          for (const fileName of Object.keys(bundle)) {
            if (!/world3d-[^/]+\.js$/.test(fileName)) continue;
            const href = fileName.startsWith('/') ? fileName : `/${fileName}`;
            tags.push(`  <link rel="modulepreload" crossorigin href="${href}">`);
          }
          if (tags.length && !out.includes('rel="modulepreload"')) {
            out = out.replace(/<\/head>/i, `${tags.join('\n')}\n</head>`);
          }
        }
        // Move the hashed entry module to the end of body, after the boot IIFE.
        const scriptRe = /<script type="module"[^>]*src="\/assets\/index-[^"]+\.js"><\/script>\s*/;
        const match = out.match(scriptRe);
        if (match) {
          out = out.replace(scriptRe, '');
          out = out.replace(/<\/body>/i, `  ${match[0].trim()}\n</body>`);
        }
        return out;
      },
    },
  };
}

export default defineConfig({
  root: '.',
  base: '/',
  plugins: [preloadWorld3d()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    modulePreload: true,
  },
  server: {
    port: 5174,
    host: true,
  },
});
