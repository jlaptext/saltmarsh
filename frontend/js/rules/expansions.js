// Expansion content registered into the core rules tables. Each entry names its sourcebook (`src`).
// Non-SRD text here is a brief functional summary written for this app, not the published wording —
// players should own the referenced books. Items flagged `verify` are shown to the DM as "adjudicate".
import { RACES, CLASSES, BACKGROUNDS, FIGHTING_STYLES, FIGHTING_STYLE_OPTIONS, FEATS } from './data.js';
import { GEAR } from './items.js';
import { STARTING_EQUIPMENT, ITEMS } from './items.js';
import { MONSTERS } from './monsters.js';

// ---------------------------------------------------------------- Races
RACES.wechselkind = {
  name: 'Wechselkind', src: 'ghpg', speed: 25, size: 'Small', asi: { dex: 2, cha: 1 }, languages: ['Common'], extraLanguages: 1,
  skills: ['acrobatics'], resist: ['poison'],
  mech: { creatureType: 'humanoid', noEat: true, noDrink: true, noBreathe: true, noSleep: true, immune: ['disease', 'magical aging'], saveAdvVs: ['poisoned'], moveThroughLarger: true },
  racialSpells: [{ spell: 'disguise_self', resource: 'faerie_glamour', ability: 'cha', note: 'Only to take the appearance of the person you were created to replace.' }],
  hasGlamourForm: true,
  verify: ['default ability score increase (printings differ; Customizing Your Origin can reassign it)', 'bonus language', 'Faerie Glamour spellcasting ability (Charisma assumed)'],
  blurb: 'A living doll shaped by faerie magic to replace a lost child. Tireless, hard to poison, and unsettling to those who knew the original.',
  traits: [
    ['Living Doll', 'You do not need to eat, drink, breathe or sleep. You are still a Humanoid for all rules and spells.'],
    ['Artificial Resilience', 'Resistance to poison damage and advantage on saving throws against being poisoned. Immune to disease and to magical aging.'],
    ['Nimble Frame', 'Proficiency in Acrobatics. You can move through the space of any creature larger than you (you cannot end your move there).'],
    ['Faerie Glamour', 'Once per long rest you can cast Disguise Self without a spell slot, but only to look like the person you were made to replace.'],
  ],
};
RACES.halfling.mech = { ...(RACES.halfling.mech || {}), moveThroughLarger: true };
RACES.dwarf.mech = { ...(RACES.dwarf.mech || {}), saveAdvVs: ['poison', 'poisoned'] };
for (const r of Object.values(RACES)) { r.mech = { creatureType: 'humanoid', ...(r.mech || {}) }; r.size = r.size || 'Medium'; }

// ---------------------------------------------------------------- Backgrounds
const NEW_GEAR = {
  small_knife: { name: 'Small Knife', kind: 'gear', cost: 0.5, desc: 'A pocket blade. The DM decides if it works as an improvised weapon.' },
  city_map: { name: 'Map of Your Home City', kind: 'gear', cost: 0, desc: 'Hand-drawn alleys, roofs and shortcuts.' },
  pet_mouse: { name: 'Pet Mouse', kind: 'gear', cost: 0, desc: 'A tiny, loyal companion. Rename it on your character sheet.' },
  parents_token: { name: 'Token of Your Parents', kind: 'gear', cost: 0, desc: 'A keepsake from the family you came from.' },
  belt_pouch: { name: 'Belt Pouch', kind: 'gear', cost: 0.5 },
};
Object.assign(GEAR, NEW_GEAR); Object.assign(ITEMS, NEW_GEAR); // ITEMS is the lookup table used by inventory code
for (const b of Object.values(BACKGROUNDS)) b.src = b.src || 'house';
BACKGROUNDS.acolyte.src = 'srd';
BACKGROUNDS.urchin = {
  name: 'Urchin', src: 'phb', skills: ['sleight_of_hand', 'stealth'], tools: ['Disguise kit', "Thieves' tools"],
  equipment: [['small_knife', 1], ['city_map', 1], ['pet_mouse', 1], ['parents_token', 1], ['common_clothes', 1], ['belt_pouch', 1]], gp: 10,
  renameable: { pet_mouse: 'Your pet mouse', parents_token: 'Your keepsake' },
  feature: ['City Secrets', 'You know the hidden routes of cities; out of combat you and your companions travel between places in a city about twice as fast.'],
  blurb: 'You grew up alone on the streets, surviving by wits, speed and quiet hands.',
};
BACKGROUNDS.custom.src = 'house';

