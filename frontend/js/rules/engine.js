// Deterministic D&D 5e rules engine shared by server (authoritative) and client (previews).
// All randomness flows through an injected rng(n) -> integer in [1, n].
import { ABILITIES, SKILLS, RACES, CLASSES, BACKGROUNDS, FULL_SLOTS, PACT_SLOTS, XP_LEVELS, XP_THRESHOLDS, ASI_LEVELS, STANDARD_ARRAY, POINT_BUY_COST, POINT_BUY_BUDGET, DRAGON_ANCESTRIES, FIGHTING_STYLES, FIGHTING_STYLE_OPTIONS, INVOCATIONS, INVOCATIONS_KNOWN, METAMAGIC, LANGUAGES, CONDITIONS, FEATS } from './data.js';
import { MANEUVERS, ARTISAN_TOOLS, sizeRank } from './expansions.js';
import { allowed, optionOn, SOURCES } from './sources.js';
import { validateBackgroundChoices, backgroundEquipment } from './saltmarsh.js';
import { ITEMS, WEAPONS, ARMOR, PACKS, STARTING_EQUIPMENT } from './items.js';
import { SPELLS, spellsForClass } from './spells.js';

export const mod = s => Math.floor((s - 10) / 2);
export const fmtMod = n => (n >= 0 ? '+' : '') + n;
export const profBonus = lvl => 2 + Math.floor((Math.max(1, lvl) - 1) / 4);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function levelForXp(xp) { let l = 1; for (let i = 0; i < XP_LEVELS.length; i++) if (xp >= XP_LEVELS[i]) l = i + 1; return Math.min(20, l); }
let _uid = 0;
export function uid(prefix = 'i') { _uid = (_uid + 1) % 1e6; return prefix + Date.now().toString(36) + _uid.toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

// ------------------------------------------------------------ Dice
export function mathRng(n) { return 1 + Math.floor(Math.random() * n); }
const DICE_RE = /([+-])?\s*(?:(\d*)d(\d+)|(\d+))/gi;
export function parseDice(expr) {
  const terms = []; let bonus = 0; const s = String(expr ?? '0').replace(/\s+/g, '');
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/i.test(s)) throw new Error('Bad dice expression: ' + expr);
  for (const m of s.matchAll(DICE_RE)) {
    const sign = m[1] === '-' ? -1 : 1;
    if (m[3]) terms.push({ n: Math.min(100, parseInt(m[2] || '1', 10)), d: Math.min(1000, parseInt(m[3], 10)), sign });
    else bonus += sign * parseInt(m[4], 10);
  }
  return { terms, bonus };
}
export function isDiceExpr(expr) { try { parseDice(expr); return true; } catch { return false; } }
export function rollExpr(expr, rng, opts = {}) {
  const { terms, bonus } = parseDice(expr);
  const dice = []; let total = bonus;
  for (const t of terms) {
    const count = t.n * (opts.crit ? 2 : 1);
    for (let i = 0; i < count; i++) {
      let v = rng(t.d);
      if (opts.gwf && v <= 2) v = rng(t.d);
      if (opts.max) v = t.d;
      dice.push({ sides: t.d, value: v, sign: t.sign });
      total += t.sign * v;
    }
  }
  if (opts.extraDice) for (const ed of opts.extraDice) { const r = rollExpr(ed, rng, { crit: opts.crit }); dice.push(...r.dice); total += r.total; }
  return { expr: String(expr), total: opts.allowNegative ? total : Math.max(0, total), dice, bonus };
}
export function averageExpr(expr) { const { terms, bonus } = parseDice(expr); return Math.floor(terms.reduce((a, t) => a + t.sign * t.n * (t.d + 1) / 2, bonus)); }
export function maxExpr(expr) { const { terms, bonus } = parseDice(expr); return terms.reduce((a, t) => a + t.sign * t.n * t.d, bonus); }

// d20 roll with advantage/disadvantage, halfling luck and reliable talent.
export function rollD20(rng, { adv = false, dis = false, lucky = false, reliable = false } = {}) {
  const one = () => { let v = rng(20); let rerolled = false; if (lucky && v === 1) { v = rng(20); rerolled = true; } return { v, rerolled }; };
  const a = one(); let rolls = [a.v]; let kept = a.v; let notes = a.rerolled ? ['Lucky reroll'] : [];
  const mode = adv && !dis ? 'adv' : dis && !adv ? 'dis' : 'normal';
  if (mode !== 'normal') { const b = one(); rolls.push(b.v); if (b.rerolled) notes.push('Lucky reroll'); kept = mode === 'adv' ? Math.max(a.v, b.v) : Math.min(a.v, b.v); }
  const natural = kept;
  if (reliable && kept < 10) { kept = 10; notes.push('Reliable Talent'); }
  return { rolls, kept, natural, mode, notes };
}

// ------------------------------------------------------------ Character derivation
export function itemInfo(it) {
  if (!it) return null;
  const def = it.key ? ITEMS[it.key] : null;
  const base = def ? { ...def } : { name: it.name || 'Item', kind: it.kind || 'gear', cost: 0 };
  return { ...base, ...(it.custom || {}), name: it.name || base.name, desc: it.desc || base.desc || '', bonus: it.bonus || 0, magic: !!(it.magic || base.magic || it.bonus), rarity: it.rarity || base.rarity || (it.bonus ? 'uncommon' : 'common') };
}
export function hasProp(w, p) { return (w.props || '').includes(p); }

export function finalAbilities(ch) {
  const out = {}; const race = RACES[ch.race] || {}; const sub = race.subraces?.[ch.subrace] || {};
  for (const a of ABILITIES) {
    let v = ch.base?.[a] ?? 10;
    if (ch.customOrigin?.asi) v += ch.customOrigin.asi[a] || 0;
    else { v += (race.asi?.[a] || 0) + (sub.asi?.[a] || 0); if (race.asiChoice && (ch.raceAsiChoice || []).includes(a)) v += 1; }
    for (const inc of ch.asi || []) v += inc?.[a] || 0;
    for (const it of ch.inventory || []) { const info = itemInfo(it); if (info.setAbility?.[a] && (it.attuned || !info.attunement) && it.equipped) v = Math.max(v, info.setAbility[a]); }
    const loss = ch.abilityLoss?.[a] || 0; if (loss) v = Math.max(3, v - loss); // disease drain (bluerot)
    out[a] = clamp(v, 1, ch.uncapped ? 30 : 20);
  }
  return out;
}

// The racial ability bonuses a character's race grants, as a sorted list of values (e.g. [2, 1]). Used by Customizing Your Origin.
export function raceAsiValues(ch) {
  const race = RACES[ch.race] || {}; const sub = race.subraces?.[ch.subrace] || {}; const vals = [];
  for (const a of ABILITIES) { const v = (race.asi?.[a] || 0) + (sub.asi?.[a] || 0); if (v) vals.push(v); }
  for (let i = 0; i < (race.asiChoice || 0); i++) vals.push(1);
  return vals.sort((x, y) => y - x);
}
export function raceSkills(ch) { const race = RACES[ch.race] || {}; return (race.skills || []).map(s => ch.customOrigin?.skillSwap?.[s] || s); }
export function raceMech(ch) { return RACES[ch.race]?.mech || { creatureType: 'humanoid' }; }
export function sizeOf(ch) { return RACES[ch.race]?.size || 'Medium'; }
// Advantage on a saving throw from racial traits. ctx: {cond, dmgType, reason}
export function racialSaveAdvantage(ch, { cond, dmgType, reason = '' } = {}) {
  const adv = raceMech(ch).saveAdvVs || [];
  if (cond && adv.includes(cond)) return true;
  if (adv.includes('poison') && (dmgType === 'poison' || /poison/i.test(reason))) return true;
  if (adv.includes('poisoned') && /poisoned|poison/i.test(reason) && !dmgType) return true;
  return false;
}
// Rounds a character can hold their breath (PHB: 1 + CON mod minutes, min 30 seconds). Infinity if they don't breathe.
export function itemGrants(ch) { const g = { swim: 0, darkvision: 0, waterBreathing: false }; for (const it of ch.inventory || []) { const info = itemInfo(it); if (!info.grants || (info.attunement ? !it.attuned : !it.equipped)) continue; g.swim = Math.max(g.swim, info.grants.swim || 0); g.darkvision = Math.max(g.darkvision, info.grants.darkvision || 0); if (info.grants.waterBreathing) g.waterBreathing = true; } return g; }
export function breathRounds(ch) { if (raceMech(ch).noBreathe || hasEffect(ch, 'water_breathing') || itemGrants(ch).waterBreathing || (ch.diseases || []).includes('bluerot')) return Infinity; return Math.max(5, (1 + mod(finalAbilities(ch).con)) * 10); }
export function suffocationRounds(ch) { return Math.max(1, mod(finalAbilities(ch).con)); }

