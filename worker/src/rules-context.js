// Retrieves only the rules relevant to the current situation for the DM prompt (keeps tokens low).
// The engine resolves mechanics; these lines tell the model what already exists so it doesn't re-adjudicate or contradict it.
import { RACES, BACKGROUNDS, CLASSES, FIGHTING_STYLES, FEATS } from '../../frontend/js/rules/data.js';
import { MANEUVERS } from '../../frontend/js/rules/expansions.js';
import { SOURCES, OPTIONAL_RULES, normalizeSources, normalizeOptional } from '../../frontend/js/rules/sources.js';
import { derive } from '../../frontend/js/rules/engine.js';
import { clip } from './util.js';
import { shipSummary, OFFICER_ROLES } from '../../frontend/js/rules/ships.js';
import { backgroundTieLabel } from '../../frontend/js/rules/saltmarsh.js';
import { CONTENT } from './content/index.js';

const src = e => SOURCES[e?.src || 'srd']?.short || 'SRD';

export function relevantRules(state) {
  const lines = []; const flags = [];
  const pcs = Object.values(state.characters || {}).filter(Boolean);
  const seenRaces = new Set();
  for (const ch of pcs) {
    const race = RACES[ch.race]; if (!race || seenRaces.has(ch.race)) continue; seenRaces.add(ch.race);
    const m = race.mech || {};
    const ex = [];
    if (m.noEat || m.noDrink) ex.push('no food or water needed');
    if (m.noBreathe) ex.push('does not breathe (immune to drowning/suffocation; ignore held-breath limits)');
    if (m.noSleep) ex.push('does not sleep but still benefits from long rests');
    if (m.immune?.length) ex.push('immune to ' + m.immune.join(' and '));
    if (m.saveAdvVs?.includes('poisoned')) ex.push('advantage on saves vs the poisoned condition');
    if (m.moveThroughLarger) ex.push('may move through spaces of larger creatures');
    if (ex.length || race.src && race.src !== 'srd') lines.push(`${race.name} (${src(race)}): creature type ${m.creatureType || 'humanoid'} (spells that target humanoids work normally); ${ex.join('; ') || 'standard traits'}. Healing works normally.`);
    for (const v of race.verify || []) flags.push(`${race.name}: ${v}`);
  }
  for (const ch of pcs) {
    const d = derive(ch);
    if (d.superiority.count) lines.push(`${ch.name}'s maneuvers (${d.superiorityLeft}/${d.superiority.count} ${d.superiority.die} left, save DC ${d.maneuverDC}): ${d.maneuvers.map(k => MANEUVERS[k].name + (MANEUVERS[k].auto === 'partial' ? '*' : '')).join(', ')}. The engine spends dice and applies effects; * = you narrate the extra effect. Ambush/Commanding Presence/Tactical Assessment add the die to checks when the player opts in on the roll.`);
    const bg = BACKGROUNDS[ch.background]; if (['phb', 'gos', 'srd'].includes(bg?.src) && bg.feature) lines.push(`${ch.name} background ${bg.name} — feature ${bg.feature[0]} (${src(bg)}): ${bg.feature[1]}${ch.bgStory ? ` ${bg.story?.label || 'Story'}: ${clip(ch.bgStory, 200)}` : ''}`);
    if ((ch.diseases || []).length) lines.push(`${ch.name} is afflicted with: ${ch.diseases.join(', ')}${ch.abilityLoss ? ` (CON −${ch.abilityLoss.con || 0}, CHA −${ch.abilityLoss.cha || 0})` : ''}; the engine rolls the daily saves on long rests. Cure with the disease op (kind:'cure') when lesser restoration or similar is used.`);
    if (ch.markedByDreadwood && ch.markedByDreadwood >= (state.world?.day || 0)) lines.push(`${ch.name} is marked by the Dreadwood today (its creatures have advantage on attacks against them and call them by name).`);
    for (const f of ch.feats || []) if (FEATS[f]) lines.push(`${ch.name} feat ${FEATS[f].name} (${src(FEATS[f])}): ${FEATS[f].desc}`);
    const styles = (ch.fightingStyles || []).filter(f => FIGHTING_STYLES[f]?.src === 'tcoe'); if (styles.length) lines.push(`${ch.name} fighting style: ${styles.map(f => FIGHTING_STYLES[f][0]).join(', ')} (TCoE; automated).`);
    if (ch.glamourForm && RACES[ch.race]?.hasGlamourForm) lines.push(`${ch.name}'s Faerie Glamour can only take the form of: ${clip(ch.glamourForm, 120)} (1/long rest, tracked by the engine).`);
  }
  if (state.environment?.underwater) lines.push('UNDERWATER (PHB): melee weapons other than dagger, javelin, shortsword, spear and trident have disadvantage unless the attacker has a swim speed; ranged weapon attacks beyond normal range miss and have disadvantage within it (crossbows, nets and thrown javelins/spears/tridents/darts excepted); fully immersed creatures resist fire. The engine tracks held breath (1 + CON mod minutes, then CON mod rounds) for creatures that breathe.');
  if (state.ship?.type) lines.push(`SHIP (engine-run, Ghosts of Saltmarsh appendix A): ${shipSummary(state, state.ship)} Use the ship op only: kind 'damage' {component, amount|dice, type} (thresholds/immunities applied), 'hazard' {hazard: crew_conflict|fire|fog|infestation|storm|whirlpool, dc 10/15/20/25 or rank} (engine rolls every officer and the crew and applies results), 'sea_day' (engine rolls the daily hazard/encounter), 'attack' {component, ac} for ship weapons, 'crash' {size}, 'crew' {amount}, 'quality' {amount, days?}, 'officer' {role, target p1/p2 or officer_name + officer_mod}, 'upgrade' {key}, 'port' {value}, 'wind' {wind: into|with|normal}, 'repair_full' (ashore), 'mutiny_end'. Players assign officers and do repairs/morale from their Party tab. Ship actions per turn depend on crew; a ship acts on the captain's orders.`);
  else if (state.ship) lines.push('SHIP (legacy record): convert it with ship op {kind:"create", ship_type, name} when convenient. ' + clip(JSON.stringify(state.ship), 200)
  );
  const sources = normalizeSources(state.settings?.sources); const opt = normalizeOptional(state.settings?.optional);
  const on = Object.entries(sources).filter(([, v]) => v).map(([k]) => SOURCES[k]?.short).filter(Boolean);
  const optOn = Object.entries(opt).filter(([, v]) => v).map(([k]) => OPTIONAL_RULES[k]?.name).filter(Boolean);
  lines.push(`ENABLED SOURCES: ${on.join(', ')}. OPTIONAL RULES: ${optOn.join(', ') || 'none'}. Use only 2014 5e rules from these sources; never 2024 rules. If a rule is missing or unclear, make a fair ruling, say it is a DM ruling, and do not present it as official text.`);
  if (flags.length) lines.push('UNVERIFIED (DM adjudication; ask the player what their book says if it matters): ' + flags.join('; '));
  return lines.join('\n');
}