// ---------------------------------------------------------------- Fighter: Battle Master (PHB)
CLASSES.fighter.subclasses.champion.src = 'srd';
CLASSES.fighter.subclasses.battle_master = { name: 'Battle Master', src: 'phb', blurb: 'A tactician who spends superiority dice on combat maneuvers.' };
CLASSES.fighter.features.push(
  [3, 'Combat Superiority', 'Battle Master: learn maneuvers fueled by superiority dice (4 × d8). Dice return on a short or long rest. Save DC = 8 + proficiency + STR or DEX modifier.', 'battle_master'],
  [3, 'Student of War', 'Battle Master: proficiency with one type of artisan\'s tools.', 'battle_master'],
  [7, 'Know Your Enemy', 'Battle Master: study a creature for 1 minute outside combat to learn how it compares to you (the DM tells you).', 'battle_master'],
  [7, 'Additional Maneuvers', 'Battle Master: 5 superiority dice and 2 more maneuvers.', 'battle_master'],
  [10, 'Improved Combat Superiority', 'Battle Master: superiority dice become d10s; learn 2 more maneuvers.', 'battle_master'],
  [15, 'Relentless', 'Battle Master: if you roll initiative with no superiority dice, you regain one.', 'battle_master'],
);
CLASSES.fighter.features.sort((a, b) => a[0] - b[0]);
for (const c of Object.values(CLASSES)) for (const s of Object.values(c.subclasses)) s.src = s.src || 'srd';
export const ARTISAN_TOOLS = ["Alchemist's supplies", "Brewer's supplies", "Calligrapher's supplies", "Carpenter's tools", "Cartographer's tools", "Cobbler's tools", "Cook's utensils", "Glassblower's tools", "Jeweler's tools", "Leatherworker's tools", "Mason's tools", "Painter's supplies", "Potter's tools", "Smith's tools", "Tinker's tools", "Weaver's tools", "Woodcarver's tools"];

STARTING_EQUIPMENT.fighter.push({ label: 'Rapier & shield, leather armor, longbow & 20 arrows, two handaxes, explorer\'s pack', items: [['rapier', 1], ['shield', 1], ['leather', 1], ['longbow', 1], ['arrows', 1], ['handaxe', 2], ['pack:explorers']] });

// ---------------------------------------------------------------- Fighting styles
for (const k of Object.keys(FIGHTING_STYLES)) FIGHTING_STYLES[k].src = 'srd';
Object.assign(FIGHTING_STYLES, {
  blind_fighting: Object.assign(['Blind Fighting', 'Blindsight out to 10 ft: you can see creatures within 10 ft that are invisible or hidden, unless they are behind total cover.'], { src: 'tcoe' }),
  interception: Object.assign(['Interception', 'Reaction: when a creature you can see hits an ally within 5 ft of you, reduce the damage by 1d10 + your proficiency bonus (needs a shield or a simple/martial weapon).'], { src: 'tcoe' }),
  superior_technique: Object.assign(['Superior Technique', 'Learn one Battle Master maneuver and gain one superiority die (d6) for it.'], { src: 'tcoe' }),
  thrown_weapon: Object.assign(['Thrown Weapon Fighting', 'Draw thrown weapons as part of the attack; +2 damage on ranged attacks made with a thrown weapon.'], { src: 'tcoe' }),
  unarmed_fighting: Object.assign(['Unarmed Fighting', 'Unarmed strikes deal 1d6 + STR (1d8 if you hold no weapon or shield).'], { src: 'tcoe' }),
});
FIGHTING_STYLE_OPTIONS.fighter.push('blind_fighting', 'interception', 'superior_technique', 'thrown_weapon', 'unarmed_fighting');
FIGHTING_STYLE_OPTIONS.paladin.push('blind_fighting', 'interception');
FIGHTING_STYLE_OPTIONS.ranger.push('blind_fighting', 'thrown_weapon');

