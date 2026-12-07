// Player's Handbook (2014) backgrounds, Ghosts of Saltmarsh backgrounds and magic items, and the gear they need.
// Everything here is a short functional summary written for this project (no book text). Players should own the books.
// Spoiler-free on purpose: the DM-only details behind each "Saltmarsh tie" live server-side (worker/src/content).
import { BACKGROUNDS } from './data.js';
import { GEAR, ITEMS } from './items.js';
import { ARTISAN_TOOLS } from './expansions.js';

export const GAMING_SETS = ['Dice set', 'Dragonchess set', 'Playing card set', 'Three-Dragon Ante set'];
export const INSTRUMENTS = ['Bagpipes', 'Drum', 'Dulcimer', 'Flute', 'Horn', 'Lute', 'Lyre', 'Pan flute', 'Shawm', 'Viol'];
export const TOOL_LISTS = { artisan: ARTISAN_TOOLS, gaming: GAMING_SETS, instrument: INSTRUMENTS };
export const TOOL_LIST_NAMES = { artisan: "artisan's tools", gaming: 'gaming set', instrument: 'musical instrument' };

const g = (name, cost, desc = '', extra = {}) => ({ name, kind: 'gear', cost, desc, ...extra });
const NEW_GEAR = {
  vestments: g('Vestments', 1), traveler_clothes: g("Traveler's Clothes", 2), costume: g('Costume', 5),
  con_tools: g('Tools of the Con', 0, 'Weighted dice, marked cards, stoppered bottles of colored water or a signet ring of an imaginary duke — choose with the DM.'),
  forgery_kit: g('Forgery Kit', 15), favor_admirer: g('Favor of an Admirer', 0, 'A love letter, lock of hair or trinket.'),
  shovel: g('Shovel', 2), iron_pot: g('Iron Pot', 2), artisans_tools: g("Artisan's Tools", 10, 'The tools of your chosen trade.'),
  guild_letter: g('Letter of Introduction from Your Guild', 0), scroll_case_notes: g('Scroll Case of Notes', 1, 'Notes from your studies or prayers.'),
  pedigree_scroll: g('Scroll of Pedigree', 0), hunting_trap: g('Hunting Trap', 5), animal_trophy: g('Trophy from an Animal You Killed', 0),
  colleague_letter: g('Letter from a Dead Colleague', 0, 'It poses a question you have not yet answered.'),
  silk_rope: g('Silk Rope (50 ft.)', 10), lucky_charm: g('Lucky Charm', 0, 'A rabbit foot, a stone with a hole, or similar.'),
  rank_insignia: g('Insignia of Rank', 0), enemy_trophy: g('Trophy Taken from a Fallen Enemy', 0), gaming_set: g('Gaming Set', 1, 'Dice or cards — whichever set you are proficient with.'),
  musical_instrument: g('Musical Instrument', 2, 'The instrument you are proficient with.'), quarterstaff_staff: g('Staff', 0.2),
  fishing_lure: g('Favorite Fishing Lure', 0.1), wading_boots: g('Oiled Leather Wading Boots', 1),
  comrades_dagger: g("Fallen Comrade's Dagger", 2, 'A dagger that belonged to a fallen comrade (counts as a dagger if wielded).', { weaponKey: 'dagger' }),
  unit_flag: g('Folded Flag of Your Ship or Company', 0), carpenters_tools: g("Carpenter's Tools", 8, 'Needed for ship repairs.'),
  blank_book: g('Blank Book', 25), ink_bottle: g('Ink (1 ounce bottle)', 10), ink_pen: g('Ink Pen', 0.02),
  fancy_vest: g('Fancy Leather Vest', 5), leather_boots: g('Pair of Leather Boots', 2), leather_pouch: g('Leather Pouch', 0.5), net_fishing: g('Fishing Net', 1),
};