// ---- Battle Master / superiority dice
export function superiority(ch) {
  const L = ch.level || 1; const bm = ch.cls === 'fighter' && ch.subclass === 'battle_master' && L >= 3;
  let count = bm ? (L >= 15 ? 6 : L >= 7 ? 5 : 4) : 0; const die = bm ? (L >= 18 ? 'd12' : L >= 10 ? 'd10' : 'd8') : 'd6';
  if ((ch.feats || []).includes('martial_adept')) count += 1;
  if ((ch.fightingStyles || []).includes('superior_technique')) count += 1;
  return { count, die };
}
export function maneuversKnownCount(ch) {
  const L = ch.level || 1; const bm = ch.cls === 'fighter' && ch.subclass === 'battle_master' && L >= 3;
  let n = bm ? (L >= 15 ? 9 : L >= 10 ? 7 : L >= 7 ? 5 : 3) : 0;
  if ((ch.feats || []).includes('martial_adept')) n += 2;
  if ((ch.fightingStyles || []).includes('superior_technique')) n += 1;
  return n;
}
export function maneuverDC(ch, ab = finalAbilities(ch)) { return 8 + profBonus(ch.level) + Math.max(mod(ab.str), mod(ab.dex)); }
export function knowsManeuver(ch, k) { return (ch.maneuvers || []).includes(k) && superiority(ch).count > 0; }
export function diceLeft(ch) { const s = superiority(ch); return Math.max(0, s.count - (ch.resources?.superiority_dice || 0)); }
export function spendSuperiority(ch, rng) { if (diceLeft(ch) <= 0) return null; ch.resources.superiority_dice = (ch.resources.superiority_dice || 0) + 1; const die = superiority(ch).die; return { die, value: rollExpr('1' + die, rng).total }; }

export function isProficientWeapon(ch, key, w) {
  const cls = CLASSES[ch.cls]; const race = RACES[ch.race] || {}; const sub = race.subraces?.[ch.subrace] || {};
  const list = [...(cls?.weapons || []), ...(race.weaponProfs || []), ...(sub.weaponProfs || []), ...(ch.extraWeaponProfs || [])];
  if (!w) return false;
  return list.includes(key) || list.includes(w.cat) || key === 'unarmed' || (key === 'belaying_pin' && list.includes('simple'));
}
export function armorProfs(ch) {
  const cls = CLASSES[ch.cls]; const sub = cls?.subclasses?.[ch.subclass];
  return [...(cls?.armor || []), ...(sub?.armor || [])];
}

export function equipped(ch) {
  const inv = ch.inventory || [];
  const armorIt = inv.find(i => i.equipped && itemInfo(i).kind === 'armor' && itemInfo(i).type !== 'shield');
  const shieldIt = inv.find(i => i.equipped && itemInfo(i).type === 'shield');
  const weapons = inv.filter(i => i.equipped && itemInfo(i).kind === 'weapon');
  return { armorIt, shieldIt, weapons, armor: armorIt ? itemInfo(armorIt) : null, shield: shieldIt ? itemInfo(shieldIt) : null };
}
export function hasEffect(ch, key) { return (ch.effects || []).some(e => e.key === key); }
export function hasCond(ch, c) { return (ch.conditions || []).includes(c); }

export function classFeatures(ch, upTo = ch.level) {
  const cls = CLASSES[ch.cls]; if (!cls) return [];
  return cls.features.filter(f => f[0] <= upTo && (!f[3] || f[3] === ch.subclass)).map(([level, name, desc, sub]) => ({ level, name, desc, sub }));
}
export function hasFeature(ch, name) { return classFeatures(ch).some(f => f.name === name); }

export function spellcasting(ch, ab = finalAbilities(ch)) {
  const cls = CLASSES[ch.cls]; const L = ch.level;
  if (!cls?.caster) return null;
  const abil = cls.castAbility; const m = mod(ab[abil]); const pb = profBonus(L);
  let slots = []; let pact = null;
  if (cls.caster === 'full') slots = FULL_SLOTS[L] || [];
  else if (cls.caster === 'half') slots = L >= 2 ? FULL_SLOTS[Math.ceil(L / 2)] || [] : [];
  else if (cls.caster === 'pact') { const [n, lv] = PACT_SLOTS[L]; pact = { count: n, level: lv }; }
  const idx = Math.min(L, 10) - 1;
  const cantrips = cls.cantrips ? cls.cantrips[idx] : 0;
  const known = cls.spellsKnown ? cls.spellsKnown[L - 1] : null;
  let prepared = null;
  if (cls.prepared) prepared = Math.max(1, m + (cls.caster === 'half' ? Math.floor(L / 2) : L));
  const maxLevel = pact ? pact.level : slots.length;
  return { ability: abil, mod: m, dc: 8 + pb + m, attack: pb + m, slots, pact, cantrips, known, prepared, maxLevel, spellbookSize: cls.spellbook ? 6 + 2 * (L - 1) : 0 };
}
export function domainSpells(ch) {
  const sub = CLASSES[ch.cls]?.subclasses?.[ch.subclass]; const out = [];
  if (sub?.domainSpells) for (const [lvl, list] of Object.entries(sub.domainSpells)) if (ch.level >= +lvl) out.push(...list);
  return out;
}
// Is this leveled spell cast from a racial resource rather than a spell slot?
export function racialSpellResource(ch, spell) { return (RACES[ch.race]?.racialSpells || []).find(r => r.spell === spell) || null; }
export function racialSpells(ch) {
  const race = RACES[ch.race] || {}; const out = [...(race.racialCantrips || [])];
  if (ch.raceCantrip) out.push(ch.raceCantrip);
  return out;
}
// Spells the character can currently cast
export function castableSpells(ch) {
  const sc = spellcasting(ch); const cls = CLASSES[ch.cls];
  const cantrips = [...(ch.spells?.cantrips || []), ...racialSpells(ch)];
  let leveled = [];
  if (sc) {
    if (cls.prepared) leveled = [...(ch.spells?.prepared || []), ...domainSpells(ch)];
    else leveled = [...(ch.spells?.known || [])];
  }
  if (ch.race === 'tiefling' && ch.level >= 3) leveled.push('hellish_rebuke');
  if (ch.race === 'tiefling' && ch.level >= 5) leveled.push('darkness');
  for (const rs of RACES[ch.race]?.racialSpells || []) leveled.push(rs.spell);
  return { cantrips: [...new Set(cantrips)].filter(k => SPELLS[k]), leveled: [...new Set(leveled)].filter(k => SPELLS[k] && SPELLS[k].l > 0) };
}

const titleOf = k => String(k).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
export function resourcesMax(ch, ab = finalAbilities(ch)) {
  const L = ch.level; const r = {}; const c = ch.cls; const sub = ch.subclass;
  const add = (key, name, max, recharge, extra = {}) => { r[key] = { name, max, recharge, ...extra }; };
  if (c === 'barbarian') add('rage', 'Rage', L >= 20 ? 99 : L >= 17 ? 6 : L >= 12 ? 5 : L >= 6 ? 4 : L >= 3 ? 3 : 2, 'long', { bonus: L >= 16 ? 4 : L >= 9 ? 3 : 2 });
  if (c === 'fighter') { add('second_wind', 'Second Wind', 1, 'short'); if (L >= 2) add('action_surge', 'Action Surge', L >= 17 ? 2 : 1, 'short'); if (L >= 9) add('indomitable', 'Indomitable', L >= 17 ? 3 : L >= 13 ? 2 : 1, 'long'); }
  if (c === 'bard') add('bardic_inspiration', 'Bardic Inspiration', Math.max(1, mod(ab.cha)), L >= 5 ? 'short' : 'long', { die: L >= 15 ? 'd12' : L >= 10 ? 'd10' : L >= 5 ? 'd8' : 'd6' });
  if (c === 'cleric' && L >= 2) add('channel_divinity', 'Channel Divinity', L >= 18 ? 3 : L >= 6 ? 2 : 1, 'short');
  if (c === 'paladin') { add('lay_on_hands', 'Lay on Hands (pool)', 5 * L, 'long', { pool: true }); add('divine_sense', 'Divine Sense', 1 + Math.max(0, mod(ab.cha)), 'long'); if (L >= 3) add('channel_divinity', 'Channel Divinity', 1, 'short'); }
  if (c === 'monk' && L >= 2) add('ki', 'Ki Points', L, 'short', { pool: true });
  if (c === 'druid' && L >= 2) { add('wild_shape', 'Wild Shape', 2, 'short'); if (sub === 'land') add('natural_recovery', 'Natural Recovery', 1, 'long'); }
  if (c === 'sorcerer' && L >= 2) add('sorcery_points', 'Sorcery Points', L, 'long', { pool: true });
  if (c === 'wizard') add('arcane_recovery', 'Arcane Recovery', 1, 'long');
  if (c === 'warlock' && sub === 'fiend' && L >= 6) add('dark_luck', "Dark One's Own Luck", 1, 'short');
  if (ch.race === 'dragonborn') add('breath_weapon', 'Breath Weapon', 1, 'short');
  if (ch.race === 'half_orc') add('relentless', 'Relentless Endurance', 1, 'long');
  if (ch.race === 'tiefling' && L >= 3) add('infernal_legacy', 'Infernal Legacy spell', L >= 5 ? 2 : 1, 'long');
  const sd = superiority(ch); if (sd.count) add('superiority_dice', 'Superiority Dice', sd.count, 'short', { die: sd.die });
  for (const rs of RACES[ch.race]?.racialSpells || []) add(rs.resource, rs.resource === 'faerie_glamour' ? 'Faerie Glamour' : titleOf(rs.spell), 1, 'long', { spell: rs.spell, note: rs.note });
  return r;
}

