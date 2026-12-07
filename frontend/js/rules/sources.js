// Sourcebook registry, per-campaign source toggles and optional rules.
// Every rules entry may carry `src` (a key below). Entries without `src` come from the SRD 5.1.
// Text for non-SRD options is a short functional summary written for this app — consult your own book for the full rules.

export const SOURCES = {
  srd:   { name: 'System Reference Document 5.1', short: 'SRD', edition: '5e (2014)', license: 'CC-BY-4.0', locked: true, default: true },
  phb:   { name: "Player's Handbook (2014)", short: 'PHB', edition: '5e (2014)', default: true },
  dmg:   { name: "Dungeon Master's Guide (2014)", short: 'DMG', edition: '5e (2014)', default: true },
  mm:    { name: 'Monster Manual (2014)', short: 'MM', edition: '5e (2014)', default: true },
  tcoe:  { name: "Tasha's Cauldron of Everything (2020)", short: 'TCoE', edition: '5e (2014)', default: true },
  gos:   { name: 'Ghosts of Saltmarsh (2019)', short: 'GoS', edition: '5e (2014)', default: true },
  ghpg:  { name: "Grim Hollow: The Player's Guide (2021)", short: 'GH', edition: '5e (2014), third-party (Ghostfire Gaming)', default: true },
  xge:   { name: "Xanathar's Guide to Everything (2017)", short: 'XGtE', edition: '5e (2014)', default: false },
  house: { name: 'House content in this app (original coastal backgrounds)', short: 'House', edition: 'n/a', default: true },
};

export const OPTIONAL_RULES = {
  customOrigin:       { name: 'Customizing Your Origin', src: 'tcoe', default: true, desc: 'Move racial ability score increases to any abilities and swap racial skill proficiencies and languages.' },
  martialVersatility: { name: 'Martial Versatility', src: 'tcoe', default: true, desc: 'When a fighter gains an Ability Score Improvement, they may replace one fighting style or one maneuver.' },
  feats:              { name: 'Feats', src: 'phb', default: true, desc: 'Allow taking a feat instead of an Ability Score Improvement.' },
  twoPlayerScaling:   { name: 'Two-player encounter scaling', src: 'house', default: true, desc: 'The DM sizes encounters for a party of two (plus companions) using the DMG XP budget.' },
  breathTracking:     { name: 'Track breath underwater', src: 'phb', default: true, desc: 'Count rounds of held breath and suffocation while underwater (PHB rules).' },
};

export function defaultSources() { return Object.fromEntries(Object.entries(SOURCES).map(([k, s]) => [k, !!s.default])); }
export function defaultOptional() { return Object.fromEntries(Object.entries(OPTIONAL_RULES).map(([k, r]) => [k, !!r.default])); }
export function normalizeSources(s) { const d = defaultSources(); const out = { ...d, ...(s || {}) }; out.srd = true; return out; }
export function normalizeOptional(o) { return { ...defaultOptional(), ...(o || {}) }; }

// Is this entry usable under the campaign's settings? settings may be undefined (everything default).
export function allowed(entry, settings) {
  if (!entry) return false;
  const src = entry.src || 'srd'; const s = normalizeSources(settings?.sources);
  return s[src] !== false;
}
export function optionOn(key, settings) { return normalizeOptional(settings?.optional)[key] !== false && allowed({ src: OPTIONAL_RULES[key]?.src }, settings); }
export function srcLabel(entry) { return SOURCES[entry?.src || 'srd']?.short || 'SRD'; }