// Ghosts of Saltmarsh appendix B magic items (functional summaries). Engine fields: grants = passive senses/movement while worn/attuned.
const MAGIC = {
  charm_of_plant_command: g('Charm of Plant Command', 500, 'Rare, attunement. 3 charges (regain all at dawn): spend 1 as an action to cast speak with plants; while it lasts you have advantage on Charisma checks to influence plants.', { magic: true, rarity: 'rare', attunement: true, charges: 3, src: 'gos' }),
  cursed_luckstone: g('Cursed Luckstone', 300, 'Uncommon, attunement. Once per dawn, gain advantage on one ability check. Cursed: you cannot get rid of it until remove curse, and after using it your next two ability checks have disadvantage.', { magic: true, rarity: 'uncommon', attunement: true, cursed: true, src: 'gos' }),
  helm_of_underwater_action: g('Helm of Underwater Action', 300, 'Uncommon, attunement. While worn: breathe underwater, darkvision 60 ft. and a 30 ft. swimming speed.', { magic: true, rarity: 'uncommon', attunement: true, grants: { swim: 30, darkvision: 60, waterBreathing: true }, src: 'gos' }),
  pipe_of_remembrance: g('Pipe of Remembrance', 75, 'Common. Once per dawn its smoke re-enacts your greatest deeds in moving shapes for a few minutes.', { magic: true, rarity: 'common', src: 'gos' }),
  pressure_capsule: g('Pressure Capsule', 75, 'Common, consumable. Swallow it to ignore the effects of swimming deeper than 100 feet.', { magic: true, rarity: 'common', consumable: true, use: { effect: 'deep_dive' }, src: 'gos' }),
  sekolahian_statuette: g('Sekolahian Worshiping Statuette', 75, 'Common. A sandstone shark that snaps at tiny sea creatures held to its mouth (1 piercing damage, once per hour).', { magic: true, rarity: 'common', src: 'gos' }),
};
Object.assign(GEAR, NEW_GEAR, MAGIC); Object.assign(ITEMS, NEW_GEAR, MAGIC);
export const SALTMARSH_MAGIC_ITEMS = Object.keys(MAGIC);

