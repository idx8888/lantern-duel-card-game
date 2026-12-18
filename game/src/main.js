// Lantern Duel — a three-lane card duel against the Keeper.
// Each round: you play cards into lanes (energy limits you), the Keeper plays the plan
// it telegraphed in the intent panel, then every lane clashes — creatures fight what's
// opposite them, and an unblocked creature hits the hero. First hero to 0 life loses.
// Playing a second card of a faction in one turn Kindles it (+1/+1). Mouse or keyboard:
// 1–7 pick a card, Q/W/E choose a lane, Enter ends the turn, C cycles a card away.

import { CARDS, FACTIONS, festivalDeck, instantiate } from './cards.js';
import { rng, shuffled, drawCards } from './deck.js';
import { planTurn, describePlan } from './ai.js';
import { render, floatNum, toast, confetti, lanterns } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

let state = null;

function freshSide(rand) {
  return {
    life: 20, maxLife: 20, energy: 0, maxEnergy: 3,
    deck: shuffled(festivalDeck(), rand), hand: [], discard: [],
    lanes: [null, null, null], fatigue: 0, playedFactions: [], cycled: false,
  };
}

function log(html, cls = '') { state.log.push({ html, cls }); }
function foeOf(side) { return side === state.you ? state.foe : state.you; }
function nameOf(side) { return side === state.you ? 'You' : 'The Keeper'; }
function draw() { render(state, handlers); }
function cardDom(card) { return document.querySelector(`[data-uid="${card.uid}"]`); }
function heroDom(side) { return $(side === state.you ? 'you-panel' : 'foe-panel'); }

function doDraw(side, n, quiet = false) {
  for (const ev of drawCards(side, n, state.rand, instantiate)) {
    if (ev.type === 'draw' && side === state.you && !quiet) sfx.draw();
    if (ev.type === 'burn') log(`${nameOf(side)} burned <b>${ev.card.def.name}</b> (hand full).`);
    if (ev.type === 'fatigue') log(`${nameOf(side)} took <b>${ev.amount} fatigue</b> — deck empty!`, side === state.you ? 'bad' : 'good');
    if (ev.type === 'reshuffle') log(`${nameOf(side)} shuffled the discard back in.`);
  }
}

function strongest(cards) {
  return cards.filter(Boolean).sort((a, b) => b.atk - a.atk || b.hp - a.hp)[0] || null;
}

async function damageCreature(card, amount, owner) {
  card.hp -= amount;
  const el = cardDom(card);
  if (el) { el.classList.add('hit'); floatNum(el, `-${amount}`); }
  sfx.hit();
  log(`<b>${card.def.name}</b> took ${amount} damage${card.hp <= 0 ? ' and fell' : ` (${card.hp} ♥ left)`}.`);
  draw();
  await sleep(SHOT ? 0 : 420);
  await sweepDeaths();
}

async function sweepDeaths() {
  let any = false;
  for (const side of [state.you, state.foe]) {
    for (let lane = 0; lane < 3; lane++) {
      const card = side.lanes[lane];
      if (card && card.hp <= 0) {
        const el = cardDom(card);
        if (el) el.classList.add('dying');
        sfx.die();
        side.lanes[lane] = null;
        side.discard.push(card.def.id);
        any = true;
      }
    }
  }
  if (any) { await sleep(SHOT ? 0 : 380); draw(); }
}

function damageHero(side, amount, source) {
  side.life -= amount;
  floatNum(heroDom(side), `-${amount}`);
  sfx.face();
  log(`${source} hit ${side === state.you ? 'you' : 'the Keeper'} for <b>${amount}</b>.`, side === state.you ? 'bad' : 'good');
  draw();
}

function healHero(side, amount) {
  const healed = Math.min(amount, side.maxLife - side.life);
  side.life += healed;
  if (healed > 0) { floatNum(heroDom(side), `+${healed} ♥`, 'heal'); sfx.heal(); }
  log(`${nameOf(side)} mended <b>${healed} life</b>.`, side === state.you ? 'good' : '');
}