export function maxHp(ch, ab = finalAbilities(ch)) {
  const cls = CLASSES[ch.cls]; if (!cls) return 1; const conM = mod(ab.con);
  const race = RACES[ch.race] || {}; const sub = race.subraces?.[ch.subrace] || {};
  let hp = cls.hd + conM; // level 1 max
  for (let l = 2; l <= ch.level; l++) { const r = ch.hpRolls?.[l]; hp += Math.max(1, (r ?? (Math.floor(cls.hd / 2) + 1)) + conM); }
  if (sub.hpPerLevel) hp += sub.hpPerLevel * ch.level;
  if (ch.cls === 'sorcerer' && ch.subclass === 'draconic') hp += ch.level;
  if ((ch.exhaustion || 0) >= 4) hp = Math.floor(hp / 2);
  hp += ch.maxHpBonus || 0;
  hp -= ch.hpMaxLoss || 0; // Drowned Forest spores, life drain, etc. (cleared by the server)
  return Math.max(1, hp);
}

export function armorClass(ch, ab = finalAbilities(ch)) {
  const { armor, shield, armorIt, shieldIt } = equipped(ch); const dex = mod(ab.dex);
  let base;
  const options = [10 + dex];
  if (!armor) {
    if (ch.cls === 'barbarian') options.push(10 + dex + mod(ab.con));
    if (ch.cls === 'monk' && !shield) options.push(10 + dex + mod(ab.wis));
    if (ch.cls === 'sorcerer' && ch.subclass === 'draconic') options.push(13 + dex);
    if (hasEffect(ch, 'mage_armor') || (ch.invocations || []).includes('armor_of_shadows')) options.push(13 + dex);
    base = Math.max(...options);
  } else {
    base = armor.ac + (armor.type === 'light' ? dex : armor.type === 'medium' ? Math.min(dex, armor.dexMax ?? 2) : 0) + (armorIt.bonus || 0);
  }
  if (shield) base += 2 + (shieldIt.bonus || 0);
  if (armor && ch.fightingStyles?.includes('defense')) base += 1;
  for (const it of ch.inventory || []) { const info = itemInfo(it); if (info.acBonus && (!info.attunement || it.attuned) && (it.equipped || it.attuned)) base += info.acBonus; }
  if (hasEffect(ch, 'shield_of_faith')) base += 2;
  if (hasEffect(ch, 'shield')) base += 5;
  if (hasEffect(ch, 'haste')) base += 2;
  for (const e of ch.effects || []) if (e.acBonus) base += e.acBonus;
  return base;
}

export function speedOf(ch, ab = finalAbilities(ch)) {
  const race = RACES[ch.race] || {}; let s = race.speed || 30; const { armor, shield } = equipped(ch);
  if (armor?.type === 'heavy' && armor.str && ab.str < armor.str && !race.heavyNoSpeedPenalty) s -= 10;
  if (ch.cls === 'monk' && ch.level >= 2 && !armor && !shield) s += ch.level >= 18 ? 30 : ch.level >= 14 ? 25 : ch.level >= 10 ? 20 : ch.level >= 6 ? 15 : 10;
  if (ch.cls === 'barbarian' && ch.level >= 5 && armor?.type !== 'heavy') s += 10;
  if (hasEffect(ch, 'haste')) s *= 2;
  if ((ch.exhaustion || 0) >= 2) s = Math.floor(s / 2);
  if ((ch.exhaustion || 0) >= 5 || hasCond(ch, 'grappled') || hasCond(ch, 'restrained')) s = 0;
  return s;
}

export function skillProfs(ch) {
  const race = RACES[ch.race] || {}; const bg = BACKGROUNDS[ch.background] || {};
  return new Set([...raceSkills(ch), ...(ch.raceSkills || []), ...(bg.skills || []), ...(ch.bgSkills || []), ...(ch.skills || []), ...(ch.bonusSkills || []), ...(ch.featSkills || [])]);
}

export function checkBonus(ch, { skill, ability }, ab = finalAbilities(ch)) {
  const L = ch.level; const pb = profBonus(L);
  const abil = skill ? SKILLS[skill] : ability;
  let b = mod(ab[abil]);
  const profs = skillProfs(ch);
  if (skill && profs.has(skill)) b += pb * ((ch.expertise || []).includes(skill) ? 2 : 1);
  else if (ch.cls === 'bard' && L >= 2) b += Math.floor(pb / 2);
  else if (ch.cls === 'fighter' && ch.subclass === 'champion' && L >= 7 && ['str', 'dex', 'con'].includes(abil)) b += Math.ceil(pb / 2);
  return b;
}
export function saveBonus(ch, ability, ab = finalAbilities(ch), allyAura = 0) {
  const cls = CLASSES[ch.cls]; let b = mod(ab[ability]);
  if (cls?.saves.includes(ability) || (ch.extraSaves || []).includes(ability)) b += profBonus(ch.level);
  if (ch.cls === 'paladin' && ch.level >= 6) b += Math.max(1, mod(ab.cha));
  else b += allyAura;
  for (const it of ch.inventory || []) { const info = itemInfo(it); if (info.saveBonus && (!info.attunement || it.attuned)) b += info.saveBonus; }
  return b;
}
export function paladinAura(ch) { return ch?.cls === 'paladin' && ch.level >= 6 ? Math.max(1, mod(finalAbilities(ch).cha)) : 0; }

export function martialArtsDie(L) { return L >= 17 ? '1d10' : L >= 11 ? '1d8' : L >= 5 ? '1d6' : '1d4'; }
export function sneakDice(L) { return Math.ceil(L / 2) + 'd6'; }
export function attacksPerAction(ch) {
  const L = ch.level;
  if (ch.cls === 'fighter') return L >= 20 ? 4 : L >= 11 ? 3 : L >= 5 ? 2 : 1;
  if (['barbarian', 'monk', 'paladin', 'ranger'].includes(ch.cls) && L >= 5) return 2;
  return 1;
}
export function critRange(ch) { if (ch.cls === 'fighter' && ch.subclass === 'champion') return ch.level >= 15 ? 18 : ch.level >= 3 ? 19 : 20; return 20; }

function isMonkWeapon(key, w) { return key === 'unarmed' || key === 'shortsword' || (w.cat === 'simple' && !w.ranged && !hasProp(w, '2') && !hasProp(w, 'h')); }

