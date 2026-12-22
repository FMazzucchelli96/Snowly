// Interfaccia: selezione, comandi, pannelli, minimappa, ciclo principale.
{
  const $ = i => document.getElementById(i), { UNITS, BUILD, UPG, FACTIONS, DIFF } = DATA, { W, N } = MAP;
  const G = { // glifi
    blade: 'M5 19 19 5v-1h-2L4 17zM4 14l6 6M4 20l2-2', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', flame: 'M12 3c1 5 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 2-5 1-9z', horn: 'M4 9c6 1 10-1 14-5l2 13c-5-2-9-3-14-1zM8 16l1 5', arrow: 'M4 20 19 5M13 5h6v6M4 16v4h4', rain: 'M6 4v9M4 11l2 3 2-3M12 8v10M10 16l2 3 2-3M18 4v9M16 11l2 3 2-3',
    scream: 'M12 3a8 8 0 0 0-8 8v10l3-2 2 2 3-2 3 2 2-2 3 2V11a8 8 0 0 0-8-8zM9 10h.1M15 10h.1M12 13v3', skull: 'M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM9 11h.1M15 11h.1M10 17v3M14 17v3', drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM12 11v6M9 14h6', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5', snow: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 4l3 3 3-3M9 20l3-3 3 3', comet: 'M9 11a5 5 0 1 0 5 5 5 5 0 0 0-5-5zM13 10l8-7M8 8l4-5M16 15l5-3',
    stop: 'M6 6h12v12H6z', hold: 'M12 3v18M5 8h14M7 21h10', back: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', x: 'M6 6l12 12M18 6 6 18',
  };
  const glyph = k => `<svg class="g" viewBox="0 0 24 24"><path d="${G[k]}"/></svg>`, mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const coarse = matchMedia('(pointer: coarse)').matches;
  let view, sim, side = 'k', diff = 'normal', me = 0, playing = false, paused = false, speed = 1, sel = new Set(), mode = null, groups = {}, sig = '', drag = null, mouse = { x: 0, y: 0 }, keys = {}, pings = [], acc = 0, last = 0, tick = 0, slowT = 0;
  const cv = $('scene'), ov = $('over'), ox = ov.getContext('2d'), mini = $('mini'), mx = mini.getContext('2d');

  const say = (t, c = '') => { const d = document.createElement('div'); d.className = c; d.textContent = t; $('log').append(d); while ($('log').children.length > 5) $('log').firstChild.remove(); setTimeout(() => d.remove(), 5500); };
  const err = t => { if (t) { say(t, 'bad'); SFX.play('no'); } else SFX.play('ok'); return t; };
  const units = () => [...sel].map(i => sim.byId.get(i)).filter(e => e?.kind === 'u' && e.side === me);
  const bld = () => { const b = sel.size === 1 && sim.byId.get([...sel][0]); return b && b.kind === 'b' && b.side === me ? b : null; };
  const pick = ids => { sel = new Set(ids); setMode(null); };
  const setMode = m => { mode = m; view.ghost.visible = view.aim.visible = false; $('hint').textContent = !m ? '' : m.k === 'build' ? `${bname(m.type)}: scegli dove costruire` : m.k === 'amove' ? 'Attacco in marcia: scegli la meta' : m.k === 'rally' ? 'Scegli il punto di raduno' : m.k === 'box' ? 'Trascina un riquadro sulle truppe' : `${m.P.name}: scegli la zona`; cv.style.cursor = m ? 'crosshair' : ''; sig = ''; };
  const bname = t => FACTIONS[sim.sides[me].f].names[t] || BUILD[t].name;

  // --- Bersagli sotto il cursore ---
  const at = (px, py) => {
    let best = null, bd = 1e9; const H = MAP.height, tol = coarse ? 34 : 24;
    for (const u of sim.units) { if (!sim.visible(u)) continue; const p = view.project(u.x, H(u.x, u.z) + (u.T.n > 1 ? .6 : 1.2), u.z), q = view.project(u.x + 1.8, H(u.x, u.z), u.z), d = Math.hypot(p.x - px, p.y - py); if (d < Math.max(tol, Math.hypot(q.x - p.x, q.y - p.y) * 1.1) && d < bd) { bd = d; best = u; } }
    if (best) return best; const g = view.ground(px, py);
    for (const b of sim.builds) { if (!b.known && !sim.visible(b)) continue; if (g && Math.hypot(b.x - g.x, b.z - g.z) < b.r + .6) return b; const h = b.type === 'fort' ? 8 : 3, p = view.project(b.x, H(b.x, b.z) + h, b.z), q = view.project(b.x, H(b.x, b.z), b.z); if (Math.hypot(p.x - px, p.y - py) < Math.abs(q.y - p.y) * .55) return b; }
    return null;
  };
  const command = (px, py, am) => {
    const us = units(), b = bld(), g = view.ground(px, py), e = at(px, py); if (!g) return;
    if (us.length) {
      if (e && e.side !== me && !am) { sim.attack(us, e); view.ring(e.x, e.z, e.r + 1.5, '#ff5a3c', .5); } else { sim.order(us, am ? 'amove' : 'move', g.x, g.z); view.ring(g.x, g.z, 1.8, am ? '#ff9a3c' : '#ffffff', .5); } SFX.play('ok');
    } else if (b?.T.train.length) { b.rally = sim.grid.free(g.x, g.z); view.ring(g.x, g.z, 1.8, '#8fd0ff', .5); SFX.play('ok'); }
  };
  const useMode = (px, py) => {
    const g = view.ground(px, py), m = mode; if (!g) return;
    if (m.k === 'build') { const no = err(sim.place(me, m.type, g.x, g.z)); if (!no && !keys.Shift) setMode(null); }
    else if (m.k === 'power') { if (!err(sim.power(me, m.i, g.x, g.z))) setMode(null); }
    else if (m.k === 'amove') { command(px, py, true); setMode(null); } else if (m.k === 'rally') { command(px, py); setMode(null); }
  };
  const click = (px, py, add, dbl) => {
    const e = at(px, py);
    if (e && e.side === me) {
      if (dbl && e.kind === 'u') pick(sim.units.filter(u => { if (u.side !== me || u.type !== e.type) return false; const p = view.project(u.x, 0, u.z); return p.x > 0 && p.y > 0 && p.x < view.w && p.y < view.h; }).map(u => u.id));
      else if (add && e.kind === 'u') { sel.has(e.id) ? sel.delete(e.id) : sel.add(e.id); for (const i of sel) if (sim.byId.get(i)?.kind !== 'u') sel.delete(i); sig = ''; } else pick([e.id]); SFX.play('ok');
    } else if (e) pick([e.id]); else if (!add) pick([]);
  };
  const boxSel = (a, b, add) => { const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), f = sim.units.filter(u => { if (u.side !== me) return false; const p = view.project(u.x, MAP.height(u.x, u.z) + .6, u.z); return p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1; }).map(u => u.id); pick(add ? [...sel, ...f] : f); };
  const pan = (dx, dy) => { const k = view.dist * .00135 * 720 / view.h * 1.05, c = Math.cos(view.yaw), s = Math.sin(view.yaw), z = dy * 1.25; view.focus.x -= (dx * c + z * s) * k; view.focus.z -= (z * c - dx * s) * k; };
  const zoom = f => { view.dist = Math.max(20, Math.min(95, view.dist * f)); };

  // --- Mouse e tocco ---
  const pts = new Map(); let pinch = 0, lastTap = 0;
  const loc = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (!playing || paused) return; cv.focus(); SFX.start(); try { cv.setPointerCapture(e.pointerId); } catch {} const p = loc(e); mouse = p; pts.set(e.pointerId, p); if (pts.size > 1) { drag = null; pinch = 0; return; }
    if (e.button === 2) { if (mode) setMode(null); else command(p.x, p.y); return; }
    drag = { a: p, b: p, pan: e.button === 1 || (e.pointerType === 'touch' && mode?.k !== 'box'), add: e.shiftKey, touch: e.pointerType === 'touch', mv: false, btn: e.button }; if (e.button === 1) e.preventDefault();
  });
  cv.addEventListener('pointermove', e => {
    const p = loc(e); mouse = p; if (!playing) return; if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / d); pinch = d; return; }
    if (!drag) return; if (Math.hypot(p.x - drag.a.x, p.y - drag.a.y) > (drag.touch ? 10 : 5)) drag.mv = true; if (drag.pan && drag.mv) pan(p.x - drag.b.x, p.y - drag.b.y); drag.b = p;
  });
  const up = e => {
    pts.delete(e.pointerId); const d = drag; drag = null; if (!d || !playing || e.type === 'pointercancel' || d.btn) return; const now = performance.now(), dbl = now - lastTap < 330; lastTap = now;
    if (d.mv) { if (!d.pan && (!mode || mode.k === 'box')) boxSel(d.a, d.b, d.add); else if (mode && !d.pan) useMode(d.b.x, d.b.y); return; }
    if (mode && mode.k !== 'box') return useMode(d.a.x, d.a.y);
    if (d.touch && units().length) { const q = at(d.a.x, d.a.y); if (!q || q.side !== me) return command(d.a.x, d.a.y); } click(d.a.x, d.a.y, d.add, dbl);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); if (playing) zoom(Math.exp(Math.sign(e.deltaY) * .1)); }, { passive: false });
  addEventListener('keyup', e => { delete keys[e.key]; delete keys[e.key.toLowerCase()]; }); addEventListener('blur', () => { keys = {}; });
  addEventListener('keydown', e => {
    if (!playing || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (e.key === ' ' && e.target.tagName === 'BUTTON') e.target.blur(); if (e.key === ' ') { e.preventDefault(); pause(); return; } if (paused) return; keys[k] = true; if (k.startsWith('Arrow')) e.preventDefault();
    const d = /^Digit([1-9])$/.exec(e.code); if (d) { if (e.shiftKey) { groups[d[1]] = units().map(u => u.id); say(`Gruppo ${d[1]}: ${groups[d[1]].length} unità`); } else if (groups[d[1]]) { const l = groups[d[1]].filter(i => sim.byId.has(i)); if (l.length && l.length === sel.size && l.every(i => sel.has(i))) look(sim.byId.get(l[0])); pick(l); } return; }
    if (e.repeat) return; if (k === 'Escape') mode ? setMode(null) : pick([]); if (k === 'a' && units().length) setMode({ k: 'amove' }); if (k === 's') sim.stop(units()); if (k === 'h') goFort(); if (k === 'f') allArmy();
  });
  const look = e => { if (e) { view.focus.x = e.x; view.focus.z = e.z; } };
  const goFort = () => { const b = sim.builds.find(b => b.type === 'fort' && b.side === me); if (b) { look(b); pick([b.id]); } }, allArmy = () => pick(sim.units.filter(u => u.side === me).map(u => u.id));

  // --- Minimappa ---
  const base = document.createElement('canvas'); base.width = base.height = N; let mdown = false;
  { const c = base.getContext('2d'), d = c.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * 2 + 1, z = j * 2 + 1, r = MAP.rock(x, z), v = MAP.river(x, z); d.data.set(r > .12 ? [118, 130, 140, 255] : v.d < 5 ? (MAP.ford(v.t) > .5 ? [200, 224, 230, 255] : [38, 104, 124, 255]) : [226, 235, 239, 255], (j * N + i) * 4); } c.putImageData(d, 0, 0); }
  const fogC = document.createElement('canvas'); fogC.width = fogC.height = N;
  // la mappa quadrata sta dentro il cerchio, lasciando i bordi fuori
  const MS = 220 / (W * 1.16), MO = 110 - W / 2 * MS, mp = (x, z) => [MO + x * MS, MO + z * MS];
  const drawMini = () => {
    mx.fillStyle = '#5d6b75'; mx.fillRect(0, 0, 220, 220); mx.imageSmoothingEnabled = true; mx.drawImage(base, MO, MO, W * MS, W * MS);
    const f = fogC.getContext('2d'), d = f.createImageData(N, N); for (let i = 0; i < N * N; i++) d.data[i * 4 + 3] = sim.over || sim.vis[i] ? 0 : sim.seen[i] ? 95 : 190; f.putImageData(d, 0, 0); mx.drawImage(fogC, MO, MO, W * MS, W * MS);
    const col = ['#2f6fe0', '#d3264f', '#59636b'];
    for (const o of sim.posts) { const [x, y] = mp(o.x, o.z); mx.fillStyle = col[o.side]; mx.strokeStyle = '#fff'; mx.lineWidth = 2; mx.beginPath(); mx.moveTo(x, y - 7); mx.lineTo(x + 6, y); mx.lineTo(x, y + 7); mx.lineTo(x - 6, y); mx.closePath(); mx.fill(); mx.stroke(); }
    for (const b of sim.builds) if (b.known || sim.visible(b)) { const [x, y] = mp(b.x, b.z), r = b.type === 'fort' ? 7 : 3.5; mx.fillStyle = col[b.side]; mx.fillRect(x - r, y - r, r * 2, r * 2); }
    for (const u of sim.units) if (sim.visible(u)) { const [x, y] = mp(u.x, u.z); mx.fillStyle = sel.has(u.id) ? '#fff' : col[u.side]; mx.beginPath(); mx.arc(x, y, u.T.hero ? 4.5 : 3, 0, 7); mx.fill(); mx.strokeStyle = '#0008'; mx.lineWidth = 1; mx.stroke(); }
    const c = [[0, 0], [view.w, 0], [view.w, view.h], [0, view.h]].map(p => view.ground(...p)); if (c.every(Boolean)) { mx.strokeStyle = '#1c2a31'; mx.lineWidth = 2; mx.beginPath(); c.forEach(p => mx.lineTo(...mp(p.x, p.z))); mx.closePath(); mx.stroke(); }
    pings = pings.filter(p => performance.now() - p.t < 3000); for (const p of pings) { const [x, y] = mp(p.x, p.z), k = (performance.now() - p.t) % 1000 / 1000; mx.strokeStyle = '#e4572e'; mx.lineWidth = 3; mx.beginPath(); mx.arc(x, y, 4 + k * 18, 0, 7); mx.stroke(); }
  };
  const mpos = e => { const r = mini.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width * 220 - MO) / MS, z: ((e.clientY - r.top) / r.height * 220 - MO) / MS }; };
  mini.addEventListener('contextmenu', e => e.preventDefault());
  mini.addEventListener('pointerdown', e => { const p = mpos(e); if (e.button === 2) { const u = units(); if (u.length) { sim.order(u, 'move', Math.max(5, Math.min(W - 5, p.x)), Math.max(5, Math.min(W - 5, p.z))); SFX.play('ok'); } } else { mdown = true; mini.setPointerCapture(e.pointerId); look(p); } });
  mini.addEventListener('pointermove', e => { if (mdown) look(mpos(e)); }); for (const t of ['pointerup', 'pointercancel']) mini.addEventListener(t, () => { mdown = false; });

  // --- Pannelli ---
  let cmds = [];
  const buildCmds = () => ['farm', 'barrack', 'range', 'stable', 'tower'].map(t => ({ img: 'b_' + sim.sides[me].f + '_' + t, name: bname(t), cost: BUILD[t].cost, desc: BUILD[t].desc, no: () => sim.sides[me].gold < BUILD[t].cost ? 'Monete insufficienti' : null, go: () => setMode({ k: 'build', type: t }), on: () => mode?.type === t }));
  const getCmds = () => {
    const us = units(), b = bld(), f = sim.sides[me].f;
    if (us.length) {
      const L = [{ g: 'blade', name: 'Attacca', desc: 'Avanza e combatte chi incontra (A)', go: () => setMode({ k: 'amove' }), on: () => mode?.k === 'amove' }, { g: 'stop', name: 'Ferma', desc: 'Annulla gli ordini (S)', go: () => sim.stop(units()) }, { g: 'hold', name: 'Presidia', desc: 'Tiene la posizione senza inseguire', go: () => sim.stop(units(), true) }];
      for (const u of us.filter(u => u.T.abil)) u.T.abil.forEach((a, i) => L.push({ g: a.icon, name: a.name, desc: a.desc + (u.lvl < a.lvl ? ` (dal livello ${a.lvl})` : ''), lab: () => u.lvl < a.lvl ? 'liv. ' + a.lvl : u.acd[i] > 0 ? Math.ceil(u.acd[i]) + ' s' : '', cd: () => Math.max(0, u.acd[i]) / a.cd, no: () => u.lvl < a.lvl ? `Serve il livello ${a.lvl}` : u.acd[i] > 0 ? 'Non ancora pronta' : null, go: () => err(sim.ability(u, i)) }));
      if (coarse) L.push({ g: 'x', name: 'Deseleziona', go: () => pick([]) }); return L;
    }
    if (b) {
      const L = b.T.train.map(r => { const t = f + '_' + r, T = UNITS[t]; return { img: t, name: T.name, cost: () => sim.price(me, t), desc: T.desc, no: () => sim.whyNot(b, t), go: () => err(sim.train(b, t)) }; });
      if (b.type === 'fort') for (const q in UPG) L.push({ g: UPG[q].icon, name: UPG[q].name, cost: UPG[q].cost, desc: UPG[q].desc, no: () => sim.whyNot(b, q), go: () => err(sim.train(b, q)) });
      if (b.T.train.length) L.push({ g: 'horn', name: 'Raduno', desc: 'Dove vanno le nuove truppe (anche col tasto destro)', go: () => setMode({ k: 'rally' }) });
      if (b.type !== 'fort') L.push({ g: 'x', name: 'Demolisci', desc: 'Recupera parte del costo', go: () => { sim.sell(b); pick([]); } }); return L;
    }
    return [...buildCmds(), { g: 'shield', name: 'Esercito', desc: 'Seleziona tutte le truppe (F)', go: allArmy }, { g: 'back', name: 'Fortezza', desc: 'Eroi e migliorie (H)', go: goFort }, ...(coarse ? [{ g: 'stop', name: 'Riquadro', desc: 'Seleziona trascinando', go: () => setMode({ k: 'box' }) }] : [])];
  };
  const bar = (v, c = '') => `<div class="bar ${c}"><i style="width:${Math.max(0, Math.min(100, v * 100))}%"></i></div>`;
  const panel = () => {
    for (const i of sel) if (!sim.byId.has(i)) sel.delete(i);
    const us = units(), b = bld(), one = sel.size === 1 ? sim.byId.get([...sel][0]) : null, s = [...sel].join() + '|' + (b ? b.queue.join() + (b.prog < 1) : '') + (mode?.k || '') + us.map(u => u.lvl).join();
    if (s !== sig) {
      sig = s; cmds = getCmds();
      $('cmd').innerHTML = cmds.map((c, i) => `<button type="button" data-i="${i}" title="${c.name}: ${c.desc || ''}" aria-label="${c.name}">${c.img ? `<img src="${view.thumbs[c.img]}" alt="">` : glyph(c.g)}<b></b><span>${c.name}</span><i class="cd" style="transform:scaleY(0)"></i></button>`).join('');
      if (us.length > 1) { const m = {}; us.forEach(u => (m[u.type] ||= []).push(u.id)); $('info').innerHTML = `<h2>${us.length} unità scelte</h2><div id="army">${Object.entries(m).map(([t, l]) => `<button type="button" data-t="${t}" title="${UNITS[t].name}"><img src="${view.thumbs[t]}" alt="${UNITS[t].name}">${l.length}</button>`).join('')}</div>`; }
      else if (one) $('info').innerHTML = `<h2>${sim.name(one)}</h2><p id="iS"></p><div id="iB"></div><p class="d">${one.T.desc || ''}</p>` + (b ? `<div id="queue">${b.queue.map((q, i) => `<button type="button" data-q="${i}" title="Annulla ${(UPG[q] || UNITS[q]).name}">${UPG[q] ? glyph(UPG[q].icon) : `<img src="${view.thumbs[q]}" alt="Annulla ${UNITS[q].name}">`}</button>`).join('')}</div>` : '');
      else $('info').innerHTML = `<h2>Costruisci</h2><p>Scegli un edificio, poi un punto del tuo territorio.</p><p class="d">Tocca una truppa o un edificio per dare ordini.</p>`;
    }
    if (one && $('iS')) {
      if (one.kind === 'u') { const T = one.T, need = (T.hero ? 260 : 220) * one.lvl; $('iS').textContent = `Livello ${one.lvl}` + (T.n > 1 ? ` · ${sim.count(one)} su ${T.n} soldati` : ` · ${Math.ceil(one.hp)} vita`) + (one.life ? ` · ${Math.ceil(one.life)} s` : '') + (one.buff > 0 ? ' · ispirati' : one.slow > 0 ? ' · rallentati' : ''); $('iB').innerHTML = bar(one.hp / one.max) + (one.side === me ? bar(one.xp / need, 'x') : ''); }
      else { const q = one.queue[0]; $('iS').textContent = one.prog < 1 ? `In costruzione, ${Math.floor(one.prog * 100)}%` : `${Math.ceil(one.hp)} di ${one.max}` + (one.type === 'farm' ? ` · rendimento ${Math.round(one.eff * 100)}%` : ''); $('iB').innerHTML = bar(one.hp / one.max) + (one.side === me && q ? bar(one.qt / (UPG[q] ? 35 : UNITS[q].time), 'q') : ''); }
    }
    [...$('cmd').children].forEach((el, i) => { const c = cmds[i]; el.classList.toggle('no', !!c.no?.()); el.classList.toggle('on', !!c.on?.()); const t = c.lab ? c.lab() : c.cost ? String(typeof c.cost === 'function' ? c.cost() : c.cost) : ''; if (el.children[1].textContent !== t) el.children[1].textContent = t; el.lastChild.style.transform = `scaleY(${c.cd?.() || 0})`; });
    const S = sim.sides[me]; $('gold').textContent = Math.floor(S.gold); $('inc').textContent = '+' + sim.income(me).toFixed(0) + '/s'; $('cp').textContent = sim.used(me) + '/' + sim.cap(me); $('clock').textContent = mmss(sim.t);
    $('pp').textContent = S.pp === 1 ? '1 punto potere' : S.pp + ' punti potere';
    [...$('powers').querySelectorAll('button')].forEach((el, i) => { const P = FACTIONS[S.f].powers[i], p = S.powers[i]; el.className = p.own ? 'own' : S.pp >= P.pp ? 'can' : 'no'; if (mode?.P === P) el.classList.add('on'); el.querySelector('small').textContent = p.own ? p.cd > 0 ? Math.ceil(p.cd) + ' s' : '' : P.pp + ' pt'; el.querySelector('i').style.transform = `scaleY(${p.cd / P.cd})`; });
  };
  $('cmd').addEventListener('click', e => { const el = e.target.closest('button'); if (!el || paused) return; const c = cmds[el.dataset.i], no = c.no?.(); if (no) err(no); else { c.go(); SFX.play('ok'); } panel(); });
  const tip = e => { const el = e.target.closest('button'), c = el && cmds[el.dataset.i]; if (c && !mode && !coarse) { $('hint').textContent = `${c.name}: ${c.desc || ''}`; } };
  $('cmd').addEventListener('pointerover', tip); $('cmd').addEventListener('pointerleave', () => { if (!mode) $('hint').textContent = ''; });
  $('info').addEventListener('click', e => { const a = e.target.closest('button'); if (!a) return; if (a.dataset.t) pick(units().filter(u => u.type === a.dataset.t).map(u => u.id)); else if (a.dataset.q) sim.cancel(bld(), +a.dataset.q); });
  const makePowers = () => {
    const F = FACTIONS[sim.sides[me].f]; $('powers').style.setProperty('--fc', F.color); $('powers').innerHTML = '<p id="pp"></p>' + F.powers.map((P, i) => `<button type="button" data-i="${i}" title="${P.name}: ${P.desc}" aria-label="${P.name}">${glyph(P.icon)}<i class="cd"></i><small></small></button>`).join('');
  };
  $('powers').addEventListener('click', e => {
    const el = e.target.closest('button'); if (!el || paused) return; const i = +el.dataset.i, S = sim.sides[me], P = FACTIONS[S.f].powers[i], p = S.powers[i];
    if (!p.own) { if (sim.unlock(me, i)) { say(`Potere ottenuto: ${P.name}`, 'good'); SFX.play('ready'); } else err(`${P.name}: ${P.desc}. Servono ${P.pp} punti, si ottengono sconfiggendo nemici`); }
    else if (p.cd > 0) err(`Pronto tra ${Math.ceil(p.cd)} s`); else setMode({ k: 'power', i, P });
  });
  $('powers').addEventListener('pointerover', e => { const el = e.target.closest('button'); if (el && !mode && !coarse) $('hint').textContent = el.title; }); $('powers').addEventListener('pointerleave', () => { if (!mode) $('hint').textContent = ''; });

  // --- Barre vita e riquadro ---
  const overlay = () => {
    const r = ov.width / view.w; ox.setTransform(r, 0, 0, r, 0, 0); ox.clearRect(0, 0, view.w, view.h); if (!playing) return;
    const H = MAP.height, bar = (e, y, w) => { const p = view.project(e.x, H(e.x, e.z) + y, e.z); if (!p.ok || p.x < -60 || p.x > view.w + 60 || p.y < 0) return null; ox.fillStyle = '#0d1518cc'; ox.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 6); ox.fillStyle = e.side === me ? '#6fd08a' : e.side === 2 ? '#e2c05a' : '#ec5548'; ox.fillRect(p.x - w / 2, p.y, w * e.hp / e.max, 4); return p; };
    ox.textAlign = 'center'; ox.font = "700 14px 'Alegreya Sans', sans-serif"; const text = (t, x, y) => { ox.lineWidth = 3; ox.strokeStyle = '#0d1518'; ox.strokeText(t, x, y); ox.fillStyle = '#fff'; ox.fillText(t, x, y); };
    for (const u of sim.units) if (sim.visible(u) && (sel.has(u.id) || u.hp < u.max * .97 || u.T.hero)) { const p = bar(u, u.T.hero ? 3.4 : u.T.n > 1 ? 4 : 3.8, u.T.hero ? 48 : 34); if (p && u.T.hero) text(u.T.name.split(',')[0], p.x, p.y - 6); if (p && u.lvl > 1) text(u.lvl, p.x + (u.T.hero ? 34 : 25), p.y + 7); }
    for (const b of sim.builds) if (sim.visible(b) && (sel.has(b.id) || b.hp < b.max)) bar(b, b.type === 'fort' ? 15 : 6, b.type === 'fort' ? 110 : 56);
    for (const o of sim.posts) if (sim.visible(o) && o.cap > 0 && o.cap < 1) { const p = view.project(o.x, H(o.x, o.z) + 7, o.z); ox.lineWidth = 6; ox.strokeStyle = '#0d1518aa'; ox.beginPath(); ox.arc(p.x, p.y, 15, 0, 7); ox.stroke(); ox.lineWidth = 4; ox.strokeStyle = o.by === me ? '#6fd08a' : '#ec5548'; ox.beginPath(); ox.arc(p.x, p.y, 15, -1.57, -1.57 + 6.283 * o.cap); ox.stroke(); }
    if (drag?.mv && !drag.pan) { ox.strokeStyle = '#fff'; ox.lineWidth = 1.5; ox.fillStyle = '#ffffff22'; const { a, b } = drag; ox.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); ox.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); }
  };
  const ghost = () => {
    if (mode?.k === 'build') { const g = view.ground(mouse.x, mouse.y); if (!g) return; const m = view.ghost, no = sim.canPlace(me, mode.type, g.x, g.z); m.geometry = view.geo['b_' + sim.sides[me].f + '_' + mode.type]; m.visible = true; m.position.set(g.x, MAP.height(g.x, g.z), g.z); m.rotation.y = me ? -.5 : .4; m.material.color.set(no ? 0xe04030 : 0x7fe0a0); $('hint').textContent = `${bname(mode.type)}: ` + (no || (mode.type === 'farm' ? `rendimento ${Math.round(sim.effAt(me, g.x, g.z) * 100)}%` : 'posizione valida')); }
    if (mode?.k === 'power') { const g = view.ground(mouse.x, mouse.y); if (!g) return; view.aim.visible = true; view.aim.position.set(g.x, MAP.height(g.x, g.z) + .4, g.z); view.aim.scale.set(mode.P.r, 1, mode.P.r); }
  };

  // --- Eventi della partita ---
  let warn = -99; const events = () => {
    for (const e of sim.ev) {
      view.event(e); if (!playing) continue; const near = q => Math.hypot(q.x - view.focus.x, q.z - view.focus.z) < view.dist, mine = e.e?.side === me;
      if (e.t === 'melee' && near(e)) SFX.play('melee'); if (e.t === 'shot' && near(e)) SFX.play(e.kind === 'rock' ? 'rock' : 'arrow'); if (e.t === 'boom') SFX.play('boom');
      if (e.t === 'hurt' && sim.t - warn > 14 && !near(e.e)) { say(e.e.kind === 'b' ? `${sim.name(e.e)} sotto attacco!` : 'Le tue truppe sono sotto attacco!', 'bad'); pings.push({ x: e.e.x, z: e.e.z, t: performance.now() }); SFX.play('alarm'); warn = sim.t; }
      if (e.t === 'trained' && mine) { SFX.play(e.e.T.hero ? 'horn' : 'ready'); if (e.e.T.hero) say(`${e.e.T.name} è in campo`, 'good'); } if (e.t === 'ready' && mine) { say(`${sim.name(e.e)}: costruzione finita`); SFX.play('ready'); }
      if (e.t === 'upg' && e.side === me) { say(`${UPG[e.q].name}: miglioria ottenuta`, 'good'); SFX.play('ready'); }
      if (e.t === 'post') say(e.side === me ? 'Avamposto conquistato: +5 monete al secondo' : 'Il nemico ha preso un avamposto', e.side === me ? 'good' : 'bad'); if (e.t === 'loot' && e.side === me) { say('Tana distrutta: +500 monete', 'good'); SFX.play('ready'); }
      if (e.t === 'cast') { SFX.play('cast'); if (e.power && e.side !== me) say(`Il nemico evoca: ${e.a.name}`, 'bad'); }
      if (e.t === 'die') { if (e.e.kind === 'b') { if (sim.visible(e.e)) SFX.play('fall'); if (e.e.side !== 2) say(`${sim.name(e.e)}: ${mine ? 'perduta' : 'nemico abbattuto'}`, mine ? 'bad' : 'good'); } else if (e.e.T.hero) say(`${e.e.T.name} è caduto${mine ? '. Puoi richiamarlo dalla fortezza' : ''}`, mine ? 'bad' : 'good'); }
      if (e.t === 'over') { const s = sim; setTimeout(() => s === sim && finish(), 3200); }
    } sim.ev.length = 0;
  };

  // --- Menu, pausa, fine ---
  const ui0 = $('menu').firstElementChild.innerHTML;
  const menu = () => {
    playing = false; paused = false; $('menu').firstElementChild.innerHTML = ui0; document.body.className = 'menu';
    const opts = { k: 'Guidati da Aldren, l’erede del trono', d: 'Guidato da Morvath, il Re Stregone' };
    $('factions').innerHTML = ['k', 'd'].map(f => `<button type="button" role="radio" data-f="${f}" style="--fc:${FACTIONS[f].color}"><img src="${view.thumbs[f + '_hero1']}" alt="">${FACTIONS[f].name}<span>${opts[f]}</span></button>`).join(''); $('diff').innerHTML = Object.keys(DIFF).map(d => `<button type="button" role="radio" data-d="${d}">${DIFF[d].name}</button>`).join(''); marks();
    sim = new Sim({ auto: true }); view.reset(sim); view.reveal = true; for (let i = 0; i < 2400; i++) sim.step(.05); sim.ev.length = 0; sel.clear(); view.focus = { x: 122, z: 38 }; view.dist = 46; view.pitch = .5; view.yaw = .5;
  };
  const marks = () => { for (const b of $('factions').children) b.setAttribute('aria-checked', b.dataset.f === side); for (const b of $('diff').children) b.setAttribute('aria-checked', b.dataset.d === diff); };
  const start = () => {
    SFX.start(); me = side === 'k' ? 0 : 1; sim = new Sim({ player: side, diff }); view.reveal = false; view.reset(sim); view.yaw = 0; view.pitch = .92; view.dist = 50; sel.clear(); groups = {}; mode = null; sig = ''; warn = -99; playing = true; paused = false; speed = 1; $('speedL').textContent = 'velocità 1×'; $('log').innerHTML = ''; $('hint').textContent = ''; document.body.className = ''; makePowers(); goFort(); sel.clear(); SFX.play('horn');
    say('Costruisci fattorie, poi una caserma'); setTimeout(() => playing && say('Conquista gli avamposti: rombi grigi sulla minimappa'), 6000); cv.focus();
  };
  const pause = () => {
    if (!playing || sim.over) return; paused = !paused; if (!paused) { document.body.className = ''; cv.focus(); return; } const help = document.createElement('div'); help.innerHTML = ui0;
    $('menu').firstElementChild.innerHTML = `<h1>In pausa</h1><button type="button" class="go" id="resume">Riprendi</button>${help.querySelector('details').outerHTML}<button type="button" id="quit" style="width:100%;margin-top:12px">Abbandona la partita</button>`; $('menu').querySelector('details').open = true; document.body.className = 'menu'; $('resume').focus();
  };
  const finish = () => {
    if (!playing) return; const w = sim.over.win === me, a = sim.sides[me], b = sim.sides[1 - me], row = (n, x, y) => `<span>${n}</span><b>${x}</b><b>${y}</b>`; paused = true;
    $('menu').firstElementChild.innerHTML = `<h1>${w ? 'Vittoria' : 'Sconfitta'}</h1><p>${w ? `${FACTIONS[b.f].name}: la fortezza è caduta in ${mmss(sim.t)}.` : `La tua fortezza ha resistito ${mmss(sim.t)}.`}</p><div class="stats">${row('', 'Tu', 'Nemico')}${row('Soldati abbattuti', a.kills, b.kills)}${row('Unità addestrate', a.trained, b.trained)}${row('Monete raccolte', Math.round(a.earned), Math.round(b.earned))}</div><button type="button" class="go" id="again">Nuova partita</button>`; document.body.className = 'menu';
  };
  $('menu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f) { side = b.dataset.f; marks(); } else if (b.dataset.d) { diff = b.dataset.d; marks(); } else if (b.id === 'start') start(); else if (b.id === 'resume') pause(); else if (b.id === 'quit' || b.id === 'again') menu(); });
  $('bPause').onclick = pause; $('bMute').onclick = e => { SFX.start(); e.target.textContent = SFX.toggle() ? 'Audio sì' : 'Audio no'; }; $('bSpeed').onclick = () => { speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; $('speedL').textContent = `velocità ${String(speed).replace('.', ',')}×`; };

  // --- Ciclo ---
  const frame = now => {
    requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    if (playing && !paused) {
      const v = 620 * dt; if (keys.ArrowLeft) pan(v, 0); if (keys.ArrowRight) pan(-v, 0); if (keys.ArrowUp) pan(0, v); if (keys.ArrowDown) pan(0, -v); if (keys.q) view.yaw -= dt * 1.4; if (keys.e) view.yaw += dt * 1.4;
      acc = Math.min(.3, acc + dt * speed); while (acc >= .05) { sim.step(.05); acc -= .05; } events(); ghost(); if ((tick -= dt) <= 0) { tick = .12; panel(); drawMini(); }
    } else if (!playing) { acc = Math.min(.2, acc + dt); while (acc >= .05) { sim.step(.05); acc -= .05; } events(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) view.yaw += dt * .025; }
    if (sim.over && !playing) menu();
    if (!paused) view.draw(dt * (playing ? speed : 1), sel); overlay();
    // schermi lenti: rinuncia alle ombre
    if (dt > .055 && !document.hidden) { if ((slowT += dt) > 5 && view.sun.castShadow) { view.sun.castShadow = false; } } else slowT = Math.max(0, slowT - dt * 2);
  };
  const size = () => { const w = innerWidth, h = innerHeight; view.resize(w, h); ov.width = w * Math.min(2, devicePixelRatio); ov.height = h * Math.min(2, devicePixelRatio); };
  try { view = new View(cv); } catch (e) { console.error(e); $('lead').textContent = 'Questo browser non riesce ad avviare la grafica 3D (WebGL 2). Prova ad attivare l’accelerazione hardware o un altro browser.'; $('start').disabled = true; }
  if (view) { size(); addEventListener('resize', size); menu(); requestAnimationFrame(frame); globalThis.GAME = { get sim() { return sim; }, view, start, pick, finish }; }
}
