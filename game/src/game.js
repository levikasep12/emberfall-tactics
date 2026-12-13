'use strict';
/* Emberfall Tactics — an original turn-based tactics campaign.
   Four heroes, three chapters, one ash-choked valley to reclaim.
   Pure canvas + WebAudio, no assets, no network. */
const $ = (id) => document.getElementById(id);
const canvas = $('board'), ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let rngState = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rng() { // mulberry32, seeded so screenshots and replays agree
  rngState |= 0; rngState = (rngState + 0x6D2B79F5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;

/* ---------------- terrain ----------------
   . meadow   R road   F forest (cover, slow)   H hill (high ground)
   W water (slow, exposed)   B bridge   M mountain (impassable)      */
const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, atk: 0, h: 0, top: '#5d8f4e', side: '#3d6334' },
  'R': { name: 'Old Road', cost: 1, def: 0, atk: 0, h: 0, top: '#a98d5f', side: '#7d6742' },
  'F': { name: 'Emberwood', cost: 2, def: 2, atk: 0, h: 0, top: '#3f7040', side: '#2a4d2c' },
  'H': { name: 'High Ground', cost: 2, def: 1, atk: 2, h: 14, top: '#8fa653', side: '#5f7038' },
  'W': { name: 'Ashwater', cost: 3, def: -1, atk: 0, h: -6, top: '#2e6f8e', side: '#1d4c63' },
  'B': { name: 'Bridge', cost: 1, def: 0, atk: 0, h: 2, top: '#9a6b42', side: '#6e4a2b' },
  'M': { name: 'Cinder Peak', cost: 99, def: 0, atk: 0, h: 30, top: '#7a7285', side: '#4c4657' },
};

/* ---------------- cast ---------------- */
const CLASSES = {
  knight: { icon: '🛡️', name: 'Knight', hp: 34, atk: 11, def: 5, mov: 4, minR: 1, maxR: 1,
    color: '#d9a441', cloak: '#8c2f39', ability: '<b>Aegis Oath</b> — adjacent allies gain +2 defense. Her counterblows never miss.' },
  archer: { icon: '🏹', name: 'Archer', hp: 24, atk: 10, def: 2, mov: 5, minR: 2, maxR: 4,
    color: '#39d0c4', cloak: '#1f6f5c', ability: '<b>Deadeye</b> — +20% critical chance; +2 damage from high ground.' },
  mage: { icon: '🔥', name: 'Pyromancer', hp: 22, atk: 12, def: 1, mov: 4, minR: 1, maxR: 3,
    color: '#ff7a3c', cloak: '#5a2a72', ability: '<b>Emberburst</b> — her blast splashes every foe beside the target and sets them burning.' },
  cleric: { icon: '✨', name: 'Cleric', hp: 26, atk: 8, def: 3, mov: 4, minR: 1, maxR: 3,
    color: '#ffe9b0', cloak: '#e8e0cc', ability: '<b>Dawnmend</b> — click a wounded ally to heal 12. Her smite burns ash-spawn for +4.' },
  imp: { icon: '👺', name: 'Ash Imp', hp: 16, atk: 8, def: 1, mov: 5, minR: 1, maxR: 1,
    color: '#ff5d5d', cloak: '#6e2430', ability: 'Fast, spiteful, and fond of wounded prey.' },
  spitter: { icon: '🐸', name: 'Cinder Spitter', hp: 18, atk: 9, def: 1, mov: 4, minR: 2, maxR: 3,
    color: '#b6d94c', cloak: '#4d6420', ability: 'Its spit poisons: 3 damage at each turn start.' },
  brute: { icon: '👹', name: 'Slag Brute', hp: 40, atk: 13, def: 4, mov: 3, minR: 1, maxR: 1,
    color: '#c96f4a', cloak: '#4a3226', ability: 'A walking furnace. Slow, but the blow lands like a gate.' },
  wraith: { icon: '👻', name: 'Smoke Wraith', hp: 20, atk: 11, def: 0, mov: 6, minR: 1, maxR: 2,
    color: '#b8c7ff', cloak: '#3c4470', ability: 'Drifts over water and forest as if they were air.' },
  boss: { icon: '👑', name: 'Vex, the Cinder King', hp: 78, atk: 15, def: 5, mov: 4, minR: 1, maxR: 2,
    color: '#ffb03c', cloak: '#2a1220', ability: 'At half health he calls fresh imps from the ash. End him.' },
};
const HEROES = [
  { cls: 'knight', name: 'Ser Branna' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'mage', name: 'Sable' },
  { cls: 'cleric', name: 'Brother Ansel' },
];

/* ---------------- chapters ---------------- */
const CHAPTERS = [
  {
    title: 'Chapter I — The Emberwood Crossing',
    objective: 'Defeat every ash-spawn',
    intro: 'Ash imps have seized the Emberwood bridge. Drive them off the crossing and the valley road is yours again.',
    map: [
      'FF....W..FF',
      'F..HH.W.F..',
      '...HH.B....',
      '.RRRRBRRR..',
      '....FW..F..',
      '.F..FW.H...',
      '..F.W...FF.',
      'FF..W....F.',
    ],
    heroes: [[1, 3], [0, 4], [1, 5], [0, 2]],
    foes: [['imp', 8, 2], ['imp', 9, 4], ['spitter', 10, 3], ['imp', 7, 5], ['brute', 9, 6]],
  },
  {
    title: 'Chapter II — Ashwater Ford',
    objective: 'Break the ford guard',
    intro: 'The ford guard holds the only shallow crossing. Wraiths drift over the Ashwater — watch your flanks, and keep Wren on the hills.',
    map: [
      '..F.WW..M..',
      '.HH.WW.FM..',
      '.H..WW...F.',
      '...RBBBR...',
      '.F.RWW.R.F.',
      '...WW..HH..',
      '..FWW..H.F.',
      '.F.WW....F.',
    ],
    heroes: [[1, 3], [1, 2], [0, 4], [1, 5]],
    foes: [['wraith', 8, 1], ['spitter', 9, 3], ['brute', 8, 4], ['imp', 7, 6],
           ['wraith', 6, 0], ['imp', 10, 5], ['spitter', 10, 2]],
  },
  {
    title: 'Chapter III — The Cinder Throne',
    objective: 'Slay Vex, the Cinder King',
    intro: 'Vex waits on his throne of slag, and the ash itself fights for him. Spend nothing cheaply — this is the last field.',
    map: [
      'M.F....F..M',
      '.F..HH...F.',
      '..F.HH.F...',
      '....RR.....',
      '.F..RR..F..',
      '...F..F.H..',
      '.HH....HH..',
      'FF......FF.',
    ],
    heroes: [[4, 7], [3, 7], [6, 7], [5, 6]],
    foes: [['boss', 5, 1], ['brute', 3, 2], ['brute', 7, 2], ['spitter', 2, 0],
           ['spitter', 8, 0], ['wraith', 1, 3], ['wraith', 9, 3], ['imp', 5, 3]],
  },
];

/* ---------------- state ---------------- */
const G = {
  chapter: 0, round: 1, phase: 'title', difficulty: 1, // 0 story, 1 normal, 2 hard
  units: [], selected: null, reachable: new Map(), targets: [], hover: null,
  cursor: { x: 1, y: 3 }, busy: false, sound: true, stats: { kills: 0, dealt: 0, taken: 0, turns: 0 },
  undo: null, bossSummoned: false, t: 0,
};
let W = 11, H = 8, mapRows = [];
const floaters = [], particles = [], projectiles = [];
let shake = 0, bannerTimer = null, toastTimer = null, audioCtx = null;

