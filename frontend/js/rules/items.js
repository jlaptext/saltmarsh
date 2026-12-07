// Equipment (SRD 5.1, CC-BY-4.0) plus a few original flavor items.
// Weapon props: f finesse, l light, h heavy, t thrown, 2 two-handed, v versatile, r reach, a ammunition, d loading
const W = (name, cat, dmg, type, cost, props = '', extra = {}) => ({ name, kind: 'weapon', cat, dmg, type, cost, props, ...extra });

export const WEAPONS = {
  club: W('Club', 'simple', '1d4', 'bludgeoning', 0.1, 'l'),
  dagger: W('Dagger', 'simple', '1d4', 'piercing', 2, 'flt', { range: [20, 60] }),
  greatclub: W('Greatclub', 'simple', '1d8', 'bludgeoning', 0.2, '2'),
  handaxe: W('Handaxe', 'simple', '1d6', 'slashing', 5, 'lt', { range: [20, 60] }),
  javelin: W('Javelin', 'simple', '1d6', 'piercing', 0.5, 't', { range: [30, 120] }),
  light_hammer: W('Light Hammer', 'simple', '1d4', 'bludgeoning', 2, 'lt', { range: [20, 60] }),
  mace: W('Mace', 'simple', '1d6', 'bludgeoning', 5),
  quarterstaff: W('Quarterstaff', 'simple', '1d6', 'bludgeoning', 0.2, 'v', { vdmg: '1d8' }),
  sickle: W('Sickle', 'simple', '1d4', 'slashing', 1, 'l'),
  spear: W('Spear', 'simple', '1d6', 'piercing', 1, 'tv', { range: [20, 60], vdmg: '1d8' }),
  light_crossbow: W('Light Crossbow', 'simple', '1d8', 'piercing', 25, 'ad2', { ranged: true, range: [80, 320], ammo: 'bolts' }),
  dart: W('Dart', 'simple', '1d4', 'piercing', 0.05, 'ft', { range: [20, 60] }),
  shortbow: W('Shortbow', 'simple', '1d6', 'piercing', 25, 'a2', { ranged: true, range: [80, 320], ammo: 'arrows' }),
  sling: W('Sling', 'simple', '1d4', 'bludgeoning', 0.1, 'a', { ranged: true, range: [30, 120] }),
  battleaxe: W('Battleaxe', 'martial', '1d8', 'slashing', 10, 'v', { vdmg: '1d10' }),
  flail: W('Flail', 'martial', '1d8', 'bludgeoning', 10),
  glaive: W('Glaive', 'martial', '1d10', 'slashing', 20, 'hr2'),
  greataxe: W('Greataxe', 'martial', '1d12', 'slashing', 30, 'h2'),
  greatsword: W('Greatsword', 'martial', '2d6', 'slashing', 50, 'h2'),
  halberd: W('Halberd', 'martial', '1d10', 'slashing', 20, 'hr2'),
  lance: W('Lance', 'martial', '1d12', 'piercing', 10, 'r'),
  longsword: W('Longsword', 'martial', '1d8', 'slashing', 15, 'v', { vdmg: '1d10' }),
  maul: W('Maul', 'martial', '2d6', 'bludgeoning', 10, 'h2'),
  morningstar: W('Morningstar', 'martial', '1d8', 'piercing', 15),
  pike: W('Pike', 'martial', '1d10', 'piercing', 5, 'hr2'),
  rapier: W('Rapier', 'martial', '1d8', 'piercing', 25, 'f'),
  scimitar: W('Scimitar', 'martial', '1d6', 'slashing', 25, 'fl'),
  shortsword: W('Shortsword', 'martial', '1d6', 'piercing', 10, 'fl'),
  trident: W('Trident', 'martial', '1d6', 'piercing', 5, 'tv', { range: [20, 60], vdmg: '1d8' }),
  war_pick: W('War Pick', 'martial', '1d8', 'piercing', 5),
  warhammer: W('Warhammer', 'martial', '1d8', 'bludgeoning', 15, 'v', { vdmg: '1d10' }),
  whip: W('Whip', 'martial', '1d4', 'slashing', 2, 'fr'),
  blowgun: W('Blowgun', 'martial', '1', 'piercing', 10, 'ad', { ranged: true, range: [25, 100] }),
  hand_crossbow: W('Hand Crossbow', 'martial', '1d6', 'piercing', 75, 'ald', { ranged: true, range: [30, 120], ammo: 'bolts' }),
  heavy_crossbow: W('Heavy Crossbow', 'martial', '1d10', 'piercing', 50, 'ahd2', { ranged: true, range: [100, 400], ammo: 'bolts' }),
  longbow: W('Longbow', 'martial', '1d8', 'piercing', 50, 'ah2', { ranged: true, range: [150, 600], ammo: 'arrows' }),
  net: W('Net', 'martial', '0', 'bludgeoning', 1, 't', { range: [5, 15], special: 'Restrains a Large or smaller target on a hit (DC 10 STR to escape).' }),
  belaying_pin: W('Belaying Pin', 'simple', '1d4', 'bludgeoning', 0.1, 'l', { desc: 'A stout wooden pin from a ship\'s rail. Counts as a club.' }),
};

