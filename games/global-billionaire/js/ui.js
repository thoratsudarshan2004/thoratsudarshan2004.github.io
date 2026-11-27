/* global Game, Board3D, Art, BOARD, GROUPS, PLAYER_COLORS, MAX_BUILD, isProperty, JAIL_FINE, JAIL_CARD_FINE, GROUP_DOUBLE_AT, START_CASH, PASS_START_BONUS, PASSPORT_FEE, CARD_LIMIT, CARD_INSTALLMENT, JAIL_MAX_TRIES, PASSPORT_ROUNDS */
/* DOM overlay: player panels (cards, passport, credit card), bank, log, action bar, modals. */

const UI = (() => {
  const $ = (s) => document.querySelector(s);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
  const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US')}`;
  let sideTab = 'bank';
  let toastTimer = null;

  const groupColor = (t) => (t.type === 'country' ? GROUPS[t.group].color : '#263238');
  const mark = (t) => (t.type === 'country' ? Art.flag(t.flag) : `<span class="emo">${t.icon}</span>`);

  /* ---------- whose turn is it? the whole table glows in that player's colour ---------- */
  function paintTurn(hex) {
    const n = parseInt((hex || '#1d2c4d').slice(1), 16);
    $('#arena').style.setProperty('--turn-rgb', `${n >> 16}, ${(n >> 8) & 255}, ${n & 255}`);
    $('#arena').dataset.turn = hex ? '1' : '';
  }

  /* ---------- rendering ---------- */
  function render(s) {
    if (!s) return;
    renderPlayers(s);
    renderSide(s);
    Board3D.syncProps(s.props, (id) => s.players[id].color);
    s.players.forEach((p) => Board3D.setPawnVisible(p.id, !p.bankrupt));
    Board3D.setActive(s.phase === 'gameover' ? null : s.turn);
    const me = s.players[s.turn];
    Board3D.setFacingSide(s.phase === 'gameover' ? 'bottom' : Game.sideOf(me.id));
    paintTurn(s.phase === 'gameover' ? null : me.color);
    Board3D.setRollReady(s.phase === 'roll' && !me.isBot && !me.bankrupt, me.color);
    const centre = centerHtml(s);
    Board3D.setCenter(centre, centre);
    if (s.phase === 'gameover' && !$('#modal').dataset.shownOver) showGameOver(s);
  }

  function chip(i) {
    const t = BOARD[i];
    const pr = Game.propOf(i);
    const lvl = pr.houses >= MAX_BUILD ? '🏨' : (pr.houses ? `🏠${pr.houses}` : '');
    return `<button class="chip ${pr.mortgaged ? 'mort' : ''}" style="--gc:${groupColor(t)}" data-act="info" data-idx="${i}" title="${esc(t.name)}">
      ${mark(t)}<span>${esc(t.name)}</span>${lvl ? `<em>${lvl}</em>` : ''}</button>`;
  }

  function passportDoc(p) {
    const ok = p.hasPassport;
    return `<div class="doc passport ${ok ? '' : 'lost'}"><span class="d-ico">🛂</span>
      <span class="d-t">PASSPORT</span><span class="d-s">${ok ? 'VALID' : `SUBMITTED · ${p.passportRounds}/${PASSPORT_ROUNDS} rounds`}</span></div>`;
  }

  function creditDoc(p) {
    let status = p.cardRenewals ? `PAID OFF · READY AGAIN ${money(CARD_LIMIT)}` : `LIMIT ${money(CARD_LIMIT)}`;
    let cls = 'ready';
    if (p.cardUsed && p.cardDue > 0) { status = `OWES ${p.cardDue} × ${money(CARD_INSTALLMENT)}`; cls = 'owes'; }
    if (p.cardUsed && p.cardDue === 0) { status = 'USED · PAID OFF'; cls = 'done'; }
    return `<div class="doc ccard ${cls}"><span class="cc-chip"></span><span class="d-t">CREDIT CARD</span><span class="d-s">${status}</span></div>`;
  }

  const SIDES = ['top', 'left', 'right', 'bottom'];

  // Each player's panel sits on their own side of the board (the side their dice come from).
  function renderPlayers(s) {
    const bySide = Object.fromEntries(SIDES.map((side) => [side, []]));
    s.players.forEach((p) => bySide[Game.sideOf(p.id)].push(playerCard(s, p)));
    SIDES.forEach((side) => { $(`#seat-${side}`).innerHTML = bySide[side].join(''); });
    $('#arena').dataset.players = s.players.length;
  }

  function playerCard(s, p) {
    const owned = Game.ownedBy(p.id);
    const live = p.id === s.turn && s.phase !== 'gameover';
    return `<article class="pcard ${live ? 'turn' : ''} ${p.bankrupt ? 'out' : ''}" id="pc-${p.id}" style="--pc:${p.color}">
      <div class="prow"><span class="dot"></span><b class="pname" data-act="rename" data-id="${p.id}" title="Tap to change the name">${esc(p.name)}</b><button class="rename" data-act="rename" data-id="${p.id}" title="Change name" aria-label="Change name of ${esc(p.name)}">✏️</button>${p.isBot ? '<span class="tag">🤖</span>' : ''}${p.inJail ? '<span class="tag bad">🚔 JAIL</span>' : ''}
        <span class="cash">${p.bankrupt ? 'OUT' : money(p.cash)}</span></div>
      <div class="docs">${passportDoc(p)}${creditDoc(p)}</div>
      <div class="chips">${owned.length ? owned.map(chip).join('') : '<span class="muted small">No countries yet</span>'}</div>
      <div class="psub">${owned.length} properties · worth ${money(p.bankrupt ? 0 : Game.netWorth(p.id))}</div>
    </article>`;
  }

  function btn(act, label, cls = '', extra = '', disabled = false) {
    return `<button class="btn ${cls}" data-act="${act}" ${extra} ${disabled ? 'disabled' : ''}>${label}</button>`;
  }

  // Turn controls live inside the card in the middle of the board.
  function actionsHtml(s) {
    const p = s.players[s.turn];
    const dice = s.lastRoll ? `<span class="lastroll">🎲 ${s.lastRoll[0]} + ${s.lastRoll[1]} = ${s.lastRoll[0] + s.lastRoll[1]}</span>` : '';
    const who = `<span class="ci-turn"><span class="dot" style="--pc:${p.color}"></span>${p.isBot ? '🤖 ' : ''}<b style="color:${p.color}">${esc(p.name)}</b>${p.isBot ? ' is playing…' : "'s turn"}</span>`;
    if (s.phase === 'gameover') {
      return `<div class="ci-actions"><span class="ci-turn">🏆 <b>${esc(s.players[s.winner].name)}</b> wins!</span>${btn('newGame', 'New Game', 'primary')}</div>`;
    }
    const buttons = p.isBot ? '' : `<div class="btns">${humanButtons(s, p)}</div>`;
    return `<div class="ci-actions"><div class="ci-line">${who}${dice}</div>${buttons}</div>`;
  }

  function humanButtons(s, p) {
    const extras = [];
    if (!p.cardUsed && s.phase !== 'moving') extras.push(btn('card', `💳 Use Card +${money(CARD_LIMIT)}`, 'ghost'));
    if (!p.hasPassport && s.phase !== 'moving') extras.push(btn('passport', `🛂 Passport ${money(PASSPORT_FEE)}`, 'ghost', '', p.cash < PASSPORT_FEE));
    switch (s.phase) {
      case 'roll':
        return extras.join(''); // the glowing dice + TAP TO ROLL on the board are the roll button
      case 'jail':
        return [
          btn('payJail', `🔓 Pay ${money(JAIL_FINE)}`, 'primary', '', p.cash < JAIL_FINE),
          ...(p.cardUsed ? [] : [btn('payJailCard', `💳 Pay ${money(JAIL_CARD_FINE)} by card`, 'ghost')]),
          btn('jailRoll', `🎲 Try for 12 (${p.jailTries + 1}/${JAIL_MAX_TRIES})`, 'secondary'),
          ...extras,
        ].join('');
      case 'buy': {
        const t = BOARD[s.pending.idx];
        return `${btn('buy', `🏷️ Buy ${esc(t.name)} · ${money(t.price)}`, 'primary', '', p.cash < t.price)}${btn('skip', 'Skip', 'secondary')}${extras.join('')}`;
      }
      case 'end':
        return '<span class="ci-next">Next player\'s turn…</span>';
      default:
        return '<span class="muted">Moving…</span>';
    }
  }

  function renderSide(s) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === sideTab));
    const box = $('#sidebody');
    if (sideTab === 'log') {
      box.innerHTML = [...s.log].reverse().map((l) => `<div class="logline" style="--pc:${l.color || '#90a4ae'}">${esc(l.msg)}</div>`).join('');
    } else if (sideTab === 'bank') {
      box.innerHTML = bankHtml(s);
    } else {
      const p = s.players[s.turn];
      const owned = Game.ownedBy(p.id);
      box.innerHTML = `<div class="muted small">${esc(p.name)}'s property cards — build, mortgage or sell during your turn.</div>${
        owned.length ? owned.map((i) => propRow(i, p)).join('') : '<p class="muted">No properties yet.</p>'}`;
    }
  }

  function bankHtml(s) {
    const unsold = BOARD.map((t, i) => i).filter((i) => isProperty(BOARD[i]) && Game.propOf(i).owner === null);
    const total = BOARD.filter(isProperty).length;
    const built = Object.values(s.props).filter((pr) => pr.owner !== null);
    const housesOut = built.reduce((a, pr) => a + (pr.houses < MAX_BUILD ? pr.houses : 0), 0);
    const hotelsOut = built.filter((pr) => pr.houses >= MAX_BUILD).length;
    const mortgaged = built.filter((pr) => pr.mortgaged).length;
    const cards = s.players.filter((p) => p.cardUsed && p.cardDue > 0).length;
    return `<div class="bank-head"><div class="vault">🏦</div><div><b>THE BANK</b><div class="muted small">Holds everything not owned by players</div></div></div>
      <div class="bank-stats">
        <div><b>${unsold.length}/${total}</b><span>Property cards</span></div>
        <div><b>${housesOut}</b><span>Houses on board</span></div>
        <div><b>${hotelsOut}</b><span>Hotels on board</span></div>
        <div><b>${mortgaged}</b><span>Mortgaged with bank</span></div>
        <div><b>${cards}</b><span>Credit cards owing</span></div>
        <div><b>∞</b><span>Cash · houses · hotels</span></div>
      </div>
      <h5>Property cards for sale</h5>
      <div class="chips bank-chips">${unsold.length ? unsold.map(chip).join('') : '<span class="muted small">All sold!</span>'}</div>`;
  }

  function propRow(i, p) {
    const t = BOARD[i];
    const pr = Game.propOf(i);
    const level = pr.houses >= MAX_BUILD ? '🏨' : '🏠'.repeat(pr.houses);
    return `<div class="prop" style="--gc:${groupColor(t)}">
      <div class="prow">${mark(t)}<b>${esc(t.name)}</b>${pr.mortgaged ? '<span class="tag bad">MORTGAGED</span>' : ''}<span>${level}</span></div>
      <div class="psub">Rent now: ${pr.mortgaged ? '—' : money(Game.rentFor(i))}</div>
      <div class="mini">${manageButtons(i, p)}</div>
    </div>`;
  }

  function manageButtons(i, p) {
    if (p.isBot || !Game.canManage(p.id)) return '';
    const t = BOARD[i];
    const pr = Game.propOf(i);
    const d = `data-idx="${i}"`;
    const out = [];
    if (t.type === 'country' && !pr.mortgaged && pr.houses < MAX_BUILD) {
      out.push(btn('build', `+ ${pr.houses === 3 ? 'Hotel' : 'House'} ${money(t.houseCost)}`, 'xs', d, p.cash < t.houseCost));
    }
    if (pr.houses > 0) out.push(btn('sellHouse', 'Sell building', 'xs', d));
    if (!pr.mortgaged && pr.houses === 0) out.push(btn('mortgage', `Mortgage +${money(t.mortgage)}`, 'xs', d));
    if (pr.mortgaged) out.push(btn('unmortgage', `Lift ${money(Game.liftCost(i))}`, 'xs', d, p.cash < Game.liftCost(i)));
    out.push(btn('sell', `Sell to bank +${money(Game.sellValue(i))}`, 'xs danger', d));
    return out.join('');
  }

  /* ---------- modals ---------- */
  function openModal(html, opts = {}) {
    $('#modalcard').innerHTML = `<button class="modal-x" data-act="closeModal" aria-label="Close" title="Close">✕</button>${html}`;
    $('#modalcard').scrollTop = 0;
    $('#modal').classList.remove('hidden');
    $('#modal').dataset.locked = opts.locked ? '1' : '';
  }

  function closeModal() {
    $('#modal').classList.add('hidden');
  }

  // Crop of the printed board space, so the card shows exactly the same picture as the board.
  function tilePic(i, cls = 'deed-tile') {
    const r = Board3D.tileImageRect(i);
    const pos = `${(r.x / (r.imgW - r.w)) * 100}% ${(r.y / (r.imgH - r.h)) * 100}%`;
    return `<div class="${cls}" style="aspect-ratio:${r.w}/${r.h};background-size:${(r.imgW / r.w) * 100}% auto;background-position:${pos}"></div>`;
  }

  /* ---------- centre of the board: details of the space the last player stopped on ---------- */
  function centerRows(i, pr, owner) {
    const t = BOARD[i];
    const cell = (label, value, hl = false) => `<div class="ci-cell ${hl ? 'hl' : ''}"><span>${label}</span><b>${value}</b></div>`;
    if (t.type === 'utility') {
      const paired = owner && Game.ownsPair(pr.owner, i);
      return cell('Base rent', money(t.baseRent), owner && !paired) + cell(`Paired (+${esc(t.pair)})`, money(t.pairedRent), paired)
        + cell('Mortgage', money(t.mortgage));
    }
    const names = ['Site', '1 House', '2 Houses', '3 Houses', 'Hotel'];
    const doubled = owner && pr.houses === 0 && Game.ownsGroup(pr.owner, t.group);
    return t.rents.map((r, n) => cell(n === 0 && doubled ? 'Site ×2' : names[n], money(n === 0 && doubled ? r * 2 : r), owner && pr.houses === n)).join('')
      + cell('Build', money(t.houseCost)) + cell('Mortgage', money(t.mortgage));
  }

  function centerHtml(s) {
    const controls = actionsHtml(s);
    if (!s.landed || s.phase === 'gameover') {
      const p = s.players[s.turn];
      return `<div class="ci-card only-actions" style="--pc:${p.color}">${controls}</div>`;
    }
    return landedHtml(s).replace(/<\/div>$/, `${controls}</div>`);
  }

  function landedHtml(s) {
    const i = s.landed.idx;
    const t = BOARD[i];
    const who = s.players[s.landed.player];
    const head = `<div class="ci-who"><span class="dot" style="--pc:${who.color}"></span><b>${esc(who.name)}</b> stopped on</div>`;
    const note = s.landed.note ? `<div class="ci-note">${esc(s.landed.note)}</div>` : '';
    if (!isProperty(t)) {
      return `<div class="ci-card" style="--pc:${who.color}">${head}<div class="ci-body">${tilePic(i, 'ci-pic')}
        <div class="ci-main"><div class="ci-title">${esc(t.name)}</div><div class="ci-sub">${specialText(t.type)}</div>${note}</div></div></div>`;
    }
    const pr = Game.propOf(i);
    const owner = pr.owner !== null ? s.players[pr.owner] : null;
    const sub = t.type === 'country' ? `${esc(t.capital)} · ${esc(t.place)} · <span style="color:${groupColor(t)}">${GROUPS[t.group].name}</span>` : `Utility · pairs with ${esc(t.pair)}`;
    const kind = t.type === 'country' ? 'country' : 'utility';
    const status = owner && s.landed.bought
      ? `Rent for visitors: <b>${money(Game.rentFor(i))}</b>`
      : owner
      ? `👑 This ${kind}'s owner is <b style="color:${owner.color}">${esc(owner.name)}</b>${pr.mortgaged ? ' · MORTGAGED' : ` · rent now <b>${money(Game.rentFor(i))}</b>`}`
      : `For sale · <b>${money(t.price)}</b>`;
    const banner = s.landed.bought && owner
      ? `<div class="ci-owner-banner" style="--pc:${owner.color}"><span class="ci-party">🎉</span><span>This ${kind}'s owner is <b>${esc(owner.name)}</b>!</span><span class="ci-party">🎉</span></div>`
      : '';
    return `<div class="ci-card" style="--pc:${who.color}">${head}<div class="ci-body">${tilePic(i, 'ci-pic')}
      <div class="ci-main"><div class="ci-title">${t.type === 'country' ? Art.flag(t.flag) : `<span>${t.icon}</span>`}${esc(t.name)}</div>${banner}
        <div class="ci-sub">${sub}</div><div class="ci-status">${status}</div>
        <div class="ci-grid">${centerRows(i, pr, owner)}</div>${note}</div></div></div>`;
  }

  function showTileInfo(i) {
    const s = Game.getState();
    const t = BOARD[i];
    let html;
    if (!isProperty(t)) {
      html = `<div class="deed sp">${tilePic(i)}<h2>${esc(t.name)}</h2><p>${specialText(t.type)}</p></div>`;
    } else {
      const pr = Game.propOf(i);
      const owner = s && pr.owner !== null ? s.players[pr.owner] : null;
      const head = t.type === 'country'
        ? `${tilePic(i)}<div class="deed-band" style="--gc:${groupColor(t)}">${Art.flag(t.flag)}<div><h2>${esc(t.name)}</h2><small>${esc(t.capital)} · ${esc(t.place)} · ${GROUPS[t.group].name}</small></div></div>`
        : `${tilePic(i)}<div class="deed-band" style="--gc:#263238"><span class="emo big">${t.icon}</span><div><h2>${esc(t.name)}</h2><small>Utility · pairs with ${esc(t.pair)}</small></div></div>`;
      let rows = `<tr><td>Price</td><td>${money(t.price)}</td></tr>`;
      if (t.type === 'country') {
        const names = ['Site only', '1 House', '2 Houses', '3 Houses', 'Hotel'];
        rows += t.rents.map((r, n) => `<tr class="${pr.houses === n && owner ? 'hl' : ''}"><td>Rent · ${names[n]}</td><td>${money(r)}</td></tr>`).join('');
        rows += `<tr><td>Build a house / hotel</td><td>${money(t.houseCost)}</td></tr>`;
      } else {
        const paired = owner && Game.ownsPair(pr.owner, i);
        rows += `<tr class="${owner && !paired ? 'hl' : ''}"><td>Base rent</td><td>${money(t.baseRent)}</td></tr>
          <tr class="${paired ? 'hl' : ''}"><td>Paired rent (also own ${esc(t.pair)})</td><td>${money(t.pairedRent)}</td></tr>`;
      }
      rows += `<tr><td>Mortgage (repay the same to clear)</td><td>${money(t.mortgage)}</td></tr>`;
      html = `<div class="deed">${head}<table class="rent">${rows}</table>
        <p class="small muted">${t.type === 'country' ? `Own ${GROUP_DOUBLE_AT} or more countries of this colour → base rent doubles on unimproved sites.` : `Charge the paired rent when you own both ${esc(t.name)} and ${esc(t.pair)}.`}</p>
        <p>Owner: ${owner ? `<b style="color:${owner.color}">${esc(owner.name)}</b>${pr.mortgaged ? ' (mortgaged)' : ''}` : '🏦 Bank — for sale'}</p>
        ${owner ? `<div class="mini">${manageButtons(i, owner)}</div>` : ''}</div>`;
    }
    openModal(`${html}<div class="mrow">${btn('closeModal', 'Close', 'secondary')}</div>`);
  }

  function specialText(type) {
    return {
      start: `Collect ${money(PASS_START_BONUS)} from the bank every time you pass Departure. Credit card instalments ($2,000) are paid here.`,
      jail: 'Get out by paying $500, by paying $3,000 from your credit card, or by throwing 12 (3 tries, then you pay $500).',
      party: 'Collect $200 from each other player.',
      resort: 'Pay $200 to each other player.',
      opportunity: 'Use the dice total that moved you here: odd = reward, even = penalty (see the centre of the board).',
      world: 'Use the dice total that moved you here: even = reward, odd = penalty (see the centre of the board).',
      custom: 'Pay the bank $120 for each country you own (max $1,200).',
      travel: 'Pay the bank $50 for each country you own (max $500).',
    }[type];
  }

  function rulesHtml() {
    return `<h2>📜 Global Billionaire — rules</h2><ul class="rules">
      <li>Each player gets <b>${money(START_CASH)}</b>, a <b>$10,000 Credit Card</b> and a <b>Passport</b>. Highest roll starts.</li>
      <li>Everyone starts on <b>Departure</b> (top-right) and moves <b>clockwise</b>, down the right side first. Collect <b>${money(PASS_START_BONUS)}</b> each time you pass it.</li>
      <li>Land on an unowned country or utility → buy it for the printed price, or skip. Owned by someone → pay rent from its card.</li>
      <li>Own <b>3 or more</b> countries of one colour → double base rent on your unimproved sites there. Build up to 3 houses, then a hotel.</li>
      <li>Utilities pair up: Airways + Petroleum, Railways + Roadways, Satellite + Waterways. Own both → paired rent.</li>
      <li><b>OPPORTUNITY</b>: odd total = reward, even = penalty. <b>WORLD</b>: even = reward, odd = penalty.</li>
      <li><b>Credit Card</b>: up to $10,000, then pay $2,000 at Departure six times ($12,000). Miss a payment → Jail. Once it is fully repaid you can use it again.</li>
      <li><b>Passport</b> taken by WORLD 7 → you can't collect rent. Get it back for $5,000 or after ${PASSPORT_ROUNDS} rounds.</li>
      <li><b>Jail</b>: pay $500, or $3,000 by credit card, or throw 12 (3 tries).</li>
      <li>Customs Duty $120 / Travel Duty $50 per country you own (max $1,200 / $500). Party House: collect $200 from each. Resort: pay $200 to each.</li>
      <li>Mortgage gives the printed amount; repay the same amount to clear it. Mortgaged property earns no rent.</li>
      <li>Short of cash → card, mortgages and building sales happen automatically. Still negative → BANKRUPT; the bank takes your properties and sells them again at the normal price.</li>
      <li>Last player left wins. In a short (timed) game, the highest property value + cash wins.</li>
    </ul><p class="small muted">Board artwork is the original Global Billionaire board from the rules PDF. Tile photos are used under their Creative Commons licences (see Photo credits).</p>
    <div class="mrow">${btn('credits', '📷 Photo credits', 'ghost')}${btn('closeModal', 'Got it', 'primary')}</div>`;
  }

  /* ---------- credits: who took the photos on the board, and under which licence ---------- */
  function creditsHtml() {
    const link = (url, text) => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : esc(text));
    const rows = CREDITS.map((c) => `<li><b>${esc(c.tile)}</b> · ${link(c.source, c.subject)}<br>
      <span class="muted small">${esc(c.author)} · ${link(c.licenseUrl, c.license)}</span></li>`).join('');
    return `<h2>📷 Photo credits</h2>
      <p class="small muted">The photos on the board were cropped and colour-adjusted for the board spaces. Each photo stays under its own licence. Tap a photo title or a licence to open its source.</p>
      <ul class="credits">${rows}</ul>
      <p class="small muted">${esc(CREDITS_NOTE)}</p>
      <div class="mrow">${btn('closeModal', 'Close', 'primary')}</div>`;
  }

  function showGameOver(s) {
    $('#modal').dataset.shownOver = '1';
    const ranking = s.players.filter((p) => !p.bankrupt).sort((a, b) => Game.netWorth(b.id) - Game.netWorth(a.id));
    const rows = ranking.map((p, n) => `<tr><td>${n + 1}. <b style="color:${p.color}">${esc(p.name)}</b></td><td>${money(Game.netWorth(p.id))}</td></tr>`).join('');
    openModal(`<h2>🏆 ${esc(s.players[s.winner].name)} is the GLOBAL BILLIONAIRE!</h2>
      <table class="rent">${rows}</table>
      <div class="mrow">${btn('newGame', 'New Game', 'primary')}${btn('closeModal', 'View board', 'secondary')}</div>`);
  }

  /* ---------- start screen: who are you playing with, how many players, names ---------- */
  const setup = { mode: 'cpu', count: 2, names: {}, minutes: '0' };

  const defaultName = (i) => (setup.mode === 'cpu' ? (i === 0 ? 'You' : `Computer ${i}`) : `Player ${i + 1}`);
  const nameOf = (i) => setup.names[`${setup.mode}-${i}`] ?? defaultName(i);

  // Keep what was typed when the mode or player count changes.
  function rememberSetupInputs() {
    for (let i = 0; i < setup.count; i += 1) {
      const el = $(`#pname${i}`);
      if (el) setup.names[`${setup.mode}-${i}`] = el.value;
    }
    const len = $('#gameLen');
    if (len) setup.minutes = len.value;
  }

  function setupHtml() {
    const modeBtn = (mode, icon, title, sub) => `<button class="mode-card ${setup.mode === mode ? 'on' : ''}" data-act="mode" data-mode="${mode}">
      <span class="mode-ico">${icon}</span><b>${title}</b><small>${sub}</small></button>`;
    const counts = [2, 3, 4].map((n) => `<button class="count-btn ${n === setup.count ? 'on' : ''}" data-act="count" data-n="${n}">${n}<small>players</small></button>`).join('');
    const rows = Array.from({ length: setup.count }, (_, i) => {
      const bot = setup.mode === 'cpu' && i > 0;
      return `<div class="srow"><span class="dot" style="--pc:${PLAYER_COLORS[i]}"></span>
        <span class="who-tag">${bot ? '🤖 Computer' : setup.mode === 'cpu' ? '🧑 You' : `🧑 Player ${i + 1}`}</span>
        <input id="pname${i}" maxlength="14" value="${esc(nameOf(i))}" aria-label="Name of player ${i + 1}" placeholder="Enter name"></div>`;
    }).join('');
    const opt = (v, label) => `<option value="${v}" ${setup.minutes === v ? 'selected' : ''}>${label}</option>`;
    return `<h1 class="logo"><span class="b1">GLOBAL</span> <span class="b2">BILLIONAIRE</span></h1>
      <p class="muted">The world is your market.</p>
      <h5>1 · Who do you want to play with?</h5>
      <div class="mode-row">${modeBtn('cpu', '🤖', 'With Computer', 'You against the computer')}${modeBtn('friends', '🧑‍🤝‍🧑', 'With Friends', 'Everyone on this screen')}</div>
      <h5>2 · How many players?</h5>
      <div class="count-row">${counts}</div>
      <h5>3 · Names</h5>${rows}
      <div class="srow"><span class="small muted">Game length</span><select id="gameLen" aria-label="Game length">
        ${opt('0', 'Full game (last player left wins)')}${opt('30', 'Short game · 30 min (2 cards dealt each)')}
        ${opt('60', 'Short game · 60 min (2 cards dealt each)')}${opt('90', 'Short game · 90 min (2 cards dealt each)')}</select></div>
      <div class="mrow">${Game.hasSave() ? btn('resume', '▶ Continue saved game', 'secondary') : ''}${btn('startGame', '🎲 Start Game', 'primary big')}</div>
      <p class="credit-link"><button type="button" class="linkbtn" data-act="credits">📷 Photo credits &amp; licences</button></p>`;
  }

  function showSetup() {
    $('#modal').dataset.shownOver = '';
    openModal(setupHtml(), { locked: true });
  }

  function startFromSetup() {
    rememberSetupInputs();
    const configs = Array.from({ length: setup.count }, (_, i) => ({
      name: (nameOf(i) || '').trim().slice(0, 14) || defaultName(i),
      isBot: setup.mode === 'cpu' && i > 0,
      color: PLAYER_COLORS[i],
    }));
    closeModal();
    // people sharing one screen sit around the board: turn it to face whoever is playing
    Board3D.setFacingDefault(configs.filter((c) => !c.isBot).length >= 2);
    Game.start(configs, { minutes: Number(setup.minutes) || 0 });
  }

  /* ---------- money: a dollar note flies from the payer to whoever is paid (the bank = board centre) ---------- */
  let noteClock = 0;
  function moneyPoint(id) {
    const el = id === null ? $('#bank-badge') : document.querySelector(`#pc-${id} .cash`);
    const r = (el || $('#stage')).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function flyNote(fromId, toId, amt) {
    if (!amt) return;
    const now = performance.now();
    const delay = Math.max(0, noteClock - now);
    noteClock = now + delay + 450;
    setTimeout(() => {
      const a = moneyPoint(fromId);
      const b = moneyPoint(toId);
      const note = document.createElement('div');
      note.className = 'note';
      const caption = toId === null ? 'Paid to 🏦 Bank' : fromId === null ? 'From 🏦 Bank' : '';
      note.innerHTML = `<span class="note-seal">$</span><span class="note-amt">${money(amt)}</span><span class="note-seal">$</span>${caption ? `<span class="note-cap">${caption}</span>` : ''}`;
      if (fromId === null) bankPulse('out', amt);
      $('#fx').appendChild(note);
      const tilt = (Math.random() - 0.5) * 30;
      const anim = note.animate([
        { transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -50%) scale(0.6) rotate(${tilt}deg)`, opacity: 0 },
        { transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -50%) scale(1.1) rotate(${tilt}deg)`, opacity: 1, offset: 0.15 },
        { transform: `translate(${(a.x + b.x) / 2}px, ${Math.min(a.y, b.y) - 60}px) translate(-50%, -50%) scale(1.15) rotate(${-tilt}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -50%) scale(0.7) rotate(0deg)`, opacity: 0.9 },
      ], { duration: 2000, easing: 'cubic-bezier(.45,.05,.35,1)' });
      // finish on the animation's end, or by timer if the tab was in the background (animations pause there)
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        note.remove();
        if (toId === null) bankPulse('in', amt);
        const cash = toId === null ? null : document.querySelector(`#pc-${toId} .cash`);
        if (cash) { cash.classList.remove('bump'); void cash.offsetWidth; cash.classList.add('bump'); }
      };
      anim.onfinish = done;
      setTimeout(done, 2300);
    }, delay);
  }

  /* ---------- celebration when a player buys a country: confetti + sparkles over the centre card ---------- */
  function celebrate(id) {
    const player = Game.getState().players[id];
    setTimeout(() => {
      const card = document.querySelector('.center-info .ci-card');
      const r = (card || $('#stage')).getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + Math.min(r.height * 0.4, 130);
      const fx = $('#fx');
      const added = [];
      const add = (el) => { fx.appendChild(el); added.push(el); return el; };
      if (card) {
        card.style.setProperty('--oc', player.color);
        card.classList.add('celebrating');
      }

      const ring = add(Object.assign(document.createElement('div'), { className: 'celebrate-ring' }));
      ring.animate([
        { transform: `translate(${cx}px, ${cy}px) scale(0.2)`, opacity: 0.9 },
        { transform: `translate(${cx}px, ${cy}px) scale(5)`, opacity: 0 },
      ], { duration: 1100, easing: 'ease-out' });

      const colors = [player.color, '#ffd54f', '#ffffff', '#ff6f91', '#4dd0e1', '#a5ff8a', '#f2cd5c'];
      for (let n = 0; n < 80; n += 1) {
        const piece = add(Object.assign(document.createElement('div'), { className: 'confetti' }));
        const size = 6 + Math.random() * 7;
        piece.style.cssText = `width:${size}px;height:${size * (Math.random() < 0.5 ? 1 : 0.45)}px;background:${colors[n % colors.length]};${Math.random() < 0.3 ? 'border-radius:50%;' : ''}`;
        const ang = ((-90 + (Math.random() - 0.5) * 210) * Math.PI) / 180;
        const speed = 170 + Math.random() * 340;
        const dx = Math.cos(ang) * speed;
        const peak = Math.sin(ang) * speed;
        const spin = (Math.random() - 0.5) * 1100;
        piece.animate([
          { transform: `translate(${cx}px, ${cy}px) scale(0.2) rotate(0deg)`, opacity: 1 },
          { transform: `translate(${cx + dx}px, ${cy + peak}px) scale(1) rotate(${spin * 0.4}deg)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${cx + dx * 1.2}px, ${cy + peak + 360 + Math.random() * 240}px) scale(1) rotate(${spin}deg)`, opacity: 0 },
        ], { duration: 2400 + Math.random() * 1400, easing: 'cubic-bezier(.2,.7,.3,1)', delay: Math.random() * 180 });
      }
      ['✨', '🎉', '⭐', '🎊', '✨', '💰'].forEach((emoji, k) => {
        const sp = add(Object.assign(document.createElement('div'), { className: 'sparkle', textContent: emoji }));
        const x = cx + (k - 2.5) * (r.width / 7);
        sp.animate([
          { transform: `translate(${x}px, ${cy + 30}px) scale(0.3)`, opacity: 0 },
          { transform: `translate(${x}px, ${cy - 20}px) scale(1.4)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${x}px, ${cy - 110}px) scale(1)`, opacity: 0 },
        ], { duration: 1900, delay: k * 120, easing: 'ease-out' });
      });
      // pieces clean themselves up even if the tab was in the background (animations pause there)
      setTimeout(() => added.forEach((el) => el.remove()), 4600);
      setTimeout(() => { if (card) card.classList.remove('celebrating'); }, 2600);
      Sfx.cheer();
    }, 140);
  }

  /* ---------- rename a player ---------- */
  function showRename(id) {
    const p = Game.getState().players[id];
    if (!p) return;
    openModal(`<h2>✏️ Change name</h2>
      <p class="muted small">New name for <b style="color:${p.color}">${esc(p.name)}</b> (up to 14 letters).</p>
      <div class="srow"><span class="dot" style="--pc:${p.color}"></span>
        <input id="renameInput" data-id="${id}" maxlength="14" value="${esc(p.name)}" aria-label="New name" autocomplete="off"></div>
      <div class="mrow">${btn('closeModal', 'Cancel', 'secondary')}${btn('saveRename', 'Save', 'primary', `data-id="${id}"`)}</div>`);
    setTimeout(() => { const input = $('#renameInput'); if (input) { input.focus(); input.select(); } }, 0);
  }

  function saveRename(id) {
    const input = $('#renameInput');
    if (input) Game.renamePlayer(id, input.value);
    closeModal();
  }

  // The Bank vault flashes and shows +$ / -$ when money arrives or leaves.
  function bankPulse(dir, amt) {
    const bank = $('#bank-badge');
    if (!bank) return;
    bank.classList.remove('in', 'out');
    void bank.offsetWidth;
    bank.classList.add(dir);
    const pop = document.createElement('span');
    pop.className = `bank-pop ${dir}`;
    pop.textContent = `${dir === 'in' ? '+' : '−'}${money(amt)}`;
    bank.appendChild(pop);
    setTimeout(() => pop.remove(), 1600);
  }

  /* ---------- toast ---------- */
  function toast(title, text, color) {
    const el = $('#toast');
    el.innerHTML = `<div class="ttitle">${esc(title)}</div><div>${esc(text)}</div>`;
    el.style.setProperty('--tc', color || '#1565c0');
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3800);
  }

  /* ---------- events ---------- */
  function onAction(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    const idx = Number(b.dataset.idx);
    const s = Game.getState();
    const me = s ? s.players[s.turn].id : null;
    // Before a game exists only the menu buttons work (nothing to roll, buy or manage yet).
    const menuActs = ['closeModal', 'newGame', 'startGame', 'resume', 'count', 'mode', 'rules', 'credits', 'music', 'drawer', 'tab', 'endGame', 'info'];
    if (!s && !menuActs.includes(act)) return;
    const handlers = {
      roll: () => Game.roll(),
      payJail: () => Game.payJail(),
      payJailCard: () => Game.payJailByCard(),
      jailRoll: () => Game.jailRoll(),
      buy: () => Game.buy(),
      skip: () => Game.skipBuy(),
      end: () => Game.endTurn(),
      card: () => Game.playerCard(me),
      passport: () => Game.buyPassport(me),
      build: () => { Game.build(me, idx); refreshInfo(idx); },
      sellHouse: () => { Game.sellHouse(me, idx); refreshInfo(idx); },
      mortgage: () => { Game.mortgage(me, idx); refreshInfo(idx); },
      unmortgage: () => { Game.unmortgage(me, idx); refreshInfo(idx); },
      sell: () => { if (window.confirm(`Sell ${BOARD[idx].name} to the Bank?`)) { Game.sellToBank(me, idx); refreshInfo(idx); } },
      info: () => showTileInfo(idx),
      closeModal,
      rename: () => showRename(Number(b.dataset.id)),
      saveRename: () => saveRename(Number(b.dataset.id)),
      music: () => Music.toggle(),
      newGame: showSetup,
      startGame: startFromSetup,
      resume: () => {
        closeModal();
        if (!Game.resume()) {
          showSetup();
          toast('Saved game nahi khul paya', 'Naya game shuru karo', '#c62828');
          return;
        }
        const st = Game.getState();
        Board3D.setFacingDefault(st.players.filter((p) => !p.isBot).length >= 2);
        Board3D.setFacingSide(Game.sideOf(st.players[st.turn].id));
      },
      count: () => { rememberSetupInputs(); setup.count = Number(b.dataset.n); openModal(setupHtml(), { locked: true }); },
      mode: () => { rememberSetupInputs(); setup.mode = b.dataset.mode; openModal(setupHtml(), { locked: true }); },
      rules: () => openModal(rulesHtml()),
      credits: () => openModal(creditsHtml()),
      drawer: () => $('#side').classList.toggle('open'),
      endGame: () => { if (s && s.phase !== 'gameover' && window.confirm('End the game now and declare the richest player the winner?')) Game.finishGameNow(); },
      tab: () => { sideTab = b.dataset.tab; if (s) render(s); else renderSideEmpty(); },
    };
    if (handlers[act]) handlers[act]();
  }

  function renderSideEmpty() {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === sideTab));
  }

  // Short (timed) game countdown; ends the game when time is up.
  function tickTimer() {
    const s = Game.getState();
    const el = $('#timer');
    if (!s || !s.endsAt || s.phase === 'gameover') { el.textContent = ''; return; }
    const left = Math.max(0, s.endsAt - Date.now());
    const m = Math.floor(left / 60000);
    const sec = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    el.textContent = `⏱️ ${m}:${sec}`;
    if (left === 0 && s.phase !== 'moving') Game.finishGameNow();
  }

  function updateMusicBtn() {
    $('#musicBtn').innerHTML = Music.isOn() ? '🔊 <span class="lbl">Sound</span>' : '🔇 <span class="lbl">Sound off</span>';
  }

  function refreshInfo(idx) {
    if (!$('#modal').classList.contains('hidden')) showTileInfo(idx);
  }

  function init() {
    Board3D.init($('#stage'));
    Board3D.setTileClick(showTileInfo);
    Game.onChange(render);
    Game.onToast(toast);
    Game.onMoney(flyNote);
    Board3D.setRollClick(() => { if (Game.getState()) Game.roll(); });
    // What the board shows before any game starts (for example after closing the start screen with ✕)
    const idle = `<div class="ci-card only-actions" style="--pc:#f2cd5c"><div class="ci-actions"><span class="ci-turn">No game is running</span>
      <div class="btns">${btn('newGame', '🎲 New Game', 'primary big')}</div></div></div>`;
    Board3D.setCenter(idle, 'idle');
    Music.onChange(updateMusicBtn);
    Music.init();
    updateMusicBtn();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal();
      if (e.key === 'Enter' && e.target && e.target.id === 'renameInput') saveRename(Number(e.target.dataset.id));
    });
    // a soft click sound on every button / tile / card tap (the dice have their own rolling sound)
    document.addEventListener('click', (e) => {
      const hit = e.target.closest && e.target.closest('button, .tile, .chip, [data-act]');
      if (!hit || hit.disabled || hit.closest('.die-pos') || hit.classList.contains('roll-hint')) return;
      Sfx.click();
    });
    Game.onCelebrate(celebrate);
    document.addEventListener('click', onAction);
    $('#modal').addEventListener('click', (e) => {
      if (e.target.id === 'modal' && !$('#modal').dataset.locked) closeModal();
    });
    setInterval(tickTimer, 1000);
    showSetup();
  }

  return { init };
})();

UI.init();
