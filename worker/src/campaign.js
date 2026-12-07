// DM-only campaign guide. This is an ORIGINAL, high-level summary written for this app — not text from the
// published adventure. The host can upload their own legally obtained notes (Settings → Campaign Reference),
// which the AI DM retrieves and prefers over this outline. Kept server-side so players can't read spoilers.

export const CAMPAIGN_BIBLE = `
CAMPAIGN: Ghosts of Saltmarsh (D&D 5e, 2014 rules) — run as a continuous, player-driven sandbox for TWO player characters.

SETTING
- Saltmarsh: a small, weathered fishing town on the southern coast of the Kingdom of Keoland (World of Greyhawk), on the Azure Sea. Fog, gulls, nets drying on racks, tar and salt smell. Hool Marsh lies inland to the east/north-east; sea cliffs rise east of town.
- The town council is split: TRADITIONALISTS (old families who prospered quietly, tolerate smuggling, distrust the crown) versus LOYALISTS (newcomers backed by Keoland who want order and growth, e.g., the new dwarven-run mine). This tension should color most social scenes.
- Recurring threats along the coast: smugglers, pirates, lizardfolk of the marsh, and the sahuagin ("sea devils") massing beneath the waves. Later: cursed islands, sunken wrecks, undead, and a rotting port called the Styes.
- Town council (book): Eda Oweland (senior member, traditionalist leader), Gellan Primewater (wealthy merchant, traditionalist), Anders Solmor (young fleet owner, usually traditionalist), Eliander Fireborn (captain of the town guard, loyalist), Manistrad Copperlocks (dwarf, mine leader appointed by the crown, loyalist). When the private BOOK SETTING block is present below, it is authoritative over this outline.

ARC (DM ONLY — reveal only through play)
1) THE HAUNTED HOUSE (levels 1–3). An abandoned alchemist's mansion on the cliffs east of town is said to be haunted. Truth: smugglers use the house and the sea caves beneath it as a base, faking ghostly phenomena to keep townsfolk away. A supposed "prisoner" in the house may be a smuggler spy. A smuggling ship (the Sea Ghost) visits by night. Evidence links the operation to someone respectable in town and to weapons being shipped to the marsh.
2) DANGER IN THE MARSH (levels 3–5). The weapons went to the lizardfolk lair of Dunwater in Hool Marsh. The town fears a lizardfolk attack. Truth: the lizardfolk are arming because the sahuagin drove them from their ancestral home. Diplomacy, not slaughter, is the "best" outcome; an internal faction or rival may oppose peace.
3) THE SEA DEVILS (levels 5–7). The sahuagin have a fortress off the coast and are preparing a raid. Allying with the lizardfolk, scouting the fortress, and breaking the sahuagin plan saves Saltmarsh.
Optional/later chapters (use host notes if available): a salvage job on a wreck that goes wrong; a cursed abbey on an island; an island fortress besieged by undead; the corrupt, decaying port of the Styes with a monstrous cult.

TONE & THEMES: coastal mystery, nautical adventure, political intrigue, dread beneath the waves, small-town personalities with long memories. Moral choices matter: who to trust on the council, whether to negotiate with "monsters", whether to turn in or cut deals with smugglers.

IMPROVISATION RULE: Where you do not know a published detail, invent something consistent with the above. Never claim that improvised material is "official" content. If players ask, you can say a detail is your own improvisation.
`;

