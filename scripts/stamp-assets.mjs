// Point every static page at its shared /assets/*.css and *.js files with a
// content hash (?v=...), so a changed file gets a new URL and no cache serves
// the old copy. Run after editing anything in assets/: node scripts/stamp-assets.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');

export const ASSET_REF = /(href|src)="\/assets\/([\w./-]+\.(?:css|js))(?:\?v=[\w]*)?"/g;

export function assetVersion(file) {
  return createHash('sha256').update(readFileSync(new URL('assets/' + file, root))).digest('hex').slice(0, 10);
}

export function stampedPages() {
  const pages = ['index.html', '404.html', 'learn/index.html', 'landing/index.html', 'gallery/index.html', 'gallery-src/index.html'];
  for (const dir of ['learn']) {
    for (const name of readdirSync(new URL(dir + '/', root))) {
      if (name.endsWith('.html') && name !== 'index.html') pages.push(`${dir}/${name}`);
    }
  }
  for (const dir of ['contact', 'privacy', 'developers', 'story']) {
    if (existsSync(new URL(`${dir}/index.html`, root))) pages.push(`${dir}/index.html`);
  }
  return pages;
}

export function stamp(html) {
  return html.replace(ASSET_REF, (_, attr, file) => `${attr}="/assets/${file}?v=${assetVersion(file)}"`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let changed = 0;
  for (const page of stampedPages()) {
    const before = read(page);
    const after = stamp(before);
    if (after !== before) { writeFileSync(new URL(page, root), after); changed++; }
  }
  console.log(`stamped ${changed} page(s)`);
}
