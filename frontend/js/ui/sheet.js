// Interactive character sheet, glossary popups, rests, and the level-up wizard.
import { esc, modal, toast, fmtMod, hpClass, titleCase, md } from './dom.js';
import { portraitHTML } from './art.js';
import { GLOSSARY } from '../rules/glossary.js';
import { RACES, CLASSES, BACKGROUNDS, SKILL_NAMES, ABILITIES, ABILITY_NAMES, CONDITIONS, XP_LEVELS, FIGHTING_STYLES, FIGHTING_STYLE_OPTIONS, INVOCATIONS, METAMAGIC, FEATS } from '../rules/data.js';
import { SPELLS, spellsForClass } from '../rules/spells.js';
import { derive, levelUpInfo, resourcesMax, slotsAvailable, skillProfs, finalAbilities, spellcasting } from '../rules/engine.js';
import { startNewCharacter } from './wizard.js';

let A, el;
export function glossary(key) { const g = GLOSSARY[key]; if (!g) return; modal(`<h2>${esc(g[0])}</h2><p>${esc(g[1])}</p><button class="btn block ghost" data-close>Got it</button>`); }
export function mount(root, app) { A = app; el = root; draw(); }
export function update(root, app, fresh, focused) { A = app; el = root; if (!focused) draw(); }

