// Scena 3D: terreno, eserciti istanziati, effetti, camera. Legge la simulazione, non la modifica.
globalThis.View = (() => {
  const T3 = THREE, { C } = MODELS, { W, N } = MAP, TAU = Math.PI * 2, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SKY = '#a9c3cf', V = (x, y, z) => new T3.Vector3(x, y, z);
  const SPACE = { hero: 0, siege: 0, cav: 1.7 };
  class View {
    constructor(canvas) {
      this.r = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); const r = this.r;
      r.outputEncoding = T3.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = T3.PCFShadowMap;
      this.fogBuf = new Uint8Array(N * N).fill(255); this.fogTex = new T3.DataTexture(this.fogBuf, N, N, T3.RedFormat); this.fogTex.minFilter = this.fogTex.magFilter = T3.LinearFilter; this.fogTex.needsUpdate = true;
      this.scene = new T3.Scene(); this.scene.background = C(SKY); this.scene.fog = new T3.Fog(C(SKY), 80, 190);
      this.scene.add(this.hemi = new T3.HemisphereLight(C('#cfe4f2'), C('#5f7082'), .62));
      this.sun = new T3.DirectionalLight(C('#ffdcb0'), .72); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0012; this.sun.shadow.normalBias = .05;
      this.scene.add(this.sun, this.sun.target);
      this.cam = new T3.PerspectiveCamera(38, 1, 1, 400); this.focus = { x: 80, z: 80 }; this.dist = 52; this.yaw = 0; this.pitch = .92; this.ray = new T3.Raycaster();
      this.mat = this.fogged(new T3.MeshLambertMaterial({ vertexColors: true }));
      this.thumbs = this.makeThumbs(); this.terrain(); this.trees(); this.snow(); this.makePools(); this.dyn = new T3.Group(); this.scene.add(this.dyn);
    }
    // Scurisce ciò che è coperto dalla nebbia di guerra
    fogged(m) {
      m.onBeforeCompile = s => {
        s.uniforms.fogT = { value: this.fogTex };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFw;').replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wq = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
          wq = instanceMatrix * wq;
          #endif
          vFw = (modelMatrix * wq).xz / ${W}.;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFw; uniform sampler2D fogT;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat fw = texture2D(fogT, vFw).r; diffuseColor.rgb *= mix(vec3(.13,.2,.27), vec3(1.), fw);');
      }; return m;
    }
    makeThumbs() {
      const r = this.r, out = {}, s = new T3.Scene(), m = new T3.MeshLambertMaterial({ vertexColors: true }), cam = new T3.PerspectiveCamera(30, 1, .1, 200);
      s.add(new T3.HemisphereLight(0xffffff, 0x8090a0, .8)); const l = new T3.DirectionalLight(0xfff0dc, .9); l.position.set(3, 5, 4); s.add(l);
      r.setPixelRatio(1); r.setSize(112, 112, false); r.setClearColor(0, 0); this.geo = {};
      const shoot = (key, parts, ry) => {
        const g = this.geo[key] = MODELS.make(parts); g.computeBoundingSphere(); const b = g.boundingSphere, o = new T3.Mesh(g, m); o.rotation.y = ry; s.add(o);
        const d = b.radius * 3.5, c = b.center.clone().applyEuler(o.rotation); cam.position.set(c.x, c.y + d * .35, c.z + d); cam.lookAt(c); r.render(s, cam); out[key] = r.domElement.toDataURL(); s.remove(o);
      };
      for (const k in MODELS.unit) shoot(k, MODELS.unit[k], .55); for (const k in MODELS.build) shoot('b_' + k, MODELS.build[k], .5); return out;
    }
    terrain() {
      const S = 260, G = 216, g = new T3.PlaneGeometry(S, S, G, G); g.rotateX(-Math.PI / 2); g.translate(W / 2, 0, W / 2);
      const p = g.attributes.position, col = new Float32Array(p.count * 3), snow = C('#eef4f6'), shade = C('#c9dbe5'), rk = C('#6f7a85'), mud = C('#a89c8c'), ice = C('#9cc4cf'), k = new T3.Color();
      for (let i = 0; i < p.count; i++) p.setY(i, MAP.height(p.getX(i), p.getZ(i)));
      g.computeVertexNormals(); const n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), y = p.getY(i); k.copy(snow).lerp(shade, MAP.noise(x * .13, z * .13) * .9);
        const { t, d } = MAP.river(x, z); if (MAP.ford(t) > .4 && d < 9) k.lerp(ice, .55 * (1 - d / 9)); else if (d < 7) k.lerp(ice, MAP.smooth(7, 3, d));
        for (const [bx, bz] of MAP.BASES) k.lerp(mud, .75 * (1 - MAP.smooth(6, 17, Math.hypot(x - bx, z - bz) + MAP.noise(x * .4, z * .4) * 5)));
        for (const [bx, bz] of MAP.OUTPOSTS) k.lerp(mud, .55 * (1 - MAP.smooth(2, 7, Math.hypot(x - bx, z - bz) + MAP.noise(x * .5, z * .5) * 3)));
        if (y > 1) k.lerp(rk, MAP.smooth(.86, .62, n.getY(i)) * MAP.smooth(15, 7, y + MAP.noise(x * .3, z * .3) * 4)); col.set([k.r, k.g, k.b], i * 3);
      }
      g.setAttribute('color', new T3.BufferAttribute(col, 3)); const m = new T3.Mesh(g, this.mat); m.receiveShadow = true; m.castShadow = true; this.scene.add(m);
      const w = new T3.Mesh(new T3.PlaneGeometry(S, S).rotateX(-Math.PI / 2), this.fogged(new T3.MeshPhongMaterial({ color: C('#1f6478'), shininess: 90, specular: C('#8fb8c4'), transparent: true, opacity: .9 }))); w.position.set(W / 2, -.75, W / 2); this.scene.add(w);
      const fl = []; for (let t = -100; t < 100; t += 1.3) { if (MAP.ford(t) > .1) continue; const o = (MAP.hash(t, 3) - .5) * 6 - 7 * Math.sin(t * .055), q = MAP.hash(t, 9); fl.push(['c', [.4 + q, .4 + q, .16, 6], '#e3f0f3', [W / 2 + (t + o) / 1.414, -.68, W / 2 + (t - o) / 1.414], [0, q * 6, 0]]); }
      this.scene.add(new T3.Mesh(MODELS.make(fl), this.mat));
    }
    trees() {
      const L = this.treeList = []; const bad = (x, z) => MAP.BASES.some(b => Math.hypot(b[0] - x, b[1] - z) < 17) || MAP.OUTPOSTS.some(b => Math.hypot(b[0] - x, b[1] - z) < 7) || MAP.LAIRS.some(b => Math.hypot(b[0] - x, b[1] - z) < 6);
      for (let i = 0; i < 5200 && L.length < 950; i++) { const x = MAP.hash(i, 1) * 200 - 20, z = MAP.hash(i, 2) * 200 - 20, r = MAP.rock(x, z), rv = MAP.river(x, z); if (rv.d < 8 || r > .55 || bad(x, z)) continue; if (MAP.noise(x * .075 + 9, z * .075) + (r > .02 ? .3 : 0) < .66) continue; L.push([x, z, .75 + MAP.hash(i, 5) * .7]); }
      const g = MODELS.make([['c', [.14, .2, .9, 5], '#4b3a2e', [0, .4, 0]], ['k', [1.15, 1.7, 7], '#2d5a50', [0, 1.5, 0]], ['k', [.92, 1.5, 7], '#38695c', [0, 2.4, 0]], ['k', [.62, 1.3, 7], '#e6eff1', [0, 3.3, 0]], ['k', [.95, .55, 7], '#dfeaee', [0, 2.62, 0]]]);
      const m = this.tree = new T3.InstancedMesh(g, this.mat, L.length); m.castShadow = true; m.frustumCulled = false; this.scene.add(m); this.resetTrees();
    }
    resetTrees(b) { const m = new T3.Matrix4(); this.treeList.forEach(([x, z, s], i) => { if (b) { if (Math.hypot(x - b.x, z - b.z) > b.r + 1.5) return; s = 0; } m.makeRotationY(i).scale(V(s, s, s)).setPosition(x, MAP.height(x, z) - .1, z); this.tree.setMatrixAt(i, m); }); this.tree.instanceMatrix.needsUpdate = true; }
    snow() {
      const n = 900, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([MAP.hash(i, 1) * 90 - 45, MAP.hash(i, 2) * 40, MAP.hash(i, 3) * 90 - 45], i * 3);
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(a, 3)); this.flakes = new T3.Points(g, new T3.PointsMaterial({ color: 0xffffff, size: .22, transparent: true, opacity: .8, depthWrite: false })); this.flakes.frustumCulled = false; this.scene.add(this.flakes);
    }
    pool(g, mat, n, color) { const m = new T3.InstancedMesh(g, mat, n); m.count = 0; m.frustumCulled = false; if (color) { m.setColorAt(0, new T3.Color(1, 1, 1)); } this.scene.add(m); return m; }
    makePools() {
      this.men = {}; for (const k in MODELS.unit) { const m = this.men[k] = this.pool(this.geo[k], this.mat, DATA.UNITS[k].n * 26); m.castShadow = true; }
      const bn = c => MODELS.make([['c', [.05, .05, 3.4, 5], '#5b4029', [0, 1.7, 0]], ['b', [.95, 1.1, .05], c, [.5, 2.75, 0]], ['s', [.12], '#e6bd4f', [0, 3.45, 0]]]);
      this.banner = ['#2f62b5', '#8b2f52', '#7d868b'].map(c => this.pool(bn(c), this.mat, 60));
      const basic = (c, o = {}) => new T3.MeshBasicMaterial({ color: C(c), ...o });
      this.arrow = this.pool(new T3.BoxGeometry(.07, .07, 1), basic('#4d3a28'), 500); this.fireArrow = this.pool(new T3.BoxGeometry(.13, .13, 1), basic('#ff8a35'), 300); this.bolt = this.pool(new T3.IcosahedronGeometry(.32), basic('#a8ffe8'), 40); this.rock = this.pool(new T3.IcosahedronGeometry(.5), new T3.MeshLambertMaterial({ color: C('#6d757b') }), 40);
      const rg = new T3.RingGeometry(1.92, 2.05, 40).rotateX(-Math.PI / 2); this.ringSel = this.pool(rg, basic('#ffffff', { transparent: true, opacity: .95, depthWrite: false }), 140, true);
      this.bits = []; this.bitM = this.pool(new T3.IcosahedronGeometry(.16), new T3.MeshBasicMaterial({ color: 0xffffff }), 900, true); this.rings = []; this.dead = [];
    }
    reset(sim) {
      this.sim = sim; this.dyn.clear(); this.bmesh = new Map(); this.soul = new Map(); this.zmesh = new Map(); this.bits.length = this.rings.length = this.dead.length = 0; this.resetTrees(); this.postFlags = [];
      for (const o of sim.posts) { const m = new T3.Mesh(this.geo.b_post, this.mat); m.position.set(o.x, MAP.height(o.x, o.z), o.z); m.castShadow = m.receiveShadow = true; const f = ['#2f62b5', '#8b2f52', '#7d868b'].map(c => { const q = new T3.Mesh(MODELS.make(MODELS.flag(0, 5.6, 0, c)), this.mat); q.scale.set(1.4, 1, 1.4); m.add(q); return q; }); this.dyn.add(m); this.postFlags.push(f); }
      this.ghost = new T3.Mesh(this.geo.b_k_farm, new T3.MeshBasicMaterial({ transparent: true, opacity: .55 })); this.ghost.visible = false; this.dyn.add(this.ghost);
      this.aim = new T3.Mesh(new T3.RingGeometry(.93, 1, 48).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ transparent: true, opacity: .95, depthTest: false })); this.aim.visible = false; this.aim.renderOrder = 9; this.dyn.add(this.aim);
      this.fogV = new Float32Array(N * N);
    }
    // --- Effetti ---
    burst(x, y, z, n, c, sp = 5, life = .8) { const k = C(c); for (let i = 0; i < n && this.bits.length < 880; i++) { const a = Math.random() * TAU, v = Math.random() * sp; this.bits.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.random() * sp + 1, vz: Math.sin(a) * v, t: 0, life: life * (.6 + Math.random() * .7), k, s: .7 + Math.random() }); } }
    ring(x, z, r, c, dur = .8) { const m = new T3.Mesh(new T3.RingGeometry(.86, 1, 48).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ color: C(c), transparent: true, depthWrite: false, depthTest: false })); m.position.set(x, MAP.height(x, z) + .3, z); this.dyn.add(m); this.rings.push({ m, r, t: 0, dur }); }
    event(e) {
      const h = (x, z) => MAP.height(x, z), s = this.sim, see = q => s.visible({ side: -1, ...q });
      if (e.t === 'die') {
        const q = e.e; if (q.kind === 'b') { const m = this.bmesh.get(q.id); if (m) { m.fall = .01; this.burst(q.x, h(q.x, q.z) + 1, q.z, q.type === 'fort' ? 160 : 50, '#8e8a86', q.r * 1.5, 1.6); } }
        else this.fall(q, 0);
      }
      if (e.t === 'fall') this.fall(e.e, s.count(e.e));
      if (e.t === 'melee' && see(e)) this.burst(e.x, h(e.x, e.z) + 1, e.z, 3, '#fff3c9', 3, .3);
      if (e.t === 'land' && e.kind !== 'arrow' && see(e)) this.burst(e.x, h(e.x, e.z) + .5, e.z, 14, e.kind === 'bolt' ? '#a8ffe8' : '#d7dee2', 6);
      if (e.t === 'boom') { const c = e.kind === 'sun' ? '#fff0b8' : e.kind === 'comet' ? '#9be9ff' : '#cbb891'; this.burst(e.x, h(e.x, e.z) + .5, e.z, 140, c, 14, 1.3); this.ring(e.x, e.z, e.r * 1.3, c); if (e.kind !== 'rain' && !still) this.shake = .7; }
      if (e.t === 'cast' && e.a.r && e.a.kind !== 'strike' && see(e)) this.ring(e.x, e.z, e.a.r, e.a.kind === 'heal' ? '#8dfab0' : e.side ? '#7ef5d0' : '#ffe08a', 1);
      if (e.t === 'level' && s.visible(e.e)) this.burst(e.e.x, h(e.e.x, e.e.z) + 1, e.e.z, 18, '#ffd964', 4, 1);
      if (e.t === 'build') this.resetTrees(e.e);
    }
    fall(u, n) { const S = this.soul.get(u.id); if (!S || !this.sim.visible(u)) return; while (S.length > n) { const p = S.pop(); if (this.dead.length < 160) this.dead.push({ type: u.type, x: p.x, z: p.z, f: p.f, t: 0 }); } }

    resize(w, h) { this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio, w > 1500 ? 1.5 : 2)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    placeCam() {
      const f = this.focus, c = Math.cos(this.pitch), y = MAP.smooth(0, 1, 1) * .8; f.x = Math.max(4, Math.min(W - 4, f.x)); f.z = Math.max(6, Math.min(W + 2, f.z));
      const s = this.shake > 0 ? this.shake : 0, q = () => (Math.random() - .5) * s;
      this.cam.position.set(f.x + Math.sin(this.yaw) * c * this.dist + q(), y + Math.sin(this.pitch) * this.dist + q(), f.z + Math.cos(this.yaw) * c * this.dist); this.cam.lookAt(f.x, y, f.z); this.cam.updateMatrixWorld();
      const k = Math.min(75, 22 + this.dist * .72), sc = this.sun.shadow.camera; this.sun.position.set(f.x - 38, 62, f.z - 22); this.sun.target.position.set(f.x, 0, f.z); if (sc.right !== k) { sc.left = sc.bottom = -k; sc.right = sc.top = k; sc.far = 170; sc.updateProjectionMatrix(); }
    }
    ground(px, py) { // punto del terreno sotto il cursore
      this.ray.setFromCamera({ x: px / this.w * 2 - 1, y: 1 - py / this.h * 2 }, this.cam); const { origin: o, direction: d } = this.ray.ray; if (d.y > -.02) return null;
      let t = Math.max(0, (o.y - 16) / -d.y); for (let i = 0; i < 400; i++) { const x = o.x + d.x * t, z = o.z + d.z * t, g = o.y + d.y * t - Math.max(-.75, MAP.height(x, z)); if (g < .05) return { x, z }; t += Math.max(.05, g * .5); } return null;
    }
    project(x, y, z) { const v = V(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, ok: v.z < 1 }; }

    draw(dt, sel) {
      const s = this.sim, now = performance.now() / 1000, M = new T3.Matrix4(), Q = new T3.Quaternion(), E = new T3.Euler(0, 0, 0, 'YXZ'), P = V(), S = V(1, 1, 1), H = MAP.height;
      const set = (m, x, y, z, rx, ry, rz, k = 1) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count++, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(k, k, k))); };
      if (this.shake > 0) this.shake -= dt; this.placeCam();
      // nebbia di guerra
      for (let i = 0; i < N * N; i++) { const t = this.reveal || s.over || s.vis[i] ? 1 : s.seen[i] ? .5 : .18; this.fogV[i] += (t - this.fogV[i]) * Math.min(1, dt * 5); this.fogBuf[i] = this.fogV[i] * 255; } this.fogTex.needsUpdate = true;
      // soldati
      const pools = [...Object.values(this.men), ...this.banner, this.arrow, this.fireArrow, this.bolt, this.rock, this.ringSel, this.bitM]; for (const m of pools) m.count = 0;
      const alive = new Set();
      for (const u of s.units) {
        alive.add(u.id); const n = s.count(u), T = u.T; let L = this.soul.get(u.id); const fresh = !L; if (!L) this.soul.set(u.id, L = []);
        const sp = SPACE[T.cls] ?? .95, cols = T.cls === 'cav' ? 3 : 4, cf = Math.cos(u.face), sf = Math.sin(u.face), rows = Math.ceil(T.n / cols), vis = this.reveal || s.visible(u);
        for (let i = 0; i < n; i++) {
          const a = i % cols - (cols - 1) / 2, b = (rows - 1) / 2 - Math.floor(i / cols), lun = u.fight && T.range < 8 ? .55 : 0, jx = (MAP.hash(i, u.id) - .5) * .3, jz = (MAP.hash(u.id, i) - .5) * .3;
          const ox = T.n > 1 ? a * sp + jx : 0, oz = (T.n > 1 ? b * sp * 1.05 + jz : 0) + lun, tx = u.x + ox * cf + oz * sf, tz = u.z - ox * sf + oz * cf;
          let p = L[i]; if (!p) p = L[i] = fresh ? { x: tx, z: tz, f: u.face } : { x: u.x, z: u.z, f: u.face };
          const dx = tx - p.x, dz = tz - p.z, k = Math.min(1, dt * (T.n > 1 ? 7 : 16)); p.x += dx * k; p.z += dz * k; let df = u.face - p.f; df = Math.atan2(Math.sin(df), Math.cos(df)); p.f += df * Math.min(1, dt * 8);
          if (!vis) continue; const run = u.moving || Math.hypot(dx, dz) > .4, ph = now * (T.cls === 'cav' ? 13 : T.cls === 'siege' ? 6 : 11) + i * 1.7;
          let y = run ? Math.abs(Math.sin(ph)) * (T.cls === 'cav' ? .22 : .1) : 0, rx = run ? .1 : 0, rz = run ? Math.sin(ph) * .06 : 0;
          if (T.shot === 'rock') y = rx = rz = 0; if (u.fight && T.shot !== 'rock') { const q = Math.sin(now * 8 / T.rate + i * 2.1); rx = Math.max(0, q) * .38; y = Math.max(0, q) * .06; }
          set(this.men[u.type], p.x, H(p.x, p.z) + y, p.z, rx, p.f, rz);
        }
        L.length = Math.min(L.length, n); if (!vis) continue;
        if (T.n > 1) { const p = L[Math.min(1, n - 1)]; set(this.banner[u.side], p.x - .3 * sf, H(p.x, p.z), p.z - .3 * cf, 0, this.yaw, Math.sin(now * 2 + u.id) * .04); }
        const on = sel.has(u.id); if (on || u.buff > 0 || T.hero) { set(this.ringSel, u.x, H(u.x, u.z) + .3, u.z, 0, 0, 0, (T.n > 1 ? 1.15 : .8)); this.ringSel.setColorAt(this.ringSel.count - 1, C(on ? '#ffffff' : u.buff > 0 ? '#ffc93c' : u.side === s.player ? '#4d8dff' : '#e23b4e')); }
      }
      for (const k of this.soul.keys()) if (!alive.has(k)) this.soul.delete(k);
      for (const d of this.dead) { d.t += dt; const a = Math.min(1, d.t * 3) * 1.5; set(this.men[d.type], d.x, H(d.x, d.z) + .12 - Math.max(0, d.t - 2.5) * .5, d.z, -a, d.f, 0); } this.dead = this.dead.filter(d => d.t < 4);
      // edifici
      for (const b of s.builds) {
        let m = this.bmesh.get(b.id); if (!m) { const key = b.type === 'lair' ? 'b_lair' : 'b_' + s.sides[b.side].f + '_' + b.type; m = new T3.Mesh(this.geo[key], this.mat); m.castShadow = m.receiveShadow = true; m.position.set(b.x, H(b.x, b.z) - .1, b.z); m.rotation.y = b.type === 'lair' ? b.id : b.side ? -.5 : .4; this.dyn.add(m); this.bmesh.set(b.id, m); }
        m.visible = !!(b.known || this.reveal || s.visible(b)); m.scale.y = .12 + .88 * b.prog;
        if (m.visible && b.prog < 1 && Math.random() < dt * 8) this.burst(b.x + (Math.random() - .5) * b.r * 2, m.position.y + b.prog * 3, b.z + (Math.random() - .5) * b.r * 2, 1, '#cdbb9b', 2);
        if (m.visible && b.prog >= 1 && b.hp < b.max * .55 && Math.random() < dt * 22 * (1 - b.hp / b.max)) this.burst(b.x + (Math.random() - .5) * b.r, m.position.y + 3, b.z + (Math.random() - .5) * b.r, 1, Math.random() < .5 ? '#ff7d2e' : '#3c3b40', 2.5, 1.4);
        if (sel.has(b.id)) { set(this.ringSel, b.x, m.position.y + .3, b.z, 0, 0, 0, b.r / 1.8); this.ringSel.setColorAt(this.ringSel.count - 1, C('#ffffff')); if (b.rally) set(this.banner[b.side], b.rally[0], H(...b.rally), b.rally[1], 0, this.yaw, 0); }
      }
      for (const [id, m] of this.bmesh) if (!s.byId.has(id)) { m.fall = (m.fall || .01) + dt; m.position.y -= dt * m.fall * 5; m.rotation.z += dt * .06; if (m.fall > 2.2) { this.dyn.remove(m); this.bmesh.delete(id); } }
      s.posts.forEach((o, i) => this.postFlags[i].forEach((f, j) => { f.visible = o.side === j; f.rotation.y = this.yaw + Math.sin(now * 2) * .1; }));
      // proiettili
      const flame = s.sides.map(q => q.upg.fire);
      for (const q of s.shots) {
        const k = Math.min(1, q.t / q.dur), m = q.kind === 'rock' ? this.rock : q.kind === 'bolt' ? this.bolt : q.src.kind === 'u' && flame[q.side] ? this.fireArrow : this.arrow, dx = q.x1 - q.x0, dz = q.z1 - q.z0, x = q.x0 + dx * k, z = q.z0 + dz * k; if (!this.reveal && !s.visible({ side: -1, x, z })) continue;
        const y0 = H(q.x0, q.z0) + q.y0, y1 = H(q.x1, q.z1) + 1, y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * q.arc, sl = (y1 - y0 + Math.cos(k * Math.PI) * Math.PI * q.arc) / (Math.hypot(dx, dz) || 1), n = q.kind === 'arrow' ? q.n : 1;
        for (let i = 0; i < n; i++) set(m, x + (n > 1 ? (MAP.hash(i, 1) - .5) * 3 : 0), y + (n > 1 ? MAP.hash(i, 2) * .6 : 0), z + (n > 1 ? (MAP.hash(i, 3) - .5) * 3 : 0), -Math.atan(sl), Math.atan2(dx, dz), 0);
      }
      // zone di potere
      for (const z of s.zones) {
        let m = this.zmesh.get(z); const col = z.kind === 'sun' ? '#fff2b8' : z.kind === 'rain' ? '#e8d9b0' : '#9be9ff';
        if (!m) { m = new T3.Group(); const c = new T3.Mesh(new T3.CircleGeometry(z.r, 40).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ color: C(col), transparent: true, opacity: .3, depthWrite: false, depthTest: false })); m.add(c); if (z.kind === 'sun') m.add(m.beam = new T3.Mesh(new T3.CylinderGeometry(z.r * .8, z.r * .8, 90, 24, 1, true), new T3.MeshBasicMaterial({ color: C(col), transparent: true, opacity: 0, side: T3.DoubleSide, depthWrite: false }))); if (z.kind === 'comet') m.add(m.ball = new T3.Mesh(new T3.IcosahedronGeometry(3.4), new T3.MeshLambertMaterial({ color: C('#54708a'), emissive: C('#1d6a80') }))); m.position.set(z.x, H(z.x, z.z) + .3, z.z); this.dyn.add(m); this.zmesh.set(z, m); }
        if (m.beam) m.beam.material.opacity = Math.max(0, .75 - Math.abs(z.t - 1.7) * .7); if (m.ball) { const k = 1 - z.t / z.delay; m.ball.visible = k > 0; m.ball.position.set(-26 * k, 60 * k, -14 * k); m.ball.rotation.x += dt * 3; if (k > 0) this.burst(z.x - 26 * k, 60 * k + 1, z.z - 14 * k, 3, '#bdf3ff', 3, .7); }
        const y = H(z.x, z.z); if (z.kind === 'storm') for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * z.r; if (this.bits.length < 860) this.bits.push({ x: z.x + Math.cos(a) * r, y: y + Math.random() * 6, z: z.z + Math.sin(a) * r, vx: -Math.sin(a) * 13, vy: 2, vz: Math.cos(a) * 13, t: 0, life: .7, k: C('#ffffff'), s: 1.3 }); }
        if (z.kind === 'rain' && z.t < 1.3) for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * z.r; set(this.arrow, z.x + Math.cos(a) * r, y + Math.random() * 9, z.z + Math.sin(a) * r, 1.4, 0, 0, 1.4); }
      }
      for (const [z, m] of this.zmesh) if (!s.zones.includes(z)) { this.dyn.remove(m); this.zmesh.delete(z); }
      for (const b of this.bits) { b.t += dt; b.vy -= 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const k = Math.max(0, 1 - b.t / b.life) * b.s; set(this.bitM, b.x, b.y, b.z, 0, 0, 0, k); if (this.bitM.count) this.bitM.setColorAt(this.bitM.count - 1, b.k); } this.bits = this.bits.filter(b => b.t < b.life);
      for (const r of this.rings) { r.t += dt; const k = r.t / r.dur, q = r.r * Math.min(1, .2 + k); r.m.scale.set(q, 1, q); r.m.material.opacity = Math.max(0, 1 - k); if (k >= 1) this.dyn.remove(r.m); } this.rings = this.rings.filter(r => r.t < r.dur);
      for (const m of pools) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      if (!still) { const a = this.flakes.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * (3 + i % 5); if (y < 0) y += 40; a.setY(i, y); a.setX(i, (a.getX(i) + dt * 2.5 + 45) % 90 - 45); } a.needsUpdate = true; } this.flakes.position.set(this.focus.x, 0, this.focus.z);
      this.r.render(this.scene, this.cam);
    }
  }
  return View;
})();
