// Interactive character creation wizard (SRD options + original coastal backgrounds), with optional AI help.
import { RACES, CLASSES, BACKGROUNDS, SKILLS, SKILL_NAMES, ABILITIES, ABILITY_NAMES, STANDARD_ARRAY, POINT_BUY_COST, POINT_BUY_BUDGET, ALIGNMENTS, LANGUAGES, DRAGON_ANCESTRIES, FIGHTING_STYLES, FIGHTING_STYLE_OPTIONS, PERSONALITY_SUGGESTIONS, INVOCATIONS, INVOCATIONS_KNOWN } from '../rules/data.js';
import { STARTING_EQUIPMENT, PACKS, ITEMS } from '../rules/items.js';
import { SPELLS, spellsForClass, SCHOOL_COLORS } from '../rules/spells.js';
import { newCharacter, validateCharacter, finalizeNewCharacter, derive, finalAbilities, mod, fmtMod, spellcasting, pointBuyCost, skillProfs, expandItems, raceAsiValues, raceSkills, maneuversKnownCount } from '../rules/engine.js';
import { MANEUVERS } from '../rules/expansions.js';
import { allowed, optionOn, srcLabel, SOURCES } from '../rules/sources.js';
import { TOOL_LISTS, TOOL_LIST_NAMES, backgroundEquipment } from '../rules/saltmarsh.js';
import { esc, toast, modal, debounce } from './dom.js';
import { crestSVG, portraitHTML, CREST_ICONS, classIcon } from './art.js';

const PRIORITY = { barbarian: ['str', 'con', 'dex', 'wis', 'cha', 'int'], bard: ['cha', 'dex', 'con', 'wis', 'int', 'str'], cleric: ['wis', 'con', 'str', 'dex', 'cha', 'int'], druid: ['wis', 'con', 'dex', 'int', 'cha', 'str'], fighter: ['str', 'con', 'dex', 'wis', 'cha', 'int'], monk: ['dex', 'wis', 'con', 'str', 'int', 'cha'], paladin: ['str', 'cha', 'con', 'wis', 'dex', 'int'], ranger: ['dex', 'wis', 'con', 'str', 'int', 'cha'], rogue: ['dex', 'con', 'int', 'wis', 'cha', 'str'], sorcerer: ['cha', 'con', 'dex', 'wis', 'int', 'str'], warlock: ['cha', 'con', 'dex', 'wis', 'int', 'str'], wizard: ['int', 'con', 'dex', 'wis', 'cha', 'str'] };
const COLORS = ['#2a6f6f', '#7a2b27', '#2a4f8a', '#5a3a8a', '#7a5a1a', '#2f6b3a', '#6b6b6b', '#8a3a6a', '#1a1a1a', '#a0522d'];
let A, root, draft, step = 0, reviewOk = false;
function fixStep(e) { return /name/i.test(e) ? 'identity' : /ancestry|subrace/i.test(e) ? 'race' : /fighting/i.test(e) ? 'class' : /array|point|roll|abilit/i.test(e) ? 'abilities' : /background/i.test(e) ? 'background' : /cantrip|spell|prepare/i.test(e) ? 'spells' : 'skills'; }
export let wantsNew = false;

const steps = () => ['start', 'identity', 'race', 'class', 'abilities', 'background', 'skills', 'equipment', ...(CLASSES[draft.cls]?.caster && spellcasting({ ...draft, level: 1 })?.cantrips + (spellcasting({ ...draft, level: 1 })?.maxLevel || 0) > 0 ? ['spells'] : []), 'personality', 'review'];
const save = debounce(() => { try { localStorage.setItem('saltmarsh.draft.' + A.session.campaignId, JSON.stringify(draft)); } catch {} A.send({ t: 'draft', draft }); }, 800);

