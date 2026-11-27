import { loadCatalog, card } from '../catalog.js';
import { requireAdmin, publicUser, verifyPassword } from '../auth.js';
import { DEFAULT_ADMIN } from '../seed.js';
import { STORE_LINKS, loadDemoProducts } from '../demo-data.js';
import { HttpError, str, int, num, slugify, now } from '../util.js';

const day = (d) => new Date(d).toISOString().slice(0, 10);
const lastDays = (n) => Array.from({ length: n }, (_, i) => day(Date.now() - (n - 1 - i) * 86400000));

async function log(c, action, details = '') { await c.db.insert('logs', { admin_id: c.user.id, admin_name: c.user.name, action, details: String(details).slice(0, 300), ip: c.ip }); }

function parseSpecs(v) {
  if (Array.isArray(v)) return v.map((s) => ({ k: str(s.k, 60), v: str(s.v, 200) })).filter((s) => s.k && s.v).slice(0, 30);
  return String(v || '').split('\n').map((l) => { const i = l.indexOf(':'); return i > 0 ? { k: str(l.slice(0, i), 60), v: str(l.slice(i + 1), 200) } : null; }).filter((s) => s && s.k && s.v).slice(0, 30);
}

function buildSources(list, prev = []) {
  const today = day(Date.now());
  return (Array.isArray(list) ? list : []).slice(0, 10).map((s) => {
    const platform = str(s.platform, 40), price = num(s.price, 0);
    if (!platform || price <= 0) return null;
    const old = prev.find((x) => x.platform === platform);
    const history = [...(old?.history || [])];
    if (!old || old.price !== price) history.push({ d: today, p: price });
    const original = num(s.original_price, 0);
    return {
      platform, icon: old?.icon || str(s.icon, 8) || '🏪', price, original_price: original > price ? original : 0, currency: str(s.currency, 5).toUpperCase() || 'PKR',
      availability: ['in_stock', 'limited', 'out_of_stock'].includes(s.availability) ? s.availability : 'in_stock', shipping: str(s.shipping, 40) || 'Free', delivery_days: str(s.delivery_days, 30) || '3-5 days',
      seller: str(s.seller, 80) || platform, rating: Math.min(5, Math.max(0, num(s.rating, 4))), history, updated_at: now(),
      url: /^https?:\/\//.test(s.url || '') ? str(s.url, 500) : (STORE_LINKS[platform] || ((q) => `https://www.google.com/search?q=${q}`))(encodeURIComponent(str(s.name || '', 100))),
    };
  }).filter(Boolean);
}

async function productFromBody(c, b, prev) {
  const name = str(b.name, 200);
  if (name.length < 2) throw new HttpError(400, 'Product name is required.');
  const cat = await c.db.get('categories', int(b.category_id, 0));
  if (!cat) throw new HttpError(400, 'Choose a category.');
  const sources = buildSources((b.sources || []).map((s) => ({ ...s, name })), prev?.sources);
  if (!sources.length) throw new HttpError(400, 'Add at least one store with a price.');
  return {
    name, brand: str(b.brand, 80), category_id: cat.id, image: /^https?:\/\//.test(b.image || '') ? str(b.image, 500) : (prev?.image || ''),
    description: str(b.description, 1500), rating: Math.min(5, Math.max(0, num(b.rating, 4.5))), review_count: Math.max(0, int(b.review_count, 0)),
    badge: str(b.badge, 40) || null, badge_color: /^#[0-9a-f]{6}$/i.test(b.badge_color || '') ? b.badge_color : '#0a9168', specs: parseSpecs(b.specs), sources,
  };
}