// ---------------------------------------------------------------- Maneuvers (PHB + TCoE)
// use: preAttack | attackRoll | onHit | bonus | replaceAttack | move | reactionMiss | reactionHit | reactionEnter | check | initiative
// auto: true = fully resolved by the engine; 'partial' = engine applies the dice, the DM narrates the rest.
const MV = (name, src, use, desc, extra = {}) => ({ name, src, use, desc, auto: true, ...extra });
export const MANEUVERS = {
  commanders_strike: MV("Commander's Strike", 'phb', 'replaceAttack', 'Give up one of your attacks and use a bonus action: your companion immediately attacks with their reaction and adds the die to damage.'),
  disarming_attack: MV('Disarming Attack', 'phb', 'onHit', 'Add the die to damage; the target makes a STR save or drops one held item.', { save: 'str', auto: 'partial' }),
  distracting_strike: MV('Distracting Strike', 'phb', 'onHit', 'Add the die to damage; the next attack against the target by someone else before your next turn has advantage.'),
  evasive_footwork: MV('Evasive Footwork', 'phb', 'move', 'When you move, add the die to your AC until you stop moving.'),
  feinting_attack: MV('Feinting Attack', 'phb', 'bonus', 'Bonus action: feint at a creature within 5 ft. Your next attack against it this turn has advantage and adds the die to damage on a hit.'),
  goading_attack: MV('Goading Attack', 'phb', 'onHit', 'Add the die to damage; the target makes a WIS save or has disadvantage attacking anyone but you until the end of your next turn.', { save: 'wis' }),
  lunging_attack: MV('Lunging Attack', 'phb', 'preAttack', 'Your melee reach increases by 5 ft for this attack; add the die to damage on a hit.'),
  maneuvering_attack: MV('Maneuvering Attack', 'phb', 'onHit', 'Add the die to damage; an ally can use their reaction to move half their speed without provoking the target.', { auto: 'partial' }),
  menacing_attack: MV('Menacing Attack', 'phb', 'onHit', 'Add the die to damage; the target makes a WIS save or is frightened of you until the end of your next turn.', { save: 'wis' }),
  parry: MV('Parry', 'phb', 'reactionHit', 'Reaction when a melee attack hits you: reduce the damage by the die + your DEX modifier.'),
  precision_attack: MV('Precision Attack', 'phb', 'attackRoll', 'Add the die to an attack roll (used automatically only when it could turn a miss into a hit).'),
  pushing_attack: MV('Pushing Attack', 'phb', 'onHit', 'Add the die to damage; a Large or smaller target makes a STR save or is pushed 15 ft away.', { save: 'str' }),
  rally: MV('Rally', 'phb', 'bonus', 'Bonus action: a companion who can hear you gains temporary HP equal to the die + your CHA modifier.'),
  riposte: MV('Riposte', 'phb', 'reactionMiss', 'Reaction when a creature misses you with a melee attack: attack it, adding the die to damage on a hit.'),
  sweeping_attack: MV('Sweeping Attack', 'phb', 'onHit', 'On a melee hit, another creature within 5 ft of the target (and in your reach) takes the die as damage if your attack roll would also hit it.'),
  trip_attack: MV('Trip Attack', 'phb', 'onHit', 'Add the die to damage; a Large or smaller target makes a STR save or falls prone.', { save: 'str' }),
  ambush: MV('Ambush', 'tcoe', 'initiative', 'Add the die to a Stealth check or an initiative roll (if you are not incapacitated).', { skills: ['stealth'] }),
  bait_and_switch: MV('Bait and Switch', 'tcoe', 'bonus', 'On your turn, spend 5 ft of movement to swap places with a willing companion within 5 ft. You or they add the die to AC until the start of your next turn.'),
  brace: MV('Brace', 'tcoe', 'reactionEnter', 'Reaction when a creature you can see moves into your melee reach: attack it, adding the die to damage.'),
  commanding_presence: MV('Commanding Presence', 'tcoe', 'check', 'Add the die to an Intimidation, Performance or Persuasion check.', { skills: ['intimidation', 'performance', 'persuasion'] }),
  grappling_strike: MV('Grappling Strike', 'tcoe', 'onHit', 'After hitting with a melee attack, use a bonus action to grapple the target, adding the die to your Athletics check.'),
  quick_toss: MV('Quick Toss', 'tcoe', 'bonus', 'Bonus action: make a ranged attack with a thrown weapon, adding the die to damage on a hit.'),
  tactical_assessment: MV('Tactical Assessment', 'tcoe', 'check', 'Add the die to an Investigation, History or Insight check.', { skills: ['investigation', 'history', 'insight'] }),
};

// ---------------------------------------------------------------- Feats
FEATS.grappler = { name: 'Grappler', src: 'srd', desc: 'Advantage on attacks against a creature you are grappling; you can try to pin a grappled creature.', prereq: { str: 13 } };
FEATS.skill_expert = { name: 'Skill Expert', src: 'tcoe', desc: '+1 to one ability score, proficiency in one skill, and expertise in one skill you are proficient in.', choose: { ability: 1, skill: 1, expertise: 1 } };
FEATS.martial_adept = { name: 'Martial Adept', src: 'phb', desc: 'Learn two Battle Master maneuvers and gain one superiority die (d6, or adds to your pool).', choose: { maneuvers: 2 } };

// ---------------------------------------------------------------- Monster sizes (for moving through larger creatures)
const SIZES = { crab: 'Tiny', stirge: 'Tiny', will_o_wisp: 'Tiny', giant_rat: 'Small', ogre: 'Large', giant_octopus: 'Large', killer_whale: 'Huge', plesiosaurus: 'Large', water_elemental: 'Large', crocodile: 'Large', hunter_shark: 'Large', giant_toad: 'Large', giant_spider: 'Large', merrow: 'Large', pony: 'Medium' };
for (const [k, m] of Object.entries(MONSTERS)) m.size = m.size || SIZES[k] || 'Medium';
export const SIZE_ORDER = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
export const sizeRank = s => Math.max(0, SIZE_ORDER.indexOf(s || 'Medium'));

export { ITEMS };
