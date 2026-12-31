var G = null;
var lastRaw = '';
var TS = 32, VW = 512, VH = 384, HEARTS = 6;
var SETS = 'abcdef';
var SLOTS = ['tail', 'wings', 'legs', 'body', 'head', 'addon'];
var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
var NAMES = ['up', 'down', 'left', 'right'];
var OV = ['ov_bg', 'ov_icon', 'ov_title', 'ov_won', 'ov_lost', 'ov_sub', 'ov_l1', 'ov_l2', 'ov_l3', 'ov_l4', 'ov_best', 'ov_go'];
var BEST = {};
var WARN = { light: '#FFD84A', medium: '#FF8A2A', heavy: '#FF3B30' };
var DEFAULT = {"v":3,"day":"built-in","attempt":0,"name":"The Tangled Burrows","biomes":["Crystal","Moss","Ice"],"cols":63,"rows":47,"tiles":["###################################E###########################","#####$#####.###.....#..1..^.......,...#.......###,....###.....#","#####.#####.###.###.#.#########.#.....#.#####.###.,...###..o..#","#####.,.,.#~###...#.#.#####.,.#.#..S..#.#####.2.#...o.###..^..#","#########.#.#####.#.#.#######.#.#..,..#.#######.....^.###.o~.,#","#........,#,....,.#...........#.#.....#.....#...#.^o..#.#.....#","#.#############.######.######.#.#######.###.#,###..o.,#.####,##","#.###..~#,..,.#.#..,...,###...#.#...###.^.#.#.........#......##","#.###.#.#..o..#.,..o.o..###.###.#.#.#####.#.###########.###.###","#,...,#.#.o...#.#.......#...#...#.#2......#.....,...#,...##...#","#######.#,....#.#.......#.###.###.####.####.#######.#.##.####.#","###...#.#.......#.....,.#.###,#...#...........#.....#.#..,..#.#","###.#.#.##.########.#####2###.#.###..,........#.###.#.#..o..#.#","#...#.#.#.,.#.......###...G.#.#.###.......o...#.###.#1#..$..#.#","#.#####.#.#.#.#####.###.###.#.#.###,..o...,...#.###.#.#.o.....#","#.#####...#..,#.......#.....#..%###......o....#.###.#.#...,.#.#","#.#############.#####.#.....#######.,..,......#.#####.###.###.#","#.......#.......,...#.#.o$..#.....#.,.........#.......#.....#.#","#.#####.#.,......o..#.#.......###.#####################.###.#.#","#...,,#.#.....,,.o..#.#.....#.###.,.....1..,..###,......###.#.#","#..~o,#.#..........,#.#######.###############.###^#.#g#####,#.#","#...,.#.#,......,.......%.#..G#.....#.....###.###,#.#.....#.#.#","#.....#.#################.#.###.......###.###.###.#.#.....#.#.#","#.....#........,....^...#.#.,.#..o..#.###.###.#...#.#.,oo.#,..#","#######.###############.#.###,g,o...#.###.###.#.#####...~,#####","#####$#.###.,.,...,...#...#...#..o..#...#.#,..#,#####.$...#...#","#####.#.###...^.......#####.###...,.###.#.#.###,#####.....,.#.#","#..,#.#.###......o.........,###.......#,#.#,#.......#.....#.#.#","#,#.#.#.###..oo..,o...#.#.#######.###.#.#.#.#.#####.#######.#.#","#.#...#...#......~...,#.#.###.....#.....#...#.#####.#.%...#.#.#","#.##.####.#..^........#.#%###.###.#.#########.#####.#.###.#.#.#","#.#.....#.........,.,.#.#...#.###.#...~...#....,..#...###...#.#","#.#.oo..#.########.####.###.#.###.#######.#.,o....#.#########.#","#.#.....#.#####......,..###.#.###.....,...#.....,.#.###..,,.#.#","#.#.o...#.#####.###.###.###.######.####.###,....o.#.###.oo..#.#","#.#.....#.#.......#.#.......#.........#.###...o...#...#.......#","#.#######.#.,......,#.....#.#.o....,o.#.#..,....,.#####.,,,.#.#","#.,.#####.#.......###.....#.#......,..#,#.#.......#####.....#.#","#.#######.#.oo....###.o.o...#....K....#.#,#######.#####.##.##.#","#.........#.......###.....#.#.........#.#.....#......,........#","#.#########.###############.#.o.....o.#.###.#.#,###.####.####.#","#.#....,.......,..~.....#...#.........#.....#.#...#.#.......#.#","#.#.#######.###########.#.###################.#####~#....^..###","#%#.~.#####.###.#..,..#.#.#$#####,....#...###.#####.#....^..###","#.#########.###.#.###,#.#.#.#####.###.#.#.###.#####.#.oo~...###","#...........###...###.....#.......###..,#,.....,....#.......###","###############################################################"],"sets":["fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","bffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","bbbbfffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","bbbbbbbffffffffffffffffffffffffffffffffffffffffffffffffffffffff","bbbbbbbbbffffffffffffffffffffffffffffffffffffffffffffffffffffff","bbbbbbbbbbbbfffffffffffffffffffffffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbfffffffffffffffffffffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbffffffffffffffffffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbfffffffffffffffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbbbfffffffffffffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbbbbbbffffffffffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbbbbbbbbffffffffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbfffffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbfffffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbffffffffffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccffffffffffffffffffff","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccff","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbbccccccccccccccccccccccccccccccccccccccc","bbbbbbbbbbbbbbbbbbbbbbbcccccccccccccccccccccccccccccccccccccccc"],"start":[35,3],"key":[33,38],"exit":[35,0],"rooms":20,"path":117,"back":121,"gates":{"shut":2,"opened":2},"marks":[[30,36,26],[36,36,26],[30,40,26],[36,40,26],[41,15,31],[38,14,31],[21,8,57],[17,19,56],[32,24,27],[33,23,27],[4,34,56],[4,32,56],[48,34,25],[45,32,25],[57,34,30],[56,34,30],[57,12,28],[55,44,31],[51,6,57],[51,5,57],[22,38,29],[18,28,29],[14,28,29],[56,23,30],[11,8,28],[10,9,28],[4,20,25],[13,38,27],[58,4,31],[59,2,31],[24,17,57],[47,27,58],[49,39,59],[58,39,60],[11,41,61],[19,15,62],[22,5,63],[25,27,58],[9,31,59],[37,22,60],[7,23,61],[23,45,62],[29,18,63]],"relic":{"time":15,"light":0.5},"hunter":{"name":"Frost Jailer","pace":0.71,"delay":5},"light":3.41,"time":300,"hearts":5,"relics":6,"traps":16,"falling":5,"monsters":[{"id":0,"name":"Cinderback","x":55,"y":26,"parts":{"head":0,"addon":0,"body":0,"legs":3,"wings":0,"tail":-1},"tint":{"body":"#5ABEE2","head":"#5AC7DD","legs":"#2D7D9A","tail":"#3387A3","wings":"#52C7AB","addon":"#868DEE"},"hp":2,"scale":0.83,"speed":57,"sight":119,"moves":{"light":{"kind":"dash","name":"skitter","damage":1,"effect":"spark","color":"#868DEE","sound":"light2","windup":0.25,"cooldown":1.33,"speed":258.23,"time":0.25},"medium":{"kind":"shot","name":"spore","damage":1,"effect":"frost","color":"#868DEE","sound":"medium2","windup":0.48,"cooldown":1.85,"speed":194.42,"range":199.1},"heavy":{"kind":"nova","name":"storm","damage":1,"effect":"spark","color":"#868DEE","sound":"heavy2","windup":0.92,"cooldown":4.14,"speed":143.82,"count":6}}},{"id":1,"name":"Mireclaw","x":25,"y":16,"parts":{"head":1,"addon":3,"body":2,"legs":2,"wings":-1,"tail":0},"tint":{"body":"#813EBB","head":"#AF74DC","legs":"#7E40B5","tail":"#6B3091","wings":"#A4E56C","addon":"#F18EDD"},"hp":3,"scale":1.3,"speed":60,"sight":119,"moves":{"light":{"kind":"melee","name":"peck","damage":1,"effect":"glint","color":"#F18EDD","sound":"light2","reach":34.84,"windup":0.28,"cooldown":0.77},"medium":{"kind":"dash","name":"charge","damage":1,"effect":"spark","color":"#F18EDD","sound":"medium2","windup":0.68,"cooldown":2.79,"speed":313.21,"time":0.45},"heavy":{"kind":"nova","name":"bloom","damage":1,"effect":"glint","color":"#F18EDD","sound":"heavy2","windup":1.08,"cooldown":3.78,"speed":123.66,"count":7}}},{"id":2,"name":"Mosseye","x":31,"y":38,"parts":{"head":2,"addon":1,"body":2,"legs":2,"wings":-1,"tail":-1},"tint":{"body":"#5BB6D7","head":"#6AADC8","legs":"#348CAD","tail":"#317190","wings":"#5272DA","addon":"#EB7E56"},"hp":2,"scale":0.97,"speed":55,"sight":99,"moves":{"light":{"kind":"dash","name":"lunge","damage":1,"effect":"frost","color":"#EB7E56","sound":"light1","windup":0.26,"cooldown":1.47,"speed":285.25,"time":0.26},"medium":{"kind":"shot","name":"shard","damage":1,"effect":"spark","color":"#EB7E56","sound":"medium2","windup":0.49,"cooldown":2.19,"speed":207.3,"range":173.97},"heavy":{"kind":"nova","name":"burst","damage":1,"effect":"spark","color":"#EB7E56","sound":"heavy1","windup":1,"cooldown":3.92,"speed":131.78,"count":7}}}]};