// type: light/medium/heavy/shield; ac base; dexMax (null = unlimited); str requirement; stealth disadvantage
const A = (name, type, ac, cost, dexMax = null, extra = {}) => ({ name, kind: 'armor', type, ac, cost, dexMax, ...extra });
export const ARMOR = {
  padded: A('Padded Armor', 'light', 11, 5, null, { stealthDis: true }),
  leather: A('Leather Armor', 'light', 11, 10),
  studded_leather: A('Studded Leather', 'light', 12, 45),
  hide: A('Hide Armor', 'medium', 12, 10, 2),
  chain_shirt: A('Chain Shirt', 'medium', 13, 50, 2),
  scale_mail: A('Scale Mail', 'medium', 14, 50, 2, { stealthDis: true }),
  breastplate: A('Breastplate', 'medium', 14, 400, 2),
  half_plate: A('Half Plate', 'medium', 15, 750, 2, { stealthDis: true }),
  ring_mail: A('Ring Mail', 'heavy', 14, 30, 0, { stealthDis: true }),
  chain_mail: A('Chain Mail', 'heavy', 16, 75, 0, { str: 13, stealthDis: true }),
  splint: A('Splint Armor', 'heavy', 17, 200, 0, { str: 15, stealthDis: true }),
  plate: A('Plate Armor', 'heavy', 18, 1500, 0, { str: 15, stealthDis: true }),
  shield: A('Shield', 'shield', 2, 10),
};

