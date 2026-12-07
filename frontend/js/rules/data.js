// Core D&D 5e (2014) rules data.
// Includes material from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC,
// licensed under CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/legalcode).
// Descriptions are condensed summaries. Backgrounds other than Acolyte are original to this project.

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABILITY_NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };

export const SKILLS = {
  acrobatics: 'dex', animal_handling: 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int',
  insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis',
  performance: 'cha', persuasion: 'cha', religion: 'int', sleight_of_hand: 'dex', stealth: 'dex', survival: 'wis',
};
export const SKILL_NAMES = Object.fromEntries(Object.keys(SKILLS).map(k => [k, k.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ')]));
SKILL_NAMES.sleight_of_hand = 'Sleight of Hand';
SKILL_NAMES.animal_handling = 'Animal Handling';

export const ALIGNMENTS = ['Lawful Good', 'Neutral Good', 'Chaotic Good', 'Lawful Neutral', 'True Neutral', 'Chaotic Neutral', 'Lawful Evil', 'Neutral Evil', 'Chaotic Evil'];
export const LANGUAGES = ['Common', 'Dwarvish', 'Elvish', 'Giant', 'Gnomish', 'Goblin', 'Halfling', 'Orc', 'Abyssal', 'Celestial', 'Draconic', 'Deep Speech', 'Infernal', 'Primordial', 'Sylvan', 'Undercommon'];

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
export const POINT_BUY_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const POINT_BUY_BUDGET = 27;

export const XP_LEVELS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
// Per-character encounter thresholds [easy, medium, hard, deadly]
export const XP_THRESHOLDS = [null,
  [25, 50, 75, 100], [50, 100, 150, 200], [75, 150, 225, 400], [125, 250, 375, 500], [250, 500, 750, 1100],
  [300, 600, 900, 1400], [350, 750, 1100, 1700], [450, 900, 1400, 2100], [550, 1100, 1600, 2400], [600, 1200, 1900, 2800],
  [800, 1600, 2400, 3600], [1000, 2000, 3000, 4500], [1100, 2200, 3400, 5100], [1250, 2500, 3800, 5700], [1400, 2800, 4300, 6400],
  [1600, 3200, 4800, 7200], [2000, 3900, 5900, 8800], [2100, 4200, 6300, 9500], [2400, 4900, 7300, 10900], [2800, 5700, 8500, 12700]];
export const CR_XP = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900, '8': 3900, '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000 };

export const CONDITIONS = {
  blinded: 'Can\'t see. Attacks against you have advantage; your attacks have disadvantage. Auto-fail checks needing sight.',
  charmed: 'Can\'t attack the charmer or target it with harmful effects. The charmer has advantage on social checks with you.',
  deafened: 'Can\'t hear. Auto-fail checks needing hearing.',
  frightened: 'Disadvantage on checks and attacks while the source of fear is in sight. Can\'t willingly move closer to it.',
  grappled: 'Speed becomes 0.',
  incapacitated: 'Can\'t take actions or reactions.',
  invisible: 'Can\'t be seen. Your attacks have advantage; attacks against you have disadvantage.',
  paralyzed: 'Incapacitated, can\'t move or speak. Auto-fail STR/DEX saves. Attacks against you have advantage; hits from within 5 ft are critical.',
  petrified: 'Turned to stone. Incapacitated, resistant to all damage, auto-fail STR/DEX saves.',
  poisoned: 'Disadvantage on attack rolls and ability checks.',
  prone: 'Disadvantage on your attacks. Attackers within 5 ft have advantage; farther attackers have disadvantage. Standing costs half your speed.',
  restrained: 'Speed 0. Your attacks and DEX saves have disadvantage; attacks against you have advantage.',
  stunned: 'Incapacitated, can\'t move. Auto-fail STR/DEX saves. Attacks against you have advantage.',
  unconscious: 'Incapacitated, prone, unaware. Auto-fail STR/DEX saves. Attacks against you have advantage; hits from within 5 ft are critical.',
  exhaustion: 'Cumulative levels: 1 disadvantage on checks, 2 speed halved, 3 disadvantage on attacks & saves, 4 HP max halved, 5 speed 0, 6 death.',
};

// ---------------------------------------------------------------- RACES
export const DRAGON_ANCESTRIES = {
  black: { type: 'acid', shape: '5×30 ft line', save: 'dex' }, blue: { type: 'lightning', shape: '5×30 ft line', save: 'dex' },
  brass: { type: 'fire', shape: '5×30 ft line', save: 'dex' }, bronze: { type: 'lightning', shape: '5×30 ft line', save: 'dex' },
  copper: { type: 'acid', shape: '5×30 ft line', save: 'dex' }, gold: { type: 'fire', shape: '15 ft cone', save: 'dex' },
  green: { type: 'poison', shape: '15 ft cone', save: 'con' }, red: { type: 'fire', shape: '15 ft cone', save: 'dex' },
  silver: { type: 'cold', shape: '15 ft cone', save: 'con' }, white: { type: 'cold', shape: '15 ft cone', save: 'con' },
};

export const RACES = {
  human: {
    name: 'Human', speed: 30, size: 'Medium', asi: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 },
    languages: ['Common'], extraLanguages: 1,
    blurb: 'Adaptable and ambitious, humans are the most common folk of the coast. +1 to every ability score.',
    traits: [['Versatile', '+1 to all six ability scores.'], ['Extra Language', 'You learn one extra language of your choice.']],
  },
  dwarf: {
    name: 'Dwarf', speed: 25, size: 'Medium', asi: { con: 2 }, darkvision: 60, languages: ['Common', 'Dwarvish'],
    resist: ['poison'], weaponProfs: ['battleaxe', 'handaxe', 'light_hammer', 'warhammer'], heavyNoSpeedPenalty: true,
    blurb: 'Stout, stubborn and tough as granite. Hard to poison, harder to knock down.',
    traits: [['Darkvision', 'See in dim light within 60 ft as if bright, and darkness as dim.'], ['Dwarven Resilience', 'Advantage on saves against poison; resistance to poison damage.'], ['Dwarven Combat Training', 'Proficient with battleaxe, handaxe, light hammer and warhammer.'], ['Stonecunning', 'Double proficiency on History checks about stonework.'], ['Heavy Armor', 'Your speed is not reduced by heavy armor.']],
    subraces: { hill: { name: 'Hill Dwarf', asi: { wis: 1 }, hpPerLevel: 1, traits: [['Dwarven Toughness', '+1 hit point per level.']] } },
  },
  elf: {
    name: 'Elf', speed: 30, size: 'Medium', asi: { dex: 2 }, darkvision: 60, languages: ['Common', 'Elvish'], skills: ['perception'],
    blurb: 'Graceful, long-lived and keen-eyed, elves see what others miss.',
    traits: [['Darkvision', 'See in the dark out to 60 ft.'], ['Keen Senses', 'Proficiency in Perception.'], ['Fey Ancestry', 'Advantage on saves against being charmed; magic can\'t put you to sleep.'], ['Trance', 'You meditate 4 hours instead of sleeping 8.']],
    subraces: { high: { name: 'High Elf', asi: { int: 1 }, weaponProfs: ['longsword', 'shortsword', 'shortbow', 'longbow'], cantripFrom: 'wizard', extraLanguages: 1, traits: [['Elf Weapon Training', 'Proficient with longsword, shortsword, shortbow and longbow.'], ['Cantrip', 'You know one wizard cantrip (INT).'], ['Extra Language', 'One extra language.']] } },
  },
  halfling: {
    name: 'Halfling', speed: 25, size: 'Small', asi: { dex: 2 }, languages: ['Common', 'Halfling'], lucky: true,
    blurb: 'Small, cheerful and unreasonably lucky. Perfect for slipping through tight spots.',
    traits: [['Lucky', 'When you roll a natural 1 on an attack, check or save, reroll it (applied automatically).'], ['Brave', 'Advantage on saves against being frightened.'], ['Halfling Nimbleness', 'You can move through the space of any creature larger than you.']],
    subraces: { lightfoot: { name: 'Lightfoot', asi: { cha: 1 }, traits: [['Naturally Stealthy', 'You can try to hide behind a creature at least one size larger than you.']] } },
  },
  dragonborn: {
    name: 'Dragonborn', speed: 30, size: 'Medium', asi: { str: 2, cha: 1 }, languages: ['Common', 'Draconic'], needsAncestry: true,
    blurb: 'Proud draconic humanoids who can exhale destructive energy.',
    traits: [['Draconic Ancestry', 'Choose a dragon type; it sets your breath weapon and resistance.'], ['Breath Weapon', 'Action: exhale energy (2d6, scales with level). Targets save (DC 8 + CON + proficiency) for half. Once per short rest.'], ['Damage Resistance', 'Resistance to your ancestry\'s damage type.']],
  },
  gnome: {
    name: 'Gnome', speed: 25, size: 'Small', asi: { int: 2 }, darkvision: 60, languages: ['Common', 'Gnomish'],
    blurb: 'Curious inventors and tricksters with minds that resist magic.',
    traits: [['Darkvision', 'See in the dark out to 60 ft.'], ['Gnome Cunning', 'Advantage on INT, WIS and CHA saves against magic.']],
    subraces: { rock: { name: 'Rock Gnome', asi: { con: 1 }, traits: [['Artificer\'s Lore', 'Double proficiency on History checks about magic items and devices.'], ['Tinker', 'Build tiny clockwork toys and gadgets.']] } },
  },
  half_elf: {
    name: 'Half-Elf', speed: 30, size: 'Medium', asi: { cha: 2 }, asiChoice: 2, darkvision: 60, languages: ['Common', 'Elvish'], extraLanguages: 1, skillChoice: 2,
    blurb: 'Charming wanderers between two worlds; versatile and socially gifted.',
    traits: [['Darkvision', 'See in the dark out to 60 ft.'], ['Fey Ancestry', 'Advantage on saves against being charmed; magic can\'t put you to sleep.'], ['Skill Versatility', 'Proficiency in two skills of your choice.'], ['Ability Boost', '+2 CHA and +1 to two other abilities of your choice.']],
  },
  half_orc: {
    name: 'Half-Orc', speed: 30, size: 'Medium', asi: { str: 2, con: 1 }, darkvision: 60, languages: ['Common', 'Orc'], skills: ['intimidation'],
    relentless: true, savage: true,
    blurb: 'Strong, fierce and very hard to put down.',
    traits: [['Darkvision', 'See in the dark out to 60 ft.'], ['Menacing', 'Proficiency in Intimidation.'], ['Relentless Endurance', 'Once per long rest, when reduced to 0 HP but not killed, drop to 1 HP instead (automatic).'], ['Savage Attacks', 'On a melee weapon critical hit, roll one extra weapon damage die.']],
  },
  tiefling: {
    name: 'Tiefling', speed: 30, size: 'Medium', asi: { int: 1, cha: 2 }, darkvision: 60, languages: ['Common', 'Infernal'], resist: ['fire'],
    racialCantrips: ['thaumaturgy'],
    blurb: 'Bearers of an infernal bloodline, often mistrusted, always memorable.',
    traits: [['Darkvision', 'See in the dark out to 60 ft.'], ['Hellish Resistance', 'Resistance to fire damage.'], ['Infernal Legacy', 'You know Thaumaturgy. At 3rd level, cast Hellish Rebuke once per long rest; at 5th, Darkness.']],
  },
};

// ---------------------------------------------------------------- CLASSES
const FULL = 'full', HALF = 'half', PACT = 'pact';
export const CLASSES = {
  barbarian: {
    name: 'Barbarian', hd: 12, primary: ['str'], saves: ['str', 'con'], armor: ['light', 'medium', 'shield'], weapons: ['simple', 'martial'],
    skillCount: 2, skillList: ['animal_handling', 'athletics', 'intimidation', 'nature', 'perception', 'survival'],
    blurb: 'A furious warrior who channels primal rage into devastating attacks and shrugs off wounds.',
    subclassLevel: 3, subclasses: { berserker: { name: 'Path of the Berserker', blurb: 'Rage becomes a frenzy of extra attacks.' } },
    unarmored: ['con'],
    features: [
      [1, 'Rage', 'Bonus action: for 1 minute gain bonus melee damage, resistance to bludgeoning/piercing/slashing, and advantage on STR checks and saves.'],
      [1, 'Unarmored Defense', 'Without armor your AC is 10 + DEX + CON (shield allowed).'],
      [2, 'Reckless Attack', 'Gain advantage on STR melee attacks this turn, but attacks against you have advantage until your next turn.'],
      [2, 'Danger Sense', 'Advantage on DEX saves against effects you can see.'],
      [3, 'Frenzy', 'Berserker: while raging you can make one melee attack as a bonus action each turn (exhaustion afterwards).', 'berserker'],
      [5, 'Extra Attack', 'Attack twice when you take the Attack action.'],
      [5, 'Fast Movement', '+10 ft speed when not wearing heavy armor.'],
      [6, 'Mindless Rage', 'Berserker: you can\'t be charmed or frightened while raging.', 'berserker'],
      [7, 'Feral Instinct', 'Advantage on initiative rolls.'],
      [9, 'Brutal Critical', 'Roll one additional weapon die on critical hits.'],
      [10, 'Intimidating Presence', 'Berserker: frighten a creature with your menacing presence.', 'berserker'],
      [11, 'Relentless Rage', 'When dropped to 0 HP while raging, make a CON save to stay at 1 HP.'],
    ],
  },
  bard: {
    name: 'Bard', hd: 8, primary: ['cha'], saves: ['dex', 'cha'], armor: ['light'], weapons: ['simple', 'hand_crossbow', 'longsword', 'rapier', 'shortsword'],
    skillCount: 3, skillList: 'any', tools: ['Three musical instruments'],
    blurb: 'A magical performer whose words and music inspire allies, confound foes and weave spells.',
    caster: FULL, castAbility: 'cha', spellsKnown: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22], cantrips: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4],
    subclassLevel: 3, subclasses: { lore: { name: 'College of Lore', blurb: 'Collectors of secrets; extra skills and Cutting Words.', bonusSkills: 3 } },
    features: [
      [1, 'Bardic Inspiration', 'Bonus action: give an ally an inspiration die to add to one roll. Uses = CHA mod per long rest.'],
      [2, 'Jack of All Trades', 'Add half your proficiency bonus to checks you aren\'t proficient in.'],
      [2, 'Song of Rest', 'Allies who spend Hit Dice during your short rest regain extra HP.'],
      [3, 'Expertise', 'Double proficiency for two chosen skills.'],
      [3, 'Cutting Words', 'Lore: spend inspiration as a reaction to reduce an enemy\'s roll.', 'lore'],
      [5, 'Font of Inspiration', 'Bardic Inspiration recharges on a short rest.'],
      [6, 'Countercharm', 'Performance that grants allies advantage against fear and charm.'],
      [6, 'Additional Magical Secrets', 'Lore: learn two spells from any class.', 'lore'],
      [10, 'Expertise (2)', 'Two more skills gain expertise.'],
      [10, 'Magical Secrets', 'Learn two spells from any class.'],
    ],
  },
  cleric: {
    name: 'Cleric', hd: 8, primary: ['wis'], saves: ['wis', 'cha'], armor: ['light', 'medium', 'shield'], weapons: ['simple'],
    skillCount: 2, skillList: ['history', 'insight', 'medicine', 'persuasion', 'religion'],
    blurb: 'A priestly champion who heals allies, smites undead and calls down divine power.',
    caster: FULL, castAbility: 'wis', prepared: true, cantrips: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5],
    subclassLevel: 1, subclasses: { life: { name: 'Life Domain', blurb: 'Masters of healing; heavy armor and stronger healing spells.', armor: ['heavy'], domainSpells: { 1: ['bless', 'cure_wounds'], 3: ['lesser_restoration', 'spiritual_weapon'], 5: ['beacon_of_hope', 'revivify'] } } },
    features: [
      [1, 'Disciple of Life', 'Life: healing spells restore an extra 2 + spell level HP.', 'life'],
      [2, 'Channel Divinity', 'Turn Undead or Preserve Life. Recharges on a short rest.'],
      [5, 'Destroy Undead', 'Turned undead of low CR are destroyed outright.'],
      [6, 'Blessed Healer', 'Life: healing others also heals you.', 'life'],
      [8, 'Divine Strike', 'Life: once per turn deal +1d8 radiant with a weapon hit.', 'life'],
      [10, 'Divine Intervention', 'Call on your deity for aid.'],
    ],
  },
  druid: {
    name: 'Druid', hd: 8, primary: ['wis'], saves: ['int', 'wis'], armor: ['light', 'medium', 'shield'], weapons: ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear'],
    skillCount: 2, skillList: ['arcana', 'animal_handling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'],
    blurb: 'A priest of the Old Faith who commands nature, heals, and takes the shape of beasts.',
    caster: FULL, castAbility: 'wis', prepared: true, cantrips: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4],
    subclassLevel: 2, subclasses: { land: { name: 'Circle of the Land (Coast)', blurb: 'Draws power from the shoreline; recovers spell slots on short rests.', domainSpells: { 3: ['mirror_image', 'misty_step'], 5: ['water_breathing', 'water_walk'] } } },
    features: [
      [1, 'Druidic', 'You know the secret language of druids.'],
      [2, 'Wild Shape', 'Turn into a beast you have seen (the DM adjudicates the form). Twice per short rest.'],
      [2, 'Natural Recovery', 'Land: once per day during a short rest recover spell slots.', 'land'],
      [6, 'Land\'s Stride', 'Land: move through nonmagical difficult terrain freely.', 'land'],
      [10, 'Nature\'s Ward', 'Land: immune to poison and disease; can\'t be charmed or frightened by fey or elementals.', 'land'],
    ],
  },
  fighter: {
    name: 'Fighter', hd: 10, primary: ['str', 'dex'], saves: ['str', 'con'], armor: ['light', 'medium', 'heavy', 'shield'], weapons: ['simple', 'martial'],
    skillCount: 2, skillList: ['acrobatics', 'animal_handling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival'],
    blurb: 'A master of weapons and armor who can push beyond normal limits in battle.',
    subclassLevel: 3, subclasses: { champion: { name: 'Champion', blurb: 'Raw physical excellence; scores critical hits on 19–20.' } },
    fightingStyleLevel: 1,
    features: [
      [1, 'Fighting Style', 'Choose a combat specialty.'],
      [1, 'Second Wind', 'Bonus action: regain 1d10 + fighter level HP. Once per short rest.'],
      [2, 'Action Surge', 'Take one additional action on your turn. Once per short rest.'],
      [3, 'Improved Critical', 'Champion: your weapon attacks score a critical hit on a 19 or 20.', 'champion'],
      [5, 'Extra Attack', 'Attack twice when you take the Attack action.'],
      [7, 'Remarkable Athlete', 'Champion: add half proficiency to STR/DEX/CON checks you aren\'t proficient in.', 'champion'],
      [9, 'Indomitable', 'Reroll a failed saving throw. Once per long rest.'],
      [10, 'Additional Fighting Style', 'Champion: choose a second fighting style.', 'champion'],
      [11, 'Extra Attack (2)', 'Attack three times when you take the Attack action.'],
    ],
  },
  monk: {
    name: 'Monk', hd: 8, primary: ['dex', 'wis'], saves: ['str', 'dex'], armor: [], weapons: ['simple', 'shortsword'],
    skillCount: 2, skillList: ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth'],
    blurb: 'A martial artist who harnesses inner energy (ki) for flurries of blows and supernatural feats.',
    subclassLevel: 3, subclasses: { open_hand: { name: 'Way of the Open Hand', blurb: 'Flurries that knock foes prone or push them away.' } },
    unarmored: ['wis'],
    features: [
      [1, 'Unarmored Defense', 'Without armor or shield your AC is 10 + DEX + WIS.'],
      [1, 'Martial Arts', 'Use DEX for unarmed strikes and monk weapons, use your martial arts die, and make a bonus unarmed strike after attacking.'],
      [2, 'Ki', 'Spend ki points: Flurry of Blows, Patient Defense, Step of the Wind. Recharges on a short rest.'],
      [2, 'Unarmored Movement', 'Your speed increases while unarmored.'],
      [3, 'Deflect Missiles', 'Reaction: reduce ranged weapon damage against you.'],
      [3, 'Open Hand Technique', 'Open Hand: Flurry hits can knock prone, push 15 ft, or deny reactions.', 'open_hand'],
      [4, 'Slow Fall', 'Reaction: reduce falling damage.'],
      [5, 'Extra Attack', 'Attack twice when you take the Attack action.'],
      [5, 'Stunning Strike', 'Spend 1 ki on a melee hit: target makes a CON save or is stunned until the end of your next turn.'],
      [6, 'Ki-Empowered Strikes', 'Unarmed strikes count as magical.'],
      [7, 'Evasion', 'DEX saves for half damage deal no damage on success, half on failure.'],
      [7, 'Stillness of Mind', 'End charm or fear on yourself with an action.'],
      [10, 'Purity of Body', 'Immune to disease and poison.'],
    ],
  },
  paladin: {
    name: 'Paladin', hd: 10, primary: ['str', 'cha'], saves: ['wis', 'cha'], armor: ['light', 'medium', 'heavy', 'shield'], weapons: ['simple', 'martial'],
    skillCount: 2, skillList: ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion'],
    blurb: 'A holy knight bound by an oath, with healing hands and smites that burn with radiance.',
    caster: HALF, castAbility: 'cha', prepared: true,
    subclassLevel: 3, subclasses: { devotion: { name: 'Oath of Devotion', blurb: 'The classic shining knight of honesty and courage.', domainSpells: { 3: ['protection_from_evil_and_good', 'sanctuary'], 5: ['lesser_restoration', 'zone_of_truth'] } } },
    fightingStyleLevel: 2,
    features: [
      [1, 'Divine Sense', 'Detect celestials, fiends and undead nearby. Uses = 1 + CHA mod per long rest.'],
      [1, 'Lay on Hands', 'A pool of healing equal to 5 × paladin level, refilled on a long rest.'],
      [2, 'Fighting Style', 'Choose a combat specialty.'],
      [2, 'Divine Smite', 'When you hit with a melee weapon, spend a spell slot for +2d8 radiant (+1d8 per slot level above 1st, +1d8 vs undead/fiends).'],
      [3, 'Divine Health', 'Immune to disease.'],
      [3, 'Sacred Weapon', 'Devotion: Channel Divinity to add CHA to attack rolls for 1 minute.', 'devotion'],
      [5, 'Extra Attack', 'Attack twice when you take the Attack action.'],
      [6, 'Aura of Protection', 'You and allies within 10 ft add your CHA modifier to saving throws.'],
      [7, 'Aura of Devotion', 'Devotion: you and nearby allies can\'t be charmed.', 'devotion'],
      [10, 'Aura of Courage', 'You and nearby allies can\'t be frightened.'],
      [11, 'Improved Divine Smite', 'Melee weapon hits deal +1d8 radiant.'],
    ],
  },
  ranger: {
    name: 'Ranger', hd: 10, primary: ['dex', 'wis'], saves: ['str', 'dex'], armor: ['light', 'medium', 'shield'], weapons: ['simple', 'martial'],
    skillCount: 3, skillList: ['animal_handling', 'athletics', 'insight', 'investigation', 'nature', 'perception', 'stealth', 'survival'],
    blurb: 'A wilderness hunter and tracker who blends martial skill with nature magic.',
    caster: HALF, castAbility: 'wis', spellsKnown: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11],
    subclassLevel: 3, subclasses: { hunter: { name: 'Hunter', blurb: 'Specialist at bringing down dangerous quarry (Colossus Slayer).' } },
    fightingStyleLevel: 2,
    features: [
      [1, 'Favored Enemy', 'Advantage on Survival to track and on INT checks to recall info about your chosen enemy type.'],
      [1, 'Natural Explorer', 'Expert at traveling and surviving in your favored terrain.'],
      [2, 'Fighting Style', 'Choose a combat specialty.'],
      [3, 'Colossus Slayer', 'Hunter: once per turn deal +1d8 damage to a creature that is below its HP maximum.', 'hunter'],
      [3, 'Primeval Awareness', 'Sense certain creature types nearby.'],
      [5, 'Extra Attack', 'Attack twice when you take the Attack action.'],
      [8, 'Land\'s Stride', 'Move through nonmagical difficult terrain freely.'],
      [10, 'Hide in Plain Sight', 'Camouflage yourself for +10 to Stealth while motionless.'],
    ],
  },
  rogue: {
    name: 'Rogue', hd: 8, primary: ['dex'], saves: ['dex', 'int'], armor: ['light'], weapons: ['simple', 'hand_crossbow', 'longsword', 'rapier', 'shortsword'],
    skillCount: 4, skillList: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleight_of_hand', 'stealth'],
    tools: ["Thieves' tools"],
    blurb: 'A cunning expert in stealth, skills and precise strikes that exploit any opening.',
    subclassLevel: 3, subclasses: { thief: { name: 'Thief', blurb: 'Burglar and climber; uses items as a bonus action.' } },
    features: [
      [1, 'Expertise', 'Double proficiency for two chosen skills (or thieves\' tools).'],
      [1, 'Sneak Attack', 'Once per turn add extra d6s to a finesse or ranged hit if you have advantage or an ally is next to the target (applied automatically).'],
      [1, "Thieves' Cant", 'Secret rogue jargon and signs.'],
      [2, 'Cunning Action', 'Bonus action: Dash, Disengage or Hide.'],
      [3, 'Fast Hands', 'Thief: use objects or Sleight of Hand as a bonus action.', 'thief'],
      [3, 'Second-Story Work', 'Thief: climb at full speed; longer running jumps.', 'thief'],
      [5, 'Uncanny Dodge', 'Reaction: halve the damage from an attack that hits you (applied automatically).'],
      [6, 'Expertise (2)', 'Two more skills gain expertise.'],
      [7, 'Evasion', 'DEX saves for half damage deal no damage on success, half on failure.'],
      [9, 'Supreme Sneak', 'Thief: advantage on Stealth when moving at half speed.', 'thief'],
      [11, 'Reliable Talent', 'Treat d20 rolls of 9 or lower as 10 on proficient ability checks.'],
    ],
  },
  sorcerer: {
    name: 'Sorcerer', hd: 6, primary: ['cha'], saves: ['con', 'cha'], armor: [], weapons: ['dagger', 'dart', 'sling', 'quarterstaff', 'light_crossbow'],
    skillCount: 2, skillList: ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'],
    blurb: 'Magic flows in your blood; you shape spells with raw innate power.',
    caster: FULL, castAbility: 'cha', spellsKnown: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15], cantrips: [4, 4, 4, 5, 5, 5, 5, 5, 5, 6],
    subclassLevel: 1, subclasses: { draconic: { name: 'Draconic Bloodline', blurb: 'Dragon blood grants scales (AC 13 + DEX) and extra hit points.' } },
    features: [
      [1, 'Draconic Resilience', 'Draconic: +1 HP per level; unarmored AC is 13 + DEX.', 'draconic'],
      [2, 'Font of Magic', 'Sorcery points equal to your level; convert them to and from spell slots.'],
      [3, 'Metamagic', 'Twist your spells (e.g., Quickened, Twinned, Careful). Pick two options.'],
      [6, 'Elemental Affinity', 'Draconic: add CHA to damage of spells matching your ancestry.', 'draconic'],
    ],
  },
  warlock: {
    name: 'Warlock', hd: 8, primary: ['cha'], saves: ['wis', 'cha'], armor: ['light'], weapons: ['simple'],
    skillCount: 2, skillList: ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion'],
    blurb: 'You struck a bargain with a powerful patron for eldritch power.',
    caster: PACT, castAbility: 'cha', spellsKnown: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15], cantrips: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4],
    subclassLevel: 1, subclasses: { fiend: { name: 'The Fiend', blurb: 'A pact with a lord of the lower planes; gain temp HP when you fell foes.' } },
    features: [
      [1, "Dark One's Blessing", 'Fiend: when you reduce a hostile creature to 0 HP, gain temp HP = CHA mod + warlock level.', 'fiend'],
      [2, 'Eldritch Invocations', 'Gain magical secrets such as Agonizing Blast.'],
      [3, 'Pact Boon', 'Gain a pact of the Chain, Blade or Tome.'],
      [6, "Dark One's Own Luck", 'Fiend: add a d10 to a check or save once per short rest.', 'fiend'],
      [10, 'Fiendish Resilience', 'Fiend: choose a damage type to resist each rest.', 'fiend'],
      [11, 'Mystic Arcanum', 'Cast a 6th-level spell once per long rest.'],
    ],
  },
  wizard: {
    name: 'Wizard', hd: 6, primary: ['int'], saves: ['int', 'wis'], armor: [], weapons: ['dagger', 'dart', 'sling', 'quarterstaff', 'light_crossbow'],
    skillCount: 2, skillList: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'],
    blurb: 'A scholar of arcane magic with a spellbook full of versatile spells.',
    caster: FULL, castAbility: 'int', prepared: true, spellbook: true, cantrips: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5],
    subclassLevel: 2, subclasses: { evocation: { name: 'School of Evocation', blurb: 'Blast specialists who can shield allies from their own spells.' } },
    features: [
      [1, 'Arcane Recovery', 'Once per day during a short rest, recover spell slots totaling up to half your wizard level.'],
      [2, 'Sculpt Spells', 'Evocation: protect allies from your area evocation spells.', 'evocation'],
      [6, 'Potent Cantrip', 'Evocation: creatures that succeed on saves against your cantrips still take half damage.', 'evocation'],
      [10, 'Empowered Evocation', 'Evocation: add INT to evocation spell damage.', 'evocation'],
    ],
  },
};
export const ASI_LEVELS = { default: [4, 8, 12, 16, 19], fighter: [4, 6, 8, 12, 14, 16, 19], rogue: [4, 8, 10, 12, 16, 19] };

