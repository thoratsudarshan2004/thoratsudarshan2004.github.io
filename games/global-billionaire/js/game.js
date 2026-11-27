/* global BOARD, GROUPS, WORLD_CARDS, OPPORTUNITY_CARDS, Board3D, isProperty, round50 */
/* Game rules & state. State is replaced (never mutated) through setState/updatePlayer/updateProp. */

const Game = (() => {
  const SAVE_KEY = 'global-billionaire-save-v1';
  let state = null;
  let onChange = () => {};
  let toast = () => {};
  let moneyFx = () => {};
  let celebrateFx = () => {};

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rollDie = () => 1 + Math.floor(Math.random() * 6);
  const fmt = (n) => `$${Math.abs(n).toLocaleString('en-US')}`;

  /* ---------- state plumbing ---------- */
  function setState(patch) {
    state = { ...state, ...patch };
    persist();
    onChange(state);
  }

  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (err) {
      // Storage can be blocked (private mode); the game keeps working without saving.
    }
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      const ok = parsed && Array.isArray(parsed.players) && parsed.players.length >= 2 && parsed.props && typeof parsed.props === 'object' && Array.isArray(parsed.log);
      return ok ? parsed : null;
    } catch (err) {
      return null;
    }
  }

  function updatePlayer(id, patch) {
    setState({ players: state.players.map((p) => (p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p)) });
  }

  function updateProp(idx, patch) {
    const cur = propOf(idx);
    setState({ props: { ...state.props, [idx]: { ...cur, ...patch } } });
  }

  function log(msg, color = null) {
    setState({ log: [...state.log, { msg, color }].slice(-150) });
  }

  const player = (id) => state.players.find((p) => p.id === id);

  // What the board centre shows: the space the last player stopped on, and what happened there.
  function setLanded(id, idx, note = null) {
    setState({ landed: { idx, player: id, note } });
  }

  function noteLanded(note) {
    if (state.landed) setState({ landed: { ...state.landed, note } });
  }
  const cur = () => state.players[state.turn];
  const active = () => state.players.filter((p) => !p.bankrupt);
  // (works before a game starts too, so tapping a tile on the empty board just shows its card)
  const propOf = (i) => (state && state.props[i]) || { owner: null, houses: 0, mortgaged: false };
  const ownedBy = (id) => BOARD.map((t, i) => i).filter((i) => propOf(i).owner === id);
  const countCountries = (id) => ownedBy(id).filter((i) => BOARD[i].type === 'country').length;

  const groupCount = (id, group) => BOARD.filter((t, i) => t.group === group && propOf(i).owner === id).length;
  const ownsGroup = (id, group) => groupCount(id, group) >= GROUP_DOUBLE_AT;
  const pairIndex = (idx) => BOARD.findIndex((t) => t.name === BOARD[idx].pair);
  const ownsPair = (id, idx) => BOARD[idx].type === 'utility' && propOf(pairIndex(idx)).owner === id;

  function rentFor(idx) {
    const t = BOARD[idx];
    const pr = propOf(idx);
    if (t.type === 'utility') return ownsPair(pr.owner, idx) ? t.pairedRent : t.baseRent;
    const base = t.rents[pr.houses];
    return pr.houses === 0 && ownsGroup(pr.owner, t.group) ? base * 2 : base;
  }

  function netWorth(id) {
    const p = player(id);
    const props = ownedBy(id).reduce((sum, i) => {
      const t = BOARD[i];
      const pr = propOf(i);
      const value = pr.mortgaged ? t.price - t.mortgage : t.price;
      return sum + value + (t.houseCost || 0) * pr.houses;
    }, 0);
    const cardDebt = p.cardDue * CARD_INSTALLMENT;
    return p.cash + props - cardDebt;
  }

  /* ---------- money ---------- */
  function credit(id, amt) {
    updatePlayer(id, (p) => ({ cash: p.cash + amt }));
  }

  function debit(id, amt) {
    updatePlayer(id, (p) => ({ cash: p.cash - amt }));
    settleDebt(id);
  }

  function transfer(fromId, toId, amt) {
    moneyFx(fromId, toId, amt);
    credit(toId, amt);
    debit(fromId, amt);
  }

  // Money paid to / received from the bank, shown as a flying note (null = the bank).
  function payBank(id, amt) {
    moneyFx(id, null, amt);
    debit(id, amt);
  }

  function fromBank(id, amt) {
    moneyFx(null, id, amt);
    credit(id, amt);
  }

  function useCreditCard(id, auto = false) {
    const p = player(id);
    if (!p || p.cardUsed || p.bankrupt) return false;
    updatePlayer(id, { cash: p.cash + CARD_LIMIT, cardUsed: true, cardDue: CARD_INSTALLMENTS });
    log(`💳 ${p.name} ${auto ? 'was forced to use' : 'used'} the Credit Card: +${fmt(CARD_LIMIT)} (repay ${fmt(CARD_INSTALLMENT)} × ${CARD_INSTALLMENTS} at Departure)`, p.color);
    return true;
  }

  function settleDebt(id) {
    if (player(id).cash >= 0) return;
    useCreditCard(id, true);
    const byPrice = ownedBy(id).sort((a, b) => BOARD[a].price - BOARD[b].price);
    byPrice.forEach((i) => {
      if (player(id).cash < 0 && propOf(i).houses === 0 && !propOf(i).mortgaged) mortgage(id, i, true);
    });
    byPrice.forEach((i) => {
      while (player(id).cash < 0 && propOf(i).houses > 0) sellHouse(id, i, true);
      if (player(id).cash < 0 && !propOf(i).mortgaged) mortgage(id, i, true);
    });
    if (player(id).cash < 0) goBankrupt(id);
  }

  function goBankrupt(id) {
    const p = player(id);
    const freed = ownedBy(id).reduce((acc, i) => ({ ...acc, [i]: { owner: null, houses: 0, mortgaged: false } }), {});
    setState({ props: { ...state.props, ...freed } });
    updatePlayer(id, { bankrupt: true, cash: 0, inJail: false });
    log(`💥 ${p.name} is BANKRUPT and retires. The Bank takes the properties and puts them back on sale at the normal price.`, p.color);
    toast('BANKRUPT!', `${p.name} has retired from the game`, '#b71c1c');
    if (active().length === 1) {
      const w = active()[0];
      setState({ phase: 'gameover', winner: w.id });
      log(`🏆 ${w.name} is the GLOBAL BILLIONAIRE!`, w.color);
    }
  }

  /* ---------- property management ---------- */
  function canManage(id) {
    const p = player(id);
    return Boolean(p) && !p.bankrupt && cur().id === id && ['roll', 'jail', 'buy', 'end'].includes(state.phase);
  }

  function buy() {
    if (state.phase !== 'buy' || !state.pending) return;
    const p = cur();
    const t = BOARD[state.pending.idx];
    if (p.cash < t.price) return;
    const idx = state.pending.idx;
    moneyFx(p.id, null, t.price);
    updatePlayer(p.id, { cash: p.cash - t.price });
    updateProp(idx, { owner: p.id, houses: 0, mortgaged: false });
    log(`🏷️ ${p.name} bought ${t.name} for ${fmt(t.price)}`, p.color);
    noteLanded(`Bought for ${fmt(t.price)}`);
    if (state.landed) setState({ landed: { ...state.landed, bought: true } });
    setState({ pending: null, phase: 'end' });
    celebrateFx(p.id, idx);
    autoEndTurn(3600); // stay a little longer so everyone can enjoy the celebration
  }

  // Players can be renamed at any time (the name shows on the panel, in the log and on property cards).
  function renamePlayer(id, name) {
    const clean = String(name || '').trim().slice(0, 14);
    const p = player(id);
    if (!p || !clean || clean === p.name) return false;
    updatePlayer(id, { name: clean });
    log(`✏️ ${p.name} is now called ${clean}`, p.color);
    return true;
  }

  function skipBuy() {
    if (state.phase !== 'buy') return;
    log(`${cur().name} did not buy ${BOARD[state.pending.idx].name}`, cur().color);
    noteLanded('Did not buy — still for sale');
    setState({ pending: null, phase: 'end' });
    autoEndTurn(1400);
  }

  function build(id, idx) {
    const t = BOARD[idx];
    const pr = propOf(idx);
    const p = player(id);
    if (!canManage(id) || t.type !== 'country' || pr.owner !== id || pr.mortgaged || pr.houses >= MAX_BUILD) return;
    if (p.cash < t.houseCost) return;
    updatePlayer(id, { cash: p.cash - t.houseCost });
    updateProp(idx, { houses: pr.houses + 1 });
    log(`${pr.houses + 1 === MAX_BUILD ? '🏨 Hotel' : '🏠 House'} built on ${t.name} by ${p.name} (${fmt(t.houseCost)})`, p.color);
  }

  function sellHouse(id, idx, forced = false) {
    const t = BOARD[idx];
    const pr = propOf(idx);
    if ((!forced && !canManage(id)) || pr.owner !== id || pr.houses <= 0) return;
    const refund = round50(t.houseCost / 2);
    updatePlayer(id, (p) => ({ cash: p.cash + refund }));
    updateProp(idx, { houses: pr.houses - 1 });
    log(`${player(id).name} sold a building on ${t.name} for ${fmt(refund)}`, player(id).color);
  }

  function mortgage(id, idx, forced = false) {
    const t = BOARD[idx];
    const pr = propOf(idx);
    if ((!forced && !canManage(id)) || pr.owner !== id || pr.mortgaged || pr.houses > 0) return;
    updatePlayer(id, (p) => ({ cash: p.cash + t.mortgage }));
    updateProp(idx, { mortgaged: true });
    log(`🏦 ${player(id).name} mortgaged ${t.name} for ${fmt(t.mortgage)}`, player(id).color);
  }

  const liftCost = (idx) => BOARD[idx].mortgage;

  function unmortgage(id, idx) {
    const pr = propOf(idx);
    const cost = liftCost(idx);
    if (!canManage(id) || pr.owner !== id || !pr.mortgaged || player(id).cash < cost) return;
    updatePlayer(id, (p) => ({ cash: p.cash - cost }));
    updateProp(idx, { mortgaged: false });
    log(`${player(id).name} lifted the mortgage on ${BOARD[idx].name} (${fmt(cost)})`, player(id).color);
  }

  const sellValue = (idx) => {
    const t = BOARD[idx];
    const pr = propOf(idx);
    const base = round50(t.price * 0.75) - (pr.mortgaged ? liftCost(idx) : 0);
    return Math.max(0, base) + round50((t.houseCost || 0) / 2) * pr.houses;
  };

  function sellToBank(id, idx) {
    const pr = propOf(idx);
    if (!canManage(id) || pr.owner !== id) return;
    const value = sellValue(idx);
    updatePlayer(id, (p) => ({ cash: p.cash + value }));
    updateProp(idx, { owner: null, houses: 0, mortgaged: false });
    log(`${player(id).name} sold ${BOARD[idx].name} to the Bank for ${fmt(value)}`, player(id).color);
  }

  function buyPassport(id) {
    const p = player(id);
    if (!canManage(id) || p.hasPassport || p.cash < PASSPORT_FEE) return;
    updatePlayer(id, { cash: p.cash - PASSPORT_FEE, hasPassport: true, passportRounds: 0 });
    log(`🛂 ${p.name} got the Passport back for ${fmt(PASSPORT_FEE)}`, p.color);
  }

  function playerCard(id) {
    if (!canManage(id)) return;
    useCreditCard(id);
  }

  function payJailByCard() {
    const p = cur();
    if (state.phase !== 'jail' || p.cardUsed) return;
    useCreditCard(p.id);
    updatePlayer(p.id, (q) => ({ cash: q.cash - JAIL_CARD_FINE, inJail: false, jailTries: 0 }));
    log(`🔓 ${p.name} paid ${fmt(JAIL_CARD_FINE)} from the Credit Card and left Jail`, p.color);
    setState({ phase: 'roll' });
  }

  /* ---------- movement ---------- */
  function onPassStart(id) {
    const p = player(id);
    const patch = { cash: p.cash + PASS_START_BONUS, rounds: p.rounds + 1 };
    let msg = `🛫 ${p.name} passed Departure: +${fmt(PASS_START_BONUS)}`;
    if (!p.hasPassport) {
      const pr = p.passportRounds + 1;
      Object.assign(patch, pr >= PASSPORT_ROUNDS ? { hasPassport: true, passportRounds: 0 } : { passportRounds: pr });
      if (pr >= PASSPORT_ROUNDS) msg += ` · Passport returned after ${PASSPORT_ROUNDS} rounds`;
    }
    if (p.cardDue > 0) {
      if (patch.cash >= CARD_INSTALLMENT) {
        const left = p.cardDue - 1;
        Object.assign(patch, { cash: patch.cash - CARD_INSTALLMENT, cardDue: left });
        msg += ` · Card installment ${fmt(CARD_INSTALLMENT)} paid (${left} left)`;
        if (left === 0) {
          // fully repaid: the card is as good as new and can be used again
          Object.assign(patch, { cardUsed: false, cardRenewals: (p.cardRenewals || 0) + 1 });
          msg += ' · 💳 Credit Card fully repaid — you can use it again';
          toast('💳 Credit Card paid off', `${p.name} can use the card again (+${fmt(CARD_LIMIT)})`, p.color);
        }
      } else {
        patch.jailPending = true;
        msg += ' · Could not pay card installment → JAIL';
      }
    }
    moneyFx(null, id, PASS_START_BONUS);
    updatePlayer(id, patch);
    log(msg, p.color);
  }

  async function moveSteps(id, steps) {
    const start = player(id).pos;
    const path = Array.from({ length: steps }, (_, n) => (start + n + 1) % BOARD_SIZE);
    await Board3D.animateMove(id, path, (tileIdx) => {
      updatePlayer(id, { pos: tileIdx });
      if (tileIdx === 0) onPassStart(id);
    });
  }

  async function sendToJail(id, reason = 'Sent to Jail') {
    const p = player(id);
    updatePlayer(id, { pos: JAIL_INDEX, inJail: true, jailTries: 0, jailPending: false });
    setLanded(id, JAIL_INDEX, reason);
    log(`🚔 ${p.name} goes to JAIL`, p.color);
    await Board3D.animateJump(id, JAIL_INDEX);
  }

  /* ---------- landing ---------- */
  async function resolveLanding(id, total) {
    const p = player(id);
    if (p.jailPending) {
      await sendToJail(id, 'Missed a $2,000 credit card instalment → Jail');
      return 'end';
    }
    const t = BOARD[p.pos];
    setLanded(id, p.pos);
    const others = active().filter((o) => o.id !== id);
    switch (t.type) {
      case 'country':
      case 'utility':
        return landOnProperty(id, p.pos);
      case 'opportunity':
        return applyCard(id, OPPORTUNITY_CARDS[total], 'OPPORTUNITY', total, '#c9a227');
      case 'world':
        return applyCard(id, WORLD_CARDS[total], 'WORLD', total, '#00897b');
      case 'custom': {
        const amt = Math.min(CUSTOM_PER_COUNTRY * countCountries(id), CUSTOM_MAX);
        toast('CUSTOMS DUTY', amt ? `Pay ${fmt(amt)} to the Bank` : 'You own no countries — nothing to pay', '#5d4037');
        log(`🛃 ${p.name} paid Customs Duty ${fmt(amt)}`, p.color);
        noteLanded(`Paid ${fmt(amt)} Customs Duty (${countCountries(id)} countries owned)`);
        if (amt) payBank(id, amt);
        return 'end';
      }
      case 'travel': {
        const amt = Math.min(TRAVEL_PER_COUNTRY * countCountries(id), TRAVEL_MAX);
        toast('TRAVEL DUTY', amt ? `Pay ${fmt(amt)} to the Bank` : 'You own no countries — nothing to pay', '#5d4037');
        log(`🧳 ${p.name} paid Travel Duty ${fmt(amt)}`, p.color);
        noteLanded(`Paid ${fmt(amt)} Travel Duty (${countCountries(id)} countries owned)`);
        if (amt) payBank(id, amt);
        return 'end';
      }
      case 'party':
        toast('PARTY HOUSE 🎉', `Collect ${fmt(PARTY_AMOUNT)} from each player`, '#6a1b9a');
        log(`🎉 ${p.name} collects ${fmt(PARTY_AMOUNT)} from each player`, p.color);
        noteLanded(`Collected ${fmt(PARTY_AMOUNT)} from each other player`);
        others.forEach((o) => transfer(o.id, id, PARTY_AMOUNT));
        return 'end';
      case 'resort':
        toast('RESORT 🏖️', `Give ${fmt(RESORT_AMOUNT)} to each player`, '#00838f');
        log(`🏖️ ${p.name} gives ${fmt(RESORT_AMOUNT)} to each player`, p.color);
        noteLanded(`Paid ${fmt(RESORT_AMOUNT)} to each other player`);
        others.forEach((o) => transfer(id, o.id, RESORT_AMOUNT));
        return 'end';
      case 'jail':
        toast('JAIL 🚔', `${p.name} landed on Jail`, '#37474f');
        await sendToJail(id, 'Landed on Jail');
        return 'end';
      default:
        return 'end';
    }
  }

  function landOnProperty(id, idx) {
    const p = player(id);
    const t = BOARD[idx];
    const pr = propOf(idx);
    if (pr.owner === null) {
      setState({ pending: { idx } });
      return 'buy';
    }
    if (pr.owner === id) {
      log(`${p.name} is visiting own property ${t.name}`, p.color);
      noteLanded('Visiting own property — no rent');
      return 'end';
    }
    const owner = player(pr.owner);
    if (pr.mortgaged) {
      log(`${t.name} is mortgaged — no rent`, p.color);
      noteLanded('Mortgaged — no rent to pay');
      return 'end';
    }
    if (!owner.hasPassport) {
      toast('NO RENT', `${owner.name} has no Passport, so cannot collect rent`, '#455a64');
      log(`🛂 ${owner.name} has no Passport — ${p.name} pays no rent`, owner.color);
      noteLanded(`${owner.name} has no passport — no rent`);
      return 'end';
    }
    const rent = rentFor(idx);
    toast(`RENT · ${t.name}`, `${p.name} pays ${fmt(rent)} to ${owner.name}`, owner.color);
    log(`💸 ${p.name} paid rent ${fmt(rent)} to ${owner.name} for ${t.name}`, p.color);
    noteLanded(`Paid ${fmt(rent)} rent to ${owner.name}`);
    transfer(id, owner.id, rent);
    return 'end';
  }

  async function applyCard(id, card, deck, total, color) {
    const p = player(id);
    const others = active().filter((o) => o.id !== id);
    toast(`${deck} · ${total}`, card.text, color);
    log(`${deck === 'WORLD' ? '🌍' : '🚪'} ${deck} (${total}) — ${p.name}: ${card.text}`, p.color);
    noteLanded(`${deck} · roll ${total}: ${card.text}`);
    switch (card.act) {
      case 'receive':
        fromBank(id, card.amt);
        break;
      case 'pay':
        payBank(id, card.amt);
        break;
      case 'collectEach':
        others.forEach((o) => transfer(o.id, id, card.amt));
        break;
      case 'jail':
        await sleep(1100);
        await sendToJail(id, `${deck} · roll ${total}: Go to Jail`);
        break;
      case 'passport':
        if (p.hasPassport) updatePlayer(id, { hasPassport: false, passportRounds: 0 });
        break;
      case 'party':
        await sleep(1100);
        await moveSteps(id, (PARTY_INDEX - player(id).pos + BOARD_SIZE) % BOARD_SIZE);
        if (player(id).jailPending) {
          await sendToJail(id);
          break;
        }
        setLanded(id, PARTY_INDEX, `${deck} · roll ${total}: moved here and collected ${fmt(PARTY_AMOUNT)} from each other player`);
        active().filter((o) => o.id !== id).forEach((o) => transfer(o.id, id, PARTY_AMOUNT));
        break;
      case 'repair': {
        const builds = ownedBy(id).map((i) => propOf(i).houses);
        const houses = builds.filter((h) => h > 0 && h < MAX_BUILD).reduce((a, h) => a + h, 0);
        const hotels = builds.filter((h) => h >= MAX_BUILD).length;
        const amt = houses * card.house + hotels * card.hotel;
        log(`Repairs: ${houses} houses, ${hotels} hotels → ${fmt(amt)}`, p.color);
        if (amt) payBank(id, amt);
        break;
      }
      default:
        break;
    }
    return 'end';
  }

  /* ---------- turn flow ---------- */
  /*
   * Where a player "sits" around the board (0 = bottom of the screen, then clockwise).
   * Playing alone against the computer, the one human always sits at the bottom of their own screen,
   * so their dice always come from the bottom; computers take the other sides.
   * With friends on one screen, everyone sits around the board in turn order.
   */
  const SIDE_ORDER = { 2: ['bottom', 'top'], 3: ['bottom', 'left', 'right'], 4: ['bottom', 'left', 'top', 'right'] };
  function sideOf(p) {
    const order = SIDE_ORDER[state.players.length] || SIDE_ORDER[4];
    return order[seatOf(p)] || 'bottom';
  }

  function seatOf(p) {
    const humans = state.players.filter((q) => !q.isBot);
    if (humans.length !== 1) return state.players.indexOf(p);
    if (!p.isBot) return 0;
    return state.players.filter((q) => q.isBot).indexOf(p) + 1;
  }

  async function rollOnce() {
    const a = rollDie();
    const b = rollDie();
    await Board3D.rollDice(a, b, sideOf(cur()), cur().color);
    await sleep(600); // let everyone read the dice before the token moves
    setState({ lastRoll: [a, b] });
    return a + b;
  }

  async function moveAndResolve(id, total) {
    await moveSteps(id, total);
    await sleep(700);
    const res = await resolveLanding(id, total);
    finish(res);
  }

  function finish(res) {
    if (state.phase === 'gameover') return;
    if (cur().bankrupt) {
      setState({ phase: 'end', pending: null });
      setTimeout(endTurn, 2200);
      return;
    }
    setState({ phase: res === 'buy' ? 'buy' : 'end' });
    autoEndTurn();
  }

  async function roll() {
    if (state.phase !== 'roll') return;
    const p = cur();
    setState({ phase: 'moving' });
    const total = await rollOnce();
    log(`🎲 ${p.name} rolled ${state.lastRoll[0]} + ${state.lastRoll[1]} = ${total}`, p.color);
    await moveAndResolve(p.id, total);
  }

  function payJail() {
    const p = cur();
    if (state.phase !== 'jail' || p.cash < JAIL_FINE) return;
    updatePlayer(p.id, { cash: p.cash - JAIL_FINE, inJail: false, jailTries: 0 });
    log(`🔓 ${p.name} paid ${fmt(JAIL_FINE)} and left Jail`, p.color);
    setState({ phase: 'roll' });
  }

  async function jailRoll() {
    if (state.phase !== 'jail') return;
    const p = cur();
    setState({ phase: 'moving' });
    const total = await rollOnce();
    if (total === 12) {
      toast('FREE! 🎉', `${p.name} threw 12 and is out of Jail`, '#2e7d32');
      log(`🔓 ${p.name} threw 12 — out of Jail!`, p.color);
      updatePlayer(p.id, { inJail: false, jailTries: 0 });
      await moveAndResolve(p.id, total);
      return;
    }
    const tries = p.jailTries + 1;
    if (tries >= JAIL_MAX_TRIES) {
      log(`${p.name} failed 3 times (rolled ${total}) — pays ${fmt(JAIL_FINE)} and leaves Jail`, p.color);
      updatePlayer(p.id, { inJail: false, jailTries: 0 });
      debit(p.id, JAIL_FINE);
      if (cur().bankrupt) {
        finish('end');
        return;
      }
      await moveAndResolve(p.id, total);
      return;
    }
    updatePlayer(p.id, { jailTries: tries });
    log(`🔒 ${p.name} rolled ${total} — still in Jail (${tries}/${JAIL_MAX_TRIES})`, p.color);
    setState({ phase: 'end' });
    autoEndTurn();
  }

  const AUTO_END_MS = 2600;
  function autoEndTurn(delay = AUTO_END_MS) {
    const p = cur();
    if (!p || p.isBot || state.phase !== 'end') return;
    setTimeout(() => {
      if (state.phase === 'end' && cur().id === p.id) endTurn();
    }, delay);
  }

  function nextTurnIndex() {
    const n = state.players.length;
    for (let step = 1; step <= n; step += 1) {
      const idx = (state.turn + step) % n;
      if (!state.players[idx].bankrupt) return idx;
    }
    return state.turn;
  }

  function endTurn() {
    if (state.phase === 'gameover') return;
    if (state.phase !== 'end' && !cur().bankrupt) return;
    setState({ turn: nextTurnIndex(), pending: null });
    startTurn();
  }

  function startTurn() {
    const p = cur();
    setState({ phase: p.inJail ? 'jail' : 'roll' });
    if (p.isBot) runBot(p.id);
  }

  /* ---------- computer player ---------- */
  async function runBot(id) {
    for (let guard = 0; guard < 25; guard += 1) {
      await sleep(1400);
      if (state.phase === 'gameover' || cur().id !== id) return;
      const p = cur();
      if (state.phase === 'jail') {
        if (p.cash > 4000) payJail(); else await jailRoll();
      } else if (state.phase === 'roll') {
        if (!p.hasPassport && p.cash > 15000) buyPassport(id);
        await botPrepare(id);
        if (state.phase === 'gameover' || cur().id !== id) return;
        await roll();
      } else if (state.phase === 'buy') {
        const t = BOARD[state.pending.idx];
        if (p.cash - t.price >= 2500) buy(); else skipBuy();
      } else if (state.phase === 'end') {
        // Nothing more to do this turn (the computer never builds on the turn it buys).
        await sleep(800);
        endTurn();
        return;
      }
    }
  }

  /*
   * Before rolling, the computer may lift a mortgage and put up ONE house/hotel - but only on a colour
   * group where it owns 3 or more countries (the same condition that doubles rent in the rules).
   * It builds only at the start of its own turn - never in the turn it buys a country - and the
   * toast + pause let everyone see it happen.
   */
  async function botPrepare(id) {
    ownedBy(id).forEach((i) => {
      if (propOf(i).mortgaged && player(id).cash > liftCost(i) + 8000) unmortgage(id, i);
    });
    const options = ownedBy(id)
      .filter((i) => BOARD[i].type === 'country' && !propOf(i).mortgaged && propOf(i).houses < MAX_BUILD)
      .filter((i) => ownsGroup(id, BOARD[i].group)) // only once it owns 3+ countries of that colour
      .filter((i) => player(id).cash > BOARD[i].houseCost + 7000)
      .sort((a, b) => propOf(a).houses - propOf(b).houses || BOARD[a].houseCost - BOARD[b].houseCost);
    if (!options.length) return;
    const i = options[0];
    const before = propOf(i).houses;
    build(id, i);
    if (propOf(i).houses > before) {
      const p = player(id);
      toast(propOf(i).houses >= MAX_BUILD ? '🏨 Hotel built' : '🏠 House built', `${p.name} built on ${BOARD[i].name}`, p.color);
      await sleep(1800);
    }
  }

  /* ---------- setup ---------- */
  function start(configs, opts = {}) {
    const rolls = configs.map(() => rollDie() + rollDie());
    const order = configs.map((c, i) => ({ ...c, r: rolls[i] })).sort((a, b) => b.r - a.r);
    const players = order.map((c, id) => ({
      id, name: c.name, color: c.color, isBot: c.isBot,
      cash: START_CASH, pos: 0, rounds: 0, bankrupt: false,
      inJail: false, jailTries: 0, jailPending: false,
      hasPassport: true, passportRounds: 0,
      cardUsed: false, cardDue: 0,
    }));
    const endsAt = opts.minutes ? Date.now() + opts.minutes * 60000 : null;
    state = { players, props: {}, turn: 0, phase: 'roll', pending: null, lastRoll: null, log: [], winner: null, endsAt, landed: null };
    Board3D.createPawns(players.map((p) => ({ slot: p.id, color: p.color, pos: 0 })));
    log(`Each player gets ${fmt(START_CASH)} cash, a ${fmt(CARD_LIMIT)} Credit Card and a Passport.`);
    if (endsAt) dealShortGame();
    order.forEach((c) => log(`🎲 ${c.name} rolled ${c.r} for the starting order`, c.color));
    log(`▶️ ${players[0].name} starts (highest roll), play goes clockwise.`, players[0].color);
    startTurn();
  }

  // Shorter game: the banker deals two property cards to each player, who pay the printed price.
  function dealShortGame() {
    const deck = BOARD.map((t, i) => i).filter((i) => isProperty(BOARD[i])).sort(() => Math.random() - 0.5);
    state.players.forEach((p, n) => {
      deck.slice(n * 2, n * 2 + 2).forEach((i) => {
        updatePlayer(p.id, (q) => ({ cash: q.cash - BOARD[i].price }));
        updateProp(i, { owner: p.id, houses: 0, mortgaged: false });
        log(`🃏 ${p.name} was dealt ${BOARD[i].name} and paid ${fmt(BOARD[i].price)}`, p.color);
      });
    });
    log(`⏱️ Short game: it ends in ${Math.round((state.endsAt - Date.now()) / 60000)} minutes.`);
  }

  function resume() {
    const saved = readSave();
    if (!saved) return false;
    try {
      state = { ...saved, phase: saved.phase === 'moving' ? 'end' : saved.phase };
      Board3D.createPawns(state.players.map((p) => ({ slot: p.id, color: p.color, pos: p.pos })));
      setState({});
      if (state.phase !== 'gameover' && cur().isBot) runBot(cur().id);
      autoEndTurn();
      return true;
    } catch (err) {
      // A broken or very old save must never block the game: throw it away and let the player start fresh.
      state = null;
      try {
        localStorage.removeItem(SAVE_KEY);
      } catch (e) {
        // storage blocked: nothing to remove
      }
      return false;
    }
  }

  function finishGameNow() {
    if (!state || state.phase === 'gameover') return;
    const ranking = active().sort((a, b) => netWorth(b.id) - netWorth(a.id));
    setState({ phase: 'gameover', winner: ranking[0].id });
    log(`🏆 Game ended. ${ranking[0].name} is the GLOBAL BILLIONAIRE!`, ranking[0].color);
  }

  return {
    start, resume, hasSave: () => Boolean(readSave()), finishGameNow,
    roll, payJail, payJailByCard, jailRoll, buy, skipBuy, endTurn,
    build, sellHouse, mortgage, unmortgage, sellToBank, buyPassport, playerCard,
    rentFor, netWorth, ownedBy, propOf, ownsGroup, ownsPair, groupCount, liftCost, sellValue, canManage,
    getState: () => state,
    sideOf: (id) => sideOf(player(id)),
    onMoney: (fn) => { moneyFx = fn; },
    onCelebrate: (fn) => { celebrateFx = fn; },
    renamePlayer,
    onChange: (fn) => { onChange = fn; },
    onToast: (fn) => { toast = fn; },
  };
})();
