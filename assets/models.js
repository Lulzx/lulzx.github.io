/* Nine working models, one for each region of the floor.
 *
 * Each has two halves. `core` holds the mechanism as plain functions, with no
 * page in sight, so the tests can run it. Below it, make(view, desk, s) draws a
 * picture into the dot on the floor (view) and puts the controls in the panel
 * (desk). They are models of the projects, small enough to read here.
 */
(root => {
  const { random } = root.Line;
  const core = {};

  // ---- supsearch: find a program from its answers ----
  // Terms are built smallest first. A term is known by the answers it gives, so
  // of all the terms that answer alike only the first is ever built upon.
  const value = (t, x) => t.op === 'x' ? x : t.op === 'n' ? t.n
    : t.op === '+' ? value(t.a, x) + value(t.b, x) : t.op === '-' ? value(t.a, x) - value(t.b, x) : value(t.a, x) * value(t.b, x);
  const show = (t, tight) => {
    if (t.op === 'x') return 'x';
    if (t.op === 'n') return String(t.n);
    if (t.op === '*') return show(t.a, 1) + ' × ' + show(t.b, 1);
    const text = show(t.a) + (t.op === '+' ? ' + ' + show(t.b) : ' − ' + show(t.b, 1));
    return tight ? '(' + text + ')' : text;
  };
  core.value = value; core.show = show;
  core.search = (pairs, limit = 300000) => {
    const xs = pairs.map(p => p[0]), want = pairs.map(p => p[1]).join(), known = new Map(), bySize = [[]];
    let tried = 0, found = null;
    const offer = (t, size) => {
      tried++;
      const answers = xs.map((x, i) => t.op === 'x' ? x : t.op === 'n' ? t.n : t.op === '+' ? t.a.answers[i] + t.b.answers[i] : t.op === '-' ? t.a.answers[i] - t.b.answers[i] : t.a.answers[i] * t.b.answers[i]);
      const key = answers.join();
      if (known.has(key) || answers.some(v => Math.abs(v) > 1e6)) return;
      t.answers = answers;
      known.set(key, t); bySize[size].push(t);
      if (key === want) found = t;
    };
    bySize[1] = [];
    for (const t of [{ op: 'x' }, { op: 'n', n: 1 }, { op: 'n', n: 2 }, { op: 'n', n: 3 }]) if (!found) offer(t, 1);
    grow: for (let size = 2; !found && size < 12; size++) {
      bySize[size] = [];
      for (let i = 1; i < size; i++) for (const a of bySize[i]) for (const b of bySize[size - i]) {
        if (i <= size - i) { offer({ op: '+', a, b }, size); if (!found) offer({ op: '*', a, b }, size); }
        if (!found) offer({ op: '-', a, b }, size);
        if (found || tried >= limit) break grow;
      }
    }
    // The checker does not trust the search. It runs the winner again from scratch.
    const passes = !!found && pairs.every(([x, y]) => value(found, x) === y);
    const kept = [...known.values()];
    return { found, passes, tried, kept, near: kept.filter(t => t !== found && t.answers[0] === pairs[0][1]) };
  };

  // ---- tinypdf: a file that carries directions back to its own parts ----
  core.pdf = ({ text, x, y, size }) => {
    const safe = [...text].map(c => c.charCodeAt(0) >= 32 && c.length === 1 && c.charCodeAt(0) < 256 && !(c.charCodeAt(0) > 126 && c.charCodeAt(0) < 160) ? c : '?').join('').replace(/[\\()]/g, '\\$&');
    const draw = `BT\n/F1 ${size} Tf\n${x} ${y} Td\n(${safe}) Tj\nET`;
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R\n/MediaBox [0 0 300 200]\n/Contents 4 0 R\n/Resources << /Font << /F1 5 0 R >> >> >>',
      `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`,
      '<< /Type /Font /Subtype /Type1\n/BaseFont /Helvetica\n/Encoding /WinAnsiEncoding >>'
    ];
    let file = '%PDF-1.4\n';
    const offsets = objects.map((body, i) => { const at = file.length; file += `${i + 1} 0 obj\n${body}\nendobj\n`; return at; });
    const start = file.length;
    file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')
      + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
    return { file, offsets, start, bytes: Uint8Array.from(file, c => c.charCodeAt(0)) };
  };

  // ---- VF64-metal: two short numbers standing in for a long one ----
  const f = Math.fround;
  // The rounding error of a sum is itself a number, and six more operations find it.
  core.twoSum = (a, b) => { const s = f(a + b), v = f(s - a); return [s, f(f(a - f(s - v)) + f(b - v))]; };
  core.split = v => [f(v), f(v - f(v))];
  core.pairAdd = ([ah, al], [bh, bl]) => {
    let [s, e] = core.twoSum(ah, bh); const [t, u] = core.twoSum(al, bl);
    e = f(e + t); let hi = f(s + e), lo = f(e - f(hi - s));
    lo = f(lo + u); s = f(hi + lo);
    return [s, f(lo - f(s - hi))];
  };
  // Exact, by way of whole numbers, from the decimal text itself.
  core.exact = (start, small, times) => {
    const places = t => (t.split('.')[1] || '').length, d = Math.max(places(start), places(small));
    const whole = t => BigInt(t.replace('.', '') + '0'.repeat(d - places(t)));
    const sum = whole(start) + whole(small) * BigInt(times), text = String(sum).padStart(d + 1, '0');
    return d ? text.slice(0, -d) + '.' + text.slice(-d) : text;
  };
  core.accumulate = (start, small, times) => {
    let one = f(+start), pair = core.split(+start);
    const step = f(+small), pairStep = core.split(+small);
    for (let i = 0; i < times; i++) { one = f(one + step); pair = core.pairAdd(pair, pairStep); }
    return { one, pair, both: pair[0] + pair[1], exact: core.exact(start, small, times) };
  };
  // How many characters of a printed number agree with the exact one.
  core.agree = (text, exact) => { let i = 0; while (i < text.length && text[i] === (exact[i] ?? '0')) i++; return i; };

  // ---- memo: write a line, read a page ----
  core.projection = (log, room = 5) => {
    const facts = new Map(), open = new Map(), past = [];
    log.forEach(({ text, weight }, id) => {
      let m;
      if (m = text.match(/^!\s*([^:]+):\s*(.*)$/)) { facts.delete(m[1].trim()); facts.set(m[1].trim(), { id, text: m[2] }); }
      else if (m = text.match(/^\*\s*(.+)$/)) open.set(id, m[1]);
      else {
        if (m = text.match(/^x\s*#(\d+)/)) open.delete(+m[1]);
        past.push({ id, text, weight });
      }
    });
    const lines = [], recent = past.slice(-room);
    // Older than that, ranges double in size going back, and each shows its weightiest lines.
    let end = past.length - recent.length, span = room;
    while (end > 0) {
      const from = lines.length === 3 ? 0 : Math.max(0, end - span), range = past.slice(from, end);
      const heads = [...range].sort((a, b) => b.weight - a.weight || b.id - a.id).slice(0, 2).sort((a, b) => a.id - b.id);
      lines.unshift({ from: range[0].id, to: range[range.length - 1].id, heads, more: range.length - heads.length });
      end = from; span *= 2;
    }
    const page = [];
    if (facts.size) page.push('== FACTS ==', ...[...facts].slice(-4).map(([k, v]) => `${k} = ${v.text}`));
    if (open.size) page.push('== OPEN ==', ...[...open].slice(-3).map(([id, t]) => `#${id} ${t}`));
    page.push('== PAST ==', ...lines.map(r => (r.from === r.to ? `#${r.from}` : `#${r.from}-${r.to}`) + ' ' + r.heads.map(h => `#${h.id} ${h.text.slice(0, 40)}`).join(' · ') + (r.more ? ` · (+${r.more} more)` : '')), ...recent.map(r => `#${r.id} ${r.text}`));
    return { page, ranges: lines, recent, facts, open };
  };

  // ---- sectorc: C in, machine code out ----
  core.compile = source => {
    const inner = source.match(/^\s*int\s+main\s*\(\s*(?:void)?\s*\)\s*\{\s*return\b([\s\S]*);\s*\}\s*$/)?.[1] ?? source;
    const tokens = inner.match(/\d+|[-+*/()]|\S/g) || [], words = [];
    let i = 0;
    const emit = (word, asm) => words.push({ word: word >>> 0, asm });
    const fail = message => { throw new Error(message); };
    const push = () => emit(0xB81F0FE0, 'str w0, [sp, #-16]!'), pop = () => emit(0xB84107E1, 'ldr w1, [sp], #16');
    function unit() {
      const t = tokens[i++];
      if (t === undefined) fail('It stops too soon.');
      if (t === '(') { sum(); if (tokens[i++] !== ')') fail('A bracket is still open.'); }
      else if (t === '-') { unit(); emit(0x4B0003E0, 'neg w0, w0'); }
      else if (/^\d+$/.test(t)) { if (+t > 65535) fail('One instruction can only carry a number up to 65535.'); emit(0x52800000 | +t << 5, `mov w0, #${+t}`); }
      else fail(`This one only knows whole numbers, + - * / and brackets. It stopped at ${t}`);
    }
    function side(next, ops) {
      next();
      while (tokens[i] in ops) { const [word, name] = ops[tokens[i++]]; push(); next(); pop(); emit(word, `${name} w0, w1, w0`); }
    }
    const product = () => side(unit, { '*': [0x1B007C20, 'mul'], '/': [0x1AC00C20, 'sdiv'] });
    const sum = () => side(product, { '+': [0x0B000020, 'add'], '-': [0x4B000020, 'sub'] });
    sum();
    if (i < tokens.length) fail(`It stopped at ${tokens[i]}`);
    emit(0xD65F03C0, 'ret');
    return words;
  };
  // A processor that knows nine instructions. It sees only the numbers.
  core.run = words => {
    let w0 = 0, w1 = 0, depth = 0;
    const stack = [], trace = [];
    for (let pc = 0; pc < words.length; pc++) {
      const word = words[pc] >>> 0;
      if (word >>> 21 === 0x52800000 >>> 21) w0 = word >>> 5 & 0xffff;
      else if (word === 0xB81F0FE0) stack.push(w0);
      else if (word === 0xB84107E1) w1 = stack.pop();
      else if (word === 0x0B000020) w0 = w1 + w0 | 0;
      else if (word === 0x4B000020) w0 = w1 - w0 | 0;
      else if (word === 0x4B0003E0) w0 = -w0 | 0;
      else if (word === 0x1B007C20) w0 = Math.imul(w1, w0);
      else if (word === 0x1AC00C20) w0 = w0 ? w1 / w0 | 0 : 0; // on ARM, dividing by zero gives zero
      else if (word !== 0xD65F03C0) throw new Error('Not an instruction');
      depth = Math.max(depth, stack.length);
      trace.push({ pc, w0, w1, stack: [...stack] });
    }
    return { trace, w0, code: w0 & 255, depth };
  };

  // ---- nn.zig: learn a sentence, a batch at a time ----
  // Rows of `a` against columns of `b`: every example in the batch in one multiply.
  core.gemm = (a, b, rows, mid, cols, out = new Float64Array(rows * cols)) => {
    out.fill(0);
    for (let r = 0; r < rows; r++) for (let m = 0; m < mid; m++) { const v = a[r * mid + m]; if (v) for (let c = 0; c < cols; c++) out[r * cols + c] += v * b[m * cols + c]; }
    return out;
  };
  const flip = (a, rows, cols) => { const out = new Float64Array(a.length); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out[c * rows + r] = a[r * cols + c]; return out; };
  core.net = (text, { back = 5, width = 6, hidden = 24, seed = 3 } = {}) => {
    const letters = [...new Set(text)], ids = [...text].map(c => letters.indexOf(c)), N = ids.length, V = letters.length, I = back * width;
    const rand = random(seed), gauss = s => (rand() + rand() + rand() + rand() - 2) * 1.7 * s;
    const fill = (n, s) => Float64Array.from({ length: n }, () => gauss(s));
    const p = { E: fill(V * width, .5), W: fill(I * hidden, 1 / Math.sqrt(I)), b: new Float64Array(hidden), U: fill(hidden * V, .5 / Math.sqrt(hidden)), c: new Float64Array(V) };
    // The sentence goes round in a ring, so every letter has something before it.
    const before = k => Array.from({ length: back }, (_, j) => ids[((k - back + j) % N + N * back) % N]);
    const batch = ids.map((_, k) => before(k));
    function forward(rows) {
      const X = new Float64Array(rows.length * I);
      rows.forEach((row, r) => row.forEach((id, j) => { for (let e = 0; e < width; e++) X[r * I + j * width + e] = p.E[id * width + e]; }));
      const H = core.gemm(X, p.W, rows.length, I, hidden);
      for (let r = 0; r < rows.length; r++) for (let h = 0; h < hidden; h++) H[r * hidden + h] = Math.tanh(H[r * hidden + h] + p.b[h]);
      const Y = core.gemm(H, p.U, rows.length, hidden, V);
      for (let r = 0; r < rows.length; r++) {
        let top = -Infinity, sum = 0;
        for (let v = 0; v < V; v++) { Y[r * V + v] += p.c[v]; top = Math.max(top, Y[r * V + v]); }
        for (let v = 0; v < V; v++) sum += Y[r * V + v] = Math.exp(Y[r * V + v] - top);
        for (let v = 0; v < V; v++) Y[r * V + v] /= sum;
      }
      return { X, H, Y };
    }
    const loss = () => { const { Y } = forward(batch); return ids.reduce((s, id, r) => s - Math.log(Y[r * V + id] + 1e-12), 0) / N; };
    function grads() {
      const { X, H, Y } = forward(batch);
      const total = ids.reduce((s, id, r) => s - Math.log(Y[r * V + id] + 1e-12), 0) / N;
      ids.forEach((id, r) => { Y[r * V + id] -= 1; });
      for (let k = 0; k < Y.length; k++) Y[k] /= N;
      const g = { U: core.gemm(flip(H, N, hidden), Y, hidden, N, V), c: new Float64Array(V), b: new Float64Array(hidden), E: new Float64Array(p.E.length) };
      for (let r = 0; r < N; r++) for (let v = 0; v < V; v++) g.c[v] += Y[r * V + v];
      const D = core.gemm(Y, flip(p.U, hidden, V), N, V, hidden);
      for (let k = 0; k < D.length; k++) D[k] *= 1 - H[k] * H[k];
      for (let r = 0; r < N; r++) for (let h = 0; h < hidden; h++) g.b[h] += D[r * hidden + h];
      g.W = core.gemm(flip(X, N, I), D, I, N, hidden);
      const G = core.gemm(D, flip(p.W, I, hidden), N, hidden, I);
      batch.forEach((row, r) => row.forEach((id, j) => { for (let e = 0; e < width; e++) g.E[id * width + e] += G[r * I + j * width + e]; }));
      return { g, total };
    }
    const m = {}, s = {};
    let t = 0;
    for (const k in p) { m[k] = new Float64Array(p[k].length); s[k] = new Float64Array(p[k].length); }
    function step(rate = .006) {
      const { g, total } = grads(); t++;
      for (const k in p) for (let i = 0; i < p[k].length; i++) {
        m[k][i] = .9 * m[k][i] + .1 * g[k][i]; s[k][i] = .999 * s[k][i] + .001 * g[k][i] ** 2;
        p[k][i] -= rate * m[k][i] / (1 - .9 ** t) / (Math.sqrt(s[k][i] / (1 - .999 ** t)) + 1e-8);
      }
      return total;
    }
    // Give it the start and let it feed on its own answers.
    function recite(length = N) {
      const said = batch[back % N].slice();
      while (said.length < length + back) {
        const { Y } = forward([said.slice(-back)]);
        let best = 0;
        for (let v = 1; v < V; v++) if (Y[v] > Y[best]) best = v;
        said.push(best);
      }
      return said.slice(0, length).map(id => letters[id]).join('');
    }
    return { p, step, grads, loss, recite, letters, rows: I, hidden, get steps() { return t; } };
  };

  // ---- walsync: two kinds of object, never overlapping ----
  core.wal = () => ({ db: [], log: [], gen: 0, copied: 0, bucket: [{ name: 'snapshot-0.db', gen: 0, rows: [] }], alive: true });
  core.write = (s, row) => { s.log.push(row); };
  core.copy = s => {
    if (s.log.length <= s.copied) return false;
    s.bucket.push({ name: `seg-${s.gen}-${s.copied}.wal`, gen: s.gen, offset: s.copied, rows: s.log.slice(s.copied) });
    s.copied = s.log.length;
    return true;
  };
  core.snapshot = s => {
    core.copy(s);
    s.db = s.db.concat(s.log); s.log = []; s.copied = 0; s.gen++;
    s.bucket.push({ name: `snapshot-${s.gen}.db`, gen: s.gen, rows: [...s.db] });
  };
  core.restore = bucket => {
    const base = bucket.filter(o => o.offset === undefined).reduce((a, b) => b.gen > a.gen ? b : a);
    const log = [];
    for (const seg of bucket.filter(o => o.offset !== undefined && o.gen === base.gen).sort((a, b) => a.offset - b.offset)) if (seg.offset === log.length) log.push(...seg.rows);
    return { db: [...base.rows], log, gen: base.gen, copied: log.length, bucket, alive: true };
  };

  // ---- skein: nobody is told where they are ----
  // A drone feels its own movement, a little wrongly, so what it believes drifts.
  // Beacons on one side put it right. A neighbour that is surer can pass that on.
  core.swarm = (seed = 11, count = 16) => {
    const rand = random(seed), gauss = s => (rand() + rand() + rand() + rand() - 2) * 1.73 * s;
    const drones = Array.from({ length: count }, (_, i) => {
      const a = i * 2.39996, r = .82 * Math.sqrt((i + .5) / count), p = [Math.cos(a) * r, Math.sin(a) * r];
      return { p, e: [...p], v: [0, 0], bias: [gauss(.022), gauss(.022)], doubt: 1e-4, news: { at: [.3, -.2], stamp: 0 }, informed: i % 8 === 3 };
    });
    return { drones, beacons: [[-.86, -.3], [-.95, .02], [-.84, .34]], goal: [.3, -.2], stamp: 0, share: true, reach: .58, tick: 0, rand, gauss };
  };
  core.fly = (s, dt = 1 / 30) => {
    const { drones, gauss, rand } = s, near = (a, b, r) => Math.hypot(a[0] - b[0], a[1] - b[1]) < r;
    s.tick++;
    for (const d of drones) if (d.informed) d.news = { at: s.goal, stamp: s.stamp };
    const heard = drones.map(d => ({ e: [...d.e], doubt: d.doubt, news: d.news })); // what everyone said a moment ago
    drones.forEach((d, i) => {
      const pull = [d.news.at[0] - d.e[0], d.news.at[1] - d.e[1]], far = Math.hypot(...pull) || 1;
      const want = [pull[0] / far * Math.min(.1, far * .2), pull[1] / far * Math.min(.1, far * .2)];
      drones.forEach((o, j) => {
        if (i === j || !near(d.p, o.p, s.reach)) return;
        const dx = d.p[0] - o.p[0], dy = d.p[1] - o.p[1], r = Math.hypot(dx, dy) || .01;
        if (r < .5) { want[0] += dx / r * (.5 - r) * .9; want[1] += dy / r * (.5 - r) * .9; }
        // Each one speaks about three times a second, and one message in three is lost.
        if ((s.tick + j * 7) % 11 || rand() < .34) return;
        if (heard[j].news.stamp > d.news.stamp) d.news = heard[j].news;
        if (s.share && heard[j].doubt + 4e-4 < d.doubt) {
          d.e = [heard[j].e[0] + dx + gauss(.012), heard[j].e[1] + dy + gauss(.012)];
          d.doubt = heard[j].doubt + 4e-4;
        }
      });
      const edge = Math.hypot(...d.p);
      if (edge > .9) { want[0] -= d.p[0] / edge * (edge - .9) * 6; want[1] -= d.p[1] / edge * (edge - .9) * 6; }
      for (const k of [0, 1]) {
        d.v[k] += (want[k] - d.v[k]) * Math.min(1, dt * 3);
        d.p[k] += d.v[k] * dt;
        d.e[k] += (d.v[k] + d.bias[k]) * dt + gauss(.0012);
      }
      d.doubt += 9e-4 * dt;
      if (s.beacons.some(b => near(b, d.p, .5))) {
        const gain = d.doubt / (d.doubt + 2e-4);
        for (const k of [0, 1]) d.e[k] += (d.p[k] + gauss(.012) - d.e[k]) * gain;
        d.doubt *= 1 - gain;
      }
    });
  };
  core.lost = s => s.drones.reduce((sum, d) => sum + Math.hypot(d.p[0] - d.e[0], d.p[1] - d.e[1]), 0) / s.drones.length;
  core.told = s => s.drones.filter(d => d.news.stamp === s.stamp).length;

  // ---- telekit: a screen is an expression ----
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  core.titleBar = (title, sub) => `<header><b>${esc(title)}</b><small>${esc(sub)}</small></header>`;
  core.section = rows => `<ul>${rows.join('')}</ul>`;
  core.row = ({ glyph, label, value, toggle, chevron, action }) => `<li${action ? ` data-action="${esc(action)}"` : ''}><i style="background:${esc(glyph)}"></i><span>${esc(label)}</span>`
    + (value ? `<em>${esc(value)}</em>` : '') + (toggle === undefined ? '' : `<u class="${toggle ? 'on' : ''}"></u>`) + (chevron ? '<s></s>' : '') + '</li>';

  // ==== the page side ====
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k in node && k !== 'list') node[k] = v;
      else node.setAttribute(k, v);
    }
    node.append(...kids.filter(k => k !== null && k !== undefined));
    return node;
  }
  const button = (text, onclick, props) => el('button', { type: 'button', onclick, ...props }, text);
  const field = (label, input) => el('label', { className: 'field' }, el('span', {}, label), input);
  const says = () => el('p', { className: 'result', role: 'status' });
  // A picture measured in the floor's own units: 336 across is the whole window.
  function picture(view, s, w = 290, h = 170) {
    const fine = w * h > 6e4 ? 2 : 3, canvas = el('canvas', { width: w * fine, height: h * fine }), g = canvas.getContext('2d');
    canvas.style.cssText = `width:${w}px;height:${h}px`;
    view.append(canvas);
    return paint => {
      s.redraw = () => {
        const style = getComputedStyle(document.documentElement), colour = n => style.getPropertyValue('--' + n).trim();
        g.setTransform(fine, 0, 0, fine, 0, 0); g.clearRect(0, 0, w, h); g.globalAlpha = 1; g.lineCap = g.lineJoin = 'round';
        paint(g, { rice: colour('rice'), soft: colour('rice-soft'), gold: colour('turmeric'), floor: colour('floor'), deep: colour('floor-deep'), leaf: colour('paste-3'), rose: colour('paste-2'), sky: colour('paste-1') }, w, h);
      };
      s.redraw();
    };
  }
  const type = (g, size, weight = 500) => { g.font = `${weight} ${size}px Anek, sans-serif`; };
  const mono = (g, size) => { g.font = `${size}px ui-monospace, "SF Mono", Menlo, monospace`; };

  const kinds = {
    supsearch: {
      title: 'Give it answers, get a program',
      say: 'Say what goes in and what should come out. It builds programs from x, 1, 2, 3, +, − and ×, smallest first. Two programs that give the same answers count as one.',
      note: 'The real one is written in Rust and searches raw lambda terms.',
      make(view, desk, s) {
        const puzzles = [[[1, 2], [2, 5], [3, 10]], [[2, 4], [3, 6]], [[2, 6], [3, 24], [4, 60]], [[1, 1], [2, 0], [3, 1]], [[1, 3], [2, 1], [3, 2]]];
        let which = 0, result, shown = 0;
        const paint = picture(view, s), out = says(), rows = [0, 1, 2].map(i => {
          const make = side => el('input', { type: 'number', step: 1, oninput: go, 'aria-label': `Example ${i + 1}, ${side}` });
          const a = make('in'), b = make('out'), mark = el('b', { 'aria-hidden': 'true' });
          return { a, b, mark, node: el('div', { className: 'pair' }, a, el('span', {}, 'gives'), b, mark) };
        });
        const load = () => { rows.forEach((r, i) => { const p = puzzles[which][i]; r.a.value = p ? p[0] : ''; r.b.value = p ? p[1] : ''; }); go(); };
        desk.append(...rows.map(r => r.node), out, el('div', { className: 'set' }, button('Another puzzle', () => { which = (which + 1) % puzzles.length; load(); })));
        function go() {
          const full = rows.filter(r => r.a.value !== '' && r.b.value !== '' && Number.isInteger(+r.a.value) && Number.isInteger(+r.b.value));
          const pairs = full.map(r => [+r.a.value, +r.b.value]);
          rows.forEach(r => { r.mark.textContent = ''; });
          result = null; s.stopLoop();
          const clash = pairs.find(([x, y]) => pairs.some(([u, v]) => u === x && v !== y));
          if (!pairs.length) { out.textContent = 'Write at least one example.'; return paint(() => {}); }
          if (clash) { out.textContent = `Nothing can give two different answers for ${clash[0]}.`; return paint(() => {}); }
          result = core.search(pairs);
          const n = v => v.toLocaleString('en'), { found, near, tried, kept } = result;
          out.replaceChildren(...(found && result.passes
            ? [el('strong', {}, show(found)), ` It wrote ${n(tried)} programs${kept.length === tried ? ', no two alike' : `. ${n(kept.length)} of them behaved differently`}.` + (near.length && pairs.length > 1 ? ` ${show(near.find(t => t.a) || near[0])} also turns ${pairs[0][0]} into ${pairs[0][1]}, but the checker turned it down.` : '')]
            : [el('strong', {}, 'No program that small.'), ` It wrote ${n(tried)} and kept ${n(kept.length)} before it gave up.`]));
          if (found) full.forEach(r => { r.mark.textContent = '✓'; });
          const xs = pairs.map(p => p[0]), ys = pairs.map(p => p[1]), x0 = Math.min(...xs) - .7, x1 = Math.max(...xs) + .7;
          const low = Math.min(...ys), high = Math.max(...ys), pad = Math.max(1.2, (high - low) * .28), y0 = low - pad, y1 = high + pad;
          const curves = kept.slice(-170), start = performance.now();
          shown = still() ? 1 : 0;
          const draw = (g, c, w, h) => {
            const X = x => (x - x0) / (x1 - x0) * w, Y = y => h - (y - y0) / (y1 - y0) * h;
            const trace = t => { g.beginPath(); for (let i = 0; i <= 48; i++) { const x = x0 + (x1 - x0) * i / 48; g.lineTo(X(x), Math.max(-h, Math.min(2 * h, Y(value(t, x))))); } g.stroke(); };
            g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 4); g.clip();
            g.strokeStyle = c.rice; g.lineWidth = .8; g.globalAlpha = .2;
            curves.slice(0, Math.ceil(curves.length * shown)).forEach(trace);
            g.globalAlpha = 1;
            if (found && shown === 1) { g.strokeStyle = c.gold; g.lineWidth = 4; trace(found); }
            g.restore();
            pairs.forEach(([x, y]) => { g.fillStyle = c.floor; g.beginPath(); g.arc(X(x), Y(y), 10, 0, 7); g.fill(); g.fillStyle = c.rice; g.beginPath(); g.arc(X(x), Y(y), 6, 0, 7); g.fill(); });
          };
          paint(draw);
          if (shown < 1) s.loop(now => { shown = Math.min(1, (now - start) / 750); s.redraw(); return shown < 1; });
        }
        load();
      }
    },

    tinypdf: {
      title: 'Build a real PDF',
      say: 'Every byte of the file is below. The table near the end says where each object starts, so a reader can jump straight to it. Pick a row to follow it.',
      note: 'The real one is TypeScript, and adds images, links, shapes and Markdown.',
      make(view, desk, s) {
        const state = { text: 'Hello from the floor', x: 40, y: 110, size: 24 };
        let object = 4, made;
        const paint = picture(view, s, 270, 180), file = el('pre', { tabIndex: 0, 'aria-label': 'The file' }), table = el('div', { className: 'set', role: 'group', 'aria-label': 'Objects' }), out = says();
        const slide = (key, label, min, max) => field(label, el('input', { type: 'range', min, max, value: state[key], oninput: e => { state[key] = +e.target.value; go(); } }));
        const names = ['catalog', 'pages', 'page', 'drawing', 'font'];
        const picks = names.map((name, i) => button(name, () => { object = i + 1; go(true); }));
        table.append(...picks);
        const save = el('a', { className: 'textual', download: 'from-the-floor.pdf' }, 'Save the PDF');
        desk.append(field('Text', el('input', { type: 'text', value: state.text, maxLength: 60, oninput: e => { state.text = e.target.value; go(); } })), slide('x', 'Across', 0, 260), slide('y', 'Up', 0, 180), slide('size', 'Size', 8, 60), table, file, out, el('p', {}, save));
        function go(jump) {
          made = core.pdf(state);
          const a = made.offsets[object - 1], b = made.offsets[object] ?? made.start, row = made.start + 'xref\n0 6\n0000000000 65535 f \n'.length + (object - 1) * 20;
          const mark = el('mark', {}, made.file.slice(a, b));
          file.replaceChildren(made.file.slice(0, a), mark, made.file.slice(b, row), el('mark', {}, made.file.slice(row, row + 19)), made.file.slice(row + 19));
          if (jump) file.scrollTop = Math.max(0, mark.offsetTop - file.offsetTop - 12);
          picks.forEach((p, i) => p.setAttribute('aria-pressed', i + 1 === object));
          out.textContent = `${made.bytes.length} bytes. The ${names[object - 1]} starts at byte ${a}.`;
          URL.revokeObjectURL(save.href);
          save.href = URL.createObjectURL(new Blob([made.bytes], { type: 'application/pdf' }));
          paint((g, c, w, h) => {
            g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
            g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
            g.fillStyle = '#29120d'; g.font = `${state.size * w / 300}px Helvetica, Arial, sans-serif`; g.fillText(state.text, state.x * w / 300, h - state.y * h / 200);
            g.strokeStyle = c.gold; g.lineWidth = 1.5; g.setLineDash([4, 4]);
            const x = state.x * w / 300, y = h - state.y * h / 200;
            g.beginPath(); g.moveTo(x, h); g.lineTo(x, y); g.lineTo(0, y); g.stroke(); g.restore();
          });
        }
        s.clean = () => URL.revokeObjectURL(save.href);
        go();
      }
    },

    'VF64-metal': {
      title: 'Keep what the sum drops',
      say: 'Add a small number to a big one, over and over. A 32-bit number runs out of digits and drops the small part. A second 32-bit number can hold on to what the first one dropped.',
      note: 'The real one runs this on the GPU, and also has a mode that rounds exactly like 64-bit hardware.',
      make(view, desk, s) {
        const paint = picture(view, s, 300, 150), out = says();
        const big = el('input', { type: 'text', inputMode: 'decimal', value: '100000', maxLength: 10, oninput: go }), small = el('input', { type: 'text', inputMode: 'decimal', value: '0.001', maxLength: 10, oninput: go });
        const times = el('input', { type: 'range', min: 0, max: 6, step: 1, value: 5, oninput: go });
        desk.append(field('Start with', big), field('Add', small), field('This many times', times), out);
        function go() {
          const n = 10 ** +times.value, ok = t => /^\d+(\.\d+)?$/.test(t.trim());
          if (!ok(big.value) || !ok(small.value)) { out.textContent = 'Plain numbers only, such as 0.001.'; return paint(() => {}); }
          const r = core.accumulate(big.value.trim(), small.value.trim(), n), print = v => v.toFixed(6);
          const exact = r.exact.includes('.') ? r.exact : r.exact + '.', full = exact + '0'.repeat(Math.max(0, 6 - exact.split('.')[1].length));
          const rows = [['one 32-bit number', print(r.one)], ['two of them', print(r.both)], ['exact', full.slice(0, full.indexOf('.') + 7)]];
          const off = Math.abs(r.one - +r.exact), rest = Math.abs(r.both - +r.exact), tell = v => v < 5e-7 ? 'right to six places' : `off by ${+v.toPrecision(3)}`;
          out.replaceChildren(el('strong', {}, `One is ${tell(off)}.`), ` Two are ${tell(rest)}, after ${n.toLocaleString('en')} ${n === 1 ? 'addition' : 'additions'}. The pair holds ${r.pair[0]} and ${+r.pair[1].toPrecision(4)}.`);
          paint((g, c, w) => rows.forEach(([label, text], i) => {
            const y = 30 + i * 52, good = core.agree(text, rows[2][1]), size = Math.min(27, 440 / text.length);
            type(g, 14); g.textAlign = 'center'; g.fillStyle = c.soft; g.fillText(label, w / 2, y - 16);
            mono(g, size); g.textAlign = 'left';
            const step = g.measureText('0').width, x = w / 2 - step * text.length / 2;
            [...text].forEach((ch, k) => { g.fillStyle = k < good ? c.rice : c.rose; g.fillText(ch, x + k * step, y + 10); if (k >= good && ch !== '.') g.fillRect(x + k * step + 1, y + 15, step - 2, 2); });
          }));
        }
        go();
      }
    },

    memo: {
      title: 'Write a line, read a page',
      say: 'Nothing in the log is ever edited. What you read is worked out from it each time, and stays about a page long. Older lines share a range, and the weightiest ones speak for it.',
      note: 'The real one is a single Python file and a text log.',
      make(view, desk, s) {
        const log = [['! editor: vim', 6], ['set up the repo', 5], ['* write the parser', 6], ['parser reads the first file', 5], ['found the bug: a missing newline', 8], ['x #2 done', 5], ['* test it on a big file', 6], ['! editor: helix', 6], ['tests pass', 5]].map(([text, weight]) => ({ text, weight }));
        const routine = ['ran the tests', 'fixed a typo', 'read the parser again', 'renamed a variable', 'updated a dependency', 'answered an issue', 'tidied the build', 'wrote a comment'];
        const paint = picture(view, s, 290, 170), page = el('pre', { tabIndex: 0, 'aria-label': 'What memo prints' }), out = says(), rand = random(4);
        const text = el('input', { type: 'text', maxLength: 88, placeholder: 'something that happened', 'aria-label': 'A line for the log' });
        const weight = el('input', { type: 'range', min: 0, max: 9, value: 5, oninput: () => { label.textContent = 'Weight ' + weight.value; } }), label = el('span', {}, 'Weight 5');
        const add = (t, w) => log.push({ text: t, weight: w });
        desk.append(el('form', { className: 'write', onsubmit: e => { e.preventDefault(); if (text.value.trim()) { add(text.value.trim(), +weight.value); text.value = ''; go(); } } }, text, button('Append', null, { type: 'submit' })),
          el('label', { className: 'field' }, label, weight),
          el('p', { className: 'hint' }, 'Start with ! key: value for a fact, * for a task, x #6 to close one.'), page, out,
          el('div', { className: 'set' }, button('Live through 100 more', () => { for (let i = 0; i < 100; i++) add(routine[rand() * routine.length | 0], 4 + (rand() * 3 | 0)); go(); })));
        function go() {
          const { page: lines, ranges, recent } = core.projection(log);
          page.textContent = lines.join('\n');
          const size = t => t.reduce((n, l) => n + l.length + 1, 0);
          out.textContent = `${log.length} lines in the log, ${size(log.map(l => l.text)).toLocaleString('en')} characters. The page is ${size(lines).toLocaleString('en')}.`;
          paint((g, c, w, h) => {
            // Every line of the log is a bar, as tall as its weight. Under it, who speaks for whom.
            const step = Math.min(14, w / log.length), x = i => (w - step * log.length) / 2 + i * step, heads = new Set([...ranges.flatMap(r => r.heads), ...recent].map(l => l.id));
            log.forEach((l, i) => { const tall = 14 + l.weight * 9, kind = /^[!*]/.test(l.text); g.fillStyle = kind ? c.sky : heads.has(i) ? c.gold : c.rice; g.globalAlpha = kind || heads.has(i) ? 1 : .35; g.fillRect(x(i), 118 - tall, Math.max(.9, step * .68), tall); });
            g.globalAlpha = 1; g.strokeStyle = c.soft; g.lineWidth = 1.5;
            [...ranges.map(r => [r.from, r.to]), [recent[0]?.id ?? 0, log.length - 1]].forEach(([a, b]) => { g.beginPath(); g.moveTo(x(a) + 1, 126); g.quadraticCurveTo((x(a) + x(b + 1)) / 2, 126 + Math.min(34, 8 + (b - a) * step * .16), x(b + 1) - step * .32, 126); g.stroke(); });
          });
        }
        go();
      }
    },

    sectorc: {
      title: 'Compile it, then read it back',
      say: 'Write some arithmetic. It becomes ARM64 machine code, eight hex digits to an instruction. A small processor in this page then reads those numbers and runs them, without seeing your C.',
      note: 'The real one starts from hex you can check by hand, builds a Forth from it, and writes the C compiler in that.',
      make(view, desk, s) {
        const paint = picture(view, s, 290, 176), out = says(), list = el('pre', { tabIndex: 0, 'aria-label': 'Instructions' });
        const source = el('input', { type: 'text', value: '(2 + 5) * 6', maxLength: 44, spellcheck: false, autocomplete: 'off', oninput: go, 'aria-label': 'Arithmetic to compile' });
        let words = [], ran, at = 0;
        const step = button('Step', () => { s.stopLoop(); at = at >= words.length - 1 ? 0 : at + 1; tell(); });
        const play = () => { if (still()) { at = words.length - 1; return tell(); } at = 0; tell(); let last = performance.now(); s.loop(now => { if (now - last > 260) { last = now; at++; tell(); } return at < words.length - 1; }); };
        desk.append(el('div', { className: 'code' }, el('span', {}, 'return'), source, el('span', {}, ';')), list, out, el('div', { className: 'set' }, step, button('Run', () => words.length && play())));
        function go() {
          s.stopLoop();
          try { words = core.compile(source.value); ran = core.run(words.map(w => w.word)); play(); }
          catch (e) { words = []; out.textContent = e.message; list.textContent = ''; step.disabled = true; paint(() => {}); }
        }
        function tell() {
          const now = ran.trace[at], done = at === words.length - 1, hex = w => w.word.toString(16).padStart(8, '0');
          step.disabled = false;
          list.replaceChildren(...words.map((w, i) => { const line = `${hex(w)}  ${w.asm}\n`; return i === at ? el('mark', {}, line) : line; }));
          const mark = list.querySelector('mark'); list.scrollTop = Math.max(0, mark.offsetTop - list.offsetTop - list.clientHeight / 2);
          out.replaceChildren(done ? el('strong', {}, `It returns ${ran.w0}.`) : `w0 holds ${now.w0}. ${now.stack.length ? 'Put by: ' + now.stack.join(', ') + '.' : 'Nothing put by.'}`,
            done && ran.code !== ran.w0 ? ` A program can only hand back one byte, so the shell would see ${ran.code}.` : '');
          paint((g, c, w, h) => {
            const cols = words.length > 18 ? 4 : words.length > 8 ? 3 : 2, rows = Math.min(8, Math.ceil(words.length / cols)), first = Math.max(0, Math.min(Math.ceil(words.length / cols) - rows, Math.floor(at / cols) - 3)) * cols;
            const size = cols === 4 ? 13 : cols === 3 ? 16 : 20, wide = w / cols, tall = size * 1.42;
            mono(g, size); g.textAlign = 'center';
            words.slice(first, first + rows * cols).forEach((word, k) => {
              const i = first + k, x = (k % cols + .5) * wide, y = h * .4 - rows * tall / 2 + (Math.floor(k / cols) + .78) * tall;
              g.globalAlpha = i <= at ? 1 : .42; g.fillStyle = i === at ? c.gold : c.rice; g.fillText(hex(word), x, y);
            });
            g.globalAlpha = 1; type(g, 34, 700); g.fillStyle = c.rice; g.fillText(String(now.w0), w / 2, h - 6);
          });
        }
        go();
      }
    },

    'nn.zig': {
      title: 'Teach it a sentence',
      say: 'It starts with random weights and learns to guess the next letter from the last five. All the positions go through in one multiply. The square is the weights changing. The curve is how wrong it is.',
      note: 'The real one is a small transformer in Zig, trained on dialogue.',
      make(view, desk, s) {
        const paint = picture(view, s, 290, 150), out = says(), heard = el('p', { className: 'heard' });
        const text = el('input', { type: 'text', value: 'Build with intent. Ship small. Leave room to think. ', maxLength: 90, onchange: begin });
        const pause = button('Pause', () => { if (s.looping) { s.stopLoop(); pause.textContent = 'Go on'; } else go(); });
        desk.append(field('The sentence', text), heard, out, el('div', { className: 'set' }, pause, button('Start again', begin)));
        let net, losses, before;
        function tell() {
          const said = net.recite(), want = text.value, right = [...want].filter((c, i) => c === said[i]).length;
          heard.replaceChildren(...[...said].map((c, i) => c === want[i] ? c : el('i', {}, c)));
          out.textContent = `${net.steps} steps. ${right} of ${want.length} letters right.`;
          s.redraw?.();
        }
        function go() {
          pause.textContent = 'Pause';
          let last = 0;
          s.loop(now => {
            // One step a frame. It could go faster, but then there would be nothing to see.
            losses.push(net.step());
            const done = losses[losses.length - 1] <= .04 || losses.length >= 1500;
            if (done || now - last > 120) { last = now; tell(); }
            if (done) { pause.textContent = 'Done'; pause.disabled = true; }
            return !done;
          });
        }
        function begin() {
          s.stopLoop(); pause.disabled = false;
          if (new Set(text.value).size < 2) { heard.textContent = ''; out.textContent = 'It needs at least two different letters.'; pause.disabled = true; return; }
          net = core.net(text.value); losses = [net.loss()]; before = losses[0];
          paint((g, c, w, h) => {
            const side = 132, cw = side / net.hidden, ch = side / net.rows, y0 = (h - side) / 2;
            net.p.W.forEach((v, i) => { g.globalAlpha = Math.min(1, Math.abs(v) * 1.1); g.fillStyle = v > 0 ? c.rice : c.sky; g.fillRect(6 + i % net.hidden * cw, y0 + (i / net.hidden | 0) * ch, cw + .2, ch + .2); });
            g.globalAlpha = .5; g.strokeStyle = c.soft; g.lineWidth = 1.2; g.beginPath(); g.moveTo(158, y0); g.lineTo(158, y0 + side); g.lineTo(w - 6, y0 + side); g.stroke();
            g.globalAlpha = 1; g.strokeStyle = c.gold; g.lineWidth = 3; g.beginPath();
            const n = losses.length, span = Math.max(120, n), jump = Math.max(1, n / 240);
            for (let i = 0; i < n; i += jump) { const l = losses[i | 0]; g.lineTo(162 + i / span * (w - 172), y0 + side - 4 - Math.min(1, l / before) * (side - 10)); }
            g.stroke();
          });
          tell(); go();
        }
        begin();
      }
    },

    walsync: {
      title: 'Lose the machine, keep the data',
      say: 'New rows go on the end of a log. Every few seconds the new part of the log is copied to the bucket. A snapshot is a fresh copy of the whole database, and the log starts over.',
      note: 'The real one is Python, copying a live SQLite file to any S3 store.',
      make(view, desk, s) {
        let state = core.wal(), n = 0, lost = null;
        const paint = picture(view, s, 290, 176), out = says(), objects = el('pre', { tabIndex: 0, 'aria-label': 'The bucket' });
        const write = button('Write a row', () => { core.write(state, ++n); lost = null; go(); }), snap = button('Snapshot', () => { core.snapshot(state); lost = null; go(); });
        const kill = button('Lose the machine', () => {
          if (state.alive) { state.alive = false; }
          else { const had = state.db.length + state.log.length; state = core.restore(state.bucket); lost = had - state.db.length - state.log.length; }
          go();
        });
        desk.append(el('div', { className: 'set' }, write, snap, kill), objects, out);
        for (let i = 0; i < 4; i++) core.write(state, ++n);
        core.copy(state); core.write(state, ++n);
        const timer = setInterval(() => { if (state.alive && core.copy(state)) go(); }, 3500);
        s.clean = () => clearInterval(timer);
        function go() {
          const all = state.db.length + state.log.length, waiting = state.log.length - state.copied;
          write.disabled = snap.disabled = !state.alive; kill.textContent = state.alive ? 'Lose the machine' : 'Restore on a new one';
          objects.textContent = state.bucket.slice(-6).map(o => `${o.name.padEnd(15)} ${o.rows.length} ${o.rows.length === 1 ? 'row' : 'rows'}`).join('\n');
          out.textContent = !state.alive ? `The machine is gone, and ${waiting ? `${waiting} ${waiting === 1 ? 'row' : 'rows'} had not been copied` : 'everything had been copied'}.`
            : lost !== null ? (lost ? `Back with ${all} rows. ${lost} lost.` : `Back with all ${all} rows.`)
              : waiting ? `${all} rows here. ${waiting} not copied yet.` : `${all} rows here, all of them safe.`;
          paint((g, c, w, h) => {
            const cell = 11, cols = 8, grid = (list, x, y, colour) => list.forEach((_, i) => { g.fillStyle = colour(i); g.fillRect(x + i % cols * (cell + 2), y + Math.floor(i / cols) * (cell + 2), cell, cell); });
            type(g, 15); g.textAlign = 'left'; g.fillStyle = c.soft; g.fillText('machine', 14, 24); g.fillText('bucket', 172, 24);
            g.strokeStyle = c.soft; g.lineWidth = 1.5; g.setLineDash(state.alive ? [] : [4, 5]); g.strokeRect(14, 34, 116, 118); g.setLineDash([]);
            if (state.alive) grid([...state.db, ...state.log].slice(-64), 20, 40, i => { const k = i + Math.max(0, all - 64); return k < state.db.length ? c.rice : k < state.db.length + state.copied ? c.sky : c.gold; });
            else { g.strokeStyle = c.rose; g.lineWidth = 4; g.beginPath(); g.moveTo(52, 73); g.lineTo(92, 113); g.moveTo(92, 73); g.lineTo(52, 113); g.stroke(); }
            state.bucket.slice(-7).forEach((o, i) => {
              const y = 36 + i * 17, seg = o.offset !== undefined, live = o.gen === state.gen;
              g.globalAlpha = live ? 1 : .32; g.fillStyle = seg ? c.sky : c.rice; g.fillRect(172, y, Math.min(100, 12 + o.rows.length * 6), 12);
            });
            g.globalAlpha = 1; g.strokeStyle = c.soft; g.lineWidth = 2; g.beginPath(); const back = !state.alive; g.moveTo(139, 93); g.lineTo(163, 93); g.moveTo(back ? 147 : 155, 86); g.lineTo(back ? 139 : 163, 93); g.lineTo(back ? 147 : 155, 100); g.stroke();
          });
        }
        go();
      }
    },

    skein: {
      title: 'Nobody knows where they are',
      say: 'Each drone guesses its own position, and the guess drifts. A line joins where it is to where it thinks it is. The beacons on the left can only correct the drones near them.',
      note: 'The real one is a 3D simulator in Rust, with maps, collisions and proper filters.',
      make(view, desk, s) {
        const swarm = core.swarm(), paint = picture(view, s, 326, 326), out = says(), rand = random(9);
        for (let i = 0; i < 90; i++) core.fly(swarm);
        const share = button('Share positions', () => { swarm.share = !swarm.share; tell(); });
        const ahead = seconds => { for (let i = 0; i < seconds * 30; i++) core.fly(swarm); tell(); s.redraw(); };
        desk.append(el('div', { className: 'set' }, share, button('Move the goal', () => { let g; do { const a = rand() * 6.283, r = .2 + rand() * .5; g = [Math.cos(a) * r, Math.sin(a) * r]; } while (Math.hypot(g[0] - swarm.goal[0], g[1] - swarm.goal[1]) < .5); swarm.goal = g; swarm.stamp++; tell(); if (still()) s.redraw(); }),
          still() ? button('On five seconds', () => ahead(5)) : null), out);
        function tell() {
          share.setAttribute('aria-pressed', swarm.share);
          const told = core.told(swarm);
          out.replaceChildren(el('strong', {}, `${(core.lost(swarm) * 10).toFixed(1)} metres out, on average.`), told === swarm.drones.length ? ' All of them know where the goal is.' : ` ${told} of ${swarm.drones.length} have heard where the goal is now. Only two can see it.`);
        }
        paint((g, c, w) => {
          const at = ([x, y]) => [w / 2 + x * w * .47, w / 2 + y * w * .47], dot = (p, r) => { g.beginPath(); g.arc(...at(p), r, 0, 7); };
          g.strokeStyle = c.rice; g.lineWidth = .7; g.globalAlpha = .17;
          swarm.drones.forEach((a, i) => swarm.drones.slice(i + 1).forEach(b => { if (Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < swarm.reach) { g.beginPath(); g.moveTo(...at(a.p)); g.lineTo(...at(b.p)); g.stroke(); } }));
          g.globalAlpha = 1; g.fillStyle = c.sky; swarm.beacons.forEach(b => { const [x, y] = at(b); g.fillRect(x - 5, y - 5, 10, 10); });
          g.strokeStyle = c.gold; g.lineWidth = 2.5; dot(swarm.goal, 13); g.stroke(); dot(swarm.goal, 4); g.fillStyle = c.gold; g.fill();
          for (const d of swarm.drones) {
            g.strokeStyle = c.rose; g.lineWidth = 1.8; g.beginPath(); g.moveTo(...at(d.p)); g.lineTo(...at(d.e)); g.stroke();
            dot(d.e, 3.4); g.stroke();
            g.fillStyle = d.informed ? c.gold : d.news.stamp === swarm.stamp ? c.leaf : c.soft; dot(d.p, 6); g.fill();
          }
        });
        tell();
        let last = 0, clock = 0, before = 0;
        if (!still()) s.loop(now => {
          clock += Math.min(60, now - (before || now)); before = now;
          let moved = false;
          while (clock > 33) { clock -= 33.4; core.fly(swarm); moved = true; }
          if (moved) s.redraw();
          if (now - last > 400) { last = now; tell(); }
          return true;
        });
      }
    },

    telekit: {
      title: 'A screen is an expression',
      say: 'Each part is a function that gives back a string of HTML. Change something and the whole screen is written again. The switches on the floor work too.',
      note: 'The real one paints itself from the theme Telegram hands it, and has a page of its own at lulzx.com/telekit/demo.',
      make(view, desk, s) {
        const state = { name: 'Settings', theme: 0, alerts: true, digest: 0 }, digests = ['Daily', 'Weekly', 'Never'], themes = ['Day', 'Night', 'Rose'];
        const phone = el('div', { className: 'phone' }), code = el('pre', { tabIndex: 0, 'aria-label': 'The expression' }), out = says();
        view.append(phone);
        const act = { alerts() { state.alerts = !state.alerts; }, digest() { state.digest = (state.digest + 1) % 3; }, theme() { state.theme = (state.theme + 1) % 3; } };
        const run = name => { act[name]?.(); go(); };
        // A press on the little screen is not a press on the floor.
        for (const kind of ['pointerdown', 'pointerup']) phone.addEventListener(kind, e => e.stopPropagation());
        phone.addEventListener('click', e => run(e.target.closest('[data-action]')?.dataset.action));
        const alerts = button('Notifications', () => run('alerts'));
        desk.append(field('Title', el('input', { type: 'text', value: state.name, maxLength: 18, oninput: e => { state.name = e.target.value; go(); } })), el('div', { className: 'set' }, alerts, button('Digest', () => run('digest')), button('Theme', () => run('theme'))), code, out);
        function go() {
          const { titleBar, section, row } = core;
          const html = titleBar(state.name, 'Everything this bot will do for you') + section([
            row({ glyph: '#ff9500', label: 'Notifications', toggle: state.alerts, action: 'alerts' }),
            row({ glyph: '#5856d6', label: 'Digest', value: digests[state.digest], chevron: true, action: 'digest' }),
            row({ glyph: '#34a5a0', label: 'Theme', value: themes[state.theme], chevron: true, action: 'theme' })]);
          phone.innerHTML = html; phone.dataset.theme = themes[state.theme].toLowerCase();
          alerts.setAttribute('aria-pressed', state.alerts);
          code.textContent = `titleBar(${JSON.stringify(state.name)}, "Everything…") +\nsection([\n  row({ label: "Notifications", toggle: ${state.alerts} }),\n  row({ label: "Digest", value: "${digests[state.digest]}" }),\n  row({ label: "Theme", value: "${themes[state.theme]}" })\n])`;
          out.textContent = `${html.length} characters of HTML, written in one go.`;
        }
        go();
      }
    }
  };

  // ---- opening and closing ----
  // The picture and the controls are put on the page by different hands, so
  // whichever arrives first opens the model and the panel closes it.
  const open = new Map();
  function session(name) {
    if (open.has(name)) return open.get(name);
    let frame = 0;
    const view = el('div', { className: 'live-view' }), desk = el('div', { className: 'desk' });
    const s = {
      view, desk, looping: false,
      stopLoop() { cancelAnimationFrame(frame); s.looping = false; },
      loop(turn) { s.stopLoop(); s.looping = true; const go = now => { if (turn(now)) frame = requestAnimationFrame(go); else s.looping = false; }; frame = requestAnimationFrame(go); }
    };
    open.set(name, s);
    // Colours come from the page, so the first look waits until the picture is on it.
    s.start = () => { if (s.started || !view.isConnected || !desk.isConnected) return; s.started = true; kinds[name].make(view, desk, s); };
    s.theme = new MutationObserver(() => s.redraw?.());
    s.theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return s;
  }
  function close(name) {
    const s = open.get(name);
    if (!s) return;
    s.stopLoop(); s.clean?.(); s.theme.disconnect(); open.delete(name);
  }
  root.Models = { core, session, close, about: Object.fromEntries(Object.entries(kinds).map(([k, { title, say, note }]) => [k, { title, say, note }])) };
})(globalThis);
