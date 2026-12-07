// Inventory, equipment, attunement, party stash, coins, and merchants.
import { esc, modal, toast, titleCase, promptBox } from './dom.js';
import { itemIcon } from './art.js';
import { itemInfo, totalWealthGp, hasProp } from '../rules/engine.js';
import { RARITY_COLORS } from '../rules/items.js';
import { glossary } from './sheet.js';

let A, el, sub = 'mine';
export function mount(root, app) { A = app; el = root; draw(); }
export function update(root, app, fresh, focused) { A = app; if (!focused) draw(); }

function itemCard(it, src) {
  const info = itemInfo(it); const rc = RARITY_COLORS[info.rarity] || '#ffffff1a';
  const subt = info.kind === 'weapon' ? `${info.dmg} ${info.type}` : info.kind === 'armor' ? (info.type === 'shield' ? '+2 AC' : `AC ${info.ac}${info.type === 'light' ? ' + DEX' : info.type === 'medium' ? ' + DEX (max 2)' : ''}`) : info.consumable ? 'consumable' : info.magic ? (info.rarity || 'magic') : 'gear';
  return `<button class="item" style="--rc:${info.magic ? rc : '#ffffff1a'}" data-item="${esc(it.id)}" data-src="${src}"><span class="ic">${itemIcon(info, it.key)}</span><span class="grow" style="min-width:0"><div class="nm">${esc(info.name)}${info.bonus ? ` +${info.bonus}` : ''}</div><div class="sub">${esc(subt)}</div></span>${it.equipped ? '<span class="eq">EQUIPPED</span>' : it.attuned ? '<span class="eq">ATTUNED</span>' : ''}${it.qty > 1 ? `<span class="qty">×${it.qty}</span>` : ''}</button>`;
}
function coins(c) { return `<div class="coins">${[['pp', '#d9dde3'], ['gp', '#e2b33f'], ['ep', '#b7c3c9'], ['sp', '#c7cdd2'], ['cp', '#c0763a']].map(([k, col]) => `<span class="coin"><i style="background:${col}"></i>${c?.[k] || 0} <span class="tiny muted">${k}</span></span>`).join('')}</div>`; }

