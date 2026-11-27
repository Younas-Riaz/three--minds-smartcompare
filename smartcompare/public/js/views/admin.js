import { html, raw, icon, S, actions, forms, toast, confirmDialog, openModal, closeModal, pkr, ago, dateStr, fmtNum, $, $$ } from '../core.js';
import { get, post, put, patch, del } from '../api.js';
import { go } from '../router.js';
import { kpi, barChart, statusTag, img, emptyState } from '../components.js';
import { layout } from './dashboard.js';

const NAV = [['/admin', 'grid', 'Overview'], ['/admin/products', 'box', 'Products'], ['/admin/categories', 'tag', 'Categories'], ['/admin/users', 'users', 'Users'], ['/admin/messages', 'mail', 'Messages'], ['/admin/payments', 'card', 'Payments'], ['/admin/chatbot-logs', 'chat', 'Chatbot logs'], ['/admin/api-keys', 'key', 'API keys'], ['/admin/database', 'db', 'Database']];
const adm = (title, sub, body, right) => layout(NAV, title, sub, body, right);
const reload = () => go(location.pathname + location.search, { replace: true });
const tryDo = async (fn, ok) => { try { await fn(); if (ok) toast(ok); return true; } catch (e) { toast(e.message, 'err'); return false; } };

export async function overview(ctx) {
  ctx.title = 'Admin';
  const d = await get('/admin/stats'), c = d.counts;
  return adm('Admin overview', 'Live numbers from your database.', html`
    ${d.default_password && html`<div class="alert warn">${icon('alert', 18)}<div><b>Change the default admin password.</b> Anyone who knows the default login can take over the site. <a href="/dashboard/settings">Change it now</a></div></div>`}
    <div class="grid kpis">${kpi('users', 'Users', fmtNum(c.users))}${kpi('box', 'Active products', c.products)}${kpi('mail', 'Unread messages', c.unread)}${kpi('dollar', 'Revenue (sandbox)', pkr(c.revenue))}${kpi('search', 'Searches', fmtNum(c.searches))}${kpi('chat', 'Chat questions', fmtNum(c.chats))}</div>
    <div class="pcols"><div class="card sec-card"><h2>Sign-ups</h2><p class="muted small">Last 7 days</p>${barChart(d.signups)}</div><div class="card sec-card"><h2>Searches</h2><p class="muted small">Last 7 days</p>${barChart(d.searches)}</div></div>
    <div class="pcols"><div class="card sec-card"><h2>Top products</h2><ul class="list">${d.top_products.map((p) => html`<li><a href="/product/${p.id}">${p.name}</a><span class="muted small">${fmtNum(p.views)} views</span></li>`)}</ul></div>
      <div class="card sec-card"><h2>Plans</h2><ul class="list">${Object.entries(d.plans).map(([k, v]) => html`<li><span>${k}</span><b>${v}</b></li>`)}</ul></div></div>
    <div class="pcols"><div class="card sec-card"><h2>Newest users</h2><ul class="list">${d.recent_users.map((u) => html`<li><span>${u.name}<div class="muted small">${u.email}</div></span><span class="muted small">${ago(u.created_at)}</span></li>`)}</ul></div>
      <div class="card sec-card"><h2>Unread messages</h2>${d.unread_messages.length ? html`<ul class="list">${d.unread_messages.map((m) => html`<li><span>${m.subject}<div class="muted small">${m.name}</div></span><a href="/admin/messages">Open</a></li>`)}</ul>` : html`<p class="muted">Inbox zero 🎉</p>`}</div></div>
    <div class="card sec-card"><h2>Recent admin activity</h2>${d.logs.length ? html`<ul class="list">${d.logs.map((l) => html`<li><span><b>${l.action}</b> <span class="muted">${l.details}</span></span><span class="muted small">${l.admin_name} · ${ago(l.created_at)}</span></li>`)}</ul>` : html`<p class="muted">No activity yet.</p>`}</div>`);
}

