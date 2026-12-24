/* One line around every dot.
 *
 * weave(text, count) lays out `count` dots, then looks for an arrangement of
 * turns that a single closed line can follow. It guesses, a checker counts the
 * lines, and it stops at the first guess that comes back as one. The guesses
 * are seeded by the text, so the same words always give the same drawing.
 */
(root => {
  // ---- a small deterministic random source, seeded by a string ----
  function hash(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    return h >>> 0;
  }
  function random(seed) {
    return () => {
      seed = seed + 0x6d2b79f5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // ---- dots ----
  // An n by n square with the same staircase cut from each corner. A staircase
  // that is its own mirror image is a set of distinct odd hooks, so every
  // silhouette here has all eight symmetries of the square.
  const cuts = [];
  (function hooks(max, list) {
    cuts.push(list);
    for (let h = max; h > 0; h -= 2) hooks(h - 2, [...list, h]);
  })(17, []);
  const stairs = cuts.map(list => {
    const cells = new Set();
    list.forEach((hook, i) => {
      const arm = (hook - 1) / 2;
      for (let j = 0; j <= arm; j++) { cells.add(i + ',' + (i + j)); cells.add((i + j) + ',' + i); }
    });
    const valid = list.every((h, i) => !i || h <= list[i - 1] - 2);
    const depth = list.length ? (list[0] + 1) / 2 : 0;
    return { cells, size: list.reduce((a, b) => a + b, 0), depth, valid };
  }).filter(s => s.valid);

  // Only odd grids close in one line with quarter-turn symmetry: the line needs
  // a dot at the centre to turn about. Those hold 4k + 1 dots.
  const drawable = count => Math.max(5, Math.round((count - 1) / 4) * 4 + 1);
  function layout(count, rand) {
    const options = [];
    for (let n = 3; n * n <= count * 1.9 + 4; n += 2) {
      const cut = (n * n - count) / 4;
      for (const s of stairs) if (s.size === cut && n > 2 * s.depth) options.push([n, s]);
    }
    if (!options.length) return layout(count + 4, rand); // 17: no staircase has two cells
    const trimmed = options.filter(([, s]) => s.size);
    const [n, s] = (trimmed.length ? trimmed : options)[Math.floor(rand() * (trimmed.length || options.length))];
    const dots = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
      if (!s.cells.has(Math.min(x, n - 1 - x) + ',' + Math.min(y, n - 1 - y))) dots.push([x, y]);
    return { n, dots };
  }

  // ---- lines ----
  // Around each dot are four arcs, joining neighbouring sides (N E S W).
  // Between two dots the lines either cross, or a turn sends each one back.
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  function trace(n, at, turned) {
    const seen = new Uint8Array(at.length * 4), loops = [];
    for (let start = 0; start < seen.length; start++) {
      if (at[start >> 2] < 0 || seen[start]) continue;
      // Arc k of a dot joins side k to side k+1. `forward` leaves by side k+1.
      let cell = start >> 2, arc = start & 3, forward = true;
      const loop = [];
      do {
        seen[cell * 4 + arc] = 1;
        loop.push([cell, arc, forward]);
        const side = forward ? arc + 1 & 3 : arc;
        if (turned(cell, side)) arc = forward ? side : side + 3 & 3;
        else {
          cell += DX[side] + DY[side] * n;
          const entry = side + 2 & 3;
          // Crossing over also reverses the sense: clockwise round one dot
          // is anticlockwise round the next.
          arc = forward ? entry + 3 & 3 : entry;
          forward = !forward;
        }
        if (loop.length > seen.length) throw new Error('A line failed to close');
      } while (!(cell * 4 + arc === start && forward));
      loops.push(loop);
      if (loops.length > 1 && trace.quick) return loops;
    }
    return loops;
  }

  // One closed line cannot have all eight symmetries of the square, because each
  // diagonal would have to meet it exactly twice. A quarter turn is the most it
  // can keep. If that search runs dry, settle for a half turn, then for nothing.
  const same = (x, y) => [x, y], half = (x, y, m) => [m - x, m - y];
  const quarter = (x, y, m) => [m - y, x], back = (x, y, m) => [y, m - x];
  const SYMMETRIES = [[same, quarter, half, back], [same, half], [same]];

  // `ground` keeps the dots where they are while the text changes the line.
  function weave(text, count, ground) {
    const rand = random(hash(text));
    const { n, dots } = ground || layout(drawable(count), rand);
    const at = new Int16Array(n * n).fill(-1);
    dots.forEach(([x, y], i) => { at[y * n + x] = i; });
    const has = (x, y) => x >= 0 && y >= 0 && x < n && y < n && at[y * n + x] >= 0;
    // A turn is stored at the midpoint between two dots, in doubled coordinates.
    const joints = [];
    for (const [x, y] of dots) for (const s of [1, 2]) if (has(x + DX[s], y + DY[s])) joints.push([2 * x + DX[s], 2 * y + DY[s]]);
    const width = 2 * n - 1, key = (x, y) => y * width + x;
    let turns = new Set(), tries = 0, symmetry = 0, loops;
    const turned = (cell, side) => {
      const x = cell % n, y = cell / n | 0;
      return !has(x + DX[side], y + DY[side]) || turns.has(key(2 * x + DX[side], 2 * y + DY[side]));
    };
    search: for (const [level, group] of SYMMETRIES.entries()) {
      const orbits = new Map();
      for (const [x, y] of joints) {
        const orbit = [...new Set(group.map(f => key(...f(x, y, width - 1))))];
        orbits.set(Math.min(...orbit), orbit);
      }
      trace.quick = true;
      for (let k = 0; k < 600; k++) {
        tries++;
        symmetry = level;
        const density = .2 + rand() * .35;
        turns = new Set();
        for (const orbit of orbits.values()) if (rand() < density) orbit.forEach(t => turns.add(t));
        loops = trace(n, at, turned);
        if (loops.length === 1) break search;
      }
    }
    // Never needed so far, always sufficient: a turn where two lines meet joins them.
    trace.quick = false;
    if (loops.length > 1) turns = new Set();
    loops = trace(n, at, turned);
    while (loops.length > 1) {
      for (const [x, y] of joints) {
        turns.add(key(x, y));
        const next = trace(n, at, turned);
        if (next.length < loops.length) loops = next; else turns.delete(key(x, y));
        if (loops.length === 1) break;
      }
    }
    return { n, dots, tries, symmetry, turns: turns.size, crossings: joints.length - turns.size, lines: loops.length,
      crossed: Uint8Array.from(joints, ([x, y]) => turns.has(key(x, y)) ? 0 : 1), curves: curves(n, loops[0], turned),
      arcs: loops[0].map(([cell, arc, forward]) => [at[cell], arc, forward]) };
  }

  // ---- switches ----
  // Every place where two dots meet is a switch: crossed, or turned back. These
  // take the switches as given and say what the line does about it.
  const tables = new WeakMap();
  function joints(ground) {
    if (tables.has(ground.dots)) return tables.get(ground.dots);
    const { n, dots } = ground, at = new Int16Array(n * n).fill(-1), list = [], side = new Int16Array(dots.length * 4).fill(-1);
    dots.forEach(([x, y], i) => { at[y * n + x] = i; });
    // The same order as weave() uses: each dot in turn, its east side, then its south.
    dots.forEach(([x, y], a) => { for (const s of [1, 2]) {
      const u = x + DX[s], v = y + DY[s], b = u >= 0 && v >= 0 && u < n && v < n ? at[v * n + u] : -1;
      if (b < 0) continue;
      side[a * 4 + s] = side[b * 4 + (s + 2 & 3)] = list.length;
      list.push({ a, b, side: s, x: x + 1 + DX[s] / 2, y: y + 1 + DY[s] / 2 });
    } });
    const table = { at, list, side };
    tables.set(dots, table);
    return table;
  }
  // Follow the line through the switches. `owner` says which loop has each arc.
  function tie(ground, crossed) {
    const { n, dots } = ground, { at, side } = joints(ground);
    const turned = (cell, s) => { const j = side[at[cell] * 4 + s]; return j < 0 || !crossed[j]; };
    trace.quick = false;
    const owner = new Int16Array(dots.length * 4);
    const loops = trace(n, at, turned).map((loop, i) => {
      const arcs = loop.map(([cell, arc, forward]) => { owner[at[cell] * 4 + arc] = i; return [at[cell], arc, forward]; });
      return { n, dots, arcs, curves: curves(n, loop, turned) };
    });
    return { n, dots, crossed, owner, loops };
  }
  // The four arcs that meet at a switch: two of one dot, two of the other.
  const meeting = ({ a, b, side: s }) => [a * 4 + s, a * 4 + (s + 3 & 3), b * 4 + (s + 2 & 3), b * 4 + (s + 1 & 3)];
  // Separate a set of dots from the rest, and leave one line round every
  // connected piece on either side. Where two different loops meet, throwing the
  // switch always joins them, so one pass over the switches is enough.
  function gather(ground, crossed, wanted) {
    const { list } = joints(ground), next = Uint8Array.from(crossed);
    list.forEach((q, j) => { if (wanted.has(q.a) !== wanted.has(q.b)) next[j] = 0; });
    const { owner, loops } = tie(ground, next), parent = loops.map((_, i) => i);
    const root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    list.forEach((q, j) => {
      if (wanted.has(q.a) !== wanted.has(q.b)) return;
      const [first, ...others] = [...new Set(meeting(q).map(arc => root(owner[arc])))];
      if (!others.length) return;
      next[j] ^= 1;
      parent[others[0]] = first;
    });
    return next;
  }
  // Switches as text, for an address: how many dots, then six switches a letter.
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function encode(ground, crossed) {
    let text = ground.dots.length + '.';
    for (let i = 0; i < crossed.length; i += 6) {
      let v = 0;
      for (let k = 0; k < 6; k++) v |= (crossed[i + k] || 0) << k;
      text += LETTERS[v];
    }
    return text;
  }
  function decode(ground, text) {
    const need = joints(ground).list.length, [count, body = ''] = String(text).split('.');
    if (+count !== ground.dots.length || body.length !== Math.ceil(need / 6) || !/^[\w-]+$/.test(body)) return null;
    return Uint8Array.from({ length: need }, (_, i) => LETTERS.indexOf(body[i / 6 | 0]) >> i % 6 & 1);
  }

  // ---- the pen ----
  // Straight through a crossing at 45 degrees, square on at a turn.
  const R = .5, WALL = .41, H = Math.SQRT1_2;
  function curves(n, loop, turned) {
    const end = (cell, arc, side, turn) => {
      const x = cell % n + 1, y = (cell / n | 0) + 1, r = turn ? WALL : R;
      return [x + DX[side] * r, y + DY[side] * r];
    };
    return loop.map(([cell, arc, forward]) => {
      const a = forward ? arc : arc + 1 & 3, b = forward ? arc + 1 & 3 : arc;
      const ta = turned(cell, a), tb = turned(cell, b);
      const p = end(cell, arc, a, ta), q = end(cell, arc, b, tb);
      const diagonal = [(DX[b] - DX[a]) * H, (DY[b] - DY[a]) * H];
      const u = ta ? [DX[b], DY[b]] : diagonal, v = tb ? [-DX[a], -DY[a]] : diagonal;
      const h = .39 * Math.hypot(q[0] - p[0], q[1] - p[1]);
      return [p[0], p[1], p[0] + u[0] * h, p[1] + u[1] * h, q[0] - v[0] * h, q[1] - v[1] * h, q[0], q[1]];
    });
  }
  // Browsers measure curves to a tolerance in user units, so a unit-sized drawing
  // comes out short and never quite closes. Draw it at a hundred units a step.
  const UNIT = 100, r = v => +(v * UNIT).toFixed(1);
  function path(figure) {
    return 'M' + r(figure.curves[0][0]) + ' ' + r(figure.curves[0][1])
      + figure.curves.map(c => 'C' + c.slice(2).map(r).join(' ')).join('') + 'Z';
  }


  // ---- text to figure ----
  const WORDS_PER_DOT = 12;
  const plain = text => text.replace(/\s+/g, ' ').trim();
  const words = text => plain(text).split(' ').length;
  const note = text => weave(plain(text), words(text) / WORDS_PER_DOT);

  // Long enough to hide the whole line behind one dash. Used to redraw on hover.
  const reach = figure => Math.ceil(figure.curves.reduce((sum, c) => sum + Math.hypot(c[6] - c[0], c[7] - c[1]), 0) * UNIT * 1.12);

  // All the dots are one path: zero-length strokes with round caps.
  function svg(figure, stage = 'seed') {
    const d = path(figure), size = figure.n + 1, box = size * UNIT;
    return `<svg class="fig ${stage}" viewBox="0 0 ${box} ${box}" style="--n:${size};--len:${reach(figure)}" aria-hidden="true" focusable="false">`
      + `<path class="fill" d="${d}"/><path class="ghost" d="${d}"/><path class="thread" d="${d}"/>`
      + `<path class="dots" d="${figure.dots.map(([x, y]) => `M${r(x + 1)} ${r(y + 1)}h0`).join('')}"/></svg>`;
  }

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- rice flour ----
  // The same line, as loose grains. They pour along the line in order, a pointer
  // dragged through them scuffs them, and a new figure pulls them into place.
  function powder(canvas, { grains = 90000, seconds = 5 } = {}) {
    const ctx = canvas.getContext('2d');
    const rand = random(7), gauss = () => (rand() + rand() + rand() + rand() - 2) * .87;
    const x = new Float32Array(grains), y = new Float32Array(grains);
    const fx = new Float32Array(grains), fy = new Float32Array(grains);
    const tx = new Float32Array(grains), ty = new Float32Array(grains);
    const vx = new Float32Array(grains), vy = new Float32Array(grains);
    const shade = Uint8Array.from({ length: grains }, () => 130 + rand() * 125);
    const lag = Float32Array.from({ length: grains }, () => rand() * .45);
    let figure, used = 0, size = 0, scale = 1, image, pixels, mode = 'rest', began = 0, frame = 0, poured = 0, colour = 0xffffff, visible = true, loose = false;

    function aim() {
      const unit = size / (figure.n + 1), arcs = figure.curves;
      const lengths = arcs.map(c => Math.hypot(c[6] - c[0], c[7] - c[1]) * 1.06);
      const total = lengths.reduce((a, b) => a + b, 0), forDots = Math.min(figure.dots.length * 60, grains * .12) | 0;
      const breadth = Math.min(.055 * unit, 4.4 * scale);
      used = Math.min(grains, Math.round(total * unit * breadth / (scale * scale) * 2.3) + forDots);
      const onLine = used - forDots;
      let arc = 0, before = 0;
      for (let i = 0; i < onLine; i++) {
        const at = (i + rand()) / onLine * total;
        while (arc < arcs.length - 1 && at > before + lengths[arc]) before += lengths[arc++];
        const c = arcs[arc], t = Math.min(1, (at - before) / lengths[arc]), s = 1 - t;
        const a = s * s * s, b = 3 * s * s * t, e = 3 * s * t * t, g = t * t * t;
        // A hand never lays an even line: it swells and thins along the way.
        const w = breadth * (.82 + .25 * Math.sin(at * 1.7) * Math.sin(at * .43));
        tx[i] = (a * c[0] + b * c[2] + e * c[4] + g * c[6]) * unit + gauss() * w;
        ty[i] = (a * c[1] + b * c[3] + e * c[5] + g * c[7]) * unit + gauss() * w;
      }
      for (let i = onLine; i < used; i++) {
        const [dx, dy] = figure.dots[i % figure.dots.length];
        tx[i] = (dx + 1) * unit + gauss() * breadth * 1.25;
        ty[i] = (dy + 1) * unit + gauss() * breadth * 1.25;
      }
      figure.onLine = onLine;
    }
    function paint() {
      pixels.fill(0);
      const fat = scale > 1.4 ? 2 : 1, lineShown = poured * figure.onLine;
      for (let i = 0; i < used; i++) {
        if (i < figure.onLine ? i > lineShown : poured < .02) continue;
        const px = x[i] | 0, py = y[i] | 0;
        if (px < 0 || py < 0 || px >= size - 1 || py >= size - 1) continue;
        const v = shade[i] << 24 | colour, at = py * size + px;
        pixels[at] = v;
        if (fat === 2) { pixels[at + 1] = v; pixels[at + size] = v; pixels[at + size + 1] = v; }
      }
      ctx.putImageData(image, 0, 0);
    }
    function tick(now) {
      frame = 0;
      if (!visible) return;
      let busy = false;
      if (mode === 'pour') {
        const t = Math.min(1, (now - began) / (seconds * 1000));
        poured = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
        busy = t < 1;
      }
      if (mode === 'gather') {
        const t = (now - began) / 900;
        for (let i = 0; i < used; i++) {
          const k = Math.max(0, Math.min(1, (t - lag[i]) / .55)), e = 1 - (1 - k) ** 3;
          x[i] = fx[i] + (tx[i] - fx[i]) * e;
          y[i] = fy[i] + (ty[i] - fy[i]) * e;
        }
        busy = t < 1;
      }
      if (!busy && mode !== 'rest') { mode = 'rest'; poured = 1; }
      if (loose) {
        loose = false;
        for (let i = 0; i < used; i++) {
          if (!vx[i] && !vy[i]) continue;
          x[i] += vx[i]; y[i] += vy[i]; vx[i] *= .86; vy[i] *= .86;
          if (Math.abs(vx[i]) + Math.abs(vy[i]) < .08) vx[i] = vy[i] = 0; else loose = true;
        }
      }
      paint();
      if (busy || loose) wake();
    }
    const wake = () => { frame ||= requestAnimationFrame(tick); };
    function settle() { x.set(tx); y.set(ty); vx.fill(0); vy.fill(0); poured = 1; mode = 'rest'; loose = false; }
    function measure() {
      const width = canvas.clientWidth;
      if (!width) return false;
      scale = Math.min(2, devicePixelRatio || 1);
      size = canvas.width = canvas.height = Math.round(width * scale);
      image = ctx.createImageData(size, size);
      pixels = new Uint32Array(image.data.buffer);
      const [r, g, b] = getComputedStyle(canvas).color.match(/[\d.]+/g).map(Number);
      colour = (b << 16 | g << 8 | r) >>> 0;
      return true;
    }
    function draw(next, gather = false) {
      const first = !figure;
      figure = next;
      if (!size && !measure()) return;
      if (gather && !first && !still()) { fx.set(x); fy.set(y); }
      const had = used;
      aim();
      vx.fill(0); vy.fill(0); loose = false;
      if (still()) { settle(); return wake(); }
      if (gather && !first) {
        // Grains the last figure did not need come out of the ones it did.
        for (let i = had; i < used; i++) { fx[i] = fx[i % had]; fy[i] = fy[i % had]; }
        poured = 1; mode = 'gather';
      } else { x.set(tx); y.set(ty); poured = 0; mode = 'pour'; }
      began = performance.now();
      wake();
    }
    let last = null;
    function scuff(e) {
      if (still() || mode === 'gather' || !size) return;
      const box = canvas.getBoundingClientRect(), k = size / box.width;
      const px = (e.clientX - box.left) * k, py = (e.clientY - box.top) * k;
      if (last) {
        const mx = px - last[0], my = py - last[1], speed = Math.hypot(mx, my), reach = 17 * scale;
        if (speed > .5) {
          const push = Math.min(speed, 26 * scale) / speed * .3;
          for (let i = 0; i < used; i++) {
            const dx = x[i] - px, dy = y[i] - py, d = dx * dx + dy * dy;
            if (d > reach * reach) continue;
            const near = (1 - Math.sqrt(d) / reach) * (.35 + lag[i] * 1.6);
            vx[i] += mx * push * near + dx * .03 * near; vy[i] += my * push * near + dy * .03 * near;
          }
          loose = true; wake();
        }
      }
      last = [px, py];
    }
    canvas.addEventListener('pointermove', scuff);
    canvas.addEventListener('pointerleave', () => { last = null; });
    const resize = new ResizeObserver(() => {
      if (!figure || Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1)) === size) return;
      const fresh = !size;
      if (!measure()) return;
      if (fresh) return draw(figure);
      aim(); settle(); paint();
    });
    resize.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible && figure) wake(); });
    seen.observe(canvas);
    return {
      draw,
      recolour() { if (measure() && figure) { aim(); settle(); wake(); } },
      stop() { resize.disconnect(); seen.disconnect(); cancelAnimationFrame(frame); }
    };
  }

  // ---- reading ----
  // The line is as long as the note. It is drawn as far as you have read, and
  // each heading sits on it where that section starts.
  function reader(holder, article, stage) {
    const figure = note(article.textContent);
    holder.innerHTML = svg(figure, stage);
    const picture = holder.firstElementChild, thread = picture.querySelector('.thread');
    const pen = document.createElement('i');
    pen.className = 'pen';
    const chip = document.createElement('div');
    chip.className = 'chip-fig';
    chip.setAttribute('aria-hidden', 'true');
    chip.innerHTML = svg(figure, stage);
    const small = chip.querySelector('.thread');
    const nav = document.createElement('nav');
    nav.className = 'stops';
    nav.setAttribute('aria-label', 'Sections');
    const headings = [...article.querySelectorAll('h2')];
    const stops = headings.map((h, i) => {
      if (!h.id) h.id = 's-' + (h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || i);
      const a = document.createElement('a');
      a.href = '#' + h.id;
      a.innerHTML = '<span></span>';
      a.firstChild.textContent = h.textContent;
      a.addEventListener('click', e => {
        e.preventDefault();
        h.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
        h.tabIndex = -1; h.focus({ preventScroll: true });
      });
      nav.append(a);
      return a;
    });
    holder.append(nav, pen, chip);
    const length = thread.getTotalLength(), size = (figure.n + 1) * UNIT;
    const place = (el, at) => {
      const p = thread.getPointAtLength(at * length);
      el.style.left = p.x / size * 100 + '%'; el.style.top = p.y / size * 100 + '%';
    };
    let from = 0, range = 1, marks = [], frame = 0;
    function measure() {
      const top = article.getBoundingClientRect().top + scrollY;
      from = Math.max(0, top - innerHeight * .7);
      range = Math.max(1, Math.min(top + article.offsetHeight - innerHeight * .8, document.documentElement.scrollHeight - innerHeight) - from);
      marks = headings.map(h => Math.max(0, Math.min(1, (h.getBoundingClientRect().top + scrollY - innerHeight * .3 - from) / range)));
      marks.forEach((m, i) => {
        place(stops[i], m);
        stops[i].classList.toggle('left', parseFloat(stops[i].style.left) > 50);
      });
      update();
    }
    function update() {
      frame = 0;
      const at = Math.max(0, Math.min(1, (scrollY - from) / range));
      // Closed means closed: at the end there is no dash left to leave a gap.
      thread.style.strokeDasharray = small.style.strokeDasharray = at > .998 ? 'none' : `${at * length} ${length * 2}`;
      place(pen, at);
      holder.classList.toggle('closed', at > .998);
      stops.forEach((s, i) => s.classList.toggle('past', at >= marks[i] - .002));
    }
    const scroll = () => { frame ||= requestAnimationFrame(update); };
    addEventListener('scroll', scroll, { passive: true });
    const resize = new ResizeObserver(measure);
    resize.observe(article);
    addEventListener('resize', measure);
    measure();
    return { figure, stop() { removeEventListener('scroll', scroll); removeEventListener('resize', measure); resize.disconnect(); cancelAnimationFrame(frame); } };
  }
  const reckon = (figure, count) => `${count.toLocaleString('en')} words, ${figure.dots.length} dots, one line. `
    + (figure.tries === 1 ? 'The first guess closed.' : `Guess ${figure.tries} was the first to close.`);

  // Standalone note pages mark the parts; the garden calls reader() itself.
  if (root.document) addEventListener('DOMContentLoaded', () => {
    const holder = document.querySelector('[data-reader]'), article = document.querySelector('article');
    if (!holder || !article) return;
    const count = words(article.textContent);
    const { figure } = reader(holder, article, holder.dataset.reader);
    const caption = document.querySelector('[data-reckon]');
    if (caption) caption.textContent = reckon(figure, count);
  });

  root.Line = { hash, random, weave, joints, tie, gather, meeting, encode, decode, path, note, svg, words, plain, powder, reader, reckon };
})(globalThis);
