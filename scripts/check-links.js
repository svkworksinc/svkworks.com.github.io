#!/usr/bin/env node
/*
 * Broken link & image check for the whole site.
 *
 * Scans every .html page (plus the shared header/footer components) and
 * checks that each local link, image, script, stylesheet and calculator
 * thumbnail points at a file that exists, and that #anchors on local pages
 * exist too. External links (http/https) aren't fetched.
 *
 *   npm run check-links
 *
 * Exits 1 and lists every problem when something is broken.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.git', '.github', 'netlify', 'scripts', 'tests']);
// Pages that are internal tools/drafts and not linked from the live site.
const SKIP_PAGES = /^(design-|test-)/;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (e.name.endsWith('.html') && !SKIP_PAGES.test(e.name)) out.push(full);
  }
  return out;
}

const pages = walk(ROOT);
const sources = [
  ...pages,
  path.join(ROOT, 'components/header.js'),
  path.join(ROOT, 'components/footer.js'),
].filter(f => fs.existsSync(f));

const idCache = new Map();
function idsIn(file) {
  if (!idCache.has(file)) {
    const html = fs.readFileSync(file, 'utf8');
    idCache.set(file, new Set([...html.matchAll(/\b(?:id|name)=["']([^"']+)["']/g)].map(m => m[1])));
  }
  return idCache.get(file);
}

const ATTR_RE = /\b(src|href|data-img|poster)\s*=\s*"([^"]*)"/g;
const SRCSET_RE = /\bsrcset\s*=\s*"([^"]*)"/g;
const CSS_URL_RE = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;

const problems = [];
let checked = 0;

function check(file, ref, attr) {
  ref = ref.trim();
  if (!ref || /^(https?:|mailto:|tel:|sms:|javascript:|data:|blob:|#$|\/\/)/i.test(ref)) return;
  if (/\$\{|\{\{|<%/.test(ref)) return; // template placeholders built at runtime
  const [pathPart, hash] = ref.split('#');
  const cleanPath = pathPart.split('?')[0];
  const fromComponent = file.includes(`${path.sep}components${path.sep}`);

  let target;
  if (!cleanPath) target = fromComponent ? null : file; // "#anchor" on the same page
  else {
    let decoded;
    try { decoded = decodeURIComponent(cleanPath); } catch (_) { decoded = cleanPath; }
    const base = decoded.startsWith('/') || fromComponent ? ROOT : path.dirname(file);
    target = path.join(base, decoded.replace(/^\//, ''));
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    else if (!fs.existsSync(target) && !path.extname(target) && fs.existsSync(target + '.html')) target += '.html'; // pretty URLs
  }
  checked++;
  const where = path.relative(ROOT, file);
  if (target && !fs.existsSync(target)) {
    problems.push(`${where}: missing file for ${attr}="${ref}"`);
    return;
  }
  // Only check anchors on links between pages; skip in-page widget hashes like "#".
  if (hash && target && target.endsWith('.html') && attr === 'href' && !idsIn(target).has(hash)) {
    problems.push(`${where}: link "${ref}" points to #${hash}, which doesn't exist on that page`);
  }
}

for (const file of sources) {
  const html = fs.readFileSync(file, 'utf8')
    // ignore code inside <script> blocks of pages (JS strings aren't links); component files are templates and stay
    .replace(file.endsWith('.html') ? /<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi : /$^/, '');
  for (const m of html.matchAll(ATTR_RE)) {
    if (m[1] === 'href' && /<link[^>]*rel="(?:preconnect|dns-prefetch|canonical|alternate)"/.test(html.slice(Math.max(0, m.index - 120), m.index + m[0].length))) continue;
    check(file, m[2], m[1]);
  }
  for (const m of html.matchAll(SRCSET_RE)) m[1].split(',').forEach(part => check(file, part.trim().split(/\s+/)[0], 'srcset'));
  for (const m of html.matchAll(CSS_URL_RE)) check(file, m[1], 'url()');
}

if (problems.length) {
  console.error(`[check-links] ${problems.length} broken link(s)/image(s) found:\n  ` + [...new Set(problems)].join('\n  '));
  process.exit(1);
}
console.log(`[check-links] OK — ${checked} local links and images checked across ${pages.length} pages.`);