function sound(ctx, name) {
  try { ctx.client.playSound('onedaydungeon:' + name); } catch (e) { }
}

function cell(L, x, y) {
  var row = L.tiles[y];
  return row ? (row.charAt(x) || '#') : '#';
}

function setIndex(L, x, y) {
  var row = L.sets[y];
  var i = row ? SETS.indexOf(row.charAt(x)) : 0;
  return i < 0 ? 0 : i;
}

function solid(L, x, y) {
  var ch = cell(L, x, y);
  if (G && G.pits && G.pits[x + y * L.cols]) return true;
  if (ch === 'G') return !!(G && G.key);
  if (ch === 'g') return !(G && G.key);
  return ch === '#' || ch === 'o';
}

function kind(L, x, y) {
  if (cell(L, x, y) !== '#') return 'f';
  return cell(L, x, y + 1) !== '#' && y + 1 < L.rows ? 'x' : 't';
}

function paint(ctx, L) {
  var ui = ctx.ui, x, y, marks = {}, list = L.marks || [];
  for (x = 0; x < list.length; x++) marks[list[x][0] + list[x][1] * L.cols] = list[x][2];
  ui.fillTiles('floor', 0, 0, 64, 48, -1);
  ui.fillTiles('fringe1', 0, 0, 64, 48, -1);
  ui.fillTiles('fringe2', 0, 0, 64, 48, -1);
  ui.fillTiles('objects', 0, 0, 64, 48, -1);
  for (y = 0; y < L.rows; y++) {
    for (x = 0; x < L.cols; x++) {
      var ch = cell(L, x, y), si = setIndex(L, x, y), base = si * 32, k = kind(L, x, y), h = (x * 73 + y * 151) % 10, tile;
      if (k === 't') tile = -1;
      else if (k === 'x') tile = base + 6 + (h < 8 ? 0 : 1);
      else if (ch === 'o' && marks[x + y * L.cols] === undefined) tile = base + 8 + (h % 2);
      else if (ch === ',') tile = base + 10 + (h % 2);
      else if (ch === '~') tile = base + 12;
      else if (Math.abs(x - L.key[0]) <= 4 && Math.abs(y - L.key[1]) <= 3) tile = base + 14;
      else tile = base + (h < 5 ? 0 : h < 8 ? 1 : h < 9 ? 2 : 3);
      ui.setTile('floor', x, y, tile);
      if (k === 'f') {
        var add = k === 't' ? 20 : 16;
        var w = x > 0 && kind(L, x - 1, y) === k ? setIndex(L, x - 1, y) : -1;
        var e = x + 1 < L.cols && kind(L, x + 1, y) === k ? setIndex(L, x + 1, y) : -1;
        var n = y > 0 && kind(L, x, y - 1) === k ? setIndex(L, x, y - 1) : -1;
        var s = y + 1 < L.rows && kind(L, x, y + 1) === k ? setIndex(L, x, y + 1) : -1;
        if (w > si) ui.setTile('fringe1', x, y, w * 32 + add + 3);
        else if (e > si) ui.setTile('fringe1', x, y, e * 32 + add + 1);
        if (n > si) ui.setTile('fringe2', x, y, n * 32 + add);
        else if (s > si) ui.setTile('fringe2', x, y, s * 32 + add + 2);
      }
      if (marks[x + y * L.cols] !== undefined) ui.setTile('objects', x, y, marks[x + y * L.cols]);
      if (ch === 'G' || ch === 'g') { ui.setTile('objects', x, y, ch === 'G' ? 89 : 88); G.gates.push({ x: x, y: y, shuts: ch === 'G' }); }
      if (ch === 'K') ui.setTile('objects', x, y, 192);
      else if (ch === 'E') ui.setTile('objects', x, y, 193);
      else if (ch === '$') ui.setTile('objects', x, y, 195);
      else if (ch === 'S') ui.setTile('objects', x, y, 196);
      else if (ch === '~') G.hazards.push({ x: x, y: y, type: 'bio', base: base + 12, phase: (x + y * 2) % 3 });
      else if (ch === '^') G.hazards.push({ x: x, y: y, type: 'spike', phase: (x + y * 2) % 3 });
      else if (ch === '1' || ch === '2') G.hazards.push({ x: x, y: y, type: 'door', period: +ch, phase: (x * 3 + y * 5) % 12 });
      else if (ch === '%') ui.setTile('objects', x, y, 204);
    }
  }
}

