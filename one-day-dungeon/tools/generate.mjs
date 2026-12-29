import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const COLS = 63, ROWS = 47;
const SETS = ['a', 'b', 'c', 'd', 'e', 'f'];
const SET_NAMES = { a: 'Stone', b: 'Moss', c: 'Ice', d: 'Lava', e: 'Forest', f: 'Crystal' };
const PARTS = { head: 5, addon: 4, body: 4, legs: 4, wings: 3, tail: 3 };
const OPTIONAL = { addon: 0.45, wings: 0.5, tail: 0.3 };
const MOVES = {
  light: [
    { kind: 'melee', variants: ['bite', 'claw', 'peck', 'jab'], reach: [34, 44], windup: [0.18, 0.3], damage: 1, cooldown: [0.7, 1.1] },
    { kind: 'dash', variants: ['lunge', 'pounce', 'skitter'], speed: [230, 300], time: [0.22, 0.32], windup: [0.25, 0.4], damage: 1, cooldown: [1.0, 1.5] }
  ],
  medium: [
    { kind: 'shot', variants: ['spit', 'ember', 'shard', 'spore'], speed: [150, 210], windup: [0.35, 0.5], damage: 1, cooldown: [1.6, 2.4], range: [150, 210] },
    { kind: 'dash', variants: ['charge', 'ram', 'roll'], speed: [300, 380], time: [0.4, 0.55], windup: [0.5, 0.7], damage: 1, cooldown: [2.0, 2.8] }
  ],
  heavy: [
    { kind: 'slam', variants: ['quake', 'stomp', 'crush'], radius: [58, 76], windup: [0.8, 1.1], damage: 2, cooldown: [3.2, 4.4] },
    { kind: 'nova', variants: ['burst', 'bloom', 'storm'], count: [6, 10], speed: [120, 170], windup: [0.9, 1.2], damage: 1, cooldown: [3.6, 4.8] }
  ]
};
const EFFECTS = { a: ['dust', 'spark'], b: ['spore', 'dust'], c: ['frost', 'spark'], d: ['ember', 'smoke'], e: ['leaf', 'spore'], f: ['glint', 'spark'] };
const HUES = { a: [210, 250, 30], b: [90, 130, 50], c: [185, 205, 230], d: [5, 25, 340], e: [100, 140, 45], f: [270, 300, 190] };
const NAME_A = ['Gloom', 'Moss', 'Frost', 'Ember', 'Thorn', 'Shard', 'Dusk', 'Mire', 'Rime', 'Cinder', 'Bramble', 'Glint', 'Hollow', 'Murk', 'Pale', 'Iron', 'Grim', 'Ash', 'Vile', 'Wither'];
const NAME_B = ['fang', 'back', 'maw', 'wing', 'claw', 'hide', 'eye', 'tail', 'horn', 'jaw', 'crawler', 'lurker', 'stalker', 'biter', 'howler', 'creeper', 'warden', 'gnasher'];
const PLACE_A = ['The Sunken', 'The Whispering', 'The Shattered', 'The Hollow', 'The Drowned', 'The Burning', 'The Frozen', 'The Tangled', 'The Glittering', 'The Forgotten', 'The Crooked', 'The Silent'];
const PLACE_B = ['Warren', 'Labyrinth', 'Catacombs', 'Depths', 'Vaults', 'Halls', 'Passages', 'Maze', 'Undercroft', 'Burrows', 'Galleries', 'Tunnels'];
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11] };
const PROGRESSIONS = [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 4], [0, 2, 5, 3], [0, 5, 6, 4], [0, 3, 4, 0]];

