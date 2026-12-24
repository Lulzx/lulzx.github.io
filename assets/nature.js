/* Nine small natural systems, each a few rules and a lot of repetition.
 *
 * Every one is make(w, h, sites) and gives back { canvas, step(), poke(x, y, dx, dy) }.
 * `sites` are the dots of a region, in the same pixels as the canvas. All of
 * them run on plain arrays, so the whole of each system can be read below.
 */
(root => {
  const { random } = root.Line;
  const TAU = Math.PI * 2;
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  // 256 packed colours running through the given stops.
  function ramp(...stops) {
    const c = stops.map(hex), out = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      const at = i / 255 * (c.length - 1), k = Math.min(c.length - 2, Math.floor(at)), [r, g, b] = mix(c[k], c[k + 1], at - k);
      out[i] = (255 << 24 | b << 16 | g << 8 | r) >>> 0;
    }
    return out;
  }
  function field(w, h) {
    const canvas = sheet(w, h), ctx = canvas.getContext('2d'), image = ctx.createImageData(w, h);
    return { canvas, pixels: new Uint32Array(image.data.buffer), show: () => ctx.putImageData(image, 0, 0) };
  }

  // Rain on a pond. Height follows the wave equation: each point is pulled
  // towards the average of its neighbours. The dots are stones, and hold still.
  function pond(w, h, sites) {
    const { canvas, pixels, show } = field(w, h), rand = random(3), tone = ramp('#071a2b', '#0d3149', '#1c5a74', '#5fa3ae', '#f3efe2');
    let now = new Float32Array(w * h), was = new Float32Array(w * h);
    const water = new Uint8Array(w * h).fill(1), stone = Math.min(w, h) * .02;
    const set = () => { water.fill(1); for (const [sx, sy] of sites) for (let y = Math.max(1, sy - stone | 0); y < Math.min(h - 1, sy + stone); y++) for (let x = Math.max(1, sx - stone | 0); x < Math.min(w - 1, sx + stone); x++)
      if ((x - sx) ** 2 + (y - sy) ** 2 < stone * stone) water[y * w + x] = 0; };
    const drop = (x, y, r, force) => {
      for (let j = Math.max(1, y - r * 2 | 0); j < Math.min(h - 1, y + r * 2); j++) for (let i = Math.max(1, x - r * 2 | 0); i < Math.min(w - 1, x + r * 2); i++)
        now[j * w + i] += force * Math.exp(-((i - x) ** 2 + (j - y) ** 2) / (r * r));
    };
    let count = 0;
    return { canvas, poke: (x, y, dx, dy) => drop(x, y, 3, -Math.min(1.5, .4 + Math.hypot(dx, dy) * .12)), step() {
      set();
      if (count++ % 13 === 0) drop(rand() * w, rand() * h, 2.4 + rand() * 2, -3 - rand() * 3);
      for (let pass = 0; pass < 2; pass++) {
        for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, end = i + w - 2; i < end; i++)
          was[i] = water[i] ? ((now[i - 1] + now[i + 1] + now[i - w] + now[i + w]) * .5 - was[i]) * .992 : 0;
        [now, was] = [was, now];
      }
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, sx = now[i + 1] - now[i - 1], sy = now[i + w] - now[i - w];
        const slope = sx * .7 + sy, glint = Math.max(0, slope - .42) * 230;
        pixels[i] = tone[!water[i] ? 20 : Math.max(0, Math.min(255, 62 + 30 * y / h + slope * 150 + glint + now[i] * 9)) | 0];
      }
      show();
    } };
  }

  // Two substances on a skin. One feeds, one spreads and eats it. The two rates
  // below were picked by hand, and they are all that decides the pattern.
  function skin(w, h, sites) {
    const FEED = .0367, KILL = .0609;
    const { canvas, pixels, show } = field(w, h), rand = random(5), tone = ramp('#10213f', '#1b3b66', '#3a6a91', '#c7cdbd', '#f8f1df');
    let a = new Float32Array(w * h).fill(1), b = new Float32Array(w * h), a2 = new Float32Array(a), b2 = new Float32Array(b);
    const seed = (x, y, r) => { for (let j = y - r | 0; j < y + r; j++) for (let i = x - r | 0; i < x + r; i++) if (i > 1 && j > 1 && i < w - 2 && j < h - 2 && (i - x) ** 2 + (j - y) ** 2 < r * r) { b[j * w + i] = .5; a[j * w + i] = .4; } };
    for (const [x, y] of sites) seed(x, y, 4);
    for (let i = 0; i < w * h / 1800; i++) seed(rand() * w, rand() * h, 2.5 + rand() * 2);
    const passes = w * h > 60000 ? 9 : 12;
    return { canvas, poke: (x, y) => seed(x, y, 4), step() {
      for (let pass = 0; pass < passes; pass++) {
        for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, end = i + w - 2; i < end; i++) {
          const u = a[i], v = b[i], uvv = u * v * v;
          a2[i] = u + ((a[i - 1] + a[i + 1] + a[i - w] + a[i + w]) * .25 - u) * .84 - uvv + FEED * (1 - u);
          b2[i] = v + ((b[i - 1] + b[i + 1] + b[i - w] + b[i + w]) * .25 - v) * .42 + uvv - (FEED + KILL) * v;
        }
        for (let y = 0; y < h; y++) { const l = y * w, r = l + w - 1; a2[l] = a2[l + 1]; b2[l] = b2[l + 1]; a2[r] = a2[r - 1]; b2[r] = b2[r - 1]; }
        for (let x = 0; x < w; x++) { const e = (h - 1) * w + x; a2[x] = a2[x + w]; b2[x] = b2[x + w]; a2[e] = a2[e - w]; b2[e] = b2[e - w]; }
        [a, a2, b, b2] = [a2, a, b2, b];
      }
      for (let i = w + 1; i < w * h - w - 1; i++) {
        const light = (b[i] - b[i - w - 1]) * 420; // lit from the top left, so it reads as raised
        pixels[i] = tone[Math.max(0, Math.min(255, b[i] * 660 + light)) | 0];
      }
      for (let i = 0; i < w; i++) { pixels[i] = pixels[i + w]; pixels[w * h - w + i] = pixels[w * h - w - w + i]; }
      show();
    } };
  }

  // Slime mould. Each cell smells three spots ahead, turns to the strongest and
  // leaves more scent. Nobody holds a map. The dots are food.
  function mould(w, h, sites) {
    const { canvas, pixels, show } = field(w, h), rand = random(11), tone = ramp('#0f1a14', '#25331a', '#7a6a14', '#e6a51c', '#fff0b8');
    let trail = new Float32Array(w * h), next = new Float32Array(w * h);
    const many = Math.min(46000, w * h * .13 | 0), X = new Float32Array(many), Y = new Float32Array(many), A = new Float32Array(many);
    for (let i = 0; i < many; i++) {
      X[i] = rand() * w; Y[i] = rand() * h; A[i] = rand() * TAU;
    }
    const smell = (x, y) => x < 1 || y < 1 || x >= w - 1 || y >= h - 1 ? -1 : trail[(y | 0) * w + (x | 0)];
    const food = (x, y, r, much) => { for (let j = Math.max(1, y - r | 0); j < Math.min(h - 1, y + r); j++) for (let i = Math.max(1, x - r | 0); i < Math.min(w - 1, x + r); i++) trail[j * w + i] += much; };
    const LOOK = 11, TURN = .62;
    return { canvas, poke: (x, y) => food(x, y, 5, 26), step() {
      // A few are carried off each step, which keeps the net from ever settling.
      for (let k = 0; k < many / 900; k++) { const i = rand() * many | 0; X[i] = rand() * w; Y[i] = rand() * h; A[i] = rand() * TAU; }
      for (let i = 0; i < many; i++) {
        let a = A[i];
        const x = X[i], y = Y[i], f = smell(x + Math.cos(a) * LOOK, y + Math.sin(a) * LOOK);
        const l = smell(x + Math.cos(a - .55) * LOOK, y + Math.sin(a - .55) * LOOK), r = smell(x + Math.cos(a + .55) * LOOK, y + Math.sin(a + .55) * LOOK);
        if (f < l && f < r) a += rand() < .5 ? TURN : -TURN; else if (l > r && l > f) a -= TURN; else if (r > f) a += TURN;
        const nx = x + Math.cos(a), ny = y + Math.sin(a);
        if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) { A[i] = rand() * TAU; continue; }
        X[i] = nx; Y[i] = ny; A[i] = a;
        const at = (ny | 0) * w + (nx | 0);
        if (trail[at] < 40) trail[at] += 1.3;
      }
      for (const [x, y] of sites) food(x, y, 3, 2.2);
      for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, end = i + w - 2; i < end; i++)
        next[i] = (trail[i] * .6 + (trail[i - 1] + trail[i + 1] + trail[i - w] + trail[i + w]) * .1) * .925;
      [trail, next] = [next, trail];
      for (let i = 0; i < w * h; i++) pixels[i] = tone[Math.min(255, trail[i] * 15) | 0];
      show();
    } };
  }

  // The coat of a cone shell. Each new row is decided by the row before it: a
  // cell turns dark when exactly one of left and (here or right) was dark.
  function shell(w, h) {
    const canvas = sheet(w, h), ctx = canvas.getContext('2d'), rand = random(17), size = w > 700 ? 6 : w > 300 ? 4 : 3;
    const across = Math.ceil(w / size) + 2, down = Math.ceil(h / size) + 1;
    let row = Uint8Array.from({ length: across }, () => rand() < .06 ? 1 : 0), age = 0, wait = 0;
    const lay = y => {
      const band = .5 + .5 * Math.sin(age * .045) * Math.sin(age * .0131 + 2);
      ctx.fillStyle = `rgb(${mix([58, 24, 17], [96, 41, 22], band).map(Math.round)})`;
      ctx.fillRect(0, y, w, size);
      ctx.fillStyle = `rgb(${mix([233, 177, 97], [246, 226, 190], band).map(Math.round)})`;
      for (let i = 0; i < across; i++) if (row[i]) { let j = i; while (j < across && row[j]) j++; ctx.fillRect(i * size, y, (j - i) * size, size); i = j; }
      row = row.map((c, i) => row[(i + across - 1) % across] ^ (c | row[(i + 1) % across]));
      age++;
    };
    for (let i = 0; i < down; i++) lay(i * size);
    return { canvas, poke(x) { const i = x / size | 0; for (let k = -3; k < 4; k++) if (i + k >= 0 && i + k < across) row[i + k] = k === 0 ? 1 : 0; }, step() {
      if (++wait % 3) return;
      ctx.globalCompositeOperation = 'copy'; ctx.drawImage(canvas, 0, -size); ctx.globalCompositeOperation = 'source-over';
      lay(h - size);
    } };
  }

  // Starlings. Match your neighbours, stay near them, do not touch them. The
  // pointer is a hawk.
  function flock(w, h) {
    const canvas = sheet(w, h), ctx = canvas.getContext('2d'), rand = random(23), unit = Math.max(.62, Math.min(1.1, w / 900));
    const many = Math.max(170, Math.min(2100, w * h / 330 | 0)), SEE = 26 * unit;
    const X = new Float32Array(many), Y = new Float32Array(many), U = new Float32Array(many), V = new Float32Array(many), D = Float32Array.from({ length: many }, () => .65 + rand() * .7);
    for (let i = 0; i < many; i++) { const t = rand() * TAU, r = Math.sqrt(rand()) * Math.min(w, h) * .3; X[i] = w / 2 + Math.cos(t) * r * 1.3; Y[i] = h / 2 + Math.sin(t) * r * .8; U[i] = 1.5 + rand(); V[i] = rand() - .5; }
    const cols = Math.ceil(w / SEE) + 2, rows = Math.ceil(h / SEE) + 2, head = new Int32Array(cols * rows), next = new Int32Array(many);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    ['#443a5c', '#7d4f66', '#bd6d5c', '#dd9a62'].forEach((c, i) => sky.addColorStop(i / 3, c));
    const spot = (x, y) => Math.max(0, Math.min(rows - 1, (y / SEE | 0) + 1)) * cols + Math.max(0, Math.min(cols - 1, (x / SEE | 0) + 1));
    let hawk = null, t = 0;
    return { canvas, poke(x, y) { hawk = { x, y, left: 40 }; }, step() {
      t += .006;
      head.fill(-1);
      for (let i = 0; i < many; i++) { const c = spot(X[i], Y[i]); next[i] = head[c]; head[c] = i; }
      // The roost wanders, and the flock leans towards it.
      const rx = w * (.5 + .27 * Math.sin(t * 1.3) + .08 * Math.sin(t * 3.1)), ry = h * (.46 + .25 * Math.sin(t * 1.9 + 1));
      if (hawk && !hawk.left--) hawk = null;
      for (let i = 0; i < many; i++) {
        const x = X[i], y = Y[i], c = spot(x, y);
        let n = 0, au = 0, av = 0, cx = 0, cy = 0, sx = 0, sy = 0;
        for (let oy = -cols; oy <= cols && n < 14; oy += cols) for (let ox = -1; ox < 2 && n < 14; ox++) for (let j = head[c + oy + ox] ?? -1; j >= 0 && n < 14; j = next[j]) {
          if (j === i) continue;
          const dx = X[j] - x, dy = Y[j] - y, d = dx * dx + dy * dy;
          if (d > SEE * SEE) continue;
          n++; au += U[j]; av += V[j]; cx += dx; cy += dy;
          if (d < 150 * unit * unit) { sx -= dx / (d + 1); sy -= dy / (d + 1); }
        }
        let u = U[i], v = V[i];
        if (n) { u += (au / n - u) * .085 + cx / n * .0021 + sx * .6; v += (av / n - v) * .085 + cy / n * .0021 + sy * .6; }
        // Two roosts, so the flock keeps tearing and joining.
        const side = i & 1 ? 1 : -1, ax = rx + side * w * .13 * Math.sin(t * 2.3), ay = ry + side * h * .12 * Math.cos(t * 1.7);
        u += (ax - x) / w * .13; v += (ay - y) / h * .11;
        const ex = w * .12, ey = h * .14;
        if (x < ex) u += (1 - x / ex) * .5; else if (x > w - ex) u -= (1 - (w - x) / ex) * .5;
        if (y < ey) v += (1 - y / ey) * .5; else if (y > h - ey) v -= (1 - (h - y) / ey) * .5;
        if (hawk) { const dx = x - hawk.x, dy = y - hawk.y, d = Math.hypot(dx, dy) + 1, R = 105 * unit; if (d < R) { u += dx / d * (1 - d / R) * 1.1; v += dy / d * (1 - d / R) * 1.1; } }
        const s = Math.hypot(u, v) || 1, pace = Math.max(1.5, Math.min(3.3, s));
        U[i] = u / s * pace; V[i] = v / s * pace;
        X[i] = x + U[i] * unit; Y[i] = y + V[i] * unit;
      }
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1b1420'; ctx.lineCap = 'round';
      for (let layer = 0; layer < 3; layer++) {
        ctx.globalAlpha = .55 + layer * .2; ctx.lineWidth = (1 + layer * .5) * unit; ctx.beginPath();
        for (let i = layer; i < many; i += 3) { const k = 1.5 * D[i]; ctx.moveTo(X[i] - U[i] * k * unit, Y[i] - V[i] * k * unit); ctx.lineTo(X[i], Y[i]); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } };
  }

  // Ferns. A frond is a stem of smaller fronds, all the way down. It begins
  // rolled up and opens from the base.
  function fern(w, h) {
    const canvas = sheet(w, h), ctx = canvas.getContext('2d'), rand = random(29), tall = Math.min(h, w * 1.3) * .95;
    const plant = (x, born) => ({ x, born, lean: (rand() - .5) * .75, size: tall * (.62 + rand() * .5), life: 1500 + rand() * 900, hue: rand() });
    const many = Math.max(3, Math.min(9, Math.round(w / h * 3.4)));
    let time = 0, wind = 0, gust = 0;
    const plants = Array.from({ length: many }, (_, i) => plant((i + .5 + (rand() - .5) * .7) / many * w, -rand() * 900 - 60));
    let paths;
    function frond(x, y, angle, size, open, level, bend, sway) {
      const steps = level ? 15 : 26, step = size / steps;
      let a = angle;
      for (let i = 0; i < steps; i++) {
        const t = i / steps, here = Math.max(0, Math.min(1, open * 1.9 - t * .9));
        // Rolled up near the tip until that part of the stem has opened.
        a += bend / steps * (1 + t) + (1 - here) ** 2 * (level ? .5 : .46) * Math.sign(bend || 1) + sway * t * .02;
        const s = step * (.35 + .65 * here), nx = x + Math.cos(a) * s, ny = y + Math.sin(a) * s;
        const path = paths[level]; path.moveTo(x, y); path.lineTo(nx, ny);
        x = nx; y = ny;
        if (level < 2 && i > (level ? 0 : 2) && here > .08) {
          const leaf = size * (level ? .052 : .46) * Math.min(1, .55 + t * 2.4) * (1 - t) ** .75 * here;
          if (leaf > 1.6) for (const side of [-1, 1]) {
            if (level) { const e = a + side * 1.02; paths[2].moveTo(x, y); paths[2].lineTo(x + Math.cos(e) * leaf, y + Math.sin(e) * leaf); }
            else frond(x, y, a + side * (1.12 - t * .3), leaf, here, 1, -side * .34, sway * .6);
          }
        }
      }
    }
    return { canvas, poke(x, y, dx) { gust += Math.max(-9, Math.min(9, dx)) * .24; }, step() {
      time++;
      gust *= .95; wind += (Math.sin(time * .013) * 1.3 + Math.sin(time * .031) * .5 + gust - wind) * .06;
      const back = ctx.createLinearGradient(0, 0, 0, h);
      back.addColorStop(0, '#0d2a20'); back.addColorStop(1, '#071710');
      ctx.fillStyle = back; ctx.fillRect(0, 0, w, h);
      ctx.lineCap = 'round';
      plants.forEach((p, i) => {
        const age = time - p.born;
        if (age > p.life) { plants[i] = plant(p.x, time); return; }
        paths = [new Path2D(), new Path2D(), new Path2D()];
        const open = Math.min(1, age / 620), fade = Math.min(1, (p.life - age) / 200);
        ctx.globalAlpha = fade;
        frond(p.x, h * 1.03, -Math.PI / 2 + p.lean * .4, p.size, 1 - (1 - open) ** 2, 0, p.lean || .1, wind);
        const width = Math.max(.7, p.size / 330), tint = mix([74, 134, 74], [150, 188, 98], p.hue).map(Math.round);
        ctx.strokeStyle = `rgb(${tint})`; ctx.lineWidth = width * 3.4; ctx.stroke(paths[2]);
        ctx.strokeStyle = `rgb(${mix(tint, [226, 232, 178], .35).map(Math.round)})`; ctx.lineWidth = width; ctx.stroke(paths[1]);
        ctx.lineWidth = width * 2.6; ctx.stroke(paths[0]);
      });
      ctx.globalAlpha = 1;
    } };
  }

  // A river. Water eats the outside of a bend, so bends grow until two of them
  // meet and the river takes the short way. Every old course stays in the soil.
  function river(w, h) {
    const canvas = sheet(w, h), ctx = canvas.getContext('2d'), soil = sheet(w, h), ground = soil.getContext('2d'), rand = random(31);
    const wide = Math.max(5, Math.min(w, h) / 34), gap = wide * .62, bands = ['#7d8f6b', '#c08a55', '#5d7f7b', '#a65a45', '#d2b27a', '#6d6a86', '#93a77f', '#b9774f'];
    ground.fillStyle = '#4b4636'; ground.fillRect(0, 0, w, h);
    let line = [], time = 0, lakes = [];
    for (let x = -w * .12; x <= w * 1.12; x += gap) line.push([x, h / 2 + (Math.sin(x / wide / 3.1) + Math.sin(x / wide / 5.3 + 1)) * wide * .8 + (rand() - .5) * wide * .5]);
    const trace = (c, points) => { c.beginPath(); c.moveTo(...points[0]); for (let i = 1; i < points.length - 1; i++) c.quadraticCurveTo(...points[i], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2); };
    for (const c of [ctx, ground]) { c.lineCap = 'butt'; c.lineJoin = 'round'; }
    const paintSoil = () => { ground.strokeStyle = bands[(time / 150 | 0) % bands.length]; ground.globalAlpha = .5; ground.lineWidth = wide * 1.12; trace(ground, line); ground.stroke(); ground.globalAlpha = .34; ground.strokeStyle = '#3a3428'; ground.lineWidth = .7; ground.stroke(); };
    function flow() {
      // The water arrives from a slightly different side all the time.
      for (let i = 0; i < 4; i++) line[i][1] = h / 2 + Math.sin(time * .011 + i * .25) * wide * 2.2;
      const n = line.length, bend = new Float32Array(n);
      for (let i = 1; i < n - 1; i++) {
        const [ax, ay] = line[i - 1], [bx, by] = line[i], [cx, cy] = line[i + 1];
        const ux = bx - ax, uy = by - ay, vx = cx - bx, vy = cy - by;
        bend[i] = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) / gap * wide;
      }
      // The push at a point is the bend there and, fading, the bends upstream.
      let upstream = 0;
      const moved = line.map((p, i) => {
        upstream = upstream * .84 + bend[i] * .16;
        if (i < 3 || i > n - 4) return p;
        const dx = line[i + 1][0] - line[i - 1][0], dy = line[i + 1][1] - line[i - 1][1], d = Math.hypot(dx, dy) || 1;
        const push = Math.max(-.5, Math.min(.5, (-.55 * bend[i] + 2.6 * upstream))) * wide * .13;
        return [p[0] + dy / d * push, Math.max(-h * .08, Math.min(h * 1.08, p[1] - dx / d * push))];
      });
      // Even out the points.
      const even = [moved[0]];
      for (let i = 1; i < moved.length; i++) {
        const q = even[even.length - 1], p = moved[i], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d > gap * 1.35) even.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], p); else if (d > gap * .55 || i === moved.length - 1) even.push(p);
      }
      for (let i = 1; i < even.length - 1; i++) { even[i] = [even[i][0] * .99 + (even[i - 1][0] + even[i + 1][0]) * .005, even[i][1] * .99 + (even[i - 1][1] + even[i + 1][1]) * .005]; }
      line = even;
      for (let i = 0; i < line.length; i++) for (let j = i + 9; j < line.length; j++) {
        if (Math.abs(line[i][0] - line[j][0]) + Math.abs(line[i][1] - line[j][1]) < wide * 1.25) {
          lakes.push({ points: line.slice(i, j + 1), t: time }); if (lakes.length > 14) lakes.shift();
          line.splice(i + 1, j - i - 1); break;
        }
      }
    }
    // Start with some history already in the ground.
    while (time < 900) { time++; flow(); if (time % 14 === 0) paintSoil(); }
    return { canvas, poke(x, y, dx, dy) {
      for (const p of line) { const d = Math.hypot(p[0] - x, p[1] - y), R = wide * 5; if (d < R) { p[0] += dx * .35 * (1 - d / R); p[1] += dy * .35 * (1 - d / R); } }
    }, step() {
      for (let k = 0; k < 2; k++) {
        time++; flow();
        if (time % 14 === 0) paintSoil();
      }
      ctx.drawImage(soil, 0, 0);
      for (const l of lakes) { if (l.points.length < 3) continue; ctx.globalAlpha = Math.max(0, 1 - (time - l.t) / 2600); ctx.strokeStyle = '#2b6470'; ctx.lineWidth = wide * .95; trace(ctx, l.points); ctx.stroke(); }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#efe3c4'; ctx.lineWidth = wide * 1.5; trace(ctx, line); ctx.stroke();
      ctx.strokeStyle = '#1d5564'; ctx.lineWidth = wide * 1.12; ctx.stroke();
      ctx.strokeStyle = '#6fb0b2'; ctx.lineWidth = Math.max(.8, wide * .12); ctx.setLineDash([wide * 1.3, wide * 2.4]); ctx.lineDashOffset = -time * .45; ctx.stroke(); ctx.setLineDash([]);
    } };
  }

  // Lightning. The charge tries every edge of itself, favouring the steepest
  // way to ground. Most branches fail. The first to touch gets the current.
  function storm(w, h, sites) {
    const canvas = sheet(w, h), ctx = canvas.getContext('2d'), rand = random(37), cell = Math.max(5, Math.sqrt(w * h / 9000));
    const cols = Math.ceil(w / cell) + 1, rows = Math.ceil(h / cell) + 1, volt = new Float32Array(cols * rows), wall = new Uint8Array(cols * rows), from = new Int32Array(cols * rows);
    const jx = Float32Array.from({ length: cols * rows }, () => (rand() - .5) * cell * .8), jy = Float32Array.from({ length: cols * rows }, () => (rand() - .5) * cell * .8);
    let edge, tips, root = 0, struck = null, hold = 0, wish = null, glow = 0;
    const at = i => [(i % cols) * cell + jx[i], (i / cols | 0) * cell + jy[i]];
    function begin() {
      volt.fill(0); wall.fill(0); from.fill(-1); edge = new Set(); tips = []; struck = null; hold = 0; glow = 0;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; volt[i] = y / (rows - 1); if (y === rows - 1) { wall[i] = 2; volt[i] = 1; } }
      const goal = wish || (sites.length ? sites[rand() * sites.length | 0] : null);
      if (goal) { const x = Math.max(1, Math.min(cols - 2, Math.round(goal[0] / cell))), y = Math.max(4, Math.min(rows - 1, Math.round(goal[1] / cell))); for (const o of [0, 1, -1, cols]) { const i = y * cols + x + o; if (i < wall.length) { wall[i] = 2; volt[i] = 1; } } }
      wish = null;
      root = cols + Math.max(2, Math.min(cols - 3, Math.round(cols * (.25 + rand() * .5)))); join(root, -1);
    }
    function join(i, parent) {
      wall[i] = 1; volt[i] = 0; from[i] = parent; edge.delete(i); tips.push(i);
      const x = i % cols;
      for (const o of [-1, 1, -cols, cols, cols - 1, cols + 1]) { const j = i + o; if (j < 0 || j >= wall.length || Math.abs(j % cols - x) > 1) continue; if (!wall[j]) { if (from[j] < 0) from[j] = i; edge.add(j); } else if (wall[j] === 2 && !struck) { struck = [j]; for (let k = i; k >= 0; k = from[k]) struck.push(k); } }
    }
    begin();
    const bolt = path => { ctx.beginPath(); path.forEach((i, k) => ctx[k ? 'lineTo' : 'moveTo'](...at(i))); };
    return { canvas, poke(x, y) { if (y > h * .12) { wish = [x, y]; if (struck && hold > 26) begin(); } }, step() {
      if (!struck) for (let grow = 0; grow < 5 && !struck; grow++) {
        for (let pass = 0; pass < 2; pass++) for (let y = 1; y < rows - 1; y++) for (let i = y * cols + 1, end = i + cols - 2; i < end; i++) if (!wall[i]) volt[i] += ((volt[i - 1] + volt[i + 1] + volt[i - cols] + volt[i + cols]) * .25 - volt[i]) * 1.6;
        let sum = 0; const list = [...edge], odds = list.map(i => sum += Math.max(0, volt[i]) ** 1.25 + 1e-9), pick = rand() * sum;
        const i = list[odds.findIndex(o => o >= pick)]; if (i !== undefined) join(i, from[i]); else begin();
      } else if (++hold > 95) begin();
      const back = ctx.createLinearGradient(0, 0, 0, h);
      back.addColorStop(0, '#15132b'); back.addColorStop(.7, '#2b2447'); back.addColorStop(1, '#4a3354');
      ctx.fillStyle = back; ctx.fillRect(0, 0, w, h);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const dim = struck ? Math.max(0, 1 - hold / 40) : 1, scale = Math.max(.7, cell / 9);
      if (dim) { ctx.beginPath(); for (const i of tips) if (from[i] >= 0) { ctx.moveTo(...at(from[i])); ctx.lineTo(...at(i)); }
        ctx.strokeStyle = '#8d7fc9'; ctx.globalAlpha = .3 * dim; ctx.lineWidth = 4.5 * scale; ctx.stroke(); ctx.strokeStyle = '#d6cdf5'; ctx.globalAlpha = .8 * dim; ctx.lineWidth = 1.1 * scale; ctx.stroke(); }
      if (struck) {
        glow = Math.min(1, hold / 8) * Math.max(0, 1 - Math.max(0, hold - 26) / 60); bolt(struck);
        for (const [c, a, l] of [['#7d6be0', .16, 26], ['#a99bf2', .3, 11], ['#fff6e0', 1, 3.2]]) { ctx.strokeStyle = c; ctx.globalAlpha = a * glow; ctx.lineWidth = l * scale; ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    } };
  }

  // Fireflies. Each keeps its own clock and nudges it forward when a neighbour
  // flashes. Nobody leads, and after a while they are together.
  function lights(w, h) {
    const canvas = sheet(w, h), ctx = canvas.getContext('2d'), rand = random(41), many = Math.max(60, Math.min(460, w * h / 1700 | 0)), near = Math.max(38, Math.sqrt(w * h) * .3), unit = Math.max(.7, Math.min(1.5, Math.min(w, h) / 520));
    const flies = Array.from({ length: many }, () => ({ x: rand() * w, y: h * (.08 + rand() * .88), a: rand() * TAU, clock: rand(), lit: 0, size: .6 + rand() * .8 }));
    const spark = sheet(64, 64), s = spark.getContext('2d'), g = s.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,250,214,1)'); g.addColorStop(.1, 'rgba(255,226,120,.95)'); g.addColorStop(.32, 'rgba(230,180,40,.28)'); g.addColorStop(1, 'rgba(180,140,20,0)');
    s.fillStyle = g; s.fillRect(0, 0, 64, 64);
    const grass = Array.from({ length: Math.round(w / 5) }, () => [rand() * w, h * (.07 + rand() ** 2 * .3), (rand() - .5) * 18]);
    let time = 0, together = 0;
    return { canvas, poke(x, y) { for (const f of flies) if (Math.hypot(f.x - x, f.y - y) < near * .8) { f.clock = rand(); f.a = Math.atan2(f.y - y, f.x - x); f.x += Math.cos(f.a) * 1.6; f.y += Math.sin(f.a) * 1.6; } }, step() {
      time++;
      const flashed = [];
      for (const f of flies) { f.clock += .0068; if (f.clock >= 1) { f.clock = 0; f.lit = 1; flashed.push(f); } }
      for (const f of flashed) for (const o of flies) if (o.clock > .12 && Math.abs(o.x - f.x) < near && Math.abs(o.y - f.y) < near) o.clock = Math.min(1, o.clock * 1.016 + .0014);
      together = flashed.length > many * .6 ? together + 1 : together;
      if (together > 9) { together = 0; for (const f of flies) f.clock = rand(); }
      const back = ctx.createLinearGradient(0, 0, 0, h);
      back.addColorStop(0, '#13233a'); back.addColorStop(.6, '#11302e'); back.addColorStop(1, '#081712');
      ctx.fillStyle = back; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#06110d'; ctx.lineWidth = 1.6 * unit; ctx.beginPath();
      for (const [x, tall, lean] of grass) { const sway = Math.sin(time * .012 + x * .02) * 4; ctx.moveTo(x, h); ctx.quadraticCurveTo(x, h - tall * .6, x + lean + sway, h - tall); }
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      for (const f of flies) {
        f.a += (rand() - .5) * .35; f.x += Math.cos(f.a) * .34 * unit; f.y += Math.sin(f.a) * .24 * unit;
        if (f.x < 0) f.x = w; if (f.x > w) f.x = 0; if (f.y < h * .05 || f.y > h * .97) f.a = -f.a; f.y = Math.max(h * .04, Math.min(h * .98, f.y));
        f.lit *= .955;
        const r = (7 + 30 * f.lit) * f.size * unit; ctx.globalAlpha = Math.min(1, .16 + f.lit); ctx.drawImage(spark, f.x - r, f.y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    } };
  }

  // `fine` systems draw lines and want real pixels. The rest are fields, which
  // are happy to be small and stretched.
  root.Nature = {
    tiny: { make: shell, fine: true }, metal: { make: flock, fine: true }, agents: { make: mould, long: 660 },
    compilers: { make: fern, fine: true }, models: { make: skin, long: 470 }, storage: { make: river, fine: true },
    synthesis: { make: storm, fine: true }, simulation: { make: pond, long: 600 }, life: { make: lights, fine: true }
  };
})(globalThis);