export function weaponAttacks(ch, ab = finalAbilities(ch)) {
  const pb = profBonus(ch.level); const out = []; const { shield } = equipped(ch);
  const inv = (ch.inventory || []).filter(i => itemInfo(i).kind === 'weapon');
  const equippedWeapons = inv.filter(i => i.equipped);
  const list = [...inv.map(i => ({ it: i, key: i.key || 'custom', w: itemInfo(i) })), { it: null, key: 'unarmed', w: { name: 'Unarmed Strike', kind: 'weapon', cat: 'simple', dmg: '1', type: 'bludgeoning', props: '' } }];
  for (const { it, key, w } of list) {
    const ranged = !!w.ranged; const finesse = hasProp(w, 'f');
    const monk = ch.cls === 'monk' && isMonkWeapon(key, w);
    let abil = ranged ? 'dex' : 'str';
    if (finesse || monk) abil = mod(ab.dex) > mod(ab.str) ? 'dex' : 'str';
    if (hasEffect(ch, 'shillelagh') && ['club', 'quarterstaff'].includes(key)) abil = 'wis';
    const m = mod(ab[abil]);
    const prof = isProficientWeapon(ch, key, w);
    let toHit = m + (prof ? pb : 0) + (w.bonus || 0);
    if (ranged && ch.fightingStyles?.includes('archery')) toHit += 2;
    let die = w.dmg;
    const twoHandedGrip = hasProp(w, 'v') && !shield && equippedWeapons.length <= 1;
    if (twoHandedGrip && w.vdmg) die = w.vdmg;
    if (monk) { const md = martialArtsDie(ch.level); if (key === 'unarmed' || averageExpr(md) > averageExpr(die)) die = md; }
    if (hasEffect(ch, 'shillelagh') && ['club', 'quarterstaff'].includes(key)) die = '1d8';
    if (key === 'unarmed' && ch.fightingStyles?.includes('unarmed_fighting')) { const free = !equippedWeapons.length && !shield; if (averageExpr(free ? '1d8' : '1d6') > averageExpr(die)) die = free ? '1d8' : '1d6'; }
    let dmgMod = m + (w.bonus || 0);
    const oneHandedMelee = !ranged && !hasProp(w, '2') && !twoHandedGrip;
    if (ch.fightingStyles?.includes('dueling') && oneHandedMelee && equippedWeapons.length <= 1) dmgMod += 2;
    const thrown = hasProp(w, 't');
    out.push({
      id: it?.id || 'unarmed', key, name: w.name, ranged, thrown, finesse, light: hasProp(w, 'l'), heavy: hasProp(w, 'h'), twoHanded: hasProp(w, '2') || twoHandedGrip,
      reach: hasProp(w, 'r') ? 10 : 5, range: w.range || null, abil, toHit, dmg: die, dmgMod, type: w.type, equipped: !!it?.equipped || key === 'unarmed', proficient: prof,
      gwf: ch.fightingStyles?.includes('great_weapon') && !ranged && (hasProp(w, '2') || twoHandedGrip), monk, magic: !!w.magic || !!w.bonus, special: w.special,
      thrownDmgBonus: thrown && ch.fightingStyles?.includes('thrown_weapon') ? 2 : 0,
    });
  }
  return out;
}

export function derive(ch) {
  const ab = finalAbilities(ch); const mods = Object.fromEntries(ABILITIES.map(a => [a, mod(ab[a])]));
  const L = ch.level || 1; const pb = profBonus(L);
  const skills = Object.fromEntries(Object.keys(SKILLS).map(s => [s, { bonus: checkBonus(ch, { skill: s }, ab), prof: skillProfs(ch).has(s), expert: (ch.expertise || []).includes(s) }]));
  const saves = Object.fromEntries(ABILITIES.map(a => [a, { bonus: saveBonus(ch, a, ab), prof: CLASSES[ch.cls]?.saves.includes(a) }]));
  const sc = spellcasting(ch, ab);
  const race = RACES[ch.race] || {}; const sub = race.subraces?.[ch.subrace] || {};
  const resist = [...(race.resist || [])];
  if (ch.race === 'dragonborn' && ch.ancestry) resist.push(DRAGON_ANCESTRIES[ch.ancestry]?.type);
  if (hasEffect(ch, 'raging')) resist.push('bludgeoning', 'piercing', 'slashing');
  if (hasEffect(ch, 'stoneskin')) resist.push('bludgeoning', 'piercing', 'slashing');
  for (const it of ch.inventory || []) { const info = itemInfo(it); if (info.resist && (!info.attunement || it.attuned)) resist.push(...info.resist); }
  const nextXp = XP_LEVELS[L] ?? null;
  return {
    abilities: ab, mods, pb, level: L, ac: armorClass(ch, ab), speed: speedOf(ch, ab), initiative: mods.dex, hpMax: maxHp(ch, ab),
    skills, saves, passivePerception: 10 + skills.perception.bonus, passiveInsight: 10 + skills.insight.bonus, passiveInvestigation: 10 + skills.investigation.bonus,
    spell: sc, attacks: weaponAttacks(ch, ab), attacksPerAction: attacksPerAction(ch), resources: resourcesMax(ch, ab), features: classFeatures(ch),
    raceTraits: [...(race.traits || []), ...(sub.traits || [])], darkvision: Math.max(race.darkvision || 0, itemGrants(ch).darkvision), swimSpeed: itemGrants(ch).swim, resist: [...new Set(resist.filter(Boolean))],
    hitDie: CLASSES[ch.cls]?.hd || 8, critRange: critRange(ch), nextXp, castable: castableSpells(ch),
    attunedCount: (ch.inventory || []).filter(i => i.attuned).length,
    size: sizeOf(ch), mech: raceMech(ch), superiority: superiority(ch), maneuverDC: maneuverDC(ch, ab), maneuvers: (ch.maneuvers || []).filter(k => MANEUVERS[k]),
    superiorityLeft: diceLeft(ch), breathRounds: breathRounds(ch),
  };
}

// ------------------------------------------------------------ Character creation helpers & validation
export function expandItems(list) {
  const out = [];
  for (const [key, qty] of list) {
    if (key.startsWith('pack:')) { const p = PACKS[key.slice(5)]; if (p) out.push(...expandItems(p[1])); continue; }
    const def = ITEMS[key]; if (!def) continue;
    const q = (def.qtyPer || 1) * (qty || 1);
    const existing = out.find(o => o.key === key && def.kind === 'gear');
    if (existing) existing.qty += q; else out.push({ key, qty: q });
  }
  return out;
}
export function makeItem(key, qty = 1, extra = {}) { return { id: uid('it'), key, qty, equipped: false, attuned: false, ...extra }; }

export function autoEquip(ch) {
  const profs = armorProfs(ch); let armorDone = false, shieldDone = false, weaponsEquipped = 0;
  const sorted = [...(ch.inventory || [])].sort((a, b) => (itemInfo(b).ac || 0) - (itemInfo(a).ac || 0));
  for (const it of sorted) {
    const info = itemInfo(it);
    if (info.kind === 'armor' && info.type !== 'shield' && !armorDone && profs.includes(info.type)) { it.equipped = true; armorDone = true; }
    else if (info.type === 'shield' && !shieldDone && profs.includes('shield')) { it.equipped = true; shieldDone = true; }
  }
  for (const it of ch.inventory || []) {
    const info = itemInfo(it);
    if (info.kind === 'weapon' && weaponsEquipped < (shieldDone ? 1 : 2) && !(shieldDone && hasProp(info, '2'))) { if (weaponsEquipped === 1 && !hasProp(info, 'l')) continue; it.equipped = true; weaponsEquipped++; }
  }
}

export function pointBuyCost(base) { let c = 0; for (const a of ABILITIES) { const v = base[a]; if (POINT_BUY_COST[v] === undefined) return Infinity; c += POINT_BUY_COST[v]; } return c; }

export function newCharacter(playerId) {
  return {
    id: uid('ch'), playerId, name: '', portrait: { type: 'crest', color: '#2a6f6f', icon: 'sword' }, race: 'human', subrace: null, cls: 'fighter', subclass: null,
    level: 1, xp: 0, background: 'dockhand', alignment: 'Neutral Good', traits: '', ideals: '', bonds: '', flaws: '', backstory: '', appearance: '',
    abilityMethod: 'standard', base: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, rolledSets: null, raceAsiChoice: [], raceSkills: [], bgSkills: [],
    skills: [], expertise: [], languages: ['Common'], tools: [], fightingStyles: [], ancestry: null, raceCantrip: null,
    equipmentChoice: 0, inventory: [], currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, spells: { cantrips: [], known: [], prepared: [] },
    hp: { cur: 0, max: 0, temp: 0 }, hitDiceUsed: 0, deathSaves: { s: 0, f: 0 }, conditions: [], exhaustion: 0, resources: {}, effects: [], inspiration: false,
    hpRolls: {}, asi: [], feats: [], invocations: [], metamagic: [], notes: '', levelUpPending: 0, concentration: null, stable: false, dead: false,
    maneuvers: [], featSkills: [], bgTools: [], bgGear: [], bgTie: null, bgStory: '', customOrigin: null, itemRenames: {}, glamourForm: '', dmNotes: '', advancementPlan: '', autoManeuvers: { riposte: true, parry: true, brace: true },
  };
}

