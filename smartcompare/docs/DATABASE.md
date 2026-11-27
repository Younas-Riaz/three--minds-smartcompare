# SmartCompare database

17 relational tables. The structure is defined once in `lib/schema.js`; the app creates the tables itself on the first start
(PostgreSQL on Vercel/Neon, or a local SQLite file for development). The ready-made SQL is in [`database/schema.sql`](../database/schema.sql) —
you can also paste it into the Neon / Supabase **SQL Editor**.

## Diagram

```mermaid
erDiagram
  users ||--o{ favorites : saves
  users ||--o{ tracking : "sets price alert"
  users ||--o{ notifications : receives
  users ||--o{ comparisons : saves
  users ||--o{ subscriptions : buys
  users ||--o{ payments : pays
  users ||--o{ search_history : searches
  users ||--o{ chat_messages : chats
  users ||--o{ admin_logs : "admin actions"
  categories ||--o{ products : contains
  products ||--o{ product_specs : has
  products ||--o{ product_sources : "sold by stores"
  product_sources ||--o{ price_history : "price over time"
  products ||--o{ favorites : "saved as"
  products ||--o{ tracking : "tracked in"
  subscriptions ||--o{ payments : "paid by"

  users { int id PK
    text name
    text email
    text email_key UK "gmail dots and +tag removed"
    text password "scrypt hash"
    text role "user | admin"
    text plan "free | basic | premium"
    bool is_active }
  categories { int id PK
    text name
    text slug UK }
  products { int id PK
    text name
    int category_id FK
    real rating
    int views
    bool is_active }
  product_sources { int id PK
    int product_id FK
    text platform
    real price
    text currency }
  price_history { int id PK
    int source_id FK
    text recorded_on
    real price }
```

## Tables

| Table | Purpose |
|-------|---------|
| `users` | Accounts. `email_key` is unique so `a.b@gmail.com` and `ab+x@gmail.com` cannot create two accounts. |
| `categories` | Product categories. A category that still has products cannot be deleted (`RESTRICT`). |
| `products` | Catalogue products added by the admin. |
| `product_specs` | Specification rows (key / value) of a product. |
| `product_sources` | Price of a product in each store. Unique per product + store. |
| `price_history` | Price points over time (price chart). |
| `favorites` | Saved products. Unique per user + product. |
| `tracking` | Price alerts (target price). Unique per user + product. |
| `notifications` | In-app notifications. |
| `search_history` | Searches, shown in the dashboard and admin charts. |
| `comparisons` | Saved comparisons. Live (Amazon/eBay/…) items are kept in the `items` JSON column. |
| `contacts` | Contact-form messages. |
| `subscriptions`, `payments` | Plans and (sandbox) payments. No card data is stored. |
| `chat_messages` | Chatbot conversation log (admin → Chatbot logs). |
| `admin_logs` | Audit trail of admin actions. |
| `settings` | Key/value settings. **API keys are stored encrypted** (AES-256-GCM, key derived from `AUTH_SECRET`). |

## Rules enforced by the database

* Foreign keys with `ON DELETE CASCADE`: deleting a user removes their favourites, alerts, notifications and saved comparisons; deleting a product removes its specs, store prices, history, favourites and alerts.
* `payments`, `search_history`, `chat_messages` and `admin_logs` keep their rows when a user is deleted (`ON DELETE SET NULL`).
* `CHECK` rules for `role`, `plan`, message `status` and chat `role`.
* Indexes on every foreign key and on the columns used for filtering.

## Backup

Admin → **Database** → *Download backup (JSON)* exports every table (password hashes and API keys are left out).
