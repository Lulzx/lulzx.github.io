/* The floor: one drawing with a dot for everything on the site.
 *
 * ground()  chooses the dots. They stay put, so a place can be learned.
 * settle()  decides which thing stands on which dot.
 * mount()   draws the line in flour, keeps a natural system alive inside each
 *           region, and moves a camera over all of it. Every place where two
 *           dots meet is a switch. Drag across the floor and the switches you
 *           pass are thrown; retie() then carries the grains to the new line.
 */
(root => {
  const { random, joints, meeting } = root.Line;

  // The smallest cut-cornered odd square with a dot for each of `need` things.
  function ground(need) {
    let n = 3;
    while (n * n < need) n += 2;
    const dots = [], mid = (n - 1) / 2;
    const corners = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) corners.push([x, y, Math.abs(x - mid) + Math.abs(y - mid)]);
    // Take the corners off in rings of equal distance, whole rings only.
    const reach = [...new Set(corners.map(c => c[2]))].sort((a, b) => a - b);
    const limit = reach.find(r => corners.filter(c => c[2] <= r).length >= need);
    for (const [x, y, r] of corners) if (r <= limit) dots.push([x, y]);
    return { n, dots };
  }

  // Each region gets a wedge of the floor exactly as wide as it needs. Inside a
  // wedge, trade places while a trade brings linked things closer together.
  function settle(plan, things, regions, links) {
    const mid = (plan.n - 1) / 2, place = new Array(things.length);
    const polar = plan.dots.map(([x, y], i) => ({ i, a: (Math.atan2(y - mid, x - mid) + Math.PI * 2.75) % (Math.PI * 2), r: Math.hypot(x - mid, y - mid) }));
    const centre = polar.find(p => !p.r);
    place[things.findIndex(t => !t.region)] = centre.i;
    const around = polar.filter(p => p.r).sort((a, b) => a.a - b.a || a.r - b.r);
    // Dots left over are spread evenly round the edge of the queue, one gap at a time.
    let spare = around.length - (things.length - 1), next = 0;
    const wedges = {};
    regions.forEach(region => {
      const own = things.map((t, i) => i).filter(i => things[i].region === region);
      own.forEach(i => { place[i] = around[next++].i; });
      if (spare > 0 && own.length) { next++; spare--; }
      wedges[region] = own;
    });
    whole(plan, wedges, place);
    const near = things.map(() => []);
    for (const [a, b] of links) { near[a].push(b); near[b].push(a); }
    const far = (i, at) => near[i].reduce((sum, j) => {
      const [x, y] = plan.dots[at], [u, v] = plan.dots[place[j]];
      return sum + (x - u) ** 2 + (y - v) ** 2;
    }, 0);
    const rand = random(1);
    for (let k = 0; k < 24000; k++) {
      const wedge = wedges[regions[k % regions.length]];
      if (wedge.length < 2) continue;
      const a = wedge[rand() * wedge.length | 0], b = wedge[rand() * wedge.length | 0], pa = place[a], pb = place[b];
      const before = far(a, pa) + far(b, pb);
      place[a] = pb; place[b] = pa;
      if (far(a, pb) + far(b, pa) > before) { place[a] = pa; place[b] = pb; }
    }
    return place;
  }

  // A wedge can leave a dot stranded. Trade it for one on the edge of its own
  // region until every region is in one piece, so one line can go round it.
  function whole(plan, wedges, place) {
    const at = new Map(plan.dots.map(([x, y], d) => [x + ',' + y, d]));
    const beside = plan.dots.map(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => at.get(x + u + ',' + (y + v))).filter(d => d !== undefined));
    const owner = new Array(plan.dots.length).fill(null), holds = [];
    for (const [region, own] of Object.entries(wedges)) for (const i of own) { owner[place[i]] = region; holds[place[i]] = i; }
    const pieces = region => {
      const left = new Set(owner.flatMap((o, d) => o === region ? [d] : [])), found = [];
      for (const d of left) {
        const piece = [d]; left.delete(d);
        for (const e of piece) for (const f of beside[e]) if (left.delete(f)) piece.push(f);
        found.push(piece);
      }
      return found.sort((a, b) => b.length - a.length);
    };
    const reach = (d, piece) => Math.min(...piece.map(e => Math.hypot(plan.dots[d][0] - plan.dots[e][0], plan.dots[d][1] - plan.dots[e][1])));
    for (let round = 0; round < 60; round++) {
      const broken = Object.keys(wedges).map(region => [region, pieces(region)]).filter(([, found]) => found.length > 1);
      if (!broken.length) return;
      let best = null;
      for (const [region, [main, ...strays]] of broken) for (const stray of strays) for (const s of stray)
        for (const t of new Set(main.flatMap(d => beside[d]))) {
          const other = owner[t];
          if (!other || other === region) continue;
          const before = pieces(region).length + pieces(other).length;
          owner[s] = other; owner[t] = region;
          const after = pieces(region).length + pieces(other).length;
          owner[s] = region; owner[t] = other;
          const cost = (after - before) * 100 + reach(s, main.concat(t)) * .1 + Math.hypot(plan.dots[s][0] - plan.dots[t][0], plan.dots[s][1] - plan.dots[t][1]);
          if (!best || cost < best.cost) best = { cost, s, t };
        }
      if (!best || best.cost >= 100) return;
      const { s, t } = best, a = holds[s], b = holds[t];
      place[a] = t; place[b] = s; holds[s] = b; holds[t] = a;
      [owner[s], owner[t]] = [owner[t], owner[s]];
    }
  }

  // The order the line first reaches each dot, starting from the middle.
  function route(figure) {
    const mid = (figure.n - 1) / 2, centre = figure.dots.findIndex(([x, y]) => x === mid && y === mid);
    const start = Math.max(0, figure.arcs.findIndex(a => a[0] === centre)), order = [], first = [];
    for (let k = 0; k < figure.arcs.length; k++) {
      const arc = (start + k) % figure.arcs.length, dot = figure.arcs[arc][0];
      if (first[dot] === undefined) { first[dot] = k; order.push(dot); }
    }
    return { start, order, first };
  }

  // The path between two views that feels shortest: out, across and in at once.
  function flight(a, b, span) {
    const w0 = span / a.z, w1 = span / b.z, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
    const rho = 1.25;
    if (d < 1e-4) {
      const s = Math.abs(Math.log(w1 / w0)) / rho, sign = w1 < w0 ? -1 : 1;
      return { length: s, at: t => ({ x: b.x, y: b.y, z: span / (w0 * Math.exp(sign * rho * t * s)) }) };
    }
    const r2 = rho * rho, b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), s = (r1 - r0) / rho;
    return { length: s, at: t => {
      const k = rho * t * s + r0, u = w0 / (r2 * d) * (Math.cosh(r0) * Math.tanh(k) - Math.sinh(r0));
      return { x: a.x + u * dx, y: a.y + u * dy, z: span / (w0 * Math.cosh(r0) / Math.cosh(k)) };
    } };
  }

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const UNIT = 480; // size of one step in the layer that holds what is inside each dot

  function mount(stage, { figure, cells, regions, signs, inset, onmove, onhover, onpick, oncut }) {
    const [solid, flour, world] = [stage.querySelector('.solid'), stage.querySelector('.flour'), stage.querySelector('.world')];
    const paint = solid.getContext('2d'), dust = flour.getContext('2d');
    const { dots, n } = figure, { list: switches, side: switchAt } = joints(figure), count = dots.length * 4;

    // Every arc has a number that never changes: its dot, then which corner of
    // the dot it goes round. A figure only says where the arcs are and in what
    // order the line takes them, so one figure can turn into any other.
    let loops = [], loopOf = new Int16Array(count), step4 = new Int16Array(count), first = [];
    const geo = new Float64Array(count * 8), from = new Float64Array(count * 8), to = new Float64Array(count * 8);
    const ahead = new Uint8Array(count); // does the line take this arc from side k to side k + 1?
    function follow(tied) {
      loops = tied.loops.map(loop => {
        const { start, order } = route(loop), size = loop.arcs.length;
        return { size, order, arcs: loop.arcs.map((_, k) => { const [d, arc] = loop.arcs[(start + k) % size]; return d * 4 + arc; }) };
      });
      tied.loops.forEach(loop => loop.arcs.forEach(([d, arc, forward], i) => {
        const a = d * 4 + arc, c = loop.curves[i];
        ahead[a] = forward ? 1 : 0;
        to.set(forward ? c : [c[6], c[7], c[4], c[5], c[2], c[3], c[0], c[1]], a * 8);
      }));
      first = [];
      loops.forEach((loop, l) => loop.arcs.forEach((a, k) => { loopOf[a] = l; step4[a] = k; }));
      // A dot can lie on several loops. It belongs to the one that hugs it most.
      dots.forEach((_, d) => {
        const mine = [0, 1, 2, 3].map(k => d * 4 + k), most = mine.map(a => mine.filter(b => loopOf[b] === loopOf[a]).length);
        const l = loopOf[mine[most.indexOf(Math.max(...most))]];
        first[d] = mine.filter(a => loopOf[a] === l).sort((a, b) => step4[a] - step4[b])[0];
      });
    }
    follow(figure);
    geo.set(to);
    const along = (loop, k) => {
      const a = loop.arcs[(k % loop.size + loop.size) % loop.size], c = geo.subarray(a * 8, a * 8 + 8);
      return ahead[a] ? c : [c[6], c[7], c[4], c[5], c[2], c[3], c[0], c[1]];
    };
    const spot = (loop, k) => {
      const p = along(loop, Math.floor(k)), t = k - Math.floor(k), s = 1 - t;
      return [s ** 3 * p[0] + 3 * s * s * t * p[2] + 3 * s * t * t * p[4] + t ** 3 * p[6], s ** 3 * p[1] + 3 * s * s * t * p[3] + 3 * s * t * t * p[5] + t ** 3 * p[7]];
    };
    // The first time, the line is poured in order, one loop after another.
    const rank = new Int16Array(count), pouredAhead = Uint8Array.from(ahead), pourOrder = loops.flatMap(l => l.arcs), closes = new Array(dots.length).fill(0);
    pourOrder.forEach((a, k) => { rank[a] = k; closes[a >> 2] = Math.max(closes[a >> 2], k); });

    // The ground a dot stands for: its cell, and its corner of every gap that is
    // closed in by four dots of one region. Everywhere else the ground stops at
    // the line, so a region has the line's own coast.
    const at = new Map(dots.map((d, i) => [d.join(), i])), regionAt = (x, y) => cells[at.get(x + ',' + y)]?.region;
    const corners = dots.map(([i, j]) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].filter(([u, v]) => {
      const r = regionAt(i, j);
      return r && regionAt(i + u, j) === r && regionAt(i, j + v) === r && regionAt(i + u, j + v) === r;
    }));
    let shapes = [], plots = [], coasts = {}, whole2d = new Path2D();
    function shape() {
      whole2d = new Path2D();
      shapes = dots.map((_, d) => {
        const p = new Path2D(), g = k => geo[d * 32 + k];
        p.moveTo(g(0), g(1));
        for (let k = 0; k < 32; k += 8) p.bezierCurveTo(g(k + 2), g(k + 3), g(k + 4), g(k + 5), g(k + 6), g(k + 7));
        p.closePath(); whole2d.addPath(p);
        return p;
      });
      plots = dots.map(([i, j], d) => {
        const p = new Path2D(shapes[d]), x = i + 1, y = j + 1;
        const mine = corners[d].filter(([u, v]) => !lit || [[u, 0], [0, v], [u, v]].every(([a, b]) => lit.has(at.get(i + a + ',' + (j + b))) === lit.has(d)));
        const filled = (u, v) => mine.some(c => c[0] === u && c[1] === v);
        for (const [u, v] of mine) {
          // Where the next gap is bare, come to a point between the two cells.
          const a = u * .505, b = v * .505, side = filled(u, -v) ? [[a, 0]] : [[u * .3, v * .18], [a, 0]], end = filled(-u, v) ? [[0, b]] : [[0, b], [u * .18, v * .3]];
          const ring = [[0, 0], ...side, [a, b], ...end];
          // Wound the same way as the cell, so the two never cancel out.
          if (u * v < 0) ring.reverse();
          ring.forEach(([e, f], k) => p[k ? 'lineTo' : 'moveTo'](x + e, y + f)); p.closePath();
        }
        return p;
      });
      coasts = Object.fromEntries(regions.map(r => { const p = new Path2D(); for (const d of members[r]) p.addPath(plots[d]); return [r, p]; }));
    }

    // One table of noise serves every arc. Grains are spread along an arc by the
    // golden ratio, so any number of them is even and zooming in only adds more.
    const rand = random(7), NOISE = 16384, noise = new Float32Array(NOISE), shade = new Uint8Array(NOISE);
    for (let i = 0; i < NOISE; i++) { noise[i] = (rand() + rand() + rand() + rand() - 2) * .87; shade[i] = 130 + rand() * 125; }

    let width = 0, height = 0, scale = 1, image, pixels, quality = 1, slow = 0;
    let cam = { x: (n + 1) / 2, y: (n + 1) / 2, z: 60 }, move = null, coast = null, home = true;
    let poured = still() ? count : 0, began = 0, hot = -1, open = -1, lit = null, hush = .16, pen = null, hotSwitch = -1, tying = null, frame = 0, before = 0, seen = '';
    const bright = new Float32Array(dots.length).fill(1), trail = new Uint8Array(count), been = new Uint8Array(dots.length);
    let scuffs = [], blade = [], colours = {}, dirty = true, clock = 0, turn = 0, visible = true;

    // ---- the living part ----
    const members = Object.fromEntries(regions.map(r => [r, dots.map((_, d) => d).filter(d => cells[d]?.region === r)]));
    shape();
    const middle = Object.fromEntries(regions.map(r => [r, [0, 1].map(k => members[r].reduce((sum, d) => sum + dots[d][k] + 1, 0) / members[r].length)]));
    const systems = root.Nature, small = {};
    let floods = [];
    for (const r of regions) {
      const xs = members[r].map(d => dots[d][0] + 1), ys = members[r].map(d => dots[d][1] + 1);
      const x = Math.min(...xs) - .55, y = Math.min(...ys) - .55, w = Math.max(...xs) + .55 - x, h = Math.max(...ys) + .55 - y;
      const fine = systems[r].fine ? 92 : 46;
      small[r] = { x, y, w, h, fine, sim: systems[r].make(Math.round(w * fine), Math.round(h * fine), members[r].map(d => [(dots[d][0] + 1 - x) * fine, (dots[d][1] + 1 - y) * fine])) };
    }
    const fields = regions.filter(r => !systems[r].fine);
    if (still()) for (const r of regions) for (let i = 0; i < 150; i++) small[r].sim.step();
    function flood(region) {
      const top = floods[floods.length - 1];
      if (top && top.region === region && !top.leaving) return;
      if (!region) { floods.forEach(f => { f.leaving = true; }); return wake(); }
      const kind = systems[region], k = kind.fine ? Math.min(1, 1500 / Math.max(width, height)) : kind.long / Math.max(width, height);
      const sites = members[region].map(() => [0, 0]), f = { region, k, sites, grown: still() ? 1 : 0, leaving: false };
      place(f);
      f.sim = kind.make(Math.round(width * k), Math.round(height * k), sites);
      if (still()) for (let i = 0; i < 260; i++) f.sim.step();
      floods.push(f);
      if (floods.length > 3) floods.shift();
      wake();
    }
    // Keep the dots of a flooded region where the camera now sees them.
    function place(f) {
      const c = centre();
      members[f.region].forEach((d, i) => { f.sites[i][0] = ((dots[d][0] + 1 - cam.x) * cam.z + c.x) * f.k; f.sites[i][1] = ((dots[d][1] + 1 - cam.y) * cam.z + c.y) * f.k; });
    }
    const covered = () => floods.reduce((most, f) => Math.max(most, f.grown), 0);
    function live(gap) {
      // Sixty steps a second, whatever the display does.
      clock = Math.min(clock + gap, 34);
      while (clock >= 15) { clock -= 16.6; step(); }
    }
    function step() {
      turn++;
      for (const f of floods) { place(f); f.sim.step(); }
      if (floods.some(f => !f.leaving && f.grown === 1)) return;
      // The line systems are cheap. The three fields take turns.
      const c = centre();
      const seen = r => { const s = small[r]; return (s.x + s.w - cam.x) * cam.z + c.x > 0 && (s.x - cam.x) * cam.z + c.x < width && (s.y + s.h - cam.y) * cam.z + c.y > 0 && (s.y - cam.y) * cam.z + c.y < height; };
      for (const r of regions) if (systems[r].fine ? turn % 2 === 0 || r === 'metal' : fields[turn % fields.length] === r) if (seen(r)) small[r].sim.step();
    }

    const centre = () => { const i = inset(); return { x: (i.left + width - i.right) / 2, y: (i.top + height - i.bottom) / 2, w: width - i.left - i.right, h: height - i.top - i.bottom }; };
    const toWorld = (px, py) => { const c = centre(); return [(px - c.x) / cam.z + cam.x, (py - c.y) / cam.z + cam.y]; };
    const whole = () => { const c = centre(); return { x: (n + 1) / 2, y: (n + 1) / 2, z: Math.min(c.w, c.h) / (n + .3) }; };
    const close = dot => { const c = centre(); return { x: dots[dot][0] + 1, y: dots[dot][1] + 1, z: Math.min(cells[dot]?.region ? 620 : 330, c.w / 1.12, c.h / 1.16) }; };
    const around = list => {
      const c = centre(), xs = list.map(d => dots[d][0] + 1), ys = list.map(d => dots[d][1] + 1);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.max(118, Math.min(300, c.w / (x1 - x0 + 1.16), c.h / (y1 - y0 + 1.16))) };
    };

    function measure() {
      const box = stage.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      if (!box.width || !box.height) return;
      width = box.width; height = box.height; scale = dpr;
      for (const c of [solid, flour]) { c.width = Math.round(width * dpr); c.height = Math.round(height * dpr); }
      image = dust.createImageData(flour.width, flour.height);
      pixels = new Uint32Array(image.data.buffer);
      const style = getComputedStyle(stage), rgb = name => {
        const v = style.getPropertyValue(name).trim();
        return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
      };
      const pack = ([r, g, b]) => (b << 16 | g << 8 | r) >>> 0;
      colours = { rice: rgb('--rice'), floor: rgb('--floor'), gold: rgb('--turmeric'), ricePacked: pack(rgb('--rice')), goldPacked: pack(rgb('--turmeric')) };
      colours.paste = [colours.ricePacked, ...[1, 2, 3, 4, 5].map(i => pack(rgb('--paste-' + i)))];
    }

    // ---- retying ----
    // Each end of an arc rests on a switch, and all four ends that rest there move
    // together. That keeps the line whole at every moment of the change.
    const PASTE = 6, hue = new Uint8Array(count), hueTo = new Uint8Array(count), hueAt = new Float64Array(count), kept = new Uint8Array(count);
    function retie(tied, { cut = false, near = null, first: early = false } = {}) {
      const now = performance.now(), had = loops.length;
      from.set(geo); follow(tied);
      const x = near ? near[0] : (n + 1) / 2, y = near ? near[1] : (n + 1) / 2;
      tying = { began: 0, ms: cut ? 420 : 760, wait: switches.map(q => Math.min(420, Math.hypot(q.x - x, q.y - y) * (cut ? 0 : 55))), spring: cut };
      // The biggest loop stays rice. Each piece that comes away keeps a colour of its own.
      const want = new Uint8Array(count);
      if (cut) {
        const taken = new Set();
        [...loops.keys()].sort((a, b) => loops[b].size - loops[a].size).forEach((l, i) => {
          const votes = new Array(PASTE).fill(0);
          for (const a of loops[l].arcs) votes[kept[a]]++;
          let colour = i ? votes.indexOf(Math.max(...votes)) : 0;
          if (i && taken.has(colour)) { colour = [1, 2, 3, 4, 5].find(c => !taken.has(c)) ?? 1 + i % (PASTE - 1); }
          taken.add(colour);
          for (const a of loops[l].arcs) want[a] = colour;
        });
        kept.set(want);
      }
      // The colour runs round the loop from where it was cut.
      for (const loop of loops) {
        let k0 = 0, least = Infinity;
        loop.arcs.forEach((a, k) => { const d = Math.hypot(to[a * 8] - x, to[a * 8 + 1] - y); if (d < least) { least = d; k0 = k; } });
        const pace = Math.min(16, 900 / loop.size);
        loop.arcs.forEach((a, k) => { if (hueTo[a] !== want[a]) { const far = Math.abs(k - k0); hueTo[a] = want[a]; hueAt[a] = now + Math.min(far, loop.size - far) * pace; } });
      }
      pen = open >= 0 ? [loopOf[first[open]], step4[first[open]]] : null;
      if (still() || early) { geo.set(to); hue.set(hueTo); tying = null; shape(); }
      wake();
      return had !== loops.length;
    }
    function retying(now) {
      const { ms, wait, spring } = tying;
      tying.began ||= now;
      const passed = now - tying.began;
      const ease = w => {
        const t = Math.max(0, Math.min(1, (passed - w) / ms)) - 1;
        return spring ? 1 + 2.4 * t ** 3 + 1.4 * t * t : 1 + t ** 3;
      };
      const eased = wait.map(ease), rest = ease(0);
      for (let a = 0; a < count; a++) for (const half of [0, 1]) {
        const j = switchAt[(a & ~3) + ((a & 3) + half & 3)], e = j < 0 ? rest : eased[j];
        for (let k = a * 8 + half * 4; k < a * 8 + half * 4 + 4; k++) geo[k] = from[k] + (to[k] - from[k]) * e;
      }
      if (passed > ms + Math.max(...wait)) { geo.set(to); tying = null; }
      shape();
    }
    // The switch within `reach` of a point, if there is one.
    function switchNear(x, y, reach) {
      let best = -1, least = reach;
      for (let j = 0; j < switches.length; j++) { const d = Math.hypot(switches[j].x - x, switches[j].y - y); if (d < least) { least = d; best = j; } }
      return best;
    }

    // ---- drawing ----
    const css = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
    function shore(f, c, now) {
      const x = (middle[f.region][0] - cam.x) * cam.z + c.x, y = (middle[f.region][1] - cam.y) * cam.z + c.y;
      const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) * 1.12, e = f.grown * f.grown * (3 - 2 * f.grown);
      const p = new Path2D();
      for (let i = 0; i <= 90; i++) {
        const a = i / 90 * Math.PI * 2, r = far * e * (1 + .05 * Math.sin(a * 5 + now * .0021) + .035 * Math.sin(a * 9 - now * .003));
        p.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      return p;
    }
    function shapesUnder(now) {
      const c = centre(), z = cam.z, over = covered();
      const world2d = () => paint.setTransform(z * scale, 0, 0, z * scale, (c.x - cam.x * z) * scale, (c.y - cam.y * z) * scale);
      const seen = d => { const px = (dots[d][0] + 1 - cam.x) * z + c.x, py = (dots[d][1] + 1 - cam.y) * z + c.y; return px > -z && py > -z && px < width + z && py < height + z; };
      const up = d => poured >= count ? 1 : Math.max(0, Math.min(1, (poured - closes[d]) / 10));
      paint.setTransform(1, 0, 0, 1, 0, 0);
      paint.clearRect(0, 0, solid.width, solid.height);
      world2d();
      // The bare floor goes on past the drawing, dot after dot, and fades.
      const m = (n + 1) / 2, spread = Math.max(width, height) / z / 2 + 1;
      for (let i = Math.floor(cam.x - spread); i < cam.x + spread; i++) for (let j = Math.floor(cam.y - spread); j < cam.y + spread; j++) {
        const alpha = .3 * (1 - Math.max(0, Math.hypot(i - m, j - m) - n / 2) / (n * .55));
        if (alpha < .02 || at.has((i - 1) + ',' + (j - 1))) continue;
        paint.fillStyle = css(colours.rice, alpha); paint.beginPath(); paint.arc(i, j, Math.max(1.2, Math.min(3, z * .03)) / z, 0, 7); paint.fill();
      }
      const held = floods.find(f => f.grown === 1);
      if (!held) for (const r of regions) {
        const window2d = new Path2D(), s = small[r];
        let any = false;
        for (const d of members[r]) {
          const u = up(d);
          if (!u || !seen(d)) continue;
          const [x, y] = [dots[d][0] + 1, dots[d][1] + 1], e = 1 - (1 - u) ** 3;
          window2d.addPath(plots[d], new DOMMatrix([e, 0, 0, e, x - x * e, y - y * e])); any = true;
        }
        if (!any) continue;
        paint.save(); paint.clip(window2d); paint.imageSmoothingEnabled = r !== 'tiny'; paint.globalAlpha = floods.some(f => f.region === r) ? 1 : 1 - over;
        paint.drawImage(s.sim.canvas, s.x, s.y, s.w, s.h); paint.restore();
      }
      for (const f of floods) {
        paint.save();
        world2d(); paint.clip(coasts[f.region]);
        paint.setTransform(scale, 0, 0, scale, 0, 0);
        if (f.grown < 1) paint.clip(shore(f, c, now));
        paint.imageSmoothingEnabled = f.region !== 'tiny';
        paint.drawImage(f.sim.canvas, 0, 0, width, height);
        paint.restore();
      }
      world2d();
      // The line lies in a channel of bare floor, so it reads over anything.
      if (poured >= count) { paint.strokeStyle = css(colours.floor, 1); paint.lineWidth = Math.max(6 / z, Math.min(.1, 24 / z)); paint.stroke(whole2d); }
      const inside = Math.min(1, Math.max(0, (z - 48) / 14)) * over, round = cell => floods.some(f => !f.leaving && f.region === cell?.region);
      for (let d = 0; d < dots.length; d++) {
        if (!seen(d)) continue;
        const [x, y] = [dots[d][0] + 1, dots[d][1] + 1], cell = cells[d], b = bright[d], u = up(d);
        const veil = cell?.region ? Math.max(inside, (1 - b) * .95) * u : u;
        if (veil > .01) {
          paint.fillStyle = css(colours.floor, veil); 
          // In a region every dot has a round window, and the system runs in what is left of its cell.
          if (round(cell)) { paint.globalAlpha = 1; paint.beginPath(); paint.arc(x, y, .5 - .15 * inside, 0, 7); paint.fill(); }
          else paint.fill(inside > .5 || !cell?.region ? shapes[d] : plots[d]);
        }
        if (d === hot || d === open) {
          paint.strokeStyle = css(colours.gold, 1); paint.lineWidth = 3 / z;
          if (round(cell) && inside > .5) { paint.beginPath(); paint.arc(x, y, .345, 0, 7); paint.stroke(); }
          else { paint.save(); paint.translate(x, y); paint.scale(.85, .85); paint.translate(-x, -y); paint.stroke(shapes[d]); paint.restore(); }
        }
        const self = cell && !cell.region, alpha = self ? Math.min(1, Math.max(0, (150 - z) / 50)) : 1 - inside;
        if (alpha > .01) {
          const r = Math.max(1.8, Math.min(4.5, z * .045)) / z;
          paint.fillStyle = css(colours.floor, alpha * u); paint.beginPath(); paint.arc(x, y, r * 2, 0, 7); paint.fill();
          paint.fillStyle = css(been[d] || self ? colours.gold : colours.rice, alpha * (.3 + .7 * b)); paint.beginPath(); paint.arc(x, y, r * (self ? 2 : been[d] ? 1.35 : 1), 0, 7); paint.fill();
        }
      }
      if (hotSwitch >= 0) {
        const q = switches[hotSwitch];
        paint.strokeStyle = css(colours.gold, 1); paint.lineWidth = 2.5 / z; paint.beginPath(); paint.arc(q.x, q.y, Math.max(.16, 11 / z), 0, 7); paint.stroke();
      }
      // Where the hand has just cut.
      for (let i = 1; i < blade.length; i++) {
        const left = 1 - (now - blade[i].t) / 340;
        if (left <= 0 || blade[i].fresh) continue;
        paint.strokeStyle = css(colours.gold, left); paint.lineWidth = 3.2 * left / z; paint.lineCap = 'round';
        paint.beginPath(); paint.moveTo(blade[i - 1].x, blade[i - 1].y); paint.lineTo(blade[i].x, blade[i].y); paint.stroke();
      }
    }
    function grains(now) {
      pixels.fill(0);
      const c = centre(), z = cam.z * scale, ox = c.x * scale - cam.x * z, oy = c.y * scale - cam.y * z;
      const W = flour.width, H = flour.height, fat = scale > 1.4;
      const breadth = Math.min(.042 * cam.z, 2.3 + cam.z * .007), sigma = breadth * scale / cam.z / scale;
      const live = scuffs.map(s => {
        const age = now - s.t, k = age < 90 ? age / 90 : 1 - Math.max(0, Math.min(1, (age - 1500) / 1900)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, (age - 1500) / 1900)));
        return { ...s, k };
      });
      for (let k = 0; k < count; k++) {
        const p = geo.subarray(k * 8, k * 8 + 8), part = Math.min(1, poured - rank[k]);
        if (part <= 0) continue;
        const x0 = Math.min(p[0], p[2], p[4], p[6]) * z + ox, x1 = Math.max(p[0], p[2], p[4], p[6]) * z + ox;
        const y0 = Math.min(p[1], p[3], p[5], p[7]) * z + oy, y1 = Math.max(p[1], p[3], p[5], p[7]) * z + oy;
        if (x1 < -20 || y1 < -20 || x0 > W + 20 || y0 > H + 20) continue;
        const length = Math.hypot(p[6] - p[0], p[7] - p[1]) * 1.06 * cam.z, b = bright[k >> 2];
        const N = Math.min(5200, length * breadth * 3.6 * quality * (.25 + .75 * b)) | 0;
        if (hue[k] !== hueTo[k] && now >= hueAt[k]) hue[k] = hueTo[k];
        const tint = trail[k] ? colours.goldPacked : colours.paste[hue[k]];
        const near = live.filter(s => {
          const reach = s.r + .1;
          return s.x > Math.min(p[0], p[6]) - reach && s.x < Math.max(p[0], p[6]) + reach && s.y > Math.min(p[1], p[7]) - reach && s.y < Math.max(p[1], p[7]) + reach;
        });
        let along = k * .3819 % 1, j = k * 977 % NOISE;
        for (let i = 0; i < N; i++) {
          along += .6180339887; if (along >= 1) along -= 1;
          j = j + 3 & NOISE - 1;
          if (part < 1 && (pouredAhead[k] ? along : 1 - along) > part) continue;
          const t = along, s = 1 - t, A = s * s * s, B = 3 * s * s * t, C = 3 * s * t * t, D = t * t * t;
          let x = A * p[0] + B * p[2] + C * p[4] + D * p[6] + noise[j] * sigma, y = A * p[1] + B * p[3] + C * p[5] + D * p[7] + noise[j + 5003 & NOISE - 1] * sigma;
          for (const q of near) {
            const dx = x - q.x, dy = y - q.y, d2 = dx * dx + dy * dy;
            if (d2 > q.r * q.r) continue;
            const push = (1 - Math.sqrt(d2) / q.r) * q.k * (.3 + shade[j] / 255 * 1.1);
            x += q.dx * push; y += q.dy * push;
          }
          const px = x * z + ox | 0, py = y * z + oy | 0;
          if (px < 0 || py < 0 || px >= W - 1 || py >= H - 1) continue;
          const v = ((shade[j] * (.2 + .8 * b)) << 24 | tint) >>> 0, at = py * W + px;
          pixels[at] = v;
          if (fat) { pixels[at + 1] = v; pixels[at + W] = v; pixels[at + W + 1] = v; }
        }
      }
      // The pen: a pinch of turmeric at the place the walk has reached.
      if (poured < count || pen) {
        let where;
        if (poured < count) {
          const a = pourOrder[Math.min(count - 1, Math.floor(poured))], t = pouredAhead[a] ? poured % 1 : 1 - poured % 1, s = 1 - t, g = k => geo[a * 8 + k];
          where = [0, 1].map(i => s ** 3 * g(i) + 3 * s * s * t * g(i + 2) + 3 * s * t * t * g(i + 4) + t ** 3 * g(i + 6));
        } else where = spot(loops[pen[0]], pen[1]);
        const x = where[0] * z + ox, y = where[1] * z + oy;
        const spread = (3 + breadth * .8) * scale;
        for (let i = 0; i < 700 * scale; i++) {
          const px = x + noise[i] * spread | 0, py = y + noise[i + 4001] * spread | 0;
          if (px >= 0 && py >= 0 && px < W && py < H) pixels[py * W + px] = (255 << 24 | colours.goldPacked) >>> 0;
        }
      }
      dust.putImageData(image, 0, 0);
    }
    // What stands inside each dot is ordinary page content on a scaled layer.
    function layer() {
      const c = centre(), z = cam.z, list = [];
      world.style.transform = `translate(${c.x - cam.x * z}px,${c.y - cam.y * z}px) scale(${z / UNIT})`;
      world.style.setProperty('--k', Math.min(4.2, UNIT / z).toFixed(3));
      world.style.setProperty('--inside', Math.min(1, Math.max(0, (z - 50) / 14)).toFixed(3));
      const corner = Math.max(...dots.map(([x, y]) => Math.abs(x + 1 - (n + 1) / 2) + Math.abs(y + 1 - (n + 1) / 2))) + .9;
      if (home) signs?.forEach(({ el, region }) => {
        const m = (n + 1) / 2, dx = middle[region][0] - m, dy = middle[region][1] - m, l = Math.hypot(dx, dy), u = dx / l, v = dy / l;
        // Out to the edge of a square with its corners cut.
        const reach = Math.min(n / 2 / Math.max(Math.abs(u), Math.abs(v)), corner / (Math.abs(u) + Math.abs(v)));
        el.style.transform = `translate(${(m + u * reach - cam.x) * z + c.x + u * 14}px,${(m + v * reach - cam.y) * z + c.y + v * 14}px) translate(${(u - 1) * 50}%,${(v - 1) * 50}%)`;
      });
      world.classList.toggle('small', z < 90);
      if (z > 52 && (covered() > .4 || (open >= 0 && !cells[open].region))) for (let d = 0; d < dots.length; d++) {
        const px = (dots[d][0] + 1 - cam.x) * z + c.x, py = (dots[d][1] + 1 - cam.y) * z + c.y;
        if (px > -z * .6 && py > -z * .6 && px < width + z * .6 && py < height + z * .6) list.push(d);
      }
      const at = hot >= 0 && open !== hot ? { dot: hot, x: (dots[hot][0] + 1 - cam.x) * z + c.x, y: (dots[hot][1] + 1 - cam.y) * z + c.y, z } : null;
      const key = list.join() + '|' + (at ? at.dot + ',' + at.x.toFixed() + ',' + at.y.toFixed() : '') + '|' + home;
      if (key !== seen) { seen = key; onmove({ visible: list, label: at, home }); }
    }

    // ---- time ----
    function tick(now) {
      frame = 0;
      const gap = Math.min(50, now - (before || now)); before = now;
      let busy = false;
      if (poured < count) {
        began ||= now;
        const t = Math.min(1, (now - began) / 2500);
        poured = count * (t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
        busy = true;
      }
      if (tying) { retying(now); busy = true; }
      if (hue.some((h, a) => h !== hueTo[a])) busy = true;
      blade = blade.filter(b => now - b.t < 340);
      if (blade.length) busy = true;
      if (move) {
        const t = Math.min(1, (now - (move.began ||= now)) / move.ms);
        move.step(t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
        if (t === 1) { const { done } = move; move = null; done?.(); }
        busy = true;
      } else if (coast) {
        cam.x -= coast.x * gap; cam.y -= coast.y * gap; keep();
        const drag = Math.exp(-gap / 190); coast.x *= drag; coast.y *= drag;
        if (Math.hypot(coast.x, coast.y) * cam.z < .012) coast = null;
        busy = true;
      }
      for (let d = 0; d < dots.length; d++) {
        const want = !lit || lit.has(d) ? 1 : hush, gapTo = want - bright[d];
        if (Math.abs(gapTo) > .01) { bright[d] += gapTo * (still() ? 1 : 1 - Math.exp(-gap / 110)); busy = true; } else bright[d] = want;
      }
      scuffs = scuffs.filter(s => now - s.t < 3400);
      if (scuffs.length) busy = true;
      for (const f of floods) f.grown = Math.max(0, Math.min(1, f.grown + (still() ? 1 : gap / 1250) * (f.leaving ? -1 : 1)));
      const full = floods.findLastIndex(f => f.grown === 1 && !f.leaving);
      floods = floods.filter((f, i) => i >= full && !(f.leaving && !f.grown));
      if (!still()) live(gap);
      // The floor may have moved under a mouse that did not.
      if (busy && resting && !points.size && hotSwitch < 0) hover(under(...resting));
      shapesUnder(now);
      const from = performance.now();
      if (busy || dirty) { grains(now); dirty = busy; }
      const spent = performance.now() - from;
      layer();
      // A slower machine gets a sparser line rather than a stuttering one.
      slow = slow * .9 + spent * .1;
      if (slow > 9 && quality > .35) { quality *= .85; slow = 6; }
      if (!still() || busy) next(); else before = 0;
    }
    const next = () => { if (width && visible) frame ||= requestAnimationFrame(tick); };
    const wake = () => { dirty = true; next(); };
    function keep() {
      const all = whole(), c = centre(), mid = (n + 1) / 2;
      cam.z = Math.max(all.z, Math.min(900, cam.z));
      const side = n / 2 + 20 / cam.z;
      // The floor can be moved until its edge meets the edge of the view, no
      // further. Somewhere the camera was sent is never taken back by a touch.
      const aimed = target === null ? all : aim();
      for (const [axis, room] of [['x', c.w], ['y', c.h]]) {
        const far = Math.max(0, side - room / 2 / cam.z, Math.abs(aimed[axis] - mid));
        cam[axis] = Math.max(mid - far, Math.min(mid + far, cam[axis]));
      }
      if (target === null) home = cam.z <= all.z * 1.02;
    }
    function fly(to, done) {
      coast = null;
      if (still()) { cam = { ...to }; move = null; done?.(); return wake(); }
      const path = flight(cam, to, Math.min(width, height));
      move = { ms: Math.max(320, Math.min(1500, path.length * 620)), step: t => { cam = t === 1 ? { ...to } : path.at(t); }, done };
      wake();
    }
    // Along the line itself, with the camera leaning on the pen.
    function walk(dot, direction) {
      const loop = loops[loopOf[first[dot]]], goal = close(dot), start = { ...cam };
      let a = pen && loops[pen[0]] === loop ? pen[1] : null, b = step4[first[dot]];
      const land = () => { pen = [loops.indexOf(loop), step4[first[dot]]]; };
      const gild = (u, v) => { if (direction > 0) for (let q = Math.floor(u); q <= v; q++) trail[loop.arcs[(q % loop.size + loop.size) % loop.size]] = 1; };
      if (a === null) { land(); return fly(goal); }
      if (direction > 0 && b <= a) b += loop.size;
      if (direction < 0 && b >= a) b -= loop.size;
      const passed = Math.abs(b - a);
      if (still()) { gild(a, b); land(); return fly(goal); }
      coast = null;
      const dip = Math.min(goal.z, Math.max(170, goal.z * (1 - Math.min(.62, passed * .045))));
      move = { ms: Math.min(3400, 900 + passed * 150), step: t => {
        const k = a + (b - a) * t;
        pen = [loops.indexOf(loop), (k % loop.size + loop.size) % loop.size];
        gild(a, k);
        const [x, y] = spot(loop, k), hold = Math.sin(Math.PI * t);
        const settleIn = Math.min(1, t * 5), settleOut = Math.max(0, (t - .72) / .28), e = settleOut * settleOut * (3 - 2 * settleOut);
        const lead = 1 - Math.exp(-7 * settleIn);
        cam.x = (start.x + (x - start.x) * lead) * (1 - e) + goal.x * e;
        cam.y = (start.y + (y - start.y) * lead) * (1 - e) + goal.y * e;
        cam.z = (start.z + (goal.z - start.z) * t) * (1 - hold) + Math.min(dip, Math.max(start.z, dip)) * hold;
        if (t === 1) { cam = { ...goal }; land(); }
      } };
      wake();
    }

    // ---- hands ----
    const points = new Map();
    let drag = null, last = null, resting = null; // where an idle mouse is
    const box = () => stage.getBoundingClientRect();
    const local = e => { const b = box(); return [e.clientX - b.left, e.clientY - b.top]; };
    // The nearest dot, gaps included, so there is always something under the pointer.
    function under(px, py) {
      const [x, y] = toWorld(px, py), i = Math.round(x) - 1, j = Math.round(y) - 1;
      const d = dots.findIndex(([a, b]) => a === i && b === j);
      return d >= 0 && cells[d] ? d : -1;
    }
    // On the whole floor a drag is a cut. It throws every switch it passes, once.
    function slice(x0, y0, x1, y1) {
      const reach = Math.max(.17, Math.min(.3, 10 / cam.z)), dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1, hit = [];
      switches.forEach((q, j) => {
        if (drag.thrown.has(j)) return;
        const t = Math.max(0, Math.min(1, ((q.x - x0) * dx + (q.y - y0) * dy) / l2));
        if (Math.hypot(q.x - x0 - dx * t, q.y - y0 - dy * t) < reach) { drag.thrown.add(j); hit.push([t, j]); }
      });
      if (hit.length) oncut(hit.sort((a, b) => a[0] - b[0]).map(h => h[1]));
    }
    function point(j) { if (j !== hotSwitch) { hotSwitch = j; stage.classList.toggle('cutting', j >= 0); wake(); } }
    function hover(d) { if (d !== hot) { hot = d; stage.style.cursor = d >= 0 ? 'pointer' : ''; onhover(d); wake(); } }
    function down(e) {
      if (e.button || !e.target.closest('.world, canvas')) return;
      points.set(e.pointerId, local(e));
      coast = null;
      if (points.size === 2) { const [a, b] = [...points.values()]; drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), z: cam.z, moved: true }; }
      else drag = { x: e.clientX, y: e.clientY, moved: false, vx: 0, vy: 0, t: e.timeStamp };
    }
    function zoomAt(px, py, z) {
      const [x, y] = toWorld(px, py); cam.z = z; keep();
      const [u, v] = toWorld(px, py); cam.x += x - u; cam.y += y - v; keep();
      move = null; wake();
      if (cam.z < whole().z * 1.06 && floods.length) onpick(-1, true);
    }
    function moved(e) {
      const [px, py] = local(e);
      // The button can come up outside the page, where nobody tells us.
      if (e.pointerType === 'mouse' && !e.buttons && points.has(e.pointerId)) { points.delete(e.pointerId); drag = null; stage.classList.remove('dragging'); }
      if (points.has(e.pointerId)) {
        const was = points.get(e.pointerId); points.set(e.pointerId, [px, py]);
        if (points.size === 2 && drag.pinch) {
          const [a, b] = [...points.values()];
          return zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, drag.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / drag.pinch);
        }
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) { drag.moved = true; stage.setPointerCapture(e.pointerId); stage.classList.add('dragging'); hover(-1); point(-1);
          if (home && target === null) { drag.cut = true; drag.thrown = new Set(); const [x, y] = toWorld(drag.x - box().left, drag.y - box().top); drag.at = [x, y]; blade.push({ x, y, t: performance.now(), fresh: true }); }
          else move = null; }
        if (drag.cut) {
          const [x, y] = toWorld(px, py);
          slice(...drag.at, x, y); drag.at = [x, y]; blade.push({ x, y, t: performance.now() });
          return wake();
        }
        if (drag.moved) {
          const dx = (px - was[0]) / cam.z, dy = (py - was[1]) / cam.z, gap = Math.max(1, e.timeStamp - drag.t);
          drag.vx = drag.vx * .6 + dx / gap * .4; drag.vy = drag.vy * .6 + dy / gap * .4; drag.t = e.timeStamp;
          cam.x -= dx; cam.y -= dy; home = false; keep(); wake();
        }
        return;
      }
      if (e.pointerType !== 'mouse' || !e.target.closest('.world, canvas')) { last = resting = null; point(-1); return hover(-1); }
      resting = [px, py];
      const top = floods[floods.length - 1];
      if (last && !still()) {
        const [wx, wy] = toWorld(px, py), mx = (wx - last[0]) * cam.z, my = (wy - last[1]) * cam.z;
        if (top && !top.leaving) top.sim.poke(px * top.k, py * top.k, mx * top.k, my * top.k);
        else for (const r of regions) { const s = small[r]; if (wx > s.x && wy > s.y && wx < s.x + s.w && wy < s.y + s.h && cells[under(px, py)]?.region === r) s.sim.poke((wx - s.x) * s.fine, (wy - s.y) * s.fine, mx * s.fine / cam.z, my * s.fine / cam.z); }
      }
      const at = toWorld(px, py);
      point(target === null ? switchNear(...at, Math.min(.17, 13 / cam.z)) : -1);
      hover(hotSwitch >= 0 ? -1 : under(px, py));
      if (last && !still()) {
        const dx = at[0] - last[0], dy = at[1] - last[1], fast = Math.hypot(dx, dy);
        if (fast * cam.z > 7) {
          const reach = 17 / cam.z, cap = Math.min(1, .55 * reach * 2 / fast);
          scuffs.push({ x: at[0] - dx / 2, y: at[1] - dy / 2, dx: dx * cap, dy: dy * cap, r: reach + Math.min(fast, 1.5) * .3, t: performance.now() });
          if (scuffs.length > 26) scuffs.shift();
          last = at; wake();
        }
      } else last = at;
    }
    function up(e) {
      if (!points.delete(e.pointerId)) return;
      stage.classList.remove('dragging');
      if (points.size) { drag = { x: e.clientX, y: e.clientY, moved: true, vx: 0, vy: 0, t: e.timeStamp }; return; }
      if (drag && !drag.moved && e.type === 'pointerup') {
        if (hotSwitch >= 0 && e.pointerType === 'mouse') oncut([hotSwitch]); else onpick(under(...local(e)));
      } else if (drag && !drag.pinch && !drag.cut && e.timeStamp - drag.t < 60 && !still()) { coast = { x: drag.vx, y: drag.vy }; wake(); }
      drag = null;
    }
    function wheel(e) {
      if (!e.target.closest('.world, canvas')) return;
      // Fully zoomed out, scrolling down is just scrolling.
      if (cam.z <= whole().z * 1.01 && e.deltaY > 0 && !e.ctrlKey) return;
      e.preventDefault(); coast = null;
      const step = e.deltaMode ? e.deltaY * 16 : e.deltaY;
      zoomAt(...local(e), cam.z * Math.exp(-Math.max(-90, Math.min(90, step)) * (e.ctrlKey ? .011 : .0032)));
    }
    const leave = () => { last = resting = null; if (!points.size) { hover(-1); point(-1); } };
    stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', moved);
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up); stage.addEventListener('pointerleave', leave);
    stage.addEventListener('wheel', wheel, { passive: false });
    let target = null; // what to frame again when the window changes shape
    const aim = () => target === null ? whole() : Array.isArray(target) ? around(target) : close(target);
    measure(); if (width) cam = whole();
    const resize = new ResizeObserver(() => {
      const box = stage.getBoundingClientRect();
      if (box.width === width && box.height === height) return;
      measure();
      if (!width) return;
      move = null; cam = aim();
      const now = floods[floods.length - 1];
      floods = [];
      if (now && !now.leaving) { flood(now.region); floods[0].grown = 1; }
      wake();
    });
    resize.observe(stage);
    const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
    watch.observe(stage);
    wake();

    return {
      whole() { target = null; open = -1; pen = null; home = true; flood(null); fly(whole()); },
      enter(region) { target = members[region]; open = -1; pen = null; home = false; point(-1); poured = count; fly(around(target)); flood(region); },
      open(dot, along = 0) {
        target = dot; open = dot; home = false; been[dot] = 1; point(-1);
        flood(cells[dot].region || null);
        poured = count;
        if (along) return walk(dot, along);
        pen = [loopOf[first[dot]], step4[first[dot]]]; fly(close(dot));
      },
      // The next dot along whichever loop goes round this one.
      next(dot, by) { const { order } = loops[loopOf[first[dot]]]; return order[(order.indexOf(dot) + by + order.length) % order.length]; },
      retie,
      light(list, soft) {
        const was = lit && [...lit].join(), now = list && list.join();
        lit = list && new Set(list); hush = soft ? .5 : .16;
        if (was !== now) { if (!tying) shape(); wake(); }
      },
      point(dot) { if (dot !== hot) { hot = dot; wake(); } },
      aim: point,
      recolour() { measure(); wake(); },
      view: () => ({ ...cam }),
      stop() { resize.disconnect(); watch.disconnect(); cancelAnimationFrame(frame); width = 0; }
    };
  }

  root.Floor = { ground, settle, route, flight, mount, UNIT };
})(globalThis);
