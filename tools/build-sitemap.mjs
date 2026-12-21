// Writes sitemap.xml from the pages in the working tree: every index.html
// that search engines may list (no "noindex"). Run from anywhere:
//   node tools/build-sitemap.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://blog.varunagarwal.com/';
const pages = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'index.html') {
      const head = readFileSync(p, 'utf8').split('</head>')[0];
      if (/<meta[^>]+noindex/i.test(head) || /http-equiv=["']refresh/i.test(head)) continue;
      const rel = relative(ROOT, dir).split('\\').join('/');
      pages.push(SITE + (rel ? rel + '/' : ''));
    }
  }
})(ROOT);
pages.sort();
writeFileSync(join(ROOT, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  pages.map(u => `  <url><loc>${u}</loc></url>\n`).join('') + '</urlset>\n');
console.log(`sitemap.xml: ${pages.length} pages`);
