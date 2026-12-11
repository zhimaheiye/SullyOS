import { createReadStream, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { createRequire } from 'node:module';
import type { Plugin } from 'vite';

/** Keep PDF.js's worker, relative decoder URLs and upstream notices together on every host. */
export function readingPdfAssets(): Plugin {
  const require = createRequire(import.meta.url);
  const root = dirname(require.resolve('reading-pdfjs/package.json'));
  const prefix = 'reading-pdf/' + require('reading-pdfjs/package.json').version + '/';
  const files = new Set(['LICENSE', 'legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs']);
  for (const dir of ['cmaps', 'standard_fonts', 'iccs', 'wasm']) {
    for (const file of readdirSync(join(root, dir))) {
      if (!file.startsWith('quickjs-eval.')) files.add(dir + '/' + file);
    }
  }
  const mime: Record<string, string> = { '.mjs': 'application/javascript', '.js': 'application/javascript', '.wasm': 'application/wasm', '.ttf': 'font/ttf' };
  return {
    name: 'reading-room-pdf-assets',
    config() { return { define: { __READING_PDF_ASSETS__: JSON.stringify(prefix) } }; },
    configureServer(server) {
      server.middlewares.use(server.config.base.replace(/\/$/, '') + '/' + prefix, (req, res, next) => {
        const file = (req.url || '').split('?')[0].replace(/^\//, '');
        if (!files.has(file)) return next();
        res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
        createReadStream(join(root, file)).on('error', next).pipe(res);
      });
    },
    generateBundle() {
      for (const file of files) {
        this.emitFile({ type: 'asset', fileName: prefix + file, source: readFileSync(join(root, file)) });
      }
    },
  };
}
