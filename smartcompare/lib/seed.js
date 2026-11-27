// Minimal first-run data: the 6 categories and ONE admin account. No fake products, users or payments.
import { hashPassword } from './auth.js';
import { emailKey } from '../public/js/validators.js';
import { isDuplicate } from './util.js';

const U = (id) => `https://images.unsplash.com/${id}?w=600&q=80`;
export const CATEGORIES = [
  ['Smartphones', 'smartphones', '📱', 'Mobile phones and accessories', 'photo-1511707171634-5f897ff02aa9'],
  ['Laptops', 'laptops', '💻', 'Notebooks, ultrabooks and gaming laptops', 'photo-1541807084-5c52b6b3adef'],
  ['Audio', 'audio', '🎧', 'Headphones, earbuds and speakers', 'photo-1505740420928-5e560c06d30e'],
  ['Wearables', 'wearables', '⌚', 'Smart watches and fitness bands', 'photo-1434493789847-2f02dc6ca35d'],
  ['Tablets', 'tablets', '📟', 'iPads and Android tablets', 'photo-1544244015-0df4b3ffc6b0'],
  ['Gaming', 'gaming', '🎮', 'Consoles, accessories and PC gaming', 'photo-1578303512597-81e6cc155b3e'],
];

export const DEFAULT_ADMIN = { email: 'admin@smartcompare.com', password: 'admin123' };

export async function seedBasics(store) {
  if ((await store.count('categories')) === 0) {
    for (const [i, [name, slug, icon, description, img]] of CATEGORIES.entries()) {
      try { await store.insert('categories', { name, slug, icon, description, image: U(img), sort_order: i + 1, is_active: true }); }
      catch (e) { if (!isDuplicate(e)) throw e; }       // another server instance seeded at the same moment
    }
  }
  if ((await store.count('users')) === 0) {
    const email = (process.env.ADMIN_EMAIL || DEFAULT_ADMIN.email).trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || DEFAULT_ADMIN.password;
    try { await store.insert('users', { name: 'Administrator', email, email_key: emailKey(email), password: await hashPassword(password), role: 'admin', plan: 'premium', is_active: true }); }
    catch (e) { if (!isDuplicate(e)) throw e; }
  }
  if (process.env.SEED_DEMO === '1') { const { loadDemoProducts } = await import('./demo-data.js'); await loadDemoProducts(store); }
}
