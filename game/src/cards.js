// Card pool for Lantern Duel. Four factions, each with its own colour AND shape so a card
// reads at a glance (and in a thumbnail): Ember ▲, Tide ●, Grove ■, Storm ◆.
// Keywords: Swift strikes first in the clash · Guard takes 1 less clash damage ·
// Spark N pings the strongest enemy creature (or the hero) when played ·
// Mend N heals your hero · Draw draws a card. Spells resolve at once and never take a lane.

export const FACTIONS = {
  ember:   { name: 'Ember',   shape: '▲', colour: '#e0572e' },
  tide:    { name: 'Tide',    shape: '●', colour: '#2e7fd9' },
  grove:   { name: 'Grove',   shape: '■', colour: '#3d9e57' },
  storm:   { name: 'Storm',   shape: '◆', colour: '#8a4fd3' },
  neutral: { name: 'Paper',   shape: '✦', colour: '#8d8271' },
};

// id, name, faction, cost, attack, health, glyph, rules text, effect
const DEFS = [
  ['cinder-imp',    'Cinder Imp',     'ember',   1, 2, 1, '♟', '<span class="kw">Swift.</span> Strikes first in the clash.', { swift: true }],
  ['lantern-knight','Lantern Knight', 'ember',   3, 3, 4, '♞', '<span class="kw">Guard.</span> Takes 1 less clash damage.', { guard: true }],
  ['phoenix-herald','Phoenix Herald', 'ember',   5, 5, 4, '☀', '<span class="kw">Spark 2.</span> 2 damage to strongest enemy.', { spark: 2 }],
  ['flare',         'Flare',          'ember',   2, 0, 0, '✹', 'Spell — deal <b>3 damage</b> in a lane.', { spell: 'flare' }],

  ['mist-sprite',   'Mist Sprite',    'tide',    1, 1, 3, '♜', '<span class="kw">Draw.</span> On play, draw a card.', { draw: 1 }],
  ['tide-oracle',   'Tide Oracle',    'tide',    3, 2, 4, '☾', '<span class="kw">Mend 3.</span> Heal your hero for 3.', { mend: 3 }],
  ['wave-serpent',  'Wave Serpent',   'tide',    4, 4, 5, '≈', 'It does not hurry. The tide does the hurrying.', {}],
  ['riptide',       'Riptide',        'tide',    3, 0, 0, '↩', 'Spell — bounce the enemy in a lane to hand, then draw.', { spell: 'riptide' }],

  ['moss-cub',      'Moss Cub',       'grove',   2, 2, 3, '❀', '<span class="kw">Guard.</span> Takes 1 less clash damage.', { guard: true }],
  ['bloom-dryad',   'Bloom Dryad',    'grove',   3, 3, 3, '✿', '<span class="kw">Mend 2.</span> On play, heal your hero for 2.', { mend: 2 }],
  ['elder-stag',    'Elder Stag',     'grove',   5, 4, 7, '♝', '<span class="kw">Guard.</span> Takes 1 less clash damage.', { guard: true }],
  ['deep-roots',    'Deep Roots',     'grove',   2, 0, 0, '♣', 'Spell — a friendly creature gets <b>+2/+2</b>.', { spell: 'roots' }],

  ['spark-fox',     'Spark Fox',      'storm',   2, 3, 2, '⚡', '<span class="kw">Swift.</span> Strikes first in the clash.', { swift: true }],
  ['gale-archer',   'Gale Archer',    'storm',   3, 3, 3, '➶', '<span class="kw">Spark 1.</span> Deal 1 to the strongest enemy.', { spark: 1 }],
  ['tempest-djinn', 'Tempest Djinn',  'storm',   6, 6, 6, '☁', 'Six lanterns went out the night it arrived.', {}],
  ['chain-spark',   'Chain Spark',    'storm',   4, 0, 0, 'ϟ', 'Spell — <b>2 damage</b> to all enemies.', { spell: 'chain' }],

  ['wisp',          'Paper Wisp',     'neutral', 0, 1, 1, '✦', 'Free, fragile, and somehow always there.', {}],
  ['lantern-golem', 'Lantern Golem',  'neutral', 4, 3, 6, '♜', '<span class="kw">Guard.</span> Takes 1 less clash damage.', { guard: true }],
];

export const CARDS = Object.fromEntries(DEFS.map(([id, name, faction, cost, atk, hp, glyph, text, fx]) =>
  [id, { id, name, faction, cost, atk, hp, glyph, text, fx }]));

// Each duellist brings the same 24-card festival deck: two copies of the cheap and
// mid cards, one of each finisher, so games swing on play, not on deck luck alone.
const RECIPE = [
  ['wisp', 2], ['cinder-imp', 2], ['mist-sprite', 2], ['moss-cub', 2], ['spark-fox', 2],
  ['flare', 1], ['deep-roots', 1], ['lantern-knight', 2], ['tide-oracle', 1], ['bloom-dryad', 1],
  ['gale-archer', 1], ['riptide', 1], ['wave-serpent', 2], ['lantern-golem', 1],
  ['phoenix-herald', 1], ['elder-stag', 1], ['chain-spark', 1], ['tempest-djinn', 1],
];

export function festivalDeck() {
  const ids = [];
  for (const [id, n] of RECIPE) for (let i = 0; i < n; i++) ids.push(id);
  return ids; // 25 cards
}

let uid = 0;
/** A live instance of a card definition, with its own current attack/health. */
export function instantiate(id) {
  const def = CARDS[id];
  return { uid: ++uid, def, atk: def.atk, hp: def.hp, maxHp: def.hp, kindled: false };
}