// ───────── products
export async function products(ctx) {
  ctx.title = 'Admin · Products';
  const d = await get(`/admin/products${ctx.query.q ? `?q=${encodeURIComponent(ctx.query.q)}` : ''}`);
  return adm('Products', `${d.items.length} products`, html`
    <form class="row gap" data-form="admin-psearch"><input name="q" placeholder="Search products…" value="${ctx.query.q || ''}" aria-label="Search products"><button class="btn ghost">${icon('search', 16)}</button></form>
    <div class="card"><div class="tablewrap"><table class="table"><thead><tr><th>Product</th><th>Category</th><th>Best price</th><th>Views</th><th>Status</th><th></th></tr></thead><tbody>${d.items.map((p) => html`<tr class="${p.is_active ? '' : 'dim'}"><td><div class="row gap center-y"><div class="thumbs one sm">${img(p.image, p.name)}</div><div><a href="/product/${p.id}"><b>${p.name}</b></a><div class="muted small">${p.brand}</div></div></div></td><td>${p.category_name}</td><td>${pkr(p.lowest_pkr)}<div class="muted small">${p.store_count} stores</div></td><td>${fmtNum(p.views)}</td><td>${statusTag(p.is_active ? 'active' : 'pending')}</td>
      <td class="nowrap"><button class="btn xs ghost" data-action="p-edit" data-id="${p.id}" aria-label="Edit">${icon('edit', 14)}</button> <button class="btn xs ghost" data-action="p-toggle" data-id="${p.id}" aria-label="${p.is_active ? 'Deactivate' : 'Restore'}">${icon(p.is_active ? 'eye' : 'refresh', 14)}</button> <button class="btn xs ghost danger-t" data-action="p-del" data-id="${p.id}" data-name="${p.name}" aria-label="Delete">${icon('trash', 14)}</button></td></tr>`)}</tbody></table></div></div>`,
    html`<button class="btn primary" data-action="p-new">${icon('plus', 16)} Add product</button>`);
}
forms['admin-psearch'] = (f) => { const q = new FormData(f).get('q').trim(); go(`/admin/products${q ? `?q=${encodeURIComponent(q)}` : ''}`); };