function makeUnit(cls, name, x, y, team) {
  const c = CLASSES[cls];
  const scale = team === 'enemy' ? [0.8, 1, 1.22][G.difficulty] : 1;
  const hp = Math.round(c.hp * scale);
  return {
    cls, name, x, y, team, icon: c.icon, color: c.color, cloak: c.cloak,
    hp, maxHp: hp, atk: Math.round(c.atk * (team === 'enemy' ? [0.85, 1, 1.15][G.difficulty] : 1)),
    def: c.def, mov: c.mov, minR: c.minR, maxR: c.maxR, ap: 2, alive: true,
    burn: 0, poison: 0, px: x, py: y, lunge: 0, flash: 0, seed: rng() * 10,
  };
}
function unitAt(x, y) { return G.units.find((u) => u.alive && u.x === x && u.y === y) || null; }
function terrainAt(x, y) { return TERRAIN[mapRows[y][x]]; }
function inBounds(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }

function loadChapter(n, keepHeroes) {
  const ch = CHAPTERS[n];
  G.chapter = n; G.round = 1; G.bossSummoned = false; G.selected = null; G.undo = null;
  mapRows = ch.map; H = mapRows.length; W = mapRows[0].length;
  const old = keepHeroes ? G.units.filter((u) => u.team === 'hero') : [];
  G.units = ch.heroes.map(([x, y], i) => {
    const u = makeUnit(HEROES[i].cls, HEROES[i].name, x, y, 'hero');
    const prev = old[i];
    if (prev) { // veterans: full heal, +2 hp, +1 atk between chapters
      u.maxHp = prev.maxHp + 2; u.hp = u.maxHp; u.atk = prev.atk + 1;
    }
    return u;
  });
  for (const [cls, x, y] of ch.foes) G.units.push(makeUnit(cls, CLASSES[cls].name, x, y, 'enemy'));
  $('chapter').textContent = ch.title;
  $('objective').textContent = '⚔ ' + ch.objective;
  log('<b>' + ch.title + '</b> — ' + ch.intro);
  refreshPanel(); renderTurnbar();
}

/* ---------------- movement & targeting ---------------- */
function reachableTiles(u) {
  // Dijkstra over terrain costs; allies can be passed, foes block.
  const dist = new Map([[key(u.x, u.y), 0]]), prev = new Map(), open = [[0, u.x, u.y]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [d, x, y] = open.shift();
    if (d > dist.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.team !== u.team) continue;
      let cost = terrainAt(nx, ny).cost;
      if (u.cls === 'wraith') cost = Math.min(cost, 1);
      if (cost >= 99) continue;
      const nd = d + cost;
      if (nd <= u.mov && nd < (dist.get(key(nx, ny)) ?? 99)) {
        dist.set(key(nx, ny), nd); prev.set(key(nx, ny), key(x, y));
        open.push([nd, nx, ny]);
      }
    }
  }
  for (const k of [...dist.keys()]) { // cannot end on an occupied tile
    const [x, y] = k.split(',').map(Number);
    if (unitAt(x, y) && !(x === u.x && y === u.y)) dist.delete(k);
  }
  dist.delete(key(u.x, u.y));
  return { dist, prev };
}
function pathTo(prev, x, y) {
  const path = []; let k = key(x, y);
  while (k) { const [px, py] = k.split(',').map(Number); path.unshift({ x: px, y: py }); k = prev.get(k); }
  return path;
}
function attackTargets(u) {
  return G.units.filter((v) => {
    if (!v.alive || v === u) return false;
    const d = manhattan(u, v);
    if (d < u.minR || d > u.maxR) return false;
    if (v.team !== u.team) return true;
    return u.cls === 'cleric' && v.hp < v.maxHp; // heal targets
  });
}
function defenseOf(u) {
  let d = u.def + terrainAt(u.x, u.y).def;
  if (u.team === 'hero') { // Branna's Aegis Oath
    const knight = G.units.find((v) => v.alive && v.cls === 'knight' && v !== u);
    if (knight && manhattan(knight, u) === 1) d += 2;
  }
  return d;
}
function forecast(atk, def) {
  const t = terrainAt(atk.x, atk.y);
  let base = atk.atk + t.atk - defenseOf(def);
  if (atk.cls === 'cleric' && def.team === 'enemy') base += 4;
  if (atk.cls === 'archer' && mapRows[atk.y][atk.x] === 'H') base += 2;
  const crit = atk.cls === 'archer' ? 35 : 15;
  return { lo: Math.max(1, base - 2), hi: Math.max(1, base + 2), crit, kill: base + 2 >= def.hp };
}

/* ---------------- sound (synthesised, no assets) ---------------- */
function beep(freq, dur, type, gain, slide) {
  if (!G.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), now = audioCtx.currentTime;
    o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, now);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + dur);
    g.gain.setValueAtTime(gain || 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(audioCtx.destination); o.start(now); o.stop(now + dur);
  } catch (e) { /* audio is garnish */ }
}
const sfx = {
  select: () => beep(660, 0.07, 'sine', 0.05),
  move: () => beep(320, 0.12, 'sine', 0.04, 140),
  hit: () => { beep(150, 0.16, 'square', 0.07, -90); beep(90, 0.2, 'triangle', 0.09, -40); },
  crit: () => { beep(980, 0.2, 'sawtooth', 0.06, -500); beep(140, 0.25, 'square', 0.08, -80); },
  heal: () => { beep(523, 0.18, 'sine', 0.06); setTimeout(() => beep(784, 0.24, 'sine', 0.06), 110); },
  die: () => beep(220, 0.45, 'sawtooth', 0.06, -170),
  turn: () => { beep(440, 0.14, 'triangle', 0.07); setTimeout(() => beep(587, 0.2, 'triangle', 0.07), 130); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.32, 'triangle', 0.08), i * 150)),
};

