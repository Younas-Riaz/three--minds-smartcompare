// One entry point for the 4 live stores: Amazon, eBay, Etsy, Shopify  (+ generic web-page fallback)
import * as amazon from './amazon.js';
import * as ebay from './ebay.js';
import * as etsy from './etsy.js';
import * as shopify from './shopify.js';
import { fetchPageOffer } from './generic.js';
import { fetchPublic } from '../net.js';
import { similarity, sameProduct, cleanTitle, words } from '../text.js';
import { toPKR } from '../fx.js';
import { now } from '../util.js';
import { cfg } from '../settings.js';

export const PROVIDERS = { amazon, ebay, etsy, shopify };
export const PLATFORM_IDS = Object.keys(PROVIDERS);

const DEEPLINK = {
  amazon: (q) => `https://${cfg('AMAZON_MARKETPLACE') || 'www.amazon.com'}/s?k=${encodeURIComponent(q)}`,
  ebay: (q) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`,
  etsy: (q) => `https://www.etsy.com/search?q=${encodeURIComponent(q)}`,
  shopify: () => '',
};

export function status() {
  return PLATFORM_IDS.map((id) => {
    const m = PROVIDERS[id].meta;
    return { id, name: m.name, configured: m.configured(), mode: m.configured() ? m.mode : 'needs API key (deep-link fallback)' };
  });
}

/** Detect which store a URL belongs to and pull out the product id. */
export function detect(raw) {
  let u; try { u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const full = u.toString();
  if (/(^|\.)amazon\.[a-z.]+$/.test(host) || ['amzn.to', 'a.co', 'amzn.com', 'amzn.eu'].includes(host)) return { platform: 'amazon', id: amazon.parseUrl(full), url: full, short: !/amazon\./.test(host) };
  if (/(^|\.)ebay\.[a-z.]+$/.test(host) || host === 'ebay.us') return { platform: 'ebay', id: ebay.parseUrl(full), url: full, short: host === 'ebay.us' };
  if (/(^|\.)etsy\.com$/.test(host)) return { platform: 'etsy', id: etsy.parseUrl(full), url: full };
  if (host.endsWith('.myshopify.com') || /\/products\/[^/]+/.test(u.pathname)) return { platform: 'shopify', id: shopify.parseProductUrl(full)?.handle || null, url: full };
  return { platform: 'web', id: null, url: full };
}

const finish = (o) => ({ icon: '', shipping: o.shipping || '—', ...o, live: true, source: o.source || 'api', fetched_at: now() });

function slugTitle(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    const cand = parts.find((p) => /[a-z]{3,}-[a-z]{3,}/i.test(p)) || '';
    return decodeURIComponent(cand).replace(/[-_]+/g, ' ').trim();
  } catch { return ''; }
}

