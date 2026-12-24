// Put the shared shell around the standalone pages: every note in learn/, plus
// contact, privacy and developers. The head's title, description and links, and
// the prose inside <article>, are read from the page and written back unchanged.
// Stage and dates come from notesData. Run: node scripts/page-shells.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { stamp } from './stamp-assets.mjs';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const index = read('index.html');
const notes = new Function(index.slice(index.indexOf('const notesData ='), index.indexOf('function allNotes')) + ';return notesData')();
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const date = s => MONTHS[s.slice(5) - 1] + ' ' + s.slice(0, 4);
const minutes = html => Math.max(1, Math.round(html.replace(/<[^>]*>/g, '').split(/\s+/).filter(Boolean).length / 200));

const head = page => {
  const keep = page.match(/<title>[\s\S]*?<\/title>|<meta (?:name="description"|property="og:)[^>]*>|<link rel="(?:canonical|icon|alternate)"[^>]*>/g);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
${keep.join('\n')}
<meta name="theme-color" content="#8c2718">
<script>try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}</script>
<link rel="preload" href="/assets/fonts/anek-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/line.css">
<script src="/assets/line.js" defer></script>
<script src="/assets/theme.js" defer></script>
</head>
`;
};
const bar = (writing = false) => `<nav class="bar" aria-label="Main navigation"><a class="home" href="/" aria-label="lulzx, home">lulzx</a><a href="/#projects">Projects</a><a href="/learn"${writing ? ' aria-current="true"' : ''}>Writing</a><a href="/story/">Story</a><a href="/gallery/">Gallery</a><a class="ext" href="https://github.com/Lulzx" target="_blank" rel="noopener">GitHub</a><button data-theme-toggle aria-label="Switch theme">◑</button></nav>`;
const foot = `<footer class="foot">
<div class="band" aria-hidden="true"></div>
<div class="wrap"><div><p>Exploring systems, tools, and ideas. Building things that make me, and maybe someone else, think.</p><p>© 2026 lulzx.com. Somewhere in South Asia.</p></div>
<nav aria-label="Footer"><a href="/">projects</a><a href="/learn">writing</a><a href="/contact">contact</a><a href="/privacy">privacy</a><a href="/developers">developers</a><a href="https://github.com/Lulzx">GitHub</a><a href="https://t.me/lulzx">Telegram</a><a href="https://github.com/Lulzx/lulzx.github.io/commits/master.atom">RSS</a></nav></div>
</footer>
</body>
</html>
`;
const pick = (page, pattern, file) => { const m = page.match(pattern); assert(m, file); return m[1]; };

for (const name of readdirSync(new URL('learn/', root)).filter(n => n.endsWith('.html') && n !== 'index.html')) {
  const file = 'learn/' + name, page = read(file), note = notes[name.slice(0, -5)];
  assert(note, file + ' has no entry in notesData');
  const title = pick(page, /<h1[^>]*>([\s\S]*?)<\/h1>/, file), article = pick(page, /<article[^>]*>([\s\S]*?)<\/article>/, file);
  const connections = page.match(/<nav class="connections"[\s\S]*?<\/nav>/)?.[0] || '';
  writeFileSync(new URL(file, root), stamp(`${head(page)}<body>
<a class="skip-link" href="#main">Skip to content</a>
<div class="note-page">
<aside class="floor">
${bar(true)}
<div class="stand"><div class="figure" data-reader="${note.stage}"></div></div>
<p class="reckon" data-reckon></p>
</aside>
<main id="main" class="sheet">
<h1>${title}</h1>
<p class="meta"><span>${note.stage}</span><span>planted ${date(note.planted)}</span>${note.tended && note.tended !== note.planted ? `<span>tended ${date(note.tended)}</span>` : ''}<span>${minutes(note.content)} min read</span></p>
<article>${article}</article>
${connections}
</main>
</div>
${foot}`));
}
for (const name of ['contact', 'privacy', 'developers']) {
  const file = name + '/index.html', page = read(file);
  const title = pick(page, /<h1[^>]*>([\s\S]*?)<\/h1>/, file), article = pick(page, /<article[^>]*>([\s\S]*?)<\/article>/, file);
  writeFileSync(new URL(file, root), stamp(`${head(page)}<body>
<a class="skip-link" href="#main">Skip to content</a>
<div class="floor">${bar()}</div>
<main id="main" class="sheet plain">
<h1>${title}</h1>
<article>${article}</article>
</main>
${foot}`));
}
console.log(`Wrapped ${Object.keys(notes).length} notes and 3 pages.`);
