// Simulazione della partita: ordini, combattimento, economia, poteri. Gira anche senza browser (vedi test/).
globalThis.Sim = (() => {
  const { UNITS, COUNTER, BUILD, UPG, FACTIONS, DIFF } = DATA, { W, N, CS } = MAP;
  const NEUTRAL = 2, UR = 1.5;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  class Sim {
    constructor({ player = 'k', diff = 'normal', auto = false } = {}) {
      this.t = 0; this.id = 1; this.grid = new MAP.Grid(); this.units = []; this.builds = []; this.posts = []; this.shots = []; this.zones = [];
      this.ev = []; this.byId = new Map(); this.over = null; this.player = player === 'k' ? 0 : 1;
      this.sides = ['k', 'd'].map((f, i) => ({ f, i, gold: 1200, pp: 0, val: 0, powers: FACTIONS[f].powers.map(() => ({ own: false, cd: 0 })), upg: {}, eco: 1, dead: {}, kills: 0, lost: 0, earned: 0, trained: 0, lvl: {} }));
      this.sides.forEach((s, i) => { if (auto || i !== this.player) { s.ai = new AI(this, i, DIFF[diff]); s.eco = s.ai.d.eco; } });
      MAP.BASES.forEach(([x, z], i) => {
        const b = this.addBuild('fort', i, x, z, true), k = i ? 1 : -1;
        b.rally = [x - k * 11, z + k * 11];
        ['sword', 'bow'].forEach((r, j) => this.addUnit(this.sides[i].f + '_' + r, i, x - k * (9 + j * 4), z + k * (13 - j * 4)));
      });
      MAP.OUTPOSTS.forEach(([x, z]) => { const o = { id: this.id++, kind: 'o', side: NEUTRAL, x, z, cap: 0, by: NEUTRAL, r: 2, name: 'Avamposto' }; this.posts.push(o); this.byId.set(o.id, o); });
      MAP.LAIRS.forEach(([x, z]) => { this.addBuild('lair', NEUTRAL, x, z, true); this.addUnit('n_wolf', NEUTRAL, x + 4, z + 2); });
      this.vis = new Uint8Array(N * N); this.seen = new Uint8Array(N * N); this.look(); this.vt = 0; this.et = 0;
    }

    // --- Creazione ---
    addUnit(type, side, x, z, o = {}) {
      const T = UNITS[type]; [x, z] = this.grid.free(x, z);
      const u = { id: this.id++, kind: 'u', type, T, side, x, z, hp: T.hp, max: T.hp, r: UR, face: side === 1 ? Math.PI * .75 : -Math.PI * .25, order: 'idle', path: null, dest: null, target: null, auto: false, cd: 0, th: Math.random() * .4, rp: 0, home: [x, z], lvl: 1, xp: 0, buff: 0, slow: 0, calm: 9, stuck: 0, moving: false, acd: [0, 0], run: 0, ...o };
      if (T.hero && this.sides[side]?.lvl[type]) { u.lvl = this.sides[side].lvl[type]; this.scale(u); u.hp = u.max; }
      this.units.push(u); this.byId.set(u.id, u); return u;
    }
    addBuild(type, side, x, z, done) {
      const T = BUILD[type], b = { id: this.id++, kind: 'b', type, T, side, x, z, r: T.r, hp: done ? T.hp : T.hp * .15, max: T.hp, prog: done ? 1 : 0, queue: [], qt: 0, rally: null, cd: 0, eff: 1, calm: 9 };
      this.builds.push(b); this.byId.set(b.id, b); this.grid.stamp(x, z, T.r + .4, 1); this.eff(); return b;
    }
    name(e) { return e.kind === 'b' ? FACTIONS[this.sides[e.side]?.f]?.names[e.type] || e.T.name : e.kind === 'o' ? e.name : e.T.name; }
    scale(u) { const k = 1 + (u.lvl - 1) * (u.T.hero ? .08 : .12), f = u.hp / u.max; u.max = u.T.hp * k; u.hp = u.max * f; }
    count(u) { return Math.max(1, Math.ceil(u.T.n * u.hp / u.max)); }

    // --- Economia ---
    eff() {
      const F = this.builds.filter(b => b.type === 'farm');
      for (const b of F) b.eff = Math.max(.35, 1 - .22 * F.filter(o => o !== b && o.side === b.side && dist(o, b) < 20).length);
    }
    effAt(side, x, z) { return Math.max(.35, 1 - .22 * this.builds.filter(b => b.type === 'farm' && b.side === side && Math.hypot(b.x - x, b.z - z) < 20).length); }
    income(s) {
      let g = 5; for (const b of this.builds) if (b.side === s && b.type === 'farm' && b.prog >= 1) g += 4.2 * b.eff;
      for (const o of this.posts) if (o.side === s) g += 5; return g * this.sides[s].eco;
    }
    cap(s) { return Math.min(130, 60 + 10 * this.builds.filter(b => b.side === s && b.type === 'farm' && b.prog >= 1).length); }
    used(s) {
      let c = 0; for (const u of this.units) if (u.side === s) c += u.life ? 0 : u.T.cp;
      for (const b of this.builds) if (b.side === s) for (const q of b.queue) if (!UPG[q]) c += UNITS[q].cp; return c;
    }
    price(s, type) { const T = UNITS[type]; return Math.round(T.cost * (this.sides[s].dead[type] ? .6 : 1)); }
    // Ritorna null se possibile, altrimenti il motivo
    whyNot(b, type) {
      const S = this.sides[b.side]; if (b.prog < 1) return 'In costruzione'; if (b.queue.length >= 5) return 'Coda piena';
      if (UPG[type]) { if (S.upg[type]) return 'Già ottenuto'; if (this.builds.some(o => o.side === b.side && o.queue.includes(type))) return 'In corso'; return S.gold < UPG[type].cost ? 'Monete insufficienti' : null; }
      const T = UNITS[type];
      if (T.hero && (this.units.some(u => u.side === b.side && u.type === type) || this.builds.some(o => o.side === b.side && o.queue.includes(type)))) return 'Già in campo';
      if (this.used(b.side) + T.cp > this.cap(b.side)) return 'Comando al limite: servono fattorie';
      return S.gold < this.price(b.side, type) ? 'Monete insufficienti' : null;
    }
    train(b, type) {
      const no = this.whyNot(b, type); if (no) return no;
      const c = UPG[type] ? UPG[type].cost : this.price(b.side, type); this.sides[b.side].gold -= c; (b.paid ||= []).push(c); b.queue.push(type); return null;
    }
    cancel(b, i) { if (i >= b.queue.length) return; b.queue.splice(i, 1); this.sides[b.side].gold += b.paid.splice(i, 1)[0]; if (!i) b.qt = 0; }
    canPlace(side, type, x, z) {
      const T = BUILD[type]; if (x < 7 || z < 7 || x > W - 7 || z > W - 7) return 'Fuori dai confini';
      for (let a = 0; a < 12; a++) for (const k of [0, .55, 1.15]) if (this.grid.blocked(x + Math.cos(a * Math.PI / 6) * T.r * k, z + Math.sin(a * Math.PI / 6) * T.r * k)) return 'Terreno non adatto';
      for (const b of this.builds) if (Math.hypot(b.x - x, b.z - z) < b.r + T.r + 2.5) return 'Troppo vicino a un altro edificio';
      for (const o of this.posts) if (Math.hypot(o.x - x, o.z - z) < T.r + 8) return 'Troppo vicino all’avamposto';
      if (this.units.some(u => u.side !== side && Math.hypot(u.x - x, u.z - z) < T.r + 6)) return 'Nemici nella zona';
      if (!this.builds.some(b => b.side === side && Math.hypot(b.x - x, b.z - z) < 36) && !this.posts.some(o => o.side === side && Math.hypot(o.x - x, o.z - z) < 28)) return 'Troppo lontano dal tuo territorio';
      return null;
    }
    place(side, type, x, z) {
      const no = this.canPlace(side, type, x, z); if (no) return no; const S = this.sides[side], c = BUILD[type].cost;
      if (S.gold < c) return 'Monete insufficienti'; S.gold -= c; const b = this.addBuild(type, side, x, z); this.ev.push({ t: 'build', e: b }); return null;
    }
    sell(b) { if (b.type === 'fort') return; this.sides[b.side].gold += b.T.cost * .4 * b.hp / b.max; b.queue.forEach((_, i) => { this.sides[b.side].gold += b.paid[i]; }); this.remove(b); }

    // --- Ordini ---
    goTo(u, x, z, reach = 0) { u.path = this.grid.path(u.x, u.z, x, z, reach); u.stuck = 0; }
    order(us, kind, x, z) {
      if (!us.length) return; const cx = us.reduce((a, u) => a + u.x, 0) / us.length, cz = us.reduce((a, u) => a + u.z, 0) / us.length;
      const a = Math.atan2(z - cz, x - cx), cols = Math.ceil(Math.sqrt(us.length * 1.8)), sp = 4;
      // davanti la mischia, dietro chi tira
      const s = [...us].sort((p, q) => (p.T.range > 8) - (q.T.range > 8) || p.id - q.id);
      s.forEach((u, i) => {
        const row = Math.floor(i / cols), inRow = Math.min(cols, s.length - row * cols), o = (i % cols - (inRow - 1) / 2) * sp, d = -row * sp;
        const p = this.grid.free(x + Math.cos(a) * d - Math.sin(a) * o, z + Math.sin(a) * d + Math.cos(a) * o);
        u.order = kind; u.target = null; u.auto = false; u.dest = p; u.home = p; u.th = .1; this.goTo(u, ...p);
      });
    }
    attack(us, e) { for (const u of us) { u.order = 'attack'; u.target = e.id; u.auto = false; u.rp = 0; u.path = null; } }
    stop(us, hold) { for (const u of us) { u.order = hold ? 'hold' : 'idle'; u.target = null; u.path = null; u.home = [u.x, u.z]; } }

    // --- Combattimento ---
    near(x, z, r, f) { return this.units.filter(u => Math.hypot(u.x - x, u.z - z) < r + (f.pad || 0) && f(u)); }
    acquire(e, range, noBuild) {
      let best = null, bd = 1e9;
      for (const u of this.units) if (u.side !== e.side) { const d = dist(u, e); if (d < range && d < bd) { bd = d; best = u; } }
      if (!best && !noBuild) for (const b of this.builds) if (b.side !== e.side) { const d = dist(b, e) - b.r; if (d < range && d < bd) { bd = d; best = b; } }
      return best;
    }
    dmgOf(u, t) {
      const S = this.sides[u.side]; let d = u.T.dmg;
      if (u.kind === 'u') {
        d *= (.3 + .7 * this.count(u) / u.T.n) * (1 + (u.lvl - 1) * (u.T.hero ? .08 : .12));
        if (u.buff > 0) d *= 1.4; if (u.slow > 0) d *= .7; if (u.lead) d *= 1.15;
        if (S?.upg.blade && u.T.range < 8) d *= 1.25;
        if (S?.upg.fire && u.T.shot === 'arrow') d *= t.kind === 'b' ? 3 : 1.3;
      }
      return d;
    }
    hurt(src, side, cls, t, d) {
      if (!t || t.hp <= 0 || this.over) return; const tc = t.kind === 'b' ? 'build' : t.T.cls; d *= COUNTER[cls]?.[tc] ?? 1;
      if (t.kind === 'u') { if (t.buff > 0) d *= .7; if (this.sides[t.side]?.upg.armor && !t.T.hero) d *= .8; }
      const old = t.kind === 'u' ? this.count(t) : 0; t.hp -= d; t.calm = 0;
      if (t.kind === 'u' && src?.hp > 0 && t.order === 'idle' && !t.target) { t.target = src.id; t.auto = true; }
      if (t.side === this.player) this.ev.push({ t: 'hurt', e: t });
      if (t.hp <= 0) {
        const v = t.T.cost || 0;
        if (this.sides[side] && t.side !== side) {
          const S = this.sides[side]; S.kills += t.T.n || 0; S.val += v; while (S.val >= 420) { S.val -= 420; S.pp++; }
          if (t.type === 'lair') { S.gold += 500; this.ev.push({ t: 'loot', side, x: t.x, z: t.z }); }
          if (src?.kind === 'u' && src.hp > 0) this.xp(src, v);
          for (const h of this.units) if (h.side === side && h.T.hero && h !== src && dist(h, t) < 22) this.xp(h, v * .5);
        }
        this.remove(t);
      } else if (old && this.count(t) < old) this.ev.push({ t: 'fall', e: t });
    }
    xp(u, v) {
      const top = u.T.hero ? 10 : 5, need = () => (u.T.hero ? 260 : 220) * u.lvl; u.xp += v;
      while (u.lvl < top && u.xp >= need()) { u.xp -= need(); u.lvl++; this.scale(u); u.hp = Math.min(u.max, u.hp + u.max * .15); this.ev.push({ t: 'level', e: u }); }
    }
    remove(e) {
      e.hp = 0; this.byId.delete(e.id); this.ev.push({ t: 'die', e });
      if (e.kind === 'u') {
        this.units.splice(this.units.indexOf(e), 1); const S = this.sides[e.side];
        if (S) { S.lost += e.T.n; if (e.T.hero) { S.dead[e.type] = true; S.lvl[e.type] = e.lvl; } }
      } else {
        this.builds.splice(this.builds.indexOf(e), 1); this.grid.stamp(e.x, e.z, e.r + .4, -1); this.eff();
        if (e.type === 'fort' && !this.over) { this.over = { win: 1 - e.side }; this.ev.push({ t: 'over' }); }
      }
    }
    fire(e, t, d, o = {}) {
      const D = dist(e, t), rock = o.shot === 'rock';
      this.shots.push({ kind: o.shot || 'arrow', x0: e.x, z0: e.z, y0: o.y || 1.2, x1: t.x, z1: t.z, t: 0, dur: D / (rock ? 17 : 32) + .1, arc: rock ? D * .35 : D * .13, src: e, side: e.side, cls: o.cls || e.T.cls, tid: t.id, d, splash: o.splash || 0, n: e.kind === 'u' ? this.count(e) : 1 });
      this.ev.push({ t: 'shot', kind: o.shot || 'arrow', x: e.x, z: e.z });
    }
    blast(src, side, cls, x, z, r, d, skip) {
      for (const u of [...this.units]) if (u.side !== side && u !== skip && Math.hypot(u.x - x, u.z - z) < r + UR) this.hurt(src, side, cls, u, d);
      for (const b of [...this.builds]) if (b.side !== side && b !== skip && Math.hypot(b.x - x, b.z - z) < r + b.r) this.hurt(src, side, cls, b, d);
    }
    ability(u, i) {
      const a = u.T.abil?.[i]; if (!a || u.lvl < a.lvl || u.acd[i] > 0) return 'Non ancora pronta';
      const foe = v => v.side !== u.side;
      if (a.kind === 'buff') for (const v of this.units) if (v.side === u.side && dist(u, v) < a.r) v.buff = Math.max(v.buff, a.dur);
      if (a.kind === 'nova') {
        for (const v of this.near(u.x, u.z, a.r, foe)) if (a.slow) v.slow = Math.max(v.slow, a.slow);
        this.blast(u, u.side, 'hero', u.x, u.z, a.r, a.dmg * (1 + (u.lvl - 1) * .06)); if (a.leech) u.hp = Math.min(u.max, u.hp + a.leech);
      }
      if (a.kind === 'snipe' || a.kind === 'rain') {
        const cur = this.byId.get(u.target), t = cur?.kind === 'u' && dist(cur, u) < (a.reach || a.r) ? cur : this.acquire(u, a.reach || a.r, true); if (!t) return 'Nessun nemico a portata';
        if (a.kind === 'snipe') this.fire(u, t, a.dmg, { shot: 'bolt', cls: 'spell' });
        else this.zones.push({ kind: 'rain', x: t.x, z: t.z, r: a.r, t: 0, dur: 1.8, delay: .6, dmg: a.dmg, side: u.side, src: u });
      }
      if (a.kind === 'summon') this.summon(a, u.side, u.x, u.z);
      u.acd[i] = a.cd; this.ev.push({ t: 'cast', a, x: u.x, z: u.z, side: u.side }); return null;
    }
    summon(a, side, x, z) { for (let i = 0; i < a.num; i++) this.addUnit(a.type, side, x + (i ? 4 : -2), z + 3, { life: a.life }); }
    unlock(side, i) { const S = this.sides[side], P = FACTIONS[S.f].powers[i]; if (S.powers[i].own || S.pp < P.pp) return false; S.pp -= P.pp; S.powers[i].own = true; return true; }
    power(side, i, x, z) {
      const S = this.sides[side], P = FACTIONS[S.f].powers[i], s = S.powers[i]; if (!s.own || s.cd > 0) return 'Non ancora pronto';
      const mine = this.near(x, z, P.r, u => u.side === side);
      if (P.kind === 'heal') for (const u of mine) u.hp = Math.min(u.max, u.hp + u.max * P.amt);
      if (P.kind === 'buff') for (const u of mine) u.buff = Math.max(u.buff, P.dur);
      if (P.kind === 'summon') this.summon(P, side, x, z);
      if (P.kind === 'storm') this.zones.push({ kind: 'storm', x, z, r: P.r, t: 0, dur: P.dur, dps: P.dps, side });
      if (P.kind === 'strike') this.zones.push({ kind: S.f === 'k' ? 'sun' : 'comet', x, z, r: P.r, t: 0, dur: 3, delay: 1.6, dmg: P.dmg, side });
      s.cd = P.cd; this.ev.push({ t: 'cast', a: P, x, z, side, power: true }); return null;
    }

    // --- Ciclo ---
    step(dt) {
      if (this.over) { this.t += dt; return; }
      this.t += dt; this.et += dt;
      for (const S of this.sides) { const g = this.income(S.i) * dt; S.gold += g; S.earned += g; for (const p of S.powers) p.cd = Math.max(0, p.cd - dt); }
      for (const b of [...this.builds]) if (b.hp > 0) this.stepBuild(b, dt);
      const heroes = this.units.filter(u => u.type === 'k_hero1' || u.type === 'd_hero1');
      for (const u of this.units) u.lead = heroes.some(h => h !== u && h.side === u.side && dist(h, u) < 14);
      for (const u of [...this.units]) if (u.hp > 0) this.stepUnit(u, dt);
      this.separate(dt);
      for (const s of this.shots) {
        s.t += dt; const t = this.byId.get(s.tid); if (t) { s.x1 = t.x; s.z1 = t.z; }
        if (s.t >= s.dur) { s.done = true; if (t) this.hurt(s.src, s.side, s.cls, t, s.d); if (s.splash) this.blast(s.src, s.side, s.cls, s.x1, s.z1, s.splash, s.d * .5, t); this.ev.push({ t: 'land', kind: s.kind, x: s.x1, z: s.z1 }); }
      }
      this.shots = this.shots.filter(s => !s.done);
      for (const z of this.zones) {
        z.t += dt;
        if (z.dmg && z.t >= z.delay && !z.hit) { z.hit = true; this.blast(z.src, z.side, 'spell', z.x, z.z, z.r, z.dmg); this.ev.push({ t: 'boom', kind: z.kind, x: z.x, z: z.z, r: z.r }); }
        if (z.dps) for (const u of [...this.units]) if (u.side !== z.side && Math.hypot(u.x - z.x, u.z - z.z) < z.r) { u.slow = Math.max(u.slow, .5); this.hurt(null, z.side, 'spell', u, z.dps * dt); }
      }
      this.zones = this.zones.filter(z => z.t < z.dur);
      for (const o of this.posts) this.stepPost(o, dt);
      for (const S of this.sides) S.ai?.step(dt);
      if ((this.vt -= dt) <= 0) { this.vt = .25; this.look(); }
    }
    stepPost(o, dt) {
      const p = [0, 0]; for (const u of this.units) if (u.side < 2 && dist(u, o) < 9) p[u.side]++;
      const s = p[0] && !p[1] ? 0 : p[1] && !p[0] ? 1 : -1; if (s < 0 || (s === o.side && o.cap >= 1)) return;
      if (o.by !== s) { o.cap -= dt / 6; if (o.cap <= 0) { o.cap = 0; o.by = s; if (o.side !== NEUTRAL) { this.ev.push({ t: 'lostpost', o, side: o.side }); o.side = NEUTRAL; } } }
      else { o.cap += dt / 8; if (o.cap >= 1) { o.cap = 1; if (o.side !== s) { o.side = s; this.ev.push({ t: 'post', o, side: s }); } } }
    }
    stepBuild(b, dt) {
      b.calm += dt;
      if (b.prog < 1) { const k = dt / b.T.time; b.prog += k; b.hp = Math.min(b.max, b.hp + b.max * .85 * k); if (b.prog >= 1) { b.prog = 1; this.ev.push({ t: 'ready', e: b }); } return; }
      if (b.calm > 12 && b.hp < b.max) b.hp = Math.min(b.max, b.hp + b.max * .006 * dt);
      if (b.queue.length) {
        const q = b.queue[0], T = UPG[q] ? 35 : UNITS[q].time; b.qt += dt;
        if (b.qt >= T) {
          b.qt = 0; b.queue.shift(); b.paid.shift(); const S = this.sides[b.side];
          if (UPG[q]) { S.upg[q] = true; this.ev.push({ t: 'upg', q, side: b.side }); }
          else {
            const r = b.rally || [b.x + (80 - b.x) * .1, b.z + (80 - b.z) * .1], a = Math.atan2(r[1] - b.z, r[0] - b.x);
            const u = this.addUnit(q, b.side, b.x + Math.cos(a) * (b.r + 2.2), b.z + Math.sin(a) * (b.r + 2.2)); S.trained++; if (UNITS[q].hero) S.dead[q] = false;
            if (b.rally) { u.order = 'amove'; u.dest = u.home = this.grid.free(b.rally[0] + Math.random() * 4 - 2, b.rally[1] + Math.random() * 4 - 2); this.goTo(u, ...u.dest); }
            this.ev.push({ t: 'trained', e: u });
          }
        }
      }
      if (b.T.atk && (b.cd -= dt) <= 0) {
        const A = b.T.atk; b.cd = .3; const f = this.units.filter(u => u.side !== b.side && dist(u, b) < A.range + b.r).sort((p, q) => dist(p, b) - dist(q, b)).slice(0, A.shots);
        if (f.length) { b.cd = A.rate; for (const t of f) this.fire(b, t, A.dmg, { cls: 'build', y: b.type === 'fort' ? 9 : 7 }); }
      }
    }
    stepUnit(u, dt) {
      const T = u.T; u.cd -= dt; u.rp -= dt; u.calm += dt; u.buff = Math.max(0, u.buff - dt); u.slow = Math.max(0, u.slow - dt); u.acd[0] -= dt; u.acd[1] -= dt; u.moving = false; u.fight = false;
      if (u.life && (u.life -= dt) <= 0) { u.life = 0; this.remove(u); return; }
      if (u.calm > 6 && u.hp < u.max) {
        const home = this.builds.some(b => b.side === u.side && b.prog >= 1 && (b.type === 'fort' || b.T.train.length) && dist(b, u) < b.r + 14);
        u.hp = Math.min(u.max, u.hp + u.max * (home ? .035 : T.hero ? .008 : .001) * dt);
      }
      let t = u.target && this.byId.get(u.target);
      if (u.target && !t) { u.target = null; u.path = null; if (u.order === 'attack') { u.order = 'idle'; u.home = [u.x, u.z]; } else if (u.order === 'amove' && u.dest) this.goTo(u, ...u.dest); u.th = 0; }
      if ((u.th -= dt) <= 0) {
        u.th = .35 + Math.random() * .1;
        if (u.order !== 'move' && u.order !== 'attack' && (!t || (u.auto && t.kind === 'b'))) {
          const reach = u.order === 'hold' ? T.range + UR : u.side === NEUTRAL ? 13 : Math.max(15, T.range + 3), e = this.acquire(u, reach, !!t);
          if (e) { t = e; u.target = e.id; u.auto = true; u.path = null; u.rp = 0; }
        }
        // chi difende non si lascia trascinare lontano
        if (t && u.auto && (u.order === 'idle' || u.order === 'hold') && Math.hypot(u.x - u.home[0], u.z - u.home[1]) > (u.side === NEUTRAL ? 16 : 24)) { u.target = t = null; u.order = u.side === NEUTRAL ? 'move' : 'amove'; u.dest = u.home; this.goTo(u, ...u.home); }
      }
      if (t) {
        const d = dist(u, t) - t.r;
        if (d <= T.range) {
          u.path = null; u.fight = true; this.turn(u, Math.atan2(t.x - u.x, t.z - u.z), dt);
          if (u.cd <= 0) {
            u.cd = T.rate * (.92 + Math.random() * .16); let dm = this.dmgOf(u, t); if (T.cls === 'cav' && u.run > 1.2) dm *= 2.2; u.run = 0; u.hitT = this.t;
            if (T.shot) this.fire(u, t, dm, { shot: T.shot, splash: T.splash });
            else { this.ev.push({ t: 'melee', e: u, x: (u.x + t.x) / 2, z: (u.z + t.z) / 2 }); this.hurt(u, u.side, T.cls, t, dm); if (T.splash) this.blast(u, u.side, T.cls, t.x, t.z, T.splash, dm * .4, t); }
          }
          return;
        }
        if (u.order === 'hold') { u.target = null; return; }
        if (u.rp <= 0 || !u.path) { u.rp = .8 + Math.random() * .3; this.goTo(u, t.x, t.z, t.r + T.range * .8); }
      }
      if (u.path?.length) this.walk(u, dt); else {
        u.run = 0;
        if (!t && (u.order === 'move' || u.order === 'amove')) { u.order = 'idle'; u.home = [u.x, u.z]; }
      }
    }
    turn(u, a, dt) { let d = a - u.face; d = Math.atan2(Math.sin(d), Math.cos(d)); u.face += d * Math.min(1, dt * 7); }
    walk(u, dt) {
      const [px, pz] = u.path[0], dx = px - u.x, dz = pz - u.z, d = Math.hypot(dx, dz), v = u.T.speed * (u.slow > 0 ? .5 : 1) * dt;
      if (d < Math.max(v, .5)) { u.path.shift(); return; }
      const nx = u.x + dx / d * v, nz = u.z + dz / d * v; u.moving = true; u.run += dt; this.turn(u, Math.atan2(dx, dz), dt);
      if (!this.grid.blocked(nx, nz) || this.grid.blocked(u.x, u.z)) { u.x = nx; u.z = nz; } else u.stuck += dt * 3;
      u.stuck += dt; if (u.stuck > 1.5) { // controllo periodico: non avanza?
        if (u.lx !== undefined && Math.hypot(u.x - u.lx, u.z - u.lz) < 1) { const e = u.path[u.path.length - 1]; if (Math.hypot(e[0] - u.x, e[1] - u.z) < 5) u.path = null; else this.goTo(u, ...e); }
        u.lx = u.x; u.lz = u.z; u.stuck = 0;
      }
    }
    separate(dt) {
      const U = this.units;
      for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) {
        const a = U[i], b = U[j], dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 > 8.4) continue;
        const d = Math.sqrt(d2) || .01, p = Math.min(1, dt * 4) * (2.9 - d) * .5, ax = d2 ? dx / d : Math.cos(i), az = d2 ? dz / d : Math.sin(i);
        const wa = a.fight && !b.fight ? .2 : 1, wb = b.fight && !a.fight ? .2 : 1;
        this.nudge(a, -ax * p * wa, -az * p * wa); this.nudge(b, ax * p * wb, az * p * wb);
      }
      for (const u of U) if (this.grid.blocked(u.x, u.z)) { const [x, z] = this.grid.free(u.x, u.z), d = Math.hypot(x - u.x, z - u.z) || 1, k = Math.min(1, dt * 8 / d); u.x += (x - u.x) * k; u.z += (z - u.z) * k; }
    }
    nudge(u, x, z) { if (!this.grid.blocked(u.x + x, u.z + z)) { u.x += x; u.z += z; } }

    // --- Nebbia di guerra (solo per il giocatore) ---
    look() {
      this.vis.fill(0);
      const see = (x, z, r) => { const c = r / CS, ci = x / CS, cj = z / CS; for (let j = Math.max(0, Math.floor(cj - c)); j <= Math.min(N - 1, cj + c); j++) for (let i = Math.max(0, Math.floor(ci - c)); i <= Math.min(N - 1, ci + c); i++) if (Math.hypot(i + .5 - ci, j + .5 - cj) <= c) this.vis[j * N + i] = this.seen[j * N + i] = 1; };
      for (const u of this.units) if (u.side === this.player) see(u.x, u.z, u.T.sight);
      for (const b of this.builds) if (b.side === this.player) see(b.x, b.z, b.T.sight);
      for (const o of this.posts) if (o.side === this.player) see(o.x, o.z, 24);
      for (const b of this.builds) if (this.visible(b)) b.known = true;
    }
    visible(e) { if (e.side === this.player || this.over) return true; const c = this.grid.cell(e.x, e.z); return c >= 0 && this.vis[c] > 0; }
  }

  // --- Avversario ---
  class AI {
    constructor(sim, side, d) { this.s = sim; this.i = side; this.d = d; this.t = 1 + Math.random(); this.mode = 'gather'; this.wave = d.wave; this.next = d.first; this.team = new Set(); this.def = 0; this.act = 0; }
    step(dt) { if ((this.t -= dt) <= 0) { this.t = 1.5; this.think(); } }
    think() {
      const s = this.s, i = this.i, S = s.sides[i], f = S.f, mine = s.builds.filter(b => b.side === i), fort = mine.find(b => b.type === 'fort'); if (!fort) return;
      const army = s.units.filter(u => u.side === i), has = t => mine.filter(b => b.type === t).length, k = i ? 1 : -1;
      const rally = [fort.x - k * 17, fort.z + k * 17];
      // Edifici: primo elemento della lista che manca
      const plan = ['farm', 'barrack', 'farm', 'farm', 'range', 'farm', 'stable', 'tower', 'farm', 'barrack', 'farm', 'tower', 'farm'], c = {}; let want = null;
      for (const p of plan) { c[p] = (c[p] || 0) + 1; if (has(p) < c[p]) { want = p; break; } }
      const broke = want && army.length >= 3 && S.gold < BUILD[want].cost + 50;
      if (want && S.gold >= BUILD[want].cost && !mine.some(b => b.prog < 1)) this.put(want, fort);
      // Reclutamento
      const foe = s.units.filter(u => u.side === 1 - i), cnt = q => foe.filter(u => u.T.cls === q).length;
      const w = { sword: 3 + cnt('pike') * 1.5, pike: 1 + cnt('cav') * 2.5, bow: 2.5 + cnt('pike'), cav: 1 + cnt('bow') * 1.2, siege: s.t > 300 ? 2 : 0 };
      const heroes = ['hero1', 'hero2'].filter(h => !s.units.some(u => u.side === i && u.type === f + '_' + h));
      const saving = army.length >= 5 && heroes.length && !fort.queue.length && S.gold < s.price(i, f + '_' + heroes[0]) && s.t > this.d.first * .7;
      if (army.length >= 4 && heroes.length && !fort.queue.length) s.train(fort, f + '_' + heroes[0]);
      if (s.t > 300 && S.gold > 1500 && !fort.queue.length) for (const q of ['blade', 'armor', 'fire']) if (!S.upg[q]) { s.train(fort, q); break; }
      if (!broke && !(saving && Math.random() < .7)) for (const b of mine) if (b.T.train.length && b.type !== 'fort' && b.queue.length < 1 && b.prog >= 1) {
        const o = b.T.train, sum = o.reduce((a, r) => a + w[r], 0); let r = Math.random() * sum, p = o[0]; for (const q of o) { if ((r -= w[q]) <= 0) { p = q; break; } }
        b.rally = rally; if (w[p]) s.train(b, f + '_' + p);
      }
      // Poteri e abilità
      FACTIONS[f].powers.forEach((P, n) => { const p = S.powers[n]; if (!p.own) { if (n === S.powers.findIndex(q => !q.own)) s.unlock(i, n); return; } if (p.cd > 0) return; this.cast(P, n, army, foe); });
      for (const u of army) if (u.T.abil && u.calm < 4) u.T.abil.forEach((a, n) => { if (u.acd[n] <= 0 && u.lvl >= a.lvl && s.near(u.x, u.z, a.kind === 'nova' ? a.r : 18, v => v.side !== i).length >= (a.kind === 'nova' ? 2 : 1)) s.ability(u, n); });
      // Difesa
      const thr = foe.find(u => mine.some(b => dist(b, u) < b.r + 17));
      if (thr && s.t > this.def) { this.def = s.t + 4; const d = army.filter(u => !this.team.has(u.id) || dist(u, thr) < 45).filter(u => !u.fight); if (d.length) s.order(d, 'amove', thr.x, thr.z); return; }
      if (thr) return;
      const team = army.filter(u => this.team.has(u.id));
      if (this.mode === 'attack') {
        const pw = team.reduce((a, u) => a + (u.T.cp || 5) * u.hp / u.max, 0);
        if (pw < this.pow0 * .35) { this.mode = 'gather'; this.team.clear(); this.next = s.t + 45; if (team.length) s.order(team, 'move', ...rally); return; }
        if (s.t < this.act) return; this.act = s.t + 3;
        const cx = team.reduce((a, u) => a + u.x, 0) / team.length, cz = team.reduce((a, u) => a + u.z, 0) / team.length;
        let g = s.byId.get(this.goal); if (!g) { g = s.builds.filter(b => b.side === 1 - i).sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0]; this.goal = g?.id; }
        const idle = team.filter(u => !u.target && (!u.path || !u.path.length)); if (g && idle.length) s.order(idle, 'amove', g.x, g.z); return;
      }
      const free = army.filter(u => !u.life && !u.target), pw = army.reduce((a, u) => a + u.T.cp * u.hp / u.max, 0);
      if (s.t > this.next && pw >= Math.min(this.wave, s.cap(i) * .75)) { this.mode = 'attack'; army.forEach(u => this.team.add(u.id)); this.pow0 = pw; this.goal = null; this.act = 0; this.wave += 12; return; }
      const post = s.posts.filter(o => o.side !== i).sort((a, b) => dist(a, fort) - dist(b, fort))[0];
      if (post && free.length >= 3 && !army.some(u => u.scout === post.id && u.hp > 0 && (u.path?.length || dist(u, post) < 10))) { const g = free.filter(u => u.T.cls !== 'siege' && !u.T.hero).slice(0, 2); g.forEach(u => { u.scout = post.id; }); s.order(g, 'amove', post.x, post.z); }
      const stray = free.filter(u => u.order === 'idle' && Math.hypot(u.x - rally[0], u.z - rally[1]) > 16 && !(u.scout && post && u.scout === post.id)); if (stray.length) s.order(stray, 'amove', ...rally);
    }
    put(type, fort) {
      const s = this.s; let best = null, bs = -1e9; const k = this.i ? 1 : -1;
      for (let n = 0; n < 40; n++) {
        const a = Math.random() * 6.283, r = type === 'farm' ? 16 + Math.random() * 34 : 14 + Math.random() * 12, x = fort.x + Math.cos(a) * r, z = fort.z + Math.sin(a) * r;
        if (s.canPlace(this.i, type, x, z)) continue; const fwd = (-k * (x - fort.x) + k * (z - fort.z)) / r;
        const sc = type === 'farm' ? s.effAt(this.i, x, z) * 60 - r : type === 'tower' ? fwd * 10 : fwd * 4 - r * .2; if (sc > bs) { bs = sc; best = [x, z]; }
      }
      if (best) s.place(this.i, type, ...best);
    }
    cast(P, n, army, foe) {
      const s = this.s, i = this.i, busy = army.filter(u => u.calm < 3), grp = (L, r) => L.map(u => [u, L.filter(v => dist(u, v) < r).length]).sort((a, b) => b[1] - a[1])[0];
      if (P.kind === 'heal') { const g = grp(busy.filter(u => u.hp < u.max * .6), P.r); if (g?.[1] >= 2) s.power(i, n, g[0].x, g[0].z); }
      else if (P.kind === 'strike' || P.kind === 'storm') { const g = grp(foe.filter(u => army.some(a => dist(a, u) < 25) || s.builds.some(b => b.side === i && dist(b, u) < 25)), P.r); if (g?.[1] >= 3) s.power(i, n, g[0].x, g[0].z); }
      else { const g = grp(busy, P.r || 10); if (g?.[1] >= 3) s.power(i, n, g[0].x, g[0].z); }
    }
  }
  return Sim;
})();