const srcRow = (s = {}) => html`<div class="src-row"><input data-f="platform" placeholder="Store (e.g. Daraz)" value="${s.platform || ''}" required><input data-f="price" type="number" min="1" step="any" placeholder="Price" value="${s.price || ''}" required><input data-f="original_price" type="number" min="0" step="any" placeholder="Original" value="${s.original_price || ''}"><input data-f="shipping" placeholder="Shipping" value="${s.shipping || 'Free'}"><input data-f="delivery_days" placeholder="Delivery" value="${s.delivery_days || '3-5 days'}"><input data-f="rating" type="number" min="0" max="5" step="0.1" placeholder="Rating" value="${s.rating ?? 4.5}"><input data-f="url" type="url" placeholder="Store URL (optional)" value="${s.url || ''}"><button type="button" class="icon-btn" data-action="src-del" aria-label="Remove store">${icon('x', 15)}</button></div>`;
async function productForm(id) {
  const [cats, cur] = await Promise.all([get('/admin/categories'), id ? get(`/admin/products/${id}`) : Promise.resolve({ product: null })]);
  const p = cur.product || { sources: [{}], specs: [], rating: 4.5, review_count: 0, badge_color: '#0a9168' };
  openModal({ title: id ? 'Edit product' : 'Add product', wide: true, body: html`<form class="form" data-form="admin-product" data-id="${id || ''}">
    <div class="row gap wrap"><label class="grow">Name<input name="name" required maxlength="200" value="${p.name || ''}"></label><label class="grow">Brand<input name="brand" maxlength="80" value="${p.brand || ''}"></label></div>
    <div class="row gap wrap"><label class="grow">Category<select name="category_id" required>${cats.items.map((c) => html`<option value="${c.id}" ${p.category_id === c.id ? raw('selected') : ''}>${c.icon} ${c.name}</option>`)}</select></label><label class="grow">Image URL<input name="image" type="url" placeholder="https://…" value="${p.image || ''}"></label></div>
    <label>Description<textarea name="description" rows="3" maxlength="1500">${p.description || ''}</textarea></label>
    <div class="row gap wrap"><label class="grow">Rating (0-5)<input name="rating" type="number" min="0" max="5" step="0.1" value="${p.rating}"></label><label class="grow">Reviews<input name="review_count" type="number" min="0" value="${p.review_count}"></label><label class="grow">Badge<input name="badge" maxlength="40" value="${p.badge || ''}" placeholder="Best Seller"></label><label>Badge colour<input name="badge_color" type="color" value="${p.badge_color || '#0a9168'}"></label></div>
    <label>Specifications <small class="muted">(one per line, “Key: Value”)</small><textarea name="specs" rows="5" placeholder="Display: 6.1&quot; OLED&#10;RAM: 8 GB">${(p.specs || []).map((s) => `${s.k}: ${s.v}`).join('\n')}</textarea></label>
    <div><div class="row between center-y"><b>Stores &amp; prices</b><button type="button" class="btn xs ghost" data-action="src-add">${icon('plus', 14)} Add store</button></div><div class="muted small">Store · price · original · shipping · delivery · rating · URL</div><div id="src-rows" class="stack-s">${(p.sources.length ? p.sources : [{}]).map(srcRow)}</div></div>
    <div class="row end gap"><button type="button" class="btn ghost" data-modal-close>Cancel</button><button class="btn primary">${id ? 'Save changes' : 'Create product'}</button></div></form>`.s });
}
actions['p-new'] = () => productForm();
actions['p-edit'] = (el) => productForm(el.dataset.id).catch((e) => toast(e.message, 'err'));
actions['src-add'] = () => $('#src-rows').insertAdjacentHTML('beforeend', srcRow().s);
actions['src-del'] = (el) => { if ($$('.src-row').length > 1) el.closest('.src-row').remove(); else toast('A product needs at least one store.', 'err'); };
forms['admin-product'] = async (f) => {
  const d = Object.fromEntries(new FormData(f));
  d.sources = $$('.src-row', f).map((r) => Object.fromEntries($$('[data-f]', r).map((i) => [i.dataset.f, i.value])));
  if (await tryDo(() => (f.dataset.id ? put(`/admin/products/${f.dataset.id}`, d) : post('/admin/products', d)), f.dataset.id ? 'Product updated' : 'Product created')) { closeModal(); reload(); }
};
actions['p-toggle'] = async (el) => { if (await tryDo(() => post(`/admin/products/${el.dataset.id}/toggle`))) reload(); };
actions['p-del'] = async (el) => { if (!(await confirmDialog(`Permanently delete “${el.dataset.name}”? This also removes it from users’ favourites and alerts.`))) return; if (await tryDo(() => del(`/admin/products/${el.dataset.id}`), 'Product deleted')) reload(); };

// ───────── categories
export async function categories(ctx) {
  ctx.title = 'Admin · Categories';
  const d = await get('/admin/categories');
  return adm('Categories', `${d.items.length} categories`, html`<div class="card"><div class="tablewrap"><table class="table"><thead><tr><th>Category</th><th>Slug</th><th>Products</th><th>Status</th><th></th></tr></thead><tbody>${d.items.map((c) => html`<tr class="${c.is_active ? '' : 'dim'}"><td><span class="cat-ic sm">${c.icon}</span> <b>${c.name}</b><div class="muted small">${c.description}</div></td><td>${c.slug}</td><td>${c.count}</td><td>${statusTag(c.is_active ? 'active' : 'pending')}</td><td class="nowrap"><button class="btn xs ghost" data-action="c-edit" data-c='${JSON.stringify({ id: c.id, name: c.name, icon: c.icon, description: c.description })}' aria-label="Edit">${icon('edit', 14)}</button> <button class="btn xs ghost" data-action="c-toggle" data-id="${c.id}" aria-label="Toggle">${icon(c.is_active ? 'eye' : 'refresh', 14)}</button> <button class="btn xs ghost danger-t" data-action="c-del" data-id="${c.id}" aria-label="Delete">${icon('trash', 14)}</button></td></tr>`)}</tbody></table></div></div>`, html`<button class="btn primary" data-action="c-edit">${icon('plus', 16)} Add category</button>`);
}
actions['c-edit'] = (el) => {
  const c = el.dataset.c ? JSON.parse(el.dataset.c) : { name: '', icon: '📦', description: '' };
  openModal({ title: c.id ? 'Edit category' : 'Add category', body: html`<form class="form" data-form="admin-cat" data-id="${c.id || ''}"><div class="row gap"><label class="grow">Name<input name="name" required maxlength="60" value="${c.name}"></label><label>Icon<input name="icon" maxlength="8" value="${c.icon}" style="width:80px"></label></div><label>Description<input name="description" maxlength="200" value="${c.description}"></label><div class="row end gap"><button class="btn primary">Save</button></div></form>`.s });
};
forms['admin-cat'] = async (f) => { const d = Object.fromEntries(new FormData(f)); if (f.dataset.id) d.id = Number(f.dataset.id); if (await tryDo(() => post('/admin/categories', d), 'Category saved')) { closeModal(); reload(); } };
actions['c-toggle'] = async (el) => { if (await tryDo(() => post(`/admin/categories/${el.dataset.id}/toggle`))) reload(); };
actions['c-del'] = async (el) => { if (!(await confirmDialog('Delete this category?'))) return; if (await tryDo(() => del(`/admin/categories/${el.dataset.id}`), 'Category deleted')) reload(); };

