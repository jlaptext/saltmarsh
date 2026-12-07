// Validates and applies AI-proposed state changes. The AI can only change the world through these ops.
import { applyDamageToCharacter, healCharacter, makeItem, itemInfo, levelForXp, rollExpr, isDiceExpr, clamp, shortRest, longRest, spendSlot, useResource, spendGp, uid, derive } from '../../frontend/js/rules/engine.js';
import { startCombat, addEnemies, damageCombatant, checkCombatEnd, breathTick, resetBreath } from '../../frontend/js/rules/combat.js';
import { raceMech } from '../../frontend/js/rules/engine.js';
import { CONDITIONS } from '../../frontend/js/rules/data.js';
import { ITEMS } from '../../frontend/js/rules/items.js';
import { MONSTERS } from '../../frontend/js/rules/monsters.js';
import { clip } from './util.js';
import { shipOp, onDaysPassed, beforeRest, afterLongRest, setRegion, settleDiseases, cureDisease } from './sea.js';

const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || uid('k');
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const pcIds = state => Object.keys(state.characters).filter(k => state.characters[k]);

function amountOf(m, rng) {
  if (m.dice && isDiceExpr(m.dice)) return rollExpr(m.dice, rng).total;
  if (typeof m.amount === 'string' && isDiceExpr(m.amount)) return rollExpr(m.amount, rng).total;
  return Math.max(0, Math.round(num(m.amount)));
}
function targetsOf(state, t) {
  if (!t || t === 'both' || t === 'party' || t === 'all') return pcIds(state).map(id => ({ kind: 'pc', id }));
  if (state.characters[t]) return [{ kind: 'pc', id: t }];
  if (state.combat?.combatants[t]) return [{ kind: 'combatant', id: t }];
  const comp = state.companions.find(c => c.id === t || c.name?.toLowerCase() === String(t).toLowerCase()); if (comp) return [{ kind: 'companion', id: comp.id }];
  if (state.combat) { const c = Object.values(state.combat.combatants).find(c => c.name?.toLowerCase() === String(t).toLowerCase()); if (c) return [{ kind: 'combatant', id: c.id }]; }
  if (t === 'ship' && state.ship) return [{ kind: 'ship' }];
  return [];
}
function placeNewLocation(state, parentKey, name) {
  const p = state.locations[parentKey] || state.locations[state.world.location] || { x: 455, y: 360 };
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const ang = (h % 360) * Math.PI / 180, r = 25 + (h % 40);
  return { x: clamp(Math.round(p.x + Math.cos(ang) * r), 30, 970), y: clamp(Math.round(p.y + Math.sin(ang) * r), 30, 670) };
}
export function advanceTime(state, hours = 0, minutes = 0) {
  const w = state.world; let total = w.hour * 60 + (w.minute || 0) + Math.round(hours * 60) + Math.round(minutes);
  while (total >= 1440) { total -= 1440; w.day++; }
  w.hour = Math.floor(total / 60); w.minute = total % 60;
}
export function awardXp(state, pid, amount, reason, events) {
  const ch = state.characters[pid]; if (!ch || ch.dead) return;
  ch.xp += amount; events.push({ kind: 'system', icon: '⭐', text: `${ch.name} gains ${amount} XP${reason ? ' (' + clip(reason, 60) + ')' : ''}.` });
  if (state.settings.leveling === 'xp') { const target = levelForXp(ch.xp); const pending = target - ch.level; if (pending > (ch.levelUpPending || 0)) { ch.levelUpPending = pending; events.push({ kind: 'system', icon: '🎉', text: `${ch.name} can advance to level ${ch.level + 1}! Open the level-up screen.`, big: true, levelUp: pid }); } }
}
export function addItemTo(state, target, item) {
  const list = target === 'party' ? state.partyInventory : state.characters[target]?.inventory; if (!list) return null;
  const info = itemInfo(item);
  if (item.key && info.kind === 'gear' && !item.custom && !item.unidentified) { const ex = list.find(i => i.key === item.key && !i.custom); if (ex) { ex.qty += item.qty; return ex; } }
  list.push(item); return item;
}

