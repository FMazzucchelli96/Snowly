# Corona d'inverno

Prototipo di strategico in tempo reale (RTS) fantasy in 3D, nello spirito de *La Battaglia per la Terra di Mezzo*. Nomi, personaggi e modelli sono originali.

**Per giocare:** apri `index.html` in un browser con WebGL 2. Non serve compilare né avviare un server.

| File | Contenuto |
| --- | --- |
| `js/data.js` | Unità, edifici, poteri, costi e vantaggi: si bilancia qui |
| `js/map.js` | Mappa, fiume, guadi, ricerca del percorso |
| `js/sim.js` | Regole della partita e avversario, senza grafica |
| `js/models.js`, `js/render.js` | Modelli low-poly e scena Three.js |
| `js/ui.js`, `js/audio.js` | Comandi, pannelli, minimappa, suoni |

**Test:** `node test/sim.test.js [partite] [easy|normal|hard]` controlla mappa e regole, poi gioca partite IA contro IA.

Three.js 0.150.1 è incluso in `vendor/` (licenza MIT).
