// The meta game's content. Everything here is combat and progression only: nothing reads or changes credits,
// and nothing depends on the size of the bet.

export const CLASSES = {
  knight: {
    name: 'Knight', title: 'The Penitent', hp: 80,
    passive: 'Blades on the attack row deal +1 and cut through armor.',
    special: { name: 'Berserk', desc: 'Your next spin deals triple damage.' },
  },
  warlock: {
    name: 'Warlock', title: 'The Ashen', hp: 68,
    passive: 'Two or more Hellfire on the attack row: their damage is doubled.',
    special: { name: 'Immolate', desc: 'Deal 40 damage right now, through armor.' },
  },
  rogue: {
    name: 'Rogue', title: 'The Nightblade', hp: 70,
    passive: 'Flasks on the attack row deal 2. Flask lines charge twice as much.',
    special: { name: 'Shadowstep', desc: 'Evade the next attack. Your next spin deals double damage.' },
  },
};

export const CHARGE_MAX = 10;
export const CHARM_SLOTS = 5;

// Attack row: flat effects for a symbol on the middle row, win or not.
export const ROW = { sword: 3, fire: 3, shield: 4, flaskRogue: 2 };
// What a winning line of 3 / 4 / 5 does.
export const LINE_HIT = { 3: 6, 4: 14, 5: 30 };
export const LINE_HEAL = { 3: 2, 4: 5, 5: 12 };
export const COIN_HIT = 3;        // damage per Hold & Spin coin
export const GRAND_HIT = 50;
export const SPECIAL_DAMAGE = 40;

export const CHARMS = {
  whetstone: { name: 'Whetstone',       icon: 'sword',  desc: 'Blades on the attack row deal +2.' },
  flaying:   { name: 'Flaying Edge',    icon: 'sword',  desc: 'Blade hits ignore armor.' },
  twin:      { name: 'Twin Fangs',      icon: 'sword',  desc: 'Blade lines hit twice.' },
  leech:     { name: 'Leech Fang',      icon: 'sword',  desc: 'Blade lines heal you for 3.' },
  brimstone: { name: 'Brimstone',       icon: 'fire',   desc: 'Hellfire on the attack row deals +2.' },
  inferno:   { name: 'Inferno',         icon: 'fire',   desc: 'Hellfire lines deal double damage.' },
  spiked:    { name: 'Spiked Bulwark',  icon: 'shield', desc: 'Bulwarks on the attack row also deal 2.' },
  tower:     { name: 'Tower Bulwark',   icon: 'shield', desc: 'Bulwarks on the attack row give +3 block.' },
  mirror:    { name: 'Mirror Plate',    icon: 'shield', desc: 'Damage your block absorbs is dealt back.' },
  guard:     { name: 'Old Guard',       icon: 'shield', desc: 'Start every fight with 10 block.' },
  volatile:  { name: 'Volatile Flasks', icon: 'flask',  desc: 'Flask lines also deal 6 / 14 / 30.' },
  heavytome: { name: 'Heavy Grimoire',  icon: 'tome',   desc: 'Grimoire lines also deal 8 / 18 / 40.' },
  tyrant:    { name: "Tyrant's Crown",  icon: 'crown',  desc: 'Crits deal x3 instead of x2.' },
  thirdeye:  { name: 'Third Eye',       icon: 'eye',    desc: 'Every expanding wild deals 8.' },
  bloodlust: { name: 'Bloodlust',       icon: 'skull',  desc: 'Each winning spin in a row adds +2 to every hit.' },
  bonering:  { name: 'Bone Ring',       icon: 'skull',  desc: 'Skulls on the attack row deal 4 instead of rushing the enemy.' },
  conduit:   { name: 'Soul Conduit',    icon: 'eye',    desc: 'Your special charges twice as fast.' },
  rite:      { name: 'Moon Rite',       icon: 'moon',   desc: 'Every free spin also deals 5.' },
  toll:      { name: "Ferryman's Toll", icon: 'obol',   desc: 'Hold & Spin coins deal double damage.' },
  souljar:   { name: 'Soul Jar',        icon: 'obol',   desc: 'Gain 50% more souls.' },
  hide:      { name: 'Thick Hide',      icon: 'shield', desc: '+15 maximum health.' },
  lastrites: { name: 'Last Rites',      icon: 'moon',   desc: 'Once per realm, survive a killing blow with 1 health.' },
};