/* ---------------- battle log / banners ---------------- */
function log(html) {
  const el = $('log'), d = document.createElement('div');
  d.innerHTML = html; el.appendChild(d); el.scrollTop = el.scrollHeight;
  while (el.children.length > 60) el.removeChild(el.firstChild);
}
function banner(text, sub) {
  const b = $('banner');
  b.innerHTML = text + (sub ? '<small>' + sub + '</small>' : '');
  b.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove('show'), 1500);
}
function toast(text) {
  const t = $('toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
function floater(x, y, text, color, big) {
  floaters.push({ x, y, text, color, big: !!big, t: 0 });
}
function burst(x, y, color, n) {
  for (let i = 0; i < (n || 16); i++) {
    particles.push({ x, y, vx: (rng() - 0.5) * 2.6, vy: -rng() * 2.2 - 0.4,
      life: 0.5 + rng() * 0.6, t: 0, color, r: 2 + rng() * 3.5 });
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, SHOT ? 0 : ms));

/* ---------------- actions ---------------- */
async function animateMove(u, path) {
  for (const step of path.slice(1)) {
    const sx = u.px, sy = u.py, t0 = performance.now();
    while (performance.now() - t0 < 150) {
      const k = (performance.now() - t0) / 150;
      u.px = sx + (step.x - sx) * k; u.py = sy + (step.y - sy) * k - Math.sin(k * Math.PI) * 0.18;
      await wait(16);
    }
    u.px = step.x; u.py = step.y;
  }
}
async function doMove(u, x, y) {
  const { prev } = reachableTiles(u);
  const path = pathTo(prev, x, y);
  if (u.team === 'hero') G.undo = { u, x: u.x, y: u.y, ap: u.ap };
  u.x = x; u.y = y; u.ap -= 1;
  sfx.move();
  await animateMove(u, path);
  log('<b>' + u.name + '</b> moves to the ' + terrainAt(x, y).name.toLowerCase() + '.');
  afterAction(u);
}
async function doAttack(atk, def, isCounter) {
  atk.lunge = 1;
  const ranged = manhattan(atk, def) > 1;
  if (ranged) {
    projectiles.push({ x: atk.px, y: atk.py, tx: def.px, ty: def.py, t: 0,
      color: atk.cls === 'mage' ? '#ff7a3c' : atk.cls === 'cleric' ? '#ffe9b0' : '#e8e0cc' });
    await wait(300);
  } else await wait(180);
  const f = forecast(atk, def);
  let dmg = ri(f.lo, f.hi);
  const crit = rng() * 100 < f.crit;
  if (crit) dmg = Math.round(dmg * 1.6);
  if (isCounter) dmg = Math.max(1, Math.round(dmg * 0.6));
  def.hp -= dmg; def.flash = 1; shake = crit ? 7 : 3.5;
  if (atk.team === 'hero') G.stats.dealt += dmg; else G.stats.taken += dmg;
  floater(def.x, def.y, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#f2b544' : '#ff8a7a', crit);
  burst(def.x, def.y, crit ? '#f2b544' : '#ff5d5d', crit ? 26 : 15);
  crit ? sfx.crit() : sfx.hit();
  log('<b>' + atk.name + '</b> ' + (isCounter ? 'counters ' : 'strikes ') + '<b>' + def.name +
      '</b> for <span class="' + (crit ? 'crit' : '') + '">' + dmg + '</span>' +
      (crit ? ' — a critical blow!' : '.'));
  if (atk.cls === 'mage' && !isCounter) { // Emberburst splash + burn
    for (const v of G.units.filter((w) => w.alive && w.team !== atk.team && w !== def && manhattan(w, def) === 1)) {
      const splash = Math.max(1, Math.round(dmg * 0.45));
      v.hp -= splash; v.burn = 2; v.flash = 1;
      floater(v.x, v.y, '-' + splash + ' 🔥', '#ff7a3c');
      burst(v.x, v.y, '#ff7a3c', 10);
      log('Embers catch <b>' + v.name + '</b> for ' + splash + ' and set them burning.');
      checkDeath(v, atk);
    }
    if (def.alive) def.burn = 2;
  }
  if (atk.cls === 'spitter' && def.alive) def.poison = 2;
  const died = checkDeath(def, atk);
  await wait(320);
  if (!died && !isCounter && def.alive && atk.alive) {
    const d = manhattan(def, atk);
    if (d >= def.minR && d <= def.maxR) await doAttack(def, atk, true);
  }
}
function checkDeath(u, killer) {
  if (u.hp > 0 || !u.alive) return false;
  u.alive = false; u.hp = 0;
  burst(u.x, u.y, u.color, 30); sfx.die();
  floater(u.x, u.y, '✝ ' + u.name, '#f3e9d2', true);
  log('<span class="' + (u.team === 'hero' ? 'bad' : 'good') + '"><b>' + u.name + '</b> falls' +
      (killer ? ' to ' + killer.name : '') + '.</span>');
  if (u.team === 'enemy') G.stats.kills += 1;
  if (G.selected === u) G.selected = null;
  return true;
}
async function doHeal(cleric, ally) {
  cleric.lunge = 1; sfx.heal();
  const amount = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += amount; ally.burn = 0; ally.poison = 0;
  floater(ally.x, ally.y, '+' + amount + ' ✨', '#7ee787', true);
  burst(ally.x, ally.y, '#7ee787', 18);
  log('<b>' + cleric.name + '</b> mends <b>' + ally.name + '</b> for <span class="good">' + amount + '</span>.');
  await wait(340);
}
function afterAction(u) {
  refreshSelection(); refreshPanel(); renderTurnbar();
}
function checkEnd() {
  const foes = G.units.some((u) => u.alive && u.team === 'enemy');
  const heroes = G.units.some((u) => u.alive && u.team === 'hero');
  if (!heroes) { gameOver(false); return true; }
  if (!foes) { chapterWon(); return true; }
  return false;
}

/* ---------------- turn flow ---------------- */
function startPlayerTurn() {
  G.phase = 'player'; G.stats.turns += 1;
  for (const u of G.units.filter((v) => v.alive && v.team === 'hero')) {
    u.ap = 2;
    if (u.burn > 0) { u.hp -= 3; u.burn -= 1; floater(u.x, u.y, '-3 🔥', '#ff7a3c'); checkDeath(u, null); }
    if (u.poison > 0) { u.hp -= 3; u.poison -= 1; floater(u.x, u.y, '-3 ☠', '#b6d94c'); checkDeath(u, null); }
  }
  banner('YOUR TURN', 'Round ' + G.round + ' — command the four');
  sfx.turn();
  const first = G.units.find((u) => u.alive && u.team === 'hero' && u.ap > 0);
  if (first) select(first);
  refreshPanel(); renderTurnbar();
  checkEnd();
}
async function endPlayerTurn() {
  if (G.phase !== 'player' || G.busy) return;
  G.phase = 'enemy'; G.selected = null; G.reachable = new Map(); G.targets = [];
  banner('ASH TURN', 'The spawn advance…');
  refreshPanel(); renderTurnbar();
  await wait(750);
  for (const foe of G.units.filter((u) => u.alive && u.team === 'enemy')) {
    if (!foe.alive) continue;
    foe.ap = 2;
    if (foe.burn > 0) { foe.hp -= 3; foe.burn -= 1; floater(foe.x, foe.y, '-3 🔥', '#ff7a3c'); if (checkDeath(foe, null)) continue; }
    if (foe.poison > 0) { foe.hp -= 3; foe.poison -= 1; if (checkDeath(foe, null)) continue; }
    await enemyAct(foe);
    refreshPanel(); renderTurnbar();
    if (checkEnd()) return;
    await wait(160);
  }
  G.round += 1;
  if (!checkEnd()) startPlayerTurn();
}
async function enemyAct(foe) {
  G.busy = true;
  const heroes = () => G.units.filter((u) => u.alive && u.team === 'hero');
  while (foe.ap > 0 && foe.alive && heroes().length) {
    // best strike available right now?
    const inRange = heroes().filter((h) => {
      const d = manhattan(foe, h); return d >= foe.minR && d <= foe.maxR;
    }).sort((a, b) => a.hp - b.hp);
    if (inRange.length && (foe.ap === 1 || rng() < 0.85)) {
      foe.ap -= 1;
      await doAttack(foe, inRange[0], false);
      if (foe.cls === 'boss') maybeSummon(foe);
      continue;
    }
    // otherwise close on the weakest hero, preferring cover and high ground
    const { dist, prev } = reachableTiles(foe);
    let best = null, bestScore = -1e9;
    for (const k of dist.keys()) {
      const [x, y] = k.split(',').map(Number);
      const near = Math.min(...heroes().map((h) => Math.abs(h.x - x) + Math.abs(h.y - y)));
      const canHit = heroes().some((h) => {
        const d = Math.abs(h.x - x) + Math.abs(h.y - y);
        return d >= foe.minR && d <= foe.maxR;
      });
      const t = terrainAt(x, y);
      const score = (canHit ? 60 : 0) - near * 6 + t.def * 3 + t.atk * 2 - dist.get(k);
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    if (!best) break;
    const path = pathTo(prev, best.x, best.y);
    foe.x = best.x; foe.y = best.y; foe.ap -= 1;
    await animateMove(foe, path);
  }
  G.busy = false;
}
function maybeSummon(boss) {
  if (G.bossSummoned || boss.hp > boss.maxHp / 2 || !boss.alive) return;
  G.bossSummoned = true;
  banner('THE ASH ANSWERS', 'Vex calls fresh imps from the cinders');
  let placed = 0;
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, 2], [-1, 1]]) {
    const x = boss.x + dx, y = boss.y + dy;
    if (placed >= 2) break;
    if (inBounds(x, y) && !unitAt(x, y) && terrainAt(x, y).cost < 99) {
      const imp = makeUnit('imp', 'Ash Imp', x, y, 'enemy');
      imp.ap = 0; G.units.push(imp);
      burst(x, y, '#ff7a3c', 24); placed += 1;
    }
  }
  log('<span class="bad"><b>Vex</b> tears two imps out of the ash!</span>');
  renderTurnbar();
}

/* ---------------- selection & panel ---------------- */
function select(u) {
  G.selected = u; G.cursor = { x: u.x, y: u.y };
  refreshSelection(); refreshPanel(); renderTurnbar();
  if (u && u.team === 'hero') sfx.select();
}
function refreshSelection() {
  const u = G.selected;
  if (!u || !u.alive || u.ap <= 0 || G.phase !== 'player') {
    G.reachable = new Map(); G.targets = [];
    if (u && u.ap <= 0) G.targets = [];
    return;
  }
  G.reachable = reachableTiles(u).dist;
  G.targets = attackTargets(u);
}
function refreshPanel() {
  const u = G.selected || G.units.find((v) => v.alive && v.team === 'hero');
  const btnEnd = $('btnEnd'), btnWait = $('btnWait'), btnUndo = $('btnUndo');
  btnEnd.disabled = G.phase !== 'player' || G.busy;
  btnWait.disabled = !(G.selected && G.phase === 'player' && !G.busy);
  btnUndo.disabled = !(G.undo && G.phase === 'player' && !G.busy);
  if (!u) return;
  const c = CLASSES[u.cls];
  $('unitHead').textContent = u.team === 'hero' ? 'SELECTED HERO' : 'FOE';
  $('unitName').textContent = u.icon + ' ' + u.name;
  $('unitClass').textContent = c.name + ' · standing on ' + terrainAt(u.x, u.y).name +
    (u.burn ? ' · 🔥 burning' : '') + (u.poison ? ' · ☠ poisoned' : '');
  $('hpFill').style.width = clamp(u.hp / u.maxHp * 100, 0, 100) + '%';
  $('apFill').style.width = (u.ap / 2 * 100) + '%';
  $('stAtk').textContent = u.atk; $('stDef').textContent = defenseOf(u);
  $('stMov').textContent = u.mov; $('stRng').textContent = u.minR + '–' + u.maxR;
  $('stHp').textContent = u.hp + '/' + u.maxHp; $('stAp').textContent = u.ap + '/2';
  $('ability').innerHTML = c.ability;
}
function renderTurnbar() {
  const bar = $('turnbar');
  bar.innerHTML = '<span class="lbl">TURN ORDER</span>';
  const order = [...G.units.filter((u) => u.team === 'hero'), ...G.units.filter((u) => u.team === 'enemy')];
  for (const u of order) {
    if (!u.alive) continue;
    const chip = document.createElement('div');
    chip.className = 'chip ' + u.team + (u === G.selected ? ' active' : '') +
      (u.team === 'hero' && u.ap <= 0 && G.phase === 'player' ? ' done' : '');
    chip.title = u.name + ' — ' + u.hp + '/' + u.maxHp + ' hp';
    chip.innerHTML = u.icon + '<span class="hp">' + u.hp + '</span>';
    chip.onclick = () => { if (G.phase === 'player' && !G.busy) select(u); };
    bar.appendChild(chip);
  }
}
function updateForecast(x, y) {
  const box = $('forecast'), u = G.selected, v = unitAt(x, y);
  if (v && u && v !== u && G.targets.includes(v)) {
    if (v.team === u.team) {
      box.innerHTML = '<b>Dawnmend</b> — heal <b>' + v.name + '</b> for ' +
        Math.min(12, v.maxHp - v.hp) + ' and cleanse burning/poison.';
    } else {
      const f = forecast(u, v);
      const back = manhattan(v, u) >= v.minR && manhattan(v, u) <= v.maxR
        ? ' Counterblow likely.' : ' No counterblow from that range.';
      box.innerHTML = '<b>' + u.name + '</b> → <b>' + v.name + '</b>: <b>' + f.lo + '–' + f.hi +
        '</b> damage, ' + f.crit + '% crit.' + (f.kill ? ' <b>That could finish them.</b>' : '') + back;
    }
    return;
  }
  if (v) {
    box.innerHTML = '<b>' + v.name + '</b> (' + CLASSES[v.cls].name + ') — ' + v.hp + '/' + v.maxHp +
      ' hp, atk ' + v.atk + ', def ' + defenseOf(v) + ', range ' + v.minR + '–' + v.maxR + '.';
    return;
  }
  const t = terrainAt(x, y);
  box.innerHTML = '<b>' + t.name + '</b> — move cost ' + (t.cost >= 99 ? 'impassable' : t.cost) +
    (t.def ? ', +' + t.def + ' defense' : '') + (t.atk ? ', +' + t.atk + ' attack' : '') +
    (G.reachable.has(key(x, y)) ? '. Click to move there (1 action).' : '.');
}

/* ---------------- input ---------------- */
async function handleTile(x, y) {
  if (G.phase !== 'player' || G.busy || !inBounds(x, y)) return;
  G.cursor = { x, y };
  const v = unitAt(x, y), u = G.selected;
  if (u && u.team === 'hero' && u.ap > 0 && v && v !== u && G.targets.includes(v)) {
    G.busy = true; G.undo = null; u.ap -= 1;
    if (v.team === u.team) await doHeal(u, v); else await doAttack(u, v, false);
    G.busy = false;
    if (!checkEnd()) {
      if (u.ap <= 0) {
        const next = G.units.find((w) => w.alive && w.team === 'hero' && w.ap > 0);
        if (next) select(next); else toast('All heroes spent — end the turn when ready.');
      }
      afterAction(u);
    }
    return;
  }
  if (v && v.team === 'hero') { select(v); return; }
  if (u && u.team === 'hero' && u.ap > 0 && G.reachable.has(key(x, y))) {
    G.busy = true;
    await doMove(u, x, y);
    G.busy = false;
    refreshPanel();
    return;
  }
  if (v) { select(v); updateForecast(x, y); return; }
  updateForecast(x, y);
}
function nextHero() {
  const heroes = G.units.filter((u) => u.alive && u.team === 'hero' && u.ap > 0);
  if (!heroes.length) { toast('Every hero has acted.'); return; }
  const i = heroes.indexOf(G.selected);
  select(heroes[(i + 1) % heroes.length]);
}
$('btnEnd').onclick = () => endPlayerTurn();
$('btnWait').onclick = () => {
  if (!G.selected) return;
  G.selected.ap = 0; G.undo = null;
  log('<b>' + G.selected.name + '</b> holds position.');
  const next = G.units.find((w) => w.alive && w.team === 'hero' && w.ap > 0);
  if (next) select(next); else { refreshSelection(); refreshPanel(); renderTurnbar(); }
};
$('btnUndo').onclick = () => {
  if (!G.undo) return;
  const { u, x, y, ap } = G.undo;
  u.x = x; u.y = y; u.px = x; u.py = y; u.ap = ap; G.undo = null;
  log('<b>' + u.name + '</b> steps back — move undone.');
  select(u);
};
$('btnNext').onclick = nextHero;
$('btnSound').onclick = (e) => {
  G.sound = !G.sound;
  e.target.textContent = 'Sound: ' + (G.sound ? 'On' : 'Off');
  if (G.sound) sfx.select();
};
$('btnRestart').onclick = () => { hideOverlay(); loadChapter(G.chapter, G.chapter > 0); startPlayerTurn(); };
window.addEventListener('keydown', (e) => {
  if (G.phase !== 'player' || G.busy) return;
  const c = G.cursor;
  if (e.key === 'Tab') { e.preventDefault(); nextHero(); }
  else if (e.key === 'ArrowLeft') c.x = clamp(c.x - 1, 0, W - 1);
  else if (e.key === 'ArrowRight') c.x = clamp(c.x + 1, 0, W - 1);
  else if (e.key === 'ArrowUp') c.y = clamp(c.y - 1, 0, H - 1);
  else if (e.key === 'ArrowDown') c.y = clamp(c.y + 1, 0, H - 1);
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleTile(c.x, c.y); }
  else if (e.key === 'e' || e.key === 'E') endPlayerTurn();
  else if (e.key === 'Escape') { G.selected = null; refreshSelection(); refreshPanel(); renderTurnbar(); }
  else return;
  updateForecast(c.x, c.y);
});