/** Play a card from `side`'s hand. lane is required for creatures and aimed spells. */
async function playCard(side, card, lane) {
  const foe = foeOf(side);
  side.hand.splice(side.hand.indexOf(card), 1);
  side.energy -= card.def.cost;
  if (side === state.you) state.stats.played++;
  const kindled = card.def.faction !== 'neutral' && side.playedFactions.includes(card.def.faction);
  side.playedFactions.push(card.def.faction);
  const faction = FACTIONS[card.def.faction];

  if (card.def.fx.spell) {
    log(`${nameOf(side)} cast <b>${card.def.name}</b> ${faction.shape}.`);
    sfx.spell();
    draw();
    await sleep(SHOT ? 0 : 360);
    await resolveSpell(side, card, lane);
    return;
  }

  if (kindled) {
    card.atk += 1; card.hp += 1; card.maxHp += 1; card.kindled = true;
    toast(`Kindled! ${card.def.name} +1/+1 ${faction.shape}`);
    sfx.kindle();
  }
  side.lanes[lane] = card;
  log(`${nameOf(side)} played <b>${card.def.name}</b> ${faction.shape} (${card.atk}⚔/${card.hp}♥) into lane ${lane + 1}.`);
  sfx.play(side.playedFactions.length - 1);
  draw();
  await sleep(SHOT ? 0 : 420);

  const fx = card.def.fx;
  if (fx.spark) {
    const target = strongest(foe.lanes);
    if (target) await damageCreature(target, fx.spark, foe);
    else damageHero(foe, fx.spark, `<b>${card.def.name}</b>'s spark`);
  }
  if (fx.mend) { healHero(side, fx.mend); draw(); await sleep(SHOT ? 0 : 300); }
  if (fx.draw) { doDraw(side, fx.draw); draw(); }
}

async function resolveSpell(side, card, lane) {
  const foe = foeOf(side);
  switch (card.def.fx.spell) {
    case 'flare': {
      const target = lane !== null ? foe.lanes[lane] : strongest(foe.lanes);
      if (target) await damageCreature(target, 3, foe);
      else damageHero(foe, 3, '<b>Flare</b>');
      break;
    }
    case 'chain': {
      const targets = foe.lanes.filter(Boolean);
      if (!targets.length) { log('<b>Chain Spark</b> crackled over an empty board.'); break; }
      for (const t of targets) { t.hp -= 2; const el = cardDom(t); if (el) { el.classList.add('hit'); floatNum(el, '-2'); } }
      sfx.hit();
      log(`<b>Chain Spark</b> zapped ${targets.length} creature${targets.length > 1 ? 's' : ''} for 2.`);
      draw();
      await sleep(SHOT ? 0 : 480);
      await sweepDeaths();
      break;
    }
    case 'roots': {
      const target = lane !== null ? side.lanes[lane] : strongest(side.lanes);
      if (target) {
        target.atk += 2; target.hp += 2; target.maxHp += 2;
        floatNum(cardDom(target), '+2/+2', 'heal');
        log(`<b>Deep Roots</b> grew ${target.def.name} to ${target.atk}⚔/${target.hp}♥.`);
        sfx.heal();
      }
      draw();
      await sleep(SHOT ? 0 : 360);
      break;
    }
    case 'riptide': {
      const target = lane !== null ? foe.lanes[lane] : strongest(foe.lanes);
      if (target) {
        foe.lanes[foe.lanes.indexOf(target)] = null;
        if (foe.hand.length < 7) foe.hand.push(instantiate(target.def.id));
        else foe.discard.push(target.def.id);
        log(`<b>Riptide</b> swept ${target.def.name} back to ${foe === state.you ? 'your' : "the Keeper's"} hand.`);
        sfx.spell();
      }
      doDraw(side, 1);
      draw();
      await sleep(SHOT ? 0 : 360);
      break;
    }
  }
  side.discard.push(card.def.id);
  draw();
}

/* ---------------- clash ---------------- */

