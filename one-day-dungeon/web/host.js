// host.js: connect your Wysicraft screens to your own code. Edit freely; re-exporting keeps this file.
// Every hook is optional. "info" has { screen, element, event, value, state, app }, and "app" (also
// window.Wysicraft.app once started) can change the UI: open(id), close(), setText(id, text),
// setValue(id, value), setVisible(id, bool), setEnabled(id, bool), getVariable(name), setVariable(name, value),
// message(text) and fire(elementId, eventName, value).
window.wysicraftHost = {
  // A Server "command" action, or ctx.server.runCommand(...) in a server script.
  onCommand(command, info) { console.log('Command:', command, info); },
  // A Server "server_function" action.
  onServerFunction(name, value, info) { console.log('Server function:', name, value, info); },
  // Any other server action Minecraft would handle (for example player_inventory).
  onServerAction(action, info) { console.log('Server action:', action, info); },
  // "play_sound" actions. Return nothing; play your own audio here if you like.
  onSound(sound) { },
  // Messages from "message" actions and ctx.message(). Return false to hide the built-in message line.
  onMessage(text) { },  // A close_ui action or ctx.ui.close(). Without this hook the page shows "Screen closed. Click to open it again."
  // onClose(screen) { },  // Escape closes the screen, as in Minecraft.
  closeOnEscape: false,
  // Player details that server scripts see through ctx.player.
  player: { name: 'Player', uuid: '00000000-0000-0000-0000-000000000000', position: { x: 0, y: 0, z: 0, dimension: 'app' }, inventory: [], permission: 0 },
  // Force a GUI scale (1, 2, 3…). 0 fits the game to the page.
  guiScale: 0,
  // Saved games (ctx.save) are kept in this browser's storage under the game's ID. To keep them somewhere else, give
  // load(gameId), returning the saved text or null, and store(gameId, text):
  // save: { load(id) { return localStorage.getItem('my-site:' + id); }, store(id, text) { localStorage.setItem('my-site:' + id, text); } },
  // Text font (Minecraft's font isn't included).
  fontFamily: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
};

(function () {
  var source = 'level.json';
  var last = '';
  var level = null, days = {}, playing = '';
  var audio = null, master = null, timer = null, nextAt = 0, stepAt = 0, muted = false;

  function give(text) {
    var app = window.Wysicraft && window.Wysicraft.app;
    if (!app) return setTimeout(function () { give(text); }, 100);
    app.setVariable('level', text);
    try { app.setVariable('best', localStorage.getItem('one-day-dungeon:best:' + JSON.parse(text).day) || ''); } catch (error) { }
  }

  function load() {
    fetch(source + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (found) { if (!found.ok) throw new Error('status ' + found.status); return found.text(); })
      .then(function (text) {
        var parsed = JSON.parse(text);
        if (text === last) return;
        last = text;
        level = parsed;
        days[parsed.day] = parsed;
        give(text);
      })
      .catch(function (error) { console.log('One Day Dungeon: the level could not be loaded, so the built-in one stays.', error); });
  }

  function hertz(note) { return 440 * Math.pow(2, (note - 69) / 12); }

  function tone(note, wave, when, length, volume) {
    var osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(hertz(note), when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(volume, when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(gain); gain.connect(master);
    osc.start(when); osc.stop(when + length + 0.02);
  }

  function noise(when, length, volume, high) {
    var frames = Math.floor(audio.sampleRate * length), buffer = audio.createBuffer(1, frames, audio.sampleRate), data = buffer.getChannelData(0);
    for (var i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    var from = audio.createBufferSource(), gain = audio.createGain(), filter = audio.createBiquadFilter();
    from.buffer = buffer;
    filter.type = high ? 'highpass' : 'bandpass';
    filter.frequency.value = high ? 6000 : 1800;
    gain.gain.value = volume;
    from.connect(filter); filter.connect(gain); gain.connect(master);
    from.start(when);
  }

  function kick(when) {
    var osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, when);
    osc.frequency.exponentialRampToValueAtTime(45, when + 0.12);
    gain.gain.setValueAtTime(0.5, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
    osc.connect(gain); gain.connect(master);
    osc.start(when); osc.stop(when + 0.18);
  }

  function schedule() {
    var app = window.Wysicraft && window.Wysicraft.app, day = app ? app.getVariable('day') : '';
    var now = days[day] || level, song = now && now.music;
    if (!audio || !song || !song.lead) return;
    if (now.day !== playing) { playing = now.day; restart(); }
    var fast = app && app.getVariable('phase') === 'escape' ? 1.25 : 1;
    var each = 60 / ((song.bpm || 110) * fast) / 4, total = song.lead.length;
    while (nextAt < audio.currentTime + 0.25) {
      var i = stepAt % total, wave = song.wave || {};
      if (song.lead[i]) tone(song.lead[i], wave.lead || 'square', nextAt, each * 1.9, 0.09);
      if (song.arp && song.arp[i]) tone(song.arp[i], wave.arp || 'square', nextAt, each * 0.9, 0.035);
      if (song.bass && song.bass[i]) tone(song.bass[i], wave.bass || 'triangle', nextAt, each * 3.4, 0.16);
      var hit = song.drums ? song.drums.charAt(i) : '.';
      if (hit === 'k') kick(nextAt);
      else if (hit === 's') noise(nextAt, 0.12, 0.16, false);
      else if (hit === 'h') noise(nextAt, 0.04, 0.05, true);
      nextAt += each;
      stepAt += 1;
    }
  }

  function restart() {
    stepAt = 0;
    nextAt = audio.currentTime + 0.1;
  }

  function begin() {
    if (audio) { if (audio.state === 'suspended') audio.resume(); return; }
    var Maker = window.AudioContext || window.webkitAudioContext;
    if (!Maker) return;
    audio = new Maker();
    master = audio.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(audio.destination);
    restart();
    timer = setInterval(schedule, 60);
  }

  function mute(off) {
    muted = off === undefined ? !muted : !!off;
    if (master) master.gain.value = muted ? 0 : 0.6;
    try { localStorage.setItem('one-day-dungeon:muted', muted ? '1' : ''); } catch (error) { }
    return muted;
  }

  function results() {
    var app = window.Wysicraft && window.Wysicraft.app;
    if (!app) return;
    var text = app.getVariable('result');
    if (!text) return;
    try {
      var got = JSON.parse(text), name = 'one-day-dungeon:best:' + got.day, best = JSON.parse(localStorage.getItem(name) || 'null');
      if (!best || got.score > best.score) localStorage.setItem(name, text);
    } catch (error) { }
  }

  try { muted = localStorage.getItem('one-day-dungeon:muted') === '1'; } catch (error) { }
  window.addEventListener('keydown', function (event) {
    begin();
    if (event.key === 'm' || event.key === 'M') mute();
  }, true);
  window.addEventListener('pointerdown', begin, true);
  load();
  setInterval(load, 60000);
  setInterval(results, 2000);
  window.oneDayDungeon = { reload: load, mute: mute, level: function () { return level; } };
})();
