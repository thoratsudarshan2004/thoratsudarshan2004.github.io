/*
 * Background music, made entirely in the browser with the Web Audio API (no audio files, works offline).
 * A calm "lounge" loop: soft pad + bass + plucked arpeggio + a small bell melody over Cmaj7 · Am7 · Fmaj7 · G7.
 * Browsers only allow sound after a tap/click, so it starts on the player's first interaction.
 */

const Music = (() => {
  const KEY = 'global-billionaire-music';
  const BPM = 92;
  const STEP = 60 / BPM / 2; // one eighth note, in seconds
  const LOOKAHEAD = 0.5;
  const TICK_MS = 120;
  const LEVEL = 0.5;

  // One chord per bar (8 eighth-note steps per bar).
  const CHORDS = [
    [48, 52, 55, 59], // Cmaj7
    [45, 48, 52, 55], // Am7
    [41, 45, 48, 52], // Fmaj7
    [43, 47, 50, 53], // G7
  ];
  const ARP = [0, 2, 1, 3, 2, 3, 1, 2];
  const MELODY = [
    [79, 0, 0, 76, 0, 74, 76, 0],
    [76, 0, 0, 72, 0, 74, 76, 0],
    [81, 0, 79, 0, 76, 0, 74, 0],
    [79, 0, 76, 0, 74, 0, 72, 0],
  ];

  let ctx = null;
  let master = null;
  let timer = null;
  let nextTime = 0;
  let step = 0;
  let started = false;
  let on = readPref();
  let onChange = () => {};

  function readPref() {
    try {
      return localStorage.getItem(KEY) !== 'off';
    } catch (err) {
      return true;
    }
  }

  function savePref() {
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch (err) {
      // Storage can be blocked; the music still works, it just won't remember the choice.
    }
  }

  const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* ---------- instruments ---------- */
  function tone(type, midi, when, dur, peak, attack = 0.01) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq(midi);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(peak, when + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(amp).connect(master);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  function pad(chord, when, dur) {
    chord.forEach((m, i) => {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq(m + 12);
      osc.detune.value = (i - 1.5) * 6;
      amp.gain.setValueAtTime(0.0001, when);
      amp.gain.linearRampToValueAtTime(0.035, when + dur * 0.35);
      amp.gain.linearRampToValueAtTime(0.0001, when + dur);
      osc.connect(amp).connect(master);
      osc.start(when);
      osc.stop(when + dur + 0.05);
    });
  }

  function scheduleStep(n, when) {
    const bar = Math.floor(n / 8) % CHORDS.length;
    const i = n % 8;
    const chord = CHORDS[bar];
    if (i === 0) pad(chord, when, STEP * 8.5);
    if (i === 0 || i === 4) tone('sine', chord[0] - 12, when, STEP * 3.6, 0.2, 0.02);
    tone('triangle', chord[ARP[i]] + 12, when, STEP * 1.8, 0.05);
    const lead = MELODY[bar][i];
    if (lead) tone('sine', lead, when, STEP * 3, 0.07, 0.015);
  }

  function pump() {
    // After a long pause (background tab), skip ahead instead of firing a burst of old notes.
    if (nextTime < ctx.currentTime - 1) nextTime = ctx.currentTime + 0.1;
    while (nextTime < ctx.currentTime + LOOKAHEAD) {
      scheduleStep(step, nextTime);
      nextTime += STEP;
      step += 1;
    }
  }

  /* ---------- graph & transport ---------- */
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 3200;
    // soft echo gives the notes some air
    const echo = ctx.createDelay(1);
    const feedback = ctx.createGain();
    const wet = ctx.createGain();
    echo.delayTime.value = STEP * 3;
    feedback.gain.value = 0.32;
    wet.gain.value = 0.28;
    master.connect(warm);
    master.connect(echo);
    echo.connect(feedback).connect(echo);
    echo.connect(wet).connect(warm);
    warm.connect(ctx.destination);
  }

  function play() {
    if (!ctx || timer) return;
    ctx.resume();
    nextTime = ctx.currentTime + 0.15;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(LEVEL, ctx.currentTime + 1.5);
    pump();
    timer = setInterval(pump, TICK_MS);
  }

  function pause() {
    if (!ctx) return;
    clearInterval(timer);
    timer = null;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
  }

  // First tap/click anywhere starts the music (browser rule); taps on the music button itself are ignored here.
  function unlock(e) {
    if (started || (e && e.target && e.target.closest && e.target.closest('#musicBtn'))) return;
    try {
      build();
      started = true;
      if (on) play();
    } catch (err) {
      ctx = null; // no audio support: stay silent, the game keeps working
    }
  }

  function toggle() {
    on = !on;
    savePref();
    if (on) {
      if (!started) unlock();
      else play();
    } else {
      pause();
    }
    onChange(on);
  }

  function init() {
    ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, unlock));
  }

  return {
    init,
    toggle: () => {
      try {
        toggle();
      } catch (err) {
        on = false; // audio unavailable: the game keeps working without it
        onChange(on);
      }
    },
    isOn: () => on,
    onChange: (fn) => { onChange = fn; },
    state: () => ({ on, started, ctx: ctx ? ctx.state : 'none', steps: step }),
  };
})();
