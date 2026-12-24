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
  // Every region is one piece, so one line can go round it.
  const { crossed } = Line.weave('regions', 0, plan);
  for (const region of regions) {
    const own = new Set(things.flatMap((t, i) => t.region === region ? [at[i]] : [])), { owner } = Line.tie(plan, Line.gather(plan, crossed, own));
    assert.equal(new Set([...own].map(d => owner[d * 4])).size, 1, region);
  }
  assert.ok(at.every(d => plan.dots[d]));
  const [x, y] = plan.dots[at[0]];
  assert.ok(x === (plan.n - 1) / 2 && y === x, 'the middle is in the middle');
  for (let day = 1; day <= 60; day++) {
    const figure = Line.weave(`day ${day}`, 0, plan);
    assert.equal(figure.lines, 1);
    assert.equal(Floor.route(figure).order.length, plan.dots.length);
  }
});
test('every switch changes the number of lines by exactly one', async () => {
  await import('../assets/line.js'); await import('../assets/floor.js');
  const { Line, Floor } = globalThis, plan = Floor.ground(109), { list } = Line.joints(plan);
  for (let day = 1; day <= 10; day++) {
    const { crossed } = Line.weave(`day ${day}`, 0, plan);
    assert.equal(Line.tie(plan, crossed).loops.length, 1);
    list.forEach((_, j) => {
      const next = Uint8Array.from(crossed); next[j] ^= 1;
      assert.equal(Line.tie(plan, next).loops.length, 2);
    });
    // And from a floor already in pieces it is still one more or one fewer.
    const loose = Uint8Array.from(crossed, (v, j) => (j * day) % 7 ? v : 1 - v), before = Line.tie(plan, loose).loops.length;
    list.forEach((_, j) => {
      const next = Uint8Array.from(loose); next[j] ^= 1;
      assert.equal(Math.abs(Line.tie(plan, next).loops.length - before), 1);
    });
  }
});
test('any set of dots can be tied off with one line round each connected piece', async () => {
  await import('../assets/line.js'); await import('../assets/floor.js');
  const { Line, Floor } = globalThis, plan = Floor.ground(109), { list } = Line.joints(plan), rand = Line.random(5);
  for (let k = 0; k < 400; k++) {
    const wanted = new Set(plan.dots.flatMap((_, d) => rand() < k % 9 / 9 ? [d] : []));
    const start = Uint8Array.from(list, () => rand() < .6 ? 1 : 0), figure = Line.tie(plan, Line.gather(plan, start, wanted));
    const piece = plan.dots.map((_, d) => d), root = d => { while (piece[d] !== d) d = piece[d]; return d; };
    for (const { a, b } of list) if (wanted.has(a) === wanted.has(b)) piece[root(a)] = root(b);
    assert.equal(figure.loops.length, plan.dots.filter((_, d) => root(d) === d).length);
    plan.dots.forEach((_, d) => { for (let i = 1; i < 4; i++) assert.equal(figure.owner[d * 4 + i], figure.owner[d * 4]); });
  }
});
test('a figure survives the trip through an address, and a wrong one is refused', async () => {
  await import('../assets/line.js'); await import('../assets/floor.js');
  const { Line, Floor } = globalThis, plan = Floor.ground(109), { crossed } = Line.weave('link', 0, plan), text = Line.encode(plan, crossed);
  assert.match(text, /^109\.[\w-]+$/);
  assert.deepEqual(Line.decode(plan, text), crossed);
  for (const bad of ['', '109', '12.zz', text + 'A', text.slice(0, -1), text.replace('109', '113'), text.slice(0, -1) + '%']) assert.equal(Line.decode(plan, bad), null, bad);
});
test('each region has a working model, and the models are right', async () => {
  await import('../assets/line.js'); await import('../assets/models.js');
  const { core, about } = globalThis.Models;
  const source = index.slice(index.indexOf('const PROJECT_LINES ='), index.indexOf('const Contact ='));
  const { homes, regions } = vm.runInNewContext(source + ';({homes:Object.fromEntries(ProjectsIndex.data().items.map(i => [i.name, i.group])),regions:paths.map(p => p.id)})');
  assert.deepEqual(Object.keys(about).map(name => homes[name]).sort(), [...regions].sort());

  // supsearch: every winner passes, and the count of kept programs has no two alike.
  for (const pairs of [[[1, 2], [2, 5], [3, 10]], [[2, 4], [3, 6]], [[2, 6], [3, 24], [4, 60]], [[1, 1], [2, 0], [3, 1]]]) {
    const { found, passes, kept } = core.search(pairs);
    assert.ok(passes && pairs.every(([x, y]) => core.value(found, x) === y), core.show(found));
    assert.equal(new Set(kept.map(t => pairs.map(([x]) => core.value(t, x)).join())).size, kept.length);
    // What is printed means what was found.
    const read = core.show(found).replace(/×/g, '*').replace(/−/g, '-');
    for (const x of [-3, 0, 7]) assert.equal(new Function('x', 'return ' + read)(x), core.value(found, x), read);
  }
  assert.equal(core.search([[1, 3], [2, 1], [3, 2]], 5000).found, null);

  // tinypdf: every offset in the table lands on its object.
  for (const text of ['Hi', 'a (b) \\ c', 'naïve 漢 🙂']) {
    const { file, offsets, start, bytes } = core.pdf({ text, x: 1, y: 2, size: 12 });
    offsets.forEach((at, i) => assert.ok(file.startsWith(`${i + 1} 0 obj`, at)));
    assert.ok(file.startsWith('xref', start) && file.endsWith(`startxref\n${start}\n%%EOF\n`));
    assert.equal(+file.match(/Length (\d+)/)[1], file.match(/stream\n([\s\S]*?)\nendstream/)[1].length);
    assert.equal(bytes.length, file.length);
  }

  // VF64: a sum and its error add up exactly, and the pair keeps what one number drops.
  const rand = globalThis.Line.random(2);
  for (let i = 0; i < 2000; i++) {
    const a = Math.fround((rand() - .5) * 2 ** (rand() * 20)), b = Math.fround((rand() - .5) * 2 ** (rand() * 20)), [s, e] = core.twoSum(a, b);
    assert.equal(s + e, a + b);
  }
  const sum = core.accumulate('100000', '0.001', 100000);
  assert.equal(sum.exact, '100100.000');
  assert.ok(sum.one === 100000 && Math.abs(sum.both - 100100) < 1e-4);

  // memo: latest fact wins, closed tasks leave, nothing is lost, and the page stops growing.
  const log = [['! a: 1', 5], ['* one', 5], ['* two', 5], ['x #1 done', 5], ['! a: 2', 5]].map(([text, weight]) => ({ text, weight }));
  const small = core.projection(log);
  assert.equal(small.facts.get('a').text, '2'); assert.deepEqual([...small.open.values()], ['two']);
  const long = n => core.projection([...log, ...Array.from({ length: n }, (_, i) => ({ text: 'line ' + i, weight: i % 7 }))]);
  assert.equal(long(100).page.length, long(5000).page.length);
  for (const n of [0, 3, 50, 5000]) { const { ranges, recent } = long(n); assert.equal(ranges.reduce((k, r) => k + r.heads.length + r.more, recent.length), n + 1); }

  // sectorc: the bytes, run on their own, agree with C.
  for (const c of ['(2 + 5) * 6', '7', '-3 + 10', '100 / 7 - 2 * 3', '1 - 2 - 3', '2 * (3 + (4 - 1)) * 5', '-(8 / 3)', '65535 * 3']) {
    const want = new Function('return ' + c.replace(/(\d+|\([^()]*\)) \/ (\d+)/g, 'Math.trunc($1 / $2)'))() | 0;
    assert.equal(core.run(core.compile(c).map(w => w.word)).w0, want, c);
  }
  assert.equal(core.run(core.compile('int main() { return 6 * 7; }').map(w => w.word)).code, 42);
  for (const bad of ['', '2 +', '(1', '1)', 'x', '70000', '2 3']) assert.throws(() => core.compile(bad), bad);

  // nn.zig: the gradients match a nudge of each weight, and it learns its sentence.
  const net = core.net('ship small. '), { g } = net.grads();
  for (const k of Object.keys(net.p)) for (let i = 0; i < net.p[k].length; i += Math.ceil(net.p[k].length / 6)) {
    const was = net.p[k][i];
    net.p[k][i] = was + 1e-5; const up = net.loss(); net.p[k][i] = was - 1e-5; const down = net.loss(); net.p[k][i] = was;
    assert.ok(Math.abs((up - down) / 2e-5 - g[k][i]) < 1e-6, `${k}[${i}]`);
  }
  for (let i = 0; i < 600; i++) net.step();
  assert.equal(net.recite(), 'ship small. ');

  // walsync: whatever was copied comes back in order, and only the uncopied tail is lost.
  for (let round = 0; round < 200; round++) {
    let state = core.wal(), n = 0, safe = 0;
    for (let i = 0; i < 40; i++) { const r = rand(); if (r < .6) core.write(state, ++n); else if (r < .85) { core.copy(state); safe = n; } else { core.snapshot(state); safe = n; } }
    state = core.restore(state.bucket);
    assert.deepEqual([...state.db, ...state.log], Array.from({ length: safe }, (_, i) => i + 1));
  }

  // skein: sharing keeps the swarm better placed than going it alone.
  const fly = share => { let total = 0; for (const seed of [1, 11, 23]) { const s = core.swarm(seed); s.share = share; for (let i = 0; i < 1800; i++) core.fly(s); total += core.lost(s); } return total / 3; };
  assert.ok(fly(true) * 3 < fly(false));

  // telekit: what a visitor types stays text.
  assert.ok(!core.titleBar('<img src=x>', '').includes('<img'));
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