export function sheetHTML(app, pid, { readonly = false } = {}) {
  const ch = app.state.characters[pid]; if (!ch) return '<p class="muted">No character yet.</p>';
  const d = app.dOf(pid); const race = RACES[ch.race]; const cls = CLASSES[ch.cls]; const sub = cls.subclasses?.[ch.subclass];
  const next = XP_LEVELS[ch.level] ?? null; const prev = XP_LEVELS[ch.level - 1] || 0; const xpPct = next ? Math.min(100, (ch.xp - prev) / (next - prev) * 100) : 100;
  const res = d.resources; const rest = app.state.restState && app.state.restState.until > Date.now();
  const tap = k => `data-g="${k}"`;
  return `
  <div class="panel"><div class="row"><div class="portrait lg">${portraitHTML(ch.portrait, ch.name)}</div><div class="grow"><h2 style="margin:0">${esc(ch.name)}</h2>
    <div class="small muted">${esc(race.subraces?.[ch.subrace]?.name || race.name)} ${esc(cls.name)} ${ch.level}${sub ? ' · ' + esc(sub.name) : ''}</div><div class="small muted">${esc(BACKGROUNDS[ch.background]?.name || '')} · ${esc(ch.alignment)}</div>
    <div class="row small" style="margin-top:4px" ${tap('xp')}><span>XP ${ch.xp}${next ? ' / ' + next : ''}</span></div><div class="xpbar"><i style="width:${xpPct}%"></i></div></div></div>
    ${!readonly && ch.levelUpPending > 0 ? `<button class="btn gold block" id="lvlup" style="margin-top:10px">🎉 Level up to ${ch.level + 1}!</button>` : ''}
    ${!readonly && ch.dead ? `<button class="btn red block" id="newchar" style="margin-top:10px">☠️ Create a new character</button>` : ''}</div>
  <div class="panel"><div class="row spread"><h3 style="margin:0" ${tap('hp')}>❤️ Hit Points</h3>${ch.inspiration ? `<span class="chip on" ${tap('inspiration')}>🌟 Inspiration</span>` : ''}</div>
    <div class="row" style="margin-top:6px"><div class="grow"><div style="font:700 1.8rem var(--font-head)">${ch.hp.cur}<span class="muted" style="font-size:1rem"> / ${ch.hp.max}</span>${ch.hp.temp ? `<span style="color:#6fb7e8;font-size:1rem" ${tap('temp_hp')}> +${ch.hp.temp} temp</span>` : ''}</div><div class="hpbar" style="height:10px"><i class="${hpClass(ch.hp.cur, ch.hp.max)}" style="width:${Math.max(0, ch.hp.cur / ch.hp.max * 100)}%"></i></div></div>
    <div class="stat" style="min-width:86px" ${tap('hit_dice')}><div class="v">${ch.level - (ch.hitDiceUsed || 0)}<span class="small">/${ch.level}</span></div><div class="k">Hit Dice d${d.hitDie}</div></div></div>
    ${ch.hp.cur <= 0 && !ch.dead ? `<div class="row" style="margin-top:8px" ${tap('death_saves')}><span class="small">Death saves:</span>${[0, 1, 2].map(i => `<span class="pip ds-s ${i < ch.deathSaves.s ? 'full' : ''}"></span>`).join('')}<span class="small">|</span>${[0, 1, 2].map(i => `<span class="pip ds-f ${i < ch.deathSaves.f ? 'full' : ''}"></span>`).join('')}${ch.stable ? '<span class="small green">stable</span>' : ''}</div>` : ''}
    ${!readonly && rest ? `<div class="row wrap" style="margin-top:8px"><button class="btn small gold" id="hitdie" ${ch.hitDiceUsed >= ch.level ? 'disabled' : ''}>☕ Spend a Hit Die</button>${res.arcane_recovery ? '<button class="btn small" data-feat="arcane_recovery">Arcane Recovery</button>' : ''}${res.natural_recovery ? '<button class="btn small" data-feat="natural_recovery">Natural Recovery</button>' : ''}</div>` : ''}
    ${ch.conditions.length || ch.exhaustion ? `<div class="conds" style="margin-top:8px">${ch.conditions.map(c => `<button class="cond" data-cond="${c}">${esc(c)}</button>`).join('')}${ch.exhaustion ? `<button class="cond" data-cond="exhaustion">exhaustion ${ch.exhaustion}</button>` : ''}</div>` : ''}
    ${ch.concentration ? `<p class="small" ${tap('concentration')}>🔮 Concentrating on <b>${esc(ch.concentration.name)}</b></p>` : ''}</div>
  <div class="grid3" style="margin:10px 0">${[['ac', 'Armor Class', d.ac], ['initiative', 'Initiative', fmtMod(d.initiative)], ['speed', 'Speed', d.speed + ' ft'], ['prof', 'Proficiency', '+' + d.pb], ['passive', 'Passive Perc.', d.passivePerception], ...(d.spell ? [['spell_dc', 'Spell DC', d.spell.dc]] : [['hit_dice', 'Hit Die', 'd' + d.hitDie]])].map(([k, l, v]) => `<button class="stat" ${tap(k)}><div class="v">${v}</div><div class="k">${l}</div></button>`).join('')}</div>
  <div class="grid6">${ABILITIES.map(a => `<button class="abil" ${tap(a)}><div class="k">${a.toUpperCase()}</div><div class="m">${fmtMod(d.mods[a])}</div><span class="s">${d.abilities[a]}</span></button>`).join('')}</div>
  <div class="panel" style="margin-top:10px"><h3 ${tap('save')}>Saving Throws</h3><div class="grid2">${ABILITIES.map(a => `<div class="row small"><span class="profdot ${d.saves[a].prof ? 'on' : ''}"></span><span class="grow">${ABILITY_NAMES[a]}</span><span class="bonus">${fmtMod(d.saves[a].bonus)}</span></div>`).join('')}</div></div>
  <div class="panel"><h3>Skills <span class="tiny muted">(tap to roll)</span></h3><div class="list">${Object.entries(d.skills).map(([k, s]) => `<button class="li" ${readonly ? '' : `data-skill="${k}"`} style="min-height:38px;padding:5px 2px"><span class="profdot ${s.expert ? 'exp' : s.prof ? 'on' : ''}"></span><span class="grow small" style="text-align:left">${SKILL_NAMES[k]} <span class="tiny muted">${k === 'sleight_of_hand' ? 'DEX' : ({ acrobatics: 'DEX', stealth: 'DEX', athletics: 'STR', arcana: 'INT', history: 'INT', investigation: 'INT', nature: 'INT', religion: 'INT', deception: 'CHA', intimidation: 'CHA', performance: 'CHA', persuasion: 'CHA' })[k] || 'WIS'}</span></span><span class="bonus">${fmtMod(s.bonus)}</span></button>`).join('')}</div></div>
  <div class="panel"><h3>⚔️ Attacks</h3><div class="list">${d.attacks.filter(a => a.equipped || a.key === 'unarmed').map(a => `<div class="li"><span class="grow"><b>${esc(a.name)}</b><div class="sub">${a.ranged ? `Range ${a.range?.[0]}/${a.range?.[1]} ft` : a.reach > 5 ? 'Reach 10 ft' : 'Melee'}${a.thrown && !a.ranged ? ' · thrown' : ''}${a.proficient ? '' : ' · not proficient'}</div></span><span class="bonus">${fmtMod(a.toHit)}</span><span class="small" style="min-width:90px;text-align:right">${esc(a.dmg)}${a.dmgMod ? fmtMod(a.dmgMod) : ''} ${esc(a.type)}</span></div>`).join('')}</div><p class="tiny muted">Attacks per Attack action: ${d.attacksPerAction}${d.critRange < 20 ? ` · crit on ${d.critRange}–20` : ''}</p></div>
  ${Object.keys(res).length ? `<div class="panel"><h3>🔥 Resources</h3><div class="list">${Object.entries(res).map(([k, r]) => { const used = ch.resources?.[k] || 0; const left = r.max - used; return `<div class="li"><span class="grow"><b>${esc(r.name)}</b><div class="sub">Recharges on a ${r.recharge} rest${r.die ? ' · ' + r.die : ''}</div></span><span class="small">${r.max > 30 ? '' : `${left}/${r.max}`}${r.pool ? ` ${left}/${r.max}` : ''}</span>${!readonly && ['second_wind', 'lay_on_hands', 'wild_shape', 'divine_sense', 'channel_divinity', 'breath_weapon', 'bardic_inspiration', 'dark_luck', 'indomitable'].includes(k) ? `<button class="btn small" data-feat="${k}" ${left > 0 ? '' : 'disabled'}>Use</button>` : ''}</div>`; }).join('')}</div></div>` : ''}
  <div class="panel"><h3>✦ Features &amp; traits</h3>${[...d.features.map(f => [f.name, f.desc, `${cls.name} ${f.level}`]), ...d.raceTraits.map(([n, t]) => [n, t, race.name]), ...(ch.fightingStyles || []).map(f => [FIGHTING_STYLES[f][0], FIGHTING_STYLES[f][1], 'Fighting style']), ...(ch.invocations || []).map(i => [INVOCATIONS[i][0], INVOCATIONS[i][1], 'Invocation']), ...(ch.metamagic || []).map(i => [METAMAGIC[i][0], METAMAGIC[i][1], 'Metamagic']), [BACKGROUNDS[ch.background]?.feature?.[0], BACKGROUNDS[ch.background]?.feature?.[1], 'Background']].filter(x => x[0]).map(([n, t, s]) => `<details style="padding:6px 0;border-bottom:1px solid #ffffff0c"><summary><b>${esc(n)}</b> <span class="tiny muted">${esc(s)}</span></summary><p class="small" style="margin:6px 0 0">${esc(t)}</p></details>`).join('')}
    <p class="small muted">Languages: ${esc(ch.languages.join(', '))}${ch.tools?.length ? ' · Tools: ' + esc(ch.tools.join(', ')) : ''}${d.darkvision ? ` · Darkvision ${d.darkvision} ft` : ''}${d.resist.length ? ' · Resist: ' + d.resist.join(', ') : ''}</p></div>
  <div class="panel"><h3>🎭 Personality</h3>${[['Traits', ch.traits], ['Ideals', ch.ideals], ['Bonds', ch.bonds], ['Flaws', ch.flaws], ['Appearance', ch.appearance]].filter(x => x[1]).map(([k, v]) => `<p class="small" style="margin:4px 0"><b class="gold">${k}:</b> ${esc(v)}</p>`).join('')}${ch.backstory ? `<details><summary class="small"><b>Backstory</b></summary><div class="small">${md(ch.backstory)}</div></details>` : ''}</div>
  ${!readonly ? `<div class="panel"><div class="toggle"><span class="small">Auto-use reactions (Shield, Uncanny Dodge, Hellish Rebuke, opportunity attacks)</span><button class="switch ${ch.autoReactions !== false ? 'on' : ''}" id="autore"></button></div></div>` : ''}`;
}

