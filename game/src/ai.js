// The Keeper's brain. It plans at the start of each round (that plan is what the
// "intent" panel telegraphs to the player), then executes the plan after your turn,
// adapting only when a planned lane is no longer legal. Scoring is greedy but lane-aware:
// it races empty lanes, trades up, guards threatened lanes and holds removal for value.

function creatureValue(card) {
  const fx = card.def.fx;
  let v = card.atk * 1.45 + card.hp * 1.05;
  if (fx.swift) v += 1.1;
  if (fx.guard) v += 1.2;
  if (fx.spark) v += fx.spark * 1.3;
  if (fx.mend) v += fx.mend * 0.8;
  if (fx.draw) v += 1.6;
  return v;
}

/** Score putting `card` into `lane`, given both boards. Higher is better. */
function laneScore(card, lane, mine, foe, foeLife, aggression) {
  const target = foe[lane];
  let s = creatureValue(card) - card.def.cost * 0.55;
  if (!target) {
    s += card.atk * (1.15 + aggression);          // unblocked: straight at the hero
    if (card.atk >= foeLife) s += 40;             // lethal is lethal
  } else {
    if (card.atk >= target.hp) s += 2.6 + target.atk * 0.7;   // kills what's there
    if (target.atk >= card.hp && !card.def.fx.swift) s -= 1.8; // dies in the trade
    if (card.def.fx.swift && card.atk >= target.hp) s += 1.6;  // swift kill, takes nothing
    s += target.atk * 0.35;                        // blocking incoming face damage
  }
  return s;
}

function spellScore(card, mine, foe, myLife, foeLife) {
  const kind = card.def.fx.spell;
  const foes = foe.filter(Boolean);
  const friends = mine.filter(Boolean);
  switch (kind) {
    case 'flare': {
      const best = foes.sort((a, b) => b.atk - a.atk)[0];
      if (foeLife <= 3) return 30;
      if (best && best.hp <= 3) return 3 + best.atk * 1.2;
      return best ? 0.8 : -2;
    }
    case 'chain': {
      if (!foes.length) return -3;
      const kills = foes.filter((c) => c.hp <= 2).length;
      return foes.length * 1.7 + kills * 2.4 - 1;
    }
    case 'roots':
      return friends.length ? 2.2 + Math.max(...friends.map((c) => c.atk)) * 0.4 : -3;
    case 'riptide': {
      const best = foes.sort((a, b) => b.atk - a.atk)[0];
      return best && best.atk >= 3 ? 2.4 + best.atk * 0.8 : -1.5;
    }
    default: return 0;
  }
}

/**
 * Choose this turn's plays. view: {hand, energy, mine[3], foe[3], myLife, foeLife, difficulty, rand}
 * Returns [{card, lane|null}] in play order; lane is null for spells that need no lane
 * choice from the AI (the executor picks the target the same way spellScore valued it).
 */
export function planTurn(view) {
  const { difficulty, rand } = view;
  const aggression = difficulty === 'ruthless' ? 0.55 : difficulty === 'calm' ? -0.25 : 0.15;
  const mine = [...view.mine];
  const foe = [...view.foe];
  let energy = view.energy;
  const hand = [...view.hand];
  const plays = [];
  const playedFactions = [];

  for (let guard = 0; guard < 8; guard++) {
    let best = null;
    for (const card of hand) {
      if (card.def.cost > energy) continue;
      const kindle = playedFactions.includes(card.def.faction) && card.def.faction !== 'neutral' ? 1.7 : 0;
      if (card.def.fx.spell) {
        const s = spellScore(card, mine, foe, view.myLife, view.foeLife) + kindle;
        if (!best || s > best.score) best = { card, lane: null, score: s };
      } else {
        for (let lane = 0; lane < 3; lane++) {
          if (mine[lane]) continue;
          const s = laneScore(card, lane, mine, foe, view.foeLife, aggression) + kindle;
          if (!best || s > best.score) best = { card, lane, score: s };
        }
      }
    }
    if (!best || best.score < 0.4) break;
    // On Calm the Keeper occasionally daydreams and stops early.
    if (difficulty === 'calm' && plays.length > 0 && rand() < 0.3) break;
    plays.push(best);
    energy -= best.card.def.cost;
    hand.splice(hand.indexOf(best.card), 1);
    playedFactions.push(best.card.def.faction);
    if (best.lane !== null) mine[best.lane] = best.card;
    if (best.card.def.fx.spell === 'chain') foe.forEach((c, i) => { if (c && c.hp <= 2) foe[i] = null; });
    if (best.card.def.fx.spell === 'flare' || best.card.def.fx.spell === 'riptide') {
      const i = foe.findIndex((c) => c && c.hp <= 3);
      if (i >= 0 && best.card.def.fx.spell === 'flare') foe[i] = null;
    }
  }
  return plays;
}

/** One readable line describing a plan, for the intent panel. */
export function describePlan(plays) {
  if (!plays.length) return 'The Keeper is <b>holding back</b> this round.';
  const lanes = plays.filter((p) => p.lane !== null).map((p) => p.lane + 1);
  const spells = plays.filter((p) => p.lane === null).length;
  const threat = plays.reduce((sum, p) => sum + (p.lane !== null ? p.card.atk : 0), 0);
  const bits = [`play <b>${plays.length} card${plays.length > 1 ? 's' : ''}</b>`];
  if (lanes.length) bits.push(`into lane${lanes.length > 1 ? 's' : ''} <b>${lanes.join(' & ')}</b>`);
  if (spells) bits.push(`with <b>${spells} spell${spells > 1 ? 's' : ''}</b>`);
  return `Intent: ${bits.join(' ')} — <b>${threat} attack</b> coming. Block the lanes or race.`;
}