function clock(seconds) {
  var s = Math.max(0, Math.ceil(seconds));
  var m = Math.floor(s / 60), r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

function hud(ctx) {
  var ui = ctx.ui, i;
  for (i = 0; i < HEARTS; i++) {
    ui.setVisible('heart' + i, i < G.maxHp && i < G.hp);
    ui.setVisible('empty' + i, i < G.maxHp && i >= G.hp);
  }
  ui.setOpacity('hud_key', G.key ? 1 : 0.25);
  ui.setText('hud_time', clock(G.time));
  ui.setText('hud_relics', G.relics + ' / ' + (G.level.relics || 0));
  ui.setText('hud_msg', G.msg);
}

function best(ctx) {
  var day = G.level.day, mine = BEST[day] || null, raw = ctx.state.get('best');
  if (raw) {
    try {
      var b = JSON.parse(raw);
      if (b && b.day === day && (!mine || b.score > mine.score)) { mine = b; BEST[day] = b; }
    } catch (e) { }
  }
  return mine;
}

function bestLine(ctx) {
  var b = best(ctx);
  return b ? "Today's best:  " + b.score + '  ·  ' + clock(b.time) + ' left  ·  ' + b.relics + ' relics  ·  ' + b.hp + ' hearts' : 'No escape yet today.';
}

function show(ctx, mode, o) {
  var ui = ctx.ui, i;
  G.mode = mode; G.modeAt = G.ticks;
  ui.setText('ov_title', o.kind === 'title' ? o.title : '');
  ui.setText('ov_won', o.kind === 'won' ? o.title : '');
  ui.setText('ov_lost', o.kind === 'lost' ? o.title : '');
  ui.setText('ov_sub', o.sub || '');
  for (i = 0; i < 4; i++) ui.setText('ov_l' + (i + 1), o.lines[i] || '');
  ui.setText('ov_best', o.best);
  ui.setText('ov_go', o.go);
  for (i = 0; i < OV.length; i++) { ui.setVisible(OV[i], true); ui.bringToFront(OV[i]); }
  ctx.state.set('mode', mode);
}

function hide(ctx) {
  for (var i = 0; i < OV.length; i++) ctx.ui.setVisible(OV[i], false);
  G.mode = 'play'; G.modeAt = G.ticks;
  ctx.state.set('mode', 'play');
}

function titleScreen(ctx) {
  var L = G.level;
  show(ctx, 'title', {
    title: 'ONE DAY DUNGEON', kind: 'title',
    sub: L.name + (L.day && L.day !== 'built-in' ? '  ·  ' + L.day : ''),
    lines: [(L.biomes || []).join('  ·  '), 'Find the key in the dark and carry it back to the door.', 'There is no map. Remember the way.', 'Arrows or WASD to move. Walk into a monster to strike it.'],
    best: bestLine(ctx), go: 'Press a move key to enter'
  });
}

function endScreen(ctx) {
  var L = G.level, total = L.relics || 0;
  if (G.over === 'won') {
    show(ctx, 'end', {
      title: 'YOU ESCAPED', kind: 'won', sub: L.name,
      lines: ['Time left  ' + clock(G.time) + '   x 10   =   ' + Math.ceil(G.time) * 10, 'Relics  ' + G.relics + ' of ' + total + '   x 150   =   ' + G.relics * 150, 'Hearts  ' + G.hp + '   x 50   =   ' + G.hp * 50, 'Score  ' + G.score + '   in ' + G.turn + ' moves'],
      best: G.fresh ? 'A new best for today.' : bestLine(ctx), go: 'Press a move key to play again'
    });
    return;
  }
  show(ctx, 'end', {
    title: G.over === 'time' ? 'THE DOOR SEALED' : 'YOU FELL IN THE DARK', kind: 'lost', sub: L.name,
    lines: [G.over === 'time' ? 'Time ran out.' : (G.cause || ''), G.key ? 'You had the key and were on the way back.' : 'You never reached the key.', G.relics + ' of ' + total + ' relics  ·  ' + G.turn + ' moves  ·  ' + clock(G.time) + ' left', ''],
    best: bestLine(ctx), go: 'Press a move key to try again'
  });
}

function say(ctx, text) {
  G.msg = text;
  ctx.ui.setText('hud_msg', text);
}

function lamp(ctx) {
  var k = G.light / 5;
  G.dw = Math.round(1024 * k); G.dh = Math.round(768 * k);
  ctx.ui.setSize('dark', G.dw, G.dh);
}

function status(ctx) {
  var list = [], i;
  for (i = 0; i < G.monsters.length; i++) list.push([G.monsters[i].x, G.monsters[i].y, G.monsters[i].hp]);
  var H = G.hunter;
  ctx.state.set('status', JSON.stringify({ mode: G.mode, x: G.x, y: G.y, turn: G.turn, hp: G.hp, key: G.key, over: G.over, time: Math.ceil(G.time), relics: G.relics, hunter: H && H.out ? [H.x, H.y, H.stun] : null, monsters: list }));
}

function reachAll() {
  var L = G.level, total = L.cols * L.rows, d = [], i;
  for (i = 0; i < total; i++) d[i] = -1;
  var queue = [G.x + G.y * L.cols], at = 0;
  d[queue[0]] = 0;
  while (at < queue.length) {
    var c = queue[at++], cx = c % L.cols, cy = (c - cx) / L.cols;
    for (i = 0; i < 4; i++) {
      var nx = cx + (i === 0 ? 1 : i === 1 ? -1 : 0), ny = cy + (i === 2 ? 1 : i === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= L.cols || ny >= L.rows) continue;
      var n = nx + ny * L.cols;
      if (d[n] >= 0 || solid(L, nx, ny) || cell(L, nx, ny) === 'E') continue;
      d[n] = d[c] + 1;
      queue.push(n);
    }
  }
  return d;
}

function hunterAct(ctx) {
  var H = G.hunter, L = G.level;
  if (!H || G.over) return;
  if (!H.out) {
    H.wait -= 1;
    if (H.wait > 0 || (G.x === L.key[0] && G.y === L.key[1])) return;
    H.out = true; H.x = L.key[0]; H.y = L.key[1];
    H.px = H.x * TS - 16; H.py = H.y * TS - 38;
    ctx.ui.setPosition('hunter', H.px, H.py);
    ctx.ui.setVisible('hunter', true);
    ctx.ui.bringToFront('hunter');
    top(ctx);
    ctx.ui.burst('smoke', H.x * TS + 16, H.y * TS + 8);
    sound(ctx, 'heavy');
    say(ctx, H.name + ' rose where the key lay. It is coming for you.');
    return;
  }
  if (H.stun > 0) { H.stun -= 1; return; }
  var far = Math.abs(G.x - H.x) + Math.abs(G.y - H.y);
  if (far === 1) {
    H.stun = 3;
    hurt(ctx, 1, H.name + ' caught you.');
    return;
  }
  H.energy += H.pace;
  if (H.energy < 1) return;
  H.energy -= 1;
  var d = reachAll(), here = d[H.x + H.y * L.cols];
  if (here === undefined || here < 0) return;
  var near = [[H.x + 1, H.y], [H.x - 1, H.y], [H.x, H.y + 1], [H.x, H.y - 1]], best = null, least = here;
  for (var i = 0; i < 4; i++) {
    var v = d[near[i][0] + near[i][1] * L.cols];
    if (v === undefined || v < 1 || v >= least) continue;
    least = v; best = near[i];
  }
  if (best) { H.x = best[0]; H.y = best[1]; }
}

function top(ctx) {
  var ui = ctx.ui, i;
  ui.bringToFront('dark');
  ui.bringToFront('hud_top');
  ui.bringToFront('hud_bottom');
  for (i = 0; i < HEARTS; i++) { ui.bringToFront('empty' + i); ui.bringToFront('heart' + i); }
  var rest = ['hud_key', 'hud_gem', 'hud_relics', 'hud_clock', 'hud_time', 'hud_title', 'hud_msg'];
  for (i = 0; i < rest.length; i++) ui.bringToFront(rest[i]);
  for (i = 0; i < OV.length; i++) ui.bringToFront(OV[i]);
}

function clearMarks(ctx, m) {
  for (var i = 0; i < m.marks.length; i++) ctx.ui.despawn(m.marks[i]);
  m.marks = [];
}

function build(ctx, L, again) {
  var ui = ctx.ui, i, s;
  if (G) {
    for (i = 0; i < G.monsters.length; i++) { clearMarks(ctx, G.monsters[i]); ui.despawn(G.monsters[i].root); }
    for (i = 0; i < G.shots.length; i++) ui.despawn(G.shots[i].id);
  }
  G = { level: L, x: L.start[0], y: L.start[1], face: 'down', frame: 0, hp: L.hearts || 5, maxHp: Math.min(HEARTS, L.hearts || 5), turn: 0, key: false, relics: 0, time: L.time || 240, started: false, over: '', msg: 'Find the key in the dark and bring it back to the door.', hazards: [], pits: {}, gates: [], hunter: null, light: L.light || 4, safe: null, monsters: [], shots: [], hold: 0, flash: 0, dist: [], ticks: 0, mode: 'play', modeAt: 0, cause: '', score: 0, fresh: false };
  G.px = G.x * TS; G.py = G.y * TS - 20;
  paint(ctx, L);
  var list = L.monsters || [];
  for (i = 0; i < list.length; i++) {
    var d = list[i];
    var root = ui.spawn('monster', d.x * TS - 16, d.y * TS - 38, {});
    for (s = 0; s < SLOTS.length; s++) {
      var slot = SLOTS[s], id = root + '_p_' + slot;
      var v = d.parts && d.parts[slot] !== undefined ? d.parts[slot] : 0;
      if (v < 0) ui.setVisible(id, false);
      else { ui.setVisible(id, true); ui.play(id, 'v' + v); }
      if (d.tint && d.tint[slot]) ui.setTint(id, d.tint[slot]);
      if (d.scale && d.scale !== 1) ui.setScale(id, d.scale);
    }
    G.monsters.push({ root: root, d: d, name: d.name || 'Monster', x: d.x, y: d.y, px: d.x * TS - 16, py: d.y * TS - 38, hp: d.hp || 2, awake: false, energy: 0, cd: { light: 0, medium: 1, heavy: 2 }, pending: null, marks: [], flash: 0 });
  }
  lamp(ctx);
  ui.setVisible('hunter', false);
  ctx.state.set('phase', 'find');
  ctx.state.set('day', L.day);
  ui.setText('hud_title', L.name + '  ·  ' + L.day);
  ui.bringToFront('hero');
  top(ctx);
  ui.clearTint('hero');
  ui.play('hero', 'down0');
  hazards(ctx);
  follow(ctx, true);
  hud(ctx);
  if (again) { hide(ctx); G.hold = 8; } else titleScreen(ctx);
  status(ctx);
}

function load(ctx, raw) {
  lastRaw = raw;
  var L;
  try { L = JSON.parse(raw); } catch (e) { ctx.ui.setText('hud_msg', 'The level data could not be read.'); return; }
  if (!L || !L.tiles || !L.tiles.length || !L.start) { ctx.ui.setText('hud_msg', 'The level data is not a dungeon.'); return; }
  L.rows = L.tiles.length; L.cols = L.tiles[0].length;
  build(ctx, L);
}

function onOpen(ctx) {
  G = null;
  var given = ctx.state.get('level');
  load(ctx, given ? given : JSON.stringify(DEFAULT));
}

function follow(ctx, snap) {
  var ui = ctx.ui, i;
  var tx = G.x * TS, ty = G.y * TS - 20;
  G.px = snap ? tx : G.px + (tx - G.px) * 0.5; G.py = snap ? ty : G.py + (ty - G.py) * 0.5;
  if (Math.abs(tx - G.px) < 0.6) G.px = tx;
  if (Math.abs(ty - G.py) < 0.6) G.py = ty;
  ui.setPosition('hero', Math.round(G.px), Math.round(G.py));
  var cx = G.px + 16, cy = G.py + 36;
  ui.setPosition('cam', Math.round(cx - VW / 2), Math.round(cy - VH / 2));
  ui.setPosition('dark', Math.round(cx - G.dw / 2), Math.round(cy - G.dh / 2));
  for (i = 0; i < G.monsters.length; i++) {
    var m = G.monsters[i], mx = m.x * TS - 16, my = m.y * TS - 38;
    if (m.px === mx && m.py === my) continue;
    m.px = snap ? mx : m.px + (mx - m.px) * 0.5; m.py = snap ? my : m.py + (my - m.py) * 0.5;
    if (Math.abs(mx - m.px) < 0.6) m.px = mx;
    if (Math.abs(my - m.py) < 0.6) m.py = my;
    ui.setPosition(m.root, Math.round(m.px), Math.round(m.py));
  }
  var H = G.hunter;
  if (H && H.out) {
    var hx = H.x * TS - 16, hy = H.y * TS - 38;
    H.px = snap ? hx : H.px + (hx - H.px) * 0.5; H.py = snap ? hy : H.py + (hy - H.py) * 0.5;
    ui.setPosition('hunter', Math.round(H.px), Math.round(H.py));
    if (G.ticks % 12 === 0) ui.play('hunter', G.ticks % 24 === 0 ? 'a' : 'b');
  }
  for (i = 0; i < G.shots.length; i++) {
    var p = G.shots[i], sx = p.x * TS, sy = p.y * TS;
    p.px = snap ? sx : p.px + (sx - p.px) * 0.5; p.py = snap ? sy : p.py + (sy - p.py) * 0.5;
    ui.setPosition(p.id, Math.round(p.px), Math.round(p.py));
  }
}

function active(h) {
  if (h.type === 'door') return (G.turn + h.phase) % (h.period + 2) < h.period;
  return (G.turn + h.phase) % 3 === 0;
}

function hazards(ctx) {
  for (var i = 0; i < G.hazards.length; i++) {
    var h = G.hazards[i], on = active(h);
    var soon = (G.turn + h.phase) % 3 === 2;
    if (h.type === 'bio') { ctx.ui.setTile('floor', h.x, h.y, h.base + (on ? 1 : 0)); ctx.ui.setTile('objects', h.x, h.y, soon ? 24 : -1); }
    else if (h.type === 'spike') ctx.ui.setTile('objects', h.x, h.y, on ? 201 : soon ? 207 : 200);
    else ctx.ui.setTile('objects', h.x, h.y, on ? 203 : (G.turn + h.phase) % (h.period + 2) === h.period + 1 ? 206 : 202);
  }
}

function hurt(ctx, amount, why) {
  if (G.over) return;
  G.hp -= amount;
  G.cause = why;
  G.flash = 8;
  ctx.ui.setTint('hero', '#FF5050');
  ctx.ui.burst('hit', G.x * TS + 16, G.y * TS + 8);
  sound(ctx, 'hurt');
  say(ctx, why);
  if (G.hp <= 0) { G.hp = 0; G.over = 'dead'; sound(ctx, 'lose'); say(ctx, why + ' You fell in the dark.'); }
}

function monsterAt(x, y) {
  for (var i = 0; i < G.monsters.length; i++) if (G.monsters[i].x === x && G.monsters[i].y === y) return G.monsters[i];
  return null;
}

function strike(ctx, m) {
  m.hp -= 1;
  m.flash = 5;
  m.awake = true;
  ctx.ui.burst('hit', m.x * TS + 16, m.y * TS + 4);
  sound(ctx, 'slash');
  if (m.hp > 0) { say(ctx, 'You hit ' + m.name + '.'); return; }
  clearMarks(ctx, m);
  ctx.ui.burst('die', m.x * TS + 16, m.y * TS + 4);
  ctx.ui.despawn(m.root);
  sound(ctx, 'die');
  say(ctx, m.name + ' is gone.');
  var kept = [];
  for (var i = 0; i < G.monsters.length; i++) if (G.monsters[i] !== m) kept.push(G.monsters[i]);
  G.monsters = kept;
}

function distances() {
  var L = G.level, total = L.cols * L.rows, d = [], i;
  for (i = 0; i < total; i++) d[i] = -1;
  var queue = [G.x + G.y * L.cols], at = 0;
  d[queue[0]] = 0;
  while (at < queue.length) {
    var c = queue[at++], cx = c % L.cols, cy = (c - cx) / L.cols, dc = d[c];
    if (dc >= 14) continue;
    var near = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
    for (i = 0; i < 4; i++) {
      var nx = near[i][0], ny = near[i][1];
      if (nx < 0 || ny < 0 || nx >= L.cols || ny >= L.rows || solid(L, nx, ny) || cell(L, nx, ny) === 'E') continue;
      var n = nx + ny * L.cols;
      if (d[n] < 0) { d[n] = dc + 1; queue.push(n); }
    }
  }
  G.dist = d;
}

function clearLine(x, y, dx, dy, steps) {
  var out = [];
  for (var i = 1; i <= steps; i++) {
    var tx = x + dx * i, ty = y + dy * i;
    if (solid(G.level, tx, ty) || cell(G.level, tx, ty) === 'E') break;
    out.push([tx, ty]);
  }
  return out;
}

function mark(ctx, m, tiles, weight) {
  for (var i = 0; i < tiles.length; i++) {
    var id = ctx.ui.spawn('warn', tiles[i][0] * TS, tiles[i][1] * TS, {});
    ctx.ui.setTint(id, WARN[weight]);
    m.marks.push(id);
  }
  top(ctx);
}

function inTiles(tiles, x, y) {
  for (var i = 0; i < tiles.length; i++) if (tiles[i][0] === x && tiles[i][1] === y) return true;
  return false;
}

function shoot(ctx, m, dx, dy, move, range) {
  var id = ctx.ui.spawn('shot', m.x * TS, m.y * TS, {});
  ctx.ui.setTint(id, move.color || '#FFB52E');
  G.shots.push({ id: id, x: m.x, y: m.y, px: m.x * TS, py: m.y * TS, dx: dx, dy: dy, left: range, damage: move.damage || 1, name: m.name, move: move });
  top(ctx);
}

function resolve(ctx, m) {
  var p = m.pending, move = p.move, i;
  clearMarks(ctx, m);
  m.pending = null;
  m.cd[p.weight] = Math.max(1, Math.round((move.cooldown || 2) * 2.4));
  ctx.ui.burst(move.effect || 'spark', m.x * TS + 16, m.y * TS + 8);
  sound(ctx, p.weight);
  if (move.kind === 'melee' || move.kind === 'slam') {
    if (inTiles(p.tiles, G.x, G.y)) hurt(ctx, move.damage || 1, m.name + "'s " + move.name + ' hit you.');
    if (move.kind === 'slam') for (i = 0; i < p.tiles.length; i += 3) ctx.ui.burst(move.effect || 'dust', p.tiles[i][0] * TS + 16, p.tiles[i][1] * TS + 16);
  } else if (move.kind === 'dash') {
    for (i = 0; i < p.tiles.length; i++) {
      var t = p.tiles[i];
      if (t[0] === G.x && t[1] === G.y) { hurt(ctx, move.damage || 1, m.name + "'s " + move.name + ' ran you down.'); break; }
      if (monsterAt(t[0], t[1])) break;
      m.x = t[0]; m.y = t[1];
    }
  } else if (move.kind === 'shot') {
    shoot(ctx, m, p.dx, p.dy, move, Math.max(3, Math.round((move.range || 160) / TS)));
  } else if (move.kind === 'nova') {
    var dirs = (move.count || 6) >= 8 ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (i = 0; i < dirs.length; i++) shoot(ctx, m, dirs[i][0], dirs[i][1], move, 4);
  }
}

function plan(ctx, m) {
  var dx = G.x - m.x, dy = G.y - m.y, adx = Math.abs(dx), ady = Math.abs(dy), far = adx + ady;
  var aligned = (dx === 0 || dy === 0) && far > 0;
  var sx = dx === 0 ? 0 : dx > 0 ? 1 : -1, sy = dy === 0 ? 0 : dy > 0 ? 1 : -1;
  var order = ['heavy', 'medium', 'light'];
  for (var o = 0; o < 3; o++) {
    var weight = order[o], move = m.d.moves && m.d.moves[weight];
    if (!move || m.cd[weight] > 0) continue;
    var tiles = null, turns = weight === 'heavy' ? 2 : 1, x, y;
    if (move.kind === 'melee' && far === 1) tiles = [[G.x, G.y]];
    else if (move.kind === 'slam') {
      var r = (move.radius || 60) > 66 ? 2 : 1;
      if (Math.max(adx, ady) <= r) {
        tiles = [];
        for (y = -r; y <= r; y++) for (x = -r; x <= r; x++) if ((x || y) && !solid(G.level, m.x + x, m.y + y)) tiles.push([m.x + x, m.y + y]);
      }
    } else if (move.kind === 'dash' && aligned) {
      var reach = weight === 'light' ? 2 : 4;
      var line = clearLine(m.x, m.y, sx, sy, reach);
      if (far <= reach && line.length >= far) tiles = line;
    } else if (move.kind === 'shot' && aligned) {
      var range = Math.max(3, Math.round((move.range || 160) / TS));
      var path = clearLine(m.x, m.y, sx, sy, range);
      if (far <= range && path.length >= far) tiles = path;
    } else if (move.kind === 'nova' && far <= 4) {
      tiles = [];
      var dirs = (move.count || 6) >= 8 ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < dirs.length; d++) tiles = tiles.concat(clearLine(m.x, m.y, dirs[d][0], dirs[d][1], 4));
    }
    if (tiles && tiles.length) {
      m.pending = { move: move, weight: weight, turns: turns, tiles: tiles, dx: sx, dy: sy };
      mark(ctx, m, tiles, weight);
      sound(ctx, 'warn');
      return true;
    }
  }
  return false;
}