// ───────── users
export async function users(ctx) {
  ctx.title = 'Admin · Users';
  const d = await get('/admin/users');
  return adm('Users', `${d.items.length} registered`, html`<div class="card"><div class="tablewrap"><table class="table"><thead><tr><th>User</th><th>Role</th><th>Plan</th><th>Joined</th><th>Status</th><th></th></tr></thead><tbody>${d.items.map((u) => html`<tr class="${u.is_active ? '' : 'dim'}"><td><b>${u.name}</b>${u.id === S.user.id && html` <span class="tag info">you</span>`}<div class="muted small">${u.email}</div></td>
    <td><select data-action-change="u-role" data-id="${u.id}" aria-label="Role" ${u.id === S.user.id ? raw('disabled') : ''}>${['user', 'admin'].map((r) => html`<option ${u.role === r ? raw('selected') : ''}>${r}</option>`)}</select></td>
    <td><select data-action-change="u-plan" data-id="${u.id}" aria-label="Plan">${['free', 'basic', 'premium'].map((r) => html`<option ${u.plan === r ? raw('selected') : ''}>${r}</option>`)}</select></td><td>${dateStr(u.created_at)}</td><td>${statusTag(u.is_active ? 'active' : 'failed')}</td>
    <td class="nowrap">${u.id !== S.user.id && html`<button class="btn xs ghost" data-action="u-toggle" data-id="${u.id}" data-on="${String(u.is_active)}">${u.is_active ? 'Disable' : 'Enable'}</button> <button class="btn xs ghost danger-t" data-action="u-del" data-id="${u.id}" data-name="${u.name}" aria-label="Delete">${icon('trash', 14)}</button>`}</td></tr>`)}</tbody></table></div></div>`);
}
document.addEventListener('change', async (e) => {
  const t = e.target.closest('[data-action-change]'); if (!t) return;
  const k = t.dataset.actionChange === 'u-role' ? 'role' : 'plan';
  if (await tryDo(() => patch(`/admin/users/${t.dataset.id}`, { [k]: t.value }), 'User updated')) return; reload();
});
actions['u-toggle'] = async (el) => { if (await tryDo(() => patch(`/admin/users/${el.dataset.id}`, { is_active: el.dataset.on !== 'true' }), 'User updated')) reload(); };
actions['u-del'] = async (el) => { if (!(await confirmDialog(`Delete ${el.dataset.name} and all their data?`))) return; if (await tryDo(() => del(`/admin/users/${el.dataset.id}`), 'User deleted')) reload(); };

