# SVK Works website — maintenance checklist

Read this before changing the site, and go through it again before every pull
request. A change is not done until every section that applies is ticked.
If something on this list doesn't apply, say why in the PR instead of skipping
it silently.

The site is static HTML on Netlify with serverless functions in
`netlify/functions/` and a Supabase database. Product data lives in
`data/products-data.js`. Checkout prices live in `netlify/functions/_pricing.js`.

---

## 0. Ground rules

- [ ] Work on the `claude/...` branch, never directly on `main`. Open a PR; the owner merges.
- [ ] CI runs only when started by hand (Actions tab). Don't add push/PR triggers.
- [ ] No preview deployments. Test locally with `python3 -m http.server` and a browser.
- [ ] Never commit customer personal data (names, emails, addresses, order lists, spreadsheets) to the repo.
- [ ] Never send email or post anything for the owner. Gmail = drafts only.
- [ ] Don't promise anything the product or business can't back up (see section 10).

---

## 1. Every change (always)

- [ ] `npm run cachebust` — **required whenever any JS or CSS file changes.** Netlify tells browsers to cache JS/CSS for a year; without new version stamps, visitors keep running the old code.
- [ ] `npm run image-dims` after adding or replacing images.
- [ ] `npm test` passes (currently 72 tests).
- [ ] `npm run check` passes (broken links/images/anchors across all pages + harness prices match calculators).
- [ ] `node --check` passes on every changed `.js` file.
- [ ] Every JSON-LD block on changed pages still parses (Product, FAQPage, Article, BreadcrumbList).
- [ ] **Sitemap**: new pages added to `sitemap.xml`; `<lastmod>` set to today on every page whose content changed (not only new pages). Product pages also go in `sitemap-products.xml`.
- [ ] Checked in a browser on **desktop and phone width**: no console errors, no horizontal scrolling, images load.
- [ ] Searched the whole repo for every other copy of anything you changed (names, prices, claims, links): `grep -rn "<text>" --include=*.html --include=*.js --include=*.xml --include=*.json .`
- [ ] PR description lists what changed, what was checked, and any step the owner must do (SQL to run, Merchant Center, etc.).

---

## 2. Adding or changing a product that can be bought

A sellable product is registered in **all** of these places. Missing one breaks checkout, search, Google or the menu.

- [ ] `data/products-data.js` entry: `id`, `name`, `slug`, `category`, `tags` (search words people actually type), `price`, `image`, `images`, `shortDesc`, `inStock`, `page`. Optional: `badge`, `featured`, `featuredFirst`, `stockCounted`.
- [ ] `data/products.json` (old fallback copy, only used if products-data.js fails to load) — keep in sync, or delete it in a dedicated PR.
- [ ] `netlify/functions/_pricing.js`:
  - [ ] `PRODUCT_PRICES` — **this is what Stripe and PayPal actually charge.** Must equal the page price.
  - [ ] `PRODUCT_WEIGHTS_OZ` — item weight (packaging is added automatically).
  - [ ] `STOCK_COUNTED_PRODUCT_IDS` — if the owner has a limited number to sell.
- [ ] Product page (copy `svk-speedlink.html` or `sequoia-alternator-adapter.html`):
  - [ ] `<title>` with the words people search for, meta description, canonical URL
  - [ ] Open Graph + Twitter tags (title, description, image, price)
  - [ ] Product JSON-LD: name, description, images, sku/mpn, brand, price, availability, shipping, return policy
  - [ ] BreadcrumbList and FAQPage JSON-LD that match the visible breadcrumb and FAQ
  - [ ] gallery, price, Add to Cart, quantity limit, stock badge (loads `js/auth.js` + Supabase if stock is shown)
  - [ ] link to International Shipping and Contact
- [ ] Google Shopping feed: `STATIC_PRODUCTS` in `netlify/functions/product-feed.js` (title, description, link, images, price, mpn, category, highlights, weight). Connectors are picked up automatically from products-data.
- [ ] Menu (`components/header.js`) and the category page card (e.g. `electronics.html`, `other-parts.html`, `connectors.html`).
- [ ] Homepage Featured row if it should be promoted (`featured` / `featuredFirst` in products-data).
- [ ] `sitemap.xml` + `sitemap-products.xml`.
- [ ] Admin → Product Stock lists it automatically (any product with a price); set the quantity there if stock-counted.
- [ ] Test: add to cart, cart total, and `validateCart()` returns the server price (a cart claiming $1 must be charged the real price).

## 3. Price change

- [ ] Harness: change `BASE_PRICE` in the calculator page, then `npm run sync-prices` (updates products-data, products.json, `_pricing.js` and the static cards).
- [ ] Any other product: page price, Add to Cart button text, Product JSON-LD `price`, OG/`product:price` tags, `products-data.js`, `products.json`, `_pricing.js`, `product-feed.js`.
- [ ] Bundles and "from" prices that include it.
- [ ] Invoice tool reads harness prices live from the calculator pages — nothing to change there, but open `invoice.html` once to confirm.

## 4. Harness calculator / options change