const G = (name, cost, desc = '', extra = {}) => ({ name, kind: 'gear', cost, desc, ...extra });
export const GEAR = {
  backpack: G('Backpack', 2), bedroll: G('Bedroll', 1), blanket: G('Blanket', 0.5), rations: G('Rations (1 day)', 0.5, 'Dried food for one day.'),
  rope_hempen: G('Hempen Rope (50 ft)', 1), torch: G('Torch', 0.01, 'Bright light 20 ft, dim 20 ft more, for 1 hour.'), tinderbox: G('Tinderbox', 0.5),
  waterskin: G('Waterskin', 0.2), crowbar: G('Crowbar', 2, 'Advantage on STR checks where leverage helps.'), hammer: G('Hammer', 1), pitons: G('Pitons (10)', 0.5),
  lantern_hooded: G('Hooded Lantern', 5, 'Bright light 30 ft, dim 30 ft more. Burns oil.'), oil: G('Flask of Oil', 0.1, 'Can be thrown to make a fire hazard.'),
  potion_healing: G('Potion of Healing', 50, 'Drink (action) to regain 2d4 + 2 hit points.', { consumable: true, use: { heal: '2d4+2' }, rarity: 'common', magic: true }),
  potion_greater_healing: G('Potion of Greater Healing', 150, 'Regain 4d4 + 4 hit points.', { consumable: true, use: { heal: '4d4+4' }, rarity: 'uncommon', magic: true }),
  potion_water_breathing: G('Potion of Water Breathing', 180, 'Breathe underwater for 1 hour.', { consumable: true, use: { effect: 'water_breathing' }, rarity: 'uncommon', magic: true }),
  holy_water: G('Holy Water (flask)', 25, 'Thrown: 2d6 radiant to a fiend or undead.', { consumable: true }),
  antitoxin: G('Antitoxin', 50, 'Advantage on saves against poison for 1 hour.', { consumable: true }),
  acid: G('Acid (vial)', 25, 'Thrown: 2d6 acid damage.', { consumable: true }), alchemists_fire: G("Alchemist's Fire", 50, 'Thrown: 1d4 fire each turn until extinguished.', { consumable: true }),
  thieves_tools: G("Thieves' Tools", 25, 'Pick locks and disarm traps.'), healers_kit: G("Healer's Kit", 5, 'Stabilize a dying creature without a check (10 uses).', { charges: 10 }),
  herbalism_kit: G('Herbalism Kit', 5), arrows: G('Arrows (20)', 1, '', { ammo: 'arrows', qtyPer: 20 }), bolts: G('Crossbow Bolts (20)', 1, '', { ammo: 'bolts', qtyPer: 20 }),
  component_pouch: G('Component Pouch', 25, 'Holds material components for spells.'), arcane_focus: G('Arcane Focus (crystal)', 10), holy_symbol: G('Holy Symbol', 5), druidic_focus: G('Druidic Focus (sprig of mistletoe)', 1),
  spellbook: G('Spellbook', 50, 'Contains your wizard spells.'), lute: G('Lute', 35), flute: G('Flute', 2), drum: G('Drum', 6),
  caltrops: G('Caltrops (bag)', 1, 'Cover a 5-ft square; creatures entering must save or take damage.'), ball_bearings: G('Ball Bearings (bag)', 1),
  grappling_hook: G('Grappling Hook', 2), mirror_steel: G('Steel Mirror', 5), manacles: G('Manacles', 2), spyglass: G('Spyglass', 1000, 'Magnifies distant objects twofold.'),
  fishing_tackle: G('Fishing Tackle', 1), navigators_tools: G("Navigator's Tools", 25), disguise_kit: G('Disguise Kit', 25), climbers_kit: G("Climber's Kit", 25),
  common_clothes: G('Common Clothes', 0.5), fine_clothes: G('Fine Clothes', 15), dark_clothes: G('Dark Clothes with Hood', 1), prayer_book: G('Prayer Book', 25), incense: G('Stick of Incense', 0.01),
  ink_and_pen: G('Ink and Quill', 10), book: G('Book of Lore', 25), signet_ring: G('Signet Ring', 5), signal_whistle: G('Signal Whistle', 0.05),
  ball_of_string: G('Ball of String', 0.01), candle: G('Candle', 0.01), chalk: G('Chalk', 0.01), bell: G('Bell', 1), sack: G('Sack', 0.01),
  diving_helm: G('Diving Bell Helm', 30, 'Original gear: a weighted glass helm with a breathing hose. Extends breath underwater while connected.'),
  shell_charm: G('Shell Charm', 1, 'A local good-luck token sold on the Saltmarsh docks.'),
};

export const ITEMS = { ...WEAPONS, ...ARMOR, ...GEAR };
export function itemDef(key) { return ITEMS[key] || null; }