async function clashLane(lane) {
  const mine = state.you.lanes[lane];
  const theirs = state.foe.lanes[lane];
  if (!mine && !theirs) return;
  if (mine && !theirs) { damageHero(state.foe, mine.atk, `<b>${mine.def.name}</b>`); state.stats.damage += mine.atk; await sleep(SHOT ? 0 : 520); return; }
  if (theirs && !mine) { damageHero(state.you, theirs.atk, `<b>${theirs.def.name}</b>`); await sleep(SHOT ? 0 : 520); return; }

  const strike = (attacker, defender) => {
    const dealt = Math.max(0, attacker.atk - (defender.def.fx.guard ? 1 : 0));
    defender.hp -= dealt;
    const el = cardDom(defender);
    if (el) { el.classList.add('hit'); floatNum(el, `-${dealt}`); }
    return dealt;
  };
  const aSwift = !!mine.def.fx.swift, bSwift = !!theirs.def.fx.swift;
  sfx.hit();
  if (aSwift !== bSwift) {
    const [first, second] = aSwift ? [mine, theirs] : [theirs, mine];
    const dealt = strike(first, second);
    log(`Lane ${lane + 1}: <b>${first.def.name}</b> struck first for ${dealt}${second.hp <= 0 ? ` — ${second.def.name} fell before answering` : ''}.`);
    draw();
    await sleep(SHOT ? 0 : 560);
    if (second.hp > 0) {
      const back = strike(second, first);
      log(`<b>${second.def.name}</b> answered for ${back}.`);
      draw();
      await sleep(SHOT ? 0 : 500);
    }
  } else {
    const dealtA = strike(mine, theirs);
    const dealtB = strike(theirs, mine);
    log(`Lane ${lane + 1}: <b>${mine.def.name}</b> and <b>${theirs.def.name}</b> clashed (${dealtA} vs ${dealtB}).`);
    draw();
    await sleep(SHOT ? 0 : 620);
  }
  await sweepDeaths();
}

function checkEnd() {
  if (state.you.life > 0 && state.foe.life > 0) return false;
  state.phase = 'over';
  const won = state.foe.life <= 0 && state.you.life > state.foe.life;
  showEnd(won);
  return true;
}

/* ---------------- round flow ---------------- */

function aiView() {
  return {
    hand: state.foe.hand, energy: state.foe.energy,
    mine: state.foe.lanes, foe: state.you.lanes,
    myLife: state.foe.life, foeLife: state.you.life,
    difficulty: state.difficulty, rand: state.rand,
  };
}

function startRound(first = false) {
  const { you, foe } = state;
  you.maxEnergy = Math.min(3 + state.round - 1, 8);
  foe.maxEnergy = Math.min(3 + state.round - 1 + (state.difficulty === 'ruthless' ? 1 : 0), 9);
  you.energy = you.maxEnergy;
  foe.energy = foe.maxEnergy;
  you.playedFactions = []; foe.playedFactions = [];
  you.cycled = false;
  state.selected = null;
  if (!first) { doDraw(you, 1); doDraw(foe, 1, true); }
  state.plan = planTurn(aiView());
  state.intentHtml = describePlan(state.plan);
  state.phase = 'player';
  state.hintHtml = 'Pick a card, then a lane. Same-faction pairs <b>Kindle</b> (+1/+1).';
  log(`— Round ${state.round}: your turn (${you.energy} energy) —`);
  sfx.turn();
  draw();
  checkEnd();
}

async function endTurn() {
  if (state.phase !== 'player') return;
  state.selected = null;
  state.phase = 'foe';
  state.hintHtml = 'The Keeper plays its telegraphed plan…';
  draw();
  await sleep(SHOT ? 0 : 650);

  // Execute the telegraphed plan where still legal, then adapt with any energy left.
  const planned = state.plan.filter((p) => state.foe.hand.includes(p.card));
  for (const play of planned) {
    if (state.foe.energy < play.card.def.cost) continue;
    let lane = play.lane;
    if (lane !== null && state.foe.lanes[lane]) lane = [0, 1, 2].find((l) => !state.foe.lanes[l]) ?? null;
    if (lane === null && !play.card.def.fx.spell) continue;
    await playCard(state.foe, play.card, lane);
    if (checkEnd()) return;
  }
  for (const play of planTurn(aiView())) {
    if (!state.foe.hand.includes(play.card) || state.foe.energy < play.card.def.cost) continue;
    if (play.lane !== null && state.foe.lanes[play.lane]) continue;
    await playCard(state.foe, play.card, play.lane);
    if (checkEnd()) return;
  }

  state.phase = 'clash';
  state.hintHtml = 'The clash! Unblocked creatures hit the hero.';
  toast('⚔ The clash ⚔', 1100);
  draw();
  await sleep(SHOT ? 0 : 700);
  for (let lane = 0; lane < 3; lane++) await clashLane(lane);
  if (checkEnd()) return;
  state.round++;
  startRound();
}

