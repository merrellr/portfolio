#!/usr/bin/env node
// Zero dash check: fails when visible UI text has an ASCII hyphen (-), an en dash or an em dash.
// Looks at HTML text and the attributes people see or hear (aria-label, title, placeholder, alt, button values),
// at the same inside JS, TS and TSX strings and JSX text, at toasts and status lines set from code, and at CSV
// header rows. Leaves out code and markup: comments, imports, URLs, paths, file names, email addresses, CSS
// (custom properties included), SVG and its path data, data-* attributes, <code>, <pre>, <kbd>, <script>, <style>.
//   node scripts/check_zero_dashes.mjs [folder or file ...]     (default: the repo, from scripts/zero-dash.json)
// zero-dash.json (optional, next to this script): { "include": [globs as folders], "exclude": [path parts],
//   "allow": [exact phrases that may keep a hyphen, such as a product name] }
// Exit code 1 lists each problem as file:line: text.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "..");
const cfgFile = path.join(here, "zero-dash.json");
const cfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, "utf8")) : {};
const EXCLUDE = ["node_modules", ".git", "dist", "build", "vendor", "coverage", "tests", "test", "__pycache__", ".venv", "package-lock.json", ...(cfg.exclude || [])];
const ALLOW = cfg.allow || [];
const DASH = /[-\u2013\u2014]/;
const EXT = /\.(html?|js|mjs|jsx|ts|tsx)$/;

