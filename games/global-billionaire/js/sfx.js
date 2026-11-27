/*
 * Sound effects, generated in the browser (no audio files, works offline):
 *   Sfx.swish / rattle / clack – the dice throw, rolling and bounces (driven by the dice animation)
 *   Sfx.step()        – a wooden "tok" each time a player's token lands on the next space
 *   Sfx.land()        – a heavier thud (token jumps, e.g. straight to Jail)
 *   Sfx.click()       – a soft "pop" for every button / tile tap
 *   Sfx.cheer()       – a bright fanfare when a player buys a country
 * They follow the same on/off switch as the music (the Sound button in the top bar).
 * The audio engine is created on the player's first tap or key press (browsers only allow sound after that).
 */

const Sfx = (() => {
  let ctx = null;
  let out = null;
  let noise = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = 0.9;
      // a limiter keeps loud moments (several sounds at once) from distorting
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;
      out.connect(limiter);
      limiter.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch (err) {
      ctx = null; // no audio support: stay silent, the game keeps working
      return false;
    }
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
  }

  function ready() {
    if (typeof Music !== 'undefined' && !Music.isOn()) return false;
    unlock();
    return Boolean(ctx);
  }

  // a short burst of filtered noise = a click / clack
  function tick(when, gain, freq, dur) {
    const src = ctx.createBufferSource();
    const band = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    src.buffer = noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.5;
    band.type = 'bandpass';
    band.frequency.value = freq * (0.85 + Math.random() * 0.3);
    band.Q.value = 1.2;
    amp.gain.setValueAtTime(gain, when);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(band).connect(amp).connect(out);
    src.start(when, Math.random() * 0.5);
    src.stop(when + dur + 0.03);
  }

  // a tone that drops (or rises) in pitch
  function thump(when, gain, from, to, dur, type = 'sine') {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, when);
    osc.frequency.exponentialRampToValueAtTime(to, when + dur);
    amp.gain.setValueAtTime(gain, when);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(amp).connect(out);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }

  // a clean musical note with a soft attack and a ringing decay
  function note(type, hz, when, dur, gain) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(gain, when + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(amp).connect(out);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }

  // Dice sounds are triggered by the dice animation itself, so what you hear always matches what you see:
  //   swish()  - the throw leaves the thrower's hand
  //   rattle() - called every frame while the dice roll: small random hits, more of them (and louder) while they
  //              move fast, fewer as they slow down
  //   clack()  - called at every bounce on the board (heavy on the first bounce, soft on the last)

  // One impact of a hard plastic die on a table: a sharp click, a few quickly fading high "plastic" partials
  // and a soft low knock from the table. vel = strength 0..1, pitch varies a little from die to die.
  function hit(when, vel, pitch = 1) {
    const src = ctx.createBufferSource();
    const hp = ctx.createBiquadFilter();
    const clickAmp = ctx.createGain();
    src.buffer = noise;
    src.playbackRate.value = 0.9 + Math.random() * 0.5;
    hp.type = 'highpass';
    hp.frequency.value = 1800 * pitch;
    clickAmp.gain.setValueAtTime(0.5 * vel, when);
    clickAmp.gain.exponentialRampToValueAtTime(0.0001, when + 0.012);
    src.connect(hp).connect(clickAmp).connect(out);
    src.start(when, Math.random() * 0.8);
    src.stop(when + 0.03);
    [[2300, 1, 0.024], [3500, 0.55, 0.016], [5400, 0.3, 0.01]].forEach(([hz, share, decay]) => {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = hz * pitch * (0.94 + Math.random() * 0.12);
      amp.gain.setValueAtTime(0.32 * share * vel, when);
      amp.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      osc.connect(amp).connect(out);
      osc.start(when);
      osc.stop(when + decay + 0.02);
    });
    thump(when, 0.3 * vel, 230 * pitch, 120, 0.05);
  }

  function swish() {
    if (!ready()) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    const band = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    src.buffer = noise;
    band.type = 'bandpass';
    band.Q.value = 0.9;
    band.frequency.setValueAtTime(500, t);
    band.frequency.exponentialRampToValueAtTime(2200, t + 0.26);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(0.13, t + 0.07);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    src.connect(band).connect(amp).connect(out);
    src.start(t);
    src.stop(t + 0.4);
  }

  let rattleAt = 0;

  function rattle(power = 0.5) {
    if (!ready()) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - (rattleAt || now)) / 1000);
    rattleAt = now;
    // about 28 small hits a second at full speed, fewer and softer as the dice slow down
    if (Math.random() < 28 * power * dt) {
      hit(ctx.currentTime + Math.random() * 0.012, (0.12 + 0.3 * Math.random()) * (0.4 + 0.6 * power), 0.85 + Math.random() * 0.4);
    }
  }

  function clack(power = 0.6) {
    if (!ready()) return;
    const t = ctx.currentTime;
    hit(t, 0.4 + 0.45 * power, 0.9);
    hit(t + 0.011 + Math.random() * 0.01, 0.22 + 0.25 * power, 1.12); // the other die / a chip of the same bounce
    thump(t, 0.25 + 0.35 * power, 160, 85, 0.1);
    // the die skitters for a moment after landing: two small fading ticks
    hit(t + 0.045 + Math.random() * 0.01, 0.16 * power + 0.06, 1.05);
    hit(t + 0.085 + Math.random() * 0.015, 0.1 * power + 0.04, 0.95);
  }

  function step() {
    if (!ready()) return;
    const t = ctx.currentTime;
    thump(t, 0.4, 420 + Math.random() * 60, 210, 0.09);
    tick(t, 0.25, 2200, 0.02);
  }

  function land() {
    if (!ready()) return;
    const t = ctx.currentTime;
    thump(t, 0.7, 150, 45, 0.28);
    tick(t, 0.35, 1200, 0.06);
  }

  function click() {
    if (!ready()) return;
    const t = ctx.currentTime;
    thump(t, 0.22, 900, 520, 0.06);
    tick(t, 0.1, 3500, 0.015);
  }

  // confetti pops, a rising C-major arpeggio, a bright chord and a shimmer of sparkles
  function cheer() {
    if (!ready()) return;
    const t = ctx.currentTime + 0.02;
    tick(t, 0.5, 900, 0.12);
    tick(t + 0.06, 0.4, 1400, 0.1);
    [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => note('triangle', hz, t + i * 0.09, 0.7, 0.24));
    [523.25, 659.25, 783.99, 1046.5].forEach((hz) => note('sine', hz, t + 0.36, 1.3, 0.09));
    for (let i = 0; i < 9; i += 1) {
      note('sine', 2000 + Math.random() * 2600, t + 0.15 + Math.random() * 0.9, 0.14, 0.05);
    }
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, unlock, { passive: true }));

  // Sound is only decoration: if anything goes wrong inside it, swallow the error so the game keeps running.
  const safe = (fn) => (...args) => {
    try {
      fn(...args);
    } catch (err) {
      // ignore
    }
  };

  return { swish: safe(swish), rattle: safe(rattle), clack: safe(clack), step: safe(step), land: safe(land), click: safe(click), cheer: safe(cheer) };
})();
