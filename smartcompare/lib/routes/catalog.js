import { loadCatalog, card, searchProducts } from '../catalog.js';
import { comparableFromProduct } from '../score.js';
import { status } from '../providers/index.js';
import { llmEnabled } from '../llm.js';
import { visionEnabled } from '../vision.js';
import { RATES } from '../fx.js';
import { PLANS } from '../plans.js';
import { HttpError, int } from '../util.js';

export default function reg(route) {
  route('GET', '/meta', async (c) => {
    const { cats, products } = await loadCatalog(c.db);
    const counts = {}; products.forEach((p) => { counts[p.category_id] = (counts[p.category_id] || 0) + 1; });
    return {
      categories: cats.filter((x) => x.is_active).sort((a, b) => a.sort_order - b.sort_order).map((x) => ({ ...x, count: counts[x.id] || 0 })),
      platforms: status(), plans: PLANS.map((p) => ({ ...p, tracking: p.tracking === Infinity ? null : p.tracking })),
      features: { llm: llmEnabled(), vision: visionEnabled(), db: c.db.mode, persistent: c.db.persistent }, rates: { USD: RATES.USD },
      stats: { products: products.length, stores: new Set(products.flatMap((p) => (p.sources || []).map((s) => s.platform))).size },
    };
  });

  route('GET', '/home', async (c) => {
    const { products, catMap } = await loadCatalog(c.db);
    const cards = products.map((p) => card(p, catMap));
    return {
      trending: [...cards].sort((a, b) => (b.views + b.review_count / 50) - (a.views + a.review_count / 50)).slice(0, 8),
      deals: [...cards].sort((a, b) => b.discount_pct - a.discount_pct).slice(0, 4),
    };
  });

  route('GET', '/products', async (c) => {
    const { products, catMap } = await loadCatalog(c.db);
    const q = String(c.query.q || '').trim().slice(0, 100);
    const res = searchProducts(products, catMap, { ...c.query, q });
    if (q && res.page === 1) await c.db.insert('history', { user_id: c.user?.id ?? null, query: q, results: res.total, kind: 'search' });
    const brands = [...new Set(products.map((p) => p.brand).filter(Boolean))].sort();
    return { ...res, q, brands };
  });

  route('GET', '/suggest', async (c) => {
    const { products, catMap } = await loadCatalog(c.db);
    const q = String(c.query.q || '').trim().slice(0, 60);
    if (q.length < 2) return { items: [] };
    return { items: searchProducts(products, catMap, { q, per: 6 }).items.map((p) => ({ id: p.id, name: p.name, image: p.image, lowest_pkr: p.lowest_pkr })) };
  });

  route('GET', '/products/:id', async (c) => {
    const id = int(c.params.id, 0);
    const p = await c.db.get('products', id);
    if (!p || (!p.is_active && c.user?.role !== 'admin')) throw new HttpError(404, 'Product not found.');
    await c.db.increment('products', id, 'views');
    const { products, catMap } = await loadCatalog(c.db);
    const comp = comparableFromProduct(p, catMap.get(p.category_id));
    const related = products.filter((x) => x.id !== id && x.category_id === p.category_id).slice(0, 4).map((x) => card(x, catMap));
    // price history for the chart = cheapest price per date across all stores
    const byDate = new Map();
    for (const o of comp.offers) for (const h of o.history || []) byDate.set(h.d, Math.min(byDate.get(h.d) ?? Infinity, h.p * (o.price_pkr / (o.price || 1))));
    const history = [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([d, p2]) => ({ d, p: Math.round(p2) }));
    let is_favorite = false, tracking = null;
    if (c.user) {
      is_favorite = (await c.db.list('favorites', { user_id: c.user.id, product_id: id })).length > 0;
      tracking = (await c.db.list('tracking', { user_id: c.user.id, product_id: id }))[0] || null;
    }
    return { product: { ...comp, views: (p.views || 0) + 1, is_active: p.is_active }, history, related, is_favorite, tracking };
  });
}
