/* global BOARD, MAX_BUILD */
/*
 * The board is the original artwork from the Global Billionaire PDF (assets/board.jpg), shown unchanged.
 * Invisible tiles sit exactly on top of each printed space for clicks, owner colours and mortgage marks;
 * pawns, houses and dice are drawn above it. Positions are in "units" = IMG_UNIT image pixels.
 */

const Board3D = (() => {
  const IMG_W = 2958;
  const IMG_H = 2104;
  const IMG_UNIT = 258; // one printed tile is ~258 image px wide
  const BW = IMG_W / IMG_UNIT;
  const BH = IMG_H / IMG_UNIT;
  // Printed grid lines (image px): 11 columns × 9 rows of equal spaces inside the gold frame.
  const COLS = [60, 313, 572, 831, 1090, 1349, 1608, 1867, 2126, 2385, 2644, 2898];
  const ROWS = [60, 275, 496, 717, 938, 1159, 1380, 1601, 1822, 2044];
  const HOUSE_W = 0.24;
  // Game pace (milliseconds). Raise these to slow the game down, lower them to speed it up.
  const HOP_MS = 340; // one step of a token
  const STEP_PAUSE_MS = 50; // rest on each space before the next hop
  const JUMP_MS = 1300; // token jumping straight to Jail
  const ROLL_MS = 1900; // dice throw
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const FACE_FIX = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };
  const PIPS = {
    1: [[50, 50]], 2: [[27, 27], [73, 73]], 3: [[25, 25], [50, 50], [75, 75]],
    4: [[27, 27], [73, 27], [27, 73], [73, 73]], 5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]],
    6: [[28, 22], [72, 22], [28, 50], [72, 50], [28, 78], [72, 78]],
  };

  let stage; let world; let sprites; let centerEl;
  const tiles = [];
  const pawns = new Map();
  const houses = new Map();
  const dice = [];
  const anims = [];
  let clickHandler = () => {};

  // zoom camera (see "zoom camera" below): zoom 1 = the whole board fits the screen
  const MAX_ZOOM = 3.2;
  const FOLLOW_ZOOM = 2.3; // Auto zoom: how close the camera gets to the moving token
  const AUTO_KEY = 'global-billionaire-autozoom';
  // rot = how far the whole board is turned (degrees, clockwise). With "facing" on, the board turns so the
  // player whose turn it is has their own side of it nearest to them.
  const cam = { zoom: 1, px: 0, py: 0, rot: 0, auto: false, facing: false, side: 'bottom', following: false, token: 0 };
  const SIDE_ROT = { bottom: 0, left: 90, top: 180, right: -90 };
  const FACING_KEY = 'global-billionaire-facing';
  let facingPref = null; // null = automatic (on when 2+ people play on this screen), true/false = the player's own choice
  let compactBelow = 38; // below this unit size the centre card shows only the essentials
  let zoomBar = null;
  let rollHandler = () => {};
  let rollHint = null;

  const $el = (tag, cls, html = '') => {
    const e = document.createElement(tag);
    e.className = cls;
    e.innerHTML = html;
    return e;
  };
  const pos3d = (x, y, z = 0) => `translate3d(calc(var(--u) * ${x.toFixed(3)}), calc(var(--u) * ${y.toFixed(3)}), calc(var(--u) * ${z.toFixed(3)}))`;

  /* ---------- geometry ---------- */
  // 0 = Departure (top-right), clockwise: right column down, bottom row right→left, left column up, top row left→right.
  function cellFor(i) {
    if (i <= 8) return { c: 10, r: i, side: i === 0 || i === 8 ? 'corner' : 'right' };
    if (i <= 18) return { c: 10 - (i - 8), r: 8, side: i === 18 ? 'corner' : 'bottom' };
    if (i <= 26) return { c: 0, r: 8 - (i - 18), side: i === 26 ? 'corner' : 'left' };
    return { c: i - 26, r: 0, side: 'top' };
  }

  function rectFor(i) {
    const { c, r, side } = cellFor(i);
    const x = COLS[c] / IMG_UNIT;
    const y = ROWS[r] / IMG_UNIT;
    return { x, y, w: COLS[c + 1] / IMG_UNIT - x, h: ROWS[r + 1] / IMG_UNIT - y, side };
  }

  // Pawns stand on the picture part of each space (above the printed name and price).
  function slotPoint(i, slot) {
    const r = rectFor(i);
    const fx = [0.25, 0.5, 0.75][slot % 3];
    const fy = [0.38, 0.62][Math.floor(slot / 3)];
    return { x: r.x + r.w * fx, y: r.y + r.h * fy };
  }

  function housePoint(i, n, total) {
    const r = rectFor(i);
    const f = total === 1 ? 0.5 : 0.25 + n * 0.25;
    return { x: r.x + r.w * f, y: r.y + r.h * 0.3 };
  }

  /* ---------- tiles (transparent hit areas over the printed spaces) ---------- */
  function buildTiles() {
    BOARD.forEach((t, i) => {
      const r = rectFor(i);
      const el = $el('div', `tile type-${t.type}`, '<div class="own"></div><div class="stamp">MORTGAGED</div>');
      el.dataset.idx = i;
      el.title = t.name;
      el.style.cssText = `left:calc(var(--u)*${r.x});top:calc(var(--u)*${r.y});width:calc(var(--u)*${r.w});height:calc(var(--u)*${r.h})`;
      world.appendChild(el);
      tiles.push(el);
    });
  }

  /* ---------- sprites ---------- */
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.max(0, Math.min(255, Math.round(c + amt))));
    return `rgb(${ch.join(',')})`;
  }

  // Flat, round player token (like a Ludo piece seen from above), numbered by seat.
  function makePawn(slot, color) {
    const el = $el('div', 'spr pawn', `<div class="token"><span></span></div>`);
    el.style.setProperty('--pc', color);
    el.style.setProperty('--pc-hi', shade(color, 70));
    el.style.setProperty('--pc-lo', shade(color, -70));
    sprites.appendChild(el);
    return el;
  }

  // Tokens never leave the board plane: a hop is shown by growing the token and its shadow.
  function placePawn(pawn, p, lift = 0) {
    pawn.el.style.transform = pos3d(p.x, p.y, 0.01);
    pawn.el.style.setProperty('--lift', lift.toFixed(3));
  }

  function makeSprite(cls, inner, w) {
    const el = $el('div', `spr ${cls}`);
    el.appendChild($el('div', 'shadow'));
    const bill = $el('div', 'bill', inner);
    bill.style.width = `calc(var(--u)*${w})`;
    el.appendChild(bill);
    sprites.appendChild(el);
    return el;
  }

  function placeSprite(el, p, z = 0) {
    el.style.transform = pos3d(p.x, p.y, z);
  }

  function createPawns(list) {
    pawns.forEach((p) => p.el.remove());
    pawns.clear();
    list.forEach(({ slot, color, pos }) => {
      const pawn = { el: makePawn(slot, color), p: slotPoint(pos, slot) };
      placePawn(pawn, pawn.p);
      pawns.set(slot, pawn);
    });
  }

  function setPawnVisible(slot, visible) {
    const p = pawns.get(slot);
    if (p) p.el.style.display = visible ? '' : 'none';
  }

  function setActive(slot) {
    pawns.forEach((p, s) => p.el.classList.toggle('active', s === slot));
  }

  const houseSvg = (hotel) => (hotel
    ? '<svg viewBox="0 0 40 30"><rect x="2" y="8" width="36" height="21" fill="#d32f2f" stroke="#7f0000"/><rect x="0" y="4" width="40" height="5" fill="#7f0000"/><g fill="#ffe082"><rect x="6" y="13" width="5" height="5"/><rect x="17" y="13" width="5" height="5"/><rect x="28" y="13" width="5" height="5"/></g><rect x="17" y="21" width="6" height="8" fill="#5d0000"/></svg>'
    : '<svg viewBox="0 0 30 30"><path d="M2 14L15 3 28 14z" fill="#1b5e20"/><rect x="5" y="13" width="20" height="16" fill="#43a047" stroke="#1b5e20"/><rect x="12" y="19" width="6" height="10" fill="#1b5e20"/></svg>');

  function syncHouses(i, count) {
    const prev = houses.get(i);
    if (prev && prev.count === count) return;
    if (prev) prev.els.forEach((e) => e.remove());
    const hotel = count >= MAX_BUILD;
    const n = hotel ? 1 : count;
    const els = Array.from({ length: n }, (_, k) => {
      const el = makeSprite('house', houseSvg(hotel), hotel ? HOUSE_W * 1.7 : HOUSE_W);
      placeSprite(el, housePoint(i, k, n));
      return el;
    });
    houses.set(i, { count, els });
  }

  function syncProps(props, colorOf) {
    tiles.forEach((el, i) => {
      const t = BOARD[i];
      if (t.type !== 'country' && t.type !== 'utility') return;
      const pr = props[i];
      const owned = Boolean(pr) && pr.owner !== null && pr.owner !== undefined;
      el.classList.toggle('owned', owned);
      el.classList.toggle('mortgaged', owned && pr.mortgaged);
      if (owned) el.style.setProperty('--owner', colorOf(pr.owner));
      syncHouses(i, owned ? pr.houses : 0);
    });
  }

  /* ---------- animation ---------- */
  // Animations run on requestAnimationFrame; a timer finishes them if the tab is in the background (no frames).
  function tween(duration, onUpdate) {
    return new Promise((resolve) => {
      const a = { start: performance.now(), duration, onUpdate, resolve, done: false };
      anims.push(a);
      setTimeout(() => finishAnim(a), duration + 80);
    });
  }

  function finishAnim(a) {
    if (a.done) return;
    a.done = true;
    a.onUpdate(1);
    const i = anims.indexOf(a);
    if (i >= 0) anims.splice(i, 1);
    a.resolve();
  }

  function tick(now) {
    for (let i = anims.length - 1; i >= 0; i -= 1) {
      const a = anims[i];
      const t = Math.min(1, (now - a.start) / a.duration);
      if (t >= 1) finishAnim(a); else a.onUpdate(t);
    }
    requestAnimationFrame(tick);
  }

  async function hopTo(pawn, to, ms, height) {
    const from = pawn.p;
    pawn.el.classList.add('moving');
    await tween(ms, (t) => {
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const pt = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
      placePawn(pawn, pt, Math.sin(Math.PI * t) * height);
      followPoint(pt);
    });
    pawn.p = to;
    pawn.el.classList.remove('moving');
  }

  // With Auto zoom on, zoom in on the token before it moves, follow it step by step, and pull back
  // out afterwards so the centre card and the dice tray are visible again.
  async function withCamera(slot, run) {
    const pawn = pawns.get(slot);
    if (!pawn) return;
    if (cam.auto) {
      await camTo(FOLLOW_ZOOM, pawn.p.x, pawn.p.y, 450);
      cam.following = true;
    }
    try {
      await run(pawn);
    } finally {
      cam.following = false;
      setTimeout(() => {
        if (cam.auto && !cam.following && cam.zoom > 1) camTo(1, BW / 2, BH / 2, 550);
      }, 250);
    }
  }

  function animateMove(slot, path, onStep) {
    return withCamera(slot, async (pawn) => {
      for (const idx of path) {
        await hopTo(pawn, slotPoint(idx, slot), HOP_MS, 0.35);
        Sfx.step();
        onStep(idx);
        await pause(STEP_PAUSE_MS);
      }
    });
  }

  function animateJump(slot, idx) {
    return withCamera(slot, async (pawn) => {
      await hopTo(pawn, slotPoint(idx, slot), JUMP_MS, 1);
      Sfx.land();
    });
  }

  /* ---------- dice ---------- */
  // Players sit around the table: seat 0 at the bottom, then clockwise. Dice are thrown in from the thrower's side.
  const DIE_HALF = 0.28;
  const TRAY_Y = BH * 0.73; // centre of the dice tray, well above the bottom row of spaces
  const DICE_REST = () => ({ x: BW / 2, y: TRAY_Y - 0.2 }); // where the dice come to rest, inside the tray

  function buildDice() {
    [-1, 1].forEach((k) => {
      const holder = $el('div', 'spr die-pos');
      holder.appendChild($el('div', 'die-shadow'));
      const lift = $el('div', 'die-lift');
      const cube = $el('div', 'die');
      ['cx', 'cy', 'cz'].forEach((c) => cube.appendChild($el('div', `die-core ${c}`)));
      [1, 6, 2, 5, 3, 4].forEach((v) => {
        cube.appendChild($el('div', `face f${v}`, PIPS[v].map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join('')));
      });
      lift.appendChild(cube);
      holder.appendChild(lift);
      sprites.appendChild(holder);
      const p = { x: DICE_REST().x + k * 0.5, y: DICE_REST().y };
      holder.style.transform = pos3d(p.x, p.y);
      lift.style.transform = pos3d(0, 0, DIE_HALF);
      holder.addEventListener('click', () => { if (holder.classList.contains('ready')) rollHandler(); });
      dice.push({ holder, lift, cube, k, p, turns: 0, yaw: 0 });
    });
    // The dice tray: a felt tray the dice rest on. On a human's turn it glows and says TAP TO ROLL; the whole tray is the button.
    rollHint = $el('button', 'roll-hint', '<span class="tray-label">🎲 TAP TO ROLL</span>');
    rollHint.type = 'button';
    rollHint.setAttribute('aria-label', 'Tap to roll the dice');
    rollHint.style.cssText = `left:calc(var(--u)*${BW / 2});top:calc(var(--u)*${TRAY_Y})`;
    rollHint.addEventListener('click', () => { if (rollHint.classList.contains('show')) rollHandler(); });
    world.appendChild(rollHint);
    const bank = $el('div', 'bank-badge', '<span class="bank-ico">🏦</span><b>BANK</b>');
    bank.id = 'bank-badge';
    bank.style.cssText = `left:calc(var(--u)*${BW * 0.25});top:calc(var(--u)*${TRAY_Y})`;
    world.appendChild(bank);
  }

  // Light up the dice when it is a human player's turn to roll.
  function setRollReady(ready, color = '#f2cd5c') {
    dice.forEach((d) => {
      d.holder.classList.toggle('ready', ready);
      d.holder.style.setProperty('--dc', color);
    });
    rollHint.classList.toggle('show', ready);
    rollHint.style.setProperty('--dc', color);
  }

  // Where each side's dice start: just inside the board, on that player's own row of spaces (never outside it).
  function sidePoint(side) {
    const mid = { x: BW / 2, y: BH / 2 };
    const at = {
      bottom: { x: mid.x, y: ROWS[8] / IMG_UNIT + 0.45 },
      top: { x: mid.x, y: ROWS[1] / IMG_UNIT - 0.45 },
      left: { x: COLS[1] / IMG_UNIT - 0.45, y: mid.y },
      right: { x: COLS[10] / IMG_UNIT + 0.45, y: mid.y },
    };
    const p = at[side] || at.bottom;
    return { x: p.x, y: p.y, ang: Math.atan2(p.y - mid.y, p.x - mid.x) };
  }

  function rollDice(a, b, side = 'bottom', color = '#ffffff') {
    const from = sidePoint(cam.facing ? 'bottom' : side);
    const rest = DICE_REST();
    // the two dice land side by side, across the direction they were thrown
    const across = { x: -Math.sin(from.ang), y: Math.cos(from.ang) };
    return Promise.all([a, b].map((v, n) => {
      const d = dice[n];
      const jitter = (Math.random() - 0.5) * 0.3;
      const start = { x: from.x + across.x * d.k * 0.35, y: from.y + across.y * d.k * 0.35 };
      const end = { x: rest.x + d.k * 0.5 + jitter, y: rest.y + jitter }; // the pair always rests side by side in the tray
      const [fx, fy] = FACE_FIX[v];
      d.turns += 3 + Math.floor(Math.random() * 2);
      d.yaw += 180 + Math.random() * 180;
      d.holder.style.setProperty('--dc', color);
      d.holder.classList.remove('ready');
      d.holder.classList.add('rolling');
      d.cube.style.transform = `rotateZ(${d.yaw}deg) rotateX(${fx + d.turns * 360}deg) rotateY(${fy + d.turns * 360}deg)`;
      const ms = ROLL_MS + n * 120;
      let before = 0;
      return tween(ms, (t) => {
        // sound follows the motion: a swish at the throw, rattling while moving, a clack at each bounce
        if (n === 0 && before === 0) Sfx.swish();
        Sfx.rattle(Math.pow(1 - t, 2));
        [1 / 3, 2 / 3, 1].forEach((hit) => {
          if (before < hit && t >= hit) Sfx.clack(hit === 1 ? 0.35 : Math.max(0.3, 1.4 * Math.pow(1 - hit, 1.6)));
        });
        before = t;
        const e = 1 - Math.pow(1 - t, 3);
        const bounce = Math.abs(Math.sin(t * Math.PI * 3)) * 1.3 * Math.pow(1 - t, 1.6);
        d.holder.style.transform = pos3d(start.x + (end.x - start.x) * e, start.y + (end.y - start.y) * e);
        d.lift.style.transform = pos3d(0, 0, DIE_HALF + bounce);
        if (t >= 1) {
          d.p = end;
          d.holder.classList.remove('rolling');
        }
      });
    }));
  }

  /* ---------- view ---------- */
  /* ---------- zoom camera: pinch, drag, mouse wheel, + / - buttons and Auto zoom ---------- */
  const rad = (deg) => (deg * Math.PI) / 180;

  // The board's footprint (in board units) once it is turned by `rot` degrees.
  function footprint(rot) {
    const c = Math.abs(Math.cos(rad(rot)));
    const s = Math.abs(Math.sin(rad(rot)));
    return { w: BW * c + BH * s, h: BW * s + BH * c };
  }

  // Pixels per board unit at which the (turned) board just fits the stage.
  function fitUnit(rot) {
    const f = footprint(rot);
    return Math.max(10, Math.min((stage.clientWidth - 8) / f.w, (stage.clientHeight - 8) / f.h));
  }

  const unit = () => fitUnit(cam.rot) * cam.zoom;

  // How far the board may be dragged: when it is bigger than the stage, up to its edges (plus a little margin).
  function clampPan(px, py, U) {
    const f = footprint(cam.rot);
    const mx = Math.max(0, (f.w * U - stage.clientWidth) / 2 + 24);
    const my = Math.max(0, (f.h * U - stage.clientHeight) / 2 + 24);
    return { x: Math.min(mx, Math.max(-mx, px)), y: Math.min(my, Math.max(-my, py)) };
  }

  // Zooming changes the board's unit size (--u), so text and pictures stay sharp at any zoom.
  function applyCam() {
    const U = unit();
    if (cam.zoom <= 1.001) {
      cam.zoom = 1;
      cam.px = 0;
      cam.py = 0;
    }
    const p = clampPan(cam.px, cam.py, U);
    cam.px = p.x;
    cam.py = p.y;
    stage.style.setProperty('--u', `${U.toFixed(3)}px`);
    world.style.transform = `translate(-50%, -50%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${cam.rot.toFixed(2)}deg)`;
    world.classList.toggle('compact', U < compactBelow);
    world.classList.toggle('zoomed', cam.zoom > 1.001);
  }

  // Zoom while keeping the board point under (sx, sy) in place; (sx, sy) is measured from the stage centre.
  function zoomAt(z, sx, sy) {
    const next = Math.min(MAX_ZOOM, Math.max(1, z));
    const k = next / cam.zoom;
    cam.px = sx - (sx - cam.px) * k;
    cam.py = sy - (sy - cam.py) * k;
    cam.zoom = next;
    applyCam();
  }

  // Pan that brings board point (bx, by) to the stage centre, taking the board's turn into account.
  function centerPan(bx, by, U) {
    const dx = bx - BW / 2;
    const dy = by - BH / 2;
    const cs = Math.cos(rad(cam.rot));
    const sn = Math.sin(rad(cam.rot));
    return { x: -(dx * cs - dy * sn) * U, y: -(dx * sn + dy * cs) * U };
  }

  // Smoothly move the camera to a zoom level, centred on the board point (bx, by).
  function camTo(zoom, bx, by, ms) {
    const mine = ++cam.token;
    const from = { z: cam.zoom, x: cam.px, y: cam.py };
    const Ut = fitUnit(cam.rot) * zoom;
    const target = zoom <= 1.001 ? { x: 0, y: 0 } : clampPan(centerPan(bx, by, Ut).x, centerPan(bx, by, Ut).y, Ut);
    return tween(ms, (t) => {
      if (cam.token !== mine) return; // a newer camera move (or the player's own pinch) took over
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      cam.zoom = from.z + (zoom - from.z) * e;
      cam.px = from.x + (target.x - from.x) * e;
      cam.py = from.y + (target.y - from.y) * e;
      applyCam();
    });
  }

  function followPoint(p) {
    if (!cam.auto || !cam.following) return;
    const c = centerPan(p.x, p.y, unit());
    cam.px = c.x;
    cam.py = c.y;
    applyCam();
  }

  // Turn the board (smoothly) so the given seat faces its player; the camera also eases back to "whole board".
  function faceTo(side) {
    if (!stage) return undefined;
    const target = cam.facing ? (SIDE_ROT[side] ?? 0) : 0;
    const delta = ((((target - cam.rot) % 360) + 540) % 360) - 180;
    if (Math.abs(delta) < 0.5) return undefined;
    const mine = ++cam.token;
    const from = { r: cam.rot, z: cam.zoom, x: cam.px, y: cam.py };
    return tween(650, (t) => {
      if (cam.token !== mine) return;
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      cam.rot = from.r + delta * e;
      cam.zoom = from.z + (1 - from.z) * e;
      cam.px = from.x * (1 - e);
      cam.py = from.y * (1 - e);
      applyCam();
    });
  }

  function showFacingState() {
    const b = zoomBar && zoomBar.querySelector('[data-zoom="face"]');
    if (b) b.classList.toggle('on', cam.facing);
  }

  function saveFacingPref(on) {
    try {
      localStorage.setItem(FACING_KEY, on ? 'on' : 'off');
    } catch (err) {
      // storage blocked: the choice just won't be remembered
    }
  }

  // The seat whose turn it is changed: turn the board to face them (only when facing is on).
  function setFacingSide(side) {
    cam.side = side;
    faceTo(side);
  }

  // A game starts / is resumed: turn facing on by default when 2 or more people share this screen,
  // unless the player chose on/off themselves earlier.
  function setFacingDefault(on) {
    cam.facing = facingPref === null ? on : facingPref;
    showFacingState();
    faceTo(cam.side);
  }

  function showAutoState() {
    const b = zoomBar && zoomBar.querySelector('[data-zoom="auto"]');
    if (b) b.classList.toggle('on', cam.auto);
  }

  function savePref(on) {
    try {
      localStorage.setItem(AUTO_KEY, on ? 'on' : 'off');
    } catch (err) {
      // storage blocked: the choice just won't be remembered
    }
  }

  // The player took over with a pinch, a drag or the + / - buttons: stop the automatic camera.
  function leaveAuto() {
    cam.token += 1;
    if (!cam.auto) return;
    cam.auto = false;
    cam.following = false;
    savePref(false);
    showAutoState();
  }

  function setAuto(on) {
    if (cam.auto === on) return;
    cam.auto = on;
    cam.following = false;
    savePref(on);
    showAutoState();
    if (!on && cam.zoom > 1) camTo(1, BW / 2, BH / 2, 400);
  }

  function initialAuto() {
    try {
      const v = localStorage.getItem(AUTO_KEY);
      if (v) return v === 'on';
    } catch (err) {
      // fall through to the default
    }
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760; // on by default on phones
  }

  function buildZoomBar() {
    zoomBar = $el('div', 'zoombar', '<button type="button" data-zoom="in" aria-label="Zoom in">＋</button>'
      + '<button type="button" data-zoom="out" aria-label="Zoom out">－</button>'
      + '<button type="button" data-zoom="face" aria-label="Board faces the player" title="Board turns to face the player whose turn it is">🔄</button>'
      + '<button type="button" data-zoom="auto" aria-label="Auto zoom" title="Auto zoom: the camera follows the moving token">🎥 <span>Auto</span></button>');
    zoomBar.id = 'zoombar';
    zoomBar.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.zoom === 'auto') {
        setAuto(!cam.auto);
        return;
      }
      if (b.dataset.zoom === 'face') {
        facingPref = !cam.facing;
        cam.facing = facingPref;
        saveFacingPref(facingPref);
        showFacingState();
        faceTo(cam.side);
        return;
      }
      leaveAuto();
      zoomAt(cam.zoom * (b.dataset.zoom === 'in' ? 1.4 : 1 / 1.4), 0, 0);
    });
    stage.appendChild(zoomBar);
    cam.auto = initialAuto();
    showAutoState();
    try {
      const v = localStorage.getItem(FACING_KEY);
      facingPref = v === 'on' ? true : v === 'off' ? false : null;
    } catch (err) {
      facingPref = null;
    }
    if (facingPref !== null) cam.facing = facingPref;
    showFacingState();
  }

  function bindGestures() {
    const pts = new Map();
    let pan = null;
    let last = null; // last pinch distance and midpoint
    let moved = false;
    let swallowClick = false;

    const mid = () => {
      const [a, b] = [...pts.values()];
      const r = stage.getBoundingClientRect();
      return { x: (a.x + b.x) / 2 - (r.left + r.width / 2), y: (a.y + b.y) / 2 - (r.top + r.height / 2), d: Math.hypot(a.x - b.x, a.y - b.y) };
    };

    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('#zoombar')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = false;
      if (pts.size === 2) {
        last = mid();
        pan = null;
      } else if (pts.size === 1) {
        pan = { sx: e.clientX, sy: e.clientY, px: cam.px, py: cam.py };
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && last) {
        const m = mid();
        moved = true;
        leaveAuto();
        zoomAt(cam.zoom * (m.d / last.d), m.x, m.y);
        cam.px += m.x - last.x; // the two fingers also drag the board
        cam.py += m.y - last.y;
        applyCam();
        last = m;
      } else if (pts.size === 1 && pan && cam.zoom > 1.001) {
        const dx = e.clientX - pan.sx;
        const dy = e.clientY - pan.sy;
        if (!moved && Math.abs(dx) + Math.abs(dy) > 8) {
          moved = true;
          leaveAuto();
        }
        if (moved) {
          cam.px = pan.px + dx;
          cam.py = pan.py + dy;
          applyCam();
        }
      }
    });

    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (moved) {
        swallowClick = true; // a drag must not count as a tap on a tile
        setTimeout(() => { swallowClick = false; }, 60);
      }
      if (pts.size < 2) last = null;
      if (pts.size === 1) {
        const [p] = [...pts.values()];
        pan = { sx: p.x, sy: p.y, px: cam.px, py: cam.py };
      } else if (pts.size === 0) {
        pan = null;
      }
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);

    stage.addEventListener('click', (e) => {
      if (swallowClick) {
        e.stopPropagation();
        e.preventDefault();
        swallowClick = false;
      }
    }, true);

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      leaveAuto();
      const r = stage.getBoundingClientRect();
      zoomAt(cam.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    }, { passive: false });
  }

  // Fit the board picture to the available space, keeping its exact proportions.
  function resize() {
    compactBelow = window.innerHeight < 520 ? 62 : 38; // phone held sideways: keep the card slim and readable
    applyCam();
  }

  function bindInput() {
    world.addEventListener('click', (e) => {
      const tile = e.target.closest('.tile');
      if (tile) clickHandler(Number(tile.dataset.idx));
    });
    bindGestures();
  }

  function init(container) {
    stage = container;
    world = $el('div', 'world');
    sprites = $el('div', 'sprites');
    stage.appendChild(world);
    buildTiles();
    centerEl = $el('div', 'center-info');
    centerEl.style.cssText = `left:calc(var(--u)*${COLS[1] / IMG_UNIT});top:calc(var(--u)*${ROWS[1] / IMG_UNIT});width:calc(var(--u)*${(COLS[10] - COLS[1]) / IMG_UNIT});height:calc(var(--u)*${(ROWS[8] - ROWS[1]) / IMG_UNIT})`;
    world.appendChild(centerEl);
    world.appendChild(sprites);
    buildDice();
    buildZoomBar();
    bindInput();
    resize();
    new ResizeObserver(resize).observe(stage);
    requestAnimationFrame(tick);
  }

  // The printed space in image pixels, used to show the real tile picture on property cards.
  function tileImageRect(i) {
    const { c, r } = cellFor(i);
    return { x: COLS[c], y: ROWS[r], w: COLS[c + 1] - COLS[c], h: ROWS[r + 1] - ROWS[r], imgW: IMG_W, imgH: IMG_H };
  }

  // Show (or clear) the details card in the middle of the board.
  function setCenter(html, key) {
    if (centerEl.dataset.key === key) return;
    centerEl.dataset.key = key;
    centerEl.innerHTML = html;
    centerEl.classList.toggle('show', Boolean(html));
  }

  return {
    init, tileImageRect, setCenter, setRollReady, setFacingSide, setFacingDefault,
    setRollClick: (fn) => { rollHandler = fn; }, createPawns, setPawnVisible, setActive, animateMove, animateJump, rollDice, syncProps,
    setTileClick: (fn) => { clickHandler = fn; },
  };
})();
