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
- [ ] `npm test` passes (currently 77 tests).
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

## 12. Forms, emails and customer messages

- [ ] Contact form (`contact.html`, Web3Forms) and harness calculator "email my build" still send — submit a test and confirm it arrives.
- [ ] New form fields are included in the email the owner receives.
- [ ] Order emails (`netlify/functions/_email.js`: invoice, order status, new-order admin alert) show the right product names, prices, totals and links after any product or checkout change.
- [ ] Order status wording matches the admin flow (pending → in progress → shipped → complete / cancelled with refund).
- [ ] Customer-facing replies are drafts only; never quote a price that isn't on the site or in a written quote.

## 13. Security and secrets

- [ ] No API keys, passwords or tokens in the repo, page source or commits. Server keys live in Netlify environment variables (`STRIPE_*`, `PAYPAL_*`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `SHIPPO_API_KEY`, `UPS_*`, `SENTRY_DSN`). Only the Supabase **anon** key may appear in browser code.
- [ ] Admin pages (`admin*.html`, `invoice.html`, `product-invoice.html`) check `SVKAuth.isAdmin()` before showing anything, and the data behind them is protected by Row Level Security — hiding a button is not security.
- [ ] New serverless functions validate every input, reject unknown product ids, and never return secrets or other customers' data in errors.
- [ ] Rate limiting (`_ratelimit.js`) applied to any new public endpoint that sends email or creates orders.
- [ ] User-supplied text inserted into HTML is escaped (no raw `innerHTML` from form fields or the database).
- [ ] Payment webhooks keep verifying signatures (`STRIPE_WEBHOOK_SECRET`, `PAYPAL_WEBHOOK_ID`).

## 14. Accessibility

- [ ] Every image has meaningful `alt` text (empty `alt=""` only for decoration).
- [ ] Buttons and links have readable labels (icon-only buttons have `aria-label`).
- [ ] Form inputs have labels; error messages say what to fix.
- [ ] Text contrast is readable on the dark theme; links are distinguishable.
- [ ] Menus, accordions, galleries and modals work with the keyboard (Tab / Enter / Esc).

## 15. Speed (especially on phones)

- [ ] The main image on a page loads first (`fetchpriority="high"` / preload); everything below the fold has `loading="lazy"`.
- [ ] No new image over ~200 KB without a reason; no full-size photos used as thumbnails.
- [ ] No new render-blocking scripts in `<head>`; site scripts use `defer`.
- [ ] Measure a changed product page on a phone-sized screen: total page weight and that the first screen appears quickly.

## 16. Admin tools and internal data

- [ ] Invoice tool (`invoice.html`) still loads its item list (it reads options live from the calculator pages and Relay Box / Fan Relay from the 1UZ page) and saves to the database.
- [ ] Product invoice tool (`product-invoice.html`) item list covers new products.
- [ ] Admin → Product Stock, Parts Catalog, Used Parts and Discounts pages still load and save.
- [ ] Remove temporary test items when done (e.g. `svk-live-payment-test` in `_pricing.js`, its weight entry and `DIGITAL_PRODUCT_IDS` entry).
- [ ] Customer lists, expense reports and other business data stay out of the repo (deliver as private files/sheets).

## 17. Privacy and legal

- [ ] `privacy-policy.html` updated when the site starts collecting new data, adds a new third-party service (analytics, chat, ads pixels) or new local storage.
- [ ] `terms.html` updated when shipping, returns, warranty, payment or international terms change — and every page that repeats those terms matches.
- [ ] Copyright year and business details (name, email, Houston TX) correct in the footer.
- [ ] Ship-from address in Netlify settings (`SHIP_FROM_*`, used for shipping rates and labels) matches the current address.

## 18. Analytics and tracking

- [ ] Cart and purchase events still fire with the right product id, name, price and quantity after product or checkout changes (`js/cart.js`).
- [ ] New key pages and buttons (e.g. "Add to Cart" on a new product) are trackable.
- [ ] Error monitoring (Sentry in `netlify/functions/_sentry.js`) still wraps new functions.

## 19. Recurring maintenance

**Weekly**
- [ ] Weekly site check workflow result (Actions tab) is green.
- [ ] Stock counts on Admin → Product Stock match what's on the shelf.
- [ ] New build requests / contact messages answered; unpaid quotes followed up (drafts).

**Monthly**
- [ ] `npm audit` — update dependencies with security fixes (test checkout afterwards).
- [ ] Google Search Console: coverage errors, pages not indexed, mobile usability.
- [ ] Google Merchant Center: disapproved products, price/availability mismatches.
- [ ] Spot-check checkout end to end (card and PayPal) with a real low-value order or test mode.
- [ ] Lead times, "in stock" badges and shipping times still true.
- [ ] Remove or update anything marked "coming soon" that has launched or been dropped.

**Seasonal / yearly**
- [ ] Holiday shipping cut-off notice (Nov–Dec) and removal afterwards.
- [ ] `priceValidUntil` in Product JSON-LD is still in the future (currently 2027-12-31).
- [ ] Footer copyright year.
- [ ] Supabase backup/export of orders, invoices and stock.

## 20. Before opening the PR

- [ ] Sections 1–19 checked; anything skipped is explained.
- [ ] `npm test`, `npm run check`, `npm run cachebust` (no further changes), `npm run sync-prices -- --check`.
- [ ] Browser check of every changed page on desktop and phone.
- [ ] PR description: what changed, how it was checked, owner action items (SQL, Search Console, Merchant Center, stock quantity).

## 21. After the owner merges

- [ ] Confirm the PR merged; reset the working branch to `main`.
- [ ] Remind the owner of any pending manual steps from the PR.
- [ ] The weekly "Weekly site check" workflow (Mondays) re-runs the link and price checks and emails on failure.