// Player-written private hooks for the DM (never sent to the other player).
export function dmCharacterNotes(state) {
  return Object.values(state.characters || {}).filter(c => c?.dmNotes).map(c => `- ${c.name}: ${clip(c.dmNotes, 700)}`).join('\n');
}

// Private book digest: always-on sections plus any whose tags match the current place, scene or recent events.
// Budget keeps the prompt small; the Worker's context guard trims further if needed.
export function bookContext(state, recentText = '', budget = 9000) {
  const secs = CONTENT.SETTING || []; if (!secs.length) return '';
  const hay = [state.world?.location, state.world?.locationName, state.world?.scene, state.world?.chapter, state.environment?.region, state.environment?.underwater ? 'underwater' : '', state.ship ? 'ship sea' : '', recentText].join(' ').toLowerCase();
  const always = secs.filter(x => x.always);
  const scored = secs.filter(x => !x.always).map(x => ({ x, hits: (x.tags || []).filter(t => hay.includes(t)).length })).filter(o => o.hits).sort((a, b) => b.hits - a.hits);
  const out = always.map(x => x.text); let used = 0;
  for (const { x } of scored) { if (used + x.text.length > budget) continue; out.push(x.text); used += x.text.length; }
  return out.join('\n');
}

// Background "Saltmarsh ties" with the DM-only detail behind each player-visible label.
export function tieContext(state) {
  const lines = [];
  for (const ch of Object.values(state.characters || {}).filter(Boolean)) {
    const label = backgroundTieLabel(ch); if (!label) continue;
    const detail = CONTENT.TIE_DETAILS?.[`${ch.background}:${ch.bgTie}`];
    lines.push(`- ${ch.name} (${BACKGROUNDS[ch.background]?.name}): ${label}${detail ? ' — DM: ' + detail : ''}`);
  }
  return lines.join('\n');
}