export default function reg(route) {
  route('GET', '/admin/stats', async (c) => {
    requireAdmin(c);
    const [users, products, contacts, payments, history, chats, logs, cat] = await Promise.all([
      c.db.list('users'), c.db.list('products'), c.db.list('contacts'), c.db.list('payments'), c.db.list('history'), c.db.list('chat'), c.db.list('logs', null, { desc: true, limit: 8 }), loadCatalog(c.db, { all: true }),
    ]);
    const days = lastDays(7);
    const series = (rows) => { const m = Object.fromEntries(days.map((d) => [d, 0])); rows.forEach((r) => { const d = day(r.created_at); if (d in m) m[d]++; }); return days.map((d) => ({ d, n: m[d] })); };
    return {
      counts: { users: users.length, products: products.filter((p) => p.is_active).length, unread: contacts.filter((m) => m.status === 'unread').length, revenue: payments.filter((p) => p.status === 'completed').reduce((s, p) => s + p.amount, 0), searches: history.length, chats: chats.filter((m) => m.role === 'user').length },
      signups: series(users), searches: series(history),
      top_products: [...cat.products].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 5).map((p) => ({ id: p.id, name: p.name, views: p.views || 0 })),
      recent_users: [...users].slice(-5).reverse().map(publicUser), unread_messages: contacts.filter((m) => m.status === 'unread').slice(-5).reverse(), logs,
      default_password: await verifyPassword(DEFAULT_ADMIN.password, c.user.password),
      plans: { free: users.filter((u) => u.plan === 'free').length, basic: users.filter((u) => u.plan === 'basic').length, premium: users.filter((u) => u.plan === 'premium').length },
    };
  });

  // ── users
  route('GET', '/admin/users', async (c) => { requireAdmin(c); return { items: (await c.db.list('users')).map((u) => ({ ...publicUser(u), is_active: u.is_active })) }; });
  route('PATCH', '/admin/users/:id', async (c) => {
    requireAdmin(c);
    const u = await c.db.get('users', c.params.id); if (!u) throw new HttpError(404, 'User not found.');
    const b = await c.body(); const patch = {};
    if (u.id === c.user.id && (b.role === 'user' || b.is_active === false)) throw new HttpError(400, 'You cannot demote or disable your own account.');
    if (['user', 'admin'].includes(b.role)) patch.role = b.role;
    if (typeof b.is_active === 'boolean') patch.is_active = b.is_active;
    if (['free', 'basic', 'premium'].includes(b.plan)) patch.plan = b.plan;
    const nu = await c.db.update('users', u.id, patch);
    await log(c, 'update user', `${u.email}: ${JSON.stringify(patch)}`);
    return { user: { ...publicUser(nu), is_active: nu.is_active } };
  });
  route('DELETE', '/admin/users/:id', async (c) => {
    requireAdmin(c);
    const u = await c.db.get('users', c.params.id); if (!u) throw new HttpError(404, 'User not found.');
    if (u.id === c.user.id) throw new HttpError(400, 'You cannot delete your own account.');
    for (const col of ['favorites', 'tracking', 'notifications', 'history', 'comparisons', 'subscriptions']) await c.db.removeWhere(col, { user_id: u.id });
    await c.db.remove('users', u.id); await log(c, 'delete user', u.email);
    return { ok: true };
  });

  // ── products
  route('GET', '/admin/products', async (c) => {
    requireAdmin(c);
    const { products, catMap } = await loadCatalog(c.db, { all: true });
    const q = String(c.query.q || '').toLowerCase();
    return { items: products.filter((p) => !q || `${p.name} ${p.brand}`.toLowerCase().includes(q)).map((p) => card(p, catMap)) };
  });
  route('GET', '/admin/products/:id', async (c) => {
    requireAdmin(c);
    const p = await c.db.get('products', c.params.id); if (!p) throw new HttpError(404, 'Product not found.');
    return { product: p };
  });
  route('POST', '/admin/products', async (c) => {
    requireAdmin(c);
    const data = await productFromBody(c, await c.body(), null);
    const p = await c.db.insert('products', { ...data, is_active: true, views: 0 });
    await log(c, 'create product', p.name); return { product: p };
  });
  route('PUT', '/admin/products/:id', async (c) => {
    requireAdmin(c);
    const prev = await c.db.get('products', c.params.id); if (!prev) throw new HttpError(404, 'Product not found.');
    const p = await c.db.update('products', prev.id, await productFromBody(c, await c.body(), prev));
    await log(c, 'update product', p.name); return { product: p };
  });
  route('POST', '/admin/products/:id/toggle', async (c) => {
    requireAdmin(c);
    const p = await c.db.get('products', c.params.id); if (!p) throw new HttpError(404, 'Product not found.');
    const np = await c.db.update('products', p.id, { is_active: !p.is_active });
    await log(c, np.is_active ? 'restore product' : 'deactivate product', p.name); return { is_active: np.is_active };
  });
  route('DELETE', '/admin/products/:id', async (c) => {
    requireAdmin(c);
    const p = await c.db.get('products', c.params.id); if (!p) throw new HttpError(404, 'Product not found.');
    await c.db.remove('products', p.id);
    for (const col of ['favorites', 'tracking']) await c.db.removeWhere(col, { product_id: p.id });
    await log(c, 'delete product', p.name); return { ok: true };
  });

  // ── categories
  route('GET', '/admin/categories', async (c) => {
    requireAdmin(c);
    const { products, cats } = await loadCatalog(c.db, { all: true });
    return { items: cats.sort((a, b) => a.sort_order - b.sort_order).map((x) => ({ ...x, count: products.filter((p) => p.category_id === x.id).length })) };
  });
  route('POST', '/admin/categories', async (c) => {
    requireAdmin(c);
    const b = await c.body();
    const name = str(b.name, 60); if (name.length < 2) throw new HttpError(400, 'Category name is required.');
    const slug = slugify(b.slug || name); if (!slug) throw new HttpError(400, 'Invalid category name.');
    const all = await c.db.list('categories');
    const dup = all.find((x) => x.slug === slug && x.id !== int(b.id, 0));
    if (dup) throw new HttpError(409, 'A category with this name already exists.');
    const data = { name, slug, icon: str(b.icon, 8) || '📦', description: str(b.description, 200) };
    const row = b.id ? await c.db.update('categories', int(b.id, 0), data) : await c.db.insert('categories', { ...data, image: '', sort_order: all.length + 1, is_active: true });
    if (!row) throw new HttpError(404, 'Category not found.');
    await log(c, b.id ? 'update category' : 'create category', name); return { category: row };
  });
  route('POST', '/admin/categories/:id/toggle', async (c) => {
    requireAdmin(c);
    const x = await c.db.get('categories', c.params.id); if (!x) throw new HttpError(404, 'Category not found.');
    return { is_active: (await c.db.update('categories', x.id, { is_active: !x.is_active })).is_active };
  });
  route('DELETE', '/admin/categories/:id', async (c) => {
    requireAdmin(c);
    const x = await c.db.get('categories', c.params.id); if (!x) throw new HttpError(404, 'Category not found.');
    if ((await c.db.list('products')).some((p) => p.category_id === x.id)) throw new HttpError(409, 'Move or delete the products in this category first.');
    await c.db.remove('categories', x.id); await log(c, 'delete category', x.name); return { ok: true };
  });

  // ── contact messages
  route('GET', '/admin/messages', async (c) => { requireAdmin(c); return { items: await c.db.list('contacts', null, { desc: true }) }; });
  route('PATCH', '/admin/messages/:id', async (c) => {
    requireAdmin(c);
    const status = (await c.body()).status;
    if (!['unread', 'read', 'replied'].includes(status)) throw new HttpError(400, 'Invalid status.');
    const m = await c.db.update('contacts', c.params.id, { status }); if (!m) throw new HttpError(404, 'Message not found.');
    return { message: m };
  });
  route('DELETE', '/admin/messages/:id', async (c) => { requireAdmin(c); if (!(await c.db.remove('contacts', c.params.id))) throw new HttpError(404, 'Message not found.'); return { ok: true }; });

  // ── payments
  route('GET', '/admin/payments', async (c) => {
    requireAdmin(c);
    const [items, users] = await Promise.all([c.db.list('payments', null, { desc: true }), c.db.list('users')]);
    const rows = items.map((p) => ({ ...p, user_name: users.find((u) => u.id === p.user_id)?.name || 'Deleted user' }));
    return { items: rows, total: rows.filter((p) => p.status === 'completed').reduce((s, p) => s + p.amount, 0) };
  });
  route('POST', '/admin/payments/:id/refund', async (c) => {
    requireAdmin(c);
    const p = await c.db.get('payments', c.params.id); if (!p) throw new HttpError(404, 'Payment not found.');
    if (p.status !== 'completed') throw new HttpError(400, 'Only completed payments can be refunded.');
    await c.db.update('payments', p.id, { status: 'refunded' }); await log(c, 'refund payment', p.reference); return { ok: true };
  });

  // ── chatbot logs (the page that was missing in the PHP version)
  route('GET', '/admin/chat-logs', async (c) => {
    requireAdmin(c);
    const [msgs, users] = await Promise.all([c.db.list('chat', null, { desc: true, limit: 400 }), c.db.list('users')]);
    const sessions = new Map();
    for (const m of msgs.reverse()) {
      if (!sessions.has(m.session_id)) sessions.set(m.session_id, { session_id: m.session_id, user: users.find((u) => u.id === m.user_id)?.name || 'Guest', messages: [] });
      const s = sessions.get(m.session_id); s.messages.push({ role: m.role, text: m.message, intent: m.intent, source: m.source, at: m.created_at }); s.last_at = m.created_at;
    }
    return { sessions: [...sessions.values()].sort((a, b) => b.last_at.localeCompare(a.last_at)), total: msgs.length };
  });
  route('DELETE', '/admin/chat-logs', async (c) => {
    requireAdmin(c);
    await c.db.removeWhere('chat', {});
    await log(c, 'clear chat logs'); return { ok: true };
  });
}
