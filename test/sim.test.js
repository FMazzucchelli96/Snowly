// node test/sim.test.js — controlla la mappa e gioca partite complete IA contro IA
const assert = require('assert');
for (const f of ['data', 'map', 'sim']) require('../js/' + f + '.js');
const g = new MAP.Grid();
for (const [x, z] of [...MAP.OUTPOSTS, ...MAP.LAIRS, MAP.BASES[1]]) {
  assert(!g.blocked(x, z), `bloccato ${x},${z}`);
  const p = g.path(...MAP.BASES[0], x, z), e = p[p.length - 1]; assert(Math.hypot(e[0] - x, e[1] - z) < 1, `irraggiungibile ${x},${z}`);
}
{ // i vantaggi tra classi devono valere davvero
  const duel = (a, b) => { const s = new Sim(); s.sides.forEach(q => { q.ai = null; }); s.units.length = 0; const u = s.addUnit(a, 0, 40, 112), v = s.addUnit(b, 1, 46, 112); u.order = v.order = 'idle'; for (let i = 0; i < 2400 && u.hp > 0 && v.hp > 0; i++) s.step(.05); return u.hp > 0 && v.hp <= 0; };
  for (const [a, b] of [['k_sword', 'd_pike'], ['k_pike', 'd_cav'], ['k_cav', 'd_bow']]) assert(duel(a, b), `${a} dovrebbe battere ${b}`);
}
{ // economia: costi, rimborsi, limiti
  const s = new Sim(), f = s.builds[0]; s.sides[0].gold = 1000;
  assert.equal(s.place(0, 'barrack', 28, 112), null); assert.equal(s.sides[0].gold, 650);
  assert(s.place(0, 'barrack', 28, 112)); assert(s.place(0, 'farm', 130, 40));
  s.sides[0].gold = 1500; assert.equal(s.train(f, 'k_hero1'), null); assert.equal(s.sides[0].gold, 0); s.cancel(f, 0); assert.equal(s.sides[0].gold, 1500);
}
const wins = [0, 0, 0], M = +process.argv[2] || 6;
for (let n = 0; n < M; n++) {
  const s = new Sim({ auto: true, diff: process.argv[3] || 'normal' }), t0 = Date.now(); let max = 0;
  while (!s.over && s.t < 3600) { s.step(.05); s.ev.length = 0; max = Math.max(max, s.units.length); for (const u of s.units) assert(Number.isFinite(u.x + u.z + u.hp)); }
  wins[s.over ? s.over.win : 2]++;
  console.log(`partita ${n + 1}: ${s.over ? DATA.FACTIONS[s.sides[s.over.win].f].name : 'nessuno'} a ${(s.t / 60).toFixed(1)} min, max ${max} unità, uccisioni ${s.sides.map(q => q.kills)}, addestrati ${s.sides.map(q => q.trained)}, ${Date.now() - t0} ms`);
}
console.log('vittorie Regni/Dominio/nulle', wins); assert(wins[2] <= M / 3);