export function mount(el, app) {
  A = app; root = el;
  const local = JSON.parse(localStorage.getItem('saltmarsh.draft.' + app.session.campaignId) || 'null');
  draft = { ...newCharacter(app.you), ...(app.state.draft || local || {}), playerId: app.you };
  if (app.me?.dead) { draft.name = ''; }
  step = draft.name && draft._step ? Math.min(draft._step, steps().length - 1) : 0;
  render();
}
export function update(app) { A = app; const rs = app.state.rolledSet; if (rs && draft.abilityMethod === 'roll' && JSON.stringify(rs.sets) !== JSON.stringify(draft.rolledSets)) { draft.rolledSets = rs.sets; assignByPriority(rs.sets); render(); } }
export function onAssist(data) {
  if (!data || !root) return;
  if (RACES[data.race]) { draft.race = data.race; draft.subrace = RACES[data.race].subraces ? Object.keys(RACES[data.race].subraces)[0] : null; }
  if (CLASSES[data.cls]) { draft.cls = data.cls; draft.subclass = CLASSES[data.cls].subclassLevel === 1 ? Object.keys(CLASSES[data.cls].subclasses)[0] : null; }
  if (BACKGROUNDS[data.background]) draft.background = data.background;
  for (const k of ['name', 'traits', 'ideals', 'bonds', 'flaws', 'appearance', 'backstory']) if (data[k]) draft[k] = String(data[k]);
  if (ALIGNMENTS.includes(data.alignment)) draft.alignment = data.alignment;
  draft.abilityMethod = 'standard';
  const pr = (data.ability_priority || []).filter(a => ABILITIES.includes(a)); const order = [...new Set([...pr, ...PRIORITY[draft.cls]])];
  draft.base = Object.fromEntries(order.map((a, i) => [a, STANDARD_ARRAY[i]]));
  const cls = CLASSES[draft.cls]; const allowed = cls.skillList === 'any' ? Object.keys(SKILLS) : cls.skillList; const fixed = fixedSkills();
  draft.skills = (data.skills || []).filter(s => allowed.includes(s) && !fixed.has(s)).slice(0, cls.skillCount);
  for (const s of allowed) if (draft.skills.length < cls.skillCount && !fixed.has(s) && !draft.skills.includes(s)) draft.skills.push(s);
  if (/^#[0-9a-f]{6}$/i.test(data.portrait_color || '')) draft.portrait = { type: 'crest', color: data.portrait_color, icon: classIcon(draft.cls) };
  else draft.portrait = { type: 'crest', color: draft.portrait?.color || COLORS[0], icon: classIcon(draft.cls) };
  autoFill(); step = 1; save(); render(); toast('Your DM sketched a character — review each step and tweak anything!', 'gold', 5000);
}

function fixedSkills() { const s = new Set([...raceSkills(draft), ...(BACKGROUNDS[draft.background]?.skills || []), ...(draft.bgSkills || [])]); return s; }
const S = () => A.state.settings; const ok = e => allowed(e, S());
const badge = e => e?.src && e.src !== 'srd' ? ` <span class="tiny" style="color:var(--gold2);border:1px solid #d2a24c55;border-radius:6px;padding:0 5px">${esc(srcLabel(e))}</span>` : '';
function maneuverPicker(attr, selected, limit) {
  return Object.entries(MANEUVERS).filter(([, m]) => ok(m)).map(([k, m]) => { const on = selected.includes(k); const dis = !on && selected.length >= limit; return `<button class="spell" style="--sc:#d2a24c;${on ? 'background:#2c3b2c;box-shadow:inset 0 0 0 1px var(--gold2)' : ''}${dis ? ';opacity:.45' : ''}" ${attr}="${k}"><span class="grow"><span class="nm">${on ? '✔ ' : ''}${esc(m.name)}</span>${badge(m)}<div class="sub">${esc(m.desc)}${m.auto === 'partial' ? ' (the DM narrates part of this)' : ''}</div></span></button>`; }).join('');
}
function assignByPriority(values) { const vals = [...values].sort((a, b) => b - a); const order = PRIORITY[draft.cls] || ABILITIES; draft.base = Object.fromEntries(order.map((a, i) => [a, vals[i]])); }
function autoFill() {
  const race = RACES[draft.race], cls = CLASSES[draft.cls];
  if (race.subraces && !race.subraces[draft.subrace]) draft.subrace = Object.keys(race.subraces)[0];
  if (cls.subclassLevel === 1 && !cls.subclasses[draft.subclass]) draft.subclass = Object.keys(cls.subclasses)[0];
  if (cls.subclassLevel !== 1) draft.subclass = null;
  if (race.needsAncestry && !draft.ancestry) draft.ancestry = 'red';
  if (race.asiChoice && (draft.raceAsiChoice || []).length < race.asiChoice) draft.raceAsiChoice = (PRIORITY[draft.cls] || ABILITIES).filter(a => !race.asi[a]).slice(0, race.asiChoice);
  if (cls.fightingStyleLevel === 1 && !draft.fightingStyles?.length) draft.fightingStyles = [draft.cls === 'fighter' && PRIORITY.fighter[0] === 'str' ? 'defense' : 'archery'];
  const sc = spellcasting({ ...draft, level: 1 });
  if (sc) {
    const list = spellsForClass(draft.cls); draft.spells = draft.spells || { cantrips: [], known: [], prepared: [] };
    draft.spells.cantrips = (draft.spells.cantrips || []).filter(k => list.includes(k) && SPELLS[k].l === 0);
    const okL = k => list.includes(k) && SPELLS[k].l >= 1 && SPELLS[k].l <= sc.maxLevel;
    draft.spells.known = (draft.spells.known || []).filter(okL); draft.spells.prepared = (draft.spells.prepared || []).filter(okL);
    const pick = (arr, pool, n) => { for (const k of pool) if (arr.length < n && !arr.includes(k)) arr.push(k); return arr; };
    const pref = ['fire_bolt', 'eldritch_blast', 'sacred_flame', 'vicious_mockery', 'produce_flame', 'guidance', 'mage_hand', 'light', 'prestidigitation', 'ray_of_frost', 'minor_illusion', 'shillelagh', 'thaumaturgy', 'chill_touch', 'druidcraft'];
    const cpool = [...pref, ...list].filter(k => list.includes(k) && SPELLS[k].l === 0);
    pick(draft.spells.cantrips, cpool, sc.cantrips);
    const lpref = ['cure_wounds', 'healing_word', 'bless', 'guiding_bolt', 'magic_missile', 'shield', 'sleep', 'mage_armor', 'hex', 'armor_of_agathys', 'thunderwave', 'burning_hands', 'faerie_fire', 'dissonant_whispers', 'hunters_mark', 'entangle', 'detect_magic', 'charm_person'];
    const lpool = [...lpref, ...list].filter(okL);
    if (CLASSES[draft.cls].spellbook) { pick(draft.spells.known, lpool, sc.spellbookSize); draft.spells.prepared = draft.spells.prepared.filter(k => draft.spells.known.includes(k)); pick(draft.spells.prepared, draft.spells.known, sc.prepared); }
    else if (CLASSES[draft.cls].prepared) pick(draft.spells.prepared, lpool, sc.prepared);
    else if (sc.known) pick(draft.spells.known, lpool, sc.known);
  }
  if (race.subraces?.[draft.subrace]?.cantripFrom && !draft.raceCantrip) draft.raceCantrip = 'light';
  if (race.skillChoice) { const taken = new Set([...fixedSkills(), ...(draft.skills || [])]); draft.raceSkills = (draft.raceSkills || []).filter(x => !taken.has(x)); for (const k of ['perception', 'persuasion', 'insight', 'stealth', 'athletics', 'arcana', 'history', 'survival']) if (draft.raceSkills.length < race.skillChoice && !taken.has(k) && !draft.raceSkills.includes(k)) draft.raceSkills.push(k); }
}

function explain(html) { return `<div class="explain">${html}</div>`; }
function card(on, title, desc, attrs, entry) { return `<button class="ccard ${on ? 'on' : ''}" ${attrs}><b>${esc(title)}${badge(entry)}</b><span class="d">${esc(desc)}</span></button>`; }
function chipList(options, selected, limit, attr, labels = SKILL_NAMES, disabled = new Set()) {
  return `<div class="row wrap">${options.map(o => { const on = selected.includes(o); const dis = disabled.has(o) || (!on && selected.length >= limit); return `<button class="chip ${on ? 'on' : ''} ${dis && !on ? 'dis' : ''}" ${attr}="${o}" ${disabled.has(o) ? 'disabled' : ''}>${esc(labels[o] || o)}</button>`; }).join('')}</div>`;
}

function render() {
  const STEPS = steps(); step = Math.max(0, Math.min(step, STEPS.length - 1)); const id = STEPS[step]; draft._step = step;
  const race = RACES[draft.race], cls = CLASSES[draft.cls], bg = BACKGROUNDS[draft.background];
  let body = '';
  switch (id) {
    case 'start': body = `<h2>Create your adventurer</h2>${explain('In D&amp;D you play one hero. Choose a <b>race</b> (your people), a <b>class</b> (your training and powers) and a <b>background</b> (your life before adventuring). The app calculates every number for you.')}
      <div class="panel"><h3>🧭 Build step by step</h3><p class="small muted">Pick every option yourself, with explanations along the way.</p><button class="btn gold block" data-next>Start building</button></div>
      <div class="panel"><h3>✨ Ask the DM for help</h3><p class="small muted">Describe the character you imagine and the AI will suggest a complete build you can adjust.</p><textarea id="aiprompt" rows="3" placeholder="e.g. A grumpy dwarf priest who used to be a sailor and hates the sea"></textarea><button class="btn block" id="aibtn" style="margin-top:8px">✨ Suggest a character</button></div>
      <div class="panel"><h3>📂 Import a character file</h3><p class="small muted">Load a character you saved earlier (Hero tab → Export) or one someone shared with you. You can still change every choice.</p><label class="btn ghost block">Choose a .json file<input type="file" id="charfile" accept=".json,application/json" hidden></label></div>`; break;
    case 'identity': body = `<h2>Name &amp; portrait</h2><label class="f">Character name</label><input id="cname" type="text" maxlength="40" value="${esc(draft.name)}" placeholder="e.g. Maren Tidecaller">
      <div class="row" style="margin-top:14px;align-items:flex-start"><div class="portrait lg" id="pv">${portraitHTML(draft.portrait, draft.name)}</div><div class="grow"><label class="f" style="margin-top:0">Crest color</label><div class="swatches">${COLORS.map(c => `<button class="swatch ${draft.portrait?.color === c ? 'on' : ''}" style="background:${c}" data-color="${c}" aria-label="color"></button>`).join('')}</div></div></div>
      <label class="f">Emblem</label><div class="iconpick">${Object.keys(CREST_ICONS).map(k => `<button data-icon="${k}" class="${draft.portrait?.icon === k && draft.portrait?.type !== 'image' ? 'on' : ''}">${crestSVG('#1a2a30', k)}</button>`).join('')}</div>
      <label class="btn ghost block small" style="margin-top:10px">📷 Upload your own portrait<input type="file" id="pimg" accept="image/*" hidden></label>
      ${RACES[draft.race]?.hasGlamourForm ? `<label class="f">Faerie Glamour form</label><input type="text" data-field="glamourForm" maxlength="160" value="${esc(draft.glamourForm || '')}" placeholder="Who you were made to replace, e.g. the late son of the Fairmaine family"><p class="tiny muted">Your once-per-long-rest Disguise Self can only take this appearance.</p>` : ''}`; break;
    case 'race': body = `<h2>Choose a race</h2>${explain('Your race gives ability score bonuses, speed and special traits.')}<div class="cards">${Object.entries(RACES).filter(([, r]) => ok(r)).map(([k, r]) => card(draft.race === k, r.name, r.blurb, `data-race="${k}"`, r)).join('')}</div>
      <div class="panel" style="margin-top:10px"><h3>${esc(race.name)}</h3><div class="small">${(race.traits || []).concat(race.subraces?.[draft.subrace]?.traits || []).map(([n, d]) => `<p style="margin:4px 0"><b class="gold">${esc(n)}.</b> ${esc(d)}</p>`).join('')}<p class="muted">Size ${race.size || 'Medium'} · Speed ${race.speed} ft · Languages: ${race.languages.join(', ')}${race.extraLanguages ? ` + ${race.extraLanguages} of your choice` : ''}</p>${(race.verify || []).length ? `<p class="tiny" style="color:#ffd28a">⚠ Check against your book: ${race.verify.map(esc).join('; ')}.</p>` : ''}</div>
      ${race.subraces ? `<label class="f">Subrace</label><div class="row wrap">${Object.entries(race.subraces).map(([k, s]) => `<button class="chip ${draft.subrace === k ? 'on' : ''}" data-subrace="${k}">${esc(s.name)}</button>`).join('')}</div>` : ''}
      ${race.needsAncestry ? `<label class="f">Draconic ancestry</label><div class="row wrap">${Object.entries(DRAGON_ANCESTRIES).map(([k, a]) => `<button class="chip ${draft.ancestry === k ? 'on' : ''}" data-anc="${k}">${k[0].toUpperCase() + k.slice(1)} · ${a.type}</button>`).join('')}</div>` : ''}</div>`; break;
    case 'class': body = `<h2>Choose a class</h2>${explain('Your class is your adventuring profession. It decides your hit points, armor, skills and powers.')}<div class="cards">${Object.entries(CLASSES).map(([k, c]) => card(draft.cls === k, c.name, c.blurb, `data-cls="${k}"`)).join('')}</div>
      <div class="panel" style="margin-top:10px"><h3>${esc(cls.name)}</h3><p class="small muted">Hit die d${cls.hd} · Primary: ${cls.primary.map(a => ABILITY_NAMES[a]).join(' / ')} · Saves: ${cls.saves.map(a => a.toUpperCase()).join(', ')} · Armor: ${cls.armor.join(', ') || 'none'}</p>
      <div class="small">${cls.features.filter(f => f[0] <= 3 && (!f[3])).map(f => `<p style="margin:4px 0"><b class="gold">${esc(f[1])}</b> <span class="muted">(lvl ${f[0]})</span> — ${esc(f[2])}</p>`).join('')}</div>
      ${cls.subclassLevel === 1 ? `<label class="f">${cls.name} specialty</label><div class="row wrap">${Object.entries(cls.subclasses).map(([k, s]) => `<button class="chip on">${esc(s.name)}</button><p class="small muted">${esc(s.blurb)}</p>`).join('')}</div>` : `<p class="small muted">You choose your specialty at level ${cls.subclassLevel}.</p>`}
      ${cls.fightingStyleLevel === 1 ? `<label class="f">Fighting style</label><div class="row wrap">${FIGHTING_STYLE_OPTIONS.fighter.filter(f => ok(FIGHTING_STYLES[f])).map(f => `<button class="chip ${draft.fightingStyles?.includes(f) ? 'on' : ''}" data-fs="${f}" title="${esc(FIGHTING_STYLES[f][1])}">${esc(FIGHTING_STYLES[f][0])}${FIGHTING_STYLES[f].src === 'tcoe' ? ' ·T' : ''}</button>`).join('')}</div><p class="small muted">${esc(FIGHTING_STYLES[draft.fightingStyles?.[0]]?.[1] || '')}</p>
        ${draft.fightingStyles?.includes('superior_technique') ? `<label class="f">Superior Technique maneuver (${(draft.maneuvers || []).length}/1)</label>${maneuverPicker('data-mvr', draft.maneuvers || [], 1)}` : ''}` : ''}
      ${draft.cls === 'fighter' ? `<p class="small muted">Subclasses at level 3: ${Object.values(cls.subclasses).filter(ok).map(x => esc(x.name) + ' (' + srcLabel(x) + ')').join(', ')}.</p>` : ''}</div>`; break;
    case 'abilities': {
      const fa = finalAbilities(draft); const m = draft.abilityMethod;
      const raceBonus = a => draft.customOrigin?.asi ? (draft.customOrigin.asi[a] || 0) : (race.asi?.[a] || 0) + (race.subraces?.[draft.subrace]?.asi?.[a] || 0) + ((draft.raceAsiChoice || []).includes(a) ? 1 : 0);
      const valueCtl = a => {
        if (m === 'pointbuy') return `<div class="stepper"><button data-pb="${a}" data-d="-1">−</button><span>${draft.base[a]}</span><button data-pb="${a}" data-d="1">+</button></div>`;
        const vals = m === 'roll' ? (draft.rolledSets || []) : STANDARD_ARRAY;
        return `<select data-ab="${a}">${vals.map((v, i) => `<option value="${i}:${v}" ${draft.base[a] === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
      };
      const pbLeft = POINT_BUY_BUDGET - pointBuyCost(draft.base);
      body = `<h2>Ability scores</h2>${explain('Six scores describe your hero. The <b>modifier</b> (+2, −1…) is what gets added to dice rolls. Put your highest score in your class\'s main ability: <b>' + cls.primary.map(a => ABILITY_NAMES[a]).join(' / ') + '</b>.')}
        <div class="seg">${[['standard', 'Standard array'], ['pointbuy', 'Point buy'], ['roll', 'Roll 4d6']].map(([k, l]) => `<button class="${m === k ? 'on' : ''}" data-method="${k}">${l}</button>`).join('')}</div>
        <p class="small muted" style="margin:8px 0">${m === 'standard' ? 'Assign 15, 14, 13, 12, 10 and 8 — each once.' : m === 'pointbuy' ? `Spend 27 points (scores 8–15). <b class="${pbLeft < 0 ? 'red' : 'gold'}">${pbLeft} points left.</b>` : draft.rolledSets ? `Your rolls: <b class="gold">${draft.rolledSets.join(', ')}</b> — assign them below. (One reroll allowed.)` : 'Roll four six-sided dice six times and keep the best three each time. The server rolls fairly and both players can see the result.'}</p>
        ${m === 'roll' && !draft.rolledSets ? `<button class="btn gold block" id="rollab">🎲 Roll my ability scores</button>` : ''}
        ${m === 'roll' && draft.rolledSets && !(A.state.rolledSet?.rerolls >= 1) ? `<button class="btn ghost small" id="reroll">Reroll (once)</button>` : ''}
        ${m !== 'roll' || draft.rolledSets ? `<div class="row spread" style="margin:6px 0"><span class="tiny muted">ABILITY · BASE · RACE · FINAL</span><button class="btn small ghost" id="autoab">Auto-assign for ${esc(cls.name)}</button></div>
        ${ABILITIES.map(a => `<div class="abrow"><div><b>${ABILITY_NAMES[a]}</b>${cls.primary.includes(a) ? ' <span class="tiny gold">★ primary</span>' : ''}</div>${valueCtl(a)}<span class="small ${raceBonus(a) ? 'gold' : 'muted'}">${raceBonus(a) ? '+' + raceBonus(a) : '—'}</span><span style="min-width:62px;text-align:right"><b>${fa[a]}</b> <span class="gold">(${fmtMod(mod(fa[a]))})</span></span></div>`).join('')}` : ''}
        ${race.asiChoice && !draft.customOrigin ? `<label class="f">Half-elf: +1 to two abilities</label>${chipList(ABILITIES.filter(a => !race.asi[a]), draft.raceAsiChoice || [], race.asiChoice, 'data-asich', ABILITY_NAMES)}` : ''}
        ${optionOn('customOrigin', S()) ? originPanel() : ''}`;
      break;
    }
    case 'background': body = `<h2>Background</h2>${explain('Your background is your life before adventure. It grants skills, tools or languages, gear and a feature. Player\'s Handbook backgrounds come first, then the four Ghosts of Saltmarsh backgrounds (Fisher, Marine, Shipwright, Smuggler). Each can tie you to someone in Saltmarsh.')}<div class="cards">${Object.entries(BACKGROUNDS).filter(([, b]) => ok(b)).map(([k, b]) => card(draft.background === k, b.name, b.blurb, `data-bg="${k}"`, b)).join('')}</div>
      <div class="panel" style="margin-top:10px"><h3>${esc(bg.name)}</h3><p class="small">Skills: <b>${bg.skills.map(s => SKILL_NAMES[s]).join(', ') || 'choose two'}</b>${bg.tools ? ' · Tools: ' + bg.tools.join(', ') : ''}${bg.languages ? ` · +${bg.languages} language(s)` : ''}</p><p class="small"><b class="gold">${esc(bg.feature[0])}.</b> ${esc(bg.feature[1])}</p>
      ${bg.customSkills ? `<label class="f">Choose ${bg.customSkills} skills</label>${chipList(Object.keys(SKILLS), draft.bgSkills || [], bg.customSkills, 'data-bgsk', SKILL_NAMES, new Set(raceSkills(draft)))}` : ''}
      ${(bg.toolChoice || []).map((tc, i) => `<label class="f">Choose a ${TOOL_LIST_NAMES[tc.list]}</label><select data-bgtool="${i}"><option value="">Choose…</option>${TOOL_LISTS[tc.list].map(t => `<option ${draft.bgTools?.[i] === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`).join('')}
      ${(bg.gearChoice || []).map((opts, j) => `<label class="f">Choose one</label><select data-bggear="${j}">${opts.map(k => `<option value="${k}" ${(draft.bgGear?.[j] || opts[0]) === k ? 'selected' : ''}>${esc(ITEMS[k]?.name || k)}</option>`).join('')}</select>`).join('')}
      ${bg.tie ? `<label class="f">🌊 Saltmarsh tie — ${esc(bg.tie.label)}</label><select data-bgtie>${Object.entries(bg.tie.options).map(([k, l]) => `<option value="${k}" ${(draft.bgTie || Object.keys(bg.tie.options)[0]) === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><p class="tiny muted">${esc(bg.tie.extra || 'The DM knows what this connection really means and will bring it into the story.')}</p>` : ''}
      ${bg.story ? `<label class="f">${esc(bg.story.label)} (optional)</label><textarea id="bgstory" rows="2" maxlength="600" placeholder="${esc(bg.story.hint)}">${esc(draft.bgStory || '')}</textarea>` : ''}
      ${bg.renameable ? Object.entries(bg.renameable).map(([k, l]) => `<label class="f">${esc(l)} (name it)</label><input type="text" data-rename="${k}" maxlength="60" value="${esc(draft.itemRenames?.[k] || '')}" placeholder="${esc(ITEMS[k]?.name || '')}">`).join('') : ''}
      <p class="small muted">Gear: ${(() => { const be = backgroundEquipment({ ...draft, bgGear: (bg.gearChoice || []).map((o, j) => draft.bgGear?.[j] || o[0]) }); return be.list.map(([k, q]) => (q > 1 ? q + '× ' : '') + esc(draft.itemRenames?.[k] || be.names[k] || ITEMS[k]?.name || k)).join(', '); })()} · ${bg.gp} gp</p></div>`; break;
    case 'skills': {
      const fixed = fixedSkills(); const allowed = cls.skillList === 'any' ? Object.keys(SKILLS) : cls.skillList;
      const sub = RACES[draft.race].subraces?.[draft.subrace];
      const extraLang = (race.extraLanguages || 0) + (sub?.extraLanguages || 0) + (bg.languages || 0);
      const profs = skillProfs({ ...draft });
      body = `<h2>Skills &amp; languages</h2>${explain('Skills you are <b>proficient</b> in add your proficiency bonus (+2 at level 1) to checks. Already granted: <b>' + ([...fixed].map(s => SKILL_NAMES[s]).join(', ') || 'none') + '</b>.')}
        <label class="f">${cls.name} skills — choose ${cls.skillCount}</label>${chipList(allowed, draft.skills || [], cls.skillCount, 'data-sk', SKILL_NAMES, fixed)}
        ${race.skillChoice ? `<label class="f">Skill Versatility — choose ${race.skillChoice}</label>${chipList(Object.keys(SKILLS), draft.raceSkills || [], race.skillChoice, 'data-rsk', SKILL_NAMES, new Set([...fixed, ...(draft.skills || [])]))}` : ''}
        ${draft.cls === 'rogue' ? `<label class="f">Expertise — choose 2 (double proficiency)</label>${chipList([...profs], draft.expertise || [], 2, 'data-exp')}` : ''}
        ${extraLang ? `<label class="f">Extra languages — choose ${extraLang}</label>${chipList(LANGUAGES.filter(l => !race.languages.includes(l)), (draft.languages || []).filter(l => !race.languages.includes(l)), extraLang, 'data-lang', Object.fromEntries(LANGUAGES.map(l => [l, l])))}` : ''}
        ${sub?.cantripFrom ? `<label class="f">High Elf cantrip (wizard list)</label><div class="row wrap">${spellsForClass('wizard').filter(k => SPELLS[k].l === 0).map(k => `<button class="chip ${draft.raceCantrip === k ? 'on' : ''}" data-rc="${k}">${esc(SPELLS[k].n)}</button>`).join('')}</div>` : ''}
        ${draft.cls === 'warlock' ? `<p class="small muted">Warlocks gain Eldritch Invocations at level 2.</p>` : ''}`;
      break;
    }
    case 'equipment': {
      const pk = (STARTING_EQUIPMENT[draft.cls] || []).map((p, i) => ({ ...p, i })).filter(p => p.requires !== 'heavy' || draft.subclass === 'life');
      if (!pk.some(p => p.i === draft.equipmentChoice)) draft.equipmentChoice = pk[0]?.i || 0;
      body = `<h2>Starting equipment</h2>${explain('Pick a gear package. Your background also adds: <b>' + (bg.equipment || []).map(([k, q]) => (q > 1 ? q + '× ' : '') + (ITEMS[k]?.name || k)).join(', ') + `</b> and ${bg.gp} gp.`)}
        <div class="col">${pk.map(p => `<button class="ccard ${draft.equipmentChoice === p.i ? 'on' : ''}" data-eq="${p.i}"><b>Option ${'ABC'[p.i]}</b><span class="d">${esc(p.label)}</span></button>`).join('')}</div>`;
      break;
    }
    case 'spells': {
      const sc = spellcasting({ ...draft, level: 1 }); const list = spellsForClass(draft.cls); const sp = draft.spells;
      const cantrips = list.filter(k => SPELLS[k].l === 0); const lvl1 = list.filter(k => SPELLS[k].l === 1);
      const spellChip = (k, on, attr, dis) => `<button class="spell ${dis && !on ? 'dis' : ''}" style="--sc:${SCHOOL_COLORS[SPELLS[k].school]};${on ? 'background:#2c3b2c;box-shadow:inset 0 0 0 1px var(--gold2)' : ''}${dis && !on ? ';opacity:.45' : ''}" ${attr}="${k}"><span class="grow"><span class="nm">${on ? '✔ ' : ''}${esc(SPELLS[k].n)}</span><div class="sub">${esc(SPELLS[k].desc)}</div></span></button>`;
      const book = CLASSES[draft.cls].spellbook, prep = CLASSES[draft.cls].prepared;
      body = `<h2>Spells</h2>${explain(`<b>Cantrips</b> can be cast at will. Leveled spells use <b>spell slots</b> (you have ${sc.slots[0] || (sc.pact?.count || 0)} at level 1), which refill after a long rest. Your spell save DC will be <b>${sc.dc}</b> and spell attack <b>${fmtMod(sc.attack)}</b>.`)}
        <div class="lvlhead">CANTRIPS — choose ${sc.cantrips} (${sp.cantrips.length}/${sc.cantrips})</div>${cantrips.map(k => spellChip(k, sp.cantrips.includes(k), 'data-cant', sp.cantrips.length >= sc.cantrips)).join('')}
        ${book ? `<div class="lvlhead">SPELLBOOK — choose ${sc.spellbookSize} (${sp.known.length}/${sc.spellbookSize})</div>${lvl1.map(k => spellChip(k, sp.known.includes(k), 'data-book', sp.known.length >= sc.spellbookSize)).join('')}
          <div class="lvlhead">PREPARED TODAY — up to ${sc.prepared} from your book (${sp.prepared.length}/${sc.prepared})</div>${sp.known.map(k => spellChip(k, sp.prepared.includes(k), 'data-prep', sp.prepared.length >= sc.prepared)).join('') || '<p class="small muted">Add spells to your book first.</p>'}`
        : prep ? (sc.maxLevel ? `<div class="lvlhead">PREPARED — up to ${sc.prepared} (${sp.prepared.length}/${sc.prepared}) · you can change these after each long rest</div>${lvl1.map(k => spellChip(k, sp.prepared.includes(k), 'data-prep', sp.prepared.length >= sc.prepared)).join('')}` : '')
        : sc.known ? `<div class="lvlhead">KNOWN SPELLS — choose ${sc.known} (${sp.known.length}/${sc.known})</div>${lvl1.map(k => spellChip(k, sp.known.includes(k), 'data-known', sp.known.length >= sc.known)).join('')}` : ''}
        ${draft.subclass && CLASSES[draft.cls].subclasses[draft.subclass]?.domainSpells?.[1] ? `<p class="small muted">Always prepared (domain): ${CLASSES[draft.cls].subclasses[draft.subclass].domainSpells[1].map(k => SPELLS[k].n).join(', ')}</p>` : ''}`;
      break;
    }
    case 'personality': {
      const sug = f => `<button class="btn small ghost" data-sug="${f}" title="Random suggestion">🎲</button>`;
      body = `<h2>Personality &amp; story</h2>${explain('These guide how you roleplay — and the DM weaves your bonds and backstory into the campaign.')}
        <label class="f">Alignment</label><select id="align">${ALIGNMENTS.map(a => `<option ${draft.alignment === a ? 'selected' : ''}>${a}</option>`).join('')}</select>
        ${[['traits', 'Personality traits'], ['ideals', 'Ideals'], ['bonds', 'Bonds'], ['flaws', 'Flaws']].map(([f, l]) => `<label class="f">${l}</label><div class="row"><input type="text" class="grow" data-field="${f}" value="${esc(draft[f])}" maxlength="300">${sug(f)}</div>`).join('')}
        <label class="f">Appearance</label><input type="text" data-field="appearance" value="${esc(draft.appearance)}" maxlength="300" placeholder="Height, hair, scars, clothing…">
        <label class="f">Backstory</label><textarea data-field="backstory" rows="5" maxlength="3000" placeholder="Where are you from? Why are you in Saltmarsh?">${esc(draft.backstory)}</textarea>
        <label class="f">🔒 Private notes for the DM (optional)</label><textarea data-field="dmNotes" rows="4" maxlength="2500" placeholder="Secrets, enemies hunting you, plot hooks you'd like the DM to reveal slowly. Your companion never sees this.">${esc(draft.dmNotes || '')}</textarea>
        <label class="f">My advancement plan (optional, only a reminder)</label><textarea data-field="advancementPlan" rows="2" maxlength="1500" placeholder="e.g. Battle Master at 3 with Riposte; Skill Expert at 4">${esc(draft.advancementPlan || '')}</textarea>`;
      break;
    }
    case 'review': {
      const v = validateCharacter({ ...draft, rolledSets: draft.abilityMethod === 'roll' ? draft.rolledSets : null, inventory: [] }, { settings: S() });
      let d = null, ch = null; if (v.ok) { ch = finalizeNewCharacter(JSON.parse(JSON.stringify(v.ch))); d = derive(ch); }
      body = `<h2>Review</h2>${v.ok ? `<div class="parch"><div class="row"><div class="portrait lg">${portraitHTML(draft.portrait, draft.name)}</div><div><h2 style="margin:0">${esc(draft.name)}</h2><div class="muted">${esc(RACES[draft.race].subraces?.[draft.subrace]?.name || RACES[draft.race].name)} ${esc(cls.name)} · ${esc(bg.name)} · ${esc(draft.alignment)}</div></div></div>
        <div class="grid3" style="margin-top:10px">${[['HP', d.hpMax], ['AC', d.ac], ['Speed', d.speed + ' ft'], ['Init', fmtMod(d.initiative)], ['Prof', '+' + d.pb], ['Passive', d.passivePerception]].map(([k, val]) => `<div class="stat" style="background:#fff6;border-color:#8a6a3a44"><div class="v" style="color:#5a3a12">${val}</div><div class="k" style="color:#6b5434">${k}</div></div>`).join('')}</div>
        <div class="grid3" style="margin-top:8px">${ABILITIES.map(a => `<div class="small"><b>${a.toUpperCase()}</b> ${d.abilities[a]} (${fmtMod(d.mods[a])})</div>`).join('')}</div>
        <p class="small"><b>Skills:</b> ${Object.entries(d.skills).filter(([, s]) => s.prof).map(([k, s]) => `${SKILL_NAMES[k]} ${fmtMod(s.bonus)}`).join(', ')}</p>
        <p class="small"><b>Attacks:</b> ${d.attacks.filter(a => a.equipped).map(a => `${a.name} ${fmtMod(a.toHit)} (${a.dmg}${a.dmgMod ? fmtMod(a.dmgMod) : ''} ${a.type})`).join('; ')}</p>
        ${d.spell ? `<p class="small"><b>Spells:</b> ${[...d.castable.cantrips, ...d.castable.leveled].map(k => SPELLS[k].n).join(', ')} · DC ${d.spell.dc}</p>` : ''}
        <p class="small"><b>Gear:</b> ${ch.inventory.map(i => (i.qty > 1 ? i.qty + '× ' : '') + (i.name || ITEMS[i.key]?.name)).join(', ')}</p>
        <p class="small"><b>Background:</b> ${esc(bg.name)} — ${esc(bg.feature[0])}${ch.tools?.length ? ' · Tools: ' + esc(ch.tools.join(', ')) : ''}${bg.tie?.options?.[ch.bgTie] ? ` · 🌊 ${esc(bg.tie.options[ch.bgTie])}` : ''}</p>
        ${d.maneuvers.length ? `<p class="small"><b>Maneuvers:</b> ${d.maneuvers.map(k => MANEUVERS[k].name).join(', ')} (${d.superiority.count} × ${d.superiority.die})</p>` : ''}
        ${d.mech.noBreathe || d.mech.immune?.length ? `<p class="small"><b>Special:</b> ${[d.mech.noEat && 'no food or drink', d.mech.noBreathe && "doesn't breathe", d.mech.noSleep && "doesn't sleep", ...(d.mech.immune || []).map(x => 'immune to ' + x), ...d.resist.map(x => 'resists ' + x), d.mech.moveThroughLarger && 'moves through larger creatures'].filter(Boolean).join(' · ')}</p>` : ''}
        <p class="tiny muted">Sources: ${[...new Set([RACES[draft.race], bg, ...(draft.fightingStyles || []).map(f => FIGHTING_STYLES[f])].filter(Boolean).map(srcLabel))].join(', ')}</p>
        ${draft.dmNotes ? '<p class="tiny muted">🔒 Private DM notes saved (hidden from your companion).</p>' : ''}</div>`
        : `<div class="panel"><h3 class="red">Almost there</h3><div class="col">${v.errors.map(e => `<button class="li" data-fix="${fixStep(e)}" style="text-align:left"><span class="grow small">⚠️ ${esc(e)}</span><span class="tiny gold">Fix →</span></button>`).join('')}</div></div>`}`;
      reviewOk = v.ok;
      break;
    }
  }
  const S2 = steps();
  root.innerHTML = `<div class="screen nonav"><div class="row spread"><button class="btn small ghost" id="wback">${step === 0 ? '← Lobby' : '← Back'}</button><span class="small muted">Step ${step + 1} of ${S2.length}</span></div>
    <div class="steps">${S2.map((_, i) => `<i class="${i < step ? 'on' : i === step ? 'cur' : ''}"></i>`).join('')}</div>${body}
    ${id !== 'start' ? `<div class="wfoot">${id === 'review' ? `<button class="btn gold block" id="wsave" ${reviewOk ? '' : 'disabled'}>⚓ Save character</button>` : `<button class="btn gold block" data-next>Continue →</button>`}</div>` : ''}</div>`;
  bind(id);
}

function bind(id) {
  const q = s => root.querySelector(s), qa = s => [...root.querySelectorAll(s)];
  const change = (fn, rerender = true) => { fn(); autoFill(); save(); if (rerender) render(); };
  q('#wback').onclick = () => { if (step === 0) { if (A.state.started && !A.me) return toast('Create a character to join the adventure.'); A.wizardOpen = false; wantsNew = false; window.dispatchEvent(new Event('saltmarsh:route')); } else { step--; render(); window.scrollTo(0, 0); } };
  q('#charfile')?.addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { const j = JSON.parse(await f.text()); const c = j.format === 'saltmarsh-character' ? j.character : j; if (!c || typeof c !== 'object' || !c.race) throw new Error('Not a character file'); importCharacter(c); } catch (err) { toast('Could not import: ' + err.message, 'err'); } });
  qa('[data-mvr]').forEach(b => b.onclick = () => change(() => toggle(draft, 'maneuvers', b.dataset.mvr, maneuversKnownCount({ ...draft, level: 1 }))));
  qa('[data-rename]').forEach(i => i.addEventListener('input', () => { draft.itemRenames = { ...(draft.itemRenames || {}), [i.dataset.rename]: i.value }; save(); }));
  q('#cotoggle')?.addEventListener('click', () => change(() => { draft.customOrigin = draft.customOrigin ? null : { asi: defaultOriginAsi(), skillSwap: {} }; }));
  qa('[data-coasi]').forEach(sel => sel.onchange = () => change(() => { const vals = raceAsiValues({ ...draft, customOrigin: null }); const picks = qa('[data-coasi]').map(x => x.value); const asi = {}; picks.forEach((a, i) => { if (a) asi[a] = (asi[a] || 0) + vals[i]; }); draft.customOrigin = { ...draft.customOrigin, asi }; }));
  qa('[data-coskill]').forEach(sel => sel.onchange = () => change(() => { const sw = { ...(draft.customOrigin?.skillSwap || {}) }; if (sel.value) sw[sel.dataset.coskill] = sel.value; else delete sw[sel.dataset.coskill]; draft.customOrigin = { ...draft.customOrigin, skillSwap: sw }; }));
  qa('[data-fix]').forEach(b => b.onclick = () => { const i = steps().indexOf(b.dataset.fix); if (i >= 0) { step = i; render(); window.scrollTo(0, 0); } });
  qa('[data-next]').forEach(b => b.onclick = () => { if (id === 'identity' && !draft.name.trim()) return toast('Give your character a name.', 'err'); step++; render(); window.scrollTo(0, 0); });
  q('#aibtn')?.addEventListener('click', () => { const p = q('#aiprompt').value.trim() || 'Surprise me with a fun character for a coastal adventure.'; A.send({ t: 'ai_assist', prompt: p }); q('#aibtn').disabled = true; q('#aibtn').textContent = '✨ The DM is imagining your hero…'; });
  q('#cname')?.addEventListener('input', e => { draft.name = e.target.value; save(); });
  qa('[data-color]').forEach(b => b.onclick = () => change(() => draft.portrait = { type: 'crest', color: b.dataset.color, icon: draft.portrait?.icon || classIcon(draft.cls) }));
  qa('[data-icon]').forEach(b => b.onclick = () => change(() => draft.portrait = { type: 'crest', color: draft.portrait?.color || COLORS[0], icon: b.dataset.icon }));
  q('#pimg')?.addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const data = await resizeImage(f, 160); if (data.length > 58000) return toast('That image is too large even after resizing.', 'err'); change(() => draft.portrait = { type: 'image', data }); });
  qa('[data-race]').forEach(b => b.onclick = () => change(() => { draft.race = b.dataset.race; draft.subrace = null; draft.raceAsiChoice = []; draft.raceSkills = []; draft.languages = ['Common']; draft.raceCantrip = null; if (draft.customOrigin) draft.customOrigin = { asi: defaultOriginAsi(), skillSwap: {} }; }));
  qa('[data-subrace]').forEach(b => b.onclick = () => change(() => draft.subrace = b.dataset.subrace));
  qa('[data-anc]').forEach(b => b.onclick = () => change(() => draft.ancestry = b.dataset.anc));
  qa('[data-cls]').forEach(b => b.onclick = () => change(() => { draft.cls = b.dataset.cls; draft.subclass = null; draft.skills = []; draft.expertise = []; draft.fightingStyles = []; draft.spells = { cantrips: [], known: [], prepared: [] }; draft.equipmentChoice = 0; if (draft.portrait?.type !== 'image') draft.portrait = { ...draft.portrait, icon: classIcon(draft.cls) }; if (draft.abilityMethod === 'standard') assignByPriority(STANDARD_ARRAY); }));
  qa('[data-fs]').forEach(b => b.onclick = () => change(() => { draft.fightingStyles = [b.dataset.fs]; if (b.dataset.fs !== 'superior_technique') draft.maneuvers = []; }));
  qa('[data-method]').forEach(b => b.onclick = () => change(() => { draft.abilityMethod = b.dataset.method; if (b.dataset.method === 'standard') assignByPriority(STANDARD_ARRAY); if (b.dataset.method === 'pointbuy') draft.base = Object.fromEntries(ABILITIES.map(a => [a, 8])); if (b.dataset.method === 'roll') { draft.rolledSets = A.state.rolledSet?.sets || null; if (draft.rolledSets) assignByPriority(draft.rolledSets); } }));
  qa('[data-pb]').forEach(b => b.onclick = () => change(() => { const a = b.dataset.pb; const nv = draft.base[a] + +b.dataset.d; if (nv < 8 || nv > 15) return; const test = { ...draft.base, [a]: nv }; if (pointBuyCost(test) > POINT_BUY_BUDGET) return toast('Not enough points.'); draft.base = test; }));
  qa('[data-ab]').forEach(s => s.onchange = () => change(() => { const a = s.dataset.ab; const v = +s.value.split(':')[1]; const other = ABILITIES.find(x => x !== a && draft.base[x] === v); const old = draft.base[a]; draft.base[a] = v; if (other) draft.base[other] = old; }));
  q('#autoab')?.addEventListener('click', () => change(() => assignByPriority(draft.abilityMethod === 'roll' ? draft.rolledSets : draft.abilityMethod === 'standard' ? STANDARD_ARRAY : ABILITIES.map(a => draft.base[a]))));
  q('#rollab')?.addEventListener('click', () => A.send({ t: 'roll_abilities' }));
  q('#reroll')?.addEventListener('click', () => A.send({ t: 'roll_abilities', reroll: true }));
  qa('[data-asich]').forEach(b => b.onclick = () => change(() => toggle(draft, 'raceAsiChoice', b.dataset.asich, RACES[draft.race].asiChoice)));
  qa('[data-bgtool]').forEach(sel => sel.onchange = () => change(() => { const t = [...(draft.bgTools || [])]; t[+sel.dataset.bgtool] = sel.value; draft.bgTools = t.filter((x, i, a) => x !== undefined); }));
  qa('[data-bggear]').forEach(sel => sel.onchange = () => change(() => { const g = [...(draft.bgGear || [])]; g[+sel.dataset.bggear] = sel.value; draft.bgGear = g; }));
  q('[data-bgtie]')?.addEventListener('change', e => change(() => { draft.bgTie = e.target.value; }));
  q('#bgstory')?.addEventListener('input', e => { draft.bgStory = e.target.value; save(); });
  qa('[data-bg]').forEach(b => b.onclick = () => change(() => { draft.background = b.dataset.bg; draft.bgSkills = []; draft.bgTools = []; draft.bgGear = []; draft.bgTie = null; draft.skills = (draft.skills || []).filter(s => !(BACKGROUNDS[draft.background].skills || []).includes(s)); }));
  qa('[data-bgsk]').forEach(b => b.onclick = () => change(() => toggle(draft, 'bgSkills', b.dataset.bgsk, 2)));
  qa('[data-sk]').forEach(b => b.onclick = () => change(() => toggle(draft, 'skills', b.dataset.sk, CLASSES[draft.cls].skillCount)));
  qa('[data-rsk]').forEach(b => b.onclick = () => change(() => toggle(draft, 'raceSkills', b.dataset.rsk, RACES[draft.race].skillChoice)));
  qa('[data-exp]').forEach(b => b.onclick = () => change(() => toggle(draft, 'expertise', b.dataset.exp, 2)));
  qa('[data-lang]').forEach(b => b.onclick = () => change(() => { const race = RACES[draft.race]; const extra = (race.extraLanguages || 0) + (race.subraces?.[draft.subrace]?.extraLanguages || 0) + (BACKGROUNDS[draft.background].languages || 0); const chosen = (draft.languages || []).filter(l => !race.languages.includes(l)); const l = b.dataset.lang; const next = chosen.includes(l) ? chosen.filter(x => x !== l) : chosen.length < extra ? [...chosen, l] : chosen; draft.languages = [...race.languages, ...next]; }));
  qa('[data-rc]').forEach(b => b.onclick = () => change(() => draft.raceCantrip = b.dataset.rc));
  qa('[data-eq]').forEach(b => b.onclick = () => change(() => draft.equipmentChoice = +b.dataset.eq));
  const sc = () => spellcasting({ ...draft, level: 1 });
  qa('[data-cant]').forEach(b => b.onclick = () => change(() => toggle(draft.spells, 'cantrips', b.dataset.cant, sc().cantrips)));
  qa('[data-book]').forEach(b => b.onclick = () => change(() => { toggle(draft.spells, 'known', b.dataset.book, sc().spellbookSize); draft.spells.prepared = draft.spells.prepared.filter(k => draft.spells.known.includes(k)); }));
  qa('[data-prep]').forEach(b => b.onclick = () => change(() => toggle(draft.spells, 'prepared', b.dataset.prep, sc().prepared)));
  qa('[data-known]').forEach(b => b.onclick = () => change(() => toggle(draft.spells, 'known', b.dataset.known, sc().known)));
  q('#align')?.addEventListener('change', e => { draft.alignment = e.target.value; save(); });
  qa('[data-field]').forEach(i => i.addEventListener('input', () => { draft[i.dataset.field] = i.value; save(); }));
  qa('[data-sug]').forEach(b => b.onclick = () => { const f = b.dataset.sug; const list = PERSONALITY_SUGGESTIONS[f]; draft[f] = list[Math.floor(Math.random() * list.length)]; save(); render(); });
  q('#wsave')?.addEventListener('click', () => { const c = { ...draft }; delete c._step; A.send({ t: 'save_character', char: c }); q('#wsave').disabled = true; setTimeout(() => { const b = q('#wsave'); if (b) b.disabled = false; }, 2500); localStorage.removeItem('saltmarsh.draft.' + A.session.campaignId); wantsNew = false; });
}
function toggle(obj, key, val, limit) { const arr = obj[key] || []; if (arr.includes(val)) obj[key] = arr.filter(x => x !== val); else if (arr.length < limit) obj[key] = [...arr, val]; else if (limit === 1) obj[key] = [val]; }
function resizeImage(file, size) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = size; const s = Math.min(img.width, img.height); c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size); res(c.toDataURL('image/jpeg', 0.78)); URL.revokeObjectURL(img.src); }; img.onerror = rej; img.src = URL.createObjectURL(file); });
}
export function startNewCharacter() { wantsNew = true; window.dispatchEvent(new Event('saltmarsh:route')); }

