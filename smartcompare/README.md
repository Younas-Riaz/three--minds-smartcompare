# SmartCompare v4 — Node.js · PostgreSQL · Vercel · GitHub

Compare any product across **Amazon, eBay, Etsy, Shopify** (live) — by **name, 2-3 product links, or a photo** — with a transparent **Smart Score**, price alerts, dashboard, admin panel and an **AI-ready chatbot** (English + Roman Urdu).

```
smartcompare/
├─ api/index.js         Vercel serverless entry (all /api/* requests)
├─ lib/                 backend: router, routes/, db.js + schema.js (database), settings.js (API keys), email.js, llm.js, nlp.js, knowledge.js, providers/
├─ public/              frontend (SPA, vanilla ES modules, no build step)
├─ config/api-keys.js   optional place to write API keys (see section 4 – careful with public repos)
├─ database/schema.sql  the whole database as SQL      docs/DATABASE.md  diagram + table list
├─ tests/               npm test  (database + API + chatbot + store parsers)
├─ dev-server.js        local server only            vercel.json   Vercel settings
└─ .env.example         every setting explained
```

## 1. Run on your PC

```bash
node -v          # needs Node 22.13 or newer
npm run dev      # → http://localhost:3000     (no npm install needed)
```
Data is saved in `.data/smartcompare.sqlite`, so the local copy keeps users and products between restarts.

**First admin login:** `admin@smartcompare.com` / `admin123`. The site shows a warning until you change the password
(Dashboard → Settings). To start with your own admin, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` *before the first start* (see `.env.example`).

## 2. Put it online: GitHub → Vercel (+ database)

1. Push the project to GitHub. (If the files are inside a folder like `smartcompare/`, set Vercel → *Settings → Build and Deployment → Root Directory* to that folder.)
2. Vercel → **Add New → Project** → import the repo. **Framework Preset = Other.** Deploy.
3. **Database (this is what makes data permanent):** Vercel project → **Storage → Create → Neon (Postgres)** → *Connect to project* (tick Production). Vercel adds `DATABASE_URL` automatically.
4. **Settings → Environment Variables:** add `AUTH_SECRET` = any long random text.
5. **Deployments → ⋯ → Redeploy.**
6. Open `your-site.vercel.app/api/health`. You should see `"db":"postgres"` and `"ok":true`. If it shows an error text, that text tells you what is wrong.

The tables are created automatically on the first request. Admin → **Database** shows the status, the 17 tables, a setup checklist and a backup button.

> No `DATABASE_URL` = *demo mode*: the site works but everything resets when Vercel restarts the function. A yellow banner tells you so.

## 3. The database

Real relational tables (primary keys, foreign keys with cascade rules, unique rules, indexes) – see [`docs/DATABASE.md`](docs/DATABASE.md) for the diagram and [`database/schema.sql`](database/schema.sql).
Works on **PostgreSQL** (Neon, Vercel Postgres, Supabase) and on **SQLite** (local). Passwords are scrypt hashes; saved API keys are AES-256-GCM encrypted.

## 4. API keys — three ways (all optional, add them whenever you like)

| Way | How | Good for |
|-----|-----|----------|
| **Admin panel** (recommended) | Log in as admin → **API keys** → paste → *Save* → *Test connection* | No redeploy, nothing in GitHub |
| **Vercel environment variables** | Project → Settings → Environment Variables (names in `.env.example`) | Production secrets |
| **`config/api-keys.js`** | Type the keys inside the file | Private local use only. ⚠ Never commit real keys to a **public** GitHub repo |

Priority: Admin panel → environment variable → config file.

| Service | What you need |
|---------|---------------|
| **Shopify** | Nothing. Product links of any Shopify store work; list stores in *SHOPIFY_STORES* to search them by name. |
| **Amazon** | Creators API (the old PA-API 5 is retired) – Credential ID, secret, partner tag. Needs an Amazon Associates account. |
| **eBay** | Browse API – App ID + Cert ID from developer.ebay.com (Production). |
| **Etsy** | Open API v3 – API keystring (+ shared secret if shown). |
| **AI (chatbot + photo)** | **One** key is enough. **Google Gemini has a free tier** → aistudio.google.com/apikey. Also supported: Claude, Groq, OpenRouter, OpenAI. |

Without a key the site never invents prices: that store shows “API key needed” plus a link that opens the search on the store.

## 5. Compare by 2-3 links

*Compare → Product link*: paste 2 or 3 links (Amazon, eBay, Etsy, Shopify, or any product page). They are read and put into one side-by-side table automatically.
With one link the site also finds the same product on the other stores. If a shop blocks automatic reading, type the price in the card and it joins the table.

## 6. Login rules

* Email: strict syntax check as you type, Gmail rules (6-30 letters/numbers before `@gmail.com`, no leading/double dots), typo help (`gmial.com` → *Did you mean gmail.com?*), disposable addresses blocked, and a DNS check that the domain can really receive mail. `a.b@gmail.com`, `ab@gmail.com` and `ab+shop@gmail.com` are the same Gmail account, so duplicates are impossible.
* Password: 8+ characters with a letter and a number; very common passwords are refused.

## 7. The chatbot

Works **without any key**: shopping questions, tech glossary (*What is OLED? SSD vs HDD? RAM kya hota hai?*), buying guides, discount / percentage / unit / currency calculators, jokes, time — in English and Roman Urdu — plus Wikipedia and DuckDuckGo answers for “what is / who is” questions.
Add an AI key (section 4) and it answers **any** question, remembers the conversation and replies in the user's language.

## 8. What was removed

The 12 fake sample products, the demo users/payments/messages, and the Help, Privacy and Terms pages. The database now starts with only the 6 categories and one admin.
Want the samples back for a demo? Admin → Database → **Load sample products**, or set `SEED_DEMO=1`.

## 9. Tests

```bash
npm test     # database (25 checks) + API / auth / admin / chatbot / store parsers (243 checks); external stores are mocked
```

## 10. Troubleshooting

| Problem | Fix |
|---------|-----|
| `500 FUNCTION_INVOCATION_FAILED` on the home page | Never keep `server.js`, `app.js` or `index.js` in the repo root (the local server is `dev-server.js`). Framework Preset must be *Other*. |
| `404 NOT_FOUND` | The files are inside a sub-folder → set Root Directory (step 1). Check Deployment → *Source* shows `public/index.html`. |
| `/api/health` shows a database error | Check `DATABASE_URL` (Storage → Neon → connected to this project) and redeploy. |
| Yellow “Demo mode” banner | `DATABASE_URL` is missing (step 3). |
| Saved API keys disappeared / “Not set” | `AUTH_SECRET` was changed – saved keys are encrypted with it. Enter them again. |

---

### Roman Urdu — jaldi guide
1. **Local:** `npm run dev` → `localhost:3000`. Admin: `admin@smartcompare.com` / `admin123` (foran badal dein).
2. **Online:** GitHub → Vercel (Framework **Other**) → **Storage → Neon Postgres** connect → `AUTH_SECRET` env daalein → **Redeploy**. `/api/health` par `"db":"postgres"` aana chahiye.
3. **API keys:** Admin login → **API keys** page → keys paste karein → Save → *Test connection*. Code ya GitHub mein keys likhne ki zaroorat nahi.
4. **Chatbot har sawal ka jawab de:** Admin → API keys → **Gemini** ki free key daalein (aistudio.google.com/apikey).
5. **Compare:** Compare page → *Product link* → 2 ya 3 links paste karein → table khud ban jata hai.
6. **Email:** Gmail ki sahi spelling zaroori hai (jaise `name123@gmail.com`); galat ya fake domain accept nahi hota.
