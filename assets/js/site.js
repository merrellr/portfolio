/* ================================================================
   Robert Merrell — portfolio behaviour (no dependencies)
   - theme toggle, sticky nav, mobile menu, reveal-on-scroll
   - animated counters and bars
   - filter chips (Work and Resume pages)
   - "Ask" search over every page's [data-ask] blocks
   - ⌘K / Ctrl+K command palette
   ================================================================ */
(function () {
  "use strict";

  var EMAIL = "rmerrell@productadvisory.co";
  // The Google Apps Script web app that writes AI answers (apps-script/ask.gs).
  // Leave empty and Ask still works as a plain search over the site.
  var ASK_ENDPOINT = "https://script.google.com/macros/s/AKfycbzBAlOzWixhLKyIbUmMriXhLyhffOskOEdu3dpvYV0k3dMUholkhPdejv7HHaz8yUP2/exec";
  var LIBRARY = "https://www.productadvisory.co/insights";   // the full article library
  var PAGES = ["index.html", "work.html", "resume.html", "writing.html"];
  var PAGE_NAMES = { "index.html": "Home", "work.html": "Work", "resume.html": "Resume", "writing.html": "Writing" };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, val);
    } catch (e) { return null; }
  }

  // The file name, whether the address is clean (/work) or not (/work.html).
  function currentPage() {
    var p = location.pathname.split("/").pop();
    return !p ? "index.html" : /\.html$/.test(p) ? p : p + ".html";
  }
  // Pages are known by file name ("work.html#id", which is also what the Ask script accepts as a source);
  // links show the clean address ("/work#id"). GitHub Pages serves work.html for /work.
  function clean(u) { return String(u).replace(/^index\.html/, "/").replace(/^([a-z-]+)\.html/, "/$1"); }

  /* ---------- analytics ----------
     Google Analytics records page views, outbound links and PDF opens on its
     own. These events cover what it can't see. Question text is never sent. */
  function track(name, params) {
    // Privacy first: names and small fixed values only (a persona key, a mode, a chip's position),
    // never what someone typed. Blocked or missing analytics is a no-op.
    try { if (typeof window.gtag === "function") window.gtag("event", name, params || {}); } catch (e) { /* never break the page */ }
    try { if (typeof window.PAEvent === "function") window.PAEvent(name, params); } catch (e) { /* never break the page */ }
  }

  /* ---------- toast ---------- */
  var toastEl;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove("show"); }, 1800);
  }

  function copyText(text, msg) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast(msg); }, function () { toast("Select the link and copy it"); });
    else toast("Select the link and copy it");
  }

  function copyEmail() {
    track("copy_email");
    var done = function () { toast("Email copied: " + EMAIL); };
    if (navigator.clipboard) navigator.clipboard.writeText(EMAIL).then(done, function () { location.href = "mailto:" + EMAIL; });
    else location.href = "mailto:" + EMAIL;
  }

  /* ---------- theme ---------- */
  function isDark() {
    var t = document.documentElement.getAttribute("data-theme");
    if (t) return t === "dark";
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function toggleTheme() {
    var next = isDark() ? "light" : "dark";
    if (window.SitePrefs && window.SitePrefs.setMode) window.SitePrefs.setMode(next);
    else { document.documentElement.setAttribute("data-theme", next); store("theme", next); }
  }

  /* ---------- nav ---------- */
  function initNav() {
    var nav = $(".nav");
    if (!nav) return;
    var onScroll = function () { nav.classList.toggle("scrolled", window.scrollY > 8); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    var menu = $(".menu-btn");
    if (menu) menu.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      menu.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) { var first = $(".nav-links a"); if (first) first.focus(); }   // the links come before the button, so start there
    });
    // keyboard: Escape closes the open menu and returns to the Menu button; tabbing out of it closes it too
    var closeMenu = function (back) { if (!nav.classList.contains("open")) return; nav.classList.remove("open"); if (menu) { menu.setAttribute("aria-expanded", "false"); if (back) menu.focus(); } };
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && nav.classList.contains("open")) closeMenu(true); });
    nav.addEventListener("focusout", function (e) { if (e.relatedTarget && !nav.contains(e.relatedTarget)) closeMenu(false); });
    $$("[data-action]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        var a = b.getAttribute("data-action");
        if (a === "theme") toggleTheme();
        if (a === "palette") openPalette();
        if (a === "copy-email") { e.preventDefault(); copyEmail(); }
        if (a === "copy-persona") { e.preventDefault(); copyPersonaLink(); }
        if (a === "ask") { e.preventDefault(); goAsk(""); }
      });
    });
    var mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    $$(".mod-key").forEach(function (k) { k.textContent = mac ? "⌘" : "Ctrl"; });
  }

  /* ---------- years of experience: product since 2000, healthcare full time since 2004 ---------- */
  // tools/update-years.py rewrites the numbers in the HTML each January; this keeps them right in between.
  var YRS_SINCE = { all: 2000, hc: 2004 };
  function initYears() {
    var y = new Date().getFullYear();
    $$("[data-yrs]").forEach(function (el) {
      var since = YRS_SINCE[el.getAttribute("data-yrs")];
      if (!since) return;
      var n = y - since;
      if (el.hasAttribute("data-count")) {
        if (n <= parseFloat(el.getAttribute("data-count"))) return;
        el.setAttribute("data-count", n);
        el.textContent = (el.getAttribute("data-prefix") || "") + n + (el.getAttribute("data-suffix") || "");
      } else if (n > parseInt(el.textContent, 10)) el.textContent = n;
    });
  }

  /* ---------- reveal, counters, bars ---------- */
  function animateCount(el) {
    var target = parseFloat(el.getAttribute("data-count"));
    var pre = el.getAttribute("data-prefix") || "";
    var suf = el.getAttribute("data-suffix") || "";
    var start = null, dur = 1400;
    function step(ts) {
      if (!start) start = ts;
      var k = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      el.textContent = pre + Math.round(target * eased) + suf;
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function initReveal() {
    var reduce = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) ||
      document.documentElement.getAttribute("data-motion") === "reduced";
    var targets = $$(".reveal, [data-count], .bar .fill");
    if (!("IntersectionObserver" in window) || reduce) {
      targets.forEach(function (el) {
        el.classList.add("in");
        if (el.classList.contains("fill")) el.style.width = el.getAttribute("data-w");
      });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        el.classList.add("in");
        if (el.hasAttribute("data-count")) animateCount(el);
        if (el.classList.contains("fill")) el.style.width = el.getAttribute("data-w");
        io.unobserve(el);
      });
    }, { threshold: 0.15 });
    targets.forEach(function (el) { io.observe(el); });
    // printing (or saving as PDF) before scrolling down: show every bar at its full length
    window.addEventListener("beforeprint", function () { $$(".bar .fill").forEach(function (f) { f.style.width = f.getAttribute("data-w"); }); });
  }

  /* ---------- filter chips ----------
     <div class="chips" data-filter-for="#list" data-mode="hide|dim">
       <button class="chip" data-filter="all">All</button> …
     items inside #list carry data-tags="ai data …" */
  function initFilters() {
    $$(".chips[data-filter-for]").forEach(function (bar) {
      var list = $(bar.getAttribute("data-filter-for"));
      if (!list) return;
      var mode = bar.getAttribute("data-mode") || "hide";
      var items = $$("[data-tags]", list);
      var chips = $$(".chip", bar);
      chips.forEach(function (c) {
        var f = c.getAttribute("data-filter");
        var n = f === "all" ? items.length : items.filter(function (i) { return (" " + i.getAttribute("data-tags") + " ").indexOf(" " + f + " ") > -1; }).length;
        var badge = document.createElement("span"); badge.className = "n"; badge.textContent = n; c.appendChild(badge);
        c.addEventListener("click", function () { apply(f, true); });
      });
      function apply(f, fromClick) {
        if (fromClick) track("filter", { list: bar.getAttribute("data-filter-for").slice(1), filter: f });
        chips.forEach(function (c) { c.setAttribute("aria-pressed", c.getAttribute("data-filter") === f ? "true" : "false"); });
        // "View full library" opens the Insights page on productadvisory.co filtered to the same topic
        var lib = $(".library-link", bar), topic = { ai: "agents", enable: "enablement", strategy: "strategy" }[f];
        if (lib) lib.href = LIBRARY + (topic ? "?topic=" + topic : "");
        items.forEach(function (i) {
          var hit = f === "all" || (" " + i.getAttribute("data-tags") + " ").indexOf(" " + f + " ") > -1;
          if (mode === "dim") i.classList.toggle("dim", !hit); else i.hidden = !hit;
        });
        $$("[data-group]", list).forEach(function (g) {
          g.hidden = mode === "hide" && !$$("[data-tags]", g).some(function (i) { return !i.hidden; });
        });
      }
      var q = new URLSearchParams(location.search).get("filter");
      apply(q && chips.some(function (c) { return c.getAttribute("data-filter") === q; }) ? q : "all");
    });
  }

  /* open a case study when its anchor is the URL hash */
  function openHash() {
    if (!location.hash) return;
    var el = document.getElementById(location.hash.slice(1));
    // An older anchor kept inside a merged case study (#e-signature) opens that case study too.
    if (el && el.tagName !== "DETAILS" && el.closest) el = el.closest("details.case");
    if (el && el.tagName === "DETAILS") { el.open = true; el.hidden = false; }
  }

  /* ================================================================
     Ask: a small search engine over every block marked [data-ask].
     Each page is fetched once, split into blocks, and ranked with a
     BM25-style score plus a few product/healthcare synonyms. Answers
     link back to the exact block. No server and nothing leaves the
     browser.
     ================================================================ */
  var STOP = "a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its me my of on or our she so than that the their them then there these they this to was we were what when where which who why will with would you your about any ever robert robert's merrell he's tell show give".split(" ");
  var STOPSET = {}; STOP.forEach(function (w) { STOPSET[w] = 1; });
  var SYN = {
    ai: ["ml", "llm", "llms", "nlp", "machine", "learning", "model", "models", "predictive", "copilot", "agentic", "claude"],
    ml: ["ai", "machine", "learning", "model", "predictive"],
    llm: ["ai", "llms", "language", "models"],
    revenue: ["$", "revenue", "growth", "commercial", "reimbursement", "billing"],
    money: ["revenue", "$"],
    team: ["teams", "organization", "org", "hiring", "built", "leadership", "led"],
    lead: ["led", "leadership", "head", "executive", "team"],
    leadership: ["led", "head", "executive", "team", "board"],
    startup: ["startup", "founder", "ground", "vynca", "incubated"],
    interoperability: ["fhir", "hl7", "epic", "emr", "integrations", "integration"],
    integration: ["fhir", "hl7", "epic", "emr", "integrations", "interoperability"],
    emr: ["ehr", "epic", "cerner", "athena", "fhir", "hl7"],
    ehr: ["emr", "epic", "cerner"],
    epic: ["emr", "aura", "integrations"],
    compliance: ["hipaa", "soc", "hitrust", "iso", "regulatory", "governance"],
    security: ["hipaa", "soc", "hitrust", "iso"],
    data: ["analytics", "warehouse", "reporting", "bi", "governance", "dashboards"],
    analytics: ["data", "reporting", "dashboards", "bi"],
    patient: ["patients", "engagement", "consumer", "care"],
    payer: ["payor", "payers", "payors", "health plans", "aetna", "reimbursement"],
    payor: ["payer", "payers", "reimbursement"],
    cpo: ["chief", "head", "executive", "vp"],
    gtm: ["go-to-market", "launch", "commercialization", "sales"],
    launch: ["launched", "go-to-market", "gtm"],
    education: ["degree", "masters", "university", "certified", "certification"],
    built: ["build", "building", "built", "developed", "launched", "designed"],
    product: ["products", "portfolio", "platform"],
    written: ["article", "articles", "writing", "newsletter", "linkedin"],
    price: ["pricing", "upsell", "monetization", "tiers", "revenue"],
    charge: ["pricing", "monetization", "revenue"],
    adopt: ["adoption", "enablement", "rollout"],
    adoption: ["enablement", "rollout", "adopt"],
    write: ["article", "articles", "writing", "newsletter"],
    wrote: ["article", "articles", "writing"],
    article: ["articles", "writing", "newsletter"],
    articles: ["article", "writing", "newsletter"],
    blog: ["article", "articles", "writing", "newsletter"],
    agents: ["agent", "agentic", "copilots", "ai"],
    agentic: ["agents", "agent", "copilots", "ai"]
  };
  function tokens(s) {
    return (s.toLowerCase().replace(/[’']/g, "").match(/\$|[a-z0-9][a-z0-9+\-.]*[a-z0-9]|[a-z0-9]/g) || [])
      .filter(function (t) { return !STOPSET[t]; });
  }
  // price/pricing/priced → pric, service/services → servic: drop a final e too, so the forms meet
  function stem(t) { return t.length > 4 ? t.replace(/(ing|ed|es|s|e)$/, "") : t; }

  var TAG_WORDS = { ai: "ai ai ml", data: "data analytics", interop: "interoperability emr integration", patient: "patient experience",
    revenue: "revenue growth", built: "built", exec: "executive leadership", startup: "startup", payer: "payer reimbursement" };
  function tagWords(el) {
    return (el.getAttribute("data-tags") || "").split(/\s+/).map(function (t) { return TAG_WORDS[t] || ""; }).join(" ");
  }
  var KIND_WEIGHT = { "Case study": 1.3, "Experience": 1.15, "Resume": 0.9, "Writing": 0.9, "Home": 0.75 };

  var index = null, indexing = null;
  function chunksFrom(doc, page) {
    return $$("[data-ask]", doc).map(function (el) {
      var anchor = el.id ? el : el.closest("[id]");
      var title = el.getAttribute("data-ask") || ((el.querySelector("h1,h2,h3,h4") || {}).textContent || PAGE_NAMES[page]);
      // textContent, not innerText: closed <details> bodies must be searchable too
      var text = (el.textContent || "").replace(/\s+/g, " ").trim();
      return {
        title: title.trim(),
        kind: el.getAttribute("data-kind") || PAGE_NAMES[page],
        url: page + (anchor && anchor.id ? "#" + anchor.id : ""),
        text: text,
        toks: tokens(title + " " + title + " " + tagWords(el) + " " + (el.getAttribute("data-keywords") || "") + " " + text).map(stem)
      };
    });
  }
  function buildIndex() {
    if (index) return Promise.resolve(index);
    if (indexing) return indexing;
    var here = currentPage();
    var jobs = PAGES.map(function (p) {
      if (p === here) return Promise.resolve(chunksFrom(document, p));
      return fetch(p).then(function (r) { return r.ok ? r.text() : ""; }).then(function (html) {
        if (!html) return [];
        return chunksFrom(new DOMParser().parseFromString(html, "text/html"), p);
      }).catch(function () { return []; });
    });
    indexing = Promise.all(jobs).then(function (lists) {
      var docs = [].concat.apply([], lists);
      var df = {};
      docs.forEach(function (d) {
        var seen = {};
        d.tf = {};
        d.toks.forEach(function (t) { d.tf[t] = (d.tf[t] || 0) + 1; if (!seen[t]) { seen[t] = 1; df[t] = (df[t] || 0) + 1; } });
        d.len = d.toks.length;
      });
      var avg = docs.reduce(function (s, d) { return s + d.len; }, 0) / Math.max(1, docs.length);
      index = { docs: docs, df: df, avg: avg, n: docs.length };
      return index;
    });
    return indexing;
  }

  // BM25-style scores for every indexed block (unfiltered), shared by Ask and the article finder.
  function scoreDocs(ix, q) {
      var base = tokens(q);
      var terms = {};
      base.forEach(function (t) {
        terms[stem(t)] = 1;
        (SYN[t] || []).forEach(function (s) { tokens(s).forEach(function (x) { if (!terms[stem(x)]) terms[stem(x)] = 0.45; }); });
      });
      var k1 = 1.4, b = 0.7;
      var scored = ix.docs.map(function (d) {
        var s = 0, hits = 0;
        Object.keys(terms).forEach(function (t) {
          var f = d.tf[t];
          if (!f) return;
          var idf = Math.log(1 + (ix.n - ix.df[t] + 0.5) / (ix.df[t] + 0.5));
          s += terms[t] * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / ix.avg));
          if (terms[t] === 1) hits++;
        });
        return { d: d, s: s * (1 + 0.35 * hits) * (KIND_WEIGHT[d.kind] || 1) };
      });
      return { scored: scored, terms: Object.keys(terms) };
  }

  function search(q) {
    return buildIndex().then(function (ix) {
      var all = scoreDocs(ix, q), terms = all.terms;
      var scored = all.scored.filter(function (r) { return r.s > 0.6; });
      scored.sort(function (a, c) { return c.s - a.s; });
      // at most one summary block from the home page, so the answers point at the detail
      // and each section once (the home page repeats some case-study titles)
      var homeSeen = false, titles = {};
      scored = scored.filter(function (r) {
        if (titles[r.d.title]) return false;
        titles[r.d.title] = 1;
        if (r.d.kind !== "Home") return true;
        if (homeSeen) return false;
        homeSeen = true; return true;
      });
      return { results: scored.slice(0, 5).map(function (r) { return r.d; }), terms: terms };
    });
  }

  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function snippet(text, terms) {
    var sentences = text.split(/(?<=[.!?])\s+/);
    var best = sentences[0] || "", bestScore = -1;
    sentences.forEach(function (s) {
      var toks = tokens(s).map(stem), sc = 0;
      terms.forEach(function (t) { if (toks.indexOf(t) > -1) sc++; });
      if (/\$|\d+%/.test(s)) sc += 0.5;
      if (sc > bestScore) { bestScore = sc; best = s; }
    });
    if (best.length > 260) best = best.slice(0, 257) + "…";
    var out = esc(best);
    terms.filter(function (t) { return t.length > 2 && t !== "$"; }).forEach(function (t) {
      out = out.replace(new RegExp("\\b(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[a-z]*)", "gi"), "<mark>$1</mark>");
    });
    return out;
  }

  function initAsk() {
    if (ASK_ENDPOINT) $$("[data-ai-text]").forEach(function (el) { el.textContent = el.getAttribute("data-ai-text"); });
    var box = $("#ask");
    if (!box) return;
    bindAsk(box);
    var q = new URLSearchParams(location.search).get("ask");
    if (q) {
      box._run(q);
      setTimeout(function () { $("#ask-section").scrollIntoView({ block: "start" }); }, 50);
    }
  }
  /* One Ask box (its form, answers and suggested questions): the one on Home, and Compass in the corner of every page. */
  function bindAsk(box, chatRoot) {
    var form = $(".ask-form", box), input = $("input", form), out = $(".ask-out", box);
    var seq = 0, chat = !!chatRoot;
    /* chat (the corner panel): once a question is asked the intro and the suggested questions go, each question and
       answer stacks like a conversation, and the box sits at the bottom for the next question. */
    function put(html) {
      if (!chat) { out.innerHTML = html; out.scrollTop = 0; return out; }
      chatRoot.classList.add("cw-chat");
      var turn = document.createElement("div");
      turn.className = "ask-turn"; turn.innerHTML = html;
      out.appendChild(turn);
      out.scrollTop = turn.offsetTop - out.offsetTop;
      return turn;
    }
    function run(q, via) {
      q = q.trim();
      if (!q) return;
      input.value = chat ? "" : q;
      var mine = ++seq;
      track("ask_question", { mode: ASK_ENDPOINT ? "ai" : "search", source: via || "typed", where: box.id === "ask" ? "home" : "corner" });
      search(q).then(function (r) {
        if (mine !== seq) return;
        var html = '<div class="ask-q">' + (chat ? esc(q) : '“' + esc(q) + '”') + '</div>';
        if (!r.results.length) {
          put(html + '<p class="muted">Nothing on the site answers that directly. <a href="mailto:' + EMAIL + '">Ask Robert by email</a>.</p>');
          // noted (the question only) on the "Unanswered questions" tab, so the gap can be filled
          if (ASK_ENDPOINT) fetch(ASK_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ type: "unanswered", q: q }) }).catch(function () {});
          return;
        }
        if (ASK_ENDPOINT) html += '<div class="ask-answer" aria-busy="true"><span class="ask-ai">Compass</span><p class="ask-thinking">Reading the sections below…</p></div>';
        var hits = r.results.map(function (d, i) {
          return '<a class="ask-hit" href="' + clean(d.url) + '"><small>' + (ASK_ENDPOINT ? "[" + (i + 1) + "] " : "") + esc(d.kind) + '</small><b>' + esc(d.title) + '</b><p>' + snippet(d.text, r.terms) + '</p></a>';
        }).join("");
        var label = ASK_ENDPOINT ? "Sources" : "Most relevant sections";
        // in the chat the sources fold away under the answer; the numbered citations still link straight to them
        html += chat ? '<details class="ask-srcs"' + (ASK_ENDPOINT ? "" : " open") + '><summary>' + label + " (" + r.results.length + ")</summary>" + hits + "</details>"
          : '<div class="ask-src-label">' + label + "</div>" + hits;
        var turn = put(html);
        if (ASK_ENDPOINT) aiAnswer(q, r.results, mine, turn);
      });
    }
    function aiAnswer(q, results, mine, turn) {
      var box2 = $(".ask-answer", turn);
      var stale = function () { return !chat && mine !== seq; };   // in a chat every answer keeps its own place
      fetch(ASK_ENDPOINT, {
        method: "POST",
        // text/plain keeps this a "simple" request, which Apps Script accepts without a CORS preflight
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          q: q,
          cid: visitorId(),
          sources: results.map(function (d) { return { url: d.url, title: d.title, text: d.text.slice(0, 1600) }; })
        })
      }).then(function (res) { return res.json(); }).then(function (data) {
        if (stale() || !box2) return;
        box2.removeAttribute("aria-busy");
        track("ask_answer", { outcome: data && data.ok ? "answered" : (data && data.error) || "error" });
        if (data && data.ok && data.answer) {
          box2.innerHTML = '<span class="ask-ai">Compass</span>' + renderAnswer(data.answer, results) +
            '<p class="ask-fine">Written by AI from ' + (chat ? "the sources under this answer" : "the sections below") + '. Check the linked sources for the detail.</p>' +
            '<button type="button" class="ask-share">Copy a link to this question</button>';
          $(".ask-share", box2).addEventListener("click", function () {
            copyText(askLink(q), "Link copied. It opens this page and asks the question");
            track("share_question");
          });
        } else {
          box2.innerHTML = '<p class="ask-fine">' + (data && data.error === "daily_limit"
            ? "AI answers have reached today's limit. The most relevant sections are below."
            : "The AI answer isn't available right now. The most relevant sections are below.") + "</p>";
        }
      }).catch(function () {
        if (stale() || !box2) return;
        box2.removeAttribute("aria-busy");
        box2.innerHTML = '<p class="ask-fine">The AI answer isn\'t available right now. The most relevant sections are below.</p>';
      });
    }
    form.addEventListener("submit", function (e) { e.preventDefault(); run(input.value); });
    $$(".ask-suggest button", box).forEach(function (b, i) { b.addEventListener("click", function () { track("ask_chip_click", { chip: i + 1, persona: currentPersona() || "default" }); run(b.textContent, "chip"); }); });
    input.addEventListener("focus", function () { buildIndex(); }, { once: true });
    box._run = run;
    box._reset = function () { seq++; out.innerHTML = ""; input.value = ""; if (chatRoot) chatRoot.classList.remove("cw-chat"); input.focus(); };
  }

  /* ---------- Compass in the corner ----------
     A button bottom right on every page opens a small panel with the same Ask as Home: questions about Robert's
     experience, answered from this site's case studies and roles, with links to the sections used. Esc or the ×
     closes it and focus goes back to the button. Not on the printable pages (card, one-pager). */
  var CMARK = '<svg class="cw-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 3.7 13.2 10.8 20.3 12 13.2 13.2 12 20.3 10.8 13.2 3.7 12 10.8 10.8Z" fill="currentColor" stroke="none"/><path d="M18.15 5.85 12 12 13.94 13.94Z" fill="#2563EB" stroke="none"/><path d="M18.15 5.85 12 12 10.06 10.06Z" fill="#5B9BFF" stroke="none"/><path d="M5.85 18.15 12 12 13.94 13.94Z" fill="#64748B" stroke="none"/><path d="M5.85 18.15 12 12 10.06 10.06Z" fill="#94A3B8" stroke="none"/><circle cx="12" cy="12" r="1.05" fill="#0F172A" stroke="none"/></svg>';
  var cw = null;
  function initCompassCorner() {
    if (/(^|\/)(card|one-pager)(\.html)?$/.test(location.pathname)) return;
    var fab = document.createElement("button");
    fab.type = "button"; fab.className = "cw-fab"; fab.id = "cwFab";
    fab.setAttribute("aria-label", "Ask Compass about Robert's experience"); fab.setAttribute("data-tip", "Ask Compass");
    fab.setAttribute("aria-expanded", "false"); fab.setAttribute("aria-controls", "cwPanel");
    fab.innerHTML = CMARK;
    var chips = ["Has he led AI products in healthcare?", "What revenue impact has he driven?", "Has he built a product team from scratch?"];
    var panel = document.createElement("div");
    panel.className = "cw-panel"; panel.id = "cwPanel"; panel.hidden = true;
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Ask Compass");
    panel.innerHTML = '<div class="cw-head"><span class="cw-title">' + CMARK + '<b>Compass</b></span><span class="cw-acts"><button type="button" class="cw-new" hidden>New chat</button><button type="button" class="cw-x" aria-label="Close Compass">&times;</button></span></div>' +
      '<p class="cw-intro">Ask about Robert\'s experience. Compass answers from the case studies and roles on this site, with links to the sections it used.</p>' +
      '<div class="ask-box cw-ask"><form class="ask-form" role="search"><input type="search" placeholder="e.g. Has he integrated with Epic?" aria-label="Ask a question about Robert\'s experience"><button class="btn" type="submit">Ask</button></form>' +
      '<div class="ask-suggest">' + chips.map(function (c) { return '<button type="button">' + c + "</button>"; }).join("") + "</div>" +
      '<div class="ask-out" aria-live="polite"></div></div>';
    document.body.appendChild(panel);
    document.body.appendChild(fab);
    var box = $(".cw-ask", panel);
    bindAsk(box, panel);
    var newBtn = $(".cw-new", panel);
    new MutationObserver(function () { newBtn.hidden = !panel.classList.contains("cw-chat"); }).observe(panel, { attributes: true, attributeFilter: ["class"] });
    newBtn.addEventListener("click", function () { box._reset(); track("compass_corner_new"); });
    function show(on, q) {
      panel.hidden = !on;
      fab.setAttribute("aria-expanded", on ? "true" : "false");
      document.documentElement.classList.toggle("cw-open", on);
      if (on) {
        buildIndex();
        if (q) box._run(q);
        setTimeout(function () { $("input", box).focus(); }, 30);
        track("compass_corner_open");
      } else fab.focus();
    }
    fab.addEventListener("click", function () { show(panel.hidden); });
    $(".cw-x", panel).addEventListener("click", function () { show(false); });
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); show(false); } });
    cw = { open: function (q) { show(true, q); } };
  }
  function askLink(q) {
    var u = new URL("./", location.href);
    u.searchParams.set("ask", q);
    return u.toString();
  }

  /* Citations like [2] or [1, 3] become links to the matching source. */
  function renderAnswer(text, results) {
    return esc(text).split(/\n{2,}/).map(function (para) {
      para = para.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, function (m, nums) {
        return nums.split(/\s*,\s*/).map(function (n) {
          var d = results[+n - 1];
          return d ? '<a class="cite" href="' + clean(d.url) + '" title="' + esc(d.title) + '">' + n + "</a>" : "";
        }).join("");
      });
      return "<p>" + para.replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }

  /* An anonymous id so the backend can apply a per-visitor daily limit. */
  function visitorId() {
    var id = store("ask_vid");
    if (!id) {
      id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      store("ask_vid", id);
    }
    return id || "";
  }

  function goAsk(q) {
    var box = $("#ask");
    if (box) {
      box.scrollIntoView({ behavior: "smooth", block: "center" });
      var input = $("input", box);
      setTimeout(function () { input.focus(); }, 300);
      if (q && box._run) box._run(q);
    } else if (cw) {
      cw.open(q);
    } else {
      location.href = "/?ask=" + encodeURIComponent(q || "") + "#ask";
    }
  }

  /* ================================================================
     Command palette
     ================================================================ */
  var pal, palInput, palList, palItems = [], palSel = 0, lastFocus;
  var ACTIONS = [
    { g: "Go to", t: "Home", i: "⌂", run: function () { location.href = "/"; } },
    { g: "Go to", t: "Work: case studies", i: "◆", run: function () { location.href = "/work"; } },
    { g: "Go to", t: "Resume", i: "≡", run: function () { location.href = "/resume"; } },
    { g: "Go to", t: "Writing & frameworks", i: "✎", run: function () { location.href = "/writing"; } },
    { g: "Do", t: "Copy email address", i: "@", hint: EMAIL, run: copyEmail },
    { g: "Do", t: "Open resume (PDF)", i: "↗", run: function () { window.open("assets/Robert-Merrell-Resume.pdf", "_blank", "noopener"); } },
    { g: "Do", t: "Try the PM + AI skill assessment", i: "↗", hint: "assessment.productadvisory.co", run: function () { window.open("https://assessment.productadvisory.co/", "_blank", "noopener"); } },
    { g: "Do", t: "Open LinkedIn", i: "in", run: function () { window.open("https://www.linkedin.com/in/robertmerrell/", "_blank", "noopener"); } },
    { g: "Do", t: "Subscribe to the Product+ newsletter", i: "+", run: function () { window.open("https://www.linkedin.com/build-relation/newsletter-follow?entityUrn=7391081463410196482", "_blank", "noopener"); } },
    { g: "Do", t: "Toggle light / dark", i: "◐", run: toggleTheme },
    { g: "Do", t: "Send Robert a message", i: "✉", run: function () { location.href = "/contact"; } },
    { g: "Make it yours", t: "Open all preferences", i: "⚙", run: function () { location.href = "/preferences"; } },
    { g: "Do", t: "Print the one pager", i: "⎙", run: function () { location.href = "/one-pager"; } },
    { g: "Make it yours", t: "Style: Editorial", i: "Aa", run: function () { setPref("style", "editorial"); } },
    { g: "Make it yours", t: "Style: Boardroom", i: "Aa", run: function () { setPref("style", "boardroom"); } },
    { g: "Make it yours", t: "Style: Lab", i: "Aa", run: function () { setPref("style", "lab"); } }
  ];
  function buildPalette() {
    pal = document.createElement("div");
    pal.className = "palette-backdrop";
    pal.innerHTML = '<div class="palette" role="dialog" aria-modal="true" aria-label="Command menu">' +
      '<input type="text" placeholder="Jump to a page, a case study, or ask a question…" aria-label="Search commands" autocomplete="off">' +
      '<ul role="listbox"></ul>' +
      '<div class="foot"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div></div>';
    document.body.appendChild(pal);
    palInput = $("input", pal); palList = $("ul", pal);
    pal.addEventListener("click", function (e) { if (e.target === pal) closePalette(); });
    palInput.addEventListener("input", renderPalette);
    palInput.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); palSel = Math.min(palItems.length - 1, palSel + 1); markSel(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); palSel = Math.max(0, palSel - 1); markSel(); }
      else if (e.key === "Enter") { e.preventDefault(); if (palItems[palSel]) { var it = palItems[palSel]; closePalette(); it.run(); } }
      else if (e.key === "Escape") { closePalette(); }
      else if (e.key === "Tab") { e.preventDefault(); }
    });
  }
  function caseItems() {
    if (!index) return [];
    return index.docs.filter(function (d) { return d.kind !== "Home" && /#/.test(d.url) && (d.kind === "Case study" || d.kind === "Experience"); })
      .map(function (d) { return { g: d.kind === "Experience" ? "Experience" : "Case studies", t: d.title, s: d.text.slice(0, 200), i: d.kind === "Experience" ? "▸" : "◆", run: function () { location.href = clean(d.url); if (currentPage() === d.url.split("#")[0]) { location.hash = ""; location.hash = d.url.split("#")[1]; openHash(); } } }; });
  }
  function renderPalette() {
    var q = palInput.value.trim().toLowerCase();
    var all = ACTIONS.concat(caseItems());
    palItems = all.filter(function (a) { return !q || (a.t + " " + (a.hint || "") + " " + a.g + " " + (a.s || "")).toLowerCase().indexOf(q) > -1; });
    if (q) palItems.push({ g: "Ask", t: "Ask: “" + palInput.value.trim() + "”", i: "?", run: function () { goAsk(palInput.value.trim()); }, q: true });
    palSel = 0;
    var html = "", grp = "";
    palItems.forEach(function (a, n) {
      if (a.g !== grp) { grp = a.g; html += '<li class="grp" role="presentation">' + esc(grp) + "</li>"; }
      html += '<li><button type="button" role="option" data-n="' + n + '"><span class="ico">' + esc(a.i) + "</span>" + esc(a.t) + (a.hint ? "<small>" + esc(a.hint) + "</small>" : "") + "</button></li>";
    });
    palList.innerHTML = html;
    $$("button", palList).forEach(function (b) {
      b.addEventListener("click", function () { var it = palItems[+b.getAttribute("data-n")]; closePalette(); it.run(); });
      b.addEventListener("mousemove", function () { palSel = +b.getAttribute("data-n"); markSel(); });
    });
    markSel();
  }
  function markSel() {
    $$("button", palList).forEach(function (b) {
      var on = +b.getAttribute("data-n") === palSel;
      b.setAttribute("aria-selected", on ? "true" : "false");
      if (on) b.scrollIntoView({ block: "nearest" });
    });
  }
  function openPalette() {
    if (!pal) buildPalette();
    track("command_menu_open");
    lastFocus = document.activeElement;
    pal.classList.add("open");
    palInput.value = "";
    renderPalette();
    palInput.focus();
    buildIndex().then(function () { if (pal.classList.contains("open")) renderPalette(); });
  }
  function closePalette() {
    if (!pal) return;
    pal.classList.remove("open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); if (pal && pal.classList.contains("open")) closePalette(); else openPalette(); }
    else if (e.key === "/" && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "") && !(pal && pal.classList.contains("open"))) { e.preventDefault(); openPalette(); }
  });

  /* ================================================================
     Preferences, the "Who's visiting?" lens, and the contact form
     ================================================================ */
  function setPref(key, value) {
    if (!window.SitePrefs) return;
    var p = window.SitePrefs.current();
    p[key] = value;
    window.SitePrefs.save(p);
    track("pref_change", { pref: key, value: value || "default" });
    syncPrefControls();
  }

  function syncPrefControls() {
    if (!window.SitePrefs) return;
    var p = window.SitePrefs.current();
    var theme = window.SitePrefs.mode();
    $$("[data-pref]").forEach(function (group) {
      var key = group.getAttribute("data-pref");
      var current = key === "theme" ? theme : p[key];
      $$("[role=radio]", group).forEach(function (b) {
        var on = b.getAttribute("data-value") === current;
        b.setAttribute("aria-checked", on ? "true" : "false");
        b.tabIndex = on ? 0 : -1;
      });
    });
  }

  function initPrefs() {
    if (!$("#prefs")) return;
    $$("[data-pref]").forEach(function (group) {
      var key = group.getAttribute("data-pref");
      $$("[role=radio]", group).forEach(function (b) {
        b.addEventListener("click", function () {
          var v = b.getAttribute("data-value");
          if (key === "theme") {
            if (window.SitePrefs.shared()) window.SitePrefs.keepShared();
            window.SitePrefs.setMode(v);
            track("pref_change", { pref: "theme", value: v || "system" });
            syncPrefControls();
          } else {
            setPref(key, v);
          }
        });
      });
      radioKeys(group);
    });
    var reset = $("#prefs-reset");
    if (reset) reset.addEventListener("click", function () {
      window.SitePrefs.reset();
      window.SitePrefs.dropShared();
      track("pref_reset");
      syncPrefControls();
      toast("Back to the defaults");
    });
    var share = $("#prefs-share");
    if (share) share.addEventListener("click", function () {
      var url = window.SitePrefs.shareUrl(window.SitePrefs.current(), window.SitePrefs.mode());
      var out = $("#prefs-share-url");
      out.value = url; out.hidden = false; out.select();
      copyText(url, "Link copied. Anyone who opens it sees this look");
      track("share_look");
    });
    syncPrefControls();
  }

  /* Arrow keys move between options in a radiogroup, as screen-reader users expect. */
  function radioKeys(group) {
    group.addEventListener("keydown", function (e) {
      if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].indexOf(e.key) < 0) return;
      var radios = $$("[role=radio]", group);
      var i = radios.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var next = radios[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : radios.length - 1)) % radios.length];
      next.focus(); next.click();
    });
  }

  /* ---------- who the home page is tailored for ----------
     The persona is the "lens" preference: "" (default), "search" (executive search and
     recruiters) or "founders" (founders and CEOs). It is saved in this browser, and a link
     with ?persona=search or ?persona=founders opens the page that way (prefs.js).
     Text that changes (the hero, its buttons and the numbers) is written into index.html as
     one version per persona, marked data-for="default|search|founders", so the right one
     shows before the page paints. Everything else lives here. */
  var PERSONA_CONFIG = {
    "": {
      name: "the default view",
      order: ["assessment", "lucem", "vynca", "datum", "guided-lms"],
      habits: [],
      chips: null   // the questions written in index.html
    },
    search: {
      name: "executive search and recruiters",
      order: ["vynca", "lucem", "assessment", "guided-lms", "datum"],
      habits: ["compliance", "discovery"],
      chips: [
        "Has he built a product team from scratch?",
        "What revenue and P&L impact has he driven?",
        "Tell me about his Executive Leadership Team experience.",
        "Experience with Epic, FHIR, HL7 and payer workflows?",
        "How does he handle HIPAA, SOC 2 and HITRUST compliance?"
      ]
    },
    founders: {
      name: "founders and CEOs",
      order: ["guided-lms", "datum", "assessment", "lucem", "vynca"],
      habits: ["ai", "lean"],
      chips: [
        "How fast can he take an AI product from zero to launch?",
        "How did he cut partner implementation from 8 weeks to 1?",
        "Tell me about the AI products he built himself.",
        "How does he turn messy healthcare data into revenue?",
        "How does he structure advisory or fractional engagements?"
      ]
    }
  };
  var defaultChips = null;

  function currentPersona() {
    var p = window.SitePrefs ? window.SitePrefs.current().lens : "";
    return PERSONA_CONFIG[p] ? p : "";
  }

  function applyPersona(animate) {
    var key = currentPersona(), cfg = PERSONA_CONFIG[key];
    $$("button[data-lens]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lens") === key ? "true" : "false");
    });
    // Selected work: move the cards into this persona's order (the DOM order, so keyboard order matches).
    var list = $("[data-feature-list]");
    if (list) cfg.order.forEach(function (k) { var c = $('[data-key="' + k + '"]', list); if (c) list.appendChild(c); });
    // How I work: badge the two habits that matter most to this visitor.
    $$(".principles [data-key]").forEach(function (c) {
      var on = cfg.habits.indexOf(c.getAttribute("data-key")) > -1;
      c.classList.toggle("is-pick", on);
      var badge = $(".pick-badge", c);
      if (badge) badge.hidden = !on;
    });
    // Ask: suggested questions for this visitor.
    var chips = $$("[data-ask-chips] button");
    if (chips.length) {
      if (!defaultChips) defaultChips = chips.map(function (b) { return b.textContent; });
      var texts = cfg.chips || defaultChips;
      chips.forEach(function (b, i) { b.textContent = texts[i] || defaultChips[i]; });
    }
    if (animate) {
      $$("[data-persona-area]").forEach(function (el) {
        el.classList.toggle("persona-in", false);
        void el.offsetWidth;   // restart the animation
        el.classList.toggle("persona-in", true);
      });
    }
    frameCases();   // work page: order and picks only; the chart filters are left alone
  }

  function copyPersonaLink() {
    var key = currentPersona();
    var u = new URL("/", location.href);
    if (key) u.searchParams.set("persona", key);
    copyText(u.toString(), "Link copied. It opens this page tailored for " + PERSONA_CONFIG[key].name);
    track("persona_link_copy", { persona: key || "default" });
  }

  function initLens() {
    $$("button[data-lens]").forEach(function (b) {
      b.addEventListener("click", function () {
        var from = currentPersona() || "default", to = b.getAttribute("data-lens") || "default";
        setPref("lens", b.getAttribute("data-lens"));
        applyPersona(true);
        if (from !== to) track("persona_switch", { persona: to, from: from });
      });
    });
    if (!$("[data-persona-area]")) return;
    applyPersona(false);
    // Visits that arrive on a tailored link (?persona=...) are counted, so outreach links can be compared.
    var sh = window.SitePrefs && window.SitePrefs.shared();
    if (sh && sh.prefs && sh.prefs.lens) track("persona_link_open", { persona: sh.prefs.lens });
  }

  function initContact() {
    var form = $("#contact-form");
    if (!form) return;
    var started = Date.now();
    var reason = new URLSearchParams(location.search).get("reason");
    var rating = "";
    var reasons = $$("[data-reason]", form), ratings = $$("[data-rating]", form);
    var status = $(".form-status", form);
    function pickReason(r) {
      reason = r;
      reasons.forEach(function (b) { var on = b.getAttribute("data-reason") === r; b.setAttribute("aria-checked", on ? "true" : "false"); b.tabIndex = on || !r ? 0 : -1; });
      var fb = r === "feedback";
      $(".rating-field", form).hidden = !fb;
      $(".company-field", form).hidden = fb;
      $$(".opt", $("[name=email]", form).parentNode).forEach(function (o) { o.hidden = !fb; });
      $("[name=message]", form).placeholder = fb ? "What worked, what didn't, what you'd add…" :
        r === "hiring" ? "The role, the team, and the best way to reach you…" :
        r === "advisory" ? "What you're building and where you're stuck…" : "";
      setupAssist(r);
    }

    /* ----- "Not sure what to write?": a few quick questions, turned into a draft by AI ----- */
    var assist = $("#contact-assist", form);
    var ASSIST_COPY = {
      hiring: ["What's the role?", "For example: VP of Product for a care-coordination platform, team of 12", "What would the role focus on?"],
      advisory: ["What are you working on?", "For example: launching an AI feature for clinicians next quarter", "Where could I help?"],
      other: ["What's on your mind?", "For example: I'd love to have you on our product podcast", "What's it about?"]
    };
    function assistKind() { return reason === "hiring" || reason === "advisory" ? reason : "other"; }
    function setupAssist(r) {
      if (!assist) return;
      assist.hidden = r === "feedback";
      var k = assistKind(), copy = ASSIST_COPY[k];
      $("#a-context-label", assist).textContent = copy[0];
      $("#a-context", assist).placeholder = copy[1];
      $("#a-help-label", assist).textContent = copy[2];
      $$("[data-assist-help]", assist).forEach(function (row) { row.hidden = row.getAttribute("data-assist-help") !== k; });
      $("#a-timing-q", assist).hidden = k === "other";
    }
    function assistAnswers() {
      var k = assistKind();
      var t = $('[data-assist="timing"] [aria-checked="true"]', assist);
      return {
        reason: k,
        context: $("#a-context", assist).value.trim(),
        help: $$('[data-assist-help="' + k + '"] [aria-pressed="true"]', assist).map(function (b) { return b.getAttribute("data-value"); }),
        timing: k !== "other" && t ? t.getAttribute("data-value") : "",
        extra: $("#a-extra", assist).value.trim()
      };
    }
    // Without the AI (or if it's busy), the answers are written out plainly instead.
    function plainDraft(a) {
      var list = a.help.map(function (h) { return h.replace(/^([A-Z])(?![A-Z])/, function (c) { return c.toLowerCase(); }); })
        .join(", ").replace(/, ([^,]*)$/, " and $1");
      var when = { exploring: "We're just exploring for now.", months: "We're hoping to move in the next few months.", soon: "We'd like to move as soon as possible." }[a.timing] || "";
      var lines = a.reason === "hiring" ? [a.context && "I'm reaching out about a role: " + a.context + ".", list && "It would focus on " + list + ".", when]
        : a.reason === "advisory" ? [a.context && "I'd value your help with " + a.context + ".", list && "The areas I have in mind: " + list + ".", when]
        : [a.context && a.context + ".", list && "It's about " + list + "."];
      return lines.concat(a.extra).filter(Boolean).join(" ").replace(/\.\./g, ".");
    }
    if (assist) {
      $$(".chip", assist).forEach(function (c) {
        c.addEventListener("click", function () { c.setAttribute("aria-pressed", c.getAttribute("aria-pressed") === "true" ? "false" : "true"); });
      });
      var timings = $$('[data-assist="timing"] [role=radio]', assist);
      timings.forEach(function (b) {
        b.addEventListener("click", function () { timings.forEach(function (x) { x.setAttribute("aria-checked", x === b ? "true" : "false"); }); });
      });
      $("#a-write", assist).addEventListener("click", function () {
        var btn = this, a = assistAnswers(), out = $(".assist-status", assist), msg = $("[name=message]", form);
        if (!a.context && !a.help.length && !a.extra) { out.textContent = "Answer at least one question first."; return; }
        btn.disabled = true; out.textContent = "Writing your message…";
        var fill = function (text, ai) {
          msg.value = text.slice(0, 4000);
          btn.disabled = false;
          out.textContent = ai ? "Done. Your message is in the box above: edit anything you like." : "Your answers are in the box above: edit anything you like.";
          msg.focus();
          track("contact_draft", { ai: ai ? "yes" : "no", reason: a.reason });
        };
        if (!ASK_ENDPOINT) return fill(plainDraft(a), false);
        fetch(ASK_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ type: "draft", reason: a.reason, context: a.context, help: a.help, timing: a.timing, extra: a.extra, company: $("[name=company]", form).value.trim(), cid: visitorId() }) })
          .then(function (r) { return r.json(); })
          .then(function (r) { if (r && r.ok && r.text) fill(r.text, true); else fill(plainDraft(a), false); })
          .catch(function () { fill(plainDraft(a), false); });
      });
    }
    reasons.forEach(function (b) { b.addEventListener("click", function () { pickReason(b.getAttribute("data-reason")); }); });
    ratings.forEach(function (b) {
      b.addEventListener("click", function () {
        rating = b.getAttribute("data-rating");
        ratings.forEach(function (x) { x.setAttribute("aria-checked", x === b ? "true" : "false"); });
      });
    });
    $$("[role=radiogroup]", form).forEach(radioKeys);
    pickReason(reasons.some(function (b) { return b.getAttribute("data-reason") === reason; }) ? reason : "");

    function field(n) { return $("[name=" + n + "]", form); }
    function say(msg, err) { status.textContent = msg; status.classList.toggle("err", !!err); }
    function mailtoLink(d) {
      var body = d.message + "\n\n" + (d.name || "") + (d.company ? "\n" + d.company : "");
      return "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Portfolio: " + (d.reasonLabel || "Hello")) + "&body=" + encodeURIComponent(body);
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var d = {
        type: "contact", reason: reason || "other", rating: rating,
        name: field("name").value.trim(), email: field("email").value.trim(), company: field("company").value.trim(),
        message: field("message").value.trim(), website: field("website").value, elapsed: Date.now() - started
      };
      var picked = reasons.filter(function (b) { return b.getAttribute("data-reason") === d.reason; })[0];
      d.reasonLabel = picked ? picked.textContent : "Something else";
      ["email", "message"].forEach(function (n) { field(n).removeAttribute("aria-invalid"); });
      if (!d.message) { field("message").setAttribute("aria-invalid", "true"); field("message").focus(); return say("Please add a message.", true); }
      var needEmail = d.reason !== "feedback";
      if ((needEmail && !d.email) || (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))) {
        field("email").setAttribute("aria-invalid", "true"); field("email").focus();
        return say(d.email ? "That email address doesn't look right." : "Please add your email so I can reply.", true);
      }
      if (!ASK_ENDPOINT) { location.href = mailtoLink(d); return; }
      var btn = $("button[type=submit]", form);
      btn.disabled = true; say("Sending…");
      fetch(ASK_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(d) })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (!res || !res.ok) throw new Error((res && res.error) || "failed");
          track("contact_submit", { reason: d.reason });
          if (window.PALinks && d.reason !== "feedback") window.PALinks.send("advisory_inquiry", { via: "contact_form" });   // once it went through
          form.innerHTML = '<div class="sent"><h3>Thanks' + (d.name ? ", " + esc(d.name.split(" ")[0]) : "") + '.</h3><p>' +
            (d.reason === "feedback" ? "Your feedback is on its way to me. It helps make this site better." : "Your message is on its way to my inbox, and I'll reply to " + esc(d.email) + ". You'll also get a short confirmation by email.") +
            '</p><a class="btn ghost" href="/">Back to the home page</a></div>';
        })
        .catch(function () {
          btn.disabled = false;
          status.innerHTML = 'That didn\'t send. <a href="' + esc(mailtoLink(d)) + '">Email it instead</a>; your message will be filled in.';
          status.classList.add("err");
        });
    });
  }

  var STYLE_NAMES = { editorial: "Editorial", boardroom: "Boardroom", lab: "Lab" };
  var LENS_NAMES = { search: "executive search view", founders: "founders and CEOs view" };
  function initSharedBar() {
    var sp = window.SitePrefs, s = sp && sp.shared();
    if (!s) return;
    // A link that only sets the persona (e.g. ?persona=search sent to a recruiter) needs no bar.
    var looks = Object.keys(s.prefs).filter(function (k) { return k !== "lens"; });
    if (!looks.length && !s.mode) return;
    var p = sp.current(), bits = [];
    if (s.prefs.style) bits.push(STYLE_NAMES[p.style]);
    if (s.prefs.accent) bits.push(p.accent.charAt(0).toUpperCase() + p.accent.slice(1));
    if (s.mode) bits.push(s.mode === "dark" ? "Dark" : "Light");
    if (s.prefs.lens) bits.push(LENS_NAMES[p.lens]);
    var bar = document.createElement("div");
    bar.className = "shared-bar"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Shared look");
    bar.innerHTML = '<span>You\'re seeing a shared look' + (bits.length ? ": <b>" + esc(bits.join(" · ")) + "</b>" : "") + '.</span>' +
      '<button type="button" class="btn" data-k="keep">Keep it</button><button type="button" class="btn ghost" data-k="drop">Use my own</button>';
    document.body.appendChild(bar);
    bar.addEventListener("click", function (e) {
      var k = e.target.getAttribute && e.target.getAttribute("data-k");
      if (!k) return;
      if (k === "keep") { sp.keepShared(); toast("Saved as your look"); } else { sp.dropShared(); }
      track("shared_look", { action: k });
      bar.remove();
      syncPrefControls();
    });
  }

  /* ---------- cookie consent banner ----------
     consent.js (in <head>) sets Google Consent Mode defaults by region and
     decides whether this visitor needs asking: no saved choice and a device
     time zone in Europe. A choice is remembered; "Cookie settings" reopens it. */
  function initConsent() {
    var C = window.PAConsent;
    if (!C) return;
    var bar;
    function close() { if (bar) { bar.remove(); bar = null; document.body.classList.remove("has-consent"); } }
    function show() {
      if (bar) return;
      if (C.privacySignal && C.privacySignal()) { toast("Your browser asks sites not to track you, so analytics cookies stay off"); return; }
      var cur = C.choice();
      bar = document.createElement("div");
      bar.className = "consent"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Cookies and analytics");
      bar.innerHTML = '<div class="consent-text"><b>Cookies and analytics</b><p>I use Google Analytics and PostHog to see which pages are used, so I can improve this site. They set cookies on your device, and PostHog may record how you use a page, with anything you type hidden. They aren\'t used for advertising. <a href="https://www.productadvisory.co/privacy-policy#cookies" target="_blank" rel="noopener">Privacy Policy</a></p>' +
        (cur ? '<p class="consent-now">Your current choice: ' + (cur === "granted" ? "Accepted" : "Declined") + ".</p>" : "") + "</div>" +
        '<div class="btn-row"><button type="button" class="btn" data-c="granted">Accept</button><button type="button" class="btn ghost" data-c="denied">Decline</button></div>';
      document.body.appendChild(bar);
      document.body.classList.add("has-consent");
      bar.addEventListener("click", function (e) {
        var v = e.target.getAttribute && e.target.getAttribute("data-c");
        if (!v) return;
        C.set(v);
        close();
        toast(v === "granted" ? "Thanks. Analytics cookies are on" : "Analytics cookies are off");
      });
    }
    $$("[data-action=cookies]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); show(); }); });
    if (C.needsPrompt()) show();
  }

  /* ================================================================
     Article finder on the Writing page: "Tell me what you're looking
     for". Articles are ranked in the browser; when the Apps Script is
     set, AI picks up to three and says why each fits.
     ================================================================ */
  function initFinder() {
    var box = $("#finder");
    if (!box) return;
    var form = $("form", box), input = $("input", form), out = $(".finder-out", box), seq = 0;
    var cards = $$("#article-list .card.art");
    function info(id) {
      var c = document.getElementById(id);
      return { el: c, url: c.href, cat: c.getAttribute("data-cat"), topic: $(".meta", c).textContent.trim(),
        title: $("h3", c).textContent.trim(), desc: $(".art-desc", c).textContent.trim() };
    }
    function clearPicks() {
      cards.forEach(function (c) { c.classList.remove("picked"); var b = $(".pick-badge", c); if (b) b.remove(); });
    }
    // Every answer ends with a way to search everything on productadvisory.co (articles, services, toolkits) for the same question.
    function more(q, none) {
      return '<a class="finder-more" href="https://www.productadvisory.co/?ask=' + encodeURIComponent(q) + '" target="_blank" rel="noopener">' +
        (none ? "Search the full Product Advisory library" : "See more on Product Advisory") + ' for “' + esc(q) + '” ↗</a>';
    }
    function render(q, picks, ai) {
      clearPicks();
      if (!picks.length) {
        out.innerHTML = '<div class="ask-q">“' + esc(q) + '”</div><p class="muted" style="margin:0">Nothing on this page matches that closely. Try different words, or browse the topics below.</p>' + more(q, true);
        return;
      }
      out.innerHTML = '<div class="ask-q">“' + esc(q) + '”</div>' + picks.map(function (p, i) {
        var a = info(p.id);
        a.el.classList.add("picked");
        a.el.insertAdjacentHTML("afterbegin", '<span class="pick-badge" aria-hidden="true">' + (i + 1) + "</span>");
        return '<a class="pick" data-cat="' + a.cat + '" href="' + esc(a.url) + '" target="_blank" rel="noopener"><span class="num">' + (i + 1) + "</span><span><b>" + esc(a.title) +
          '</b><small><i class="topic-dot"></i>' + esc(a.topic) + "</small><p>" + esc(p.why || a.desc) + "</p></span></a>";
      }).join("") + (ai ? '<p class="ask-fine" style="margin:2px 0 0">Suggested by AI from the article summaries. The numbered cards below are highlighted.</p>' : "") + more(q, false);
    }
    function rank(q) {
      return buildIndex().then(function (ix) {
        var scored = scoreDocs(ix, q).scored.filter(function (r) { return /#art-/.test(r.d.url); });
        scored.sort(function (a, b) { return b.s - a.s; });
        var seen = {};
        return scored.filter(function (r) { var id = r.d.url.split("#")[1]; if (seen[id]) return false; seen[id] = 1; return true; });
      });
    }
    function run(q) {
      q = q.trim();
      if (!q) return;
      input.value = q;
      var mine = ++seq;
      track("article_finder", { mode: ASK_ENDPOINT ? "ai" : "search" });
      rank(q).then(function (ranked) {
        if (mine !== seq) return;
        var local = ranked.filter(function (r) { return r.s > 0.6; }).slice(0, 3).map(function (r) { return { id: r.d.url.split("#")[1] }; });
        if (!ASK_ENDPOINT) return render(q, local, false);
        out.innerHTML = '<div class="ask-q">“' + esc(q) + '”</div><p class="ask-thinking" style="margin:0">Finding the best fit…</p>';
        var top = ranked.slice(0, 6).map(function (r) { var a = info(r.d.url.split("#")[1]); return { url: r.d.url, title: a.title, text: a.topic + ". " + a.desc }; });
        fetch(ASK_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ type: "recommend", q: q, cid: visitorId(), sources: top }) })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (mine !== seq) return;
            if (!res || !res.ok || !Array.isArray(res.picks)) return render(q, local, false);
            render(q, res.picks.map(function (p) { var t = top[p.n - 1]; return t && { id: t.url.split("#")[1], why: p.why }; }).filter(Boolean), true);
          })
          .catch(function () { if (mine === seq) render(q, local, false); });
      });
    }
    form.addEventListener("submit", function (e) { e.preventDefault(); run(input.value); });
    $$(".ask-suggest button", box).forEach(function (b) { b.addEventListener("click", function () { run(b.textContent); }); });
    input.addEventListener("focus", function () { buildIndex(); }, { once: true });
  }

  /* ---------- screenshot viewer ----------
     Click a case study's screenshot to see it large, then step through all of that case's screenshots (every row):
     Previous / Next, the arrow keys, or a swipe on a phone. Esc, the × or a click outside closes it, and focus goes
     back to the screenshot. Ctrl/⌘-click (or middle-click) still opens the image in a new tab.
     A collapsed case study's picture (or, on a phone, its "screenshots" button) opens the same viewer without
     expanding the case, and "Read the case study" closes the viewer and opens it. */
  function initShots() {
    var shots = $$(".shot-grid .shot"), starts = $$("[data-shots]");   // data-shots="#group": a picture that opens a group
    if (!shots.length && !starts.length) return;
    var box, img, cap, grp, count, prev, next, read, list = [], at = 0, opener = null, sx = null, inCase = null, rows = 1;
    function build() {
      box = document.createElement("div");
      box.className = "lb";
      box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Screenshots");
      box.innerHTML = '<div class="lb-top"><div class="lb-meta"><span class="lb-count" aria-live="polite"></span><button type="button" class="lb-read" hidden>Read the case study</button></div><button type="button" class="lb-x" aria-label="Close">&times;</button></div>' +
        '<div class="lb-stage"><button type="button" class="lb-nav lb-prev" aria-label="Previous screenshot">&#8249;</button>' +
        '<figure class="lb-fig"><img alt=""><figcaption class="lb-cap-wrap"><span class="lb-grp" hidden></span><span class="lb-cap"></span></figcaption></figure>' +
        '<button type="button" class="lb-nav lb-next" aria-label="Next screenshot">&#8250;</button></div>';
      document.body.appendChild(box);
      img = $("img", box); cap = $(".lb-cap", box); grp = $(".lb-grp", box); count = $(".lb-count", box);
      prev = $(".lb-prev", box); next = $(".lb-next", box); read = $(".lb-read", box);
      read.addEventListener("click", readCase);
      prev.addEventListener("click", function () { go(at - 1); });
      next.addEventListener("click", function () { go(at + 1); });
      $(".lb-x", box).addEventListener("click", close);
      box.addEventListener("click", function (e) { if (e.target === box || e.target.classList.contains("lb-stage")) close(); });
      box.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { e.preventDefault(); close(); }
        else if (e.key === "ArrowRight") { e.preventDefault(); go(at + 1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); go(at - 1); }
        else if (e.key === "Tab") {   // keep focus in the viewer
          var f = $$("button", box).filter(function (b) { return !b.hidden; }), i = f.indexOf(document.activeElement);
          e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1) + f.length) % f.length].focus();
        }
      });
      // swipe left or right on a phone
      box.addEventListener("touchstart", function (e) { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
      box.addEventListener("touchend", function (e) {
        if (sx === null) return;
        var dx = e.changedTouches[0].clientX - sx; sx = null;
        if (Math.abs(dx) > 50) go(at + (dx < 0 ? 1 : -1));
      });
    }
    function label(a) {
      var alt = ($("img", a) || {}).alt || "";
      return alt.replace(/^Screenshot of\s+/i, "").replace(/^Datum\.\s*/, "");
    }
    function go(i) {
      if (!list.length) return;
      at = (i + list.length) % list.length;
      var a = list[at];
      // fade the old picture while the next one loads, so the caption never sits under the wrong image
      var want = a.getAttribute("href");
      if (img.getAttribute("src") !== want) {
        img.classList.add("lb-loading");
        img.onload = img.onerror = function () { if (img.getAttribute("src") === want) img.classList.remove("lb-loading"); };
        img.src = want;
      }
      img.alt = ($("img", a) || {}).alt || "";
      cap.textContent = label(a);
      // a case with more than one row of screenshots: say which row this one is from
      var g = a.closest(".shot-grid"), h = g && g.previousElementSibling;
      grp.textContent = rows > 1 && h && h.tagName === "H4" ? h.textContent : "";
      grp.hidden = !grp.textContent;
      count.textContent = list.length > 1 ? (at + 1) + " of " + list.length : "";
      prev.hidden = next.hidden = list.length < 2;
      // load the neighbours so the next click is instant
      [at + 1, at - 1].forEach(function (k) { var n = list[(k + list.length) % list.length]; if (n) (new Image()).src = n.getAttribute("href"); });
    }
    function open(a, from) {
      if (!box) build();
      opener = from || a;
      // every screenshot in the case study, in page order (on the home page, the picture's own group)
      var scope = a.closest(".case-body") || a.closest(".shot-grid");
      list = $$(".shot", scope);
      rows = $$(".shot-grid", scope).length || 1;
      inCase = a.closest("details.case");
      read.hidden = !inCase || inCase.open;
      box.classList.add("open");
      document.documentElement.classList.add("lb-on");
      go(list.indexOf(a));
      (list.length > 1 ? next : $(".lb-x", box)).focus();
      var c = a.closest(".case, [data-case]");
      track("screenshot_open", { case_id: c ? (c.id || c.getAttribute("data-case")) : "" });
    }
    function close() {
      box.classList.remove("open");
      document.documentElement.classList.remove("lb-on");
      img.removeAttribute("src");
      if (opener) opener.focus();
    }
    function readCase() {
      var c = inCase;
      close();
      if (!c) return;
      c.open = true;
      c.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      var s = $("summary", c); if (s) s.focus({ preventScroll: true });
      track("screenshot_read_case", { case_id: c.id || "" });
    }
    shots.forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;   // a new tab, as before
        e.preventDefault();
        open(a);
      });
    });
    // a collapsed case study: its picture (and, on a phone, a "screenshots" button) opens the viewer in place
    $$("details.case").forEach(function (c) {
      var th = $("summary .case-thumb", c), all = $$(".case-body .shot", c);
      if (!th || !all.length) return;
      var src = th.getAttribute("src"), first = all.filter(function (a) { return a.getAttribute("href") === src; })[0] || all[0];
      var n = all.length + " screenshots";
      var show = function (e, from) { e.preventDefault(); e.stopPropagation(); open(first, from); };
      var w = document.createElement("span");
      // A mouse shortcut. Inside the summary (itself the expand control) a second control would be nested, so it is
      // hidden from the keyboard and screen readers; opening the case lists every screenshot as a link.
      w.className = "case-thumb-btn"; w.setAttribute("aria-hidden", "true");
      th.parentNode.insertBefore(w, th); w.appendChild(th);
      var badge = document.createElement("span");
      badge.className = "case-thumb-badge"; badge.setAttribute("aria-hidden", "true");
      badge.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="3" width="13" height="10" rx="2"/><path d="M5 11l2.5-3 2 2 1.5-1.5L13 11"/></svg>' + n;
      w.appendChild(badge);
      w.addEventListener("click", function (e) { show(e, w); });
      var tags = $("summary .tags", c);
      if (tags) {
        var chip = document.createElement("span");
        chip.className = "tag shots-chip"; chip.setAttribute("aria-hidden", "true");   // a mouse and touch shortcut, as above
        chip.innerHTML = badge.innerHTML;
        chip.addEventListener("click", function (e) { show(e, chip); });
        tags.appendChild(chip);
      }
    });
    starts.forEach(function (st) {
      st.addEventListener("click", function (e) {
        var g = $(st.getAttribute("data-shots")), all = g ? $$(".shot", g) : [], first = all[Number(st.getAttribute("data-at")) || 0] || all[0];
        if (!first || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        open(first, st);
      });
    });
  }

  /* ---------- click-through on a page ----------
     A picture with data-carousel and data-shots="#group" steps through that group's screenshots in place:
     the arrows on the picture, the dots under it, the arrow keys while it has focus, or a swipe on a phone.
     Clicking the picture itself still opens the large viewer, at the screenshot showing. */
  function initCarousels() {
    $$("[data-carousel][data-shots]").forEach(function (st) {
      var g = $(st.getAttribute("data-shots")), list = g ? $$(".shot", g) : [], pic = $("img", st);
      if (list.length < 2 || !pic) return;
      var at = 0, sx = null, name = st.getAttribute("data-carousel") || "screenshot";
      var wrap = document.createElement("div");
      wrap.className = "carousel";
      st.parentNode.insertBefore(wrap, st);
      wrap.appendChild(st);
      var prev = document.createElement("button"), next = document.createElement("button");
      prev.type = next.type = "button";
      prev.className = "carousel-nav carousel-prev"; next.className = "carousel-nav carousel-next";
      prev.setAttribute("aria-label", "Previous " + name + " screenshot"); next.setAttribute("aria-label", "Next " + name + " screenshot");
      prev.innerHTML = "&#8249;"; next.innerHTML = "&#8250;";
      wrap.appendChild(prev); wrap.appendChild(next);
      var foot = document.createElement("div");
      foot.className = "carousel-foot";
      foot.innerHTML = '<p class="carousel-cap" aria-live="polite"></p><div class="carousel-dots" role="group" aria-label="Choose a screenshot"></div>';
      wrap.parentNode.insertBefore(foot, wrap.nextSibling);
      var cap = $(".carousel-cap", foot), dots = $(".carousel-dots", foot);
      list.forEach(function (a, i) {
        var d = document.createElement("button");
        d.type = "button"; d.className = "carousel-dot";
        d.setAttribute("aria-label", "Screenshot " + (i + 1) + " of " + list.length);
        d.addEventListener("click", function () { show(i); });
        dots.appendChild(d);
      });
      var tag = $(".feature-shot-tag", st);
      if (tag) tag.textContent = "Enlarge";
      function text(a) { return (($("img", a) || {}).alt || "").replace(/^Screenshot of\s+[^.]+\.\s*/i, ""); }
      function show(i) {
        at = (i + list.length) % list.length;
        var a = list[at], im = $("img", a);
        pic.src = a.getAttribute("href");
        pic.alt = im ? im.alt : "";
        st.setAttribute("href", a.getAttribute("href"));
        st.setAttribute("data-at", String(at));
        // named by what it shows (the picture's description, then Enlarge); the caption below says which of how many
        cap.textContent = (at + 1) + " of " + list.length + ": " + text(a);
        $$(".carousel-dot", dots).forEach(function (d, k) { d.setAttribute("aria-current", k === at ? "true" : "false"); });
        var n = list[(at + 1) % list.length];   // load the next one so the click is instant
        if (n) (new Image()).src = n.getAttribute("href");
      }
      function step(d) { show(at + d); track("screenshot_step", { case_id: g.getAttribute("data-case") || "" }); }
      prev.addEventListener("click", function () { step(-1); });
      next.addEventListener("click", function () { step(1); });
      wrap.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
      });
      st.addEventListener("touchstart", function (e) { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
      st.addEventListener("touchend", function (e) {
        if (sx === null) return;
        var dx = e.changedTouches[0].clientX - sx; sx = null;
        if (Math.abs(dx) > 40) { e.preventDefault(); step(dx < 0 ? 1 : -1); }
      });
      show(0);
    });
  }

  /* ================================================================
     Two career charts and the case study grid they filter.
     State lives in three places, and none of them writes another's:
       persona (the "lens" preference)   framing only: order and "picked" emphasis (frameCases)
       home timeline selection           smapState.sel, a role key; links to /work?org=key
       work page filters                 casesState.org (trajectory stop) and casesState.theme (chip)
     The URL carries the work page filters as ?org= and ?filter=, so a link from the home
     timeline opens the grid already filtered. Nothing here changes the persona.
     ================================================================ */
  var SVGNS = "http://www.w3.org/2000/svg";
  var WIDE = window.matchMedia ? window.matchMedia("(min-width: 768px)") : { matches: true, addEventListener: function () {} };
  function svgEl(name, attrs, parent) {
    var el = document.createElementNS(SVGNS, name);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(el);
    return el;
  }
  function onWideChange(fn) {
    if (WIDE.addEventListener) WIDE.addEventListener("change", fn); else if (WIDE.addListener) WIDE.addListener(fn);
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function visible(el) { return !!(el && el.isConnected && el.getClientRects().length); }

  /* ---------- Home: career by sector ----------
     Each role is a button. Hover or focus previews it in the detail card; a click (or Enter)
     selects it, marks the card Selected and offers its case studies. Arrow keys move between
     roles in date order (one tab stop for the whole chart). Below 768px the same buttons are
     stacked cards and the selected one opens in place. */
  var smapState = { sel: "" };

  function initSectorMap() {
    var root = $("[data-smap]");
    if (!root) return;
    var panel = $(".smap-panel", root), grid = $(".smap-grid", root), plot = $(".smap-plot", root);
    var roles = $$(".smap-role", root);
    var thisYear = new Date().getFullYear();
    var END = Math.max(+root.getAttribute("data-end") || thisYear + 1, thisYear + 1);
    var SPLIT = 2021;   // one scale for 2006 to 2021, a scale twice as wide from 2021 (four roles overlap there)
    function x(y) { return y <= SPLIT ? 0.5 * (y - 2006) / (SPLIT - 2006) : 0.5 + 0.5 * (y - SPLIT) / (END - SPLIT); }

    function info(li) {
      var to = li.getAttribute("data-to");
      return {
        key: li.getAttribute("data-stop"),
        from: +li.getAttribute("data-from"),
        to: to === "today" ? END : +to,
        active: to === "today",
        co: $(".smap-co", li).textContent,
        yrs: $(".smap-yrs", li).textContent,
        sector: $(".smap-sector", li.closest(".smap-row")).textContent,
        type: li.classList.contains("smap-startup") ? "Startup" : li.classList.contains("smap-own") ? "My own practice" : "Established organization",
        title: $(".smap-title", li).textContent,
        res: $(".smap-res", li).textContent,
        go: $(".smap-go", li),
        cases: +li.getAttribute("data-cases") || 0
      };
    }
    // Date order for the arrow keys; the latest role (NAHQ) is the one tab stop at first.
    var btn = function (li) { return $(".smap-hit", li); };
    var order = roles.slice().sort(function (a, b) { return info(a).from - info(b).from || info(a).to - info(b).to; });

    // Positions come from the data, so the chart keeps itself current as years pass.
    roles.forEach(function (li) {
      var d = info(li);
      li.style.setProperty("--s", (x(d.from) * 100).toFixed(2) + "%");
      li.style.setProperty("--w", ((x(d.to) - x(d.from)) * 100).toFixed(2) + "%");
      // the detail that opens in place on phones: its case studies, when there are any
      btn(li).setAttribute("data-tip", d.title);
      var more = $(".smap-more", li);
      if (d.cases && !$(".smap-cases", more)) {
        var a = document.createElement("a");
        a.className = "smap-cases"; a.href = "/work?org=" + d.key + "#cases";
        a.textContent = "Show " + plural(d.cases, "case study", "case studies");
        more.appendChild(a);
      }
    });

    // Gridlines and year labels: an SVG drawn at the chart's real pixel size (crisp at any width).
    function drawGrid() {
      if (!grid || !WIDE.matches) return;
      var track = $(".smap-track", root);
      var left = track.getBoundingClientRect().left - plot.getBoundingClientRect().left;
      var w = track.clientWidth, h = plot.clientHeight;
      grid.setAttribute("width", plot.clientWidth); grid.setAttribute("height", h);
      grid.setAttribute("viewBox", "0 0 " + plot.clientWidth + " " + h);
      while (grid.firstChild) grid.removeChild(grid.firstChild);
      var ticks = [2006, 2010, 2014, 2018, 2021];
      for (var y = SPLIT + 1; y < END; y++) ticks.push(y);
      // Every year keeps its gridline; a year label is left out when it would crowd its
      // neighbor or the Today label (narrow screens).
      var lastX = -99, todayX = left + w - 44;
      ticks.forEach(function (yr) {
        var px = Math.round(left + x(yr) * w) + 0.5;
        svgEl("line", { x1: px, x2: px, y1: 22, y2: h, "class": yr === SPLIT ? "g-split" : "g-line" }, grid);
        if (yr !== 2006 && (px - lastX < 40 || px + 18 > todayX)) return;
        var t = svgEl("text", { x: px, y: 13, "class": "g-yr", "text-anchor": yr === 2006 ? "start" : "middle" }, grid);
        t.textContent = yr; lastX = px;
      });
      var px = Math.round(left + w) - 0.5;
      svgEl("line", { x1: px, x2: px, y1: 22, y2: h, "class": "g-today" }, grid);
      var t = svgEl("text", { x: px, y: 13, "class": "g-yr g-now", "text-anchor": "end" }, grid);
      t.textContent = "Today";
      svgEl("line", { x1: left, x2: left + w, y1: 22.5, y2: 22.5, "class": "g-axis" }, grid);
    }

    // Labels: below the bar, right aligned when they would run past Today. When a label would
    // touch one already placed in its lane, it moves to the next lane: above the bar, then a
    // second line below. Crowded starts (2006 to 2012 on a narrow screen) need all three.
    var LANES = ["", "lbl-up", "lbl-down2"];
    function placeLabels() {
      if (!WIDE.matches) return;
      $$(".smap-track", root).forEach(function (track) {
        var w = track.clientWidth, lanes = [[], [], []];
        $$(".smap-role", track).sort(function (a, b) { return info(a).from - info(b).from; }).forEach(function (li) {
          var lbl = $(".smap-lbl", li);
          li.classList.remove("lbl-end", "lbl-up", "lbl-down2");
          var lw = lbl.offsetWidth, s = x(info(li).from) * w, e = x(info(li).to) * w;
          var l0 = s;
          if (s + lw > w) { li.classList.add("lbl-end"); l0 = e - lw; }
          li.classList.toggle("tip-end", s + 270 > w);
          var free = function (lane) { return !lane.some(function (p) { return l0 < p.r + 14 && l0 + lw > p.l - 14; }); };
          var k = 0;
          while (k < LANES.length - 1 && !free(lanes[k])) k++;
          lanes[k].push({ l: l0, r: l0 + lw });
          if (LANES[k]) li.classList.add(LANES[k]);
        });
        track.classList.toggle("has-up", lanes[1].length > 0);
        track.classList.toggle("has-down2", lanes[2].length > 0);
      });
    }
    function layout() { placeLabels(); drawGrid(); }

    // Detail card. mode: "selected", "preview" or "current" (nothing selected yet).
    var shown = "";
    function show(li, mode) {
      if (!panel) return;
      var d = info(li);
      // Rebuild only on a real change, so a blur or mouseleave never swaps out a button mid click.
      if (shown === d.key + mode) return;
      shown = d.key + mode;
      panel.hidden = false;
      panel.classList.toggle("is-sel", mode === "selected");
      panel.classList.toggle("is-now", d.active);
      var badge = { selected: "Selected", preview: "Preview", current: "Current role" }[mode];
      var links = '<a class="p-go" href="' + esc(d.go.getAttribute("href")) + '">' + esc(d.go.textContent) + "</a>";
      if (d.cases) links = '<a class="p-go p-cases" href="/work?org=' + d.key + '#cases">Show ' + plural(d.cases, "case study", "case studies") + "</a>" + links;
      panel.innerHTML =
        '<div class="p-head"><span class="p-badge">' + badge + "</span>" +
        '<span class="p-co">' + esc(d.co) + '</span><span class="p-yrs">' + esc(d.yrs) + "</span>" +
        '<span class="p-sector">' + esc(d.sector) + " · " + esc(d.type) + (d.active ? ' · <span class="p-active">Still active</span>' : "") + "</span></div>" +
        '<p class="p-body"><span class="p-role">' + esc(d.title) + "</span> · " + esc(d.res) + "</p>" +
        '<div class="p-actions">' + links +
        (mode === "selected" ? '<button type="button" class="p-clear">Clear selection</button>' : "") + "</div>";
      var clear = $(".p-clear", panel);
      if (clear) clear.addEventListener("click", function () { var was = smapState.sel; select(""); var b = was && btn($('[data-stop="' + was + '"]', root)); if (b) b.focus(); });
    }
    function resting() {
      var li = smapState.sel ? $('.smap-role[data-stop="' + smapState.sel + '"]', root) : $(".smap-role.smap-active", root);
      if (li) show(li, smapState.sel ? "selected" : "current");
    }
    var live = document.createElement("p");
    live.className = "sr-only"; live.setAttribute("aria-live", "polite"); root.appendChild(live);

    function select(key) {
      smapState.sel = key;
      roles.forEach(function (li) {
        var on = li.getAttribute("data-stop") === key;
        li.classList.toggle("is-sel", on);
        btn(li).setAttribute("aria-pressed", on ? "true" : "false");
        $(".smap-more", li).hidden = !on;
      });
      root.classList.toggle("has-sel", !!key);
      resting();
      var li = key && $('.smap-role[data-stop="' + key + '"]', root);
      live.textContent = li ? "Selected " + info(li).co + ", " + info(li).yrs : "Selection cleared";
      if (key) track("timeline_select", { role: key });
    }
    function rove(to) {
      order.forEach(function (li) { btn(li).tabIndex = li === to ? 0 : -1; });
      btn(to).focus();
    }

    order.forEach(function (li, i) {
      var b = btn(li);
      b.tabIndex = -1;
      b.addEventListener("click", function () { select(smapState.sel === li.getAttribute("data-stop") ? "" : li.getAttribute("data-stop")); });
      b.addEventListener("mouseenter", function () { if (WIDE.matches && smapState.sel !== li.getAttribute("data-stop")) show(li, "preview"); });
      b.addEventListener("mouseleave", resting);
      b.addEventListener("focus", function () { if (WIDE.matches && smapState.sel !== li.getAttribute("data-stop")) show(li, "preview"); });
      b.addEventListener("blur", resting);
      b.addEventListener("keydown", function (e) {
        var j = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: order.length - 1 }[e.key];
        if (j === undefined) { if (e.key === "Escape" && smapState.sel) { e.preventDefault(); select(""); } return; }
        e.preventDefault();
        rove(order[(j + order.length) % order.length]);
      });
    });
    if (!order.some(function (li) { return btn(li).tabIndex === 0; })) btn(order[order.length - 1]).tabIndex = 0;

    root.classList.add("is-ready");
    resting();
    layout();
    if (window.ResizeObserver) new ResizeObserver(function () { layout(); }).observe(root);
    onWideChange(function () { layout(); resting(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  }

  /* ---------- Work: career trajectory ----------
     Six milestones on one rising route, evenly spaced so every label has the same room. Each
     milestone is a toggle button that filters the case studies by organization. Below 768px
     the same buttons are a stacked list. */
  function initCareerPath() {
    var nav = $("[data-cpath]");
    if (!nav) return;
    var svg = $(".cp-svg", nav), ol = $("ol", nav), items = $$("li", ol);
    var nodes = items.map(function (li) { return $(".cp-node", li); });
    if (items.length < 2) return;

    function draw() {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      nav.classList.toggle("is-list", !WIDE.matches);
      if (!WIDE.matches) { items.forEach(function (li) { li.style.left = li.style.top = ""; }); return; }
      var W = nav.clientWidth, H = 150, n = items.length;
      // Inset the first and last stops by half their label, so nothing clips at either edge.
      var half = function (li) { return Math.max($(".cp-lbl b", li).offsetWidth, $(".cp-yr", li).offsetWidth) / 2 + 4; };
      var x0 = Math.max(half(items[0]), 28), x1 = W - Math.max(half(items[n - 1]), 28);
      // When neighbors' labels would touch, every other stop moves its name and years one line
      // out, and the route rises more gently so the two lines stay apart.
      var lw = items.map(function (li) { return Math.max($(".cp-lbl b", li).offsetWidth, $(".cp-yr", li).offsetWidth); });
      var gap = (x1 - x0) / (n - 1), tight = lw.some(function (w, i) { return i && (w + lw[i - 1]) / 2 + 12 > gap; });
      nav.classList.toggle("is-stagger", tight);
      var rise = tight ? 20 : 46, wob = tight ? 3 : 6;
      var pts = items.map(function (li, i) {
        var t = i / (n - 1);
        return { x: x0 + (x1 - x0) * t, y: 100 - rise * t + wob * Math.sin(t * Math.PI * 2) };
      });
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      svg.setAttribute("width", W); svg.setAttribute("height", H);
      // A quiet lead in from the margin: dotted, and it stops well short of the first stop.
      if (x0 > 60) svgEl("path", { d: "M2 " + (pts[0].y + 10) + " Q" + (x0 * 0.45) + " " + (pts[0].y + 8) + " " + (x0 - 26) + " " + (pts[0].y + 2), "class": "cp-lead" }, svg);
      var d = "M" + pts[0].x + " " + pts[0].y;
      for (var i = 0; i < n - 1; i++) {
        var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        d += " C" + (p1.x + (p2.x - p0.x) / 6).toFixed(1) + " " + (p1.y + (p2.y - p0.y) / 6).toFixed(1) + " " +
          (p2.x - (p3.x - p1.x) / 6).toFixed(1) + " " + (p2.y - (p3.y - p1.y) / 6).toFixed(1) + " " + p2.x.toFixed(1) + " " + p2.y.toFixed(1);
      }
      svgEl("path", { d: d, "class": "cp-route" }, svg);
      items.forEach(function (li, i) {
        li.style.left = pts[i].x + "px"; li.style.top = pts[i].y + "px";
        li.classList.toggle("start", i === 0); li.classList.toggle("end", i === n - 1);
        li.classList.toggle("cp-alt", tight && i % 2 === 1);
      });
    }

    // Arrow keys move between milestones; one tab stop for the route.
    function rove(i) { nodes.forEach(function (b, j) { b.tabIndex = j === i ? 0 : -1; }); nodes[i].focus(); }
    nodes.forEach(function (b, i) {
      b.tabIndex = i === 0 ? 0 : -1;
      b.addEventListener("click", function () {
        var key = items[i].getAttribute("data-stop");
        setCaseFilter({ org: casesState.org === key ? "" : key }, b, "trajectory");
      });
      b.addEventListener("keydown", function (e) {
        var j = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: nodes.length - 1 }[e.key];
        if (j === undefined) return;
        e.preventDefault();
        rove((j + nodes.length) % nodes.length);
      });
    });

    // An open case study lights its milestone (separate from the filter ring).
    function markCurrent() {
      var open = $$("details.case[open]").filter(function (d) { return !d.hidden; }).pop();
      var key = open ? open.getAttribute("data-org") : "";
      items.forEach(function (li) { li.classList.toggle("is-cur", li.getAttribute("data-stop") === key); });
    }
    $$("details.case").forEach(function (d) { d.addEventListener("toggle", markCurrent); });

    nav.classList.add("is-ready");
    draw(); markCurrent();
    if (window.ResizeObserver) { var lastW = 0; new ResizeObserver(function () { if (nav.clientWidth !== lastW) { lastW = nav.clientWidth; draw(); } }).observe(nav); }
    onWideChange(draw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  }

  /* ---------- Work: the case study grid, its filter bar and the persona framing ---------- */
  var casesState = { org: "", theme: "all", ready: false };
  var CASE_ORGS = {
    allscripts: "ECIN / Allscripts", aha: "American Hospital Association", vynca: "Vynca", invitae: "Invitae",
    lucem: "Lucem Health", nahq: "NAHQ", "product-advisory": "Product Advisory"
  };
  // Persona framing for the work page: which groups come first and which cases are picked.
  var CASES_FRAMING = {
    search: { groups: ["AI & data products", "Invitae", "Vynca", "American Hospital Association", "Toolkits", "Maker & family products", "Games"], picks: ["order-flow", "task-manager", "aha-guide", "early-detection"] },
    founders: { groups: ["AI & data products", "Toolkits", "Maker & family products", "Games", "Invitae", "Vynca", "American Hospital Association"], picks: ["guided-lms", "pa-assessment", "datum", "ai-coach"] }
  };
  var lastFilterTrigger = null;

  function caseEls() {
    var list = $("#cases");
    return list ? { list: list, items: $$("[data-tags][data-org]", list), groups: $$("[data-group]", list) } : null;
  }
  function themeLabel(f) {
    var c = $('[data-cases-filter] .chip[data-filter="' + f + '"]');
    return c ? c.firstChild.textContent.trim() : f;
  }
  function matches(item, st) {
    var tags = " " + item.getAttribute("data-tags") + " ";
    return (!st.org || item.getAttribute("data-org") === st.org) && (st.theme === "all" || tags.indexOf(" " + st.theme + " ") > -1);
  }

  // One place applies the filters. opts.focus: where focus goes after the change (or null to leave it).
  function setCaseFilter(next, trigger, source) {
    var els = caseEls();
    if (!els) return;
    if ("org" in next) casesState.org = CASE_ORGS[next.org] ? next.org : "";
    if ("theme" in next) casesState.theme = next.theme || "all";
    if (trigger && (casesState.org || casesState.theme !== "all")) lastFilterTrigger = trigger;
    var st = casesState, shown = 0;
    els.items.forEach(function (i) { var hit = matches(i, st); i.hidden = !hit; if (hit) shown++; });
    els.groups.forEach(function (g) { g.hidden = !$$("[data-tags]", g).some(function (i) { return !i.hidden; }); });

    // theme chips: pressed state, and counts that respect the stop filter
    $$("[data-cases-filter] .chip").forEach(function (c) {
      var f = c.getAttribute("data-filter");
      c.setAttribute("aria-pressed", f === st.theme ? "true" : "false");
      var n = els.items.filter(function (i) { return matches(i, { org: st.org, theme: f }); }).length;
      var badge = $(".n", c);
      if (!badge) { badge = document.createElement("span"); badge.className = "n"; c.appendChild(badge); }
      badge.textContent = n;
    });
    // trajectory: active ring and counts
    $$("[data-cpath] li").forEach(function (li) {
      var key = li.getAttribute("data-stop"), on = key === st.org;
      li.classList.toggle("is-active", on);
      $(".cp-node", li).setAttribute("aria-pressed", on ? "true" : "false");
      var n = els.items.filter(function (i) { return i.getAttribute("data-org") === key; }).length;
      var cn = $("[data-cp-n]", li);
      if (cn) cn.textContent = n ? plural(n, "case study", "case studies") : "No case studies yet";
    });
    $("[data-cpath]") && $("[data-cpath]").classList.toggle("has-active", !!st.org);

    renderFilterBar(shown, els.items.length);
    if (casesState.ready) {
      syncUrl();
      if (source) track("filter", { list: "cases", source: source, org: st.org || "all", filter: st.theme });
    }
  }

  function renderFilterBar(shown, total) {
    var bar = $("[data-filter-bar]");
    if (!bar) return;
    var st = casesState, any = !!st.org || st.theme !== "all";
    var chips = $("[data-fb-chips]", bar);
    chips.innerHTML = "";
    function chip(kind, label, clear) {
      var li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "fb-chip"; b.setAttribute("data-fb-kind", kind);
      b.setAttribute("aria-label", "Remove filter: " + label);
      b.innerHTML = '<span class="fb-k">' + (kind === "org" ? "Role" : "Theme") + "</span> " + esc(label) + ' <span class="fb-x" aria-hidden="true">×</span>';
      b.addEventListener("click", function () {
        var sib = li.nextElementSibling || li.previousElementSibling;
        var sibKind = sib && $(".fb-chip", sib).getAttribute("data-fb-kind");
        setCaseFilter(clear, null, "chip");
        // focus: the chip that took this one's place, else the matching control
        var again = sibKind && $('.fb-chip[data-fb-kind="' + sibKind + '"]', bar);
        restoreFocus(again);
      });
      li.appendChild(b); chips.appendChild(li);
    }
    if (st.org) chip("org", CASE_ORGS[st.org], { org: "" });
    if (st.theme !== "all") chip("theme", themeLabel(st.theme), { theme: "all" });
    chips.hidden = !any;
    $$("[data-fb-reset]").forEach(function (b) { if (b.closest("[data-filter-bar]")) b.hidden = !any; });
    $("[data-fb-status]", bar).textContent = any
      ? "Showing " + shown + " of " + plural(total, "case study", "case studies")
      : "Showing all " + plural(total, "case study", "case studies");

    var empty = $("[data-fb-empty]");
    if (empty) {
      empty.hidden = shown > 0;
      if (!shown) {
        var why = $("[data-fb-empty-why]", empty), res = st.org && $('[data-cpath] li[data-stop="' + st.org + '"] .cp-res');
        var bits = [];
        if (st.org) bits.push(CASE_ORGS[st.org]);
        if (st.theme !== "all") bits.push(themeLabel(st.theme));
        why.innerHTML = "Nothing here for " + esc(bits.join(" with ")) + " yet." +
          (res && !$$("#cases [data-org=\"" + st.org + "\"]").length ? ' <a href="' + esc(res.getAttribute("href")) + '">' + esc(res.textContent) + "</a>." : "");
      }
    }
    var lens = window.SitePrefs ? window.SitePrefs.current().lens : "";
    var pn = $("[data-fb-persona]", bar);
    if (pn) {
      pn.hidden = !CASES_FRAMING[lens];
      if (CASES_FRAMING[lens]) $("[data-fb-persona-text]", pn).textContent = "Ordered for " + PERSONA_CONFIG[lens].name + ".";
    }
    // Show all personas appears only when a persona is active; with none it would do nothing.
    $$("[data-fb-personas]").forEach(function (b) { b.hidden = !CASES_FRAMING[lens]; });
  }

  // After a reset: back to the control that set the filter, else the theme chips' "All".
  function restoreFocus(preferred) {
    var target = [preferred, lastFilterTrigger, $('[data-cases-filter] .chip[data-filter="all"]'), $("[data-fb-status]")].filter(visible)[0];
    if (target) {
      if (target === lastFilterTrigger && target.classList.contains("cp-node")) {
        $$("[data-cpath] .cp-node").forEach(function (b) { b.tabIndex = b === target ? 0 : -1; });
      }
      target.focus();
    }
  }

  function syncUrl() {
    try {
      var u = new URL(location.href);
      if (casesState.org) u.searchParams.set("org", casesState.org); else u.searchParams.delete("org");
      if (casesState.theme !== "all") u.searchParams.set("filter", casesState.theme); else u.searchParams.delete("filter");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    } catch (e) { /* the filter still applies */ }
  }

  // Persona framing: reorder groups and badge picks. It never hides a card.
  function frameCases() {
    var els = caseEls();
    if (!els) return;
    var lens = window.SitePrefs ? window.SitePrefs.current().lens : "";
    var cfg = CASES_FRAMING[lens];
    if (!els.list._order) els.list._order = els.groups.slice();
    var groups = els.list._order.slice();
    if (cfg) {
      var name = function (g) { var h = $("header h3", g); return h ? h.textContent.trim() : ""; };
      groups.sort(function (a, b) {
        var ia = cfg.groups.indexOf(name(a)), ib = cfg.groups.indexOf(name(b));
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
    }
    var anchor = els.groups[els.groups.length - 1].nextSibling;
    groups.forEach(function (g) { els.list.insertBefore(g, anchor); });
    els.items.forEach(function (i) {
      var on = !!cfg && cfg.picks.indexOf(i.id) > -1, tag = $(".pick-tag", i);
      i.classList.toggle("is-pick", on);
      if (on && !tag) {
        tag = document.createElement("span"); tag.className = "pick-tag";
        var meta = $(".meta", i); if (meta) meta.parentNode.insertBefore(tag, meta);
      }
      if (tag) { tag.hidden = !on; if (on) tag.textContent = "Picked for " + PERSONA_CONFIG[lens].name; }
    });
    if (casesState.ready) setCaseFilter({}, null, null);
  }

  function initCaseFilters() {
    var els = caseEls();
    if (!els || !$("[data-filter-bar]")) return;
    $$("[data-cases-filter] .chip").forEach(function (c) {
      c.addEventListener("click", function () {
        var f = c.getAttribute("data-filter");
        setCaseFilter({ theme: f }, c, "theme");
      });
    });
    $$("[data-fb-reset]").forEach(function (b) {
      b.addEventListener("click", function () {
        var back = lastFilterTrigger;
        setCaseFilter({ org: "", theme: "all" }, null, "reset");
        restoreFocus(back);
      });
    });
    $$("[data-fb-personas]").forEach(function (b) {
      b.addEventListener("click", function () {
        var inEmpty = !!b.closest("[data-fb-empty]");
        setPref("lens", "");
        applyPersona(false);
        track("persona_reset", { from: "work_filter_bar" });
        restoreFocus(inEmpty ? $("[data-fb-reset]", $("[data-fb-empty]")) : null);
      });
    });
    var q = new URLSearchParams(location.search);
    var org = q.get("org") || "", theme = q.get("filter") || "all";
    if (!$('[data-cases-filter] .chip[data-filter="' + theme + '"]')) theme = "all";
    // a link to one case study wins over filters that would hide it
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target && target.closest && target.closest("#cases")) {
      var card = target.closest("[data-org]");
      if (card && !matches(card, { org: CASE_ORGS[org] ? org : "", theme: theme })) { org = ""; theme = "all"; }
    }
    frameCases();
    setCaseFilter({ org: org, theme: theme }, null, null);
    casesState.ready = true;
    // A link to a case on this page (Ask, a shared #anchor) while filters hide it: drop the
    // filters, then open it and bring it into view.
    window.addEventListener("hashchange", function () {
      var el = location.hash && document.getElementById(location.hash.slice(1));
      var card = el && el.closest && el.closest("#cases [data-org]");
      if (!card || matches(card, casesState)) return;
      setCaseFilter({ org: "", theme: "all" }, null, "deep_link");
      if (card.tagName === "DETAILS") card.open = true;
      card.scrollIntoView({ block: "start" });
    });
    if (q.has("org") || q.has("filter")) syncUrl();   // also clears filters a deep link dropped
  }

  /* ---------- go ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    initYears();
    initNav();
    initFilters();
    openHash();
    initReveal();
    initSectorMap();
    initAsk();
    initCompassCorner();
    initPrefs();
    initLens();
    initContact();
    initSharedBar();
    initFinder();
    initConsent();
    initShots();
    initCarousels();
    initCareerPath();
    initCaseFilters();
    $$("details.case").forEach(function (d) {
      d.addEventListener("toggle", function () { if (d.open) track("case_study_open", { case_id: d.id }); });
    });
    var y = $("#year"); if (y) y.textContent = new Date().getFullYear();
  });
  window.addEventListener("hashchange", openHash);
})();
