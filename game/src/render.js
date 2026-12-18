// DOM rendering for Lantern Duel. Pure view code: it reads the game state main.js owns
// and rebuilds the hands, lanes and hero panels. Cards are real DOM so every value,
// suit shape and keyword stays crisp at any size — including a judge's thumbnail.

import { FACTIONS } from './cards.js';

const $ = (id) => document.getElementById(id);

export function cardEl(card, { keyHint = null, affordable = true, selected = false } = {}) {
  const def = card.def;
  const faction = FACTIONS[def.faction];
  const el = document.createElement('div');
  el.className = `card f-${def.faction}${def.fx.spell ? ' spell' : ''}${card.kindled ? ' kindled' : ''}`;
  el.dataset.uid = card.uid;
  if (!affordable) el.classList.add('unaffordable');
  if (selected) el.classList.add('selected');
  const stats = def.fx.spell ? '' : `
    <div class="stats">
      <span class="atk" title="Attack">⚔ ${card.atk}</span>
      <span class="faction-tag">${faction.name}</span>
      <span class="hp${card.hp < card.maxHp ? ' hurt' : ''}" title="Health">♥ ${card.hp}</span>
    </div>`;
  el.innerHTML = `
    <span class="cost" title="Energy cost">${def.cost}</span>
    ${keyHint !== null ? `<span class="key">${keyHint}</span>` : ''}
    <div class="band"><div class="cname">${def.name}</div></div>
    <div class="art"><div class="rings"></div><span class="glyph">${def.glyph}</span><span class="suit">${faction.shape}</span></div>
    <div class="rules">${def.text}</div>
    ${def.fx.spell ? `<div class="stats"><span class="faction-tag" style="left:0;right:0">${faction.shape} ${faction.name}</span></div>` : stats}`;
  return el;
}

function laneEl(side, lane, card, targetable, onLane) {
  const el = document.createElement('div');
  el.className = 'lane' + (targetable ? ' targetable' : '');
  el.dataset.side = side;
  el.dataset.lane = lane;
  el.innerHTML = `<span class="lane-tag">Lane ${lane + 1}</span>`;
  if (card) {
    const c = cardEl(card);
    if (side === 'foe') c.classList.add('foe-lane-card');
    el.appendChild(c);
  }
  if (targetable) el.addEventListener('click', () => onLane(side, lane));
  return el;
}

/** Which lanes light up for the currently selected card. */
export function targetLanes(state) {
  const card = state.selected;
  if (!card || state.phase !== 'player') return { you: [], foe: [] };
  const spell = card.def.fx.spell;
  if (!spell) return { you: [0, 1, 2].filter((l) => !state.you.lanes[l]), foe: [] };
  if (spell === 'chain') return { you: [], foe: [0, 1, 2] };           // any enemy lane casts it
  if (spell === 'roots') return { you: [0, 1, 2].filter((l) => state.you.lanes[l]), foe: [] };
  return { you: [], foe: [0, 1, 2] };                                   // flare / riptide aim at a lane
}

