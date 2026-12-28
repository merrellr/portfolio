// Indexability and route checks for portfolio.productadvisory.co (see the Search Console checklist in the
// productadvisory-site repo, docs/search_console_audit.md). Every sitemap address (clean, like /work) is a real public
// page whose canonical is that address; noindex pages are not listed and carry no canonical; robots.txt names this
// host's sitemap; the old Google Sites links in 404.html land on real pages in one hop; and the Contact page keeps its
// portrait removed.
// Run:  node tests/indexability.test.mjs        (no dependencies)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const has = (f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile();
const host = read('CNAME').trim(), SITE = 'https://' + host + '/';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('PASS  ' + label); } else { fail++; console.log('FAIL  ' + label + (extra ? '   [' + extra + ']' : '')); } };
const fileFor = (u) => { const p = u.replace(/^https:\/\/[^/]+\//, '').split(/[?#]/)[0].replace(/\/$/, ''); return [p ? p + '.html' : 'index.html', p + '/index.html', p].find((f) => f && has(f)); };
const noindex = (h) => /<meta name="robots" content="[^"]*noindex/.test(h);
const canon = (h) => (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));

console.log('== sitemap addresses are public routes ==');
const xml = read('sitemap.xml'), locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
t('the sitemap has entries, all on this host', locs.length > 0 && locs.every((u) => u.startsWith(SITE)), host);
t('every sitemap address is a page that exists', locs.every(fileFor), locs.filter((u) => !fileFor(u)).join());
t('no sitemap address says noindex', locs.filter(fileFor).every((u) => !noindex(read(fileFor(u)))));
t('each sitemap address is its own page\u2019s canonical, without .html', locs.filter(fileFor).every((u) => canon(read(fileFor(u))) === u && !/\.html$/.test(u)),
  locs.filter((u) => fileFor(u) && canon(read(fileFor(u))) !== u).join());
t('every indexable page is in the sitemap', pages.filter((f) => !noindex(read(f))).every((f) => locs.includes(SITE + (f === 'index.html' ? '' : f.slice(0, -5)))),
  pages.filter((f) => !noindex(read(f)) && !locs.includes(SITE + (f === 'index.html' ? '' : f.slice(0, -5)))).join());
t('every sitemap entry has a lastmod', [...xml.matchAll(/<url>[\s\S]*?<\/url>/g)].every((m) => /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(m[0])));
t('noindex pages carry no canonical (the two would contradict each other)', pages.filter((f) => noindex(read(f))).every((f) => !canon(read(f))),
  pages.filter((f) => noindex(read(f)) && canon(read(f))).join());

console.log('== robots.txt and llms.txt ==');
const robots = read('robots.txt');
t('robots.txt names this host\u2019s sitemap', robots.includes('Sitemap: ' + SITE + 'sitemap.xml'));
t('robots.txt does not block the whole site', !/^Disallow:\s*\/\s*$/m.test(robots));
if (has('llms.txt')) t('llms.txt links only real pages here', [...read('llms.txt').matchAll(new RegExp(SITE.replace(/[./]/g, '\\$&') + '[^\\s)]*', 'g'))].every((m) => fileFor(m[0])));
else console.log('NOTE  llms.txt is not configured for this host, so there is nothing to check');

console.log('== redirects (old Google Sites paths, in 404.html) ==');
const m = read('404.html').match(/var map = (\{[^}]*\})/);
const map = m ? Object.fromEntries([...m[1].matchAll(/"([^"]+)":\s*"([^"]*)"/g)].map((x) => [x[1], x[2]])) : {};
t('the redirect map was found', Object.keys(map).length > 0);
t('every redirect lands on a page that exists', Object.values(map).every((v) => fileFor(SITE + v.slice(1))), JSON.stringify(map));
t('no redirect lands on another redirect (one hop only)', Object.values(map).every((v) => !(v in map)));
t('no sitemap address is a redirect source', locs.every((u) => !('/' + u.slice(SITE.length) in map) || u === SITE));

console.log('== Contact page ==');
t('the Contact page has no portrait photo', !/<img[^>]*(portrait|robert-merrell\.webp)/.test(read('contact.html')));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