// Enemy intents. timed: counts down and then happens once. state: lasts for its number of spins.
export const INTENTS = {
  attack: { name: 'Attack',     icon: 'sword',  timed: true,  desc: v => `-${v} HP` },
  heavy:  { name: 'Heavy blow', icon: 'skull',  timed: true,  desc: v => `-${v} HP` },
  guard:  { name: 'Guarding',   icon: 'shield', timed: false, desc: () => 'takes half' },
  heal:   { name: 'Mending',    icon: 'flask',  timed: true,  desc: v => `+${v} HP` },
  rage:   { name: 'Enraging',   icon: 'fire',   timed: true,  desc: v => `attacks +${v}` },
  curse:  { name: 'Cursing',    icon: 'eye',    timed: true,  desc: v => `you deal half, ${v} spins` },
  drain:  { name: 'Draining',   icon: 'moon',   timed: true,  desc: v => `-${v} charge` },
};

// Enemy archetypes. plan: [intent, value, spins]. rig/kind choose the art.
export const ARCHETYPES = {
  ghoul:    { name: 'Ghoul',    rig: 'humanoid', kind: 'ghoul',    hp: 32, souls: 5, plan: [['attack', 7, 2], ['attack', 7, 2], ['heal', 6, 1]] },
  cultist:  { name: 'Cultist',  rig: 'humanoid', kind: 'cultist',  hp: 28, souls: 5, plan: [['curse', 2, 1], ['attack', 8, 2], ['attack', 5, 1]] },
  skeleton: { name: 'Skeleton', rig: 'humanoid', kind: 'skeleton', hp: 34, souls: 6, armor: true, plan: [['attack', 8, 2], ['guard', 0, 2]] },
  bat:      { name: 'Gloombat', rig: 'bat',      kind: 'bat',      hp: 20, souls: 4, plan: [['attack', 4, 1], ['attack', 4, 1], ['drain', 3, 1]] },
  ooze:     { name: 'Ooze',     rig: 'ooze',     kind: 'ooze',     hp: 44, souls: 6, plan: [['attack', 6, 2], ['heavy', 16, 3]] },
  brute:    { name: 'Brute',    rig: 'humanoid', kind: 'brute',    hp: 50, souls: 7, plan: [['attack', 9, 2], ['rage', 3, 1], ['heavy', 18, 3]] },
  wraith:   { name: 'Wraith',   rig: 'wraith',   kind: 'wraith',   hp: 30, souls: 6, plan: [['drain', 4, 1], ['attack', 9, 2], ['guard', 0, 1]] },
  revenant: { name: 'Revenant', rig: 'humanoid', kind: 'revenant', hp: 58, souls: 9, armor: true, plan: [['attack', 10, 2], ['guard', 0, 1], ['heavy', 20, 3]] },
};

export const BOSSES = {
  lich:  { name: 'Lich',  rig: 'humanoid', kind: 'lich',  hp: 120, souls: 30, plan: [['curse', 2, 1], ['attack', 11, 2], ['heal', 12, 1], ['heavy', 24, 3]] },
  wyrm:  { name: 'Wyrm',  rig: 'wyrm',     kind: 'wyrm',  hp: 140, souls: 30, armor: true, enrage: 4, plan: [['attack', 12, 2], ['guard', 0, 1], ['heavy', 26, 3], ['rage', 3, 1]] },
  demon: { name: 'Demon', rig: 'humanoid', kind: 'demon', hp: 130, souls: 30, enrage: 4, plan: [['rage', 3, 1], ['attack', 13, 2], ['heavy', 28, 3]] },
};