// toolChoice: [{ list, n }] picked into ch.bgTools. gearChoice: [[a, b]] — pick one (ch.bgGear[i]); first is default.
// replaceGear: generic item key → the chosen tool name becomes the item's name.
// tie: Saltmarsh connection from the book (labels only; DM detail is server-side). story: free-text personal detail prompt.
const PHB = {
  acolyte: { name: 'Acolyte', src: 'srd', skills: ['insight', 'religion'], languages: 2, equipment: [['holy_symbol', 1], ['prayer_book', 1], ['incense', 5], ['vestments', 1], ['common_clothes', 1], ['belt_pouch', 1]], gp: 15, feature: ['Shelter of the Faithful', 'Temples of your faith give you and your companions free healing and care, and the priests will help you.'], blurb: 'You served a temple and know its rites and people.',
    tie: { label: 'Your faith in Saltmarsh', options: { procan: 'Follower of Procan, god of sea and storms (temple in Saltmarsh)', missionary: 'Missionary of another god, founding a shrine in town' } } },
  charlatan: { name: 'Charlatan', src: 'phb', skills: ['deception', 'sleight_of_hand'], tools: ['Disguise kit', 'Forgery kit'], equipment: [['fine_clothes', 1], ['disguise_kit', 1], ['con_tools', 1], ['belt_pouch', 1]], gp: 15, feature: ['False Identity', 'You keep a second identity with documents, contacts and a disguise, and you can forge papers you have seen.'], blurb: 'Swindles, false names and a silver tongue.',
    tie: { label: 'Saltmarsh connection', options: { winston: 'You trade with a shopkeeper in town who knows everyone' } } },
  criminal: { name: 'Criminal', src: 'phb', skills: ['deception', 'stealth'], tools: ["Thieves' tools"], toolChoice: [{ list: 'gaming', n: 1 }], equipment: [['crowbar', 1], ['dark_clothes', 1], ['belt_pouch', 1]], gp: 15, feature: ['Criminal Contact', 'You have a reliable contact in the underworld who passes messages for you across long distances.'], blurb: 'You broke the law for a living.',
    tie: { label: 'Saltmarsh connection', options: { empty_net: 'Smuggling work arranged through a dockside tavern' } } },
  entertainer: { name: 'Entertainer', src: 'phb', skills: ['acrobatics', 'performance'], tools: ['Disguise kit'], toolChoice: [{ list: 'instrument', n: 1 }], equipment: [['musical_instrument', 1], ['favor_admirer', 1], ['costume', 1], ['belt_pouch', 1]], replaceGear: { musical_instrument: 'instrument' }, gp: 15, feature: ['By Popular Demand', 'You can always find a place to perform for free food and lodging, and locals come to know you.'], blurb: 'You thrive in front of an audience.',
    tie: { label: 'Your regular venue', options: { wicker_goat: 'The Wicker Goat (guards and dwarf miners)', snapping_line: 'The Snapping Line (fishers, sailors, dock laborers)' } } },
  folk_hero: { name: 'Folk Hero', src: 'phb', skills: ['animal_handling', 'survival'], tools: ['Vehicles (land)'], toolChoice: [{ list: 'artisan', n: 1 }], equipment: [['artisans_tools', 1], ['shovel', 1], ['iron_pot', 1], ['common_clothes', 1], ['belt_pouch', 1]], replaceGear: { artisans_tools: 'artisan' }, gp: 10, feature: ['Rustic Hospitality', 'Common folk will hide and shelter you (if you do not endanger them).'], blurb: 'Ordinary people see you as their champion.',
    tie: { label: 'Your heroic deed in Saltmarsh', options: { slavers: 'Freed captured fishers from a raiders\' ship', fire: 'Saved the docks from a fire', goblins: 'Held off a goblin raid until the militia arrived', pirates: 'Raised the alarm when pirates raided the warehouses' } } },
  guild_artisan: { name: 'Guild Artisan', src: 'phb', skills: ['insight', 'persuasion'], toolChoice: [{ list: 'artisan', n: 1 }], languages: 1, equipment: [['artisans_tools', 1], ['guild_letter', 1], ['traveler_clothes', 1], ['belt_pouch', 1]], replaceGear: { artisans_tools: 'artisan' }, gp: 15, feature: ['Guild Membership', 'Your guild offers lodging, food and support, and can open doors with officials (for dues of 5 gp a month).'], blurb: 'A skilled craftsperson with a guild behind you.',
    tie: { label: 'Your guild in Saltmarsh', options: { mariners: "The mariners' guild (rope, sails, ship supplies)", dwarven: 'The supply guild serving the dwarven mine' } } },
  hermit: { name: 'Hermit', src: 'phb', skills: ['medicine', 'religion'], tools: ['Herbalism kit'], languages: 1, equipment: [['scroll_case_notes', 1], ['blanket', 1], ['common_clothes', 1], ['herbalism_kit', 1]], gp: 5, feature: ['Discovery', 'Your seclusion revealed a unique and powerful secret (work it out with the DM).'], blurb: 'You lived in seclusion for a long time.',
    tie: { label: 'What drove you back to town', options: { meeting: 'A secret meeting you stumbled on outside town', ghost: 'A ghost that haunts your dreams', wave: 'Visions of a terrible wave', lizardfolk: 'Your friends in the swamp vanished' } } },
  noble: { name: 'Noble', src: 'phb', skills: ['history', 'persuasion'], toolChoice: [{ list: 'gaming', n: 1 }], languages: 1, equipment: [['fine_clothes', 1], ['signet_ring', 1], ['pedigree_scroll', 1], ['belt_pouch', 1]], gp: 25, feature: ['Position of Privilege', 'People assume you belong; you can get an audience with local officials (in Saltmarsh, 1d6 + 1 days).'], blurb: 'You were born to wealth and title.',
    tie: { label: 'Why you came to Saltmarsh', options: { envoy: 'Sent quietly by the crown to observe the region', manor: 'A younger child of a small local manor seeking fame', barony: 'Holder of a royal writ to found a new barony' } } },
  outlander: { name: 'Outlander', src: 'phb', skills: ['athletics', 'survival'], toolChoice: [{ list: 'instrument', n: 1 }], languages: 1, equipment: [['quarterstaff_staff', 1], ['hunting_trap', 1], ['animal_trophy', 1], ['traveler_clothes', 1], ['belt_pouch', 1]], gp: 10, feature: ['Wanderer', 'You remember maps and terrain well and can find food and water for yourself and five others each day.'], blurb: 'You grew up far from civilization.',
    tie: { label: 'How you reached Saltmarsh', options: { shipwreck: 'Survived a shipwreck and long years stranded', marsh_village: 'Fled the destruction of your marsh village', rescued: 'Rescued from a slaver ship by Keoish marines' } } },
  sage: { name: 'Sage', src: 'phb', skills: ['arcana', 'history'], languages: 2, equipment: [['ink_bottle', 1], ['ink_pen', 1], ['small_knife', 1], ['colleague_letter', 1], ['common_clothes', 1], ['belt_pouch', 1]], gp: 10, feature: ['Researcher', 'If you do not know a piece of lore, you usually know where or from whom to learn it.'], blurb: 'Years of study in libraries and with scholars.',
    tie: { label: 'Your work in Saltmarsh', options: { historian: 'Historical researcher working with local loremasters', arcane: 'Former assistant to the town wizard' } } },
  sailor: { name: 'Sailor', src: 'phb', skills: ['athletics', 'perception'], tools: ["Navigator's tools", 'Vehicles (water)'], equipment: [['belaying_pin', 1], ['silk_rope', 1], ['lucky_charm', 1], ['common_clothes', 1], ['belt_pouch', 1]], gp: 10, feature: ["Ship's Passage", 'You can get free passage on a sailing ship for yourself and companions, in exchange for helping the crew.'], blurb: 'Years before the mast.',
    tie: { label: 'Local or foreign?', options: { local: 'Local sea dog with friends all over the docks', foreign: 'Traveler from a distant port, new in town' } } },
  soldier: { name: 'Soldier', src: 'phb', skills: ['athletics', 'intimidation'], tools: ['Vehicles (land)'], toolChoice: [{ list: 'gaming', n: 1 }], equipment: [['rank_insignia', 1], ['enemy_trophy', 1], ['gaming_set', 1], ['common_clothes', 1], ['belt_pouch', 1]], replaceGear: { gaming_set: 'gaming' }, gp: 10, feature: ['Military Rank', 'Soldiers loyal to your former organization still recognize your authority and influence.'], blurb: 'You trained and served in an army.',
    tie: { label: 'Saltmarsh connection', options: { guard: 'Veteran with friends in the town guard', farm: 'Veteran with friends in the guard and a small farm outside town' } } },
};
// Urchin already exists (expansions.js); give it the Saltmarsh tie.
BACKGROUNDS.urchin.tie = { label: 'A council member you know something about', options: { eda: 'Eda Oweland', gellan: 'Gellan Primewater', anders: 'Anders Solmor', eliander: 'Eliander Fireborn', manistrad: 'Manistrad Copperlocks' }, extra: 'The DM will share a secret about them, or you can describe a favor they owe you.' };