/* ---------------- overlays: title, chapter, victory, defeat ---------------- */
function showOverlay(html) { const o = $('overlay'); o.innerHTML = html; o.classList.remove('hidden'); }
function hideOverlay() { $('overlay').classList.add('hidden'); }
function heroRow() {
  return '<div class="heroes">' + HEROES.map((h) =>
    '<div><b>' + CLASSES[h.cls].icon + '</b>' + h.name + '<br>' + CLASSES[h.cls].name + '</div>').join('') + '</div>';
}
function titleScreen() {
  G.phase = 'title';
  showOverlay('<div class="sheet"><div class="sigil">🔥</div>' +
    '<h1>EMBER<span>FALL</span></h1><div class="tag">A TURN-BASED TACTICS CAMPAIGN</div>' +
    '<p>The Cinder King has burned the valley road and raised his ash-spawn on every crossing. ' +
    'Command four heroes across three chapters — hold the bridges, take the high ground, ' +
    'and put out the fire at its throne.</p>' + heroRow() +
    '<p style="font-size:13.5px;color:var(--dim)">Each hero has 2 actions a turn: move, strike, mend, or wait. ' +
    'Forest is cover, hills hit harder, and Sable’s embers spread.</p>' +
    '<button id="ovStart">⚔ Begin the Campaign</button>' +
    '<div class="row">' +
    ['Story', 'Normal', 'Hard'].map((n, i) =>
      '<button class="ghost diff' + (G.difficulty === i ? ' sel' : '') + '" data-d="' + i + '">' + n + '</button>').join('') +
    '</div></div>');
  document.querySelectorAll('.diff').forEach((b) => b.onclick = () => {
    G.difficulty = parseInt(b.dataset.d, 10); titleScreen();
  });
  $('ovStart').onclick = () => {
    hideOverlay(); $('log').innerHTML = '';
    G.stats = { kills: 0, dealt: 0, taken: 0, turns: 0 };
    loadChapter(0, false); startPlayerTurn();
  };
}
function chapterWon() {
  G.phase = 'over'; sfx.win();
  if (G.chapter >= CHAPTERS.length - 1) { gameOver(true); return; }
  const next = CHAPTERS[G.chapter + 1];
  showOverlay('<div class="sheet"><div class="sigil">🏆</div><h1 style="font-size:36px">CHAPTER WON</h1>' +
    '<div class="tag">' + CHAPTERS[G.chapter].title.toUpperCase() + ' — CLEARED IN ' + G.round + ' ROUNDS</div>' +
    '<p>The four catch their breath, bind their wounds, and grow surer of hand (+2 health, +1 attack, fully healed).</p>' +
    '<p><b>' + next.title + '</b><br>' + next.intro + '</p>' +
    '<button id="ovNext">March On ⏭</button></div>');
  $('ovNext').onclick = () => { hideOverlay(); loadChapter(G.chapter + 1, true); startPlayerTurn(); };
}
function gameOver(won) {
  G.phase = 'over';
  if (won) sfx.win(); else sfx.die();
  const s = G.stats;
  showOverlay('<div class="sheet"><div class="sigil">' + (won ? '👑' : '🌑') + '</div>' +
    '<h1 style="font-size:38px">' + (won ? 'THE VALLEY BREATHES' : 'THE ASH PREVAILS') + '</h1>' +
    '<div class="tag">' + (won ? 'VEX IS EXTINGUISHED — CAMPAIGN COMPLETE' : 'THE FOUR HAVE FALLEN') + '</div>' +
    '<p>' + (won
      ? 'Rain finds the Emberwood again. Branna hangs her shield over the bridge, Wren keeps the hills, ' +
        'Sable banks her fire to a hearth-glow, and Ansel rings the ford bell at dawn.'
      : 'The crossings go dark one by one. But embers remember — rally the four and try the field again.') + '</p>' +
    '<p style="color:var(--dim)">Foes felled <b style="color:#fff">' + s.kills + '</b> · damage dealt ' +
    '<b style="color:#fff">' + s.dealt + '</b> · damage taken <b style="color:#fff">' + s.taken +
    '</b> · rounds fought <b style="color:#fff">' + s.turns + '</b></p>' +
    '<button id="ovAgain">' + (won ? '↻ Play the Campaign Again' : '↻ Rally and Retry') + '</button></div>');
  $('ovAgain').onclick = () => {
    hideOverlay();
    if (won) { loadChapter(0, false); } else { loadChapter(G.chapter, G.chapter > 0); }
    startPlayerTurn();
  };
}