function rng(seed) {
  let a = crypto.createHash('sha256').update(seed).digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tools(random) {
  const int = (low, high) => low + Math.floor(random() * (high - low + 1));
  const pick = list => list[Math.floor(random() * list.length)];
  const between = range => Math.round((range[0] + random() * (range[1] - range[0])) * 100) / 100;
  const shuffle = list => {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  return { int, pick, between, shuffle };
}

function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return '#' + [f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function music(random, t, sets) {
  const scaleName = t.pick(Object.keys(SCALES));
  const scale = SCALES[scaleName];
  const root = 45 + t.int(0, 7);
  const chords = t.pick(PROGRESSIONS);
  const bpm = t.int(96, 132);
  const note = (degree, octave) => root + scale[((degree % 7) + 7) % 7] + 12 * (octave + Math.floor(degree / 7));
  const lead = [], bass = [], arp = [], drums = [];
  let at = t.int(0, 4);
  for (let bar = 0; bar < 8; bar++) {
    const chord = chords[bar % chords.length];
    for (let step = 0; step < 16; step++) {
      bass.push(step % 4 === 0 || (step % 8 === 6 && random() < 0.6) ? note(chord, -1) : 0);
      arp.push(step % 2 === 0 ? note(chord + [0, 2, 4, 2][(step / 2) % 4], 0) : 0);
      drums.push(step % 8 === 0 ? 'k' : step % 8 === 4 ? 's' : step % 2 === 0 ? 'h' : random() < 0.15 ? 'h' : '.');
      if (bar % 4 === 3 && step > 11) { lead.push(step === 12 ? note(chord + 4, 1) : 0); continue; }
      if (step % 2 === 0 && random() < 0.62) {
        at += t.pick([-2, -1, -1, 1, 1, 2, 0]);
        if (step % 8 === 0) at = chord + t.pick([0, 2, 4]);
        at = Math.max(-2, Math.min(9, at));
        lead.push(note(at, 1));
      } else lead.push(0);
    }
  }
  return { bpm, scale: scaleName, root, steps: 16, wave: { lead: sets.includes('c') || sets.includes('f') ? 'triangle' : 'square', arp: 'square', bass: 'triangle' }, lead, arp, bass, drums: drums.join('') };
}

const FOUR = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function layout(random, t) {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill('#'));
  const region = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
  const rooms = [];
  const fits = (x, y, w, h) => x >= 1 && y >= 1 && x + w <= COLS - 1 && y + h <= ROWS - 1 &&
    rooms.every(r => x + w + 3 <= r.x || r.x + r.w + 3 <= x || y + h + 3 <= r.y || r.y + r.h + 3 <= y);
  const odd = (low, high) => low + 2 * t.int(0, Math.floor((high - low) / 2));
  const add = (x, y, w, h, role) => {
    const room = { x, y, w, h, role, id: rooms.length };
    rooms.push(room);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { grid[yy][xx] = '.'; region[yy][xx] = room.id; }
    return room;
  };
  const start = add(odd(9, COLS - 15), 1, 5, 5, 'start');
  for (let tries = 0; tries < 200; tries++) {
    const x = odd(7, COLS - 17), y = odd(17, ROWS - 9);
    if (fits(x, y, 9, 7)) { add(x, y, 9, 7, 'key'); break; }
  }
  if (rooms.length < 2) return null;
  const target = t.int(15, 20);
  for (let tries = 0; tries < 1500 && rooms.length < target; tries++) {
    const w = t.pick([5, 5, 5, 7, 7, 9, 11]), h = t.pick([5, 5, 5, 7, 7]);
    const x = odd(1, COLS - 1 - w), y = odd(1, ROWS - 1 - h);
    if (fits(x, y, w, h)) add(x, y, w, h, 'room');
  }
  if (rooms.length < 9) return null;

  let next = rooms.length;
  for (let y = 1; y < ROWS - 1; y += 2) {
    for (let x = 1; x < COLS - 1; x += 2) {
      if (grid[y][x] !== '#') continue;
      const id = next++;
      const stack = [[x, y, -1]];
      grid[y][x] = '.'; region[y][x] = id;
      while (stack.length) {
        const [cx, cy, last] = stack[stack.length - 1];
        const ways = [];
        for (let d = 0; d < 4; d++) {
          const nx = cx + FOUR[d][0] * 2, ny = cy + FOUR[d][1] * 2;
          if (nx > 0 && ny > 0 && nx < COLS - 1 && ny < ROWS - 1 && grid[ny][nx] === '#') ways.push(d);
        }
        if (!ways.length) { stack.pop(); continue; }
        const d = ways.includes(last) && random() < 0.3 ? last : t.pick(ways);
        const mx = cx + FOUR[d][0], my = cy + FOUR[d][1], nx = mx + FOUR[d][0], ny = my + FOUR[d][1];
        grid[my][mx] = '.'; region[my][mx] = id;
        grid[ny][nx] = '.'; region[ny][nx] = id;
        stack.push([nx, ny, d]);
      }
    }
  }

  const parent = Array.from({ length: next }, (_, i) => i);
  const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const joins = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (grid[y][x] !== '#') continue;
      const a = region[y][x - 1], b = region[y][x + 1], c = region[y - 1][x], d = region[y + 1][x];
      if (a >= 0 && b >= 0 && a !== b) joins.push([x, y, a, b]);
      else if (c >= 0 && d >= 0 && c !== d) joins.push([x, y, c, d]);
    }
  }
  const doors = rooms.map(() => 0);
  for (const [x, y, a, b] of t.shuffle(joins)) {
    const ra = find(a), rb = find(b);
    const beside = FOUR.some(([dx, dy]) => region[y + dy][x + dx] === -2);
    let open = false;
    if (ra !== rb) { parent[ra] = rb; open = true; }
    else if (!beside && random() < 0.06) {
      const room = a < rooms.length ? a : b < rooms.length ? b : -1;
      open = room < 0 || (rooms[room].role === 'room' && doors[room] < 3);
    }
    if (!open) continue;
    grid[y][x] = '.'; region[y][x] = -2;
    if (a < rooms.length) doors[a]++;
    if (b < rooms.length) doors[b]++;
  }
  const root = find(0);
  for (let i = 0; i < rooms.length; i++) if (find(i) !== root) return null;

  const floorSides = (x, y) => FOUR.filter(([dx, dy]) => grid[y + dy] && grid[y + dy][x + dx] === '.').length;
  const inRoom = (x, y) => region[y][x] >= 0 && region[y][x] < rooms.length;
  const passes = 2 * t.int(0, 2);
  for (let pass = 0; pass < passes; pass++) {
    const fill = [];
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) if (grid[y][x] === '.' && !inRoom(x, y) && floorSides(x, y) <= 1) fill.push([x, y]);
    for (const [x, y] of fill) { grid[y][x] = '#'; region[y][x] = -1; }
  }
  const ends = [], halls = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (grid[y][x] !== '.' || inRoom(x, y)) continue;
      const sides = floorSides(x, y);
      if (sides === 1) ends.push([x, y]);
      else if (sides === 2 && region[y][x] !== -2) halls.push([x, y]);
    }
  }
  return { grid, rooms, start, keyRoom: rooms[1], ends, halls };
}