/* ---------------- input ---------------- */

const handlers = {
  onHandCard(card) {
    if (state.phase !== 'player') return;
    if (state.selected === card) { state.selected = null; }
    else {
      if (card.def.cost > state.you.energy) { toast(`Needs ${card.def.cost} energy — you have ${state.you.energy}`); return; }
      state.selected = card;
      sfx.pick();
      state.hintHtml = card.def.fx.spell
        ? `<b>${card.def.name}</b>: click a glowing lane to cast. <kbd>C</kbd> cycles it away.`
        : `<b>${card.def.name}</b>: click a glowing lane (or <kbd>Q</kbd>/<kbd>W</kbd>/<kbd>E</kbd>). <kbd>C</kbd> cycles it away.`;
    }
    draw();
  },
  async onLane(side, lane) {
    if (state.phase !== 'player' || !state.selected) return;
    const card = state.selected;
    state.selected = null;
    state.phase = 'busy';
    draw();
    await playCard(state.you, card, lane);
    if (checkEnd()) return;
    state.phase = 'player';
    state.hintHtml = state.you.energy > 0 ? 'Play another card, or <b>End turn</b>.' : 'Out of energy — <b>End turn</b> and brace for the clash.';
    draw();
  },
};

function cycleSelected() {
  const card = state.selected;
  if (!card || state.phase !== 'player') return;
  if (state.you.cycled) { toast('Already cycled this round'); return; }
  state.you.cycled = true;
  state.you.hand.splice(state.you.hand.indexOf(card), 1);
  state.you.discard.push(card.def.id);
  state.selected = null;
  log(`You cycled <b>${card.def.name}</b> away and drew.`);
  doDraw(state.you, 1);
  state.hintHtml = 'Cycled. Pick a card, then a lane.';
  draw();
}

document.addEventListener('keydown', (e) => {
  if (!state) return;
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMute(); return; }
  if (!$('overlay').classList.contains('hidden')) {
    if (k === 'enter' || k === ' ') { const b = $('overlay-card').querySelector('.big-btn'); if (b) b.click(); }
    if (k === 'escape' && state.phase !== 'title' && state.phase !== 'over') hideOverlay();
    return;
  }
  if (k === 'h') { showHelp(); return; }
  if (state.phase !== 'player') return;
  if (/^[1-7]$/.test(k)) { const card = state.you.hand[Number(k) - 1]; if (card) handlers.onHandCard(card); }
  else if (k === 'q' || k === 'w' || k === 'e') {
    const lane = 'qwe'.indexOf(k);
    if (state.selected) {
      const spell = state.selected.def.fx.spell;
      handlers.onLane(spell && spell !== 'roots' ? 'foe' : 'you', lane);
    }
  }
  else if (k === 'c') cycleSelected();
  else if (k === 'escape') { state.selected = null; draw(); }
  else if (k === 'enter' || k === ' ') { e.preventDefault(); endTurn(); }
});

function toggleMute() {
  setMuted(!isMuted());
  $('btn-mute').textContent = isMuted() ? '♪ Muted' : '♪ Sound';
}
$('btn-mute').addEventListener('click', toggleMute);
$('btn-help').addEventListener('click', () => { if (state && state.phase !== 'title') showHelp(); });
$('btn-end').addEventListener('click', endTurn);

/* ---------------- overlays ---------------- */

function showOverlay(html) { $('overlay-card').innerHTML = html; $('overlay').classList.remove('hidden'); }
function hideOverlay() { $('overlay').classList.add('hidden'); }