// Normalizes and validates a submitted character. Returns {ok, errors, ch}.
export function validateCharacter(input, { level = 1, allowCustom = false, settings } = {}) {
  const errors = []; const ch = { ...newCharacter(input.playerId), ...input };
  const srcErr = (entry, what) => { if (entry && !allowed(entry, settings)) errors.push(`${what} comes from ${SOURCES[entry.src]?.name || entry.src}, which is disabled in this campaign.`); };
  ch.level = level; ch.name = String(ch.name || '').trim().slice(0, 40);
  if (!ch.name) errors.push('Your character needs a name.');
  const race = RACES[ch.race]; if (!race) errors.push('Choose a race.');
  if (race?.subraces) { if (!race.subraces[ch.subrace]) ch.subrace = Object.keys(race.subraces)[0]; } else ch.subrace = null;
  const cls = CLASSES[ch.cls]; if (!cls) errors.push('Choose a class.');
  if (cls) { if (ch.level >= cls.subclassLevel) { if (!cls.subclasses[ch.subclass]) ch.subclass = Object.keys(cls.subclasses)[0]; } else ch.subclass = null; }
  if (!BACKGROUNDS[ch.background]) ch.background = 'custom';
  srcErr(race, race?.name); srcErr(BACKGROUNDS[ch.background], BACKGROUNDS[ch.background]?.name); if (ch.subclass) srcErr(cls?.subclasses?.[ch.subclass], cls?.subclasses?.[ch.subclass]?.name);
  // Customizing Your Origin (TCoE): move racial ASIs, swap racial skills and languages
  if (ch.customOrigin && race && optionOn('customOrigin', settings)) {
    const co = ch.customOrigin; const out = {};
    if (co.asi) {
      const want = raceAsiValues({ ...ch, customOrigin: null }); const asi = {};
      for (const [k, v] of Object.entries(co.asi)) if (ABILITIES.includes(k) && Number.isInteger(v) && v > 0) asi[k] = v;
      const got = Object.values(asi).sort((x, y) => y - x);
      if (got.join() !== want.join()) errors.push(`Customizing Your Origin: assign your racial bonuses (${want.map(v => '+' + v).join(', ')}) to different abilities.`);
      out.asi = asi;
    }
    if (co.skillSwap) { const sw = {}; for (const [from, to] of Object.entries(co.skillSwap)) if ((race.skills || []).includes(from) && SKILLS[to] && to !== from) sw[from] = to; out.skillSwap = sw; }
    if (Array.isArray(co.languages)) out.languages = co.languages.filter(l => LANGUAGES.includes(l)).slice(0, (race.languages || []).length);
    ch.customOrigin = out;
  } else ch.customOrigin = null;
  // abilities
  const base = {}; for (const a of ABILITIES) base[a] = clamp(parseInt(ch.base?.[a], 10) || 8, 3, 18);
  ch.base = base;
  if (ch.abilityMethod === 'standard') { const sorted = ABILITIES.map(a => base[a]).sort((x, y) => y - x); if (sorted.join() !== STANDARD_ARRAY.join()) errors.push('Standard array must use 15, 14, 13, 12, 10, 8 once each.'); }
  else if (ch.abilityMethod === 'pointbuy') { const c = pointBuyCost(base); if (c > POINT_BUY_BUDGET) errors.push(`Point buy exceeds 27 points (${c === Infinity ? 'scores must be 8–15' : c}).`); }
  else if (ch.abilityMethod === 'roll') {
    const sets = ch.rolledSets; if (!Array.isArray(sets) || sets.length !== 6) errors.push('Roll your ability scores first.');
    else { const a = ABILITIES.map(k => base[k]).sort((x, y) => y - x).join(); const b = [...sets].sort((x, y) => y - x).join(); if (a !== b) errors.push('Assigned scores must match your rolled set.'); }
  } else if (!allowCustom) errors.push('Choose an ability score method.');
  if (race?.asiChoice) { ch.raceAsiChoice = [...new Set((ch.raceAsiChoice || []).filter(a => ABILITIES.includes(a) && !race.asi[a]))].slice(0, race.asiChoice); if (ch.raceAsiChoice.length < race.asiChoice) errors.push(`Choose ${race.asiChoice} abilities for your racial +1 bonus.`); } else ch.raceAsiChoice = [];
  if (race?.needsAncestry && !DRAGON_ANCESTRIES[ch.ancestry]) errors.push('Choose a draconic ancestry.');
  // skills
  const bg = BACKGROUNDS[ch.background];
  const fixed = new Set([...(race ? raceSkills(ch) : []), ...(bg?.skills || [])]);
  if (bg?.customSkills) { ch.bgSkills = [...new Set((ch.bgSkills || []).filter(s => SKILLS[s] && !fixed.has(s)))].slice(0, bg.customSkills); if (ch.bgSkills.length < bg.customSkills) errors.push(`Choose ${bg.customSkills} background skills.`); ch.bgSkills.forEach(s => fixed.add(s)); } else ch.bgSkills = [];
  if (race?.skillChoice) { ch.raceSkills = [...new Set((ch.raceSkills || []).filter(s => SKILLS[s] && !fixed.has(s)))].slice(0, race.skillChoice); if (ch.raceSkills.length < race.skillChoice) errors.push(`Choose ${race.skillChoice} skills from Skill Versatility.`); ch.raceSkills.forEach(s => fixed.add(s)); } else ch.raceSkills = [];
  if (cls) {
    const allowed = cls.skillList === 'any' ? Object.keys(SKILLS) : cls.skillList;
    ch.skills = [...new Set((ch.skills || []).filter(s => allowed.includes(s) && !fixed.has(s)))].slice(0, cls.skillCount);
    if (ch.skills.length < cls.skillCount) errors.push(`Choose ${cls.skillCount} class skills.`);
  }
  const sub = cls?.subclasses?.[ch.subclass];
  if (sub?.bonusSkills && ch.level >= 3) ch.bonusSkills = [...new Set((ch.bonusSkills || []).filter(s => SKILLS[s]))].slice(0, sub.bonusSkills); else ch.bonusSkills = ch.bonusSkills || [];
  const allProfs = skillProfs(ch);
  const expertCount = ch.cls === 'rogue' ? (ch.level >= 6 ? 4 : 2) : ch.cls === 'bard' ? (ch.level >= 10 ? 4 : ch.level >= 3 ? 2 : 0) : 0;
  ch.expertise = [...new Set((ch.expertise || []).filter(s => allProfs.has(s) || s === 'thieves_tools'))].slice(0, expertCount);
  if (expertCount && ch.expertise.length < expertCount) errors.push(`Choose ${expertCount} skills for Expertise.`);
  // languages
  const fixedLangs = new Set(ch.customOrigin?.languages?.length === (race?.languages || []).length ? ch.customOrigin.languages : (race?.languages || []));
  const extra = (race?.extraLanguages || 0) + (race?.subraces?.[ch.subrace]?.extraLanguages || 0) + (bg?.languages || 0);
  const chosen = [...new Set((ch.languages || []).filter(l => LANGUAGES.includes(l) && !fixedLangs.has(l)))].slice(0, extra);
  ch.languages = [...fixedLangs, ...chosen];
  validateBackgroundChoices(ch, errors);
  ch.tools = [...new Set([...(cls?.tools || []), ...(bg?.tools || []), ...(ch.bgTools || [])])];
  // fighting style
  const fsLevel = cls?.fightingStyleLevel;
  if (fsLevel && ch.level >= fsLevel) { const opts = FIGHTING_STYLE_OPTIONS[ch.cls]; const want = ch.cls === 'fighter' && ch.subclass === 'champion' && ch.level >= 10 ? 2 : 1; ch.fightingStyles = [...new Set((ch.fightingStyles || []).filter(f => opts.includes(f) && allowed(FIGHTING_STYLES[f], settings)))].slice(0, want); if (ch.fightingStyles.length < want) errors.push('Choose a fighting style.'); } else ch.fightingStyles = [];
  // maneuvers (Battle Master, Superior Technique, Martial Adept)
  const mCount = maneuversKnownCount(ch);
  ch.maneuvers = [...new Set((ch.maneuvers || []).filter(k => MANEUVERS[k] && allowed(MANEUVERS[k], settings)))].slice(0, mCount);
  if (ch.maneuvers.length < mCount) errors.push(`Choose ${mCount} maneuver${mCount > 1 ? 's' : ''}.`);
  // flavor & DM-only fields
  ch.glamourForm = String(ch.glamourForm || '').slice(0, 160);
  ch.dmNotes = String(ch.dmNotes || '').slice(0, 2500);
  ch.advancementPlan = String(ch.advancementPlan || '').slice(0, 1500);
  const ren = {}; for (const [k, v] of Object.entries(ch.itemRenames || {})) if (BACKGROUNDS[ch.background]?.renameable?.[k] && String(v).trim()) ren[k] = String(v).trim().slice(0, 60); ch.itemRenames = ren;
  ch.autoManeuvers = { riposte: ch.autoManeuvers?.riposte !== false, parry: ch.autoManeuvers?.parry !== false, brace: ch.autoManeuvers?.brace !== false };
  ch.feats = []; ch.featSkills = [];
  // racial cantrip
  if (race?.subraces?.[ch.subrace]?.cantripFrom) { const list = spellsForClass('wizard').filter(k => SPELLS[k].l === 0); if (!list.includes(ch.raceCantrip)) errors.push('Choose your High Elf cantrip.'); } else ch.raceCantrip = null;
  // warlock invocations / sorcerer metamagic
  if (ch.cls === 'warlock') { ch.invocations = [...new Set((ch.invocations || []).filter(i => INVOCATIONS[i]))].slice(0, INVOCATIONS_KNOWN[ch.level - 1]); } else ch.invocations = [];
  if (ch.cls === 'sorcerer' && ch.level >= 3) ch.metamagic = [...new Set((ch.metamagic || []).filter(m => METAMAGIC[m]))].slice(0, ch.level >= 17 ? 4 : ch.level >= 10 ? 3 : 2); else ch.metamagic = [];
  // spells
  const sc = cls?.caster ? spellcasting(ch) : null;
  if (sc) {
    const list = spellsForClass(ch.cls);
    const sp = ch.spells || {};
    const cantrips = [...new Set((sp.cantrips || []).filter(k => list.includes(k) && SPELLS[k].l === 0))].slice(0, sc.cantrips);
    if (cantrips.length < sc.cantrips) errors.push(`Choose ${sc.cantrips} cantrips.`);
    const okLevel = k => list.includes(k) && SPELLS[k].l >= 1 && SPELLS[k].l <= sc.maxLevel;
    let known = [], prepared = [];
    if (cls.spellbook) {
      known = [...new Set((sp.known || []).filter(okLevel))].slice(0, sc.spellbookSize);
      if (known.length < Math.min(sc.spellbookSize, list.filter(okLevel).length)) errors.push(`Choose ${sc.spellbookSize} spells for your spellbook.`);
      prepared = [...new Set((sp.prepared || []).filter(k => known.includes(k)))].slice(0, sc.prepared);
    } else if (cls.prepared) {
      prepared = [...new Set((sp.prepared || []).filter(okLevel))].filter(k => !domainSpells(ch).includes(k)).slice(0, sc.prepared);
    } else {
      known = [...new Set((sp.known || []).filter(okLevel))].slice(0, sc.known);
      if (sc.known && known.length < sc.known) errors.push(`Choose ${sc.known} known spells.`);
    }
    if (cls.prepared && sc.maxLevel > 0 && prepared.length === 0) errors.push(`Prepare up to ${sc.prepared} spells.`);
    ch.spells = { cantrips, known, prepared };
  } else ch.spells = { cantrips: [], known: [], prepared: [] };
  // portrait
  if (ch.portrait?.type === 'image') { if (typeof ch.portrait.data !== 'string' || !ch.portrait.data.startsWith('data:image/') || ch.portrait.data.length > 60000) ch.portrait = { type: 'crest', color: '#2a6f6f', icon: 'sword' }; }
  else ch.portrait = { type: 'crest', color: /^#[0-9a-f]{6}$/i.test(ch.portrait?.color) ? ch.portrait.color : '#2a6f6f', icon: String(ch.portrait?.icon || 'sword').slice(0, 20) };
  for (const f of ['traits', 'ideals', 'bonds', 'flaws', 'appearance', 'alignment']) ch[f] = String(ch[f] || '').slice(0, 600);
  ch.backstory = String(ch.backstory || '').slice(0, 3000);
  return { ok: errors.length === 0, errors, ch };
}

// Called once when a validated level-1 character enters the game.
export function finalizeNewCharacter(ch) {
  if (!ch.inventory?.length) {
    const pkgs = STARTING_EQUIPMENT[ch.cls] || []; const pkg = pkgs[clamp(ch.equipmentChoice || 0, 0, pkgs.length - 1)] || { items: [] };
    const bg = BACKGROUNDS[ch.background] || {}; const be = backgroundEquipment(ch);
    ch.inventory = expandItems([...pkg.items, ...be.list]).map(o => makeItem(o.key, o.qty, ch.itemRenames?.[o.key] ? { name: ch.itemRenames[o.key] } : be.names[o.key] ? { name: be.names[o.key] } : {}));
    ch.currency = { cp: 0, sp: 0, ep: 0, gp: bg.gp || 10, pp: 0 };
    autoEquip(ch);
  }
  const d = derive(ch);
  ch.hp = { cur: d.hpMax, max: d.hpMax, temp: 0 };
  ch.hitDiceUsed = 0; ch.resources = {}; ch.slotsUsed = []; ch.pactUsed = 0;
  return ch;
}

// ------------------------------------------------------------ Damage, healing, rests
export function applyDamageToCharacter(ch, amount, type, { crit = false, rng = mathRng, source = '' } = {}) {
  const d = derive(ch); const ev = [];
  if (ch.dead) return { dealt: 0, events: ev };
  let amt = Math.max(0, Math.floor(amount));
  if (type && d.resist.includes(type)) { amt = Math.floor(amt / 2); ev.push('resisted'); }
  if (type && ((ch.vulnerable || []).includes(type) || (type === 'radiant' && (ch.diseases || []).includes('bluerot')))) { amt *= 2; ev.push('vulnerable'); }
  if (type && (ch.immune || []).includes(type)) { amt = 0; ev.push('immune'); }
  const total = amt;
  if (ch.hp.temp > 0) { const t = Math.min(ch.hp.temp, amt); ch.hp.temp -= t; amt -= t; if (t) ev.push(`${t} absorbed by temp HP`); }
  if (ch.hp.cur <= 0) {
    if (amt > 0) {
      if (amt >= ch.hp.max) { ch.dead = true; ev.push('killed outright'); }
      else { ch.deathSaves.f += crit ? 2 : 1; ev.push('death save failure'); ch.stable = false; if (ch.deathSaves.f >= 3) { ch.dead = true; ev.push('died'); } }
    }
    return { dealt: total, events: ev };
  }
  ch.hp.cur -= amt;
  if (ch.hp.cur <= 0) {
    const overflow = -ch.hp.cur;
    const res = resourcesMax(ch);
    if (overflow >= ch.hp.max) { ch.hp.cur = 0; ch.dead = true; ev.push('massive damage — killed outright'); }
    else if (res.relentless && (ch.resources.relentless || 0) < 1) { ch.resources.relentless = 1; ch.hp.cur = 1; ev.push('Relentless Endurance: stays at 1 HP'); }
    else {
      ch.hp.cur = 0; if (!ch.conditions.includes('unconscious')) ch.conditions.push('unconscious'); if (!ch.conditions.includes('prone')) ch.conditions.push('prone');
      ch.deathSaves = { s: 0, f: 0 }; ch.stable = false; ev.push('falls unconscious');
      ch.effects = (ch.effects || []).filter(e => e.key !== 'raging');
      if (ch.concentration) { ev.push(`loses concentration on ${ch.concentration.name}`); ch.concentration = null; }
    }
  } else if (ch.concentration && amt > 0) {
    const dc = Math.max(10, Math.floor(amt / 2));
    const r = rollD20(rng, { lucky: RACES[ch.race]?.lucky }); const tot = r.kept + d.saves.con.bonus;
    if (tot < dc) { ev.push(`concentration broken (CON save ${tot} vs DC ${dc})`); ch.concentration = null; ch._brokeConc = true; }
    else ev.push(`keeps concentration (CON save ${tot} vs DC ${dc})`);
  }
  return { dealt: total, events: ev };
}
export function healCharacter(ch, amount) {
  if (ch.dead || (ch.noHealUntilCured && ch.hp.cur <= 0)) return 0;
  const d = derive(ch); const before = ch.hp.cur; ch.hp.max = d.hpMax;
  ch.hp.cur = clamp(ch.hp.cur + Math.max(0, Math.floor(amount)), 0, ch.hp.max);
  if (before <= 0 && ch.hp.cur > 0) { ch.conditions = ch.conditions.filter(c => c !== 'unconscious'); ch.deathSaves = { s: 0, f: 0 }; ch.stable = false; }
  return ch.hp.cur - before;
}
export function slotMax(ch) { const sc = spellcasting(ch); if (!sc) return []; return sc.pact ? [] : sc.slots; }
export function slotsAvailable(ch) {
  const sc = spellcasting(ch); const out = {};
  if (!sc) return out;
  if (sc.pact) out[sc.pact.level] = Math.max(0, sc.pact.count - (ch.pactUsed || 0));
  sc.slots.forEach((n, i) => { out[i + 1] = (out[i + 1] || 0) + Math.max(0, n - (ch.slotsUsed?.[i + 1] || 0)); });
  return out;
}
export function spendSlot(ch, level) {
  const sc = spellcasting(ch); if (!sc) return false;
  if (sc.pact && sc.pact.level >= level && (ch.pactUsed || 0) < sc.pact.count) { ch.pactUsed = (ch.pactUsed || 0) + 1; return sc.pact.level; }
  if (!ch.slotsUsed) ch.slotsUsed = [];
  for (let l = level; l <= sc.slots.length; l++) { if ((ch.slotsUsed[l] || 0) < sc.slots[l - 1]) { ch.slotsUsed[l] = (ch.slotsUsed[l] || 0) + 1; return l; } }
  return false;
}
export function useResource(ch, key, amount = 1) {
  const r = resourcesMax(ch)[key]; if (!r) return false;
  const used = ch.resources[key] || 0; if (used + amount > r.max) return false;
  ch.resources[key] = used + amount; return true;
}
export function spendHitDie(ch, rng) {
  const d = derive(ch); if (ch.hitDiceUsed >= ch.level || ch.hp.cur <= 0 && !ch.stable) return null;
  ch.hitDiceUsed++; const r = rollExpr(`1d${d.hitDie}`, rng); const heal = Math.max(0, r.total + d.mods.con);
  healCharacter(ch, heal); return { roll: r, heal };
}
export function shortRest(ch) {
  const res = resourcesMax(ch);
  for (const [k, r] of Object.entries(res)) if (r.recharge === 'short') ch.resources[k] = 0;
  ch.pactUsed = 0;
  ch.effects = (ch.effects || []).filter(e => !e.combat);
}
export function longRest(ch) {
  const d = derive(ch);
  ch.hp.max = d.hpMax; ch.hp.cur = ch.dead ? 0 : d.hpMax; ch.hp.temp = 0;
  ch.hitDiceUsed = Math.max(0, ch.hitDiceUsed - Math.max(1, Math.floor(ch.level / 2)));
  ch.resources = {}; ch.slotsUsed = []; ch.pactUsed = 0; ch.deathSaves = { s: 0, f: 0 }; ch.stable = false;
  ch.conditions = (ch.conditions || []).filter(c => !['unconscious', 'prone', 'frightened', 'charmed', 'incapacitated', 'stunned', 'paralyzed'].includes(c));
  if (ch.exhaustion > 0) ch.exhaustion--;
  ch.effects = (ch.effects || []).filter(e => e.long);
  ch.concentration = null;
}
export function recoverSlots(ch, budget) {
  const got = [];
  for (let l = Math.min(5, slotMax(ch).length); l >= 1; l--) while (budget >= l && (ch.slotsUsed?.[l] || 0) > 0) { ch.slotsUsed[l]--; budget -= l; got.push(l); }
  return got;
}
export function arcaneRecovery(ch) {
  if (!useResource(ch, 'arcane_recovery')) return [];
  return recoverSlots(ch, Math.ceil(ch.level / 2));
}

// ------------------------------------------------------------ Level up
export function featsAvailable(ch, settings) {
  if (!optionOn('feats', settings)) return [];
  const ab = finalAbilities(ch);
  return Object.entries(FEATS).filter(([k, f]) => allowed(f, settings) && !(ch.feats || []).includes(k) && Object.entries(f.prereq || {}).every(([a, v]) => ab[a] >= v)).map(([k]) => k);
}
export function levelUpInfo(ch, settings) {
  const next = ch.level + 1; const cls = CLASSES[ch.cls]; if (!cls || next > 20) return null;
  const tmp = { ...ch, level: next };
  const newFeatures = cls.features.filter(f => f[0] === next && (!f[3] || f[3] === ch.subclass || next === cls.subclassLevel));
  const asiLevels = ASI_LEVELS[ch.cls] || ASI_LEVELS.default;
  const scOld = spellcasting(ch); const scNew = spellcasting(tmp);
  return {
    level: next, hd: cls.hd, avgHp: Math.floor(cls.hd / 2) + 1, newFeatures: newFeatures.map(([l, n, d, s]) => ({ name: n, desc: d, sub: s })),
    needsSubclass: next === cls.subclassLevel, subclasses: cls.subclasses, asi: asiLevels.includes(next),
    newCantrips: scNew && scOld ? Math.max(0, scNew.cantrips - scOld.cantrips) : 0,
    newKnown: scNew && scNew.known != null ? Math.max(0, scNew.known - (scOld?.known || 0)) : 0,
    spellbookAdd: cls.spellbook ? 2 : 0, prepared: scNew?.prepared ?? null, maxSpellLevel: scNew?.maxLevel || 0,
    fightingStyle: cls.fightingStyleLevel === next || (ch.cls === 'fighter' && ch.subclass === 'champion' && next === 10),
    newExpertise: (ch.cls === 'rogue' && next === 6) || (ch.cls === 'bard' && (next === 3 || next === 10)) ? 2 : 0,
    newInvocations: ch.cls === 'warlock' ? INVOCATIONS_KNOWN[next - 1] - INVOCATIONS_KNOWN[next - 2] : 0,
    newMetamagic: ch.cls === 'sorcerer' && [3, 10, 17].includes(next) ? (next === 3 ? 2 : 1) : 0,
    loreSkills: ch.cls === 'bard' && next === 3 ? 3 : 0,
    // maneuvers gained, depending on the subclass chosen at this level
    newManeuvers: Object.fromEntries(Object.keys(cls.subclasses).concat(['_current']).map(sk => { const subk = sk === '_current' ? ch.subclass : (next === cls.subclassLevel ? sk : ch.subclass); return [sk, Math.max(0, maneuversKnownCount({ ...tmp, subclass: subk }) - maneuversKnownCount(ch))]; })),
    studentOfWar: ch.cls === 'fighter' && next === 3,
    feats: asiLevels.includes(next) ? featsAvailable(ch, settings) : [],
    martialVersatility: asiLevels.includes(next) && ch.cls === 'fighter' && optionOn('martialVersatility', settings),
    subclassesAllowed: Object.keys(cls.subclasses).filter(k => allowed(cls.subclasses[k], settings)),
  };
}
// choices: {hpMode:'avg'|'roll', subclass, asi:{str:1,...}|null, feat, cantrips:[], spells:[], replace?, fightingStyle, expertise:[], invocations:[], metamagic:[], loreSkills:[]}
export function applyLevelUp(original, choices, rng, settings) {
  const info = levelUpInfo(original, settings); if (!info) return { ok: false, error: 'Max level' };
  const ch = structuredClone(original); // all changes are made on a copy and committed only if every choice is valid
  const res = applyLevelUpInner(ch, info, choices || {}, rng, settings);
  if (res.ok) { for (const k of Object.keys(original)) delete original[k]; Object.assign(original, ch); }
  return res;
}
function applyLevelUpInner(ch, info, choices, rng, settings) {
  const log = [];
  if (info.needsSubclass) { if (!info.subclasses[choices.subclass] || !info.subclassesAllowed.includes(choices.subclass)) return { ok: false, error: 'Choose a subclass' }; ch.subclass = choices.subclass; log.push('Subclass: ' + info.subclasses[choices.subclass].name); }
  if (info.asi) {
    if (choices.feat) {
      const f = FEATS[choices.feat]; if (!f || !info.feats.includes(choices.feat)) return { ok: false, error: 'That feat is not available.' };
      const fc = choices.featChoices || {};
      if (choices.feat === 'skill_expert') {
        const ab = finalAbilities(ch); if (!ABILITIES.includes(fc.ability) || ab[fc.ability] >= 20) return { ok: false, error: 'Skill Expert: choose an ability to increase (max 20).' };
        if (!SKILLS[fc.skill] || skillProfs(ch).has(fc.skill)) return { ok: false, error: 'Skill Expert: choose a skill you are not yet proficient in.' };
        ch.asi = [...(ch.asi || []), { [fc.ability]: 1 }]; ch.featSkills = [...(ch.featSkills || []), fc.skill];
        if (!skillProfs(ch).has(fc.expertise) || (ch.expertise || []).includes(fc.expertise)) return { ok: false, error: 'Skill Expert: choose a proficient skill for expertise.' };
        ch.expertise = [...(ch.expertise || []), fc.expertise];
        log.push(`Feat: Skill Expert (+1 ${fc.ability.toUpperCase()}, ${fc.skill}, expertise in ${fc.expertise})`);
      } else if (choices.feat === 'martial_adept') {
        const picks = [...new Set((fc.maneuvers || []).filter(k => MANEUVERS[k] && allowed(MANEUVERS[k], settings) && !(ch.maneuvers || []).includes(k)))];
        if (picks.length !== 2) return { ok: false, error: 'Martial Adept: choose two new maneuvers.' };
        ch.maneuvers = [...(ch.maneuvers || []), ...picks]; log.push('Feat: Martial Adept (' + picks.map(k => MANEUVERS[k].name).join(', ') + ')');
      } else log.push('Feat: ' + f.name);
      ch.feats = [...(ch.feats || []), choices.feat];
    } else {
      const a = choices.asi || {}; const total = Object.values(a).reduce((x, y) => x + (y || 0), 0);
      if (total !== 2 || Object.values(a).some(v => v < 0 || v > 2) || Object.keys(a).some(k => !ABILITIES.includes(k))) return { ok: false, error: 'Distribute exactly 2 ability points (max +2 to one)' };
      const ab = finalAbilities(ch); for (const [k, v] of Object.entries(a)) if (ab[k] + v > 20) return { ok: false, error: 'Abilities cannot exceed 20' };
      ch.asi = [...(ch.asi || []), a]; log.push('Ability increase: ' + Object.entries(a).filter(([, v]) => v).map(([k, v]) => `${k.toUpperCase()} +${v}`).join(', '));
    }
  }
  let hpGain;
  if (choices.hpMode === 'roll') { const r = rollExpr(`1d${info.hd}`, rng); hpGain = r.total; log.push(`HP roll: d${info.hd} → ${r.total}`); } else hpGain = info.avgHp;
  ch.hpRolls = { ...(ch.hpRolls || {}), [info.level]: hpGain };
  const before = maxHp(ch); ch.level = info.level; const after = maxHp(ch);
  ch.hp.max = after; ch.hp.cur = Math.min(after, ch.hp.cur + (after - before));
  log.push(`Max HP ${before} → ${after}`);
  const list = spellsForClass(ch.cls); const sc = spellcasting(ch);
  if (info.newCantrips) { const add = (choices.cantrips || []).filter(k => list.includes(k) && SPELLS[k].l === 0 && !ch.spells.cantrips.includes(k)).slice(0, info.newCantrips); ch.spells.cantrips.push(...add); if (add.length) log.push('Cantrips: ' + add.map(k => SPELLS[k].n).join(', ')); }
  const okSpell = k => list.includes(k) && SPELLS[k].l >= 1 && SPELLS[k].l <= (sc?.maxLevel || 0);
  if (info.newKnown || info.spellbookAdd) { const n = info.newKnown || info.spellbookAdd; const add = (choices.spells || []).filter(k => okSpell(k) && !ch.spells.known.includes(k)).slice(0, n); ch.spells.known.push(...add); if (add.length) log.push('New spells: ' + add.map(k => SPELLS[k].n).join(', ')); }
  if (choices.replace && choices.replace.from && choices.replace.to && ch.spells.known.includes(choices.replace.from) && okSpell(choices.replace.to) && !CLASSES[ch.cls].spellbook) { ch.spells.known = ch.spells.known.map(k => k === choices.replace.from ? choices.replace.to : k); log.push(`Swapped ${SPELLS[choices.replace.from].n} for ${SPELLS[choices.replace.to].n}`); }
  if (info.fightingStyle) {
    const fs = choices.fightingStyle;
    if (!fs || !FIGHTING_STYLE_OPTIONS[ch.cls]?.includes(fs) || ch.fightingStyles.includes(fs) || !allowed(FIGHTING_STYLES[fs], settings)) return { ok: false, error: 'Choose a fighting style.' };
    ch.fightingStyles.push(fs); log.push('Fighting style: ' + FIGHTING_STYLES[fs][0]);
  }
  // Martial Versatility (TCoE): replace one fighting style or maneuver when gaining an ASI
  const mv = choices.versatility;
  if (mv && info.martialVersatility) {
    if (mv.type === 'style' && ch.fightingStyles.includes(mv.from) && FIGHTING_STYLE_OPTIONS[ch.cls].includes(mv.to) && !ch.fightingStyles.includes(mv.to) && allowed(FIGHTING_STYLES[mv.to], settings)) {
      ch.fightingStyles = ch.fightingStyles.map(f => f === mv.from ? mv.to : f);
      if (mv.from === 'superior_technique') ch.maneuvers = (ch.maneuvers || []).slice(0, maneuversKnownCount(ch));
      log.push(`Martial Versatility: ${FIGHTING_STYLES[mv.from][0]} → ${FIGHTING_STYLES[mv.to][0]}`);
    } else if (mv.type === 'maneuver' && (ch.maneuvers || []).includes(mv.from) && MANEUVERS[mv.to] && allowed(MANEUVERS[mv.to], settings) && !ch.maneuvers.includes(mv.to)) {
      ch.maneuvers = ch.maneuvers.map(k => k === mv.from ? mv.to : k); log.push(`Martial Versatility: ${MANEUVERS[mv.from].name} → ${MANEUVERS[mv.to].name}`);
    } else return { ok: false, error: 'Martial Versatility: invalid replacement.' };
  }
  // Battle Master maneuvers (and Superior Technique picked at this level)
  const needM = maneuversKnownCount(ch) - (ch.maneuvers || []).length;
  if (needM > 0) {
    const picks = [...new Set((choices.maneuvers || []).filter(k => MANEUVERS[k] && allowed(MANEUVERS[k], settings) && !(ch.maneuvers || []).includes(k)))].slice(0, needM);
    if (picks.length < needM) return { ok: false, error: `Choose ${needM} maneuver${needM > 1 ? 's' : ''}.` };
    ch.maneuvers = [...(ch.maneuvers || []), ...picks]; log.push('Maneuvers: ' + picks.map(k => MANEUVERS[k].name).join(', '));
    const rm = choices.replaceManeuver;
    if (rm?.from && rm?.to && ch.maneuvers.includes(rm.from) && !ch.maneuvers.includes(rm.to) && MANEUVERS[rm.to] && allowed(MANEUVERS[rm.to], settings)) { ch.maneuvers = ch.maneuvers.map(k => k === rm.from ? rm.to : k); log.push(`Replaced ${MANEUVERS[rm.from].name} with ${MANEUVERS[rm.to].name}`); }
  }
  if (info.studentOfWar && ch.subclass === 'battle_master') {
    if (!ARTISAN_TOOLS.includes(choices.tool)) return { ok: false, error: "Student of War: choose a type of artisan's tools." };
    ch.tools = [...new Set([...(ch.tools || []), choices.tool])]; log.push("Student of War: " + choices.tool);
  }
  if (info.loreSkills) { ch.bonusSkills = [...new Set([...(ch.bonusSkills || []), ...(choices.loreSkills || []).filter(s => SKILLS[s])])].slice(0, 3); }
  if (info.newExpertise) { const profs = skillProfs(ch); const add = (choices.expertise || []).filter(s => profs.has(s) && !ch.expertise.includes(s)).slice(0, info.newExpertise); ch.expertise.push(...add); }
  if (info.newInvocations > 0) { const add = (choices.invocations || []).filter(i => INVOCATIONS[i] && !ch.invocations.includes(i)).slice(0, info.newInvocations); ch.invocations.push(...add); }
  if (info.newMetamagic) { const add = (choices.metamagic || []).filter(i => METAMAGIC[i] && !ch.metamagic.includes(i)).slice(0, info.newMetamagic); ch.metamagic.push(...add); }
  if (sc?.prepared != null && Array.isArray(choices.prepared)) {
    const pool = CLASSES[ch.cls].spellbook ? ch.spells.known : list;
    ch.spells.prepared = [...new Set(choices.prepared.filter(k => pool.includes(k) && okSpell(k) && !domainSpells(ch).includes(k)))].slice(0, sc.prepared);
  }
  ch.levelUpPending = Math.max(0, (ch.levelUpPending || 1) - 1);
  return { ok: true, log };
}

export function setPrepared(ch, list) {
  const sc = spellcasting(ch); const cls = CLASSES[ch.cls]; if (!sc || !cls.prepared) return false;
  const pool = cls.spellbook ? ch.spells.known : spellsForClass(ch.cls);
  ch.spells.prepared = [...new Set(list.filter(k => pool.includes(k) && SPELLS[k] && SPELLS[k].l >= 1 && SPELLS[k].l <= sc.maxLevel && !domainSpells(ch).includes(k)))].slice(0, sc.prepared);
  return true;
}

export function encounterBudget(levels) {
  const t = [0, 0, 0, 0];
  for (const l of levels) { const th = XP_THRESHOLDS[clamp(l, 1, 20)]; for (let i = 0; i < 4; i++) t[i] += th[i]; }
  return { easy: t[0], medium: t[1], hard: t[2], deadly: t[3] };
}

export function conditionText(c) { return CONDITIONS[c] || ''; }
export function abilityRoll4d6(rng) { const r = [rng(6), rng(6), rng(6), rng(6)]; const sorted = [...r].sort((a, b) => a - b); return { dice: r, total: sorted[1] + sorted[2] + sorted[3] }; }
export function totalWealthGp(cur) { return (cur.cp || 0) / 100 + (cur.sp || 0) / 10 + (cur.ep || 0) / 2 + (cur.gp || 0) + (cur.pp || 0) * 10; }
// Spend an amount (in gp) from a purse, making change. Returns false if insufficient.
export function spendGp(cur, gp) {
  const cost = Math.round(gp * 100); const total = Math.round(totalWealthGp(cur) * 100); if (cost > total) return false;
  const loose = (cur.cp || 0) + (cur.sp || 0) * 10 + (cur.ep || 0) * 50 + (cur.gp || 0) * 100;
  let pp = cur.pp || 0; let pool = loose;
  while (pool < cost && pp > 0) { pp--; pool += 1000; }
  let remaining = pool - cost;
  cur.pp = pp; cur.ep = 0; cur.gp = Math.floor(remaining / 100); remaining -= cur.gp * 100;
  cur.sp = Math.floor(remaining / 10); cur.cp = remaining - cur.sp * 10;
  return true;
}