const GOS = {
  fisher: { name: 'Fisher', src: 'gos', skills: ['history', 'survival'], languages: 1, equipment: [['fishing_tackle', 1], ['net_fishing', 1], ['traveler_clothes', 1], ['belt_pouch', 1]], gearChoice: [['fishing_lure', 'wading_boots']], gp: 10,
    feature: ['Harvest the Water', 'Advantage on checks using fishing tackle. With water that holds sea life you can live a moderate lifestyle as a fisher and catch enough to feed yourself and up to ten others each day.'], blurb: 'Your life has been nets, boats and the horizon.',
    story: { label: 'Fishing tale', hint: 'The tale (tall or true) you tell. Once a day, telling it can make willing listeners friendly — the DM decides how many.' },
    tie: { label: 'Saltmarsh connection', options: { owelands: 'Friend of the leading fishing family in town' } } },
  marine: { name: 'Marine', src: 'gos', skills: ['athletics', 'survival'], tools: ['Vehicles (water)', 'Vehicles (land)'], equipment: [['comrades_dagger', 1], ['unit_flag', 1], ['traveler_clothes', 1], ['belt_pouch', 1]], gp: 10,
    feature: ['Steady', 'You can travel up to 16 hours a day before a forced march tires you, and you can always find a safe place to land a boat if one exists.'], blurb: 'Trained for battle on beaches, decks and rocky shores.',
    story: { label: 'Hardship endured', hint: 'The ordeal that forged you and still guides your choices.' },
    tie: { label: 'Saltmarsh connection', options: { marines: "Former member of Saltmarsh's marine contingent" } } },
  shipwright: { name: 'Shipwright', src: 'gos', skills: ['history', 'perception'], tools: ["Carpenter's tools", 'Vehicles (water)'], equipment: [['carpenters_tools', 1], ['blank_book', 1], ['ink_bottle', 1], ['ink_pen', 1], ['traveler_clothes', 1], ['leather_pouch', 1]], gp: 10,
    feature: ["I'll Patch It!", "With carpenter's tools and wood you can restore 5 × your proficiency bonus hull hit points to a ship — once, until the ship is hauled ashore and fully repaired."], blurb: 'You build, mend and dream of ships.',
    story: { label: 'Life at sea', hint: 'How life at sea and in port shaped you.' },
    tie: { label: 'Your contact among the town leaders', options: { eda: 'Eda Oweland', gellan: 'Gellan Primewater', anders: 'Anders Solmor' } } },
  smuggler: { name: 'Smuggler', src: 'gos', skills: ['athletics', 'deception'], tools: ['Vehicles (water)'], equipment: [['common_clothes', 1], ['leather_pouch', 1]], gearChoice: [['fancy_vest', 'leather_boots']], gp: 15,
    feature: ['Down Low', 'Smugglers in most towns will hide you and your companions for free in safe houses (poor lifestyle), and keep your presence secret if you wish.'], blurb: 'Contraband, moonless nights and a story for every port.',
    story: { label: 'Claim to fame', hint: 'The one daring run that sets you apart — you tell it often.' },
    tie: { label: 'Saltmarsh connection', options: { ring: 'You know the people behind the biggest smuggling ring on this coast' } } },
};

