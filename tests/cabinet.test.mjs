import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { assetVersion, stampedPages, stamp } from '../scripts/stamp-assets.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const index = read('index.html');
test('every project has a distinct illustration independent of colour', () => {
  const source = index.slice(index.indexOf('const PROJECT_LINES ='), index.indexOf('const Contact ='));
  const { items, count } = vm.runInNewContext(source + '; ({items: ProjectsIndex.data().groups.flatMap(g => g.items), count: PROJECT_LINES.length})');
  assert.equal(items.length, count);
  const drawings = new Map();
  for (const p of items) {
    const drawing = p.drawing.replace(/#[a-f0-9]{6}/gi, 'COLOR');
    assert.ok(!drawings.has(drawing), `${p.name} repeats ${drawings.get(drawing)}`);
    drawings.set(drawing, p.name);
  }
});
test('home navigation points to the root', () => {
  assert.match(index, /to: '\/', label: 'home'/);
  assert.match(index, /<router-link to="\/">projects<\/router-link>/);
  assert.doesNotMatch(index, /(?:href|to)="\/landing"/);
});
test('static pages and SPA share the house style and the drawing code', () => {
  const pages = ['index.html', ...['contact', 'privacy', 'developers'].map(dir => `${dir}/index.html`),
    ...readdirSync(new URL('../learn', import.meta.url)).filter(n => n.endsWith('.html') && n !== 'index.html').map(n => `learn/${n}`)];
  for (const page of pages) {
    const html = read(page);
    for (const [attr, file] of [['href', 'line.css'], ['src', 'line.js']])
      assert.ok(html.includes(`${attr}="/assets/${file}?v=${assetVersion(file)}"`), `${page} ${file}`);
  }
});
test('every note is one closed line around all of its dots', async () => {
  await import('../assets/line.js');
  const { Line } = globalThis;
  const notes = new Function(index.slice(index.indexOf('const notesData ='), index.indexOf('function allNotes')) + ';return notesData')();
  const texts = Object.entries(notes).map(([id, n]) => [id, n.content.replace(/<[^>]+>/g, '')]);
  for (const [id, text] of texts) {
    const figure = Line.note(text), n = figure.dots.length;
    assert.equal(figure.lines, 1, id);
    // Four arcs hug each dot, and the one line has to use every arc once.
    assert.equal(figure.curves.length, 4 * n, id);
    assert.ok(Math.abs(n - Line.words(text) / 12) <= 4, `${id} has ${n} dots`);
    figure.curves.forEach((c, i) => {
      const next = figure.curves[(i + 1) % figure.curves.length];
      assert.ok(Math.hypot(c[6] - next[0], c[7] - next[1]) < 1e-9, `${id} breaks after arc ${i}`);
    });
    assert.equal(Line.path(figure), Line.path(Line.note(text)), `${id} is not repeatable`);
  }
  assert.notEqual(Line.path(Line.note(texts[0][1])), Line.path(Line.note(texts[0][1] + ' edited')));
  for (let count = 1; count <= 130; count++) assert.equal(Line.weave('any text ' + count, count).lines, 1);
});
test('the home floor has one dot for every note and project, and the daily line goes round all of them', async () => {
  await import('../assets/line.js'); await import('../assets/floor.js'); await import('../assets/nature.js');
  const { Line, Floor, Nature } = globalThis;
  const source = index.slice(index.indexOf('const notesData ='), index.indexOf('function pad2')) + index.slice(index.indexOf('const PROJECT_LINES ='), index.indexOf('const Contact ='));
  const { things, regions, habitats } = vm.runInNewContext('const PRINCIPLES=[];' + source
    + ';(()=>{const d=ProjectsIndex.data();return {things:ProjectsIndex.computed.things.call({items:d.items}),regions:paths.map(p=>p.id),habitats:Object.keys(HABITATS)}})()');
  assert.equal(new Set(things.map(t => t.hash)).size, things.length);
  assert.equal([...habitats].sort().join(), [...regions].sort().join());
  for (const region of regions) assert.ok(Nature[region] && things.filter(t => t.region === region).length > 2, region);
  const plan = Floor.ground(things.length), at = Floor.settle(plan, things, regions, [[1, 40], [2, 60]]);
  assert.equal(new Set(at).size, things.length);
  assert.ok(at.every(d => plan.dots[d]));
  const [x, y] = plan.dots[at[0]];
  assert.ok(x === (plan.n - 1) / 2 && y === x, 'the middle is in the middle');
  for (let day = 1; day <= 60; day++) {
    const figure = Line.weave(`day ${day}`, 0, plan);
    assert.equal(figure.lines, 1);
    assert.equal(Floor.route(figure).order.length, plan.dots.length);
  }
});
test('static pages load the current version of every shared asset', () => {
  for (const page of stampedPages()) {
    const html = read(page);
    assert.equal(html, stamp(html), `${page} has a stale or unversioned /assets/ link; run node scripts/stamp-assets.mjs`);
  }
});

test('project stories lead to other entries and pinned walkthroughs have examples', () => {
  const source = index.slice(index.indexOf('const PROJECT_LINES ='), index.indexOf('const Contact ='));
  const { groups, stories, picks, scene, scripts } = vm.runInNewContext(source + '; ({...ProjectsIndex.data(), stories:projectStories, scene})');
  const names = new Set(groups.flatMap(group => group.items.map(item => item.name)));
  for (const name of names) {
    const [title, captions] = scripts[name];
    assert.ok(title && captions.split('|').length === 3, name);
    const frames = [0, 1, 2].map(i => scene(name, i));
    assert.equal(new Set(frames).size, 3, name);
    for (const frame of frames) {
      assert.match(frame, /<(path|circle|rect) /, name);
      assert.doesNotMatch(frame, /NaN|undefined|Infinity/, name);
    }
    const [related, text] = stories[name];
    assert.ok(text && related !== name && names.has(related), name);
  }
  for (const pick of picks) {
    assert.ok(pick.href && pick.drawing && pick.question, pick.name);
    assert.equal(pick.steps.length, 3);
    for (const [label, explanation, example] of pick.steps) {
      assert.ok(label && explanation && example, pick.name);
    }
  }
});