function walk(m) {
  var L = G.level, here = G.dist[m.x + m.y * L.cols];
  if (here < 0) return;
  var near = [[m.x + 1, m.y], [m.x - 1, m.y], [m.x, m.y + 1], [m.x, m.y - 1]], best = null, least = here;
  for (var i = 0; i < 4; i++) {
    var nx = near[i][0], ny = near[i][1], d = G.dist[nx + ny * L.cols];
    if (d === undefined || d < 0 || d >= least) continue;
    if ((nx === G.x && ny === G.y) || monsterAt(nx, ny)) continue;
    least = d; best = near[i];
  }
  if (best) { m.x = best[0]; m.y = best[1]; }
}

function monstersAct(ctx) {
  var sight, i, list = G.monsters.slice();
  for (i = 0; i < list.length; i++) {
    var m = list[i];
    if (G.over) return;
    var w;
    for (w in m.cd) if (m.cd[w] > 0) m.cd[w] -= 1;
    if (m.pending) {
      m.pending.turns -= 1;
      if (m.pending.turns <= 0) resolve(ctx, m);
      continue;
    }
    var far = Math.abs(G.x - m.x) + Math.abs(G.y - m.y);
    sight = Math.max(3, Math.round((m.d.sight || 150) / TS));
    if (!m.awake) {
      var d = G.dist[m.x + m.y * G.level.cols];
      if (far <= sight && d >= 0 && d <= sight + 2) { m.awake = true; if (far <= 5) say(ctx, m.name + ' noticed you.'); }
      else continue;
    }
    if (far > 8) { m.awake = false; continue; }
    if (plan(ctx, m)) continue;
    m.energy += (m.d.speed || 70) / 88 + (G.key ? 0.15 : 0);
    if (m.energy >= 1) { m.energy -= 1; walk(m); }
  }
}