/* ---------------- isometric rendering ---------------- */
let view = { tw: 92, th: 46, ox: 0, oy: 0, cw: 0, ch: 0 };
function resize() {
  const stage = $('stage'), r = stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  view.cw = r.width; view.ch = r.height;
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.tw = clamp(Math.min(r.width / ((W + H) / 2 + 0.6), r.height / ((W + H) / 4 + 2.2)), 54, 118);
  view.th = view.tw / 2;
  view.ox = r.width / 2;
  view.oy = r.height / 2 - ((W + H - 2) * view.th) / 4 + 26;
}
window.addEventListener('resize', resize);
function iso(x, y) {
  const h = inBounds(Math.round(x), Math.round(y)) ? terrainAt(Math.round(x), Math.round(y)).h : 0;
  return { sx: view.ox + (x - y) * view.tw / 2, sy: view.oy + (x + y) * view.th / 2 - h };
}
function diamond(cx, cy, tw, th) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - th / 2); ctx.lineTo(cx + tw / 2, cy);
  ctx.lineTo(cx, cy + th / 2); ctx.lineTo(cx - tw / 2, cy);
  ctx.closePath();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round((n >> 16) * f), 0, 255),
        g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255),
        b = clamp(Math.round((n & 255) * f), 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function drawTile(x, y) {
  const ch = mapRows[y][x], t = TERRAIN[ch], { sx, sy } = iso(x, y);
  const tw = view.tw, th = view.th, depth = 13 + Math.max(0, t.h);
  // cliff sides
  ctx.fillStyle = shade(t.side, 0.82);
  ctx.beginPath();
  ctx.moveTo(sx - tw / 2, sy); ctx.lineTo(sx, sy + th / 2);
  ctx.lineTo(sx, sy + th / 2 + depth); ctx.lineTo(sx - tw / 2, sy + depth);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = t.side;
  ctx.beginPath();
  ctx.moveTo(sx + tw / 2, sy); ctx.lineTo(sx, sy + th / 2);
  ctx.lineTo(sx, sy + th / 2 + depth); ctx.lineTo(sx + tw / 2, sy + depth);
  ctx.closePath(); ctx.fill();
  // top, checker-tinted
  diamond(sx, sy, tw, th);
  ctx.fillStyle = shade(t.top, (x + y) % 2 ? 0.94 : 1.05);
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,11,28,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  const deco = ((x * 31 + y * 17) % 7) / 7; // deterministic scatter
  if (ch === 'F') drawTree(sx - 8 + deco * 16, sy - 2, 0.85 + deco * 0.5);
  else if (ch === 'M') drawPeak(sx, sy);
  else if (ch === 'W') {
    ctx.strokeStyle = 'rgba(190,235,255,0.55)'; ctx.lineWidth = 2;
    const wob = Math.sin(G.t * 2 + x * 1.7 + y) * 3;
    ctx.beginPath(); ctx.moveTo(sx - 16, sy + wob * 0.3);
    ctx.quadraticCurveTo(sx, sy - 5 + wob * 0.3, sx + 16, sy + wob * 0.3); ctx.stroke();
  } else if (ch === 'B') {
    ctx.strokeStyle = 'rgba(60,38,20,0.7)'; ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(sx - tw / 3, sy + i * 7); ctx.lineTo(sx + tw / 3, sy + i * 7); ctx.stroke();
    }
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(255,246,200,0.5)';
    ctx.beginPath(); ctx.arc(sx, sy - 4, 3.2, 0, 7); ctx.fill();
  } else if (deco > 0.72) { // meadow flowers / ash flecks
    ctx.fillStyle = deco > 0.86 ? '#ffb7c9' : '#e8e0cc';
    ctx.beginPath(); ctx.arc(sx - 10 + deco * 20, sy + 3, 2.2, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 6, sy - 5, 1.8, 0, 7); ctx.fill();
  }
  // highlights
  const k = key(x, y);
  if (G.reachable.has(k)) {
    diamond(sx, sy, tw - 5, th - 3);
    ctx.fillStyle = 'rgba(57,208,196,0.42)'; ctx.fill();
    ctx.strokeStyle = 'rgba(140,255,240,0.95)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = 'rgba(220,255,250,0.9)';
    ctx.beginPath(); ctx.arc(sx, sy, 3, 0, 7); ctx.fill();
  }
  if (G.hover && G.hover.x === x && G.hover.y === y) {
    diamond(sx, sy, tw - 2, th - 1);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.stroke();
  }
  if (G.phase === 'player' && G.cursor.x === x && G.cursor.y === y) {
    diamond(sx, sy, tw - 10, th - 5);
    ctx.strokeStyle = 'rgba(242,181,68,0.95)'; ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]);
  }
}
function drawTree(sx, sy, s) {
  ctx.fillStyle = '#4a3226';
  ctx.fillRect(sx - 2.4 * s, sy - 12 * s, 4.8 * s, 13 * s);
  for (let i = 0; i < 3; i++) {
    const w = (30 - i * 7) * s, top = sy - (20 + i * 13) * s;
    ctx.fillStyle = ['#2a5d34', '#35703f', '#41854b'][i];
    ctx.beginPath();
    ctx.moveTo(sx - w / 2, top + 16 * s); ctx.lineTo(sx, top); ctx.lineTo(sx + w / 2, top + 16 * s);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ff7a3c'; // ember fruit
  ctx.beginPath(); ctx.arc(sx - 7 * s, sy - 24 * s, 2.4 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 8 * s, sy - 34 * s, 2.2 * s, 0, 7); ctx.fill();
}
function drawPeak(sx, sy) {
  ctx.fillStyle = '#5d566b';
  ctx.beginPath();
  ctx.moveTo(sx - 30, sy + 6); ctx.lineTo(sx - 4, sy - 52); ctx.lineTo(sx + 26, sy + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8d8499';
  ctx.beginPath();
  ctx.moveTo(sx - 4, sy - 52); ctx.lineTo(sx + 26, sy + 6); ctx.lineTo(sx + 2, sy + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff7a3c'; // lava seam
  ctx.beginPath();
  ctx.moveTo(sx - 5, sy - 40); ctx.lineTo(sx - 1, sy - 40); ctx.lineTo(sx + 3, sy - 6); ctx.lineTo(sx - 1, sy - 6);
  ctx.closePath(); ctx.fill();
}
function drawUnit(u) {
  const { sx, sy } = iso(u.px, u.py);
  const bob = Math.sin(G.t * 3 + u.seed) * 2;
  const big = u.cls === 'boss' ? 1.5 : u.cls === 'brute' ? 1.28 : 1;
  const s = (view.tw / 92) * big;
  const lungeX = u.lunge > 0 ? Math.sin(u.lunge * Math.PI) * 7 * (u.team === 'hero' ? 1 : -1) : 0;
  const x = sx + lungeX, y = sy + bob * 0.4;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 8 * s, 20 * s, 8 * s, 0, 0, 7); ctx.fill();
  const targeted = G.targets.includes(u);
  ctx.strokeStyle = targeted ? '#ff5d5d' : u.team === 'hero' ? '#f2b544' : 'rgba(255,93,93,0.65)';
  ctx.lineWidth = targeted ? 3.4 : 2.2;
  ctx.beginPath(); ctx.ellipse(sx, sy + 8 * s, 23 * s, 9.5 * s, 0, 0, 7); ctx.stroke();
  if (u === G.selected) {
    const pulse = 1 + Math.sin(G.t * 5) * 0.07;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(sx, sy + 8 * s, 28 * s * pulse, 11.5 * s * pulse, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#f2b544'; // bouncing marker
    const my = y - 86 * s + Math.sin(G.t * 5) * 4;
    ctx.beginPath(); ctx.moveTo(x - 8, my); ctx.lineTo(x + 8, my); ctx.lineTo(x, my + 11);
    ctx.closePath(); ctx.fill();
  }
  const flash = u.flash > 0;
  const cloak = flash ? '#ffffff' : u.cloak, trim = flash ? '#ffe9b0' : u.color;
  // cloak / body
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x - 15 * s, y + 8 * s);
  ctx.quadraticCurveTo(x - 13 * s, y - 26 * s, x - 6 * s, y - 38 * s);
  ctx.lineTo(x + 6 * s, y - 38 * s);
  ctx.quadraticCurveTo(x + 13 * s, y - 26 * s, x + 15 * s, y + 8 * s);
  ctx.quadraticCurveTo(x, y + 13 * s, x - 15 * s, y + 8 * s);
  ctx.fill();
  ctx.strokeStyle = trim; ctx.lineWidth = 2.4 * s;
  ctx.beginPath(); ctx.moveTo(x - 13 * s, y + 5 * s);
  ctx.quadraticCurveTo(x, y + 11 * s, x + 13 * s, y + 5 * s); ctx.stroke();
  // head
  ctx.fillStyle = flash ? '#fff' : u.team === 'hero' ? '#f2c99a' : u.cls === 'wraith' ? '#dfe6ff' : '#d98a6a';
  ctx.beginPath(); ctx.arc(x, y - 46 * s, 10.5 * s, 0, 7); ctx.fill();
  // eyes
  ctx.fillStyle = '#1c1026';
  ctx.beginPath(); ctx.arc(x - 3.6 * s, y - 46 * s, 1.5 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 3.6 * s, y - 46 * s, 1.5 * s, 0, 7); ctx.fill();
  drawGear(u, x, y, s, trim);
  // hp bar + ap pips + status
  const w = 42 * s, frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(10,6,16,0.8)';
  ctx.fillRect(x - w / 2 - 1, y - 68 * s, w + 2, 7 * s);
  ctx.fillStyle = frac > 0.5 ? '#7ee787' : frac > 0.25 ? '#f2b544' : '#ff5d5d';
  ctx.fillRect(x - w / 2, y - 67 * s, w * frac, 5 * s);
  ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.round(10 * s) + 'px Georgia';
  ctx.textAlign = 'center';
  ctx.fillText(u.hp + '', x, y - 71 * s);
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < u.ap ? '#79c0ff' : 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(x - 6 * s + i * 12 * s, y + 18 * s, 3.4 * s, 0, 7); ctx.fill();
  }
  if (u.burn) { ctx.font = Math.round(15 * s) + 'px serif'; ctx.fillText('🔥', x + 20 * s, y - 52 * s); }
  if (u.poison) { ctx.font = Math.round(15 * s) + 'px serif'; ctx.fillText('☠', x - 20 * s, y - 52 * s); }
  if (targeted) { // crosshair
    ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x, y - 34 * s, 24 * s, 0, 7); ctx.stroke();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * 19 * s, y - 34 * s + dy * 19 * s);
      ctx.lineTo(x + dx * 29 * s, y - 34 * s + dy * 29 * s); ctx.stroke();
    }
  }
}
function drawGear(u, x, y, s, trim) {
  ctx.lineWidth = 3 * s; ctx.strokeStyle = trim; ctx.fillStyle = trim;
  if (u.cls === 'knight') { // shield + plume
    ctx.beginPath();
    ctx.moveTo(x + 12 * s, y - 40 * s); ctx.lineTo(x + 26 * s, y - 40 * s);
    ctx.lineTo(x + 26 * s, y - 18 * s); ctx.quadraticCurveTo(x + 19 * s, y - 8 * s, x + 12 * s, y - 18 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8c2f39';
    ctx.beginPath(); ctx.arc(x, y - 56 * s, 6 * s, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#e8e0cc';
    ctx.beginPath(); ctx.moveTo(x - 15 * s, y - 30 * s); ctx.lineTo(x - 24 * s, y - 48 * s); ctx.stroke();
  } else if (u.cls === 'archer') { // bow + hood
    ctx.strokeStyle = '#7a4a26';
    ctx.beginPath(); ctx.arc(x + 17 * s, y - 34 * s, 15 * s, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#e8e0cc'; ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(x + 17 * s + Math.cos(-1.25) * 15 * s, y - 34 * s + Math.sin(-1.25) * 15 * s);
    ctx.lineTo(x + 17 * s + Math.cos(1.25) * 15 * s, y - 34 * s + Math.sin(1.25) * 15 * s); ctx.stroke();
    ctx.fillStyle = '#1f6f5c';
    ctx.beginPath(); ctx.arc(x, y - 49 * s, 11.5 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  } else if (u.cls === 'mage' || u.cls === 'cleric') { // staff + orb / halo
    ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(x + 15 * s, y + 6 * s); ctx.lineTo(x + 19 * s, y - 58 * s); ctx.stroke();
    const glow = 0.75 + Math.sin(G.t * 6 + u.seed) * 0.25;
    ctx.fillStyle = u.cls === 'mage' ? 'rgba(255,122,60,' + glow + ')' : 'rgba(255,233,176,' + glow + ')';
    ctx.beginPath(); ctx.arc(x + 19 * s, y - 63 * s, 6.5 * s, 0, 7); ctx.fill();
    if (u.cls === 'mage') { // pointed hat
      ctx.fillStyle = '#5a2a72';
      ctx.beginPath(); ctx.moveTo(x - 13 * s, y - 53 * s); ctx.lineTo(x + 2 * s, y - 78 * s);
      ctx.lineTo(x + 13 * s, y - 53 * s); ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 2.2 * s;
      ctx.beginPath(); ctx.ellipse(x, y - 60 * s, 9 * s, 3.4 * s, 0, 0, 7); ctx.stroke();
    }
  } else if (u.cls === 'imp' || u.cls === 'boss') { // horns (+ crown for Vex)
    ctx.fillStyle = '#2a1220';
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + d * 7 * s, y - 54 * s); ctx.lineTo(x + d * 17 * s, y - 68 * s);
      ctx.lineTo(x + d * 13 * s, y - 50 * s); ctx.closePath(); ctx.fill();
    }
    if (u.cls === 'boss') {
      ctx.fillStyle = '#f2b544';
      ctx.beginPath();
      ctx.moveTo(x - 10 * s, y - 58 * s); ctx.lineTo(x - 10 * s, y - 70 * s); ctx.lineTo(x - 4 * s, y - 62 * s);
      ctx.lineTo(x, y - 73 * s); ctx.lineTo(x + 4 * s, y - 62 * s); ctx.lineTo(x + 10 * s, y - 70 * s);
      ctx.lineTo(x + 10 * s, y - 58 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,122,60,0.85)'; ctx.lineWidth = 4 * s; // ember wings
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(x + d * 10 * s, y - 40 * s);
        ctx.quadraticCurveTo(x + d * 34 * s, y - 62 * s, x + d * 40 * s, y - 34 * s); ctx.stroke();
      }
    }
  } else if (u.cls === 'brute') { // shoulder slag + maul
    ctx.fillStyle = '#6e4a2b';
    ctx.beginPath(); ctx.arc(x - 14 * s, y - 38 * s, 8 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 14 * s, y - 38 * s, 8 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 4.4 * s;
    ctx.beginPath(); ctx.moveTo(x + 16 * s, y - 24 * s); ctx.lineTo(x + 27 * s, y - 50 * s); ctx.stroke();
    ctx.fillStyle = '#57406e'; ctx.fillRect(x + 20 * s, y - 62 * s, 15 * s, 13 * s);
  } else if (u.cls === 'spitter') { // throat sac
    const puff = 1 + Math.sin(G.t * 4 + u.seed) * 0.16;
    ctx.fillStyle = 'rgba(182,217,76,0.85)';
    ctx.beginPath(); ctx.arc(x, y - 36 * s, 8 * s * puff, 0, 7); ctx.fill();
  } else if (u.cls === 'wraith') { // tattered veil
    ctx.fillStyle = 'rgba(184,199,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(x - 12 * s, y - 52 * s); ctx.quadraticCurveTo(x, y - 66 * s, x + 12 * s, y - 52 * s);
    ctx.lineTo(x + 9 * s, y - 22 * s); ctx.lineTo(x + 3 * s, y - 30 * s);
    ctx.lineTo(x - 3 * s, y - 20 * s); ctx.lineTo(x - 9 * s, y - 30 * s);
    ctx.closePath(); ctx.fill();
  }
}
function draw() {
  ctx.clearRect(0, 0, view.cw, view.ch);
  // backdrop: dusk gradient + drifting embers
  const grad = ctx.createLinearGradient(0, 0, 0, view.ch);
  grad.addColorStop(0, '#3a2350'); grad.addColorStop(0.55, '#241631'); grad.addColorStop(1, '#140c20');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, view.cw, view.ch);
  ctx.fillStyle = 'rgba(255,214,150,0.9)';
  ctx.beginPath(); ctx.arc(view.cw - 110, 92, 34, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(58,35,80,0.85)';
  ctx.beginPath(); ctx.arc(view.cw - 94, 82, 30, 0, 7); ctx.fill();
  for (let i = 0; i < 46; i++) { // ambient embers, deterministic drift
    const ex = (i * 173 + G.t * (9 + i % 5 * 3)) % (view.cw + 40) - 20;
    const ey = view.ch - ((i * 97 + G.t * (14 + i % 7 * 4)) % (view.ch + 30));
    ctx.fillStyle = 'rgba(255,' + (140 + i % 4 * 24) + ',60,' + (0.25 + (i % 5) * 0.11) + ')';
    ctx.beginPath(); ctx.arc(ex, ey, 1.4 + (i % 3), 0, 7); ctx.fill();
  }
  ctx.save();
  if (shake > 0.2) ctx.translate((rng() - 0.5) * shake, (rng() - 0.5) * shake);
  for (let s = 0; s <= W + H - 2; s++) {
    for (let x = 0; x < W; x++) {
      const y = s - x;
      if (y >= 0 && y < H) drawTile(x, y);
    }
    const here = G.units.filter((u) => u.alive && Math.round(u.px) + Math.round(u.py) === s)
      .sort((a, b) => a.px - b.px);
    for (const u of here) drawUnit(u);
  }
  // projectiles
  for (const p of projectiles) {
    const a = iso(p.x, p.y), b = iso(p.tx, p.ty), k = p.t;
    const sx = a.sx + (b.sx - a.sx) * k;
    const sy = a.sy - 52 + (b.sy - 40 - (a.sy - 52)) * k - Math.sin(k * Math.PI) * 46;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(sx, sy, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = p.color; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(sx - (b.sx - a.sx) * 0.07, sy + 7); ctx.lineTo(sx, sy); ctx.stroke();
  }
  for (const p of particles) {
    const a = iso(p.x, p.y);
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(a.sx + p.vx * p.t * 42, a.sy - 30 + p.vy * p.t * 42 + p.t * p.t * 60, p.r, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of floaters) {
    const a = iso(f.x, f.y);
    ctx.globalAlpha = clamp(1.25 - f.t, 0, 1);
    ctx.font = 'bold ' + (f.big ? 27 : 20) + 'px Georgia';
    ctx.strokeStyle = 'rgba(10,6,16,0.9)'; ctx.lineWidth = 4;
    const fy = a.sy - 84 - f.t * 44;
    ctx.strokeText(f.text, a.sx, fy);
    ctx.fillStyle = f.color; ctx.fillText(f.text, a.sx, fy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
let lastFrame = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now; G.t += dt;
  shake *= Math.pow(0.001, dt); if (shake < 0.2) shake = 0;
  for (const u of G.units) {
    if (u.lunge > 0) u.lunge = Math.max(0, u.lunge - dt * 3.2);
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 4);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    floaters[i].t += dt * 0.75; if (floaters[i].t > 1.35) floaters.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].t += dt; if (particles[i].t > particles[i].life) particles.splice(i, 1);
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    projectiles[i].t += dt * 3.4; if (projectiles[i].t >= 1) projectiles.splice(i, 1);
  }
  draw();
  requestAnimationFrame(loop);
}

/* ---------------- picking ---------------- */
function pick(mx, my) {
  let best = null;
  for (let s = 0; s <= W + H - 2; s++) {
    for (let x = 0; x < W; x++) {
      const y = s - x;
      if (y < 0 || y >= H) continue;
      const { sx, sy } = iso(x, y);
      const inside = Math.abs(mx - sx) / (view.tw / 2) + Math.abs(my - sy) / (view.th / 2) <= 1;
      const unit = unitAt(x, y);
      const onUnit = unit && Math.abs(mx - sx) < 24 && my > sy - 78 && my < sy + 14;
      if (inside || onUnit) best = { x, y };
    }
  }
  return best;
}
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const t = pick(e.clientX - r.left, e.clientY - r.top);
  G.hover = t;
  if (t && G.phase === 'player') { G.cursor = t; updateForecast(t.x, t.y); }
});
canvas.addEventListener('click', (e) => {
  const r = canvas.getBoundingClientRect();
  const t = pick(e.clientX - r.left, e.clientY - r.top);
  if (t) handleTile(t.x, t.y);
});

/* ---------------- boot + screenshot staging ----------------
   ?shot=cover|play|boss|victory stages a real mid-game state so the
   entry screenshots are honest renders of this code.               */
function stageShot() {
  hideOverlay();
  $('log').innerHTML = '';
  if (SHOT === 'cover') {
    loadChapter(0, false); G.phase = 'title'; titleScreen();
    select(G.units[0]); G.phase = 'title';
  } else if (SHOT === 'play') {
    loadChapter(1, true); G.phase = 'player'; G.round = 3;
    const [knight, archer, mage, cleric] = G.units;
    knight.x = 5; knight.y = 3; knight.px = 5; knight.py = 3; knight.hp = 26;
    archer.x = 2; archer.y = 1; archer.px = 2; archer.py = 1; archer.hp = 19;
    mage.x = 4; mage.y = 5; mage.px = 4; mage.py = 5; mage.ap = 1;
    cleric.x = 3; cleric.y = 4; cleric.px = 3; cleric.py = 4; cleric.ap = 0;
    const brute = G.units.find((u) => u.cls === 'brute'); brute.hp = 27;
    const wraith = G.units.find((u) => u.cls === 'wraith'); wraith.burn = 1; wraith.hp = 12;
    const imp = G.units.find((u) => u.cls === 'imp');
    imp.x = 3; imp.y = 0; imp.px = 3; imp.py = 0; imp.hp = 9; // in Wren's sights
    log('<b>Sable</b> strikes <b>Smoke Wraith</b> for <span class="crit">14</span> — a critical blow!');
    log('<b>Slag Brute</b> strikes <b>Ser Branna</b> for 8.');
    select(archer);
    G.hover = { x: 3, y: 0 }; updateForecast(3, 0);
    banner('YOUR TURN', 'Round 3 — Wren has the high ground');
  } else if (SHOT === 'boss') {
    loadChapter(2, true); G.phase = 'player'; G.round = 6;
    const [knight, archer, mage, cleric] = G.units;
    knight.x = 4; knight.y = 3; knight.px = 4; knight.py = 3; knight.hp = 22;
    archer.x = 2; archer.y = 5; archer.px = 2; archer.py = 5;
    mage.x = 5; mage.y = 4; mage.px = 5; mage.py = 4; mage.hp = 15;
    cleric.x = 6; cleric.y = 5; cleric.px = 6; cleric.py = 5; cleric.ap = 1;
    const boss = G.units.find((u) => u.cls === 'boss'); boss.hp = 41;
    log('<span class="bad"><b>Vex</b> tears two imps out of the ash!</span>');
    log('<b>Wren</b> strikes <b>Vex, the Cinder King</b> for <span class="crit">16</span> — a critical blow!');
    select(mage);
    G.hover = { x: 5, y: 1 }; updateForecast(5, 1);
    banner('THE CINDER THRONE', 'Vex is burning — finish him');
  } else if (SHOT === 'victory') {
    loadChapter(2, true);
    G.stats = { kills: 21, dealt: 312, taken: 118, turns: 14 };
    for (const u of G.units) if (u.team === 'enemy') u.alive = false;
    gameOver(true);
  }
  refreshPanel(); renderTurnbar();
}
loadChapter(0, false);
resize();
if (SHOT) stageShot(); else titleScreen();
requestAnimationFrame(loop);