// The old house-written Fisher and Smuggler stay available under new keys (existing characters are migrated to them).
const oldFisher = BACKGROUNDS.fisher, oldSmuggler = BACKGROUNDS.smuggler;
if (oldFisher && !oldFisher.src?.startsWith('gos')) BACKGROUNDS.coastal_fisher = { ...oldFisher, name: 'Coastal Fisher (house)', src: 'house' };
if (oldSmuggler && !oldSmuggler.src?.startsWith('gos')) BACKGROUNDS.cove_runner = { ...oldSmuggler, name: 'Cove Runner (house)', src: 'house' };
Object.assign(BACKGROUNDS, PHB, GOS);
export const BACKGROUND_RENAMES_V3 = { fisher: 'coastal_fisher', smuggler: 'cove_runner' };

// Order the cards: PHB, Saltmarsh, then house and custom.
const order = ['acolyte', 'charlatan', 'criminal', 'entertainer', 'folk_hero', 'guild_artisan', 'hermit', 'noble', 'outlander', 'sage', 'sailor', 'soldier', 'urchin', 'fisher', 'marine', 'shipwright', 'smuggler'];
const sorted = Object.fromEntries([...order.filter(k => BACKGROUNDS[k]).map(k => [k, BACKGROUNDS[k]]), ...Object.entries(BACKGROUNDS).filter(([k]) => !order.includes(k) && k !== 'custom'), ['custom', BACKGROUNDS.custom]]);
for (const k of Object.keys(BACKGROUNDS)) delete BACKGROUNDS[k];
Object.assign(BACKGROUNDS, sorted);

// Validate the background-specific choices. Returns error strings; mutates ch (bgTools, bgGear, bgTie, bgStory).
export function validateBackgroundChoices(ch, errors) {
  const bg = BACKGROUNDS[ch.background]; if (!bg) return;
  const picks = []; let i = 0;
  for (const tc of bg.toolChoice || []) {
    const list = TOOL_LISTS[tc.list] || [];
    const got = [...new Set((ch.bgTools || []).filter(t => list.includes(t)))].filter(t => !picks.includes(t)).slice(0, tc.n);
    if (got.length < tc.n) errors.push(`Choose ${tc.n === 1 ? 'a' : tc.n} ${TOOL_LIST_NAMES[tc.list]} for your background.`);
    picks.push(...got); i++;
  }
  ch.bgTools = picks;
  ch.bgGear = (bg.gearChoice || []).map((opts, j) => opts.includes(ch.bgGear?.[j]) ? ch.bgGear[j] : opts[0]);
  ch.bgTie = bg.tie?.options?.[ch.bgTie] ? ch.bgTie : (bg.tie ? Object.keys(bg.tie.options)[0] : null);
  ch.bgStory = String(ch.bgStory || '').slice(0, 600);
}

// Items a background grants, after choices (used by finalizeNewCharacter).
export function backgroundEquipment(ch) {
  const bg = BACKGROUNDS[ch.background] || {};
  const list = [...(bg.equipment || []), ...(ch.bgGear || []).map(k => [k, 1])];
  const names = {};
  for (const [key, listName] of Object.entries(bg.replaceGear || {})) { const pick = (ch.bgTools || []).find(t => (TOOL_LISTS[listName] || []).includes(t)); if (pick) names[key] = pick; }
  return { list, names };
}

export function backgroundTieLabel(ch) { const bg = BACKGROUNDS[ch.background]; return bg?.tie?.options?.[ch.bgTie] || ''; }