function shotsMove(ctx) {
  var kept = [];
  for (var i = 0; i < G.shots.length; i++) {
    var p = G.shots[i], gone = false;
    for (var s = 0; s < 2 && !gone; s++) {
      var nx = p.x + p.dx, ny = p.y + p.dy;
      if (solid(G.level, nx, ny) || cell(G.level, nx, ny) === 'E' || p.left <= 0) { gone = true; break; }
      p.x = nx; p.y = ny; p.left -= 1;
      if (p.x === G.x && p.y === G.y) { hurt(ctx, p.damage, p.name + "'s " + p.move.name + ' struck you.'); gone = true; }
    }
    if (gone) { ctx.ui.burst(p.move.effect || 'spark', p.x * TS + 16, p.y * TS + 16); ctx.ui.despawn(p.id); }
    else kept.push(p);
  }
  G.shots = kept;
}

function endTurn(ctx) {
  G.turn += 1;
  G.started = true;
  distances();
  shotsMove(ctx);
  monstersAct(ctx);
  hunterAct(ctx);
  hazards(ctx);
  for (var i = 0; i < G.hazards.length; i++) {
    var h = G.hazards[i];
    if (h.x !== G.x || h.y !== G.y || !active(h)) continue;
    if (h.type === 'door') {
      hurt(ctx, 1, 'A trap door dropped you. You climbed back out.');
      if (G.safe) { G.x = G.safe[0]; G.y = G.safe[1]; }
    } else hurt(ctx, 1, h.type === 'spike' ? 'Spikes.' : 'The floor bit back.');
  }
  hud(ctx);
  status(ctx);
}