// Equipment packs are expanded into contents when chosen.
export const PACKS = {
  explorers: ['Explorer\'s Pack', [['backpack', 1], ['bedroll', 1], ['rations', 10], ['rope_hempen', 1], ['tinderbox', 1], ['torch', 10], ['waterskin', 1]]],
  dungeoneers: ['Dungeoneer\'s Pack', [['backpack', 1], ['crowbar', 1], ['hammer', 1], ['pitons', 1], ['torch', 10], ['tinderbox', 1], ['rations', 10], ['rope_hempen', 1], ['waterskin', 1]]],
  priests: ['Priest\'s Pack', [['backpack', 1], ['blanket', 1], ['candle', 10], ['tinderbox', 1], ['incense', 2], ['rations', 2], ['waterskin', 1]]],
  scholars: ['Scholar\'s Pack', [['backpack', 1], ['book', 1], ['ink_and_pen', 1]]],
  burglars: ['Burglar\'s Pack', [['backpack', 1], ['ball_bearings', 1], ['ball_of_string', 1], ['bell', 1], ['candle', 5], ['crowbar', 1], ['hammer', 1], ['pitons', 1], ['lantern_hooded', 1], ['oil', 2], ['rations', 5], ['tinderbox', 1], ['waterskin', 1], ['rope_hempen', 1]]],
  entertainers: ['Entertainer\'s Pack', [['backpack', 1], ['bedroll', 1], ['candle', 5], ['rations', 5], ['waterskin', 1], ['disguise_kit', 1]]],
  diplomats: ['Diplomat\'s Pack', [['fine_clothes', 1], ['ink_and_pen', 1], ['sack', 1]]],
};