function walkFrom(grid, from, block = '') {
  const stop = '#oE' + block;
  const far = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
  const queue = [from];
  far[from[1]][from[0]] = 0;
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of FOUR) {
      const nx = x + dx, ny = y + dy;
      if (!grid[ny] || grid[ny][nx] === undefined || far[ny][nx] >= 0 || stop.includes(grid[ny][nx])) continue;
      far[ny][nx] = far[y][x] + 1;
      queue.push([nx, ny]);
    }
  }
  return far;
}

export function generate(day, attempt = 0) {
  const random = rng('one-day-dungeon/v3/' + day + '/' + attempt);
  const t = tools(random);
  const made = layout(random, t);
  if (!made) return null;
  const { grid, rooms, start, keyRoom, ends, halls } = made;

  const startAt = [start.x + 2, start.y + 2];
  const exitAt = [start.x + 2, 0];
  const keyAt = [keyRoom.x + 4, keyRoom.y + 3];
  grid[exitAt[1]][exitAt[0]] = 'E';
  for (const [dx, dy] of [[1, 1], [7, 1], [1, 5], [7, 5]]) grid[keyRoom.y + dy][keyRoom.x + dx] = 'o';

  const chosen = t.shuffle(SETS).slice(0, t.int(3, 4));
  const seeds = chosen.map(set => ({ set, x: random() * COLS, y: random() * ROWS }));
  seeds[0].x = startAt[0]; seeds[0].y = startAt[1];
  if (seeds.length > 1) { seeds[1].x = keyAt[0]; seeds[1].y = keyAt[1]; }
  const setOf = (x, y) => {
    let found = seeds[0], least = Infinity;
    for (const seed of seeds) {
      const d = (seed.x - x) ** 2 + (seed.y - y) ** 2;
      if (d < least) { least = d; found = seed; }
    }
    return found.set;
  };
  const sets = Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => setOf(x, y)));

  const inner = room => {
    const out = [];
    for (let y = room.y + 1; y < room.y + room.h - 1; y++) for (let x = room.x + 1; x < room.x + room.w - 1; x++) if (grid[y][x] === '.') out.push([x, y]);
    return t.shuffle(out);
  };
  const spots = new Map();
  const marks = [];
  for (const [dx, dy] of [[1, 1], [7, 1], [1, 5], [7, 5]]) marks.push([keyRoom.x + dx, keyRoom.y + dy, 26]);
  const combos = t.shuffle([25, 27, 28, 29, 30, 31, 56, 57].flatMap(tile => [[tile, 1], [tile, 2]]));
  let combo = 0;
  for (const room of rooms) {
    if (room.role !== 'room') continue;
    const free = inner(room);
    const blocks = t.int(0, Math.floor(room.w * room.h / 20));
    for (let i = 0; i < blocks && free.length > 3; i++) { const [x, y] = free.pop(); grid[y][x] = 'o'; }
    const [piece, pieces] = combos[combo++ % combos.length];
    for (let i = 0; i < pieces && free.length > 4; i++) { const [x, y] = free.pop(); grid[y][x] = 'o'; marks.push([x, y, piece]); }
    if (random() < 0.5) {
      const bio = 'bcdf'.includes(sets[room.y][room.x]);
      for (let i = t.int(1, 3); i > 0 && free.length > 3; i--) { const [x, y] = free.pop(); grid[y][x] = bio && random() < 0.5 ? '~' : '^'; }
    }
    spots.set(room.id, free);
  }

  grid[startAt[1]][startAt[0]] = 'S';
  grid[keyAt[1]][keyAt[0]] = 'K';
  const far = walkFrom(grid, startAt);
  const out = far[keyAt[1]][keyAt[0]];
  if (out < 70) return null;

  const deadEnds = t.shuffle(ends.filter(([x, y]) => far[y][x] >= 12));
  const relics = deadEnds.slice(0, 3);
  const posts = [];
  const dens = t.shuffle(rooms.filter(room => room.role === 'room' && far[room.y + 1][room.x + 1] >= 20));
  for (const room of dens) {
    if (relics.length >= 6) break;
    const free = (spots.get(room.id) || []).filter(([x, y]) => far[y][x] >= 0);
    if (free.length < 3) continue;
    relics.push(free[0]);
    if (posts.length < 2) posts.push(free[1]);
  }
  for (const [x, y] of relics) grid[y][x] = '$';
  const beside = t.shuffle([[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -1], [2, 1]])[0];
  posts.push([keyAt[0] + beside[0], keyAt[1] + beside[1]]);

  const near = (x, y) => FOUR.some(([dx, dy]) => '~^12%Gg'.includes(grid[y + dy][x + dx]));
  const total = far.flat().filter(v => v >= 0).length;
  const loose = t.int(5, 9);
  let fallen = 0, tries = 0;
  for (const [x, y] of t.shuffle(halls.filter(([x, y]) => far[y][x] >= 6))) {
    if (fallen >= loose || tries >= 120) break;
    if (grid[y][x] !== '.' || near(x, y)) continue;
    tries++;
    grid[y][x] = '%';
    const left = walkFrom(grid, startAt, '%').flat().filter(v => v >= 0).length;
    if (left === total - fallen - 1) fallen++; else grid[y][x] = '.';
  }
  const wanted = t.int(12, 18);
  let placed = 0;
  for (const [x, y] of t.shuffle(halls.filter(([x, y]) => far[y][x] >= 8))) {
    if (placed >= wanted) break;
    if (grid[y][x] !== '.' || near(x, y)) continue;
    const kinds = ['^', '^', '1', '2'];
    if ('bcdf'.includes(sets[y][x])) kinds.push('~', '~');
    grid[y][x] = t.pick(kinds);
    placed++;
  }
  const pathFrom = (from, to, block) => {
    const stop = '#oE' + block;
    const prev = new Map([[from.join(','), null]]);
    const queue = [from];
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      if (x === to[0] && y === to[1]) {
        const way = [];
        for (let at = queue[i]; at; at = prev.get(at.join(','))) way.push(at);
        return way.reverse();
      }
      for (const [dx, dy] of FOUR) {
        const nx = x + dx, ny = y + dy, id = nx + ',' + ny;
        if (!grid[ny] || grid[ny][nx] === undefined || prev.has(id) || stop.includes(grid[ny][nx])) continue;
        prev.set(id, [x, y]);
        queue.push([nx, ny]);
      }
    }
    return null;
  };
  const open = (from, block) => walkFrom(grid, from, block).flat().filter(v => v >= 0).length;
  const hallSet = new Set(halls.map(h => h.join(',')));
  let opened = 0;
  const walls = [];
  for (let y = 2; y < ROWS - 2; y++) {
    for (let x = 2; x < COLS - 2; x++) {
      if (grid[y][x] !== '#') continue;
      const plain = (ax, ay) => '.,'.includes(grid[ay][ax]) && far[ay][ax] >= 0;
      if (plain(x - 1, y) && plain(x + 1, y) && grid[y - 1][x] === '#' && grid[y + 1][x] === '#' && Math.abs(far[y][x - 1] - far[y][x + 1]) >= 40) walls.push([x, y]);
      else if (plain(x, y - 1) && plain(x, y + 1) && grid[y][x - 1] === '#' && grid[y][x + 1] === '#' && Math.abs(far[y - 1][x] - far[y + 1][x]) >= 40) walls.push([x, y]);
    }
  }
  for (const [x, y] of t.shuffle(walls)) {
    if (opened >= 2) break;
    if (near(x, y)) continue;
    grid[y][x] = 'g';
    opened++;
  }
  let shut = 0;
  for (let round = 0; round < 3; round++) {
    const way = pathFrom(keyAt, startAt, '%G');
    if (!way) break;
    const picks = t.shuffle(way.slice(12, -12).filter(([x, y]) => hallSet.has(x + ',' + y) && grid[y][x] === '.' && !near(x, y)));
    for (const [x, y] of picks.slice(0, 6)) {
      grid[y][x] = 'G';
      const detour = pathFrom(keyAt, startAt, '%G');
      if (detour && detour.length <= out * 1.5 + 30 && open(keyAt, 'G') - fallen === open(keyAt, '%G')) { shut++; break; }
      grid[y][x] = '.';
    }
  }
  const back = (pathFrom(keyAt, startAt, '%G') || []).length - 1;
  if (back < 1) return null;

  const roomAt = (x, y) => rooms.some(room => x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h);
  const glyphs = [];
  const crossings = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (grid[y][x] !== '.' || roomAt(x, y) || near(x, y)) continue;
      if (FOUR.filter(([dx, dy]) => !'#o'.includes(grid[y + dy][x + dx])).length >= 3) crossings.push([x, y]);
    }
  }
  for (const [x, y] of t.shuffle(crossings)) {
    if (glyphs.length >= 12) break;
    if (glyphs.some(([gx, gy]) => Math.abs(gx - x) + Math.abs(gy - y) < 9)) continue;
    glyphs.push([x, y, 58 + glyphs.length % 6]);
  }
  marks.push(...glyphs);
  for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) if (grid[y][x] === '.' && random() < 0.07 && !glyphs.some(([gx, gy]) => gx === x && gy === y)) grid[y][x] = ',';

  const monsters = [];
  for (const [mx, my] of posts) {
    const set = sets[my][mx];
    const hue = t.pick(HUES[set]) + t.int(-12, 12);
    const parts = {};
    for (const slot of Object.keys(PARTS)) parts[slot] = OPTIONAL[slot] && random() < OPTIONAL[slot] ? -1 : t.int(0, PARTS[slot] - 1);
    const tint = {
      body: hsl(hue, t.int(45, 70), t.int(48, 62)), head: hsl(hue + t.int(-10, 10), t.int(45, 70), t.int(58, 72)),
      legs: hsl(hue + t.int(-8, 8), t.int(40, 60), t.int(36, 48)), tail: hsl(hue + t.int(-8, 8), t.int(40, 60), t.int(38, 50)),
      wings: hsl(hue + t.pick([150, 180, 30, -30]), t.int(50, 75), t.int(55, 68)), addon: hsl(hue + t.pick([40, 180, -40]), t.int(55, 80), t.int(62, 76))
    };
    const big = random() < 0.2;
    const moves = {};
    for (const weight of ['light', 'medium', 'heavy']) {
      const base = t.pick(MOVES[weight]);
      const move = { kind: base.kind, name: t.pick(base.variants), damage: 1, effect: t.pick(EFFECTS[set]), color: tint.addon, sound: weight + t.int(1, 3) };
      for (const field of ['reach', 'windup', 'cooldown', 'speed', 'time', 'range', 'radius']) if (base[field]) move[field] = t.between(base[field]);
      if (base.count) move.count = t.int(base.count[0], base.count[1]);
      moves[weight] = move;
    }
    monsters.push({
      id: monsters.length, name: t.pick(NAME_A) + t.pick(NAME_B), x: mx, y: my, parts, tint,
      hp: big ? 3 : 2, scale: big ? 1.3 : t.between([0.8, 1.0]), speed: Math.round(t.between([40, 62])), sight: Math.round(t.between([96, 128])), moves
    });
  }

  const used = [...new Set(sets.flat())];
  const seconds = Math.max(270, Math.min(540, Math.round((90 + out * 1.3 + back * 0.5) / 10) * 10));
  return {
    v: 3, day, attempt, name: t.pick(PLACE_A) + ' ' + t.pick(PLACE_B), biomes: used.map(set => SET_NAMES[set]),
    cols: COLS, rows: ROWS, tiles: grid.map(row => row.join('')), sets: sets.map(row => row.join('')),
    start: startAt, key: keyAt, exit: exitAt, rooms: rooms.length, path: out, back, gates: { shut, opened }, marks, relic: { time: 15, light: 0.25 },
    hunter: { name: t.pick(NAME_A) + ' ' + t.pick(['Warden', 'Keeper', 'Shade', 'Jailer']), pace: t.between([0.6, 0.72]), delay: t.int(5, 8) }, light: t.between([3.4, 4.4]), time: seconds, hearts: 5,
    relics: relics.length, traps: placed, falling: fallen, monsters, music: music(random, t, used)
  };
}

export function make(day) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const level = generate(day, attempt);
    if (level) return level;
  }
  throw new Error('No playable maze was found for ' + day + ' in 40 tries.');
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const [day, out] = process.argv.slice(2);
  if (!/^\d{4}-\d\d-\d\d$/.test(day || '')) {
    console.error('Use: node tools/generate.mjs YYYY-MM-DD [output file]');
    process.exit(1);
  }
  const level = make(day);
  const text = JSON.stringify(level) + '\n';
  if (out) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, text);
  }
  console.log(`${day}: "${level.name}", ${level.cols}x${level.rows} tiles, biomes ${level.biomes.join(', ')}, ${level.rooms} rooms, key ${level.path} steps in, ${level.back} back, gates ${level.gates.shut} shut ${level.gates.opened} opened, ${level.marks.length} landmarks, ${level.traps} hall traps, ${level.falling} falling floors, ${level.monsters.length} monsters, ${level.relics} relics, ${level.time} seconds, ${text.length} bytes${out ? ', written to ' + out : ''}`);
}
