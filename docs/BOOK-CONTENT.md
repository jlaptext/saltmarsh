# What was built from your Ghosts of Saltmarsh pages

Source: 103 page images (introduction, chapter 1 "Saltmarsh", appendix A "Of Ships and the Sea", appendix B "Magic Items", appendix C "Monsters and NPCs"). Every page was read. Nothing is copied word for word. Mechanics are stored as numbers, and descriptions are short summaries written for this project.

| Book part | Where it went | Automated by the engine? |
|---|---|---|
| Saltmarsh backgrounds: Fisher, Marine, Shipwright, Smuggler | `frontend/js/rules/saltmarsh.js` (character builder) | Skills, tools, gear and choices. Shipwright patch is automated. The other features are given to the DM. |
| Saltmarsh ties for PHB backgrounds | Labels in the builder; DM details in `book.js` | Shown to the DM every turn |
| Factions, council, NPCs, secrets, Scarlet Brotherhood plot | `book.js` digest (always on) | — (DM knowledge) |
| Town locations, law, mood, rumors, downtime (Xendros, carousing, research, jobs, mercenary work) | `book.js` digest (pulled in by keyword) | — |
| Region: roads, Burle, mine, Seaton, Tower of Zenopus, Abbey Isle, haunted house, lizardfolk lair, sahuagin fortress | `book.js` digest | — |
| Dreadwood, Drowned Forest, Hool Marshes, Dunwater, Silverstand rules and encounters | `book.js` digest and `REGIONS` | Hool Marshes rest check, Drowned Forest spores, Dreadwood dreams and light |
| Azure Sea pirates (Gnasher, Pale Prow, Dreadnaught), wrecks, coast and sea encounters | `book.js` digest | — |
| Adventure hooks for the seven adventures | `book.js` digest | — |
| Ship stat blocks, components, crew, officers | `frontend/js/rules/ships.js` | Yes |
| Ship upgrades, combat officer actions, crashing | `ships.js` | Numeric effects, crashes and weapon attacks yes; area effects are narrated |
| Travel activities, hazards, group checks | `ships.js` + `worker/src/sea.js` | Yes (all six hazards, repair, morale, mutiny, shore leave) |
| Ocean environs (currents, depth, mists, kelp, kraken's grave, lure lights, magical storms, sandbars, sapping snow, whirlpools) | `book.js` digest | Narrated by the DM with the right DCs |
| Random encounters at sea, random ships, islands | `book.js` digest (condensed) | — |
| Underwater sites: Cove Reef, Wreck of the Marshal, Warthalkeel ruins (16 side treks) | `book.js` digest | — |
| Appendix B magic items (6) | `saltmarsh.js` | Helm of Underwater Action fully; the others are descriptive or consumable |
| Appendix C creatures (~57) | `book.js` → engine monster list | Attacks, multiattack, saves, riders, resistances, bluerot. Legendary actions and spell lists are notes for the DM. |
| Bluerot disease | `sea.js` + engine | Yes |

## Not included or limited
- **Personality, ideal, bond and flaw tables, plus the d6/d8 story tables** for the four backgrounds aren't copied. The builder gives a free-text field with a prompt, and the generic suggestion dice still work.
- **Some appendix C entries weren't in the screenshots**, such as the dolphin that the encounter tables point to. Most other creatures those tables mention (giant shark, chuul, sea hag, plesiosaurus and so on) are Monster Manual creatures. When the engine lacks one, the DM can use the custom-enemy format.
- **Ship-to-ship fights** use engine dice for weapons, damage, crashes and hazards. Positions and maneuvering are narrated rather than shown on the battle grid.
- **Deck plans and maps** aren't reproduced.

## Adding more of the book later
Send more page images (for example, an adventure chapter) and they can be added to `book.js` the same way. The digest sections are tagged, so the DM only sees the parts relevant to where the party is.