// Two simplified starting packages per class. Items: [key, qty] or ['pack:name'].
export const STARTING_EQUIPMENT = {
  barbarian: [
    { label: 'Greataxe, two handaxes, explorer\'s pack, 4 javelins', items: [['greataxe', 1], ['handaxe', 2], ['javelin', 4], ['pack:explorers']] },
    { label: 'Greatsword, 4 javelins, explorer\'s pack', items: [['greatsword', 1], ['javelin', 4], ['pack:explorers']] },
  ],
  bard: [
    { label: 'Rapier, leather armor, dagger, lute, entertainer\'s pack', items: [['rapier', 1], ['leather', 1], ['dagger', 1], ['lute', 1], ['pack:entertainers']] },
    { label: 'Longsword, leather armor, dagger, flute, diplomat\'s pack', items: [['longsword', 1], ['leather', 1], ['dagger', 1], ['flute', 1], ['pack:diplomats']] },
  ],
  cleric: [
    { label: 'Mace, scale mail, light crossbow & 20 bolts, shield, holy symbol, priest\'s pack', items: [['mace', 1], ['scale_mail', 1], ['light_crossbow', 1], ['bolts', 1], ['shield', 1], ['holy_symbol', 1], ['pack:priests']] },
    { label: 'Warhammer, chain mail (Life domain), shield, holy symbol, explorer\'s pack', items: [['warhammer', 1], ['chain_mail', 1], ['shield', 1], ['holy_symbol', 1], ['pack:explorers']], requires: 'heavy' },
    { label: 'Mace, leather armor, shield, holy symbol, explorer\'s pack', items: [['mace', 1], ['leather', 1], ['shield', 1], ['holy_symbol', 1], ['pack:explorers']] },
  ],
  druid: [
    { label: 'Wooden shield, scimitar, leather armor, druidic focus, explorer\'s pack', items: [['shield', 1], ['scimitar', 1], ['leather', 1], ['druidic_focus', 1], ['pack:explorers']] },
    { label: 'Quarterstaff, sling, leather armor, druidic focus, explorer\'s pack', items: [['quarterstaff', 1], ['sling', 1], ['leather', 1], ['druidic_focus', 1], ['pack:explorers']] },
  ],
  fighter: [
    { label: 'Chain mail, longsword, shield, light crossbow & bolts, dungeoneer\'s pack', items: [['chain_mail', 1], ['longsword', 1], ['shield', 1], ['light_crossbow', 1], ['bolts', 1], ['pack:dungeoneers']] },
    { label: 'Leather armor, longbow & 20 arrows, two shortswords, explorer\'s pack', items: [['leather', 1], ['longbow', 1], ['arrows', 1], ['shortsword', 2], ['pack:explorers']] },
    { label: 'Chain mail, greatsword, 2 handaxes, explorer\'s pack', items: [['chain_mail', 1], ['greatsword', 1], ['handaxe', 2], ['pack:explorers']] },
  ],
  monk: [
    { label: 'Shortsword, 10 darts, explorer\'s pack', items: [['shortsword', 1], ['dart', 10], ['pack:explorers']] },
    { label: 'Quarterstaff, 10 darts, dungeoneer\'s pack', items: [['quarterstaff', 1], ['dart', 10], ['pack:dungeoneers']] },
  ],
  paladin: [
    { label: 'Chain mail, longsword, shield, 5 javelins, holy symbol, priest\'s pack', items: [['chain_mail', 1], ['longsword', 1], ['shield', 1], ['javelin', 5], ['holy_symbol', 1], ['pack:priests']] },
    { label: 'Chain mail, greatsword, 5 javelins, holy symbol, explorer\'s pack', items: [['chain_mail', 1], ['greatsword', 1], ['javelin', 5], ['holy_symbol', 1], ['pack:explorers']] },
  ],
  ranger: [
    { label: 'Scale mail, two shortswords, longbow & 20 arrows, explorer\'s pack', items: [['scale_mail', 1], ['shortsword', 2], ['longbow', 1], ['arrows', 1], ['pack:explorers']] },
    { label: 'Leather armor, two shortswords, longbow & 20 arrows, dungeoneer\'s pack', items: [['leather', 1], ['shortsword', 2], ['longbow', 1], ['arrows', 1], ['pack:dungeoneers']] },
  ],
  rogue: [
    { label: 'Rapier, shortbow & 20 arrows, leather armor, 2 daggers, thieves\' tools, burglar\'s pack', items: [['rapier', 1], ['shortbow', 1], ['arrows', 1], ['leather', 1], ['dagger', 2], ['thieves_tools', 1], ['pack:burglars']] },
    { label: 'Shortsword, shortbow & arrows, leather armor, 2 daggers, thieves\' tools, explorer\'s pack', items: [['shortsword', 1], ['shortbow', 1], ['arrows', 1], ['leather', 1], ['dagger', 2], ['thieves_tools', 1], ['pack:explorers']] },
  ],
  sorcerer: [
    { label: 'Light crossbow & bolts, arcane focus, 2 daggers, dungeoneer\'s pack', items: [['light_crossbow', 1], ['bolts', 1], ['arcane_focus', 1], ['dagger', 2], ['pack:dungeoneers']] },
    { label: 'Quarterstaff, component pouch, 2 daggers, explorer\'s pack', items: [['quarterstaff', 1], ['component_pouch', 1], ['dagger', 2], ['pack:explorers']] },
  ],
  warlock: [
    { label: 'Light crossbow & bolts, arcane focus, leather armor, 2 daggers, scholar\'s pack', items: [['light_crossbow', 1], ['bolts', 1], ['arcane_focus', 1], ['leather', 1], ['dagger', 2], ['pack:scholars']] },
    { label: 'Spear, component pouch, leather armor, 2 daggers, dungeoneer\'s pack', items: [['spear', 1], ['component_pouch', 1], ['leather', 1], ['dagger', 2], ['pack:dungeoneers']] },
  ],
  wizard: [
    { label: 'Quarterstaff, component pouch, spellbook, scholar\'s pack', items: [['quarterstaff', 1], ['component_pouch', 1], ['spellbook', 1], ['pack:scholars']] },
    { label: 'Dagger, arcane focus, spellbook, explorer\'s pack', items: [['dagger', 1], ['arcane_focus', 1], ['spellbook', 1], ['pack:explorers']] },
  ],
};

export const RARITY_COLORS = { common: '#b8b0a0', uncommon: '#4caf6a', rare: '#3b82f6', very_rare: '#a855f7', legendary: '#f59e0b', artifact: '#ef4444' };

// Items commonly stocked by Saltmarsh merchants (DM can open custom shops too)
export const DEFAULT_SHOP = ['potion_healing', 'rations', 'torch', 'rope_hempen', 'arrows', 'bolts', 'dagger', 'shortsword', 'spear', 'trident', 'net', 'leather', 'shield', 'healers_kit', 'oil', 'lantern_hooded', 'fishing_tackle', 'antitoxin', 'holy_water', 'shell_charm'];