function draw() {
  const st = A.state; const ch = A.me; if (!ch) return;
  const inv = ch.inventory; const eq = inv.filter(i => i.equipped); const rest = inv.filter(i => !i.equipped);
  const tabs = [['mine', 'My pack'], ['party', `Party stash (${st.partyInventory.length})`], ...(st.shop ? [['shop', `🛒 ${st.shop.name}`]] : [])];
  if (sub === 'shop' && !st.shop) sub = 'mine';
  let body = '';
  if (sub === 'mine') body = `<div class="panel"><div class="row spread"><h3 style="margin:0">💰 Purse</h3><span class="small muted">≈ ${Math.floor(totalWealthGp(ch.currency))} gp</span></div>${coins(ch.currency)}<div class="row" style="margin-top:8px"><button class="btn small ghost" id="givegold">Give gold…</button></div></div>
      <div class="panel"><div class="row spread"><h3 style="margin:0">Equipped</h3><span class="tiny muted" data-g="attunement">Attuned ${inv.filter(i => i.attuned).length}/3 ⓘ</span></div><div class="items" style="margin-top:8px">${eq.map(i => itemCard(i, 'mine')).join('') || '<p class="small muted">Nothing equipped.</p>'}</div></div>
      <div class="panel"><h3>Backpack</h3><div class="items">${rest.map(i => itemCard(i, 'mine')).join('') || '<p class="small muted">Empty.</p>'}</div></div>`;
  else if (sub === 'party') body = `<div class="panel"><h3>Party funds</h3>${coins(st.partyCurrency)}<div class="row" style="margin-top:8px"><button class="btn small ghost" id="takegold">Take gold…</button></div></div><div class="panel"><h3>Shared items</h3><p class="small muted">Quest items and supplies everyone can use.</p><div class="items">${st.partyInventory.map(i => itemCard(i, 'party')).join('') || '<p class="small muted">Nothing in the stash yet. Give items from your pack to add them.</p>'}</div></div>`;
  else if (sub === 'shop') body = `<div class="parch"><h2>${esc(st.shop.name)}</h2><p class="small muted">You have ${Math.floor(totalWealthGp(ch.currency))} gp. Merchants buy your goods at half price.</p><div class="list">${st.shop.items.map(s => `<div class="li"><span class="ic" style="width:34px;height:34px">${itemIcon({ name: s.name, kind: s.key ? itemInfo({ key: s.key }).kind : 'gear', type: s.key ? itemInfo({ key: s.key }).type : '' }, s.key)}</span><span class="grow"><b>${esc(s.name)}</b><div class="sub">${esc(s.desc || '')}</div></span><b>${s.price} gp</b><button class="btn small gold" data-buy="${esc(s.id)}">Buy</button></div>`).join('')}</div></div>`;
  el.innerHTML = `<div class="topbar"><span class="dot" id="conn"></span><div class="grow"><div class="loc">Inventory</div><div class="sub">Tap an item for options</div></div></div><div class="tabs">${tabs.map(([k, l]) => `<button class="${sub === k ? 'on' : ''}" data-sub="${k}">${esc(l)}</button>`).join('')}</div>${body}`;
  el.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { sub = b.dataset.sub; draw(); });
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => glossary(b.dataset.g));
  el.querySelectorAll('[data-item]').forEach(b => b.onclick = () => itemModal(b.dataset.item, b.dataset.src));
  el.querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => { const q = await promptBox('How many?', { value: '1', type: 'number', okLabel: 'Buy' }); if (q) A.send({ t: 'shop', op: 'buy', id: b.dataset.buy, qty: +q }); });
  el.querySelector('#givegold')?.addEventListener('click', async () => { const gp = await promptBox('Give how many gold pieces?', { type: 'number', value: '10' }); if (!gp) return; const to = A.partner ? await chooseTarget() : 'party'; if (to) A.send({ t: 'gold', gp: +gp, to }); });
  el.querySelector('#takegold')?.addEventListener('click', async () => { const gp = await promptBox('Take how many gold pieces from party funds?', { type: 'number', value: '10' }); if (gp) A.send({ t: 'gold', gp: +gp, fromParty: true }); });
}
function chooseTarget() { return new Promise(res => { const m = modal(`<h2>Give to…</h2><div class="col"><button class="btn" data-t="${A.partnerId}">${esc(A.partner?.name || 'Companion')}</button><button class="btn" data-t="party">Party funds</button></div>`, { onClose: () => res(null) }); m.el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { res(b.dataset.t); m.close(); }); }); }

