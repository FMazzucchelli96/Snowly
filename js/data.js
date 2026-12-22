// Dati di gioco: fazioni, unità, edifici, poteri. Qui si bilancia tutto, senza toccare la logica.
globalThis.DATA = (() => {
  // Valori base per ruolo. dmg = danno di un colpo dell'intero battaglione.
  const BASE = {
    sword: { cls: 'sword', n: 12, hp: 900, dmg: 62, rate: 1, range: 2.6, speed: 5, sight: 22, cost: 200, time: 12, cp: 6 },
    pike:  { cls: 'pike', n: 12, hp: 850, dmg: 50, rate: 1.1, range: 3, speed: 4.7, sight: 22, cost: 220, time: 13, cp: 6 },
    bow:   { cls: 'bow', n: 10, hp: 520, dmg: 54, rate: 1.6, range: 19, speed: 5, sight: 25, cost: 280, time: 15, cp: 6, shot: 'arrow' },
    cav:   { cls: 'cav', n: 6, hp: 1000, dmg: 85, rate: 1.2, range: 3, speed: 9.5, sight: 26, cost: 460, time: 20, cp: 10 },
    siege: { cls: 'siege', n: 1, hp: 520, dmg: 160, rate: 4.5, range: 30, speed: 3.4, sight: 24, cost: 600, time: 26, cp: 10, shot: 'rock', splash: 4 },
    hero:  { cls: 'hero', n: 1, hp: 3000, dmg: 150, rate: 1, range: 2.8, speed: 6, sight: 28, cost: 1200, time: 30, cp: 10, hero: true, splash: 2 },
  };
  const u = (role, o) => ({ role, ...BASE[role], ...o });

  const UNITS = {
    // --- Regni del Nord ---
    k_sword: u('sword', { name: 'Guardie di Valdorn', desc: 'Fanteria solida. Forte contro le picche.' }),
    k_pike:  u('pike', { name: 'Picchieri del Guado', desc: 'Fermano la cavalleria.' }),
    k_bow:   u('bow', { name: 'Arcieri del Bosco', desc: 'Colpiscono da lontano, fragili in mischia.' }),
    k_cav:   u('cav', { name: 'Cavalieri del Falco', desc: 'Travolgono gli arcieri. Evita le picche.' }),
    k_siege: u('siege', { name: 'Trabucco', desc: 'Demolisce gli edifici da lunga distanza.' }),
    k_ranger: u('bow', { name: 'Raminghi del Crepuscolo', hp: 700, dmg: 80, cost: 300, cp: 0, desc: 'Alleati temporanei.' }),
    k_hero1: u('hero', { name: 'Aldren, l’Erede', hp: 3600, dmg: 180, cost: 1500, desc: 'Re guerriero. Ispira le truppe vicine.', abil: [
      { name: 'Grido del re', desc: 'Gli alleati vicini infliggono più danni e ne subiscono meno per 15 s', icon: 'horn', kind: 'buff', r: 14, dur: 15, cd: 45, lvl: 1 },
      { name: 'Fendente d’acciaio', desc: 'Colpisce tutti i nemici intorno', icon: 'blade', kind: 'nova', r: 7, dmg: 420, cd: 35, lvl: 3 }] }),
    k_hero2: u('hero', { name: 'Maelis, Occhio di Lince', hp: 2100, dmg: 130, rate: 1.3, range: 21, cost: 1100, shot: 'arrow', splash: 0, desc: 'Arciera infallibile, letale contro gli eroi.', abil: [
      { name: 'Freccia runica', desc: 'Danno enorme a un solo bersaglio', icon: 'arrow', kind: 'snipe', r: 26, dmg: 650, cd: 28, lvl: 1 },
      { name: 'Pioggia di frecce', desc: 'Bersaglia una zona intorno al nemico più vicino', icon: 'rain', kind: 'rain', r: 7, reach: 26, dmg: 360, cd: 50, lvl: 3 }] }),
    // --- Dominio del Gelo ---
    d_sword: u('sword', { name: 'Orchi delle nevi', n: 15, hp: 860, dmg: 60, cost: 180, time: 11, desc: 'Orda economica. Forte contro le picche.' }),
    d_pike:  u('pike', { name: 'Lancieri della brina', desc: 'Fermano la cavalleria.' }),
    d_bow:   u('bow', { name: 'Arcieri dell’ombra', desc: 'Colpiscono da lontano, fragili in mischia.' }),
    d_cav:   u('cav', { name: 'Cavalcalupi', hp: 920, dmg: 86, speed: 10, cost: 440, desc: 'Travolgono gli arcieri. Evita le picche.' }),
    d_siege: u('siege', { name: 'Troll dei ghiacci', hp: 2300, dmg: 190, rate: 1.9, range: 3.4, speed: 4.4, splash: 3, cost: 650, shot: null, desc: 'Bestia da sfondamento: abbatte le mura a mani nude.' }),
    d_wight: u('sword', { name: 'Spettri dei tumuli', n: 9, hp: 1000, dmg: 82, cost: 300, cp: 0, desc: 'Non morti temporanei.' }),
    d_hero1: u('hero', { name: 'Morvath, il Re Stregone', hp: 3900, dmg: 190, cost: 1700, desc: 'Signore del Dominio. La sua presenza atterrisce.', abil: [
      { name: 'Urlo funesto', desc: 'Rallenta e indebolisce i nemici intorno per 10 s', icon: 'scream', kind: 'nova', r: 14, dmg: 90, slow: 10, cd: 45, lvl: 1 },
      { name: 'Lama del gelo', desc: 'Colpisce intorno e risana Morvath', icon: 'blade', kind: 'nova', r: 7, dmg: 380, leech: 700, cd: 38, lvl: 3 }] }),
    d_hero2: u('hero', { name: 'Ysgra, la Negromante', hp: 2000, dmg: 125, rate: 1.4, range: 18, cost: 1100, shot: 'bolt', splash: 0, desc: 'Strega dei tumuli. Combatte a distanza.', abil: [
      { name: 'Evoca spettri', desc: 'Un battaglione di spettri combatte per 40 s', icon: 'skull', kind: 'summon', type: 'd_wight', num: 1, life: 40, cd: 55, lvl: 1 },
      { name: 'Lancia di ghiaccio', desc: 'Danno enorme a un solo bersaglio', icon: 'arrow', kind: 'snipe', r: 24, dmg: 700, cd: 30, lvl: 3 }] }),
    // --- Neutrali ---
    n_wolf: u('sword', { name: 'Lupi bianchi', n: 7, hp: 620, dmg: 44, speed: 7, cost: 250, desc: 'Guardiani della tana.' }),
  };

  // Moltiplicatori di danno: riga = attaccante, colonna = bersaglio
  const COUNTER = {
    sword: { pike: 1.5, bow: 1.2, cav: .85, hero: .7, build: .5 },
    pike:  { cav: 2.6, sword: .75, hero: .7, siege: 1.3, build: .35 },
    bow:   { pike: 1.4, cav: .7, siege: .8, hero: .6, build: .15 },
    cav:   { bow: 2.2, sword: 1.2, pike: .5, siege: 1.8, hero: .7, build: .3 },
    siege: { build: 4, hero: .5 },
    hero:  { build: .7 },
    build: { siege: .7 },
  };

  const bld = (name, o) => ({ name, r: 3.4, hp: 2600, cost: 400, time: 16, sight: 20, train: [], ...o });
  const BUILD = {
    fort:    bld('Fortezza', { r: 7, hp: 14000, cost: 0, time: 1, sight: 34, train: ['hero1', 'hero2'], atk: { dmg: 95, rate: 1.1, range: 22, shots: 2 }, desc: 'Se cade, la guerra è persa.' }),
    farm:    bld('Fattoria', { r: 3, hp: 1500, cost: 300, time: 12, desc: 'Rende monete e +10 comando. Distanziale: vicine tra loro rendono meno.' }),
    barrack: bld('Caserma', { cost: 350, train: ['sword', 'pike'], desc: 'Addestra fanteria e picche.' }),
    range:   bld('Poligono', { cost: 450, train: ['bow', 'siege'], desc: 'Addestra arcieri e unità d’assedio.' }),
    stable:  bld('Scuderia', { cost: 600, train: ['cav'], desc: 'Addestra la cavalleria.' }),
    tower:   bld('Torre', { r: 2, hp: 2200, cost: 400, time: 14, sight: 27, atk: { dmg: 75, rate: 1.2, range: 21, shots: 1 }, desc: 'Difesa: bersaglia i nemici vicini.' }),
    lair:    bld('Tana dei lupi', { r: 2.6, hp: 1400, cost: 200, desc: 'Distruggila per 500 monete.' }),
  };

  const UPG = {
    blade:  { name: 'Lame forgiate', desc: 'Danno in mischia +25%', cost: 900, icon: 'blade' },
    armor:  { name: 'Corazze pesanti', desc: 'Danni subiti dalle truppe −20%', cost: 1000, icon: 'shield' },
    fire:   { name: 'Frecce infuocate', desc: 'Arcieri +30% danno, triplo contro gli edifici', cost: 900, icon: 'flame' },
  };

  const FACTIONS = {
    k: { name: 'Regni del Nord', color: '#3f74c9', names: { stable: 'Scuderia' },
      powers: [
        { name: 'Rugiada d’argento', desc: 'Cura e rimpiazza le truppe nella zona', icon: 'drop', kind: 'heal', r: 12, amt: .55, pp: 2, cd: 80 },
        { name: 'Stendardo dell’alba', desc: 'Truppe nella zona potenziate per 30 s', icon: 'horn', kind: 'buff', r: 13, dur: 30, pp: 3, cd: 100 },
        { name: 'Richiamo dei raminghi', desc: 'Due battaglioni di raminghi per 60 s', icon: 'arrow', kind: 'summon', type: 'k_ranger', num: 2, life: 60, r: 6, pp: 5, cd: 150 },
        { name: 'Luce del solstizio', desc: 'Una colonna di luce devasta la zona', icon: 'sun', kind: 'strike', r: 11, dmg: 1500, pp: 8, cd: 210 }] },
    d: { name: 'Dominio del Gelo', color: '#8b2f52', names: { farm: 'Mattatoio', barrack: 'Fossa degli orchi', range: 'Antro dell’ombra', stable: 'Canile dei lupi', tower: 'Guglia', fort: 'Cittadella nera' },
      powers: [
        { name: 'Patto d’ossa', desc: 'Cura e rimpiazza le truppe nella zona', icon: 'skull', kind: 'heal', r: 12, amt: .55, pp: 2, cd: 80 },
        { name: 'Tormenta', desc: 'Una bufera rallenta e ferisce i nemici per 14 s', icon: 'snow', kind: 'storm', r: 13, dur: 14, dps: 32, pp: 3, cd: 100 },
        { name: 'Risveglio dei tumuli', desc: 'Due battaglioni di spettri per 60 s', icon: 'scream', kind: 'summon', type: 'd_wight', num: 2, life: 60, r: 6, pp: 5, cd: 150 },
        { name: 'Cometa nera', desc: 'Un macigno di ghiaccio devasta la zona', icon: 'comet', kind: 'strike', r: 11, dmg: 1500, pp: 8, cd: 210 }] },
  };

  const DIFF = {
    easy:   { name: 'Facile', eco: .65, first: 330, wave: 18 },
    normal: { name: 'Normale', eco: 1, first: 220, wave: 26 },
    hard:   { name: 'Difficile', eco: 1.4, first: 150, wave: 30 },
  };
  return { UNITS, COUNTER, BUILD, UPG, FACTIONS, DIFF };
})();