// Affixes change an enemy's attributes, its size and its colours.
export const AFFIXES = {
  armored:  { name: 'Ironclad',     apply: e => { e.armor = true; e.maxHp = Math.round(e.maxHp * 1.1); }, look: { sat: -0.2, light: -0.05, metal: true } },
  frenzied: { name: 'Frenzied',     apply: e => { e.maxHp = Math.round(e.maxHp * 0.85); e.plan = e.plan.map(([t, v, n]) => [t, v, Math.max(1, n - 1)]); }, look: { hue: -20, sat: 0.2, scale: 0.92, glow: 'red' } },
  colossal: { name: 'Colossal',     apply: e => { e.maxHp = Math.round(e.maxHp * 1.4); e.plan = e.plan.map(([t, v, n]) => [t, t === 'heavy' ? Math.round(v * 1.25) : v, n]); }, look: { scale: 1.28, light: -0.04 } },
  vampiric: { name: 'Vampiric',     apply: e => { e.vamp = 0.5; }, look: { hue: -35, sat: 0.15, glow: 'red' } },
  mending:  { name: 'Festering',    apply: e => { e.regen = 2; }, look: { hue: 60, sat: 0.1, glow: 'green' } },
  hexed:    { name: 'Hexed',        apply: e => { e.plan = [['curse', 2, 1], ...e.plan]; }, look: { hue: 150, sat: 0.1, glow: 'violet' } },
};

// Biomes drive the look of a realm (see gfx/backdrop.js) and which enemies live there.
export const BIOMES = {
  crypt:     { nouns: ['Crypt', 'Undercroft', 'Tombs', 'Mausoleum'],        pool: ['skeleton', 'ghoul', 'bat', 'wraith'],      boss: ['lich', 'demon'] },
  ossuary:   { nouns: ['Ossuary', 'Catacombs', 'Bone Pits', 'Charnel Hall'], pool: ['skeleton', 'cultist', 'ooze', 'ghoul'],    boss: ['lich', 'wyrm'] },
  sunken:    { nouns: ['Sunken Halls', 'Cistern', 'Drowned Vault', 'Mire'],  pool: ['ooze', 'ghoul', 'bat', 'cultist'],         boss: ['wyrm', 'lich'] },
  wildwood:  { nouns: ['Blightwood', 'Gallows Grove', 'Thornwald', 'Hollow'], pool: ['bat', 'brute', 'cultist', 'wraith'],      boss: ['demon', 'wyrm'] },
  forge:     { nouns: ['Ember Forge', 'Cinder Pits', 'Slag Works', 'Furnace'], pool: ['brute', 'revenant', 'cultist', 'ooze'],  boss: ['demon', 'wyrm'] },
  frost:     { nouns: ['Frozen Keep', 'Rimehold', 'Pale Bastion', 'Glacier Tomb'], pool: ['wraith', 'skeleton', 'brute', 'revenant'], boss: ['lich', 'wyrm'] },
  sanctum:   { nouns: ['Sanctum', 'Black Chapel', 'Reliquary', 'Apostate Nave'], pool: ['cultist', 'revenant', 'wraith', 'ghoul'], boss: ['lich', 'demon'] },
};
export const REALM_ADJ = ['Weeping', 'Forsaken', 'Hollow', 'Silent', 'Rotting', 'Ashen', 'Howling', 'Sunless', 'Blighted', 'Starving', 'Unhallowed', 'Drowned', 'Gilded', 'Bleak', 'Feverish', 'Nameless'];
export const BOSS_NAMES = ['Vorgath', 'Malrec', 'Ysolde', 'Karn', 'Thessaly', 'Drogmir', 'Aurelisk', 'Nehemoth', 'Sable', 'Ulric', 'Morwen', 'Gaunt'];
export const BOSS_TITLES = ['the Hollow', 'the Unburied', 'of the Pale Flame', 'the Flayed', 'Kingsbane', 'the Last Abbot', 'the Glutton', 'of Nine Sorrows', 'the Sleepless', 'Gravewarden'];

export const BOOSTS = [
  { id: 'sword',  icon: 'sword',  name: 'Temper the blades',  desc: 'Blades on the attack row deal +1.' },
  { id: 'fire',   icon: 'fire',   name: 'Stoke the flames',   desc: 'Hellfire on the attack row deals +1.' },
  { id: 'shield', icon: 'shield', name: 'Rivet the bulwarks', desc: 'Bulwarks on the attack row give +2 block.' },
];

export const ROOMS = {
  fight: { name: 'Fight',    icon: 'sword' },
  elite: { name: 'Elite',    icon: 'skull' },
  chest: { name: 'Treasure', icon: 'chest' },
  forge: { name: 'Forge',    icon: 'anvil' },
  shop:  { name: 'Merchant', icon: 'bag' },
  event: { name: 'Shrine',   icon: 'rune' },
  rest:  { name: 'Campfire', icon: 'camp' },
  boss:  { name: 'Boss',     icon: 'crown' },
};