export function applyMutations(state, muts, { rng, actor } = {}) {
  const events = []; const flags = { memories: [], combatStarted: false, combatEnded: false, rest: null, levelUps: [], errors: [] };
  if (!Array.isArray(muts)) return { events, flags };
  for (const m of muts.slice(0, 40)) {
    try { applyOne(state, m, rng, events, flags, actor); } catch (e) { flags.errors.push(`${m?.op}: ${e.message}`); }
  }
  events.push(...settleDiseases(state, rng));
  return { events, flags };
}

function applyOne(state, m, rng, events, flags, actor) {
  if (!m || typeof m !== 'object') return;
  const nm = pid => state.characters[pid]?.name || pid;
  switch (m.op) {
    case 'damage': {
      const amt = clamp(amountOf(m, rng), 0, 500); const type = String(m.type || 'bludgeoning').toLowerCase();
      for (const t of targetsOf(state, m.target)) {
        if (t.kind === 'pc') {
          if (state.combat?.combatants[t.id]) { const r = damageCombatant(state, state.combat.combatants[t.id], amt, type, rng, {}); events.push({ kind: 'system', icon: '🩸', text: `${nm(t.id)} takes ${r.dealt} ${type} damage${m.reason ? ' — ' + clip(m.reason, 80) : ''}. ${r.notes.join('; ')}`, dmg: { target: t.id, amount: r.dealt } }); }
          else { const r = applyDamageToCharacter(state.characters[t.id], amt, type, { rng }); events.push({ kind: 'system', icon: '🩸', text: `${nm(t.id)} takes ${r.dealt} ${type} damage${m.reason ? ' — ' + clip(m.reason, 80) : ''}. ${r.events.join('; ')}`, dmg: { target: t.id, amount: r.dealt } }); }
        } else if (t.kind === 'combatant') { const c = state.combat.combatants[t.id]; const r = damageCombatant(state, c, amt, type, rng, { magical: true }); events.push({ kind: 'combat', text: `${c.name} takes ${r.dealt} ${type} damage. ${r.notes.join('; ')}`, dmg: { target: t.id, amount: r.dealt } }); }
        else if (t.kind === 'companion') { const c = state.companions.find(x => x.id === t.id); c.hp = Math.max(0, c.hp - amt); events.push({ kind: 'system', icon: '🩸', text: `${c.name} takes ${amt} damage.` }); }
        else if (t.kind === 'ship') { state.ship.hp = Math.max(0, state.ship.hp - amt); events.push({ kind: 'system', icon: '⚓', text: `The ${state.ship.name} takes ${amt} hull damage (${state.ship.hp}/${state.ship.maxHp}).` }); }
      }
      if (state.combat) { const end = checkCombatEnd(state); if (end) { events.push(...end); flags.combatEnded = true; } }
      break;
    }
    case 'heal': {
      const amt = clamp(amountOf(m, rng), 0, 500);
      for (const t of targetsOf(state, m.target)) {
        if (t.kind === 'pc') { const h = healCharacter(state.characters[t.id], amt); if (!state.combat && state.characters[t.id].hp.cur > 0) state.characters[t.id].conditions = state.characters[t.id].conditions.filter(c => c !== 'prone' && c !== 'unconscious'); if (h || amt) events.push({ kind: 'system', icon: '💚', text: `${nm(t.id)} regains ${h} HP.`, heal: { target: t.id, amount: h } }); }
        else if (t.kind === 'combatant') { const c = state.combat.combatants[t.id]; c.hp = Math.min(c.maxHp, c.hp + amt); }
        else if (t.kind === 'companion') { const c = state.companions.find(x => x.id === t.id); c.hp = Math.min(c.maxHp, c.hp + amt); events.push({ kind: 'system', icon: '💚', text: `${c.name} regains ${amt} HP.` }); }
        else if (t.kind === 'ship') { state.ship.hp = Math.min(state.ship.maxHp, state.ship.hp + amt); events.push({ kind: 'system', icon: '⚓', text: `The ${state.ship.name} is repaired (${state.ship.hp}/${state.ship.maxHp}).` }); }
      }
      break;
    }
    case 'temp_hp': { const amt = clamp(amountOf(m, rng), 0, 100); for (const t of targetsOf(state, m.target)) if (t.kind === 'pc') { const ch = state.characters[t.id]; ch.hp.temp = Math.max(ch.hp.temp, amt); events.push({ kind: 'system', icon: '🛡️', text: `${ch.name} gains ${amt} temporary HP.` }); } break; }
    case 'condition': {
      for (const t of targetsOf(state, m.target)) {
        const arr = t.kind === 'pc' ? (state.characters[t.id].conditions ||= []) : t.kind === 'combatant' ? (state.combat.combatants[t.id].kind === 'pc' ? state.characters[t.id].conditions : (state.combat.combatants[t.id].conditions ||= [])) : null; if (!arr) continue;
        const name = t.kind === 'pc' ? nm(t.id) : state.combat?.combatants[t.id]?.name || t.id;
        if (m.add && CONDITIONS[m.add] && m.add !== 'exhaustion' && !arr.includes(m.add)) { arr.push(m.add); events.push({ kind: 'system', icon: '⚠️', text: `${name} is now ${m.add}.` }); }
        if (m.remove && arr.includes(m.remove)) { arr.splice(arr.indexOf(m.remove), 1); events.push({ kind: 'system', icon: '✨', text: `${name} is no longer ${m.remove}.` }); }
      }
      break;
    }
    case 'exhaustion': { for (const t of targetsOf(state, m.target)) if (t.kind === 'pc') { const ch = state.characters[t.id];
      const why = String(m.reason || m.note || m.text || ''); const mech = raceMech(ch);
      if ((mech.noEat && /starv|hunger|food/i.test(why)) || (mech.noDrink && /thirst|dehydrat|water/i.test(why)) || (mech.noSleep && /sleep|rest|tired|fatigue from no/i.test(why)) || (mech.noBreathe && /suffocat|drown|air|breath/i.test(why))) { events.push({ kind: 'system', icon: '🪆', text: `${ch.name} is unaffected — they don't need to eat, drink, breathe or sleep.` }); flags.errors.push('racial immunity blocked exhaustion'); continue; } ch.exhaustion = clamp((ch.exhaustion || 0) + Math.round(num(m.amount, 1)), 0, 6); if (ch.exhaustion >= 6) ch.dead = true; events.push({ kind: 'system', icon: '😮‍💨', text: `${ch.name}'s exhaustion is now level ${ch.exhaustion}.` }); } break; }
    case 'give_item': {
      const qty = clamp(Math.round(num(m.qty, 1)), 1, 99);
      const targets = m.target === 'party' ? ['party'] : targetsOf(state, m.target || 'p1').filter(t => t.kind === 'pc').map(t => t.id).slice(0, m.target === 'both' ? 2 : 1);
      for (const tgt of targets) {
        let item;
        if (m.key && ITEMS[m.key] && !m.magic) item = makeItem(m.key, qty * (ITEMS[m.key].qtyPer || 1));
        else {
          const mg = m.magic && typeof m.magic === 'object' ? m.magic : {};
          const base = m.key && ITEMS[m.key] ? m.key : (mg.base && ITEMS[mg.base] ? mg.base : null);
          const custom = {};
          if (!base) { custom.kind = ['weapon', 'armor', 'gear'].includes(mg.kind) ? mg.kind : 'gear'; if (custom.kind === 'weapon') { custom.dmg = isDiceExpr(mg.dmg) ? mg.dmg : '1d6'; custom.type = mg.type || 'slashing'; custom.cat = 'simple'; custom.props = String(mg.props || '').replace(/[^flht2vrad]/g, ''); } if (custom.kind === 'armor') { custom.type = ['light', 'medium', 'heavy', 'shield'].includes(mg.armorType) ? mg.armorType : 'light'; custom.ac = clamp(num(mg.ac, 11), 1, 20); custom.dexMax = custom.type === 'medium' ? 2 : custom.type === 'heavy' ? 0 : null; } }
          if (mg.heal && isDiceExpr(mg.heal)) { custom.consumable = true; custom.use = { heal: mg.heal }; }
          if (mg.acBonus) custom.acBonus = clamp(num(mg.acBonus), 0, 3);
          if (mg.saveBonus) custom.saveBonus = clamp(num(mg.saveBonus), 0, 3);
          if (Array.isArray(mg.resist)) custom.resist = mg.resist.slice(0, 3).map(String);
          if (mg.attunement) custom.attunement = true;
          item = { id: uid('it'), key: base, name: clip(m.name || (base ? ITEMS[base].name : 'Curious Object'), 60), qty, equipped: false, attuned: false, desc: clip(m.desc || mg.desc || '', 400), custom: Object.keys(custom).length ? custom : undefined, bonus: clamp(num(mg.bonus), 0, 3) || undefined, magic: !!(mg.bonus || mg.acBonus || mg.attunement || mg.magic || mg.rarity), rarity: mg.rarity, quest: !!mg.quest, cost: num(mg.value || mg.cost, 0) };
          if (mg.unidentified) { item.trueData = { name: item.name, desc: item.desc }; item.name = clip(mg.unidentifiedName || 'Unidentified ' + (custom.kind || 'object'), 60); item.desc = clip(mg.unidentifiedDesc || 'Its true nature is unknown. Examine it or use Identify.', 200); item.unidentified = true; }
        }
        if (item.quest || item.magic) { const all = [...state.partyInventory, ...pcIds(state).flatMap(p => state.characters[p].inventory)]; if (all.some(i => (i.name === item.name || i.trueData?.name === item.name) && (i.quest || i.magic) && item.qty === 1)) { flags.errors.push('duplicate unique item blocked: ' + item.name); continue; } }
        addItemTo(state, tgt, item);
        events.push({ kind: 'system', icon: '🎁', text: `${tgt === 'party' ? 'The party' : nm(tgt)} receives ${qty > 1 ? qty + '× ' : ''}${item.name || itemInfo(item).name}.`, item: { name: item.name || itemInfo(item).name, rarity: item.rarity } });
      }
      break;
    }
    case 'remove_item': {
      const tgt = m.target === 'party' ? 'party' : (targetsOf(state, m.target || 'p1').find(t => t.kind === 'pc')?.id);
      const list = tgt === 'party' ? state.partyInventory : state.characters[tgt]?.inventory; if (!list) break;
      const q = String(m.id || m.key || m.name || '').toLowerCase();
      const it = list.find(i => i.id === m.id) || list.find(i => i.key === q) || list.find(i => (i.name || itemInfo(i).name).toLowerCase() === q) || list.find(i => (i.name || itemInfo(i).name).toLowerCase().includes(q));
      if (!it) { flags.errors.push('item not found: ' + q); break; }
      const qty = clamp(Math.round(num(m.qty, it.qty)), 1, it.qty); it.qty -= qty; if (it.qty <= 0) list.splice(list.indexOf(it), 1);
      events.push({ kind: 'system', icon: '📦', text: `${tgt === 'party' ? 'Party' : nm(tgt)} loses ${qty > 1 ? qty + '× ' : ''}${it.name || itemInfo(it).name}.` });
      break;
    }
    case 'identify_item': {
      for (const list of [state.partyInventory, ...pcIds(state).map(p => state.characters[p].inventory)]) { const it = list.find(i => i.id === m.id || (m.name && i.name === m.name)); if (it?.unidentified) { Object.assign(it, it.trueData); delete it.trueData; it.unidentified = false; events.push({ kind: 'system', icon: '🔍', text: `Identified: ${it.name}. ${clip(it.desc, 120)}` }); } }
      break;
    }
    case 'currency': {
      const targets = m.target === 'party' ? ['party'] : targetsOf(state, m.target || 'p1').filter(t => t.kind === 'pc').map(t => t.id);
      for (const tgt of targets) {
        const purse = tgt === 'party' ? state.partyCurrency : state.characters[tgt].currency; const parts = [];
        for (const c of ['pp', 'gp', 'sp', 'cp']) { const v = clamp(Math.round(num(m[c])), -100000, 100000); if (!v) continue; if (v > 0) purse[c] = (purse[c] || 0) + v; else if (!spendGp(purse, -v * { pp: 10, gp: 1, sp: 0.1, cp: 0.01 }[c])) { flags.errors.push('not enough money'); continue; } parts.push(`${v > 0 ? '+' : ''}${v} ${c}`); }
        if (parts.length) events.push({ kind: 'system', icon: '🪙', text: `${tgt === 'party' ? 'Party funds' : nm(tgt)}: ${parts.join(', ')}.` });
      }
      break;
    }
    case 'xp': { const amt = clamp(Math.round(num(m.amount)), 0, 20000); for (const t of targetsOf(state, m.target || 'both')) if (t.kind === 'pc') awardXp(state, t.id, amt, m.reason, events); break; }
    case 'level_up': { for (const t of targetsOf(state, m.target || 'both')) if (t.kind === 'pc') { const ch = state.characters[t.id]; if (ch.level + (ch.levelUpPending || 0) < 20) { ch.levelUpPending = (ch.levelUpPending || 0) + 1; events.push({ kind: 'system', icon: '🎉', text: `${ch.name} reaches a milestone and can advance to level ${ch.level + ch.levelUpPending}!`, big: true, levelUp: t.id }); } } break; }
    case 'inspiration': { for (const t of targetsOf(state, m.target)) if (t.kind === 'pc') { state.characters[t.id].inspiration = true; events.push({ kind: 'system', icon: '🌟', text: `${nm(t.id)} gains Inspiration${m.reason ? ' — ' + clip(m.reason, 60) : ''}!` }); } break; }
    case 'quest': {
      const id = slug(m.id || m.title); let q = state.quests.find(x => x.id === id || (m.title && x.title.toLowerCase() === String(m.title).toLowerCase()));
      if (!q) { q = { id, title: clip(m.title || id, 80), status: 'active', objectives: [], notes: [], giver: m.giver ? clip(m.giver, 40) : undefined, created: Date.now() }; state.quests.push(q); events.push({ kind: 'system', icon: '📜', text: `New quest: ${q.title}`, quest: true, big: true }); }
      if (m.objective) { const o = clip(m.objective, 160); if (!q.objectives.some(x => x.text === o)) q.objectives.push({ text: o, done: false }); }
      if (m.done) { const ob = q.objectives.find(x => x.text.toLowerCase().includes(String(m.done).toLowerCase().slice(0, 30))); if (ob) ob.done = true; }
      if (m.note) q.notes.push(clip(m.note, 200));
      if (m.status && ['active', 'completed', 'failed'].includes(m.status) && m.status !== q.status) { q.status = m.status; events.push({ kind: 'system', icon: m.status === 'completed' ? '✅' : '❌', text: `Quest ${m.status}: ${q.title}`, quest: true, big: true }); }
      q.updated = Date.now();
      break;
    }
    case 'clue': { const title = clip(m.title || 'Clue', 80); if (!state.clues.some(c => c.title === title)) { state.clues.push({ id: uid('cl'), title, text: clip(m.text || m.desc || '', 400), ts: Date.now(), day: state.world.day }); events.push({ kind: 'system', icon: '🔎', text: `Clue discovered: ${title}`, quest: true }); } break; }
    case 'npc': {
      const id = slug(m.id || m.name); const n = state.npcs[id] || (state.npcs[id] = { name: clip(m.name || id, 50), notes: [], firstMet: state.world.day, status: 'alive' });
      if (n.status === 'dead' && m.status && m.status !== 'dead' && !m.reason) { flags.errors.push('cannot revive dead NPC without reason'); break; }
      for (const f of ['role', 'attitude', 'status', 'location']) if (m[f]) n[f] = clip(m[f], 80);
      if (m.name) n.name = clip(m.name, 50);
      if (m.note) { n.notes.push(clip(m.note, 160)); n.notes = n.notes.slice(-12); }
      n.lastSeen = Date.now(); n.met = true;
      break;
    }
    case 'location': {
      let k = m.key && state.locations[m.key] ? m.key : slug(m.key || m.name);
      let l = state.locations[k];
      if (!l) { const pos = placeNewLocation(state, m.parent, m.name || k); l = state.locations[k] = { name: clip(m.name || k, 50), type: clip(m.type || m.kind || 'poi', 20), x: pos.x, y: pos.y, desc: clip(m.desc || '', 200), discovered: false, visited: false, notes: [], parent: m.parent }; }
      const was = l.discovered; if (m.discovered !== false) l.discovered = true;
      if (m.desc) l.desc = clip(m.desc, 200); if (m.note) l.notes.push(clip(m.note, 160));
      if (!was && l.discovered) events.push({ kind: 'system', icon: '🗺️', text: `New location on your map: ${l.name}`, quest: true });
      break;
    }
    case 'move_party': {
      const q = String(m.location || m.key || m.name || ''); let k = state.locations[q] ? q : Object.keys(state.locations).find(x => state.locations[x].name.toLowerCase() === q.toLowerCase());
      if (!k) { k = slug(q); const pos = placeNewLocation(state, state.world.location, q); state.locations[k] = { name: clip(m.name || q, 50), type: 'poi', x: pos.x, y: pos.y, desc: '', discovered: true, visited: true, notes: [] }; }
      const l = state.locations[k]; l.discovered = true; l.visited = true; state.world.location = k; state.world.locationName = clip(m.name || l.name, 60);
      if (m.scene) state.world.scene = m.scene;
      events.push({ kind: 'system', icon: '🧭', text: `Location: ${state.world.locationName}`, quiet: true });
      break;
    }
    case 'time': {
      const hrs = clamp(num(m.hours), 0, 24 * 30), mins = clamp(num(m.minutes), 0, 600);
      const dayBefore = state.world.day; advanceTime(state, hrs, mins); if (m.weather) state.world.weather = clip(m.weather, 80);
      events.push(...onDaysPassed(state, state.world.day - dayBefore, rng));
      if (state.environment?.underwater && !state.combat) for (const pid of pcIds(state)) events.push(...breathTick(state, state.characters[pid], Math.round((hrs * 60 + mins) * 10)).map(e => ({ ...e, kind: 'system' })));
      break;
    }
    case 'remember': { const text = clip(m.text || m.note || m.desc, 300); if (text) flags.memories.push({ text, tags: clip(m.tags || '', 120), importance: clamp(num(m.importance, 1), 1, 3) }); break; }
    case 'secret': { const text = clip(m.text, 400); if (text) state.secrets.push({ id: slug(m.id) || uid('s'), text, revealed: false }); break; }
    case 'reveal_secret': { const s = state.secrets.find(x => x.id === m.id || x.id === slug(m.id)); if (s) { s.revealed = true; } break; }
    case 'start_combat': {
      if (state.combat) { flags.errors.push('combat already active'); break; }
      const enemies = (Array.isArray(m.enemies) ? m.enemies : []).filter(e => e && (MONSTERS[e.monster] || e.name)).slice(0, 8);
      if (!enemies.length) { flags.errors.push('no valid enemies'); break; }
      events.push(...startCombat(state, { enemies, scene: m.scene || state.world.scene, surprise: !!m.surprise }, rng));
      flags.combatStarted = true; break;
    }
    case 'add_enemies': { if (state.combat) events.push(...addEnemies(state, (m.enemies || []).filter(e => e && (MONSTERS[e.monster] || e.name)), rng)); break; }
    case 'end_combat': {
      if (!state.combat) break; const cb = state.combat;
      const all = Object.values(cb.combatants); const defeated = all.filter(c => c.kind === 'enemy' && (c.dead || c.hp <= 0));
      cb.phase = 'ended'; cb.result = { victory: true, defeated: defeated.map(c => c.name), fled: all.filter(c => c.kind === 'enemy' && !c.dead).map(c => c.name), xpTotal: defeated.reduce((a, c) => a + c.xp, 0) + Math.floor(all.filter(c => c.kind === 'enemy' && !c.dead).reduce((a, c) => a + c.xp, 0) / 2), rounds: cb.round, reason: clip(m.reason || '', 100) };
      events.push({ kind: 'combat', text: `⚔️ The fight is over${m.reason ? ': ' + clip(m.reason, 100) : ''}.`, big: true, combatEnd: true });
      flags.combatEnded = true; break;
    }
    case 'enemy_flee': { const c = state.combat?.combatants[m.id || m.target]; if (c && c.kind === 'enemy') { c.fled = true; events.push({ kind: 'combat', text: `${c.name} flees!` }); const end = checkCombatEnd(state); if (end) { events.push(...end); flags.combatEnded = true; } } break; }
    case 'combat_cost': { const T = state.combat?.turn; const who = m.target || actor; if (T && T.id === who) { const a = m.action || 'action'; if (a === 'action') { T.actionUsed = true; T.attacksLeft = 0; } else if (a === 'bonus') T.bonusUsed = true; else if (a === 'reaction') state.combat.combatants[who].reactionUsed = true; else if (a === 'movement') T.moveLeft = 0; } break; }
    case 'companion': {
      const action = m.action || 'join'; const id = 'c_' + slug(m.id || m.name);
      let c = state.companions.find(x => x.id === id || x.name === m.name);
      if (action === 'join' && !c) {
        const mon = MONSTERS[m.monster] || MONSTERS.guard; const hp = clamp(Math.round(num(m.hp, rollExpr(mon.hp, rng).total)), 1, 300);
        c = { id, name: clip(m.name || mon.name, 40), monster: MONSTERS[m.monster] ? m.monster : 'guard', hp, maxHp: hp, ac: clamp(num(m.ac, mon.ac), 5, 25), active: true, note: clip(m.note || '', 120) };
        state.companions.push(c); events.push({ kind: 'system', icon: '🤝', text: `${c.name} joins the party as a companion!`, big: true });
      } else if (c) {
        if (action === 'leave') { c.active = false; events.push({ kind: 'system', icon: '👋', text: `${c.name} leaves the party.` }); }
        else if (action === 'join') { c.active = true; events.push({ kind: 'system', icon: '🤝', text: `${c.name} rejoins the party.` }); }
        if (m.note) c.note = clip(m.note, 120); if (m.hp != null) c.hp = clamp(Math.round(num(m.hp)), 0, c.maxHp);
      }
      break;
    }
    case 'ship': { events.push(...shipOp(state, m, rng)); break; }
    case 'shop': {
      const items = (Array.isArray(m.items) ? m.items : []).slice(0, 24).map(x => { const def = ITEMS[x.key]; return def ? { id: uid('sh'), key: x.key, name: def.name, price: clamp(num(x.price, def.cost), 0, 100000), desc: def.desc || '' } : x.name ? { id: uid('sh'), name: clip(x.name, 50), price: clamp(num(x.price, 10), 0, 100000), desc: clip(x.desc || '', 200), magic: x.magic } : null; }).filter(Boolean);
      state.shop = { name: clip(m.name || 'Merchant', 50), items, buyRate: 0.5 }; events.push({ kind: 'system', icon: '🛒', text: `${state.shop.name} is open for business. Check your Inventory → Shop.` });
      break;
    }
    case 'close_shop': state.shop = null; break;
    case 'rest': {
      const kind = m.kind === 'long' ? 'long' : 'short';
      if (state.combat) { flags.errors.push('cannot rest in combat'); break; }
      const pre = beforeRest(state, kind, rng); events.push(...pre.events);
      if (pre.blocked) { advanceTime(state, kind === 'long' ? 8 : 1); flags.rest = 'none'; break; }
      for (const pid of pcIds(state)) { const ch = state.characters[pid]; if (kind === 'long') longRest(ch); else shortRest(ch); }
      { const dayBefore = state.world.day; advanceTime(state, kind === 'long' ? 8 : 1); events.push(...onDaysPassed(state, state.world.day - dayBefore, rng)); }
      if (kind === 'long') events.push(...afterLongRest(state, rng));
      state.restState = kind === 'short' ? { kind, until: Date.now() + 20 * 60 * 1000 } : null;
      state.shop = null;
      events.push({ kind: 'system', icon: kind === 'long' ? '🌙' : '☕', text: kind === 'long' ? 'Long rest complete: HP, spell slots and abilities restored.' : 'Short rest: spend Hit Dice from your character sheet to heal. Short-rest abilities recharged.', big: true });
      flags.rest = kind; break;
    }
    case 'chapter': { if (m.name || m.title) { state.world.chapter = clip(m.name || m.title, 80); events.push({ kind: 'system', icon: '📖', text: `Chapter: ${state.world.chapter}`, big: true }); } break; }
    case 'environment': { if (typeof m.underwater === 'boolean') { const was = state.environment.underwater; state.environment.underwater = m.underwater; if (was !== m.underwater) for (const pid of pcIds(state)) resetBreath(state.characters[pid]); events.push({ kind: 'system', icon: m.underwater ? '🌊' : '🌤️', text: m.underwater ? 'You are now underwater: melee weapons other than daggers, javelins, shortswords, spears and tridents have disadvantage; hold your breath (1 + CON mod minutes).' : 'You surface into open air.' }); } if (m.region !== undefined) events.push(...setRegion(state, m.region)); if (m.light) state.environment.light = clip(m.light, 12); break; }
    case 'party_split': state.world.partySplit = !!m.value; break;
    case 'spend_slot': { const ch = state.characters[m.target]; if (ch) { const l = spendSlot(ch, clamp(num(m.level, 1), 1, 9)); if (l) events.push({ kind: 'system', icon: '✨', text: `${ch.name} expends a level ${l} spell slot.`, quiet: true }); } break; }
    case 'use_resource': { const ch = state.characters[m.target]; if (ch && m.key) useResource(ch, m.key, clamp(num(m.amount, 1), 1, 50)); break; }
    case 'disease': { const ch = state.characters[m.target]; if (!ch) break; const d = slug(m.key || m.name || 'bluerot'); if (m.kind === 'cure') { if (cureDisease(ch, d)) events.push({ kind: 'system', icon: '💚', text: `${ch.name} is cured of ${d}.` }); } else if (!(ch.diseases || []).includes(d)) { ch.diseases = [...(ch.diseases || []), d]; events.push({ kind: 'system', icon: '🤢', text: `${ch.name} has contracted ${d}.` }); } break; }
    default: flags.errors.push('unknown op ' + m.op);
  }
}