function defaultOriginAsi() { const race = RACES[draft.race] || {}; const vals = raceAsiValues({ ...draft, customOrigin: null }); const order = PRIORITY[draft.cls] || ABILITIES; const asi = {}; vals.forEach((v, i) => { asi[order[i]] = v; }); return asi; }
function originPanel() {
  const race = RACES[draft.race] || {}; const co = draft.customOrigin; const vals = raceAsiValues({ ...draft, customOrigin: null });
  const assigned = co?.asi ? Object.entries(co.asi).flatMap(([a, v]) => Array(1).fill([a, v])) : [];
  const pickFor = i => { const v = vals[i]; const hit = assigned.filter(([, x]) => x === v).map(([a]) => a); const sameBefore = vals.slice(0, i).filter(x => x === v).length; return hit[sameBefore] || ''; };
  return `<div class="panel" style="margin-top:10px"><div class="row spread"><h3 style="margin:0">🧬 Customizing Your Origin <span class="tiny muted">(Tasha's)</span></h3><button class="switch ${co ? 'on' : ''}" id="cotoggle" aria-label="Customize origin"></button></div>
    <p class="small muted">Move your racial ability bonuses to any abilities and swap racial skill proficiencies. Your culture, not your blood, shaped your talents.</p>
    ${co ? `${vals.map((v, i) => `<div class="row" style="margin:4px 0"><span class="grow small">Racial bonus +${v}</span><select data-coasi="${i}" style="width:150px"><option value="">—</option>${ABILITIES.map(a => `<option value="${a}" ${pickFor(i) === a ? 'selected' : ''}>${ABILITY_NAMES[a]}</option>`).join('')}</select></div>`).join('')}
      ${(race.skills || []).map(sk => `<div class="row" style="margin:4px 0"><span class="grow small">Swap ${SKILL_NAMES[sk]} for</span><select data-coskill="${sk}" style="width:150px"><option value="">(keep ${SKILL_NAMES[sk]})</option>${Object.keys(SKILLS).filter(x => x !== sk).map(x => `<option value="${x}" ${co.skillSwap?.[sk] === x ? 'selected' : ''}>${SKILL_NAMES[x]}</option>`).join('')}</select></div>`).join('')}` : ''}</div>`;
}
function importCharacter(c) {
  const keep = { playerId: A.you, id: draft.id };
  const allowedKeys = Object.keys(newCharacter(A.you)).filter(k => !['inventory', 'hp', 'resources', 'effects', 'level', 'xp', 'conditions', 'slotsUsed', 'deathSaves', 'hitDiceUsed', 'levelUpPending', 'dead', 'stable', 'concentration', 'feats', 'featSkills', 'asi', 'hpRolls'].includes(k));
  for (const k of allowedKeys) if (c[k] !== undefined) draft[k] = structuredClone(c[k]);
  Object.assign(draft, keep);
  if (!ok(RACES[draft.race])) toast(`${RACES[draft.race]?.name || draft.race} is disabled in this campaign's sourcebooks — ask the host or pick another race.`, 'err', 6000);
  if (draft.abilityMethod === 'roll') draft.abilityMethod = 'standard';
  autoFill(); step = 1; save(); render(); toast(`Imported ${draft.name || 'character'} — review each step.`, 'gold', 4000);
}