// Map locations. x,y on a 1000×700 parchment map. Only discovered ones are sent to players.
export const MAP_LOCATIONS = {
  saltmarsh: { name: 'Saltmarsh', type: 'town', x: 455, y: 360, discovered: true, desc: 'A weathered fishing town on the Azure Sea.' },
  wicker_goat: { name: 'The Wicker Goat', type: 'tavern', x: 445, y: 345, parent: 'saltmarsh', discovered: true, desc: 'The oldest tavern in town, popular with the guard and the dwarf miners.' },
  snapping_line: { name: 'The Snapping Line', type: 'tavern', x: 425, y: 372, parent: 'saltmarsh', discovered: true, desc: 'An inn built from old fishing boats; sailors and fishers drink here.' },
  docks: { name: 'Saltmarsh Docks', type: 'harbor', x: 430, y: 390, parent: 'saltmarsh', discovered: true, desc: 'Piers, net-racks and the smell of tar.' },
  town_hall: { name: 'Council Hall', type: 'building', x: 470, y: 350, parent: 'saltmarsh', discovered: true, desc: 'Where the bickering council meets.' },
  haunted_house: { name: 'The Haunted House', type: 'dungeon', x: 560, y: 330, discovered: false, desc: 'An abandoned alchemist\'s mansion on the cliffs.' },
  sea_caves: { name: 'Sea Caves', type: 'cave', x: 575, y: 365, discovered: false, desc: 'Tide-cut caves below the cliffs.' },
  hool_marsh: { name: 'Hool Marsh', type: 'region', x: 650, y: 230, discovered: true, desc: 'Vast reed-choked wetland. Few travel it willingly.' },
  dunwater: { name: 'Dunwater', type: 'lair', x: 720, y: 190, discovered: false, desc: 'A half-sunken lizardfolk stronghold.' },
  mine: { name: 'Dwarven Mine', type: 'mine', x: 520, y: 250, discovered: false, desc: 'The new silver mine in the hills.' },
  burle: { name: 'Burle', type: 'town', x: 820, y: 120, discovered: true, desc: 'A fortified keep watching the Dreadwood.' },
  dreadwood: { name: 'The Dreadwood', type: 'region', x: 760, y: 70, discovered: true, desc: 'A monster-haunted forest inland.' },
  drowned_forest: { name: 'Drowned Forest', type: 'region', x: 600, y: 160, discovered: false, desc: 'Dead trees standing in marsh water, choked with spores.' },
  silverstand: { name: 'Silverstand', type: 'region', x: 900, y: 200, discovered: false, desc: 'A silver-leaved forest of wood elves.' },
  tower_zenopus: { name: 'Ruined Tower', type: 'ruin', x: 520, y: 395, discovered: false, desc: 'Rubble of a wizard\'s tower on the cliffs beside an old graveyard.' },
  seaton: { name: 'Seaton', type: 'city', x: 880, y: 330, discovered: true, desc: 'The provincial capital to the east, now a grim naval fortress.' },
  sahuagin_fortress: { name: 'Sea Devil Fortress', type: 'dungeon', x: 330, y: 600, discovered: false, desc: 'A coral-encrusted citadel beneath the waves.' },
  abbey_isle: { name: 'Isle of the Abbey', type: 'island', x: 240, y: 470, discovered: false, desc: 'A rocky isle crowned by a ruined abbey.' },
  wreck: { name: 'Sunken Wreck', type: 'wreck', x: 520, y: 520, discovered: false, desc: 'A merchant ship lost in a storm.' },
  firewatch: { name: 'Lighthouse Point', type: 'landmark', x: 385, y: 420, discovered: false, desc: 'A crumbling lighthouse south of town.' },
  styes: { name: 'The Styes', type: 'city', x: 90, y: 520, discovered: false, desc: 'A filthy, dying port far to the west.' },
};

export const OPENING_SITUATION = `The party has just arrived in (or returned to) Saltmarsh. It is a misty spring morning. Rumors in the Wicker Goat tavern speak of ghost lights in the abandoned house on the cliffs, and of a missing fisher. A council member may be looking for capable, discreet help. Introduce the town vividly, give BOTH characters a personal hook drawn from their backstories, and end with a clear but open situation.`;

export function initialWorld() {
  return { day: 1, hour: 9, minute: 0, weather: 'Morning fog rolling in from the sea', season: 'Spring', scene: 'tavern', location: 'wicker_goat', locationName: 'The Wicker Goat, Saltmarsh', chapter: 'Prologue: Fog over Saltmarsh', partySplit: false };
}
