/* The floor: one drawing with a dot for everything on the site.
 *
 * ground()  chooses the dots. They stay put, so a place can be learned.
 * settle()  decides which thing stands on which dot.
 * mount()   draws today's line in flour, keeps a natural system alive inside
 *           each region, and moves a camera over all of it. From far away the
 *           systems show through the cells. Go into a region and it turns inside
 *           out: the system fills the page and the cells become windows.
 */
(root => {
  const { hash, random } = root.Line;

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

  // The order the line first reaches each dot, starting from the middle.
  function route(figure) {
    const mid = (figure.n - 1) / 2, centre = figure.dots.findIndex(([x, y]) => x === mid && y === mid);
    const start = figure.arcs.findIndex(a => a[0] === centre), order = [], first = [];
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

  function mount(stage, { figure, cells, regions, signs, inset, onmove, onhover, onpick }) {
    const [solid, flour, world] = [stage.querySelector('.solid'), stage.querySelector('.flour'), stage.querySelector('.world')];
    const paint = solid.getContext('2d'), dust = flour.getContext('2d');
    const { arcs, curves, dots, n } = figure, tour = route(figure), count = arcs.length;
    const line = k => curves[(tour.start + k) % count], dotOf = k => arcs[(tour.start + k) % count][0];

    // The four arcs round a dot, put end to end, are the shape of its cell.
    const outline = dots.map(() => []), closes = new Array(dots.length).fill(0);
    for (let k = 0; k < count; k++) {
      const [dot, arc, forward] = arcs[(tour.start + k) % count], c = line(k);
      outline[dot][arc] = forward ? c : [c[6], c[7], c[4], c[5], c[2], c[3], c[0], c[1]];
      closes[dot] = k;
    }
    const shapes = outline.map(four => {
      const p = new Path2D();
      p.moveTo(four[0][0], four[0][1]);
      for (const c of four) p.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]);
      p.closePath();
      return p;
    });

    // The ground a dot stands for: its cell, and its corner of every gap that is
    // closed in by four dots. Corners are wound the same way as the cells.
    const has = new Set(dots.map(d => d.join())), turnOf = f => f.reduce((sum, c) => sum + c[0] * c[7] - c[6] * c[1], 0) > 0;
    const plots = dots.map(([i, j], d) => {
      const p = new Path2D(shapes[d]), x = i + 1, y = j + 1, clockwise = turnOf(outline[d]);
      for (const [u, v] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        if (!has.has([i + u, j].join()) || !has.has([i, j + v].join()) || !has.has([i + u, j + v].join())) continue;
        const a = u * .505, b = v * .505, first = (u * v > 0) === clockwise;
        p.moveTo(x, y); p.lineTo(x + (first ? a : 0), y + (first ? 0 : b)); p.lineTo(x + a, y + b); p.lineTo(x + (first ? 0 : a), y + (first ? b : 0)); p.closePath();
      }
      return p;
    });

    // One table of noise serves every arc. Grains are spread along an arc by the
    // golden ratio, so any number of them is even and zooming in only adds more.
    const rand = random(7), NOISE = 16384, noise = new Float32Array(NOISE), shade = new Uint8Array(NOISE);
    for (let i = 0; i < NOISE; i++) { noise[i] = (rand() + rand() + rand() + rand() - 2) * .87; shade[i] = 130 + rand() * 125; }

    let width = 0, height = 0, scale = 1, image, pixels, quality = 1, slow = 0;
    let cam = { x: (n + 1) / 2, y: (n + 1) / 2, z: 60 }, move = null, coast = null, home = true;
    let poured = still() ? count : 0, began = 0, hot = -1, open = -1, lit = null, pen = 0, frame = 0, before = 0, seen = '';
    const bright = new Float32Array(dots.length).fill(1), trail = new Uint8Array(count), been = new Uint8Array(dots.length);
    let scuffs = [], colours = {}, dirty = true, clock = 0, turn = 0, visible = true;

    // ---- the living part ----
    const members = Object.fromEntries(regions.map(r => [r, dots.map((_, d) => d).filter(d => cells[d]?.region === r)]));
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
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min(300, c.w / (x1 - x0 + 1.16), c.h / (y1 - y0 + 1.16)) };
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
    }

    // ---- drawing ----
    const css = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
    const whole2d = new Path2D();
    for (const c of Array.from({ length: count }, (_, k) => line(k))) { whole2d.moveTo(c[0], c[1]); whole2d.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]); }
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
      if (!floods.some(f => f.grown === 1)) for (const r of regions) {
        const window2d = new Path2D(), s = small[r];
        let any = false;
        for (const d of members[r]) {
          const u = up(d);
          if (!u || !seen(d)) continue;
          const [x, y] = [dots[d][0] + 1, dots[d][1] + 1], e = 1 - (1 - u) ** 3;
          window2d.addPath(plots[d], new DOMMatrix([e, 0, 0, e, x - x * e, y - y * e])); any = true;
        }
        if (!any) continue;
        paint.save(); paint.clip(window2d); paint.imageSmoothingEnabled = r !== 'tiny';
        paint.drawImage(s.sim.canvas, s.x, s.y, s.w, s.h); paint.restore();
      }
      for (const f of floods) {
        paint.setTransform(scale, 0, 0, scale, 0, 0);
        paint.save();
        if (f.grown < 1) paint.clip(shore(f, c, now));
        paint.imageSmoothingEnabled = f.region !== 'tiny';
        paint.drawImage(f.sim.canvas, 0, 0, width, height);
        paint.restore();
      }
      world2d();
      // The line lies in a channel of bare floor, so it reads over anything.
      if (poured >= count) { paint.strokeStyle = css(colours.floor, over ? .92 : 1); paint.lineWidth = Math.max(6 / z, Math.min(.1, 24 / z)); paint.stroke(whole2d); }
      const inside = Math.min(1, Math.max(0, (z - 48) / 14)) * over;
      for (let d = 0; d < dots.length; d++) {
        if (!seen(d)) continue;
        const [x, y] = [dots[d][0] + 1, dots[d][1] + 1], cell = cells[d], b = bright[d], u = up(d);
        const veil = cell?.region ? Math.max(inside * (d === open ? 1 : .94), (1 - b) * .9) * u : u;
        if (veil > .01) { paint.fillStyle = css(colours.floor, veil); paint.fill(inside > .5 || !cell?.region ? shapes[d] : plots[d]); }
        if (d === hot || d === open) {
          paint.strokeStyle = css(colours.gold, 1); paint.lineWidth = 3 / z;
          paint.save(); paint.translate(x, y); paint.scale(.85, .85); paint.translate(-x, -y); paint.stroke(shapes[d]); paint.restore();
        }
        const self = cell && !cell.region, alpha = self ? Math.min(1, Math.max(0, (150 - z) / 50)) : 1 - inside;
        if (alpha > .01) {
          const r = Math.max(1.8, Math.min(4.5, z * .045)) / z;
          paint.fillStyle = css(colours.floor, alpha * u); paint.beginPath(); paint.arc(x, y, r * 2, 0, 7); paint.fill();
          paint.fillStyle = css(been[d] || self ? colours.gold : colours.rice, alpha * (.3 + .7 * b)); paint.beginPath(); paint.arc(x, y, r * (self ? 2 : been[d] ? 1.35 : 1), 0, 7); paint.fill();
        }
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
      for (let k = 0; k < Math.min(count, Math.ceil(poured)); k++) {
        const p = line(k);
        const x0 = Math.min(p[0], p[2], p[4], p[6]) * z + ox, x1 = Math.max(p[0], p[2], p[4], p[6]) * z + ox;
        const y0 = Math.min(p[1], p[3], p[5], p[7]) * z + oy, y1 = Math.max(p[1], p[3], p[5], p[7]) * z + oy;
        if (x1 < -20 || y1 < -20 || x0 > W + 20 || y0 > H + 20) continue;
        const length = Math.hypot(p[6] - p[0], p[7] - p[1]) * 1.06 * cam.z, b = bright[dotOf(k)];
        const N = Math.min(5200, length * breadth * 3.6 * quality * (.25 + .75 * b)) | 0;
        const tint = trail[k] ? colours.goldPacked : colours.ricePacked, part = Math.min(1, poured - k);
        const near = live.filter(s => {
          const reach = s.r + .1;
          return s.x > Math.min(p[0], p[6]) - reach && s.x < Math.max(p[0], p[6]) + reach && s.y > Math.min(p[1], p[7]) - reach && s.y < Math.max(p[1], p[7]) + reach;
        });
        let along = k * .3819 % 1, j = k * 977 % NOISE;
        for (let i = 0; i < N; i++) {
          along += .6180339887; if (along >= 1) along -= 1;
          j = j + 3 & NOISE - 1;
          if (along > part) continue;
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
        const k = poured < count ? poured : pen, p = line(Math.floor(k) % count), t = k % 1, s = 1 - t;
        const x = (s ** 3 * p[0] + 3 * s * s * t * p[2] + 3 * s * t * t * p[4] + t ** 3 * p[6]) * z + ox, y = (s ** 3 * p[1] + 3 * s * s * t * p[3] + 3 * s * t * t * p[5] + t ** 3 * p[7]) * z + oy;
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
      world.style.setProperty('--k', Math.min(3.3, UNIT / z).toFixed(3));
      world.style.setProperty('--inside', Math.min(1, Math.max(0, (z - 50) / 14)).toFixed(3));
      const corner = Math.max(...dots.map(([x, y]) => Math.abs(x + 1 - (n + 1) / 2) + Math.abs(y + 1 - (n + 1) / 2))) + .9;
      if (home) signs?.forEach(({ el, region }) => {
        const m = (n + 1) / 2, dx = middle[region][0] - m, dy = middle[region][1] - m, l = Math.hypot(dx, dy), u = dx / l, v = dy / l;
        // Out to the edge of a square with its corners cut.
        const reach = Math.min(n / 2 / Math.max(Math.abs(u), Math.abs(v)), corner / (Math.abs(u) + Math.abs(v)));
        el.style.transform = `translate(${(m + u * reach - cam.x) * z + c.x + u * 14}px,${(m + v * reach - cam.y) * z + c.y + v * 14}px) translate(${(u - 1) * 50}%,${(v - 1) * 50}%)`;
      });
      world.classList.toggle('small', z < 100);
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
        const t = Math.min(1, (now - began) / 5200);
        poured = count * (t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
        busy = true;
      }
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
        const want = !lit || lit.has(d) ? 1 : .16, gapTo = want - bright[d];
        if (Math.abs(gapTo) > .01) { bright[d] += gapTo * (still() ? 1 : 1 - Math.exp(-gap / 110)); busy = true; } else bright[d] = want;
      }
      scuffs = scuffs.filter(s => now - s.t < 3400);
      if (scuffs.length) busy = true;
      for (const f of floods) f.grown = Math.max(0, Math.min(1, f.grown + (still() ? 1 : gap / 1250) * (f.leaving ? -1 : 1)));
      const full = floods.findLastIndex(f => f.grown === 1 && !f.leaving);
      floods = floods.filter((f, i) => i >= full && !(f.leaving && !f.grown));
      if (!still()) live(gap);
      // The floor may have moved under a mouse that did not.
      if (busy && resting && !points.size) hover(under(...resting));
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
      const target = tour.first[dot];
      let from = pen, to = target;
      if (direction > 0 && to <= from) to += count;
      if (direction < 0 && to >= from) to -= count;
      const goal = close(dot), start = { ...cam }, arcsPassed = Math.abs(to - from);
      const mark = () => { if (direction > 0) for (let k = Math.floor(from); k <= to; k++) trail[(k % count + count) % count] = 1; pen = target; };
      if (still() || !arcsPassed) { mark(); return fly(goal); }
      coast = null;
      const dip = Math.min(goal.z, Math.max(170, goal.z * (1 - Math.min(.62, arcsPassed * .045))));
      move = { ms: Math.min(3400, 900 + arcsPassed * 150), step: t => {
        const k = from + (to - from) * t;
        pen = (k % count + count) % count;
        if (direction > 0) for (let q = Math.floor(from); q <= k; q++) trail[(q % count + count) % count] = 1;
        const p = line(Math.floor(pen)), f = pen % 1, s = 1 - f, hold = Math.sin(Math.PI * t);
        const x = s ** 3 * p[0] + 3 * s * s * f * p[2] + 3 * s * f * f * p[4] + f ** 3 * p[6], y = s ** 3 * p[1] + 3 * s * s * f * p[3] + 3 * s * f * f * p[5] + f ** 3 * p[7];
        const settleIn = Math.min(1, t * 5), settleOut = Math.max(0, (t - .72) / .28), e = settleOut * settleOut * (3 - 2 * settleOut);
        const lead = 1 - Math.exp(-7 * settleIn);
        cam.x = (start.x + (x - start.x) * lead) * (1 - e) + goal.x * e;
        cam.y = (start.y + (y - start.y) * lead) * (1 - e) + goal.y * e;
        cam.z = (start.z + (goal.z - start.z) * t) * (1 - hold) + Math.min(dip, Math.max(start.z, dip)) * hold;
        if (t === 1) { cam = { ...goal }; pen = target; }
      } };
      wake();
    }

    // ---- hands ----
    const points = new Map();
    let drag = null, last = null, resting = null; // where an idle mouse is
    const local = e => { const b = stage.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    // The nearest dot, gaps included, so there is always something under the pointer.
    function under(px, py) {
      const [x, y] = toWorld(px, py), i = Math.round(x) - 1, j = Math.round(y) - 1;
      const d = dots.findIndex(([a, b]) => a === i && b === j);
      return d >= 0 && cells[d] ? d : -1;
    }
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
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) { drag.moved = true; stage.setPointerCapture(e.pointerId); stage.classList.add('dragging'); hover(-1); move = null; }
        if (drag.moved) {
          const dx = (px - was[0]) / cam.z, dy = (py - was[1]) / cam.z, gap = Math.max(1, e.timeStamp - drag.t);
          drag.vx = drag.vx * .6 + dx / gap * .4; drag.vy = drag.vy * .6 + dy / gap * .4; drag.t = e.timeStamp;
          cam.x -= dx; cam.y -= dy; home = false; keep(); wake();
        }
        return;
      }
      if (e.pointerType !== 'mouse' || !e.target.closest('.world, canvas')) { last = resting = null; return hover(-1); }
      resting = [px, py];
      const top = floods[floods.length - 1];
      if (last && !still()) {
        const [wx, wy] = toWorld(px, py), mx = (wx - last[0]) * cam.z, my = (wy - last[1]) * cam.z;
        if (top && !top.leaving) top.sim.poke(px * top.k, py * top.k, mx * top.k, my * top.k);
        else for (const r of regions) { const s = small[r]; if (wx > s.x && wy > s.y && wx < s.x + s.w && wy < s.y + s.h && cells[under(px, py)]?.region === r) s.sim.poke((wx - s.x) * s.fine, (wy - s.y) * s.fine, mx * s.fine / cam.z, my * s.fine / cam.z); }
      }
      hover(under(px, py));
      const at = toWorld(px, py);
      if (last && !still()) {
        const dx = at[0] - last[0], dy = at[1] - last[1], fast = Math.hypot(dx, dy);
        if (fast * cam.z > 7) {
          const reach = 17 / cam.z, cap = Math.min(1, .55 * reach * 2 / fast);
          scuffs.push({ x: at[0] - dx / 2, y: at[1] - dy / 2, dx: dx * cap, dy: dy * cap, r: reach + fast * .4, t: performance.now() });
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
        const d = under(...local(e));
        onpick(d);
      } else if (drag && !drag.pinch && e.timeStamp - drag.t < 60 && !still()) { coast = { x: drag.vx, y: drag.vy }; wake(); }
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
    const leave = () => { last = resting = null; if (!points.size) hover(-1); };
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
      tour,
      whole() { target = null; open = -1; home = true; flood(null); fly(whole()); },
      enter(region) { target = members[region]; open = -1; home = false; poured = count; fly(around(target)); flood(region); },
      open(dot, along = 0) {
        target = dot; open = dot; home = false; been[dot] = 1;
        flood(cells[dot].region || null);
        poured = count;
        if (along) return walk(dot, along);
        pen = tour.first[dot]; fly(close(dot));
      },
      light(list) { lit = list && new Set(list); wake(); },
      point(dot) { if (dot !== hot) { hot = dot; wake(); } },
      recolour() { measure(); wake(); },
      view: () => ({ ...cam }),
      stop() { resize.disconnect(); watch.disconnect(); cancelAnimationFrame(frame); width = 0; }
    };
  }

  root.Floor = { ground, settle, route, flight, mount, UNIT };
})(globalThis);