const HOWTO = `<ol class="howto">
  <li><b>Play cards into 3 lanes</b> with your energy (it grows each round). Click a card, then a glowing lane — or keys <kbd>1</kbd>–<kbd>7</kbd> then <kbd>Q</kbd>/<kbd>W</kbd>/<kbd>E</kbd>.</li>
  <li>The Keeper's <b>intent is telegraphed</b> in the purple panel: block those lanes, or race past them.</li>
  <li>After both sides play, <b>every lane clashes</b>: creatures fight what's opposite; an unblocked creature hits the hero. First hero at 0 ♥ loses.</li>
  <li><b>Kindle:</b> a second card of the same faction in one turn enters with +1/+1. <b>Swift</b> strikes first, <b>Guard</b> shrugs off 1 damage, <b>Spark/Mend/Draw</b> trigger on play.</li>
  <li>Stuck with a dead card? Select it and press <kbd>C</kbd> to cycle it away once per round. <kbd>Enter</kbd> ends your turn.</li>
</ol>`;

function showTitle() {
  state.phase = 'title';
  draw();
  showOverlay(`
    <h1>🏮 LANTERN DUEL</h1>
    <p class="tagline">A three-lane card duel at the night market. Out-play the Keeper,
    kindle your factions, and snuff their lantern first — 20 ♥ each, one clash per round.</p>
    <div class="suit-row">
      <span class="suit-chip" style="color:#ff9a76">▲ Ember — swift &amp; sparks</span>
      <span class="suit-chip" style="color:#8fc6ff">● Tide — draw &amp; mend</span>
      <span class="suit-chip" style="color:#9fe6ae">■ Grove — guards &amp; growth</span>
      <span class="suit-chip" style="color:#cfa9ff">◆ Storm — speed &amp; chain lightning</span>
    </div>
    ${HOWTO}
    <div class="diff-row">
      <button class="diff-btn" data-diff="calm">🌙 Calm<small>Keeper at 18 ♥, daydreams</small></button>
      <button class="diff-btn picked" data-diff="bold">🏮 Bold<small>the fair duel, 20 ♥</small></button>
      <button class="diff-btn" data-diff="ruthless">🔥 Ruthless<small>Keeper at 22 ♥, +1 energy</small></button>
    </div>
    <button class="big-btn" id="btn-start">Light the lanterns — play</button>
    <div class="keys-line">Mouse or keyboard · sound synthesized live · works offline</div>`);
  $('overlay-card').querySelectorAll('.diff-btn').forEach((b) => b.addEventListener('click', () => {
    state.difficulty = b.dataset.diff;
    $('overlay-card').querySelectorAll('.diff-btn').forEach((x) => x.classList.toggle('picked', x === b));
    sfx.pick();
  }));
  $('btn-start').addEventListener('click', () => { hideOverlay(); beginDuel(); });
}

function showHelp() {
  showOverlay(`<h2>How to play</h2>${HOWTO}<button class="big-btn" id="btn-back">Back to the duel</button>`);
  $('btn-back').addEventListener('click', hideOverlay);
}

function showEnd(won) {
  draw();
  if (won) { sfx.win(); confetti(); } else sfx.lose();
  showOverlay(`
    <h2>${won ? '🏮 Your lantern burns brightest!' : '🌑 The Keeper snuffs your lantern…'}</h2>
    <p class="tagline">${won
      ? 'The night market erupts — every stall-keeper saw that final clash. The Keeper bows and relights your lantern.'
      : 'Darkness, then a polite cough. The Keeper relights your lantern and shuffles for another duel.'}</p>
    <div class="end-stats">
      <span><b>${state.round}</b>rounds</span>
      <span><b>${state.stats.played}</b>cards played</span>
      <span><b>${state.stats.damage}</b>hero damage dealt</span>
      <span><b>${Math.max(0, state.you.life)} ♥</b>your life left</span>
    </div>
    <button class="big-btn" id="btn-again">${won ? 'Duel again' : 'Try again'} (Enter)</button>
    <div class="keys-line">Difficulty: ${state.difficulty} · final life — you ${Math.max(0, state.you.life)} ♥ vs Keeper ${Math.max(0, state.foe.life)} ♥</div>`);
  $('btn-again').addEventListener('click', () => { hideOverlay(); newGame(state.difficulty); beginDuel(); });
}