function step(ctx, name) {
  if (!G || G.over) return;
  var L = G.level;
  if (name === 'wait') { endTurn(ctx); return; }
  var d = DIRS[name];
  if (!d) return;
  G.face = name;
  G.frame = 1 - G.frame;
  ctx.ui.play('hero', name + G.frame);
  var nx = G.x + d[0], ny = G.y + d[1];
  var m = monsterAt(nx, ny);
  if (m) { strike(ctx, m); endTurn(ctx); return; }
  var H = G.hunter;
  if (H && H.out && H.x === nx && H.y === ny) {
    H.stun = 3;
    ctx.ui.burst('hit', nx * TS + 16, ny * TS + 4);
    sound(ctx, 'slash');
    say(ctx, 'You drove ' + H.name + ' back for a moment. It cannot be killed.');
    endTurn(ctx);
    return;
  }
  var ch = cell(L, nx, ny);
  if (solid(L, nx, ny)) { if (G.pits[nx + ny * L.cols]) say(ctx, 'The floor is gone here.'); return; }
  if (ch === 'E') {
    if (!G.key) { say(ctx, 'The door is locked. The key is somewhere in the dark.'); return; }
    G.over = 'won';
    G.x = nx; G.y = ny;
    var score = Math.ceil(G.time) * 10 + G.relics * 150 + G.hp * 50, was = best(ctx);
    var got = { day: L.day, won: true, score: score, time: Math.ceil(G.time), relics: G.relics, hp: G.hp, turns: G.turn };
    G.score = score;
    G.fresh = !was || score > was.score;
    if (G.fresh) BEST[L.day] = got;
    sound(ctx, 'win');
    say(ctx, 'You escaped with ' + clock(G.time) + ' left and ' + G.relics + ' relics. Score ' + score + '.');
    status(ctx);
    ctx.state.set('result', JSON.stringify(got));
    return;
  }
  var ox = G.x, oy = G.y;
  G.safe = [ox, oy];
  G.x = nx; G.y = ny;
  if (G.msg && !G.keepMsg) say(ctx, '');
  if (cell(L, ox, oy) === '%') {
    G.pits[ox + oy * L.cols] = true;
    ctx.ui.setTile('objects', ox, oy, 205);
    ctx.ui.burst('dust', ox * TS + 16, oy * TS + 16);
    sound(ctx, 'light');
    say(ctx, 'The floor fell away behind you.');
  }
  var tile = ctx.ui.getTile('objects', nx, ny);
  if (tile === 192) {
    G.key = true;
    ctx.ui.setTile('objects', nx, ny, -1);
    ctx.ui.setTile('objects', L.exit[0], L.exit[1], 194);
    ctx.ui.burst('pick', nx * TS + 16, ny * TS + 16);
    sound(ctx, 'key');
    for (var g = 0; g < G.gates.length; g++) ctx.ui.setTile('objects', G.gates[g].x, G.gates[g].y, G.gates[g].shuts ? 88 : 89);
    var hd = L.hunter || { name: 'The Warden', pace: 0.66, delay: 6 };
    G.hunter = { name: hd.name, pace: hd.pace, wait: hd.delay, out: false, stun: 0, energy: 0, x: 0, y: 0, px: 0, py: 0 };
    ctx.state.set('phase', 'escape');
    say(ctx, 'You have the key. Gates grind somewhere in the dark. Get back to the door.');
  } else if (tile === 195) {
    G.relics += 1;
    ctx.ui.setTile('objects', nx, ny, -1);
    ctx.ui.burst('pick', nx * TS + 16, ny * TS + 16);
    sound(ctx, 'pick');
    var gift = L.relic || { time: 15, light: 0.5 };
    G.time += gift.time;
    G.light += gift.light;
    lamp(ctx);
    say(ctx, 'A relic. ' + gift.time + ' more seconds, and your light grows.');
  }
  for (var i = 0; i < G.shots.length; i++) {
    var p = G.shots[i];
    if (p.x === G.x && p.y === G.y) { hurt(ctx, p.damage, 'You walked into ' + p.name + "'s " + p.move.name + '.'); p.left = 0; }
  }
  endTurn(ctx);
}