function draw() {
  el.innerHTML = `<div class="topbar"><span class="dot" id="conn"></span><div class="grow"><div class="loc">Character</div><div class="sub">Tap any stat for an explanation</div></div></div>${sheetHTML(A, A.you)}`;
  bindSheet(el, A, A.you);
}
export function bindSheet(root, app, pid) {
  root.querySelectorAll('[data-g]').forEach(b => b.onclick = () => glossary(b.dataset.g));
  root.querySelectorAll('[data-cond]').forEach(b => b.onclick = () => modal(`<h2>${esc(titleCase(b.dataset.cond))}</h2><p>${esc(CONDITIONS[b.dataset.cond])}</p><button class="btn block ghost" data-close>OK</button>`));
  if (pid !== app.you) return;
  root.querySelectorAll('[data-skill]').forEach(b => b.onclick = () => { const k = b.dataset.skill; const s = app.d.skills[k]; app.send({ t: 'free_roll', expr: `1d20${s.bonus >= 0 ? '+' : ''}${s.bonus}`, label: `${SKILL_NAMES[k]} check (self-rolled)` }); });
  root.querySelector('#hitdie')?.addEventListener('click', () => app.send({ t: 'hit_die' }));
  root.querySelectorAll('[data-feat]').forEach(b => b.onclick = () => { const k = b.dataset.feat; if (k === 'lay_on_hands') { const amt = prompt('Heal how many HP? (target: yourself — or type the amount and tap your companion in combat)', '5'); if (amt) app.send({ t: 'feature', key: k, amount: +amt, target: app.you }); } else app.send({ t: 'feature', key: k }); });
  root.querySelector('#lvlup')?.addEventListener('click', () => levelUpModal(app));
  root.querySelector('#newchar')?.addEventListener('click', () => startNewCharacter());
  root.querySelector('#autore')?.addEventListener('click', e => { const on = !e.target.classList.contains('on'); app.send({ t: 'inspiration_toggle', autoReactions: on }); e.target.classList.toggle('on', on); });
}
export function openSheetModal(app, pid) { const m = modal(`<div class="row spread"><h2 style="margin:0">${pid === app.you ? 'Your character' : esc(app.nameOf(pid))}</h2><button class="btn small ghost" data-close>Close</button></div><div style="margin-top:10px">${sheetHTML(app, pid, { readonly: pid !== app.you })}</div>`); bindSheet(m.el, app, pid); }