/* ---------------- game setup & screenshot states ---------------- */

function newGame(difficulty = 'bold', seed = (Math.random() * 1e9) >>> 0) {
  const rand = rng(seed);
  state = {
    rand, difficulty, round: 1, phase: 'title', selected: null, plan: [],
    intentHtml: '', hintHtml: '', log: [], stats: { played: 0, damage: 0 },
    you: freshSide(rand), foe: freshSide(rand),
  };
  if (difficulty === 'calm') { state.foe.life = 18; state.foe.maxLife = 18; }
  if (difficulty === 'ruthless') { state.foe.life = 22; state.foe.maxLife = 22; }
  // You move first and the Keeper answers with full knowledge of your board,
  // so you start one card up — simulations put that near a fair coin flip.
  doDraw(state.you, 5, true);
  doDraw(state.foe, 4, true);
}

function beginDuel() {
  log('The Keeper shuffles. <b>First to 0 ♥ loses.</b>');
  startRound(true);
}

/** Deterministic mid-game table for screenshots — a real state of this game's own code. */
function shotState(kind) {
  newGame('bold', 20261218);
  const { you, foe } = state;
  const put = (side, lane, id, tweak = {}) => {
    const card = instantiate(id);
    Object.assign(card, tweak);
    side.lanes[lane] = card;
    return card;
  };
  state.round = 6;
  you.life = 14; foe.life = 11;
  you.maxEnergy = 7; you.energy = 4; foe.maxEnergy = 7; foe.energy = 7;
  put(you, 0, 'lantern-knight', { hp: 3 });
  put(you, 1, 'wave-serpent');
  const fox = put(you, 2, 'spark-fox', { atk: 4, hp: 3, maxHp: 3, kindled: true });
  put(foe, 0, 'cinder-imp');
  put(foe, 1, 'lantern-golem', { hp: 5 });
  // Lane 3 is open on the Keeper's side: your Kindled Spark Fox threatens face damage,
  // and the telegraphed intent answers it — the decision the cover shot is about.
  you.hand = ['phoenix-herald', 'tide-oracle', 'flare', 'chain-spark', 'wisp'].map(instantiate);
  foe.hand = ['elder-stag', 'gale-archer', 'deep-roots', 'mist-sprite'].map(instantiate);
  you.deck = you.deck.slice(0, 13); foe.deck = foe.deck.slice(0, 12);
  you.discard = ['cinder-imp', 'mist-sprite', 'flare']; foe.discard = ['spark-fox', 'wisp', 'bloom-dryad', 'flare'];
  state.plan = planTurn(aiView());
  state.intentHtml = describePlan(state.plan);
  state.log = [
    { html: '— Round 5: the clash —' },
    { html: 'Lane 1: <b>Lantern Knight</b> and <b>Cinder Imp</b> clashed (2 vs 1).' },
    { html: '<b>Wave Serpent</b> hit the Keeper for <b>4</b>.', cls: 'good' },
    { html: '— Round 6: your turn (7 energy) —' },
    { html: 'You played <b>Spark Fox</b> ◆ (4⚔/3♥) into lane 3. Kindled!' },
  ];
  state.stats = { played: 11, damage: 9 };
  state.phase = 'player';
  state.hintHtml = '<b>Flare</b>: click a glowing lane to cast. <kbd>C</kbd> cycles it away.';
  state.selected = you.hand[2]; // Flare selected: enemy lanes glow
  void fox;
  if (kind === 'table') { draw(); return; }
  if (kind === 'title') { newGame('bold', 20261218); showTitle(); return; }
  if (kind === 'win') { foe.life = 0; you.life = 9; state.phase = 'over'; showEnd(true); return; }
  if (kind === 'loss') { you.life = 0; foe.life = 6; state.phase = 'over'; showEnd(false); return; }
  draw();
}

/* ---------------- boot ---------------- */

function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  $('stage').style.transform = `scale(${scale})`;
}
addEventListener('resize', fitStage);
fitStage();
lanterns();

if (SHOT) shotState(SHOT);
else { newGame('bold', Number(params.get('seed')) || undefined); showTitle(); }