/** Link -> one live offer. Never throws for "site blocked" cases: returns a partial offer instead. */
export async function resolveUrl(raw) {
  raw = String(raw || '').trim();
  if (!/^https?:\/\//i.test(raw) && !/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]|$)/i.test(raw)) throw Object.assign(new Error('That does not look like a product link. Paste the full URL, e.g. https://www.amazon.com/dp/…'), { status: 400 });
  let d = detect(raw);
  if (!d) throw Object.assign(new Error('That does not look like a valid link.'), { status: 400 });
  if (d.short) {                                       // expand amzn.to / ebay.us short links
    try { const r = await fetchPublic(d.url, { timeout: 6000, maxBytes: 20_000 }); d = detect(r.url) || d; } catch { /* keep original */ }
  }
  const P = PROVIDERS[d.platform];
  const notes = [];
  let offer = null;

  if (P && P.meta.configured() && d.platform !== 'shopify') {
    try { offer = await P.fetchByUrl(d.url); } catch (e) { notes.push(`${P.meta.name} API: ${e.message}`); }
  }
  if (!offer && d.platform === 'shopify') {
    try { offer = await shopify.fetchByUrl(d.url); } catch (e) { notes.push(e.message); }
  }
  if (!offer) {
    try {
      const p = await fetchPageOffer(d.url);
      offer = {
        platform: P?.meta.name || new URL(d.url).hostname.replace(/^www\./, ''), title: p.title, brand: p.brand, image: p.image,
        price: p.price || 0, currency: p.currency || 'USD', rating: p.rating ?? null, review_count: p.review_count || 0,
        availability: p.availability || 'unknown', url: p.url, description: p.description, source: 'page', external_id: d.id || '',
      };
    } catch (e) { notes.push(e.message); }
  }
  if (!offer || !offer.title) {                         // last resort: show what we can infer from the link itself
    offer = { platform: P?.meta.name || new URL(d.url).hostname.replace(/^www\./, ''), title: slugTitle(d.url) || `${P?.meta.name || 'Product'} item ${d.id || ''}`.trim(), image: '', price: 0, currency: 'USD', url: d.url, source: 'link', external_id: d.id || '', availability: 'unknown' };
  }
  const o = finish(offer);
  o.partial = !(o.price > 0);
  return { offer: o, platform: d.platform, notes };
}

/** Search the chosen platforms in parallel. */
export async function searchLive(query, ids = PLATFORM_IDS) {
  const q = String(query || '').trim().slice(0, 120);
  const chosen = ids.filter((i) => PROVIDERS[i]);
  const notes = {};
  const results = await Promise.allSettled(chosen.map(async (id) => {
    const P = PROVIDERS[id];
    if (!P.meta.configured()) { notes[id] = { ok: false, configured: false, count: 0, deeplink: DEEPLINK[id](q), error: 'API key not set - open the search on the store instead.' }; return []; }
    const items = await P.search(q);
    notes[id] = { ok: true, configured: true, count: items.length, deeplink: DEEPLINK[id](q) };
    return items;
  }));
  const offers = [];
  results.forEach((r, i) => {
    const id = chosen[i];
    if (r.status === 'fulfilled') {
      r.value.map(finish).sort((a, b) => similarity(q, b.title) - similarity(q, a.title)).slice(0, 5).forEach((o) => offers.push({ ...o, match: Math.round(similarity(q, o.title) * 100) }));
    } else notes[id] = { ok: false, configured: true, count: 0, deeplink: DEEPLINK[id](q), error: String(r.reason?.message || r.reason).slice(0, 200) };
  });
  return { query: q, offers, notes };
}

/** An accessory (cover, case, stand…) costs a fraction of the real product - never treat those as the same item */
export function priceClose(a, b) {
  const x = toPKR(a.price, a.currency), y = toPKR(b.price, b.currency);
  if (!x || !y) return true;
  const r = x / y; return r >= 0.4 && r <= 2.5;
}

/** Group live offers into comparable "products" (same product on different stores merges into one row) */
export function groupOffers(offers) {
  const groups = [];
  for (const o of offers) {
    const g = groups.find((x) => x.offers.every((y) => y.platform !== o.platform) && sameProduct(x.name, o.title) && priceClose(x.offers[0], o));
    if (g) g.offers.push(o); else groups.push({ name: o.title, brand: o.brand, image: o.image, offers: [o] });
  }
  return groups;
}

export function liveToComparable(g) {
  const offers = g.offers.slice().sort((a, b) => toPKR(a.price, a.currency) - toPKR(b.price, b.currency));
  const best = offers[0];
  return {
    key: `x${Math.abs([...(best.url || best.title)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7))}`, kind: 'live', name: g.name, brand: g.brand || best.brand || '',
    image: g.image || offers.find((o) => o.image)?.image || '', description: best.description || '', rating: best.rating ?? offers.find((o) => o.rating)?.rating ?? null,
    review_count: best.review_count || 0, url: best.url, offers,
  };
}

export { cleanTitle, words };