// pieces of text that keep their hyphens because they are not words: URLs, paths, files, emails, code, numbers in ids
const KEEP = [
  /\bhttps?:\/\/\S+/g, /\b(?:www\.)?[a-z0-9][a-z0-9.-]*\.(?:co|com|org|net|io|dev|app|ai)(?:\/\S*)?/gi,
  /\S+@\S+\.\S+/g, /(?:^|\s)[.~]?\/[\w./#?=&%+-]+/g, /\b[\w.-]+\.(?:csv|md|json|js|mjs|ts|tsx|html|css|pdf|png|svg|xlsx|txt|zip|yml|yaml|gs|py)\b/gi,
  /`[^`]*`/g, /--[\w-]+/g, /(?:^|[\s,"'])-?(?:sans-serif|apple-system|system-ui|ui-monospace|ui-sans-serif|BlinkMacSystemFont)\b/g, /\b[a-z]+(?:-[a-z0-9]+)+(?=\s*[:(=])/g, /&[a-z]+;|&#x?[0-9a-f]+;/gi,
  /(?:^|\n|\\n)[ \t]*- /g, /\]\([^)\s]*\)/g,   // a Markdown list marker (shown as a bullet) and a Markdown link's address
                               // a Markdown list marker, shown as a bullet
  /\b(?:Content-(?:Type|Disposition|Length|Security-Policy)|Cache-Control|Accept-Language|X-[A-Z][\w-]*)\b/g,   // HTTP header names
  /\b\d{4}-\d\d-\d\d(?:T[\d:.]+Z?)?\b/g,              // an ISO date, as typed into a query or formula
  /[\])\d]\s+-\s+[\[(\d]/g, /\+ - \* \//g,           // a minus sign in a formula: [price] - [cost], + - * /
];
function words(t) {
  const sp = (m) => m.replace(/[^\n]/g, " ");   // same length, so a position in the result is a position in t
  let s = t; for (const r of KEEP) s = s.replace(r, sp);
  for (const a of ALLOW) s = s.split(a).join(sp(a));
  return s;
}
function bad(t) {
  if (!t || !DASH.test(t)) return false;
  const s = words(t);
  return DASH.test(s.replace(/\$\{[^}]*\}/g, " "));
}

const problems = [];
const lineAt = (src, i) => src.slice(0, i).split("\n").length;
// show the words around the first dash, which is what needs changing
const report = (file, src, i, text) => {
  const w = words(text).replace(/\$\{[^}]*\}/g, (m) => " ".repeat(m.length));
  const at = Math.max(0, w.search(DASH)), from = Math.max(0, at - 50);
  const line = lineAt(src, i) + (text.slice(0, at).match(/\n/g) || []).length;
  problems.push(`${path.relative(process.cwd(), file)}:${line}: ${(from ? "…" : "") + text.slice(from, at + 50).replace(/\s+/g, " ").trim()}`);
};

const SEEN_ATTR = /\s(aria-label|aria-description|aria-placeholder|aria-roledescription|aria-valuetext|title|placeholder|alt|label)\s*=\s*("([^"]*)"|'([^']*)')/gi;
const VALUE_ATTR = /<(?:input|button)\b[^>]*\btype\s*=\s*["']?(?:submit|button|reset)["']?[^>]*\svalue\s*=\s*("([^"]*)"|'([^']*)')/gi;

// blank out what isn't visible text, keeping offsets so line numbers stay right
const blank = (s, re) => s.replace(re, (m) => m.replace(/[^\n]/g, " "));
function htmlText(file, src, base = 0, whole = src, fragment = false) {
  let s = src;
  if (fragment) {   // a piece of HTML in a string can start inside a tag or stop in the middle of one
    const gt = s.indexOf(">"), lt = s.indexOf("<");
    if (gt >= 0 && (lt < 0 || gt < lt)) s = s.slice(0, gt + 1).replace(/[^\n]/g, " ") + s.slice(gt + 1);
    s = s.replace(/<[^>]*$/, (m) => m.replace(/[^\n]/g, " "));
  }
  s = blank(s, /<!--[\s\S]*?-->/g);
  s = blank(s, /<(script|style|svg|code|pre|kbd|samp|math|template|noscript)\b[\s\S]*?<\/\1\s*>/gi);
  s = blank(s, /<head\b[\s\S]*?<title\b/gi);  // the head, but keep the <title>
  for (const m of s.matchAll(SEEN_ATTR)) { const v = m[3] ?? m[4]; if (bad(v)) report(file, whole, base + m.index, `${m[1]}="${v}"`); }
  for (const m of s.matchAll(VALUE_ATTR)) { const v = m[2] ?? m[3]; if (bad(v)) report(file, whole, base + m.index, `value="${v}"`); }
  const textOnly = blank(s, /<[^>]*>/g);
  for (const m of textOnly.matchAll(/[^\s][^\n]*/g)) if (bad(m[0])) report(file, whole, base + m.index, m[0]);
}

// strings in code: blank comments, then read each literal
// Where a regular expression literal that starts at i ends, or -1 when the "/" there divides.
function regexEnd(src, i) {
  const n = src.length;
  let k = i - 1; while (k >= 0 && /\s/.test(src[k])) k--;
  const prev = k < 0 ? "" : src[k], word = src.slice(Math.max(0, k - 6), k + 1);
  if (prev && !/[(,=:[!&|?{};+\-*%<>~^]/.test(prev) && !/(?:^|[^\w$])(?:return|typeof|case|in|of|void)$/.test(word)) return -1;
  let j = i + 1, cls = false;
  while (j < n && src[j] !== "\n") { const ch = src[j]; if (ch === "\\") { j += 2; continue; } if (ch === "[") cls = true; else if (ch === "]") cls = false; else if (ch === "/" && !cls) break; j++; }
  if (src[j] !== "/" || j === i + 1) return -1;
  j++; while (j < n && /[a-z]/.test(src[j])) j++;
  return j;
}

function codeStrings(src, firstOnly = false) {
  const out = []; let i = 0, n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && d === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === "/") { const e = regexEnd(src, i); if (e > 0) { i = e; continue; } }
    if (c === '"' || c === "'" || c === "`") {
      const q = c, start = i++; let val = "";
      while (i < n && src[i] !== q) {
        if (src[i] === "\\") { val += src[i + 1]; i += 2; continue; }
        if (q === "`" && src[i] === "$" && src[i + 1] === "{") {
          // the code inside ${...} can hold strings and templates of its own: read those too
          let depth = 1, j = i + 2;
          while (j < n && depth) { const ch = src[j];
            if (ch === "/") { const e = regexEnd(src, j); if (e > 0) { j = e; continue; } }
            if (ch === "`" || ch === '"' || ch === "'") { const inner = codeStrings(src.slice(j), true)[0]; j += inner ? inner.len : 1; continue; }
            if (ch === "{") depth++; else if (ch === "}") depth--; j++; }
          for (const o of codeStrings(src.slice(i + 2, j - 1))) out.push({ ...o, start: o.start + i + 2 });
          i = j; val += "${}"; continue;
        }
        if (q !== "`" && src[i] === "\n") break;
        val += src[i++];
      }
      i++; out.push({ q, val, start, len: i - start }); if (firstOnly) return [out[out.length - 1]]; continue;   // the outer string comes after the ones inside it
    }
    i++;
  }
  return out;
}
const PROSE = /[A-Za-z]{2,}[^<>{}=;]*\s[A-Za-z]{2,}/;    // looks like words someone reads
// WEAK looks like code only when nothing says it is shown: a CSV header or a shown "Sign-in" is still text
const WEAK = /^[a-z0-9 _.${}-]+$|^(?=.*[.#:\[\]>~=^|])[\w.$#:\[\]()*>+~=^|"' ,-]*$|^[a-z]+(-[a-z0-9]+)+$/;
const CODEY = /^(?:claude|npm|npx|node|git|curl|gcloud|firebase|python3?|pip)\s|^\s*[.#@:]|=>|\bfunction\b|\breturn\b|^\(|\bvar\(--|:scope\b|^\S*\/\S*$|^\s*(?:[\w-]+="[^"]*"\s*)+$|^\d{0,4}-\d\dT\d/;
function inCode(file, src) {
  // JSX text and attributes (TSX and JSX files)
  if (/\.(tsx|jsx)$/.test(file)) {
    const s = blank(blank(src, /\/\/[^\n]*/g), /\/\*[\s\S]*?\*\//g);
    for (const m of s.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) if (!/[=;]|=>|&&/.test(m[1]) && bad(m[1])) report(file, src, m.index + 1, m[1]);
    for (const m of s.matchAll(/\s(aria-label|title|placeholder|alt|label)\s*=\s*"([^"]*)"/g)) if (bad(m[2])) report(file, src, m.index, `${m[1]}="${m[2]}"`);
  }
  for (const { q, val, start } of codeStrings(src)) {
    if (!DASH.test(val)) continue;
    const before = src.slice(Math.max(0, start - 60), start);
    if (/\b(import|from|require|import\()\s*\(?\s*$/.test(before)) continue;
    const flat = val.replace(/\$\{[^}]*\}/g, "");
    if (/^[^<]*[.#\w\]*>)][^{}<]*\{[^}]*:[^}]*\}/.test(flat)) continue;   // a CSS rule
    if (/:scope\b|^\s*[.#:\[][\w-]/.test(flat) && !/<[a-zA-Z]/.test(flat)) continue;   // a CSS selector, as in querySelector
    if (/<[a-zA-Z!\/]/.test(val) || /^[^<]*>/.test(val)) { htmlText(file, val.replace(/\$\{[^}]*\}/g, (m) => m.replace(/[^\n]/g, " ")), start + 1, src, true); continue; }
    // a string a person reads: shown by toast/say/alert/confirm/textContent, or a CSV header, or plain prose
    const shown = /(toast|say|announce|alert|confirm|prompt|msg|message|setStatus|status|notify|textContent|innerText|label|title|placeholder|ariaLabel|aria-label|setAttribute\(\s*["']aria-label["']\s*,)\s*[(=:,]?\s*\(?\s*[^;]{0,40}$/i.test(before);
    const header = /\b(header|headers|HEADER|columns|COLUMNS|csvHead|head)\s*[=:]\s*\[[^\]]*$|toCsv\(\s*\[[^\]]*$/.test(before);
    if (!(shown || header || PROSE.test(val)) || CODEY.test(val.trim()) || CODEY.test(flat.trim())) continue;
    if (WEAK.test(flat.trim()) && !header && !(shown && /^[A-Z]/.test(flat.trim()))) continue;
    if (/[{}]/.test(flat) && (!shown || /[.#a-z\]][^{}]*\{[^}]*:[^}]*\}/.test(flat))) continue;   // CSS or JSON in a string
    if (bad(val)) report(file, src, start, val);
  }
}

function walk(p, files) {
  const rel = path.relative(root, p).split(path.sep);
  if (rel.some((part) => EXCLUDE.includes(part))) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) { for (const f of fs.readdirSync(p)) walk(path.join(p, f), files); return; }
  if (EXT.test(p) && !/\.min\.js$|\.d\.ts$|\.test\.|\.spec\./.test(p)) files.push(p);
}
const targets = process.argv.slice(2).length ? process.argv.slice(2).map((t) => path.resolve(t)) : (cfg.include || ["."]).map((t) => path.join(root, t));
const files = []; targets.forEach((t) => fs.existsSync(t) && walk(t, files));
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  if (!/\.html?$/.test(f)) { inCode(f, src); continue; }
  htmlText(f, src);
  // inline scripts: their strings are checked like a .js file, with everything else blanked so line numbers stay right
  const open = blank(src, /<!--[\s\S]*?-->/g);   // a <script> named inside an HTML comment is not a script
  for (const m of open.matchAll(/(<script\b([^>]*)>)([\s\S]*?)<\/script\s*>/gi)) {
    if (/\bsrc\s*=|type\s*=\s*["']?(?:application\/(?:ld\+)?json|importmap|text\/template)/i.test(m[2]) || !m[3].trim()) continue;
    const at = m.index + m[1].length;
    inCode(f, src.slice(0, at).replace(/[^\n]/g, " ") + m[3] + src.slice(at + m[3].length).replace(/[^\n]/g, " "));
  }
}
if (problems.length) { console.log(problems.join("\n")); console.log(`\nzero dash check: ${problems.length} problem${problems.length === 1 ? "" : "s"} in ${new Set(problems.map((p) => p.split(":")[0])).size} file(s), ${files.length} checked`); process.exit(1); }
console.log(`zero dash check: no dashes in visible text (${files.length} files)`);