- [ ] Option prices in the calculator page (`mk4-supra.html`, `mk3-supra.html`, `sc300.html`, `*-universal-harness.html`) — same option, same price, on every page that offers it (unless intentionally different).
- [ ] Email order summary includes the option (`fields` list / email builder).
- [ ] Option thumbnails: `data-img` paths exist with **exact filename case** (the live server is case-sensitive). New photos: `npm run optimize-option-images`.
- [ ] Invoice tool (`invoice.html`) picks the change up — open it and check the item list.
- [ ] `npm run sync-prices` if a base price changed.

## 5. New page or article

- [ ] Title, meta description, canonical, OG/Twitter tags, BreadcrumbList JSON-LD.
- [ ] Linked from somewhere a visitor will find it (menu, footer, category page, related pages) — no orphan pages.
- [ ] `sitemap.xml` entry.
- [ ] Blog article: also add to `blogs` in `data/products-data.js` (newest first), `blog.xml` (RSS, update `lastBuildDate`), and link it from related posts/products. Article + FAQ JSON-LD.
- [ ] Footer/menu links added in `components/header.js` / `components/footer.js` (then cachebust).

## 6. Removing or renaming a product/page

- [ ] Remove it from: products-data.js, products.json, `_pricing.js`, `product-feed.js`, menu, category cards, homepage, sitemaps, search tags, FAQ answers, blog links, other product pages that mention it.
- [ ] `grep -rni "<name>"` comes back clean (except intended history).
- [ ] If the URL existed publicly, add a redirect in `netlify.toml` instead of leaving a 404.
- [ ] `npm run check` (no broken links to the removed page).

## 7. Images

- [ ] Web format (`.webp` preferred), sized for how it's shown: product photos ≤1400px, option thumbnails ≤512px. `npm run optimize-images` / `npm run optimize-option-images`.
- [ ] No `/` or odd characters in filenames; filename case matches every reference exactly.
- [ ] Descriptive `alt` text with the product name.
- [ ] `npm run image-dims` so width/height are set.

## 8. Database (Supabase)

- [ ] Schema changes go in a new `netlify/supabase-*-migration.sql` file, safe to re-run (`if not exists`, `on conflict do nothing`).
- [ ] Row Level Security on every new table; admin-only tables use `auth_is_admin()`; never expose a table publicly by accident.
- [ ] Server-only functions: `revoke ... from public, anon, authenticated; grant execute ... to service_role`.
- [ ] Tell the owner to run the SQL in Supabase **before** merging code that needs it, and what happens if they don't.
- [ ] Code keeps working (with a clear message) if the SQL hasn't been run yet.

## 9. Checkout, payments, shipping, orders

- [ ] Prices and totals are always computed server-side in `_pricing.js` — never trust a price from the browser.
- [ ] Stripe and PayPal both go through `validateCart()`; any new product rule goes there.
- [ ] Paid-order side effects (stock, used parts, discounts) live in `netlify/functions/_finalize.js`; cancellations in `admin-update-order.js` undo them.
- [ ] International orders are quoted by email (checkout blocks the `international` option) — keep `international-shipping.html`, FAQ, Terms and checkout wording consistent with that.
- [ ] Add or update tests in `tests/` for any pricing, stock or order rule.

## 10. Claims, policies and consistency

- [ ] Warranty is **1 year from delivery** everywhere (Terms, product pages, invoices, homepage strip).
- [ ] Returns: Terms — 30 days unused for kits/accessories, buyer pays return shipping; no returns on custom harnesses. Product schema `returnFees` must match.
- [ ] Lead time / shipping time statements match reality (harnesses "5–7 weeks", in-stock items "1–2 business days").
- [ ] Prices match everywhere they appear (page, card, schema, feed, checkout, invoice).
- [ ] Only state features that work today. Planned/untested features are left out or clearly labelled "coming soon".
- [ ] **SVK SpeedLink**: never "plug-and-play" (universal, one 8-pin plug, set up from a phone); no internal part names (say "satellite speed"); no tunnel/lost-signal guarantees; only the JDM Supra MK4 setting is marked "Tested by SVK".
- [ ] Discontinued products (SVK Pulse, SVK OBDII, SVK PSP Bundle) appear nowhere.
- [ ] Don't name supplier brands for white-label parts.
- [ ] Customs paperwork must show the real price paid.

## 11. SEO and Google

- [ ] Each page has one `<h1>`, a unique `<title>` (≈60 chars, main keyword first) and a unique meta description (≈155 chars).
- [ ] Structured data matches what's visible on the page.
- [ ] Internal links from related pages to anything new.
- [ ] Site search finds it: open `search.html?q=<keyword>` for the words customers would use.
- [ ] After merge (owner): Search Console → request indexing for new/changed key pages; resubmit `sitemap.xml`. Merchant Center → product shows without warnings within 1–2 days.

## 12. Before opening the PR

- [ ] Sections 1–11 checked; anything skipped is explained.
- [ ] `npm test`, `npm run check`, `npm run cachebust` (no further changes), `npm run sync-prices -- --check`.
- [ ] Browser check of every changed page on desktop and phone.
- [ ] PR description: what changed, how it was checked, owner action items (SQL, Search Console, Merchant Center, stock quantity).

## 13. After the owner merges

- [ ] Confirm the PR merged; reset the working branch to `main`.
- [ ] Remind the owner of any pending manual steps from the PR.
- [ ] The weekly "Weekly site check" workflow (Mondays) re-runs the link and price checks and emails on failure.