export const FIGHTING_STYLES = {
  archery: ['Archery', '+2 to attack rolls with ranged weapons.'],
  defense: ['Defense', '+1 AC while wearing armor.'],
  dueling: ['Dueling', '+2 damage with a one-handed melee weapon and no other weapon.'],
  great_weapon: ['Great Weapon Fighting', 'Reroll 1s and 2s on damage dice for two-handed melee weapons.'],
  protection: ['Protection', 'Reaction: impose disadvantage on an attack against an adjacent ally (requires a shield).'],
  two_weapon: ['Two-Weapon Fighting', 'Add your ability modifier to the damage of your off-hand attack.'],
};
export const FIGHTING_STYLE_OPTIONS = { fighter: Object.keys(FIGHTING_STYLES), paladin: ['defense', 'dueling', 'great_weapon', 'protection'], ranger: ['archery', 'defense', 'dueling', 'two_weapon'] };

export const INVOCATIONS = {
  agonizing_blast: ['Agonizing Blast', 'Add your CHA modifier to Eldritch Blast damage.'],
  armor_of_shadows: ['Armor of Shadows', 'Cast Mage Armor on yourself at will.'],
  devils_sight: ["Devil's Sight", 'See normally in darkness, even magical, to 120 ft.'],
  eldritch_sight: ['Eldritch Sight', 'Cast Detect Magic at will.'],
  mask_of_many_faces: ['Mask of Many Faces', 'Cast Disguise Self at will.'],
  repelling_blast: ['Repelling Blast', 'Eldritch Blast pushes the target 10 ft.'],
  beast_speech: ['Beast Speech', 'Cast Speak with Animals at will.'],
  misty_visions: ['Misty Visions', 'Cast Silent Image at will.'],
};
export const INVOCATIONS_KNOWN = [0, 2, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8];
export const METAMAGIC = {
  careful: ['Careful Spell', 'Protect allies from your area spells.'], distant: ['Distant Spell', 'Double a spell\'s range.'],
  empowered: ['Empowered Spell', 'Reroll some damage dice.'], extended: ['Extended Spell', 'Double a spell\'s duration.'],
  heightened: ['Heightened Spell', 'One target has disadvantage on its first save.'], quickened: ['Quickened Spell', 'Cast an action spell as a bonus action.'],
  subtle: ['Subtle Spell', 'Cast without verbal or somatic components.'], twinned: ['Twinned Spell', 'Target a second creature with a single-target spell.'],
};
export const FEATS = {
  grappler: ['Grappler (SRD)', 'Advantage on attacks against creatures you are grappling; you can try to pin a grappled creature.', { prereq: { str: 13 } }],
};

