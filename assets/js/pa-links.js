/* pa-links.js: cross site attribution and conversion events for Product Advisory sites. Same file on every site.
   1. A link to another *.productadvisory.co site gets src (this site), host (this hostname) and asset (the link's
      data-asset, else this page) at the moment it is followed, so pages, canonicals, OpenGraph URLs and sitemaps
      stay clean. Params a link already has are kept.
   2. Conversions go to the page's own analytics (whichever it has) and to a "pa:conversion" DOM event:
      toolkit_download (a download link or a .csv, .md, .xlsx, .pdf, .zip, .docx file), advisory_inquiry (a link to
      /book or /contact, a mailto link, or a submitted form[data-inquiry]) and signup (form[data-signup] submitted).
   Only the event name, this site, the asset and a file or page name are sent: never an address, a typed value or
   anything else from a form. */
(function (win, doc) {
  if (!win || !doc || win.__paLinks) return;
  win.__paLinks = true;
  var SITES = { www: "www", productadvisory: "www", portfolio: "portfolio", assessment: "learning", guide: "guide", datum: "datum", games: "games" };
  var host = String(win.location.hostname || "").toLowerCase();
  var sub = host.replace(/\.productadvisory\.co$/, "").split(".")[0];
  var SRC = SITES[sub] || (doc.documentElement.getAttribute("data-pa-site") || "site");
  var FILE = /\.(csv|md|xlsx|xls|pdf|zip|docx|pptx)$/i;
  var clean = function (v) { return String(v || "").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60); };
  function pageAsset() { return clean(win.location.pathname.replace(/\.html?$/i, "").replace(/^\/+|\/+$/g, "")) || "home"; }
  function assetOf(el) {
    var tagged = el && el.closest && el.closest("[data-asset]");
    return (tagged && clean(tagged.getAttribute("data-asset"))) || pageAsset();
  }
  function isOurs(h) { return /(^|\.)productadvisory\.co$/i.test(h); }

  function send(name, props) {
    var p = { site: SRC };
    Object.keys(props || {}).forEach(function (k) { if (props[k]) p[k] = String(props[k]).slice(0, 80); });
    try { if (typeof win.PAEvent === "function") win.PAEvent(name, p); } catch (e) { /* www and portfolio */ }
    try { if (win.PAAnalytics && typeof win.PAAnalytics.capture === "function") win.PAAnalytics.capture(name, p); } catch (e) { /* guide and games */ }
    var learning = !!(win.PAAnalytics && typeof win.PAAnalytics.event === "function");   // sends to Google and PostHog itself
    try { if (learning) win.PAAnalytics.event(name, p); } catch (e) { /* Learning */ }
    try { if (!learning && Array.isArray(win.dataLayer)) win.dataLayer.push(Object.assign({ event: name }, p)); } catch (e) { /* Tag Manager */ }
    try { doc.dispatchEvent(new CustomEvent("pa:conversion", { detail: Object.assign({ event: name }, p) })); } catch (e) { /* old browser */ }
  }

  function linkFrom(e) { var t = e.target; return t && t.closest ? t.closest("a[href]") : null; }
  function decorate(a) {
    var u; try { u = new URL(a.getAttribute("href"), win.location.href); } catch (e) { return null; }
    if (/^https?:$/.test(u.protocol) && isOurs(u.hostname) && u.hostname.toLowerCase() !== host) {
      var changed = false;
      [["src", SRC], ["host", host || "unknown"], ["asset", assetOf(a)]].forEach(function (kv) {
        if (!u.searchParams.has(kv[0])) { u.searchParams.set(kv[0], kv[1]); changed = true; }
      });
      if (changed) a.setAttribute("href", u.toString());
    }
    return u;
  }
  function onLink(e) {
    var a = linkFrom(e); if (!a) return;
    var u = decorate(a);
    if (e.type !== "click" && e.type !== "auxclick") return;
    if (e.type === "auxclick" && e.button !== 1) return;
    var href = a.getAttribute("href") || "";
    if (/^(blob|data):/i.test(href)) return;   // a file built in the page: the code that builds it reports it
    if (/^mailto:/i.test(href)) return send("advisory_inquiry", { asset: assetOf(a), via: "email" });
    if (!u) return;
    var file = u.pathname.split("/").pop();
    if (a.hasAttribute("download") || FILE.test(u.pathname)) return send("toolkit_download", { asset: assetOf(a), file: clean(file.replace(FILE, "")) || "file", type: (file.match(FILE) || [, "file"])[1].toLowerCase() });
    if (/^\/(book|contact)(\.html)?\/?$/i.test(u.pathname) && (isOurs(u.hostname) || u.hostname === host)) return send("advisory_inquiry", { asset: assetOf(a), via: clean(u.pathname) });
  }
  function onSubmit(e) {
    var f = e.target; if (!f || !f.closest) return;
    if (f.hasAttribute("data-inquiry")) send("advisory_inquiry", { asset: assetOf(f), via: clean(f.getAttribute("data-inquiry")) || "form" });
    if (f.hasAttribute("data-signup")) send("signup", { asset: assetOf(f), via: clean(f.getAttribute("data-signup")) || "form" });
  }
  ["click", "auxclick", "contextmenu"].forEach(function (t) { doc.addEventListener(t, onLink, true); });
  doc.addEventListener("submit", onSubmit, true);
  win.PALinks = { decorate: decorate, send: send, site: SRC };
})(typeof window !== "undefined" ? window : null, typeof document !== "undefined" ? document : null);
