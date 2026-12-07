# Sourcebook dependencies

The app only uses **2014-era D&D 5e rules**. It contains no text from these books. Every option is a short summary in this project's own words, so **you should own the books you enable**. The host turns books and optional rules on or off per campaign in **Settings → Sourcebooks & optional rules**. The server enforces those choices.

| Tag | Book | Default | What the app uses from it |
|---|---|---|---|
| SRD | System Reference Document 5.1 (CC-BY-4.0) | Always on | Core races, classes, one subclass each, spells, monsters, equipment, conditions and combat rules |
| PHB | Player's Handbook (2014) | On | All 13 backgrounds (Acolyte is also SRD): Charlatan, Criminal, Entertainer, Folk Hero, Guild Artisan, Hermit, Noble, Outlander, Sage, Sailor, Soldier, **Urchin**; **Battle Master** subclass, 16 PHB maneuvers, Martial Adept feat |
| DMG | Dungeon Master's Guide (2014) | On | Suffocation and underwater guidance the DM uses (summaries only) |
| MM | Monster Manual (2014) | On | Creature sizes and the DM's general monster knowledge |
| TCoE | Tasha's Cauldron of Everything | On | Customizing Your Origin, Martial Versatility, 7 maneuvers, 5 fighting styles (Blind Fighting, Interception, Superior Technique, Thrown Weapon, Unarmed), Skill Expert feat |
| GoS | Ghosts of Saltmarsh | On | **Fisher, Marine, Shipwright, Smuggler** backgrounds and Saltmarsh ties; ship stat blocks, crew, officers, hazards and upgrades (appendix A); 6 magic items (appendix B). Private, server-only (`worker/src/content/book.js`, never on GitHub): the chapter 1 setting digest with DM secrets, appendix C monsters, region rules and tie details. See [BOOK-CONTENT.md](BOOK-CONTENT.md). |
| GH | Grim Hollow: The Player's Guide (2021, Ghostfire Gaming) | On | **Wechselkind** race |
| XGE | Xanathar's Guide to Everything | **Off** (optional) | Nothing is implemented yet. The toggle only tells the DM it may reference the book. |
| House | This project | On | Seven coastal backgrounds: Dockhand, Coastal Fisher, Cove Runner, Town Watch, Wandering Scholar, Noble Exile, Marsh Hermit (the first Fisher/Smuggler versions, kept for existing characters) |

## Optional rules (host toggles)

| Rule | Default | Effect |
|---|---|---|
| Customizing Your Origin (TCoE) | On | Reassign racial ability increases, swap racial skill proficiencies and languages |
| Martial Versatility (TCoE) | On | At ASI levels, swap one fighting style or one maneuver |
| Feats | On | Offer feats instead of an ASI |
| Two-player scaling | On | The DM tunes encounters for two PCs |
| Breath tracking | On | Counts rounds of air underwater and applies suffocation (creatures that don't breathe are exempt) |

## Details flagged for DM adjudication

These are shown to the DM as **UNVERIFIED**. Check them against your book and correct them with Customizing Your Origin, or tell the DM what the book says:

- **Wechselkind default ability increase.** The app uses +2 DEX, +1 CHA because printings differ. Reassign it with Customizing Your Origin if your book says otherwise.
- **Wechselkind bonus language.** The app uses Common plus one language of your choice.
- **Faerie Glamour spellcasting ability.** The app assumes Charisma.

Rules the engine only partly automates (the DM narrates the remainder):

- **Disarming Attack:** the engine handles the die, damage and STR save. The DM decides which item drops and where.
- **Maneuvering Attack:** the engine handles the die and damage. The DM resolves the ally's half-speed move.
- Anything you type that isn't a button ("I swing from the rigging") is resolved by the DM using the same 2014 rules.