// Full caster slot table by level
export const FULL_SLOTS = [null,
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
export const PACT_SLOTS = [null, [1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5]];

// ---------------------------------------------------------------- BACKGROUNDS
// Acolyte is SRD. The others are original backgrounds written for this coastal campaign.
export const BACKGROUNDS = {
  acolyte: { name: 'Acolyte', skills: ['insight', 'religion'], languages: 2, equipment: [['holy_symbol', 1], ['prayer_book', 1], ['incense', 5], ['common_clothes', 1]], gp: 15, feature: ['Shelter of the Faithful', 'Temples of your faith offer you and your companions shelter and modest aid.'], blurb: 'You served in a temple and know its rites and people.' },
  dockhand: { name: 'Dockhand', skills: ['athletics', 'perception'], tools: ["Navigator's tools"], equipment: [['rope_hempen', 1], ['common_clothes', 1], ['belaying_pin', 1]], gp: 10, feature: ['Harbor Friends', 'Sailors and stevedores in any port will share gossip and find you passage.'], blurb: 'You hauled cargo, mended nets and heard every rumor that washed ashore.' },
  smuggler: { name: 'Smuggler', skills: ['deception', 'stealth'], tools: ["Thieves' tools"], equipment: [['crowbar', 1], ['dark_clothes', 1], ['lantern_hooded', 1]], gp: 15, feature: ['Hidden Coves', 'You know where contraband moves and who looks the other way for a coin.'], blurb: 'You ran goods past the tax collectors on moonless nights.' },
  fisher: { name: 'Fisher', skills: ['survival', 'nature'], tools: ['Vehicles (water)'], equipment: [['fishing_tackle', 1], ['net', 1], ['common_clothes', 1]], gp: 10, feature: ['Read the Waters', 'You can predict weather at sea and find food along any coast.'], blurb: 'You grew up on a small boat, knowing tides better than streets.' },
  town_watch: { name: 'Town Watch', skills: ['insight', 'intimidation'], languages: 1, equipment: [['manacles', 1], ['signal_whistle', 1], ['common_clothes', 1]], gp: 10, feature: ['Badge of Office', 'Guards and officials treat you as one of their own and share reports.'], blurb: 'You kept the peace in a rough port town.' },
  wandering_scholar: { name: 'Wandering Scholar', skills: ['arcana', 'history'], languages: 2, equipment: [['ink_and_pen', 1], ['book', 1], ['common_clothes', 1]], gp: 10, feature: ['Researcher', 'If you don\'t know a piece of lore, you know where to find it.'], blurb: 'You traveled from library to ruin in search of forgotten truths.' },
  noble_exile: { name: 'Noble Exile', skills: ['history', 'persuasion'], languages: 1, equipment: [['fine_clothes', 1], ['signet_ring', 1]], gp: 25, feature: ['Old Name', 'People of standing still grant you an audience, if warily.'], blurb: 'Your family fell from favor; your manners did not.' },
  marsh_hermit: { name: 'Marsh Hermit', skills: ['medicine', 'religion'], tools: ['Herbalism kit'], languages: 1, equipment: [['herbalism_kit', 1], ['blanket', 1], ['common_clothes', 1]], gp: 5, feature: ['Swamp Secret', 'Your solitude revealed a truth others would kill to know (work it out with the DM).'], blurb: 'You lived alone among reeds and mist, listening to the land.' },
  custom: { name: 'Custom', skills: [], customSkills: 2, languages: 1, equipment: [['common_clothes', 1]], gp: 10, feature: ['Your Story', 'Describe a background feature with your DM.'], blurb: 'Choose any two skills and write your own history.' },
};

export const PERSONALITY_SUGGESTIONS = {
  traits: ['I always have a sea shanty for the occasion.', 'I am suspicious of anyone who smiles too much.', 'I collect odd trinkets from every place I visit.', 'I speak bluntly and rarely waste words.', 'I can\'t resist a locked door.', 'I am fearless — or at least I act like it.', 'I quote old proverbs, usually wrong.', 'I fidget with a coin when I\'m nervous.'],
  ideals: ['Freedom. The sea belongs to no one.', 'Justice. The guilty must answer for what they did.', 'Greed. I\'m in it for the gold.', 'Community. Saltmarsh looked after me; I\'ll look after it.', 'Knowledge. Every mystery deserves solving.', 'Redemption. I can make up for my past.'],
  bonds: ['My sibling vanished at sea and I will learn what happened.', 'I owe my life to my companion.', 'An old captain taught me everything; I carry their compass.', 'I protect the people of my hometown.', 'Someone stole my family\'s heirloom and I will get it back.'],
  flaws: ['I can\'t refuse a dare.', 'I trust too easily.', 'I hold grudges far too long.', 'I panic in deep water.', 'I spend coin the moment I have it.', 'I lie when the truth would serve better.'],
};
