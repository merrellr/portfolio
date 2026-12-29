// Every page at phone (390px) and desktop (1280px) width, failing on:
//   - sideways scroll, or the page and its body both scrolling (two scroll bars)
//   - page errors
//   - axe-core WCAG 2.0, 2.1 and 2.2 A and AA, plus two rules axe leaves off by default: target-size (WCAG 2.5.8,
//     24px to tap) and label-content-name-mismatch (a control's name starts with its visible words, WCAG 2.5.3)
// Requests that leave this machine are blocked, so the result never depends on the network.
//
//   npm install --no-save playwright@1 axe-core@4.10.2 && npx playwright install chromium   (once)
//   node tests/ui/phone-a11y.mjs              every page
//   node tests/ui/phone-a11y.mjs framework    only pages whose name contains "framework"
//
// Exits with 1 when anything fails, and lists each finding with the element.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

// This site: every page at the top level, so a new page is covered by itself. The contact form's hidden
// honeypot field (label.hp) is off screen on purpose, for bots only.
const GROUPS = [{ root: '.', pages: fs.readdirSync('.').filter((f) => f.endsWith('.html')).sort().map((f) => '/' + f) }];
const EXCLUDE = [];

const req = createRequire(path.join(process.cwd(), 'x.js'));
let chromium, AXE;
try { ({ chromium } = req('playwright')); } catch { console.error('Playwright is needed: npm install --no-save playwright@1 && npx playwright install chromium'); process.exit(2); }
try { AXE = fs.readFileSync(req.resolve('axe-core/axe.min.js'), 'utf8'); } catch { console.error('axe-core is needed: npm install --no-save axe-core@4.10.2'); process.exit(2); }

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.xml': 'application/xml', '.woff2': 'font/woff2', '.txt': 'text/plain',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.gif': 'image/gif' };
const serve = (root, spa) => http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0].split('#')[0]); let f = path.join(root, u);
  if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
  if (!u.endsWith('/') && fs.existsSync(f + '.html')) f += '.html';
  else if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    if (spa && !path.extname(u)) { r.writeHead(200, { 'content-type': 'text/html' }); return fs.createReadStream(path.join(root, 'index.html')).pipe(r); }
    r.writeHead(404); return r.end();
  }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

function layout() {
  const de = document.documentElement, b = document.body;
  const scrolls = (e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2;
  return {
    sideways: Math.max(de.scrollWidth, b ? b.scrollWidth : 0) - innerWidth,
    twoBars: !!(b && scrolls(b) && de.scrollHeight > de.clientHeight + 2 && getComputedStyle(de).overflowY !== 'hidden'),
  };
}

const only = process.argv[2] || '';
const browser = await chromium.launch();
let failed = 0, views = 0;
for (const group of GROUPS) {
  const root = path.resolve(group.root);
  if (!fs.existsSync(path.join(root, 'index.html')) && !group.pages.some((p) => fs.existsSync(path.join(root, (p.u || p).split('?')[0])))) {
    console.error('Nothing to serve at ' + root + (group.hint ? ': ' + group.hint : '')); process.exit(2);
  }
  const srv = serve(root, group.spa); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + srv.address().port;
  for (const [w, h] of [[390, 844], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    await ctx.route((url) => !url.href.startsWith(base), (rt) => rt.abort());
    if (group.init) await ctx.addInitScript(group.init);
    for (const p of group.pages.map((x) => (typeof x === 'string' ? { u: x } : x))) {
      const name = p.name || p.u;
      if (only && !name.includes(only)) continue;
      const page = await ctx.newPage(), out = [];
      page.on('pageerror', (e) => out.push('page error: ' + String(e.message || e).slice(0, 160)));
      try {
        await page.goto(base + p.u, { waitUntil: 'load', timeout: 30000 });
        await page.waitForTimeout(group.wait || 600);
        if (p.pre) { await page.evaluate(p.pre); await page.waitForTimeout(500); }
        const l = await page.evaluate(layout);
        if (l.sideways > 1) out.push('sideways scroll: the page is ' + l.sideways + 'px wider than the screen');
        if (l.twoBars) out.push('two scroll bars: the page and its body both scroll');
        await page.addScriptTag({ content: AXE });
        const v = await page.evaluate(async (exclude) => (await window.axe.run({ exclude: exclude.map((s) => [s]) }, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
          rules: { 'target-size': { enabled: true }, 'label-content-name-mismatch': { enabled: true } }, resultTypes: ['violations'],
        })).violations.map((x) => ({ id: x.id, help: x.help, nodes: x.nodes.slice(0, 4).map((n) => {
          const d = (n.any[0] || {}).data || {};
          return n.target.join(' ') + (d.contrastRatio ? ' (' + d.fgColor + ' on ' + d.bgColor + ', ' + d.contrastRatio + ':1)' : '');
        }), more: Math.max(0, x.nodes.length - 4) })), EXCLUDE.concat(group.exclude || []));
        for (const x of v) out.push(x.id + ': ' + x.help + '\n         ' + x.nodes.join('\n         ') + (x.more ? '\n         and ' + x.more + ' more' : ''));
      } catch (e) { out.push('did not load: ' + e.message.split('\n')[0].slice(0, 160)); }
      await page.close(); views++;
      if (out.length) failed++;
      console.log((out.length ? 'FAIL ' : 'ok   ') + name + ' @' + w + (out.length ? '\n       ' + [...new Set(out)].join('\n       ') : ''));
    }
    await ctx.close();
  }
  srv.close();
}
await browser.close();
console.log('\n' + (failed ? failed + ' of ' + views + ' page views failed' : 'All ' + views + ' page views pass') + ' (phone 390px and desktop 1280px).');
process.exit(failed ? 1 : 0);