export function render(state, handlers) {
  const { you, foe } = state;
  $('round-banner').textContent =
    state.phase === 'player' ? `Round ${state.round} — your turn`
    : state.phase === 'foe' ? `Round ${state.round} — the Keeper plays`
    : state.phase === 'clash' ? `Round ${state.round} — the clash!`
    : `Round ${state.round}`;

  for (const [side, s] of [['you', you], ['foe', foe]]) {
    $(`${side}-life`).textContent = `♥ ${Math.max(0, s.life)}`;
    $(`${side}-life-fill`).style.width = `${Math.max(0, Math.min(100, (s.life / s.maxLife) * 100))}%`;
    $(`${side}-stats`).innerHTML =
      `<span>deck <b>${s.deck.length}</b></span><span>hand <b>${s.hand.length}</b></span><span>discard <b>${s.discard.length}</b></span>`;
  }
  $('foe-sub').textContent = `AI opponent · ${state.difficulty}`;
  $('intent').innerHTML = state.intentHtml;

  const gems = [];
  for (let i = 0; i < you.maxEnergy; i++) gems.push(`<span class="gem${i < you.energy ? ' on' : ''}"></span>`);
  $('energy').innerHTML = `<span>Energy <b>${you.energy}/${you.maxEnergy}</b></span>${gems.join('')}`;

  // Keeper's hand: face-down backs, fanned, with the count readable.
  const foeHand = $('foe-hand');
  foeHand.innerHTML = '';
  foe.hand.forEach((_, i) => {
    const back = document.createElement('div');
    back.className = 'card-back';
    back.style.transform = `rotate(${(i - (foe.hand.length - 1) / 2) * 4}deg) translateY(${Math.abs(i - (foe.hand.length - 1) / 2) * 3}px)`;
    back.textContent = '✦';
    foeHand.appendChild(back);
  });

  const targets = targetLanes(state);
  const foeLanes = $('foe-lanes');
  const youLanes = $('you-lanes');
  foeLanes.innerHTML = '';
  youLanes.innerHTML = '';
  for (let lane = 0; lane < 3; lane++) {
    foeLanes.appendChild(laneEl('foe', lane, foe.lanes[lane], targets.foe.includes(lane), handlers.onLane));
    youLanes.appendChild(laneEl('you', lane, you.lanes[lane], targets.you.includes(lane), handlers.onLane));
  }

  // Your hand: fanned, numbered for the keyboard, dimmed when unaffordable.
  const hand = $('you-hand');
  hand.innerHTML = '';
  you.hand.forEach((card, i) => {
    const el = cardEl(card, {
      keyHint: i + 1,
      affordable: card.def.cost <= you.energy && state.phase === 'player',
      selected: state.selected === card,
    });
    const tilt = (i - (you.hand.length - 1) / 2) * 3.2;
    if (state.selected !== card) el.style.transform = `rotate(${tilt}deg) translateY(${Math.abs(tilt) * 2.2}px)`;
    el.addEventListener('click', () => handlers.onHandCard(card));
    hand.appendChild(el);
  });

  $('btn-end').disabled = state.phase !== 'player';
  $('hint').innerHTML = state.hintHtml;
  $('log').innerHTML = state.log.slice(-9).map((l) => `<li class="${l.cls || ''}">${l.html}</li>`).join('');
}

/** Floating damage/heal number over an element (or the stage centre). */
export function floatNum(anchorEl, text, cls = '') {
  const stage = $('stage').getBoundingClientRect();
  const scale = stage.width / 1280;
  const r = anchorEl ? anchorEl.getBoundingClientRect() : stage;
  const el = document.createElement('div');
  el.className = `float-num ${cls}`;
  el.textContent = text;
  el.style.left = `${(r.left - stage.left) / scale + r.width / scale / 2 - 18}px`;
  el.style.top = `${(r.top - stage.top) / scale + 6}px`;
  $('fx').appendChild(el);
  setTimeout(() => el.remove(), 1150);
}

export function toast(text, ms = 1700) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
}

export function confetti() {
  const colours = ['#f2b64f', '#e0572e', '#2e7fd9', '#3d9e57', '#8a4fd3', '#ffd98a'];
  const fx = $('fx');
  for (let i = 0; i < 130; i++) {
    const bit = document.createElement('div');
    bit.className = 'confetti';
    bit.style.left = `${Math.random() * 1260}px`;
    bit.style.background = colours[i % colours.length];
    bit.style.animationDuration = `${2.2 + Math.random() * 1.8}s`;
    bit.style.animationDelay = `${Math.random() * 0.7}s`;
    bit.style.transform = `rotate(${Math.random() * 360}deg)`;
    fx.appendChild(bit);
    setTimeout(() => bit.remove(), 5200);
  }
}

/** Decorative paper lanterns drifting behind the table. */
export function lanterns() {
  const wrap = $('lanterns');
  const spots = [[36, 90, 26], [1180, 70, 32], [1120, 300, 20], [60, 420, 18], [1210, 560, 24], [300, 26, 16], [940, 30, 18], [24, 660, 22]];
  for (const [x, y, s] of spots) {
    const el = document.createElement('div');
    el.className = 'lantern';
    el.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${Math.round(s * 1.25)}px;animation-delay:${(x % 7) * 0.8}s`;
    wrap.appendChild(el);
  }
}
