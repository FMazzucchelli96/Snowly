// Mappa: rilievo, fiume, zone percorribili e ricerca del percorso. Nessuna dipendenza dalla grafica.
globalThis.MAP = (() => {
  const W = 160, N = 80, CS = W / N, R2 = Math.SQRT2;
  const mirror = a => a.flatMap(p => [p, [W - p[0], W - p[1], ...p.slice(2)]]);
  const BLOBS = mirror([[62, 120, 9], [36, 88, 8], [78, 104, 5], [112, 142, 10], [14, 100, 8], [56, 150, 7]]);
  const BASES = [[28, 132], [132, 28]];
  const OUTPOSTS = [[80, 80], [96, 118], [64, 42]];
  const LAIRS = mirror([[16, 70], [60, 90]]);
  const FORDS = [[0, 10], [62, 7], [-62, 7]];

  const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // Distanza dall'asse del fiume; t scorre lungo il fiume
  const river = (x, z) => { const t = (x + z - W) / R2; return { t, d: Math.abs((x - z) / R2 + 7 * Math.sin(t * .055)) }; };
  const ford = t => { let f = 0; for (const [c, w] of FORDS) f = Math.max(f, 1 - smooth(w - 1.5, w + 2, Math.abs(t - c))); return f; };
  // 0 = pianura, >0.12 = roccia invalicabile
  const rock = (x, z) => {
    let m = 0; const wob = (noise(x * .22, z * .22) - .5) * .35;
    for (const [bx, bz, r] of BLOBS) m = Math.max(m, 1 - Math.hypot(x - bx, z - bz) / r + wob * .7);
    const e = Math.min(x, z, W - x, W - z);
    m = Math.max(m, (6 - e) / 14 + wob * .35);
    const { t, d } = river(x, z);
    if (d < 9) m *= smooth(4, 9, d);
    return Math.min(1.5, Math.max(0, m));
  };
  const height = (x, z) => {
    const m = rock(x, z), { t, d } = river(x, z);
    let h = noise(x * .06, z * .06) * 1.5 + noise(x * .2, z * .2) * .3;
    for (const [bx, bz] of BASES) { const k = 1 - smooth(12, 24, Math.hypot(x - bx, z - bz)); h = h * (1 - k) + .9 * k; }
    if (m > 0) h += Math.pow(m, .85) * 13 * (.65 + noise(x * .35, z * .35) * .7);
    const w = (1 - smooth(3, 7, d)) * (1 - ford(t));
    return h * (1 - w) - 2 * w;
  };
  const natural = (x, z) => { const { t, d } = river(x, z); return rock(x, z) > .12 || (d < 5 && ford(t) < .5); };

  // --- Griglia di navigazione (una per partita: gli edifici la modificano) ---
  class Grid {
    constructor() {
      this.base = new Uint8Array(N * N); this.occ = new Uint8Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.base[j * N + i] = natural((i + .5) * CS, (j + .5) * CS) ? 1 : 0;
      this.g = new Float32Array(N * N); this.from = new Int32Array(N * N); this.mark = new Int32Array(N * N); this.run = 0;
    }
    cell(x, z) { const i = Math.floor(x / CS), j = Math.floor(z / CS); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; }
    blocked(x, z) { const c = this.cell(x, z); return c < 0 || this.base[c] + this.occ[c] > 0; }
    stamp(x, z, r, v) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (Math.hypot((i + .5) * CS - x, (j + .5) * CS - z) < r) this.occ[j * N + i] += v;
    }
    los(x0, z0, x1, z1) {
      const d = Math.hypot(x1 - x0, z1 - z0), s = Math.ceil(d / .7);
      for (let k = 1; k <= s; k++) if (this.blocked(x0 + (x1 - x0) * k / s, z0 + (z1 - z0) * k / s)) return false;
      return true;
    }
    free(x, z) { // punto libero più vicino
      if (!this.blocked(x, z)) return [x, z];
      for (let r = 1; r < 30; r++) for (let a = 0; a < 16; a++) {
        const p = x + Math.cos(a * Math.PI / 8) * r, q = z + Math.sin(a * Math.PI / 8) * r;
        if (!this.blocked(p, q)) return [p, q];
      }
      return [x, z];
    }
    // A*: si ferma entro "reach" dalla meta; se irraggiungibile, va al punto più vicino
    path(x0, z0, x1, z1, reach = 0) {
      if (reach === 0) [x1, z1] = this.free(x1, z1);
      if (this.los(x0, z0, x1, z1)) return [[x1, z1]];
      const [sx, sz] = this.free(x0, z0), s = this.cell(sx, sz), run = ++this.run, { g, from, mark, base, occ } = this;
      const gi = x1 / CS - .5, gj = z1 / CS - .5, H = c => Math.hypot(c % N - gi, Math.floor(c / N) - gj);
      const hp = [], hk = [];
      const push = (c, k) => { let i = hp.length; hp.push(c); hk.push(k); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hp[i] = hp[p]; hk[i] = hk[p]; i = p; } hp[i] = c; hk[i] = k; };
      const pop = () => {
        const r = hp[0], c = hp.pop(), k = hk.pop(), n = hp.length; if (!n) return r;
        let i = 0; for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && hk[q + 1] < hk[q]) q++; if (hk[q] >= k) break; hp[i] = hp[q]; hk[i] = hk[q]; i = q; }
        hp[i] = c; hk[i] = k; return r;
      };
      g[s] = 0; from[s] = -1; mark[s] = run; push(s, H(s));
      let best = s, bh = H(s); const stop = Math.max(.75, reach / CS);
      while (hp.length) {
        const c = pop(), h = H(c); if (h < bh) { bh = h; best = c; } if (h <= stop) { best = c; break; }
        const ci = c % N, cj = (c / N) | 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= N || j >= N) continue;
          const n = j * N + i; if (base[n] + occ[n]) continue;
          if (di && dj && (base[cj * N + i] + occ[cj * N + i] || base[j * N + ci] + occ[j * N + ci])) continue;
          const v = g[c] + (di && dj ? 1.414 : 1); if (mark[n] === run && g[n] <= v) continue;
          mark[n] = run; g[n] = v; from[n] = c; push(n, v + H(n));
        }
      }
      const raw = []; for (let c = best; c >= 0; c = from[c]) raw.push([(c % N + .5) * CS, (Math.floor(c / N) + .5) * CS]); raw.reverse();
      if (reach === 0 && bh <= 1) raw.push([x1, z1]);
      const out = []; let px = x0, pz = z0, i = 0;
      while (i < raw.length) { let k = i; while (k + 1 < raw.length && this.los(px, pz, ...raw[k + 1])) k++; out.push(raw[k]); [px, pz] = raw[k]; i = k + 1; }
      return out;
    }
  }
  return { W, N, CS, BASES, OUTPOSTS, LAIRS, height, rock, river, ford, noise, hash, smooth, Grid };
})();