// ───────── messages
export async function messages(ctx) {
  ctx.title = 'Admin · Messages';
  const d = await get('/admin/messages');
  return adm('Messages', `${d.items.filter((m) => m.status === 'unread').length} unread of ${d.items.length}`, d.items.length ? html`<div class="stack">${d.items.map((m) => html`<details class="card msg ${m.status === 'unread' ? 'unread' : ''}" ${m.status === 'unread' ? raw('data-unread="1"') : ''}><summary data-action="m-open" data-id="${m.id}" data-status="${m.status}"><span><b>${m.subject}</b> <span class="muted">· ${m.name}</span></span><span class="row gap center-y">${statusTag(m.status)}<span class="muted small">${ago(m.created_at)}</span></span></summary><p>${m.message}</p><div class="muted small">${m.email}</div><div class="row gap gap-t"><a class="btn sm primary" href="mailto:${m.email}?subject=Re: ${encodeURIComponent(m.subject)}" data-action="m-replied" data-id="${m.id}">${icon('mail', 15)} Reply</a><button class="btn sm ghost" data-action="m-set" data-id="${m.id}" data-s="${m.status === 'unread' ? 'read' : 'unread'}">Mark ${m.status === 'unread' ? 'read' : 'unread'}</button><button class="btn sm ghost danger-t" data-action="m-del" data-id="${m.id}">${icon('trash', 15)} Delete</button></div></details>`)}</div>` : html`<div class="card">${emptyState('mail', 'No messages', 'Contact-form messages will appear here.')}</div>`);
}
actions['m-open'] = (el) => { if (el.dataset.status === 'unread') { patch(`/admin/messages/${el.dataset.id}`, { status: 'read' }).catch(() => {}); el.dataset.status = 'read'; el.closest('details').classList.remove('unread'); } };
actions['m-replied'] = (el) => { patch(`/admin/messages/${el.dataset.id}`, { status: 'replied' }).catch(() => {}); };
actions['m-set'] = async (el) => { if (await tryDo(() => patch(`/admin/messages/${el.dataset.id}`, { status: el.dataset.s }))) reload(); };
actions['m-del'] = async (el) => { if (!(await confirmDialog('Delete this message?'))) return; if (await tryDo(() => del(`/admin/messages/${el.dataset.id}`), 'Message deleted')) reload(); };

// ───────── payments
export async function payments(ctx) {
  ctx.title = 'Admin · Payments';
  const d = await get('/admin/payments');
  return adm('Payments', `Total collected (sandbox): ${pkr(d.total)}`, d.items.length ? html`<div class="card"><div class="tablewrap"><table class="table"><thead><tr><th>Date</th><th>User</th><th>Reference</th><th>Method</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>${d.items.map((p) => html`<tr><td>${dateStr(p.created_at)}</td><td>${p.user_name}</td><td>${p.reference}</td><td>${p.method}</td><td>${pkr(p.amount)}</td><td>${statusTag(p.status)}</td><td>${p.status === 'completed' && html`<button class="btn xs ghost" data-action="pay-refund" data-id="${p.id}">Refund</button>`}</td></tr>`)}</tbody></table></div></div>` : html`<div class="card">${emptyState('card', 'No payments yet', 'Subscriptions bought on the Pricing page appear here.')}</div>`);
}
actions['pay-refund'] = async (el) => { if (!(await confirmDialog('Mark this payment as refunded?', { danger: false, ok: 'Refund' }))) return; if (await tryDo(() => post(`/admin/payments/${el.dataset.id}/refund`), 'Payment refunded')) reload(); };

// ───────── chatbot logs (page that was missing in the PHP version)
export async function chatLogs(ctx) {
  ctx.title = 'Admin · Chatbot logs';
  const d = await get('/admin/chat-logs');
  return adm('Chatbot logs', `${d.sessions.length} conversations · ${d.total} messages`, d.sessions.length ? html`<div class="stack">${d.sessions.map((s) => html`<details class="card"><summary><span><b>${s.user}</b> <span class="muted small">· ${s.session_id.slice(0, 14)}</span></span><span class="muted small">${s.messages.length} msgs · ${ago(s.last_at)}</span></summary><div class="chatlog">${s.messages.map((m) => html`<div class="cl ${m.role}"><span class="tag ${m.role === 'bot' ? 'ok' : 'info'}">${m.role === 'bot' ? `bot · ${m.intent} · ${m.source}` : 'user'}</span><p>${m.text}</p></div>`)}</div></details>`)}</div>` : html`<div class="card">${emptyState('chat', 'No conversations yet', 'Open the chatbot (bottom-right) and say hello.')}</div>`, d.total ? html`<button class="btn ghost danger-t" data-action="chat-clear">${icon('trash', 16)} Clear logs</button>` : '');
}
actions['chat-clear'] = async () => { if (!(await confirmDialog('Delete all chatbot logs?'))) return; if (await tryDo(() => del('/admin/chat-logs'), 'Logs cleared')) reload(); };
void put;