function onInput(ctx) {
  if (!G) return;
  if (G.mode !== 'play') {
    if (G.ticks - G.modeAt < 12) return;
    if (G.mode === 'title') { hide(ctx); G.hold = 8; status(ctx); }
    else {
      var next = ctx.state.get('level');
      if (next && next !== lastRaw) load(ctx, next); else build(ctx, G.level, true);
    }
    return;
  }
  if (G.over) return;
  G.hold = 5;
  step(ctx, ctx.value);
}

function onTick(ctx) {
  var raw = ctx.state.get('level');
  var fresh = raw && raw !== lastRaw;
  if (fresh && (!G || G.mode === 'title' || (G.mode === 'play' && !G.started && !G.over))) { load(ctx, raw); fresh = false; }
  if (!G) return;
  var go = ctx.state.get('goto');
  if (go) {
    ctx.state.set('goto', '');
    var at = String(go).split(',');
    if (at.length === 2 && !solid(G.level, +at[0], +at[1])) { G.x = +at[0]; G.y = +at[1]; follow(ctx, true); distances(); }
  }
  G.ticks += 1;
  if (G.over && !G.overAt) G.overAt = G.ticks;
  if (!G.over) G.overAt = 0;
  if (G.started && !G.over) {
    var now = Date.now();
    G.time -= G.last && !ctx.state.get('notime') ? Math.min(0.25, (now - G.last) / 1000) : 0;
    G.last = now;
    if (G.time <= 0) { G.time = 0; G.over = 'time'; sound(ctx, 'lose'); say(ctx, 'Time ran out and the door sealed.'); hud(ctx); }
    else if (G.ticks % 6 === 0) ctx.ui.setText('hud_time', clock(G.time));
  }
  if (!G.started || G.over) G.last = 0;
  if (G.flash > 0) { G.flash -= 1; if (G.flash === 0) ctx.ui.clearTint('hero'); }
  if (G.mode !== 'play') {
    ctx.ui.setOpacity('ov_go', G.ticks % 30 < 20 ? 1 : 0.35);
    if (G.mode === 'end' && fresh && G.ticks % 15 === 0) ctx.ui.setText('ov_go', 'A new dungeon has arrived. Press a move key to enter it');
    if (G.mode === 'title' && G.ticks % 15 === 0) ctx.ui.setText('ov_best', bestLine(ctx));
  } else if (G.over && G.ticks - G.overAt > 24) { endScreen(ctx); status(ctx); }
  if (!G.over && G.mode === 'play') {
    if (G.hold > 0) G.hold -= 1;
    else {
      for (var i = 0; i < 4; i++) {
        if (ctx.input.isDown(NAMES[i])) { G.hold = 3; step(ctx, NAMES[i]); break; }
      }
    }
  }
  follow(ctx, false);
}