function itemModal(id, src) {
  const st = A.state; const list = src === 'party' ? st.partyInventory : A.me.inventory; const it = list.find(i => i.id === id); if (!it) return;
  const info = itemInfo(it); const rc = RARITY_COLORS[info.rarity] || '#888';
  const equipable = info.kind === 'weapon' || info.kind === 'armor' || info.magic;
  const props = info.kind === 'weapon' ? [hasProp(info, 'f') && 'finesse', hasProp(info, 'l') && 'light', hasProp(info, 'h') && 'heavy', hasProp(info, '2') && 'two-handed', hasProp(info, 'v') && `versatile (${info.vdmg})`, hasProp(info, 't') && 'thrown', hasProp(info, 'r') && 'reach', info.range && `range ${info.range[0]}/${info.range[1]}`].filter(Boolean).join(', ') : '';
  const sellPrice = st.shop ? Math.round((it.cost || info.cost || 0) * 0.5 / (info.qtyPer || 1) * 100) / 100 : 0;
  const btn = (op, label, cls = '') => `<button class="btn ${cls}" data-op="${op}">${label}</button>`;
  const actions = src === 'party' ? [btn('take', 'Take into my pack', 'gold')] : [
    equipable && !it.equipped && btn('equip', 'Equip', 'gold'), it.equipped && btn('unequip', 'Unequip'),
    info.attunement && btn('attune', it.attuned ? 'End attunement' : 'Attune'),
    info.consumable && btn('use', 'Use', 'gold'), !info.consumable && !equipable && btn('use', 'Use / describe'),
    btn('examine', '🔍 Examine'), A.partner && btn('give', `Give to ${esc(A.partner.name)}`), btn('stash', 'Move to party stash'),
    st.shop && !it.quest && btn('sell', `Sell (${sellPrice} gp${it.qty > 1 ? ' each' : ''})`), !it.quest && btn('drop', 'Drop', 'ghost'),
  ].filter(Boolean);
  const m = modal(`<div class="row"><span class="ic" style="width:64px;height:64px;border-radius:14px;display:grid;place-items:center;background:radial-gradient(circle,#2b4550,#12232b);box-shadow:inset 0 0 0 2px ${info.magic ? rc : '#ffffff22'}">${itemIcon(info, it.key)}</span><div><h2 style="margin:0">${esc(info.name)}${info.bonus ? ' +' + info.bonus : ''}</h2><div class="small" style="color:${info.magic ? rc : 'var(--muted)'}">${esc(titleCase(info.magic ? (info.rarity || 'magic') : info.kind))}${info.attunement ? ' · requires attunement' : ''}${it.qty > 1 ? ` · ×${it.qty}` : ''}</div></div></div>
    ${info.kind === 'weapon' ? `<p class="small"><b>Damage:</b> ${esc(info.dmg)} ${esc(info.type)}${props ? ' · ' + esc(props) : ''}</p>` : ''}${info.kind === 'armor' ? `<p class="small"><b>${info.type === 'shield' ? 'Shield: +2 AC' : `AC ${info.ac}`}</b>${info.str ? ` · needs STR ${info.str}` : ''}${info.stealthDis ? ' · disadvantage on Stealth' : ''}</p>` : ''}
    ${info.desc ? `<p class="small">${esc(info.desc)}</p>` : ''}${it.unidentified ? '<p class="small gold">Unidentified — examine it, or cast Identify.</p>' : ''}${info.cost ? `<p class="tiny muted">Value about ${info.cost} gp</p>` : ''}
    <div class="col" style="margin-top:10px">${actions.join('')}</div>`);
  m.el.querySelectorAll('[data-op]').forEach(b => b.onclick = async () => {
    const op = b.dataset.op; let extra = {};
    if (op === 'stash') { A.send({ t: 'inv', op: 'give', itemId: id, to: 'party', qty: it.qty }); return m.close(); }
    if (op === 'give') { let qty = it.qty; if (it.qty > 1) { const q = await promptBox(`Give how many (of ${it.qty})?`, { value: String(it.qty), type: 'number' }); if (!q) return; qty = +q; } extra = { to: A.partnerId, qty }; }
    if (op === 'take' && it.qty > 1) { const q = await promptBox(`Take how many (of ${it.qty})?`, { value: String(it.qty), type: 'number' }); if (!q) return; extra.qty = +q; }
    if (op === 'sell') { let qty = 1; if (it.qty > 1) { const q = await promptBox(`Sell how many (of ${it.qty})?`, { value: '1', type: 'number' }); if (!q) return; qty = +q; } A.send({ t: 'shop', op: 'sell', itemId: id, qty }); return m.close(); }
    if (op === 'use' && info.use?.heal && A.partner) { const who = await new Promise(res => { const mm = modal(`<h2>Use on…</h2><div class="col"><button class="btn" data-w="${A.you}">Myself</button><button class="btn" data-w="${A.partnerId}">${esc(A.partner.name)}</button></div>`, { onClose: () => res(null) }); mm.el.querySelectorAll('[data-w]').forEach(x => x.onclick = () => { res(x.dataset.w); mm.close(); }); }); if (!who) return; extra.to = who; }
    if (op === 'use' && !info.consumable) { const note = await promptBox(`How do you use the ${info.name}?`, { placeholder: 'e.g. I wedge the crowbar under the trapdoor', multiline: true }); if (note === null) return; extra.note = note; }
    A.send({ t: 'inv', op, itemId: id, from: src === 'party' ? 'party' : undefined, ...extra }); m.close();
  });
}