// ───────── API keys (stored encrypted in the database)
const SRC = { admin: ['Saved here', 'ok'], env: ['Vercel environment', 'info'], file: ['config file', 'warn'], none: ['Not set', ''] };
const TESTABLE = new Set(['ai', 'amazon', 'ebay', 'etsy', 'shopify']);
const srcTag = (i) => (i.source === 'none' && !i.secret ? ['Default', ''] : SRC[i.source]);
const field = (i) => html`<div class="apikey"><label>${i.label} <span class="tag ${srcTag(i)[1]}">${srcTag(i)[0]}</span>
  ${i.options
    ? html`<select name="${i.name}" data-orig="${i.value || i.options[0]}" data-src="${i.source}">${i.options.map((o) => html`<option ${o === (i.value || i.options[0]) ? raw('selected') : ''}>${o}</option>`)}</select>`
    : html`<input name="${i.name}" type="${i.secret ? 'password' : 'text'}" autocomplete="off" spellcheck="false" placeholder="${i.secret ? (i.set ? `${i.masked}  (empty = keep)` : 'Paste the key here') : (i.placeholder || '')}" value="${i.secret ? '' : i.value}" data-orig="${i.secret ? '' : i.value}" data-src="${i.source}">`}
  ${i.help && html`<small class="muted">${i.help}</small>`}</label>${i.source === 'admin' && html`<button type="button" class="btn xs ghost danger-t" data-action="setting-remove" data-name="${i.name}" title="Remove the saved value">Remove</button>`}</div>`;

export async function apiKeys(ctx) {
  ctx.title = 'Admin · API keys';
  const d = await get('/admin/settings');
  const on = (id) => d.stores.find((s) => s.id === id)?.configured;
  return adm('API keys', 'Add your keys here. They are saved encrypted in your database, so nothing has to be written in GitHub.', html`
    <div class="alert ok">${icon('shield', 18)}<div>Order of priority: <b>this page</b> → Vercel environment variables → <code>config/api-keys.js</code>. An empty box keeps the current value. Saved secrets are never shown again (only the last 4 characters). Changing <code>AUTH_SECRET</code> later makes saved keys unreadable, so enter them again.</div></div>
    <div class="grid kpis">${kpi('chat', 'AI chatbot', d.ai.active ? d.ai.active : 'Off', d.ai.active ? (d.ai.vision ? 'chat + photo search' : 'chat only') : 'add a Gemini key (free)')}${kpi('box', 'Amazon', on('amazon') ? 'On' : 'No key')}${kpi('tag', 'eBay', on('ebay') ? 'On' : 'No key')}${kpi('heart', 'Etsy', on('etsy') ? 'On' : 'No key')}</div>
    ${d.groups.map((g) => html`<form class="card sec-card form" data-form="settings-group">
      <div class="row between center-y wrap gap"><div><h2>${g.title}</h2>${g.help && html`<p class="muted small">${g.help}</p>`}</div>${TESTABLE.has(g.id) && html`<button type="button" class="btn sm ghost" data-action="setting-test" data-target="${g.id}">${icon('zap', 15)} Test connection</button>`}</div>
      <div class="apikeys">${d.items.filter((i) => i.group === g.id).map(field)}</div>
      <div class="test-result small" data-result="${g.id}" aria-live="polite"></div>
      <div class="row end"><button class="btn primary">Save ${g.title.split(' (')[0]}</button></div></form>`)}`);
}
forms['settings-group'] = async (f) => {
  const values = {};
  for (const el of f.querySelectorAll('[name]')) {
    const v = el.value.trim(), orig = el.dataset.orig || '';
    if (el.tagName === 'SELECT') { if (v !== orig) values[el.name] = v; }
    else if (el.type === 'password') { if (v) values[el.name] = v; }
    else if (v !== orig) { if (v) values[el.name] = v; else if (el.dataset.src === 'admin') values[el.name] = '__delete__'; }
  }
  if (!Object.keys(values).length) return toast('Nothing changed.', 'err');
  const r = await post('/admin/settings', { values });
  toast(r.changed ? `Saved ${r.changed} setting${r.changed > 1 ? 's' : ''}` : 'Nothing was saved (check the values).', r.changed ? 'ok' : 'err');
  go('/admin/api-keys', { replace: true });
};
actions['setting-remove'] = async (el) => { if (!(await confirmDialog('Remove this saved value?'))) return; if (await tryDo(() => post('/admin/settings', { values: { [el.dataset.name]: '__delete__' } }), 'Removed')) reload(); };
actions['setting-test'] = async (el) => {
  const box = $(`[data-result="${el.dataset.target}"]`); el.disabled = true; box.className = 'test-result small muted'; box.textContent = 'Testing…';
  try { const r = await post('/admin/settings/test', { target: el.dataset.target }); box.className = `test-result small ${r.ok ? 'ok' : 'bad'}`; box.textContent = `${r.ok ? '✓' : '✗'} ${r.message}`; }
  catch (e) { box.className = 'test-result small bad'; box.textContent = `✗ ${e.message}`; }
  el.disabled = false;
};

