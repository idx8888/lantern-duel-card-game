// Deck handling: seeded shuffle (so ?seed= and the screenshot states are reproducible),
// drawing with a hand cap, discard reshuffle, and fatigue when a deck truly runs dry.

/** Small deterministic PRNG (mulberry32) — same seed, same shuffle, every machine. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(ids, rand) {
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const HAND_CAP = 7;

/**
 * Draw `n` cards for a side ({deck, hand, discard, fatigue, life}).
 * Returns events the caller can log/animate: [{type:'draw'|'burn'|'fatigue', card?, amount?}]
 */
export function drawCards(side, n, rand, makeCard) {
  const events = [];
  for (let i = 0; i < n; i++) {
    if (side.deck.length === 0 && side.discard.length > 0) {
      side.deck = shuffled(side.discard, rand);
      side.discard = [];
      events.push({ type: 'reshuffle' });
    }
    if (side.deck.length === 0) {
      side.fatigue += 1;
      side.life -= side.fatigue;
      events.push({ type: 'fatigue', amount: side.fatigue });
      continue;
    }
    const card = makeCard(side.deck.pop());
    if (side.hand.length >= HAND_CAP) {
      side.discard.push(card.def.id);
      events.push({ type: 'burn', card });
    } else {
      side.hand.push(card);
      events.push({ type: 'draw', card });
    }
  }
  return events;
}