// ------------------------------------------------------------ level up
function levelUpModal(app) {
  const ch = app.me; const info = levelUpInfo(ch); if (!info) return;
  const ch2 = { ...ch, level: info.level, subclass: ch.subclass }; const choices = { hpMode: 'avg', subclass: info.needsSubclass ? Object.keys(info.subclasses)[0] : undefined, asi: info.asi ? {} : null, cantrips: [], spells: [], fightingStyle: null, expertise: [], invocations: [], metamagic: [], loreSkills: [], prepared: null };
  let m;
  const render = () => {
    const tmp = { ...ch, level: info.level, subclass: choices.subclass || ch.subclass }; const sc = spellcasting(tmp); const list = spellsForClass(ch.cls);
    const ab = finalAbilities(ch); const asiTotal = Object.values(choices.asi || {}).reduce((a, b) => a + b, 0);
    const known = new Set([...(ch.spells.cantrips || []), ...(ch.spells.known || [])]);
    m.set(`<h2>🎉 Level ${info.level}!</h2>
      <div class="panel"><h3>Hit points</h3><div class="seg"><button class="${choices.hpMode === 'avg' ? 'on' : ''}" data-hp="avg">Take average (${info.avgHp} + CON)</button><button class="${choices.hpMode === 'roll' ? 'on' : ''}" data-hp="roll">Roll d${info.hd} + CON</button></div></div>
      ${info.newFeatures.length ? `<div class="panel"><h3>New features</h3>${info.newFeatures.filter(f => !f.sub || f.sub === (choices.subclass || ch.subclass)).map(f => `<p class="small"><b class="gold">${esc(f.name)}</b> — ${esc(f.desc)}</p>`).join('')}</div>` : ''}
      ${info.needsSubclass ? `<div class="panel"><h3>Choose your path</h3>${Object.entries(info.subclasses).map(([k, s]) => `<button class="ccard ${choices.subclass === k ? 'on' : ''}" data-sub="${k}"><b>${esc(s.name)}</b><span class="d">${esc(s.blurb)}</span></button>`).join('')}</div>` : ''}
      ${info.asi ? `<div class="panel"><h3>Ability Score Improvement</h3><p class="small muted">Add 2 points total (max 20). ${asiTotal}/2 used.</p>${ABILITIES.map(a => `<div class="row" style="padding:3px 0"><span class="grow">${ABILITY_NAMES[a]} <span class="muted">${ab[a]}</span></span><div class="stepper"><button data-asi="${a}" data-d="-1">−</button><span>+${choices.asi?.[a] || 0}</span><button data-asi="${a}" data-d="1">+</button></div></div>`).join('')}
        <label class="row small" style="margin-top:6px"><input type="checkbox" id="feat" ${choices.feat ? 'checked' : ''}> Take the Grappler feat instead (SRD)</label></div>` : ''}
      ${info.fightingStyle ? `<div class="panel"><h3>Fighting style</h3><div class="row wrap">${FIGHTING_STYLE_OPTIONS[ch.cls].filter(f => !ch.fightingStyles.includes(f)).map(f => `<button class="chip ${choices.fightingStyle === f ? 'on' : ''}" data-fs="${f}">${FIGHTING_STYLES[f][0]}</button>`).join('')}</div></div>` : ''}
      ${info.newCantrips ? `<div class="panel"><h3>New cantrip${info.newCantrips > 1 ? 's' : ''} (${choices.cantrips.length}/${info.newCantrips})</h3><div class="row wrap">${list.filter(k => SPELLS[k].l === 0 && !known.has(k)).map(k => `<button class="chip ${choices.cantrips.includes(k) ? 'on' : ''}" data-cant="${k}">${esc(SPELLS[k].n)}</button>`).join('')}</div></div>` : ''}
      ${info.newKnown || info.spellbookAdd ? `<div class="panel"><h3>${info.spellbookAdd ? 'Add to spellbook' : 'New spells'} (${choices.spells.length}/${info.newKnown || info.spellbookAdd})</h3><p class="small muted">Up to level ${sc?.maxLevel}.</p><div class="row wrap">${list.filter(k => SPELLS[k].l >= 1 && SPELLS[k].l <= (sc?.maxLevel || 0) && !known.has(k)).map(k => `<button class="chip ${choices.spells.includes(k) ? 'on' : ''}" data-spl="${k}">${esc(SPELLS[k].n)} <span class="tiny">L${SPELLS[k].l}</span></button>`).join('')}</div></div>` : ''}
      ${info.newExpertise ? `<div class="panel"><h3>Expertise (${choices.expertise.length}/2)</h3><div class="row wrap">${[...skillProfs(ch)].filter(s => !ch.expertise.includes(s)).map(s => `<button class="chip ${choices.expertise.includes(s) ? 'on' : ''}" data-exp="${s}">${SKILL_NAMES[s]}</button>`).join('')}</div></div>` : ''}
      ${info.loreSkills ? `<div class="panel"><h3>College of Lore: 3 bonus skills (${choices.loreSkills.length}/3)</h3><div class="row wrap">${Object.keys(SKILL_NAMES).filter(s => !skillProfs(ch).has(s)).map(s => `<button class="chip ${choices.loreSkills.includes(s) ? 'on' : ''}" data-lore="${s}">${SKILL_NAMES[s]}</button>`).join('')}</div></div>` : ''}
      ${info.newInvocations > 0 ? `<div class="panel"><h3>Eldritch Invocations (${choices.invocations.length}/${info.newInvocations})</h3>${Object.entries(INVOCATIONS).filter(([k]) => !ch.invocations.includes(k)).map(([k, [n, dsc]]) => `<button class="ccard ${choices.invocations.includes(k) ? 'on' : ''}" data-inv="${k}"><b>${n}</b><span class="d">${dsc}</span></button>`).join('')}</div>` : ''}
      ${info.newMetamagic ? `<div class="panel"><h3>Metamagic (${choices.metamagic.length}/${info.newMetamagic})</h3><div class="row wrap">${Object.entries(METAMAGIC).filter(([k]) => !ch.metamagic.includes(k)).map(([k, [n]]) => `<button class="chip ${choices.metamagic.includes(k) ? 'on' : ''}" data-mm="${k}">${n}</button>`).join('')}</div></div>` : ''}
      ${CLASSES[ch.cls].prepared && sc?.maxLevel ? `<p class="small muted">After leveling, update your prepared spells in the Magic tab (you can now prepare ${sc.prepared}).</p>` : ''}
      <button class="btn gold block" id="lvdone">Confirm level ${info.level}</button>`);
  };
  const bind = api => {
    const q = s => [...api.el.querySelectorAll(s)];
    const tog = (arr, v, n) => arr.includes(v) ? arr.splice(arr.indexOf(v), 1) : arr.length < n && arr.push(v);
    q('[data-hp]').forEach(b => b.onclick = () => { choices.hpMode = b.dataset.hp; render(); });
    q('[data-sub]').forEach(b => b.onclick = () => { choices.subclass = b.dataset.sub; render(); });
    q('[data-asi]').forEach(b => b.onclick = () => { const a = b.dataset.asi; const cur = choices.asi[a] || 0; const tot = Object.values(choices.asi).reduce((x, y) => x + y, 0); const nv = cur + +b.dataset.d; if (nv < 0 || nv > 2 || (+b.dataset.d > 0 && tot >= 2) || finalAbilities(ch)[a] + nv > 20) return; choices.asi[a] = nv; render(); });
    api.el.querySelector('#feat')?.addEventListener('change', e => { choices.feat = e.target.checked ? 'grappler' : null; });
    q('[data-fs]').forEach(b => b.onclick = () => { choices.fightingStyle = b.dataset.fs; render(); });
    q('[data-cant]').forEach(b => b.onclick = () => { tog(choices.cantrips, b.dataset.cant, info.newCantrips); render(); });
    q('[data-spl]').forEach(b => b.onclick = () => { tog(choices.spells, b.dataset.spl, info.newKnown || info.spellbookAdd); render(); });
    q('[data-exp]').forEach(b => b.onclick = () => { tog(choices.expertise, b.dataset.exp, 2); render(); });
    q('[data-lore]').forEach(b => b.onclick = () => { tog(choices.loreSkills, b.dataset.lore, 3); render(); });
    q('[data-inv]').forEach(b => b.onclick = () => { tog(choices.invocations, b.dataset.inv, info.newInvocations); render(); });
    q('[data-mm]').forEach(b => b.onclick = () => { tog(choices.metamagic, b.dataset.mm, info.newMetamagic); render(); });
    api.el.querySelector('#lvdone')?.addEventListener('click', () => {
      if (info.asi && !choices.feat && Object.values(choices.asi).reduce((x, y) => x + y, 0) !== 2) return toast('Distribute both ability points (or take the feat).', 'err');
      const c = { ...choices }; if (c.feat) c.asi = null; app.send({ t: 'levelup', choices: c }); m.close();
    });
  };
  m = modal('', { onMount: api => bind(api) });
  render();
}