// ───────── database status, backup, sample data
export async function database(ctx) {
  ctx.title = 'Admin · Database';
  const d = await get('/admin/system'), db = d.database;
  return adm('Database', 'Where your data lives, and whether everything is set up correctly.', html`
    <div class="grid kpis">${kpi('db', 'Engine', db.mode === 'postgres' ? 'PostgreSQL' : db.mode === 'sqlite' ? 'SQLite file' : 'Memory (demo)', db.persistent ? 'saved permanently' : 'lost on restart')}${kpi('grid', 'Tables', db.tables.length, `schema v${db.schema_version}`)}${kpi('box', 'Rows', db.total_rows.toLocaleString('en-US'))}${kpi('zap', 'Runtime', d.runtime.vercel ? 'Vercel' : 'Local', d.runtime.node)}</div>
    <div class="card sec-card"><h2>Setup checklist</h2><ul class="checks">${d.checks.map((c) => html`<li class="${c.ok ? 'ok' : 'bad'}">${icon(c.ok ? 'check' : 'alert', 16)}<span>${c.text}</span></li>`)}</ul></div>
    <div class="card sec-card"><div class="row between center-y wrap gap"><h2>Tables</h2><div class="row gap wrap"><button class="btn sm ghost" data-action="db-export">${icon('upload', 15)} Download backup (JSON)</button><button class="btn sm ghost" data-action="db-demo">${icon('plus', 15)} Load sample products</button></div></div>
      <div class="tablewrap"><table class="table"><thead><tr><th>Table</th><th>Rows</th><th>Holds</th></tr></thead><tbody>${db.tables.map((t) => html`<tr><td><b>${t.name}</b></td><td>${t.rows.toLocaleString('en-US')}</td><td class="muted">${t.comment}</td></tr>`)}</tbody></table></div></div>
    <div class="card sec-card prose"><h2>How it is stored</h2><p>All data is kept in real relational tables with primary keys, foreign keys (deleting a user removes their favourites, alerts and comparisons automatically), unique rules (one account per email, one favourite per product) and indexes. The same structure runs on PostgreSQL (Vercel / Neon) and on a local SQLite file. API keys are encrypted before they are stored, and passwords are hashed with scrypt.</p><p class="muted">The SQL of every table is in <code>database/schema.sql</code>, with a diagram in <code>docs/DATABASE.md</code>.</p></div>`);
}
actions['db-export'] = async () => {
  const data = await get('/admin/export');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = `smartcompare-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Backup downloaded');
};
actions['db-demo'] = async () => { if (!(await confirmDialog('Add the 12 sample products (phones, laptops, headphones…) to the catalogue? You can delete them later.', { danger: false, ok: 'Load samples' }))) return; const r = await post('/admin/demo-products'); toast(r.added ? `${r.added} sample products added` : 'Sample products are already loaded'); reload(); };
