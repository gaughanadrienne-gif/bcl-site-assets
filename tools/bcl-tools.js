/* Boulder Creek Local — embedded tools (GitHub + jsDelivr, no app server).
 * Renders into whichever of these divs exists on the page:
 *   #bcl-directory  #bcl-food  #bcl-events  #bcl-status  #bcl-rain
 * Data: /data/*.json in this repo, served via jsDelivr.
 * Trust rules: missing data is "unavailable", never an inferred all-clear.
 * Emergencies always route to 911 and official agencies.
 */
(function () {
  "use strict";
  var BCL_CODE_URL = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';

  var REPO = (typeof window !== "undefined" && window.BCL_REPO) || "https://cdn.jsdelivr.net/gh/gaughanadrienne-gif/bcl-site-assets@main";
  var NWS_POINT = { lat: 37.1261, lon: -122.1222 }; // downtown Boulder Creek

  var LOCAL_ALLOWLIST = ["Boulder Creek", "Brookdale", "Ben Lomond", "Lompico", "Zayante", "San Lorenzo Valley", "Felton", "Scotts Valley"];
  // Businesses that are local despite an out-of-valley (usually Los Gatos) mailing address.
  // Exact display names; reconciled against verified winery names in Task 7.
  var LOCAL_EXCEPTIONS = ["David Bruce Winery", "Byington Vineyard & Winery", "Loma Prieta Winery", "Muns Vineyard", "Burrell School Vineyards & Winery", "Lago Lomita Vineyards"];
  // Localities ordered closest -> farthest for within/between-tier sorting.
  var LOCALITY_ORDER = ["Boulder Creek", "Brookdale", "Ben Lomond", "Lompico", "Zayante", "San Lorenzo Valley", "Felton", "Scotts Valley", "Los Gatos", "Saratoga", "Santa Cruz", "Soquel", "Capitola", "Aptos", "Corralitos", "Campbell", "San Jose", "Watsonville"];

  function isLocal(l) {
    if (l && l.local === true) return true;
    if (l && LOCAL_EXCEPTIONS.indexOf(l.name) >= 0) return true;
    return !!(l && LOCAL_ALLOWLIST.indexOf(l.locality) >= 0);
  }
  function localityRank(l) {
    var i = l ? LOCALITY_ORDER.indexOf(l.locality) : -1;
    return i < 0 ? Infinity : i;
  }
  function byRankThenName(a, b) {
    var ra = localityRank(a), rb = localityRank(b);
    if (ra !== rb) return ra - rb;
    return String(a.name || "").localeCompare(String(b.name || ""));
  }
  function arrangeListings(rows, cap) {
    var local = rows.filter(isLocal).sort(byRankThenName);
    var nearby = rows.filter(function (l) { return !isLocal(l); }).sort(byRankThenName);
    if (cap && cap > 0) nearby = nearby.slice(0, cap);
    return { local: local, nearby: nearby };
  }

  /* Resident-first ordering: everyday needs lead; search-once categories close the page. */
  var CAT_GROUPS = [
    /* Batch C: the Directory opens on food, shops and everyday services; home trades follow. */
    ["Food & Drink", ["Food and Drink", "Vineyards & Wine Tasting"]],
    ["Shops & Essentials", ["Shopping", "Errands & Essentials", "Automotive", "Transportation", "Utilities & Essential Services"]],
    ["Health & Personal", ["Health & Wellness", "Sports & Fitness", "Beauty", "Pets & Animals", "Pets", "Florists"]],
    ["Family & Learning", ["Education & Childcare"]],
    ["Community & Civic", ["Community & Nonprofit", "Government & Public Services", "Emergency & Public Safety", "Parks & Recreation", "Arts & Culture"]],
    ["Home & Property", ["General Contractors & Construction", "Plumbing & HVAC", "Electrical & Solar", "Landscaping & Gardening", "Tree Care & Defensible Space", "Excavation, Grading & Paving", "Handyman & Property Maintenance", "House Cleaning", "Well & Pump / Water", "Home Services & Repair"]],
    ["Money & Property", ["Money & Professional Services", "Real Estate"]],
    ["Stay", ["Lodging"]],
    ["Weddings & Celebrations", ["Event Venues", "Catering & Bar", "Cakes & Desserts", "Wedding Services", "Party Rentals & Decor", "Kids Parties"]]
  ];
  var CAT_ORDER = [];
  var GROUP_OF = {};
  CAT_GROUPS.forEach(function (g) {
    g[1].forEach(function (c) { CAT_ORDER.push(c); GROUP_OF[c] = g[0]; });
  });
  // Categories whose nearby (non-local) listings have inherent value regardless
  // of distance - essential/civic/safety services (e.g. county 9-1-1, alerts,
  // hotlines). Never capped in display and never archived by curation. These
  // are also the categories badged "Countywide service".
  var COUNTYWIDE_CATEGORIES = ["Emergency & Public Safety", "Health & Wellness", "Government & Public Services", "Utilities & Essential Services", "Community & Nonprofit", "Transportation"];
  // CAP_EXEMPT = countywide categories plus categories exempt from the nearby
  // cap for market reasons only. Home Services & Repair
  // Home trades operate valley-wide without a six-listing cap, but
  // a Santa Cruz locksmith is not a "Countywide service" and keeps its
  // location badge.
  var CAP_EXEMPT = COUNTYWIDE_CATEGORIES.concat(["Home Services & Repair"]);
  function orderedCategoryNames(present) {
    var known = CAT_ORDER.filter(function (c) { return present.indexOf(c) >= 0; });
    var unknown = present.filter(function (c) { return CAT_ORDER.indexOf(c) < 0; }).sort();
    return known.concat(unknown);
  }
  function groupLabelOf(cat) { return GROUP_OF[cat] || null; }

  /* ---------- directory: where a listing is, and who it serves ----------
     Two different facts that were previously both invisible. The reader had to
     infer location from the address line and the section it sat in, which does
     not survive a search that flattens the tiers.

     The badge carries LOCATION only, because it is the fact we have for every
     one of the 318 listings. Service area is free text with 103 distinct values
     and 65 blanks, so it cannot carry a badge; it gets its own line when it
     says Boulder Creek and the business is somewhere else. */
  var SLV_LOCALITIES = ["Brookdale", "Ben Lomond", "Lompico", "Zayante", "Felton", "San Lorenzo Valley"];

  function servesBoulderCreek(l) {
    return !!(l && /boulder creek/i.test(l.service_area || ""));
  }
  /* True only when the fact is not already obvious from the badge. */
  function showsServesBoulderCreek(l) {
    return !!(l && l.locality !== "Boulder Creek" && servesBoulderCreek(l));
  }
  function listingBadge(l) {
    if (!l) return "";
    var loc = l.locality || "";
    if (loc === "Boulder Creek") {
      /* Home-based trades use a service-area label rather than a storefront address. */
      return l.no_storefront ? "Boulder Creek based, mobile" : "In Boulder Creek";
    }
    if (SLV_LOCALITIES.indexOf(loc) >= 0) return "In the San Lorenzo Valley";
    if (loc === "Scotts Valley") return "In Scotts Valley";
    /* Essential and civic services are useful regardless of distance, and the
       category list that encodes that is COUNTYWIDE_CATEGORIES (not the wider
       CAP_EXEMPT). Badging a county crisis line "Outside the valley" would be
       true and useless. */
    if (COUNTYWIDE_CATEGORIES.indexOf(l.category) >= 0) return "Countywide service";
    /* The ridge wineries carry a Los Gatos mailing address but are local. */
    if (isLocal(l)) return "In the Santa Cruz Mountains";
    return "Outside the valley";
  }
  function badgeIsBoulderCreek(l) {
    return l && l.locality === "Boulder Creek";
  }
  /* A maps link, only where there is a real published address. Every
     no_storefront listing carries address null and no coordinates, so this
     cannot leak a home address; keep the address check rather than trusting
     the flag alone. */
  function directionsUrl(l) {
    if (!l || l.no_storefront || !l.address) return "";
    var dest = l.address + (l.locality ? ", " + l.locality : "") + ", CA";
    return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(dest);
  }

  /* ---------- shared ---------- */

  function isDateLike(v) {
    return !!v && typeof v.getTime === "function" && !isNaN(v.getTime());
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* Keep the listing identity through the trip to /contact. The contact page
     owns the form fields; this bundle only supplies one escaped reference
     containing the card's visible name and the source URL a reviewer needs. */
  function correctionHref(name, url) {
    var bits = [String(name || "").trim(), String(url || "").trim()].filter(Boolean);
    return "/contact?topic=correction&reference=" + encodeURIComponent(bits.join("\n"));
  }

  /* Custom events only. Squarespace can emit its initial page view before
     this footer script loads. Do not pass URL parameters or referrer data. */

  function track(name, params) {
    try {
      if (typeof window === "undefined" || typeof window.gtag !== "function") return false;
      if (location.origin !== "https://www.bouldercreeklocal.com") return false;
      var payload = Object.assign({}, params);
      delete payload.search_term;
      delete payload.link_url;
      payload.page_location = location.origin + location.pathname;
      payload.page_referrer = "";
      window.gtag("event", name, payload);
      return true;
    } catch (err) { return false; }
  }

  /* GA4 truncates string values at 100 characters and silently drops the rest,
     so trim here where it is visible rather than at the edge. */
  function trackText(v, max) {
    return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max || 100);
  }

  var CSS_ID = "bcl-tools-css-v33";
  /* The header-injection CSS breaks BCL code blocks out of Squarespace's
     Fluid Engine grid with :has(.bcl-full) rules. Browsers without :has()
     (Firefox ESR 115 and older, Safari < 15.4, Chrome < 105) drop those
     rules entirely, collapsing every tool page into a ~200px column.
     Reproduce: strip :has() rules in devtools; a museum visitor hit this
     on 2026-07-22. Fallback: tag the same ancestors with a real class and
     inject equivalent class-keyed rules. */
  function legacyFullWidthFallback() {
    var supportsHas = false;
    try {
      supportsHas = !!(window.CSS && CSS.supports && CSS.supports("selector(:has(*))"));
    } catch (e) { supportsHas = false; }
    if (supportsHas) return;
    if (document.getElementById("bcl-hasfull-fallback")) return;
    var fulls = document.querySelectorAll(".bcl-full");
    if (!fulls.length) return;
    for (var i = 0; i < fulls.length; i++) {
      var node = fulls[i].parentNode;
      while (node && node.nodeType === 1 && node !== document.body) {
        var cl = node.classList;
        if (cl && (cl.contains("page-section") || cl.contains("fluid-engine") || cl.contains("fe-block") || cl.contains("sqs-block-code") || cl.contains("sqs-block") || node.tagName === "SECTION")) {
          cl.add("bcl-hasfull");
        }
        node = node.parentNode;
      }
    }
    var css = [
      ".page-section.bcl-hasfull .content-wrapper, section.bcl-hasfull .content-wrapper { max-width: none !important; padding: 0 !important; }",
      ".page-section.bcl-hasfull { min-height: 0 !important; }",
      ".fluid-engine.bcl-hasfull { grid-template-columns: 1fr !important; grid-template-rows: auto !important; }",
      ".fe-block.bcl-hasfull { grid-area: auto !important; grid-column: 1 / -1 !important; position: static !important; transform: none !important; width: 100% !important; }",
      ".sqs-block-code.bcl-hasfull, .sqs-block-code.bcl-hasfull .sqs-block-content { padding: 0 !important; width: 100% !important; }",
      ".sqs-block.bcl-hasfull { padding: 0 !important; }"
    ].join("\n");
    var st = document.createElement("style");
    st.id = "bcl-hasfull-fallback";
    st.appendChild(document.createTextNode(css));
    document.head.appendChild(st);
  }

  function injectCSS() {
    if (document.getElementById(CSS_ID)) return;
    /* An older cached copy of this script may have injected its stylesheet
       already; stale CSS with new markup renders unstyled. Replace it. */
    [].slice.call(document.querySelectorAll("style[id^='bcl-tools-css']")).forEach(function (n) { n.remove(); });
    var css = [
      /* --bcl-muted was #67716b, which is 4.49:1 on the cream page background
         and so misses WCAG AA by 0.01. #626c66 is 4.83:1 and visually a step
         darker at most. The token itself is declared in the header Code
         Injection, which cannot be read back or driven by script and has caused
         permanent loss, so it is overridden here instead: this stylesheet is
         appended to <head> after that block, same :root specificity, so it
         wins. Do not "fix" this by editing the panel. */
      ":root{--bcl-muted:#626c66;}",
      /* The global newsletter button is normal-sized text, so white needs a
         darker action surface than the original clay. Keep every interactive
         state on the approved dark clay rather than dropping back below AA. */
      ".bcl-letter-form button.primary,.bcl-letter-form button.primary:hover,.bcl-letter-form button.primary:focus-visible{background:#b04a2c !important;border-color:#b04a2c !important;color:#fff !important;}",
      ".header-burger-btn:focus-visible{outline:3px solid #d56e47;outline-offset:3px;}",
      "@media (max-width:799px){.header-burger-btn{box-sizing:border-box;min-width:44px!important;min-height:44px!important;}.header-menu,.header-menu-nav-item,.header-menu-nav-item a,.header-burger-btn .burger-inner,.header-burger-btn .burger-inner>*{animation-duration:.22s!important;animation-delay:0s!important;transition-duration:.22s!important;transition-delay:0s!important;}}",
      "@media (prefers-reduced-motion:reduce){.header-menu,.header-menu-nav-item,.header-menu-nav-item a,.header-burger-btn .burger-inner,.header-burger-btn .burger-inner>*{animation-duration:.01ms!important;animation-delay:0s!important;transition-duration:.01ms!important;transition-delay:0s!important;}}",
      ".bcl-tool{font-family:Inter,Arial,sans-serif;color:#1c2a26 !important;line-height:1.5;margin:0 auto;}",
      ".bcl-tool *{box-sizing:border-box;}",
      ".bcl-tool h3{font-family:'Cormorant Garamond',Georgia,serif;color:#173f36 !important;font-size:1.5rem;margin:1.6em 0 .5em;}",
      ".bcl-controls{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 18px;}",
      ".bcl-controls input,.bcl-controls select{font-family:Inter,Arial,sans-serif;font-size:.95rem;padding:10px 14px;border:1px solid #cfc9b8;background:#fffdf8 !important;color:#1c2a26 !important;}",
      ".bcl-controls input{flex:1 1 220px;}",
      ".bcl-controls select{flex:0 1 auto;max-width:100%;}",
      "#bcl-directory .bcl-controls input:not([type=checkbox]),#bcl-directory .bcl-controls select,#bcl-food .bcl-controls input:not([type=checkbox]),#bcl-food .bcl-controls select,#bcl-events .bcl-controls input:not([type=checkbox]),#bcl-events .bcl-controls select,#bcl-rentals .bcl-controls input:not([type=checkbox]),#bcl-rentals .bcl-controls select,#bcl-jobs .bcl-controls input:not([type=checkbox]),#bcl-jobs .bcl-controls select{min-height:44px;box-sizing:border-box;border-radius:4px;}",
      "#bcl-directory .bcl-chip,#bcl-events .bcl-chip,.bcl-controls .bcl-checklabel{min-height:44px;box-sizing:border-box;align-items:center;}",
      ".bcl-filter-reset,.bcl-job-more{min-height:44px;padding:10px 16px;border:1px solid #173f36;border-radius:0;background:#fffdf8;color:#173f36;font:600 .9rem Inter,Arial,sans-serif;cursor:pointer;}.bcl-filter-reset:hover,.bcl-job-more:hover{background:#173f36;color:#fffdf8;}.bcl-filter-reset:focus-visible,.bcl-job-more:focus-visible{outline:3px solid #d56e47;outline-offset:3px;}",
      ".bcl-rent-limit{display:flex;flex-direction:column;gap:6px;flex:1 1 220px;}.bcl-rent-limit input{flex:0 0 auto;min-width:0;width:100%;box-sizing:border-box;}.bcl-job-pagination{margin:20px 0;}",
      ".bcl-controls .bcl-checklabel{display:flex;gap:8px;}.bcl-controls .bcl-checklabel input[type=checkbox]{width:18px;height:18px;min-width:18px;flex:0 0 18px;margin:0;}",
      "@media(max-width:640px){.bcl-controls .bcl-rent-limit{flex:0 0 auto;}}",
      /* Rentals layout: listings first, warning above them, resources and explanatory copy after them. */
      ".bcl-rent-warning:empty{display:none;}#bcl-rentals .bcl-rent-warning{margin:0 0 18px;}.bcl-rent-warning p{margin:0;}",
      ".bcl-moved-intro{display:none !important;}",
      ".bcl-rent-more{margin:28px 0 0;padding:22px 0 0;border-top:1px solid #e3ddcf;}",
      "#bcl-rentals .bcl-rent-more h2{font-size:clamp(1.5rem,3vw,2rem);line-height:1.1;margin:0 0 12px;color:#173f36 !important;}",
      ".bcl-rent-more ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px 24px;}",
      ".bcl-rent-more li{display:flex;flex-direction:column;gap:2px;padding:10px 0;border-bottom:1px solid #eee8da;}",
      ".bcl-rent-more li a{color:#2e6b46 !important;font-weight:600;}",
      ".bcl-rent-more li span{font-size:.86rem;color:#626c66 !important;line-height:1.45;}",
      ".bcl-rent-about{margin:22px 0 0;border-top:1px solid #e3ddcf;padding:14px 0 0;}",
      ".bcl-rent-about summary{cursor:pointer;font-weight:600;color:#173f36 !important;min-height:44px;display:flex;align-items:center;}",
      ".bcl-rent-about-body{max-width:72ch;padding:4px 0 8px;}.bcl-rent-about-body p{margin:0 0 12px;}",
      ".bcl-job-about{margin:22px 0 0;border-top:1px solid #e3ddcf;padding:14px 0 0;}",
      ".bcl-job-about summary{cursor:pointer;font-weight:600;color:#173f36 !important;min-height:44px;display:flex;align-items:center;}",
      ".bcl-job-about-body{max-width:72ch;padding:4px 0 8px;}.bcl-job-about-body p{margin:0 0 12px;}",
      /* Watercolor heroes on tool pages (not the homepage). The per-page cream
         fade in Custom CSS is nearly transparent past ~48% of the width, while
         long titles ran to 57-62% on desktop and 60-85% on phones, over the
         artwork (measured 2026-09-13). Cap the text measure on wide screens and
         strengthen the fade on narrow ones. Runtime CSS loads after Custom CSS. */
      "@media(min-width:901px){body:not(.homepage) .bcl-hero .bcl-wrap>h1,body:not(.homepage) .bcl-hero .bcl-wrap>.bcl-hero-lede{max-width:min(100%,640px);}}",
      "@media(max-width:900px){body:not(.homepage) .bcl-hero::before{background:linear-gradient(180deg,rgba(245,241,231,.9) 0%,rgba(245,241,231,.84) 58%,rgba(245,241,231,.6) 100%) !important;}}",
      "#bcl-events .bcl-range button,#bcl-events input[type=date],#bcl-events .bcl-ev-clear{min-height:44px;box-sizing:border-box;}",
      /* Category chips. 317 directory listings is a scanning problem, so the
         chip row stays put while the page scrolls. Sticky, not fixed: a fixed
         element inside a Squarespace code block has to be reparented to body,
         whereas sticky degrades to ordinary flow if an ancestor clips it.

         And an ancestor DID clip it. The header injection sets
         `.bcl-tool{overflow:hidden}`, which makes every tool its own scroll
         container, and a sticky element inside a container that never scrolls
         never sticks. Measured on the live page: the chip row sat at the same
         viewport offset before and after scrolling. The class is added by the
         chips code itself, so this only ever loosens the wrapper on a page that
         actually mounts chips, and /rain, /food, /events and /jobs keep the
         clipping they were given. Verified afterwards that the page still has
         no horizontal scrollbar (scrollWidth 2545 against a 2560 viewport). */
      ".bcl-tool.bcl-has-sticky{overflow:visible;}",
      ".bcl-chips{position:sticky;top:0;z-index:6;display:flex;flex-wrap:wrap;gap:6px;background:#f5f1e7 !important;padding:10px 0 10px;margin:0 0 4px;border-bottom:1px solid #e3ddcf;max-height:104px;overflow-y:auto;}",
      ".bcl-chip{font-family:'IBM Plex Mono',monospace;font-size:.64rem;letter-spacing:.06em;text-transform:uppercase;padding:6px 10px;border:1px solid #cfc9b8;border-radius:999px;background:#fffdf8 !important;color:#3d5a4b !important;cursor:pointer;white-space:nowrap;}",
      ".bcl-chip b{font-weight:500;color:#626c66 !important;margin-left:6px;}",
      ".bcl-chip.is-on{background:#173f36 !important;border-color:#173f36;color:#fffdf8 !important;}",
      ".bcl-chip.is-on b{color:#dde2d8 !important;}",
      ".bcl-chip[disabled]{opacity:.5;cursor:default;}",
      /* On a phone the row becomes one swipeable line rather than four stacked
         rows, so the sticky bar cannot eat the screen it is meant to serve. */
      "@media (max-width:640px){.bcl-chips{position:static;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;max-height:none;-webkit-overflow-scrolling:touch;}}",
      /* The Around Town category strip. Same chip idiom as the directory so the
         two browse surfaces read as one system, but not sticky: a blog listing
         is a short scroll next to 317 cards, and it is worth no layout fight. */
      ".bcl-catnav{font-family:Inter,Arial,sans-serif;display:flex;flex-wrap:wrap;gap:6px;margin:0 0 24px;}",
      ".bcl-catnav .bcl-chip{display:inline-block;text-decoration:none !important;}",
      ".bcl-catnav .bcl-chip:hover{border-color:#173f36;}",
      "@media (max-width:640px){.bcl-catnav{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;}}",
      ".bcl-count{font-family:'IBM Plex Mono',monospace;font-size:.72rem;letter-spacing:.08em;color:#626c66 !important;margin:0 0 14px;}",
      ".bcl-load-more{margin:18px 0 0;text-align:center;}",
      ".bcl-load-more button{min-height:44px;padding:10px 16px;border:1px solid #173f36;background:#173f36 !important;color:#fffdf8 !important;font-family:'IBM Plex Mono',monospace;font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;}",
      ".bcl-load-more button:focus-visible{outline:3px solid #d56e47;outline-offset:3px;}",
      ".bcl-card{background:#fffdf8 !important;border:1px solid #e3ddcf;padding:16px 18px;margin:0 0 12px;}",
      ".bcl-card .bcl-name{font-weight:600;font-size:1.05rem;color:#173f36 !important;}",
      ".bcl-card .bcl-sub{font-family:'IBM Plex Mono',monospace;font-size:.68rem;letter-spacing:.08em;color:#2f6754 !important;text-transform:uppercase;margin:2px 0 8px;}",
      ".bcl-card p{margin:0 0 8px;font-size:.92rem;color:#1c2a26 !important;}",
      ".bcl-meta{font-size:.85rem;color:#626c66 !important;margin:2px 0;}",
      ".bcl-card a{color:#2e6b46 !important;text-decoration:underline;}",
      ".bcl-verified{font-family:'IBM Plex Mono',monospace;font-size:.66rem;letter-spacing:.06em;color:#626c66 !important;margin-top:10px;}",
      ".bcl-note{background:#dde2d8;padding:12px 16px;font-size:.85rem;color:#1c2a26 !important;margin:18px 0 0;}",
      /* A note's links had no rule at all, so they fell through to the theme's
         body ink with no underline and were invisible as links. The NWS
         attribution under the forecast is one of these: the source a reader is
         told to trust over the page was unclickable-looking. Class-level, so
         this is every .bcl-note on the site, not only Mountain Status. */
      ".bcl-note a{color:#2e6b46 !important;text-decoration:underline;text-underline-offset:2px;}",
      /* Prose links, everywhere in BCL content. The theme renders an unstyled
         <a> as body ink with no underline, identical to the sentence around
         it, so every link this file did not name individually was invisible in
         production. Measured 2026-09-03: 39 of 73 links on /residents, 40 in
         the Mountain Status guide (including every link inside the disclosure
         rows), 4 on /about, 2 on /visit, 1 each on /food, /rain and the home
         hero lede. p > a and li > a are narrow enough to miss card wrappers
         and action rows, which carry their own rules already. */
      '[id^="bcl-"] p > a:not(.bcl-btn),[id^="bcl-"] li > a:not(.bcl-btn),[id^="bcl-"] .bcl-prose > a:not(.bcl-btn){color:#2e6b46 !important;text-decoration:underline;text-underline-offset:2px;}',
      /* Dark bands keep paper. Fern on #0d2c26 is about 2:1; the /about
         contact link already sat at 14.7:1 and the rule above would have
         broken it. */
      '[id^="bcl-"] .bcl-dark p > a:not(.bcl-btn),[id^="bcl-"] .bcl-dark li > a:not(.bcl-btn){color:#fffdf8 !important;}',
      ".bcl-dl-note a{color:#173f36 !important;text-decoration:underline;text-underline-offset:2px;}",
      ".bcl-unavailable{background:#f5f1e7 !important;border:1px dashed #cfc9b8;padding:18px;font-size:.92rem;color:#626c66 !important;}",
      /* The unavailable state's escape links carry brand link colour like every
         other tool link. Without this they fell through to the browser default. */
      ".bcl-unavailable a{color:#2e6b46 !important;text-decoration:underline;}",
      ".bcl-alert{background:#8f4f45 !important;color:#fffdf8 !important;padding:14px 18px;margin:0 0 14px;}",
      ".bcl-promo-band{width:100vw;margin:0 calc(50% - 50vw);background:linear-gradient(160deg,#1C4266 0%,#14304C 70%);border-top:1px solid #0d2438;border-bottom:1px solid #0d2438;}",
      /* box-sizing is REQUIRED here: this page has no global border-box reset
         (exactly one such rule in the served CSS), so width:100% plus 14px of
         horizontal padding overflowed the viewport and put a horizontal
         scrollbar on EVERY page, not just the tool pages. */
      ".bcl-ticker{display:block;width:100%;box-sizing:border-box;background:#14304C;color:#FCF8EF !important;font-family:'Oswald','IBM Plex Mono',sans-serif;font-size:.78rem;font-weight:600;letter-spacing:.16em;text-transform:uppercase;text-align:center;padding:9px 14px;text-decoration:none !important;border-bottom:2px solid #C3281C;}",
      ".bcl-ticker b{color:#E8A33D !important;}",
      ".bcl-ticker u{text-underline-offset:3px;}",
      ".bcl-ticker:hover{background:#1C4266;}",
      ".bcl-promo-inner{display:flex;align-items:center;gap:20px;flex-wrap:wrap;max-width:1180px;margin:0 auto;padding:20px 28px;}",
      ".bcl-promo-badge{width:56px;height:auto;flex:0 0 auto;}",
      ".bcl-promo-text{display:flex;flex-direction:column;gap:2px;flex:1 1 260px;min-width:220px;}",
      ".bcl-promo-kicker{font-family:'Oswald','IBM Plex Mono',sans-serif;font-size:.62rem;font-weight:600;letter-spacing:.22em;color:#FCF8EF !important;text-transform:uppercase;opacity:.85;}",
      ".bcl-promo-title{font-family:'Oswald',Impact,sans-serif;font-size:1.45rem;font-weight:700;letter-spacing:.02em;color:#fff !important;text-transform:uppercase;line-height:1.1;}",
      ".bcl-promo-when{font-family:'Oswald','IBM Plex Mono',sans-serif;font-size:.8rem;font-weight:500;letter-spacing:.12em;color:#FCF8EF !important;text-transform:uppercase;}",
      ".bcl-promo-when b{color:#E8A33D !important;font-weight:600;}",
      ".bcl-promo-actions{display:flex;align-items:center;gap:14px;flex:0 0 auto;}",
      ".bcl-promo-btn{display:inline-block;background:#C3281C !important;color:#fff !important;font-family:'Oswald',sans-serif;font-weight:700;font-size:.85rem;letter-spacing:.18em;text-transform:uppercase;padding:10px 22px;text-decoration:none !important;box-shadow:0 3px 0 #8f1d14;}",
      ".bcl-promo-btn:hover{background:#a52015 !important;}",
      ".bcl-promo-more{font-family:'Oswald','IBM Plex Mono',sans-serif;font-size:.72rem;font-weight:600;letter-spacing:.14em;color:#FCF8EF !important;text-transform:uppercase;text-decoration:underline;}",
      ".bcl-alert a{color:#fffdf8 !important;font-weight:600;}",
      ".bcl-actionrow{font-size:.9rem;margin:6px 0;position:relative;}",
      ".bcl-actionrow a{color:#2e6b46 !important;font-weight:600;}",
      /* Mountain Status cards use align-items:start and a uniform cream surface scoped to #bcl-status. Class suffix selectors otherwise produce inconsistent surfaces. */
      /* Equal-width columns and grid-auto-rows:1fr keep snapshot cards uniform. A trailing empty grid cell is intentional. */
      ".bcl-status-shortcuts{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:22px 0;}.bcl-status-shortcuts a{display:flex;align-items:center;justify-content:center;text-align:center;min-height:48px;padding:6px 12px;box-sizing:border-box;border:1.5px solid #173f36;border-radius:8px;color:#173f36!important;background:#fffdf8;font-weight:600;text-decoration:none!important;}.bcl-status-shortcuts a:first-child{background:#173f36!important;color:#fffdf8!important;}.bcl-status-shortcuts a.bcl-sc-911{border-color:#8f4f45;color:#8f4f45!important;}.bcl-status-shortcuts a:focus-visible,.bcl-rain-chart:focus-visible{outline:3px solid #173f36;outline-offset:3px;}",
      "#bcl-mountain-status .bcl-verdict.is-alert a[href]{color:#fffdf8!important;text-decoration:underline!important;}#bcl-mountain-status .bcl-verdict p{font-size:1rem!important;line-height:1.45!important;}#bcl-mountain-status .bcl-verdict.is-neutral{background:#fffdf8;}.bcl-refresh{min-height:44px;margin:0 0 14px;cursor:pointer;}.bcl-refresh:disabled{opacity:.8;cursor:progress;}",
      ".bcl-verdict{display:flex;gap:16px;align-items:flex-start;padding:18px 20px;margin:0 0 16px;border-radius:10px;border:1px solid #b9d1bf;background:#eef4ee;color:#173f36;}.bcl-verdict-title{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.7rem;font-weight:600;line-height:1.1;margin:0 0 4px;}.bcl-verdict p{margin:2px 0 0;color:#1c2a26!important;}.bcl-verdict-mark{flex:0 0 40px;height:40px;border-radius:50%;background:#2e6b46;color:#fffdf8;display:flex;align-items:center;justify-content:center;font-weight:700;}.bcl-verdict.is-alert{background:#8f4f45!important;border-color:#8f4f45;color:#fffdf8;}.bcl-verdict.is-alert p,.bcl-verdict.is-alert .bcl-verdict-title{color:#fffdf8!important;}.bcl-verdict.is-alert a{color:#fffdf8!important;font-weight:600;}.bcl-verdict.is-alert .bcl-verdict-mark{background:#fffdf8;color:#8f4f45;}.bcl-verdict.is-unknown{background:#f5f1e7;border-color:#ddd5c3;color:#1c2a26;}.bcl-verdict.is-unknown .bcl-verdict-mark{background:#626c66;}#bcl-status .bcl-card[data-kind]::before{content:attr(data-kind);display:block;font-family:'IBM Plex Mono',monospace;font-size:.68rem;letter-spacing:.08em;text-transform:uppercase;color:#626c66;margin:0 0 6px;}.bcl-forecast-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;}",
      ".bcl-active-filters{display:flex;flex-wrap:wrap;gap:8px;margin:-6px 0 14px;}.bcl-active-filters:empty{display:none;}.bcl-active-tag,.bcl-active-clear{min-height:36px;padding:4px 12px;border-radius:999px;font:inherit;font-size:.85rem;cursor:pointer;}.bcl-active-tag{border:1px solid #b9d1bf;background:#eef4ee;color:#173f36;}.bcl-active-clear{border:0;background:transparent;color:#2e6b46;text-decoration:underline;font-weight:600;}.bcl-active-tag:focus-visible,.bcl-active-clear:focus-visible{outline:3px solid #173f36;outline-offset:2px;}",
      ".bcl-res-superseded{display:none!important;}.bcl-res-redesign{padding:18px 0 0;}.bcl-res-help{display:flex;flex-wrap:wrap;align-items:center;gap:12px 18px;padding:16px 20px;background:#fbeee9;border:1px solid #e3b7a9;border-radius:10px;}.bcl-res-help-k{margin:0;font-family:'IBM Plex Mono',monospace;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:#8f4f45!important;}.bcl-res-help-row{display:flex;flex-wrap:wrap;gap:10px;flex:1 1 auto;}.bcl-res-help-row a{display:inline-flex;align-items:center;min-height:46px;padding:0 16px;border:1.5px solid #8f4f45;border-radius:6px;color:#8f4f45!important;font-weight:600;text-decoration:none!important;background:#fffdf8;}.bcl-res-help-row a.is-911{background:#8f4f45!important;color:#fffdf8!important;}.bcl-res-help-status{font-weight:600;color:#2e6b46!important;}.bcl-res-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin:10px 0 8px;}.bcl-res-group{padding:20px;border:1px solid #ddd5c3;border-radius:12px;background:#fffdf8;}.bcl-res-group-k{margin:0 0 4px;font-family:'IBM Plex Mono',monospace;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;color:#8f4f45!important;}.bcl-res-group h2{font-size:1.55rem!important;line-height:1.1!important;margin:0 0 10px!important;}.bcl-res-group ul{list-style:none;margin:0;padding:0;}.bcl-res-group li{margin:0;padding:7px 0;border-top:1px solid #ede7da;}.bcl-res-group a{color:#2e6b46!important;}@media (max-width:640px){.bcl-res-help-row a{flex:1 1 44%;justify-content:center;}}",
      ".bcl-status-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;align-items:stretch;grid-auto-rows:1fr;}@media (max-width:640px){.bcl-status-grid{grid-auto-rows:auto;}.bcl-verdict{gap:12px;padding:16px;}.bcl-verdict-mark{flex-basis:30px;height:30px;font-size:.9rem;}.bcl-verdict-title{font-size:1.4rem;}}",
      "#bcl-status .bcl-card{background:#f5f1e7 !important;}",
      /* Official information: the escape routes were plain ink with no
         underline, indistinguishable from body text, in a 26px hit area. They
         are the whole point of the section, so they get the button treatment.
         Forest rather than clay keeps the page's one primary action (Submit an
         update) primary; a solid filled button reads as a control either way.
         min-width aligns seven independently sized rows into one column. */
      "[id^=\"bcl-\"] .bcl-source{align-items:center;}",
      "[id^=\"bcl-\"] .bcl-source>a{display:inline-flex;align-items:center;justify-content:center;justify-self:end;min-height:44px;min-width:190px;padding:11px 18px;background:#173f36 !important;color:#fffdf8 !important;font-family:Inter,Arial,sans-serif;font-size:.86rem;font-weight:700;line-height:1.2;text-decoration:none !important;border:1px solid #173f36;border-radius:0 !important;white-space:nowrap;}",
      "[id^=\"bcl-\"] .bcl-source>a:hover{background:#2f6754 !important;border-color:#2f6754;}",
      "[id^=\"bcl-\"] .bcl-source>a:focus-visible{outline:3px solid #d56e47;outline-offset:2px;}",
      "@media (max-width:800px){[id^=\"bcl-\"] .bcl-source>a{justify-self:start;}}",
      ".bcl-jsfallback{display:none !important;}",
      /* Disclosure rows for the evergreen guide: flat paper, one hairline
         rule, a drawn chevron. No card, no shadow, no nesting. */
      /* The guide is the explainer under the live snapshot, not a second page
         opening. At the site H2 scale its heading landed larger than anything
         in the snapshot above it and read as the more important of the two. */
      "#bcl-status-guide>h2{font-size:clamp(1.6rem,2.6vw,2rem) !important;}",
      ".bcl-disc{border-top:1px solid #e3ddcf;}",
      ".bcl-disc-last{border-bottom:1px solid #e3ddcf;}",
      ".bcl-disc>summary{cursor:pointer;list-style:none;display:block;position:relative;padding:15px 34px 15px 0;color:#173f36 !important;}",
      ".bcl-disc>summary::-webkit-details-marker{display:none;}",
      ".bcl-disc>summary::marker{content:'';}",
      ".bcl-disc>summary>h3,.bcl-disc>summary>h4{margin:0 !important;line-height:1.25 !important;color:inherit !important;}",
      ".bcl-disc>summary>h3{font-size:1.2rem !important;}",
      ".bcl-disc>summary>h4{font-size:1.02rem !important;}",
      ".bcl-disc>summary:hover{color:#2f6754 !important;}",
      ".bcl-disc>summary:focus-visible{outline:3px solid #d56e47;outline-offset:2px;}",
      ".bcl-disc>summary:after{content:'';position:absolute;right:8px;top:calc(50% - 6px);width:9px;height:9px;border-right:2px solid #2f6754;border-bottom:2px solid #2f6754;transform:rotate(45deg);transition:transform .22s cubic-bezier(.16,1,.3,1);}",
      ".bcl-disc[open]>summary:after{transform:rotate(-135deg);top:calc(50% - 2px);}",
      ".bcl-disc-body{padding:0 0 18px;}",
      ".bcl-disc-body>*:first-child{margin-top:0;}",
      ".bcl-disc-body>*:last-child{margin-bottom:0;}",
      /* Hero supporting copy holds the lede's measure. Full-bleed notes ran
         to the wrap's edge, roughly twice the lede's line length, which is
         what made them read as loose bars rather than as part of the column. */
      ".bcl-hero .bcl-note{max-width:620px;}",
      /* The printable-guides pointer is supporting copy under the lede, not a
         second sage box competing with the 911 note above it. It carries a
         paper scrim instead: the hero painting is only masked on its left
         third, and muted ink alone was not reliably legible where the note
         crosses into the ridge line. */
      ".bcl-hero .bcl-dl-note{background:rgba(255,253,248,.78) !important;padding:10px 14px;margin:12px 0 0;font-size:.86rem;color:#33423b !important;}",
      ".bcl-event-flow .bcl-event-grid{margin:0 0 6px;}",
      ".bcl-event-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:12px;}",
      ".bcl-event-card{background:#fffdf8 !important;border:1px solid #e3ddcf;padding:14px 15px;display:flex;flex-direction:column;gap:5px;}",
      ".bcl-event-date{font-family:'IBM Plex Mono',monospace;font-size:.68rem;letter-spacing:.1em;color:#b04a2c !important;text-transform:uppercase;}",
      ".bcl-event-title{font-weight:600;color:#173f36 !important;font-size:.96rem;line-height:1.3;}",
      ".bcl-event-meta{font-size:.8rem;color:#626c66 !important;line-height:1.4;}",
      ".bcl-event-cat{font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.08em;color:#2f6754 !important;text-transform:uppercase;margin-top:auto;padding-top:6px;}",
      ".bcl-event-notice{font-family:Inter,Arial,sans-serif;font-size:.85rem;color:#4b5550 !important;font-weight:400;}",
      ".bcl-event-card a{color:#2e6b46 !important;font-size:.82rem;}",
      ".bcl-event-correction{margin-top:3px;}",
      ".bcl-cat-head{display:flex;align-items:center;gap:10px;margin:28px 0 12px;}",
      ".bcl-cat-head h3{margin:0 !important;font-size:1.3rem !important;}",
      ".bcl-cat-head span{font-family:'IBM Plex Mono',monospace;font-size:.68rem;letter-spacing:.08em;color:#626c66 !important;}",
      ".bcl-search-btn{background:none;border:0;padding:6px;margin-left:10px;cursor:pointer;color:#173f36;display:inline-flex;align-items:center;align-self:center;}",
      ".bcl-search-btn svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;}",
      ".bcl-search-btn:hover{color:#d56e47;}",
      ".bcl-search-btn--fixed{position:fixed;bottom:22px;right:22px;z-index:9998;background:#173f36;color:#fffdf8;border:1px solid #173f36;border-radius:0;height:52px;padding:0 20px 0 17px;gap:9px;justify-content:center;box-shadow:none;font-family:'IBM Plex Mono',monospace;font-size:.72rem;letter-spacing:.09em;text-transform:uppercase;}",
      ".bcl-search-btn--fixed:hover{background:#2f6754;border-color:#2f6754;color:#fffdf8;}",
      ".bcl-search-btn--fixed:focus-visible,.bcl-article-search:focus-visible{outline:3px solid #d56e47;outline-offset:3px;}",
      ".bcl-search-btn--fixed svg{width:19px;height:19px;}",
      ".bcl-search-btn--mobile{display:none;}",
      ".bcl-search-btn--inflow{margin:12px auto;}",
      ".bcl-article-search{display:none;}",
      "@media (max-width:799px){.bcl-search-btn--desktop{display:none;}.bcl-search-btn--mobile{display:inline-flex;position:static;z-index:auto;flex:0 0 44px;width:44px;height:44px;padding:0;justify-content:center;background:transparent;color:#173f36;border:1px solid transparent;}.header-display-mobile>.bcl-search-btn--mobile{margin-left:auto;margin-right:4px;}.bcl-search-btn--mobile:hover{background:#f5f1e7;border-color:#cfc9b8;color:#173f36;}.bcl-search-btn--mobile .bcl-search-btn-label{display:none;}.header-display-mobile .header-title-nav-wrapper{flex:1 1 auto;min-width:0;max-width:calc(100% - 98px);}.header-display-mobile .header-title-logo,.header-display-mobile .header-title-logo a{min-width:0;max-width:100%;}.header-display-mobile .header-title-logo img{max-width:100%;height:auto !important;}}",
      "@media (max-width:600px){body.bcl-article-search-page .bcl-search-btn--fixed{display:none;}.bcl-article-search{display:flex;width:max-content;min-height:44px;align-items:center;gap:8px;margin:0 auto 24px!important;padding:10px 14px;border:1px solid #173f36;border-radius:0;background:#fffdf8;color:#173f36;font:500 .72rem/1 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;}.bcl-article-search:hover{background:#f5f1e7;color:#173f36;}.bcl-article-search svg{width:18px;height:18px;}}",
      ".bcl-search-overlay{position:fixed;inset:0;z-index:99999;background:rgba(13,44,38,.55);display:flex;justify-content:center;align-items:flex-start;padding:8vh 16px 16px;}",
      ".bcl-search-panel{background:#fffdf8 !important;border:1px solid #e3ddcf;width:100%;max-width:640px;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 18px 50px rgba(0,0,0,.28);}",
      ".bcl-search-bar{display:flex;gap:8px;padding:12px;border-bottom:1px solid #e3ddcf;}",
      ".bcl-search-input{flex:1;font-size:1rem;padding:10px 12px;border:1px solid #e3ddcf;background:#fff !important;color:#1c2a26 !important;}",
      ".bcl-search-close{background:none;border:1px solid #e3ddcf;padding:0 12px;cursor:pointer;color:#626c66 !important;font-size:.8rem;}",
      ".bcl-search-results{overflow-y:auto;padding:6px 0 10px;}",
      ".bcl-search-group{font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.1em;text-transform:uppercase;color:#626c66 !important;margin:12px 14px 4px !important;}",
      ".bcl-search-hit{display:block;padding:8px 14px;text-decoration:none !important;border-left:3px solid transparent;}",
      ".bcl-search-hit strong{display:block;color:#173f36 !important;font-size:.95rem;font-weight:600;}",
      ".bcl-search-hit span{display:block;color:#626c66 !important;font-size:.8rem;line-height:1.35;margin-top:2px;}",
      ".bcl-search-hit:hover,.bcl-search-hit.is-active{background:#f5f1e7 !important;border-left-color:#d56e47;}",
      ".bcl-search-hint{padding:18px 14px;color:#626c66 !important;font-size:.88rem;}",
      ".bcl-search-hint a{color:#2e6b46 !important;text-decoration:underline;}",
      "@media (max-width:600px){.bcl-search-overlay{padding:0;}.bcl-search-panel{max-width:none;max-height:100vh;height:100vh;}}",
      ".bcl-dir-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;}",
      ".bcl-dir-card{background:#fffdf8 !important;border:1px solid #e3ddcf;padding:13px 14px;display:flex;flex-direction:column;gap:4px;}",
      ".bcl-dir-head{display:flex;align-items:center;gap:10px;}",
      ".bcl-dir-tile{width:42px;height:42px;flex:0 0 42px;border:1px solid #e3ddcf;object-fit:cover;display:block;}",
      ".bcl-dir-mono{width:42px;height:42px;flex:0 0 42px;border:1px solid #e3ddcf;background:#f5f1e7;color:#173f36;display:flex;align-items:center;justify-content:center;font-family:'Cormorant Garamond',Georgia,serif;font-size:1.25rem;font-weight:600;}",
      ".bcl-dir-name{font-weight:600;color:#173f36 !important;font-size:.94rem;line-height:1.3;}",
      ".bcl-dir-sub{font-family:'IBM Plex Mono',monospace;font-size:.6rem;letter-spacing:.08em;color:#2f6754 !important;text-transform:uppercase;}",
      ".bcl-dir-desc{font-size:.8rem;color:#1c2a26 !important;line-height:1.4;display:block;overflow:visible;max-height:none;overflow-wrap:anywhere;}",
      ".bcl-dir-meta{font-size:.78rem;color:#626c66 !important;line-height:1.35;}",
      /* The phone number is the whole point of a listing on a phone, and for a
         home daycare it is the only action on the card. 12.8px text in a 15px
         box was measured on 2026-11-18; 44px matches the other controls. */
      ".bcl-dir-links{font-size:1rem;margin-top:2px;}",
      ".bcl-dir-answer a{display:inline-block;margin-top:4px;padding:6px 0;color:#2e6b46 !important;font-size:.95rem;line-height:1.45;text-decoration:underline;text-underline-offset:3px;}",
      ".bcl-dir-links a{color:#2e6b46 !important;text-decoration:underline;display:inline-block;min-height:44px;line-height:44px;padding:0 2px;}",
      ".bcl-dir-badge{display:inline-block;font-family:'IBM Plex Mono',monospace;font-size:.58rem;letter-spacing:.06em;text-transform:uppercase;border:1px solid #cfd8d0;border-radius:999px;padding:2px 8px;margin-top:4px;color:#3d5a4b !important;white-space:nowrap;}",
      ".bcl-dir-badge.is-bc{border-color:#2e6b46;color:#2e6b46 !important;background:#eef4ef;}",
      ".bcl-dir-serves{font-size:.78rem;color:#3d5a4b !important;line-height:1.35;}",
      ".bcl-dir-licence{font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.02em;line-height:1.4;color:#626c66 !important;padding-top:4px;}",
      ".bcl-dir-verified{font-family:'IBM Plex Mono',monospace;font-size:.58rem;letter-spacing:.06em;color:#626c66 !important;margin-top:auto;padding-top:6px;}",
      ".bcl-dir-flag{font-family:'IBM Plex Mono',monospace;font-size:.58rem;letter-spacing:.06em;color:#8a8578 !important;padding-top:4px;}",
      ".bcl-filter-note,.bcl-open-note{font-size:.8rem;color:#626c66 !important;margin:0 0 14px;max-width:70ch;line-height:1.45;}",
      ".bcl-filter-note:empty,.bcl-open-note:empty{margin:0;}",
      ".bcl-daterange{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0 0 14px;font-size:.82rem;color:#626c66 !important;}",
      ".bcl-daterange label{display:flex;align-items:center;gap:6px;}",
      ".bcl-daterange input{font-family:Inter,Arial,sans-serif;font-size:.85rem;padding:7px 10px;border:1px solid #cfc9b8;background:#fffdf8 !important;color:#1c2a26 !important;}",
      ".bcl-daterange button{font-family:'IBM Plex Mono',monospace;font-size:.66rem;letter-spacing:.08em;text-transform:uppercase;padding:7px 12px;border:1px solid #cfc9b8;background:#fffdf8 !important;color:#626c66 !important;cursor:pointer;}",
      ".bcl-daterange button:hover{border-color:#173f36;color:#173f36 !important;}",
      ".bcl-ics{box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;font-family:'IBM Plex Mono',monospace;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;padding:6px 10px;border:1px solid #cfc9b8;background:#fffdf8 !important;color:#2e6b46 !important;cursor:pointer;align-self:flex-start;}",
      ".bcl-ics:hover{border-color:#2e6b46;}",
      ".bcl-river-rows{display:flex;flex-wrap:wrap;gap:6px 20px;margin:6px 0;}",
      ".bcl-river-rows div b{display:block;font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.09em;text-transform:uppercase;color:#626c66 !important;font-weight:500;}",
      ".bcl-river-rows div span{font-size:1.15rem;color:#173f36 !important;}",
      ".bcl-river-cats{font-size:.8rem;color:#626c66 !important;line-height:1.5;margin:6px 0 0;}",
      ".bcl-river-stale{border-left:3px solid #8f4f45;padding:6px 0 6px 10px;margin:6px 0;color:#1c2a26 !important;}",
      ".bcl-river-stale strong{color:#8f4f45 !important;}",
      ".bcl-links li{margin:6px 0;font-size:.92rem;}",
      ".bcl-links a{color:#2e6b46 !important;}",
      ".bcl-group-head{font-family:'IBM Plex Mono',monospace;font-size:.7rem;letter-spacing:.14em;text-transform:uppercase;color:#8f4f45 !important;border-bottom:1px solid #e3ddcf;padding:0 0 6px;margin:34px 0 4px;}",
      ".bcl-tier-divider{font-family:'IBM Plex Mono',monospace;font-size:.66rem;letter-spacing:.1em;text-transform:uppercase;color:#626c66 !important;margin:14px 0 10px;}",
      ".bcl-range{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px;}",
      ".bcl-range button{font-family:'IBM Plex Mono',monospace;font-size:.68rem;letter-spacing:.08em;padding:8px 14px;border:1px solid #173f36;background:#fffdf8 !important;color:#173f36 !important;cursor:pointer;text-transform:uppercase;}",
      ".bcl-range button.bcl-on{background:#173f36 !important;color:#f5f1e7 !important;}",
      /* Forest-green card: the homepage's one dark block, so the live conditions
         read first. Every child colour is re-stated for the dark ground. */
      ".bcl-today{background:#173f36 !important;color:#f5f1e7 !important;border:1px solid #0d2c26;border-radius:16px;overflow:hidden;padding:26px 28px;font-family:Inter,Arial,sans-serif;box-shadow:0 14px 34px rgba(13,44,38,.16);}",
      ".bcl-today-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 12px;margin:0 0 16px;}",
      ".bcl-today-head h2{font-family:'Cormorant Garamond',Georgia,serif;color:#fffdf8 !important;font-size:1.7rem;margin:0 !important;line-height:1;}",
      ".bcl-today-head span{font-family:Inter,Arial,sans-serif;font-size:.9rem;color:#c9d3cd !important;margin-left:auto;}",
      /* three tiles: weather, air, alerts */
      ".bcl-today-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 16px;}",
      ".bcl-tdt{background:#24493e;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:4px;min-width:0;}",
      ".bcl-tdt strong{font-family:Inter,Arial,sans-serif;font-weight:500;font-size:1.35rem;line-height:1.2;color:#fffdf8 !important;overflow-wrap:anywhere;}",
      ".bcl-tdt span{font-size:.85rem;line-height:1.35;color:#c9d3cd !important;}",
      ".bcl-tdt[data-tone=alert]{background:#a8492a;}",
      ".bcl-tdt[data-tone=alert] span{color:#ffffff !important;}",
      ".bcl-today .bcl-tdt a{color:#fffdf8 !important;}",
      ".bcl-today-row{display:flex;flex-wrap:wrap;gap:8px 22px;font-size:.9rem;color:#f5f1e7 !important;margin:0 0 4px;}",
      ".bcl-today-row b{color:#a8bd7f !important;font-family:'IBM Plex Mono',monospace;font-size:.66rem;letter-spacing:.1em;text-transform:uppercase;display:block;margin-bottom:2px;font-weight:500;}",
      ".bcl-today-ev{margin:10px 0 0;padding-top:10px;border-top:1px solid rgba(245,241,231,.2);}",
      ".bcl-today-ev div{font-size:.9rem;margin:3px 0;color:#f5f1e7 !important;}",
      ".bcl-today-ev span{font-family:'IBM Plex Mono',monospace;font-size:.7rem;color:#f0a883 !important;margin-right:8px;}",
      ".bcl-today a{color:#f0a883 !important;text-decoration:underline;}",
      ".bcl-today-links{display:flex;flex-wrap:wrap;gap:8px 22px;font-size:.92rem;}",
      /* On This Day: one line of local history inside the Today panel */
      ".bcl-today-otd{margin:0 0 16px;padding:18px;border-radius:10px;background:#f5f1e7 !important;color:#1c2a26 !important;}",
      ".bcl-today .bcl-today-otd-when{font-family:Inter,Arial,sans-serif;font-size:.85rem;color:#4b5650 !important;margin:0 0 6px !important;}",
      ".bcl-today-otd-text{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.2rem;line-height:1.4;color:#1c2a26 !important;}",
      ".bcl-today-otd-links{margin-top:8px;font-size:.9rem;}",
      ".bcl-today .bcl-today-otd a{color:#9a4421 !important;}",
      /* On This Day page: hub and date views */
      ".bcl-otd-card{background:#fffdf8;border:1px solid #d9d3c3;border-left:4px solid #A8442A;padding:22px 24px;margin:0 0 18px;}",
      ".bcl-otd-kick{font-family:'IBM Plex Mono',monospace;font-size:.7rem;letter-spacing:.1em;text-transform:uppercase;color:#A8442A !important;margin:0 0 8px !important;}",
      ".bcl-otd-text{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.6rem;line-height:1.25;color:#173f36 !important;margin:0 0 12px !important;}",
      ".bcl-otd-src,.bcl-otd-story{font-size:.86rem;color:#4b5650 !important;margin:4px 0 !important;}",
      ".bcl-otd-crumb{font-family:'IBM Plex Mono',monospace;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;margin:0 0 10px !important;}",
      ".bcl-otd-none,.bcl-otd-count,.bcl-otd-fix{font-size:.92rem;}",
      ".bcl-otd-nav{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:8px 0 26px;font-size:.92rem;}",
      ".bcl-otd-browse{margin-top:30px;}",
      ".bcl-otd-months{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:22px 28px;margin:14px 0 24px;}",
      ".bcl-otd-month h3{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.25rem;color:#173f36 !important;margin:0 0 8px !important;}",
      ".bcl-otd-days{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;}",
      ".bcl-otd-day{display:flex;align-items:center;justify-content:center;min-height:32px;font-family:'IBM Plex Mono',monospace;font-size:.76rem;border:1px solid #cfd6cc;background:#fffdf8;color:#173f36 !important;text-decoration:none !important;}",
      "a.bcl-otd-day:hover{background:#173f36;color:#fffdf8 !important;}",
      ".bcl-otd-empty{color:#a9aea6 !important;background:transparent;border-color:#ebe7dc;}",
      ".bcl-otd-today{outline:2px solid #A8442A;outline-offset:-2px;}",
      ".bcl-otd-current{background:#173f36 !important;color:#fffdf8 !important;}",
      ".bcl-otd-note{font-size:.86rem;color:#4b5650 !important;max-width:none;}",
      "#bcl-otd .bcl-hero .bcl-wrap>.bcl-hero-lede,#bcl-otd .bcl-otd-note{max-width:none !important;}",
      "@media (max-width:640px){.bcl-controls{flex-direction:column;}.bcl-controls input,.bcl-controls select{flex:0 0 auto;width:100%;}.bcl-today{padding:22px 20px;}.bcl-today-tiles{gap:8px;}.bcl-tdt{padding:10px;}.bcl-tdt strong{font-size:1.1rem;}.bcl-tdt span{font-size:.78rem;}}",
      /* Homepage: Latest from Around Town + consolidated Explore grid */
      ".bcl-sec-viewall{color:#d56e47 !important;font-weight:600;font-size:.92rem;text-decoration:none !important;white-space:nowrap;}",
      ".bcl-recent{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;}",
      ".bcl-recent-card{display:flex;flex-direction:column;background:#fffdf8 !important;border:1px solid #e3ddcf;border-radius:14px;overflow:hidden;text-decoration:none !important;transition:transform .15s,box-shadow .15s;}",
      ".bcl-recent-card:hover{transform:translateY(-3px);box-shadow:0 12px 30px rgba(23,63,54,.12);}",
      ".bcl-recent-img{aspect-ratio:1200/630;background:#a8bd7f;overflow:hidden;}",
      ".bcl-recent-img img{width:100%;height:100%;object-fit:cover;display:block;}",
      ".bcl-recent-body{padding:15px 18px 18px;}",
      ".bcl-recent-cat{font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.12em;text-transform:uppercase;color:#d56e47 !important;}",
      ".bcl-recent-sum{color:#33413b !important;font-size:.92rem;line-height:1.45;margin:7px 0 10px !important;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;}",
      ".bcl-recent-date{font-family:'IBM Plex Mono',monospace;font-size:.66rem;letter-spacing:.06em;color:#626c66 !important;}",
      ".bcl-explore{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;}",
      ".bcl-tile{display:flex;align-items:flex-start;gap:14px;background:#fffdf8 !important;border:1px solid #e3ddcf;border-radius:12px;padding:18px;text-decoration:none !important;transition:border-color .15s,transform .15s;}",
      ".bcl-tile:hover{border-color:#d56e47;transform:translateY(-2px);}",
      ".bcl-tile-ico{flex:0 0 auto;width:40px;height:40px;border-radius:10px;background:rgba(213,110,71,.1);color:#d56e47;display:flex;align-items:center;justify-content:center;}",
      ".bcl-tile-ico svg{width:22px;height:22px;}",
      ".bcl-tile-txt h3{font-family:'Cormorant Garamond',Georgia,serif;color:#0d2c26 !important;font-size:1.2rem;margin:0 0 3px !important;}",
      ".bcl-tile-txt p{margin:0 !important;font-size:.82rem;color:#626c66 !important;line-height:1.4;}",
      /* Homepage local board: one section, three columns (events, jobs, rentals).
         The column is the card; rows inside are hairline-separated so three
         categories cost about the height one strip used to. */
      ".bcl-board{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;}",
      ".bcl-board-col{display:flex;flex-direction:column;background:rgba(23,63,54,.055) !important;border:1px solid rgba(23,63,54,.16);border-radius:14px;padding:4px 20px 6px;}",
      ".bcl-board-head{display:flex;align-items:baseline;gap:10px;padding:16px 0 10px;border-bottom:2px solid #173f36;}",
      ".bcl-board-head h3{font-family:'Cormorant Garamond',Georgia,serif;color:#173f36 !important;font-size:1.25rem;margin:0 !important;line-height:1;}",
      ".bcl-board-head a{font-family:'IBM Plex Mono',monospace;font-size:.6rem;letter-spacing:.08em;text-transform:uppercase;color:#d56e47 !important;text-decoration:none !important;margin-left:auto;white-space:nowrap;}",
      ".bcl-board-head a:hover{text-decoration:underline !important;}",
      ".bcl-bi{display:block;padding:13px 0;border-bottom:1px solid rgba(23,63,54,.13);text-decoration:none !important;transition:padding-left .15s;}",
      ".bcl-board-list .bcl-bi:last-child{border-bottom:0;}",
      ".bcl-bi:hover{padding-left:5px;}",
      ".bcl-bi-kick{display:block;font-family:'IBM Plex Mono',monospace;font-size:.6rem;letter-spacing:.1em;text-transform:uppercase;color:#d56e47 !important;margin-bottom:3px;}",
      ".bcl-bi-title{display:block;font-weight:600;color:#173f36 !important;font-size:.95rem;line-height:1.3;}",
      ".bcl-bi-meta{display:block;font-size:.8rem;color:#626c66 !important;line-height:1.4;margin-top:2px;}",
      ".bcl-board .bcl-unavailable,.bcl-board .bcl-count{margin:14px 0;font-size:.85rem;}",
      ".bcl-today-alerts{margin:0 0 14px;}",
      /* On the green card a solid brick block fights the ground, so the alert
         inverts to cream and carries its urgency in a brick edge and headword. */
      ".bcl-today-alerts .bcl-alert{background:#f5f1e7 !important;color:#1c2a26 !important;border:1px solid #e3ddcf;border-left:4px solid #8f4f45;border-radius:10px;margin:0 0 8px;padding:12px 16px;font-size:.9rem;}",
      ".bcl-today-alerts .bcl-alert strong{color:#8f4f45 !important;}",
      ".bcl-today-alerts .bcl-alert a{color:#2e6b46 !important;font-weight:600;text-decoration:underline;}",
      ".bcl-today-noalert{font-family:'IBM Plex Mono',monospace;font-size:.64rem;letter-spacing:.08em;text-transform:uppercase;color:#9fb8a9 !important;}",
      /* Article pages: "Keep reading" cards under the body */
      ".bcl-related{max-width:900px;margin:0 auto;padding:34px 20px 48px;border-top:1px solid #e3ddcf;}",
      ".bcl-related h2{font-family:'Cormorant Garamond',Georgia,serif;color:#173f36 !important;font-size:1.6rem;margin:0 0 14px !important;line-height:1.1;}",
      ".bcl-related-kicker{font-family:'IBM Plex Mono',monospace;font-size:.64rem;letter-spacing:.12em;text-transform:uppercase;color:#d56e47 !important;margin:0 0 4px !important;}",
      /* Share bar: articles (top and end) and the tool and hub pages (in the hero).
         Pill idiom matches the directory chips; 40px min height for thumbs. */
      ".bcl-share{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:18px 0 0;}",
      ".bcl-share-label{font-family:'IBM Plex Mono',monospace;font-size:.64rem;letter-spacing:.12em;text-transform:uppercase;color:#626c66 !important;margin:0 2px 0 0;}",
      ".bcl-share .bcl-share-btn{display:inline-flex;align-items:center;gap:7px;min-height:40px;box-sizing:border-box;font-family:'IBM Plex Mono',monospace;font-size:.68rem;font-weight:500;letter-spacing:.06em;text-transform:uppercase;line-height:1;padding:8px 14px;margin:0;border:1px solid #cfc9b8;border-radius:999px;background:#fffdf8 !important;color:#173f36 !important;text-decoration:none !important;cursor:pointer;}",
      ".bcl-share .bcl-share-btn:hover,.bcl-share .bcl-share-btn:focus-visible{background:#173f36 !important;border-color:#173f36;color:#fffdf8 !important;}",
      ".bcl-share .bcl-share-btn.is-primary{background:#173f36 !important;border-color:#173f36;color:#fffdf8 !important;}",
      ".bcl-share .bcl-share-btn svg{width:15px;height:15px;flex:none;}",
      ".bcl-share-status{font-size:.82rem;color:#2e6b46 !important;}",
      ".bcl-share-mail{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;font-size:.88rem;color:#33423b !important;margin:2px 0 0;}",
      ".bcl-share-mail[hidden]{display:none !important;}",
      ".bcl-share-mail a{color:#2e6b46 !important;text-decoration:underline;text-underline-offset:2px;font-weight:600;}",
      ".bcl-share-top{max-width:860px;margin:0 auto 26px;}",
      ".bcl-share-end{max-width:900px;margin:0 auto;padding:22px 20px 4px;box-sizing:border-box;border-top:1px solid #e3ddcf;}",
      "@media (max-width:960px){.bcl-board{grid-template-columns:1fr;}}",
      "@media (max-width:820px){.bcl-recent,.bcl-explore{grid-template-columns:1fr;}}",
      /* Homepage rainfall card. Deliberately a LINK, so the whole band is one
         target, and deliberately number-first: "44.97 in" is the reason to
         click, where a tile reading "Rain" is not. */
      /* box-sizing is MANDATORY, same trap as .bcl-ticker: this site has no
         global border-box reset, so a width:auto block plus 44px of padding and
         5px of border lands OUTSIDE the parent content box. Harmless at desktop
         where .bcl-wrap has padding to spare, but on a ~380px phone it totals
         ~386px and puts a horizontal scrollbar on the homepage. */
      ".bcl-raincard{box-sizing:border-box;display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 26px;background:#fffdf8;border:1px solid #e3ddcf;border-left:4px solid #2a7d55;padding:18px 22px;text-decoration:none !important;color:inherit !important;}",
      ".bcl-raincard:hover{background:#fbf8ef;}",
      ".bcl-raincard-lab{font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.09em;text-transform:uppercase;color:#626c66 !important;flex:0 0 100%;}",
      ".bcl-raincard-val{font-size:1.7rem;line-height:1.1;color:#173f36 !important;font-variant-numeric:tabular-nums;}",
      ".bcl-raincard-note{font-size:.86rem;color:#626c66 !important;line-height:1.4;flex:1 1 240px;}",
      ".bcl-raincard-go{font-size:.85rem;font-weight:600;color:#2e6b46 !important;white-space:nowrap;}",
      "@media (max-width:600px){.bcl-raincard-go{flex:0 0 100%;}}",
      /* Homepage business spotlight. Two flex children that each hold their own
         line, so the whole card is one wrap rule rather than a grid that needs a
         separate mobile template. min-width:0 on both is what stops a long
         business name from pushing the card past .bcl-wrap and putting a
         horizontal scrollbar on the homepage, the same failure the rain card
         padding note describes. Brand tokens only: forest #173f36 for the name,
         clay #d56e47 for the kicker and the focus ring, link green #2e6b46 for
         the call to action. No gold; it is retired as a UI colour. */
      ".bcl-spot{box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:stretch;background:#fffdf8;border:1px solid #e3ddcf;overflow:hidden;text-decoration:none !important;color:inherit !important;transition:box-shadow .15s,transform .15s;}",
      ".bcl-spot:hover{transform:translateY(-3px);box-shadow:0 12px 30px rgba(23,63,54,.12);}",
      ".bcl-spot:focus-visible{outline:3px solid #d56e47;outline-offset:2px;}",
      ".bcl-spot-img{display:block;flex:1 1 300px;min-width:0;aspect-ratio:1200/630;background:#a8bd7f;overflow:hidden;}",
      ".bcl-spot-img img{width:100%;height:100%;object-fit:cover;display:block;}",
      ".bcl-spot-body{display:flex;flex-direction:column;justify-content:center;gap:11px;flex:1 1 300px;min-width:0;padding:24px clamp(20px,3vw,34px);}",
      /* Darkened clay #b35230 provides 4.96:1 contrast for small text on #fffdf8. Standard clay #d56e47 remains on the focus ring. */
      ".bcl-spot-kick{font-family:'IBM Plex Mono',monospace;font-size:.7rem;font-weight:600;letter-spacing:.11em;text-transform:uppercase;color:#b35230 !important;}",
      ".bcl-spot-name{font-family:'Cormorant Garamond',Georgia,serif;font-size:clamp(1.55rem,3.4vw,2.1rem);line-height:1.14;color:#173f36 !important;}",
      ".bcl-spot-blurb{font-size:clamp(1.02rem,1.15vw,1.12rem);font-weight:500;line-height:1.62;color:#24312c !important;}",
      ".bcl-spot-go{font-size:.95rem;font-weight:700;color:#2e6b46 !important;}",
      /* Same 820px breakpoint the Around Town cards stack at, so the two
         sections change shape together instead of one at a time. */
      "@media (max-width:820px){.bcl-spot-img,.bcl-spot-body{flex:1 1 100%;}.bcl-spot-body{padding:20px 20px 24px;}}",
      /* Residents page: compact jump-nav */
      ".bcl-jumpnav-sec{background:#fffdf8;padding:16px 0;border-bottom:1px solid #ece6d8;}",
      ".bcl-jumpnav{display:flex;flex-wrap:wrap;gap:8px;}",
      ".bcl-jumpnav a{font-family:'IBM Plex Mono',monospace;font-size:.66rem;letter-spacing:.06em;text-transform:uppercase;color:#173f36 !important;border:1px solid #d9d3c4;border-radius:999px;padding:7px 14px;text-decoration:none !important;transition:border-color .15s,color .15s;}",
      ".bcl-jumpnav a:hover{border-color:#d56e47;color:#d56e47 !important;}",
      ".bcl-tabs{display:flex;gap:8px;margin:0 0 14px;}",
      ".bcl-tab{font-family:'IBM Plex Mono',monospace;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;padding:9px 16px;border:1px solid #173f36;background:#fffdf8 !important;color:#173f36 !important;cursor:pointer;}",
      ".bcl-tab.bcl-on{background:#173f36 !important;color:#f5f1e7 !important;}",
      /* Without nowrap a two-word label breaks one word per line when the
         search input claims the row. The input shrinks; the label should not. */
      ".bcl-checklabel{display:flex;align-items:center;gap:6px;font-size:.85rem;color:#1c2a26 !important;flex:0 0 auto;white-space:nowrap;}",
      ".bcl-badge{display:inline-block;font-family:'IBM Plex Mono',monospace;font-size:.66rem;letter-spacing:.06em;background:#dde2d8;color:#173f36 !important;padding:2px 7px;}",
      ".bcl-job-card,.bcl-rental-card{background:#fffdf8 !important;border:1px solid #e3ddcf;padding:16px 18px;margin:0 0 12px;}",
      ".bcl-job-card .bcl-actionrow a,.bcl-rental-card .bcl-actionrow a{color:#b04a2c !important;}",
      ".bcl-sr-only{position:absolute !important;width:1px !important;height:1px !important;padding:0 !important;margin:-1px !important;overflow:hidden !important;clip:rect(0,0,0,0) !important;white-space:nowrap !important;border:0 !important;}",
      ".bcl-article-title{box-sizing:border-box;width:100%;max-width:680px;margin:0 auto 28px!important;color:#173f36!important;font-family:'Cormorant Garamond',Georgia,serif!important;font-size:clamp(2.35rem,5vw,3.75rem)!important;line-height:1.04!important;letter-spacing:-.02em;text-wrap:balance;}",
      ".bcl-article-layout{font-family:Inter,Arial,sans-serif;color:#1c2a26;line-height:1.72;font-size:1rem;}",
      ".bcl-article-body{max-width:680px;margin:0 auto;padding:0 20px 56px;box-sizing:border-box;font-family:Inter,Arial,sans-serif;color:#1c2a26;line-height:1.72;font-size:1rem;}",
      ".bcl-article-layout>p,.bcl-article-layout>ul,.bcl-article-layout>ol,.bcl-article-layout>h2,.bcl-article-layout>h3,.bcl-article-layout>blockquote,.bcl-article-layout>table,.bcl-article-layout>.bcl-menu,.bcl-article-layout>.bcl-article-reviewed{box-sizing:border-box;max-width:680px;margin-left:auto!important;margin-right:auto!important;}",
      ".bcl-article-layout>h2,.bcl-article-body>h2,.bcl-article-layout>h3,.bcl-article-body>h3{font-family:'Cormorant Garamond',Georgia,serif!important;color:#173f36!important;line-height:1.15!important;}",
      ".bcl-article-layout>h2,.bcl-article-body>h2{display:flex;align-items:flex-start;gap:12px;font-size:clamp(1.875rem,3vw,2.5rem)!important;line-height:1.1!important;margin-top:48px!important;margin-bottom:16px!important;text-wrap:balance;}",
      ".bcl-article-layout>h3,.bcl-article-body>h3{font-size:clamp(1.35rem,2.25vw,1.6rem)!important;margin-top:32px!important;margin-bottom:12px!important;}",
      ".bcl-article-body p,.bcl-article-body li{font-size:1rem;}",
      ".bcl-article-body a,.bcl-article-layout>a,.bcl-article-layout>p a,.bcl-article-layout>ul a,.bcl-article-layout>ol a{color:#2e6b46;text-decoration:underline;text-underline-offset:2px;}",
      ".bcl-article-layout>blockquote,.bcl-article-body>blockquote{border:0!important;margin-top:28px!important;margin-bottom:28px!important;padding:0!important;color:#40554d!important;font-family:'Cormorant Garamond',Georgia,serif;font-size:1.125rem;line-height:1.5;font-style:italic;}",
      ".bcl-article-layout>blockquote p,.bcl-article-body>blockquote p{font:inherit!important;color:inherit!important;margin:0!important;}",
      ".bcl-article-layout>blockquote p+p,.bcl-article-body>blockquote p+p{margin-top:.75em!important;}",
      ".bcl-article-layout>blockquote.bcl-interview-quote,.bcl-article-body>blockquote.bcl-interview-quote{background:#eef0e2!important;border:1px solid #e3ddcf!important;border-radius:8px!important;color:#173f36!important;padding:18px 20px!important;font-size:1.3125rem;line-height:1.48;font-style:normal;font-weight:500;}",
      ".bcl-article-layout>blockquote.bcl-pullquote,.bcl-article-body>blockquote.bcl-pullquote{max-width:600px;margin-top:40px!important;margin-bottom:40px!important;color:#173f36!important;font-size:clamp(1.3125rem,2.25vw,1.5rem);line-height:1.3;font-style:normal;font-weight:600;}",
      ".bcl-article-jump{display:flex;flex-wrap:wrap;gap:8px;font-family:'IBM Plex Mono',monospace;font-size:.72rem!important;letter-spacing:.05em;text-transform:uppercase;}",
      ".bcl-article-jump a{display:inline-flex;box-sizing:border-box;min-height:44px;align-items:center;justify-content:center;padding:9px 12px;border:1px solid #d9d3c4;color:#2e6b46!important;font-weight:600;text-decoration:none!important;}",
      ".bcl-article-jump a:hover{border-color:#d56e47;color:#d56e47!important;}.bcl-article-jump a:focus-visible{outline:3px solid #d56e47;outline-offset:3px;}",
      ".bcl-article-layout>.bcl-menu,.bcl-article-body>.bcl-menu{--forest:#173f36;--deep:#0d2c26;--fern:#2f6754;--moss:#a8bd7f;--clay:#d56e47;--cream:#f5f1e7;--paper:#fffdf8;--ink:#1c2a26;--muted:#626c66;--rule:#e3ddcf;--note:#eef0e2;width:100%;scroll-margin-top:110px;background:#fffdf8!important;color:#1c2a26!important;border:1px solid #e3ddcf!important;border-radius:8px!important;box-shadow:none!important;padding:28px 24px 24px!important;margin-top:32px!important;margin-bottom:40px!important;font-family:Inter,Arial,system-ui,sans-serif;font-size:16px;line-height:1.5;}",
      ".bcl-menu *{box-shadow:none!important;}",
      ".bcl-menu__kicker{display:none!important;}",
      ".bcl-menu__head{border-bottom:1px solid #e3ddcf;padding-bottom:14px;margin-bottom:22px;}",
      ".bcl-menu__title,.bcl-menu-h{font-family:'Cormorant Garamond',Georgia,serif!important;font-size:30px!important;line-height:1.15!important;font-weight:600;color:#173f36!important;margin:0 0 6px!important;}",
      ".bcl-menu__sub,.bcl-menu-sub,.bcl-menu__d,.bcl-menu-desc,.bcl-menu__foot,.bcl-menu-foot{color:#626c66!important;}",
      ".bcl-menu__sub{font-size:14px;margin:0;}",
      ".bcl-menu-sub{max-width:none;font-size:14px;margin:0 0 22px!important;padding-bottom:14px;border-bottom:1px solid #e3ddcf;}",
      ".bcl-menu__sec{margin:26px 0 10px;display:flex;align-items:center;gap:10px;}",
      ".bcl-menu__blaze{display:inline-block;width:9px;height:16px;background:#d56e47;flex:0 0 9px;}",
      ".bcl-menu-sec{display:flex;align-items:center;gap:10px;margin:26px 0 10px;}",
      ".bcl-menu-sec:before{content:'';display:inline-block;width:9px;height:16px;background:#d56e47;flex:0 0 9px;}",
      ".bcl-menu__sech,.bcl-menu-sec{font-family:'Cormorant Garamond',Georgia,serif!important;font-size:21px!important;line-height:1.15!important;font-weight:600;color:#173f36!important;letter-spacing:.01em;}",
      ".bcl-menu__sech{margin:0!important;}.bcl-menu-sec{margin:26px 0 10px!important;}",
      ".bcl-menu__note,.bcl-menu-note{background:#eef0e2;padding:10px 12px;font-size:14px;color:#1c2a26;margin:8px 0 14px;}",
      ".bcl-menu__items,.bcl-menu-list{list-style:none!important;margin:0!important;padding:0!important;}",
      ".bcl-menu__item,.bcl-menu-item{justify-content:space-between;align-items:baseline;padding:9px 0;border-bottom:1px solid #e3ddcf;}",
      ".bcl-menu__item{display:flex;gap:14px;}",
      ".bcl-menu-item{display:flex;flex-wrap:wrap;gap:4px 14px;}",
      ".bcl-menu__item:last-child,.bcl-menu-item:last-child{border-bottom:0;}",
      ".bcl-menu__name{flex:1 1 auto;}.bcl-menu__n,.bcl-menu-name{font-weight:500;color:#1c2a26;}.bcl-menu-name{flex:1 1 60%;}",
      ".bcl-menu__d{display:block;font-size:14px;margin-top:2px;}",
      ".bcl-menu-desc{flex:1 1 100%;font-size:14px;line-height:1.45;}",
      ".bcl-menu-item br{display:none;}",
      ".bcl-menu__p,.bcl-menu-price{font-family:'IBM Plex Mono',monospace;font-size:14px;color:#173f36!important;white-space:nowrap;text-align:right;flex:0 0 auto;}",
      ".bcl-menu__p--multi{white-space:normal;text-align:right;max-width:15em;line-height:1.6;}",
      ".bcl-menu__foot,.bcl-menu-foot{margin-top:26px!important;padding-top:14px;border-top:1px solid #e3ddcf;font-size:13px;line-height:1.55;}",
      ".bcl-menu__foot a,.bcl-menu-foot a{color:#2f6754!important;}",
      ".bcl-menu__actions{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 0;}",
      ".bcl-menu__cta{display:inline-flex;box-sizing:border-box;min-height:44px;align-items:center;justify-content:center;padding:10px 16px!important;border:1px solid #173f36;border-radius:0!important;background:#173f36!important;color:#fffdf8!important;font-weight:600;text-decoration:none!important;}",
      ".bcl-menu__cta:hover{background:#2f6754!important;border-color:#2f6754;}.bcl-menu__cta:focus-visible{outline:3px solid #d56e47;outline-offset:3px;}",
      ".bcl-menu__group{border-top:1px solid #e3ddcf;margin:0;}",
      ".bcl-menu__group:last-of-type{border-bottom:1px solid #e3ddcf;}",
      ".bcl-menu__summary{box-sizing:border-box;min-height:44px;cursor:pointer;list-style:none;display:flex;align-items:center;gap:10px;position:relative;padding:14px 34px 14px 0;color:#173f36!important;}",
      ".bcl-menu__summary::-webkit-details-marker{display:none;}.bcl-menu__summary::marker{content:'';}",
      ".bcl-menu__summary>.bcl-menu__sech,.bcl-menu__summary>.bcl-menu-sec{flex:1 1 12rem;min-width:0;margin:0!important;line-height:1.25!important;}",
      ".bcl-menu__summary-meta{flex:0 0 auto;margin-left:auto;color:#626c66!important;font-family:Inter,Arial,sans-serif;font-size:14px;font-weight:400;letter-spacing:0;}",
      ".bcl-menu__summary:hover{color:#2f6754!important;}.bcl-menu__summary:focus-visible{outline:3px solid #d56e47;outline-offset:2px;}",
      ".bcl-menu__summary:after{content:'';position:absolute;right:8px;top:calc(50% - 6px);width:9px;height:9px;border-right:2px solid #2f6754;border-bottom:2px solid #2f6754;transform:rotate(45deg);transition:transform .22s cubic-bezier(.16,1,.3,1);}",
      ".bcl-menu__group[open]>.bcl-menu__summary:after{transform:rotate(-135deg);top:calc(50% - 2px);}",
      ".bcl-menu__panel{padding:0 0 18px 19px;}.bcl-menu__panel>*:first-child{margin-top:0;}.bcl-menu__panel>*:last-child{margin-bottom:0;}",
      "@media (max-width:600px){.bcl-article-title{font-size:clamp(2.25rem,10vw,2.75rem)!important;margin-bottom:22px!important;}.bcl-article-layout>h2,.bcl-article-body>h2{font-size:1.875rem!important;margin-top:40px!important;margin-bottom:14px!important;}.bcl-article-layout>blockquote.bcl-interview-quote,.bcl-article-body>blockquote.bcl-interview-quote{font-size:1.25rem;padding:16px!important;}.bcl-article-layout>.bcl-menu,.bcl-article-body>.bcl-menu{padding:20px 16px!important;}.bcl-menu__title,.bcl-menu-h{font-size:25px!important;}.bcl-menu-price{text-align:left;}.bcl-menu__summary{flex-wrap:wrap;}.bcl-menu__summary-meta{flex:1 0 calc(100% - 19px);margin:-4px 0 0 19px;}.bcl-menu__panel{padding-left:19px;}}",
      ".blog-item-content table,.bcl-article-body table{border-collapse:collapse;display:block;max-width:100%;overflow-x:auto;margin:1.5em 0;}",
      ".bcl-article-body th,.bcl-article-body td{border:1px solid #e3ddcf;padding:9px 12px;text-align:left;}",
      ".bcl-article-reviewed{font-family:'IBM Plex Mono',monospace;font-size:.7rem !important;letter-spacing:.06em;text-transform:uppercase;color:#626c66;border-top:1px solid #e3ddcf;padding-top:14px;margin-top:36px;}",
      ".bcl-draft-state{max-width:760px;margin:18px auto 42px;background:#f5f1e7;border:1px solid #e3ddcf;padding:18px 20px;font-family:Inter,Arial,sans-serif;color:#4f5e57;}",
      /* #bcl-rain carries .bcl-full so it breaks out of the Fluid Engine grid,
         same as every other tool page. On /directory that is right: a card grid
         fills the band. /rain is a READING page, and its own prose already caps
         at 80ch in three places below, so the breakout left body text running
         the full window while both charts stayed 860px and looked stranded.
         Re-impose the site content measure on the tool only. The id beats
         .bcl-full{margin-left:0;width:100%} on specificity, no !important
         needed. Values mirror .bcl-wrap in the header injection. */
      "#bcl-rain{max-width:1180px;margin-left:auto;margin-right:auto;padding-left:clamp(22px,5vw,64px);padding-right:clamp(22px,5vw,64px);box-sizing:border-box;}",
      ".bcl-rain-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:16px 0 0;}",
      ".bcl-rain-tile{background:#fffdf8 !important;border:1px solid #e3ddcf;padding:14px 16px;display:flex;flex-direction:column;gap:3px;}",
      ".bcl-rain-tile-label{font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.09em;text-transform:uppercase;color:#626c66 !important;}",
      ".bcl-rain-tile-value{font-size:1.6rem;line-height:1.1;color:#173f36 !important;font-variant-numeric:tabular-nums;}",
      ".bcl-rain-tile-note{font-size:.78rem;color:#626c66 !important;line-height:1.35;}",
      ".bcl-rain-gap{max-width:80ch;}",
      ".bcl-rain-src{font-size:.82rem;color:#626c66 !important;max-width:80ch;margin:6px 0 0;line-height:1.5;}",
      ".bcl-rain-src a{color:#2e6b46 !important;}",
      ".bcl-recent-rain{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;padding:12px 16px;margin:18px 0;background:#f2f6f1;border-left:3px solid #2a7d55;color:#1c2a26;font-size:1rem;line-height:1.4;text-align:left;}",
      ".bcl-recent-rain a{display:inline-flex;align-items:center;min-height:44px;color:#205338 !important;text-decoration:underline !important;text-underline-offset:3px;font-weight:600;}",
      ".bcl-recent-rain span{flex-basis:100%;font-size:.9rem;color:#46594e;}",
      "@media(max-width:600px){.bcl-recent-rain{gap:2px 0;}.bcl-recent-rain strong,.bcl-recent-rain a{flex-basis:100%;}}",
      ".bcl-rain-chart{margin:6px 0 4px;overflow-x:auto;}",
      /* Below about 760px the chart would shrink its axis text to 7px, so it
         scrolls inside its own container instead. The page body never scrolls
         sideways; only the chart does. */
      ".bcl-rain-chart svg{min-width:720px;}",
      ".bcl-rain-key{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:.8rem;color:#1c2a26 !important;margin:0 0 6px;}",
      ".bcl-rain-key span{display:inline-flex;align-items:center;gap:7px;}",
      ".bcl-rain-key i{display:inline-block;width:18px;height:12px;flex:0 0 18px;}",
      ".bcl-rain-sw-line{height:0 !important;border-top:2px solid #2a7d55;}",
      ".bcl-rain-sw-med{height:0 !important;border-top:1px solid #626c66;}",
      ".bcl-rain-sw-b50{background:#d9d4c2;}",
      ".bcl-rain-sw-b90{background:#eae6d8;}",
      ".bcl-rain-controls{display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px 16px;margin:14px 0 10px;}",
      ".bcl-rain-field{display:flex;flex-direction:column;gap:5px;flex:0 1 auto;order:1;}",
      ".bcl-rain-field label{font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.09em;text-transform:uppercase;color:#626c66 !important;}",
      ".bcl-rain-field select{font-family:Inter,Arial,sans-serif;font-size:.95rem;padding:9px 12px;border:1px solid #cfc9b8;background:#fffdf8 !important;color:#1c2a26 !important;max-width:100%;}",
      ".bcl-rain-msg{flex:0 0 100%;order:9;margin:0;font-size:.88rem;color:#1c2a26 !important;line-height:1.5;max-width:80ch;}",
      ".bcl-rain-msg:empty{display:none;}",
      ".bcl-rain-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:12px 0 0;}",
      ".bcl-rain-table{border-collapse:collapse;width:100%;font-size:.86rem;margin:8px 0 0;}",
      ".bcl-rain-table caption{text-align:left;font-size:.8rem;color:#626c66 !important;padding:0 0 6px;line-height:1.45;}",
      ".bcl-rain-table th,.bcl-rain-table td{border:1px solid #e3ddcf;padding:6px 10px;text-align:left;color:#1c2a26 !important;font-variant-numeric:tabular-nums;}",
      ".bcl-rain-table thead th{font-family:'IBM Plex Mono',monospace;font-size:.62rem;letter-spacing:.08em;text-transform:uppercase;color:#626c66 !important;font-weight:500;}",
      ".bcl-rain-table tbody th{font-weight:600;}",
      ".bcl-rain-flag{font-family:'IBM Plex Mono',monospace;font-size:.58rem;letter-spacing:.06em;text-transform:uppercase;color:#8f4f45 !important;display:block;font-weight:500;}",
      ".bcl-rain-details{margin:8px 0 0;}",
      ".bcl-rain-details summary{font-family:'IBM Plex Mono',monospace;font-size:.66rem;letter-spacing:.08em;text-transform:uppercase;color:#2e6b46 !important;cursor:pointer;}",
      ".bcl-rain-details[open] summary{margin-bottom:6px;}",
      /* The tool replaces the native shell, including the hero. It supplies the H1 and section spacing; later rules override base styles. */
      "#bcl-rain .bcl-rain-hero{padding:clamp(36px,5vw,64px) 0 clamp(22px,3vw,30px);border-bottom:1px solid #e3ddcf;margin:0 0 18px;}",
      "#bcl-rain .bcl-rain-hero h1{margin:.25em 0 .3em;}",
      "#bcl-rain .bcl-rain-hero .bcl-hero-lede{margin:0;max-width:640px;color:#33423b !important;}",
      "#bcl-rain .bcl-rain-sec{border-top:1px solid #e3ddcf;margin-top:clamp(40px,6vw,64px);padding-top:clamp(26px,4vw,38px);}",
      "#bcl-rain h2{font-size:clamp(1.7rem,3.2vw,2.3rem);line-height:1.08;margin:0 0 14px;}",
      "#bcl-rain .bcl-rain-gap{margin:18px 0 0;}",
      ".bcl-rain-chart{margin:14px 0 0;}",
      /* Both charts carry an inline max-width:860px;margin:0 auto, which left them
         narrower than the tiles and tables and centered against left-aligned
         content. Fill the content measure instead; the viewBox scales cleanly. */
      ".bcl-rain-chart svg{display:block;width:100%;height:auto;max-width:none !important;margin:0 !important;}",
      ".bcl-rain-key{margin:12px 0 0;}",
      ".bcl-rain-details{margin:18px 0 0;}",
      ".bcl-rain-two{gap:20px 32px;margin:26px 0 0;}",
      ".bcl-rain-table th,.bcl-rain-table td{border:0;border-bottom:1px solid #e8e3d6;padding:9px 10px;}",
      ".bcl-rain-table thead th{border-bottom:1px solid #cfc9b8;}",
      ".bcl-rain-table tbody th{font-weight:500;}",
      ".bcl-rain-table caption{padding:0 0 8px;}",
      "#bcl-rain > .bcl-note:last-child{margin:clamp(40px,6vw,64px) 0 clamp(44px,6vw,72px);}",
      "@media (max-width:600px){.bcl-rain-field,.bcl-rain-field select{flex:1 1 100%;width:100%;}" +
        ".bcl-rain-tiles{grid-template-columns:1fr 1fr;gap:10px;}.bcl-rain-tile{padding:12px;}" +
        ".bcl-rain-tile-value{font-size:1.25rem;}.bcl-rain-tile-note{font-size:.72rem;}" +
        ".bcl-rain-table{font-size:.8rem;}.bcl-rain-table th,.bcl-rain-table td{padding:8px 6px;}}"
    ].join("");
    var el = document.createElement("style");
    el.id = CSS_ID;
    el.textContent = css + "/* Inherits BCL typography. Square controls and flat paper, no new imagery. */\n.bcl-section-jumps{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0 0}\n.bcl-section-jumps a{box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;max-width:100%;padding:9px 12px;border:1px solid #173f36;border-radius:0;background:#fffdf8;color:#173f36!important;font:inherit;font-size:.875rem;line-height:1.4;text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}\n.bcl-section-jumps a:hover{background:#eef0e2;text-decoration-thickness:2px}\n.bcl-section-jumps a:focus-visible{outline:3px solid #173f36;outline-offset:3px}\n.bcl-section-jump-target{scroll-margin-top:120px}\n@media print{.bcl-section-jumps{display:none}}";
    document.head.appendChild(el);
  }

  function unavailable(root, what, extraHTML) {
    root.innerHTML =
      '<div class="bcl-unavailable">' + esc(what) +
      " isn't loading right now. That means the data is unavailable, not that everything is fine. " +
      (extraHTML || "") + "</div>";
  }

  function fetchJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (data) {
      // Some edges keep earlier snapshots after a successful purge. Retry only
      // a known stale public feed, never pin the other independently updated data.
      var prefix = "https://cdn.jsdelivr.net/gh/gaughanadrienne-gif/bcl-site-assets@main/data/";
      if (url.indexOf(prefix) !== 0) return data;
      var file = url.slice(prefix.length);
      var safe = omitStaleRows(file, data);
      if (safe === data) return data;
      return fetchJSON("https://raw.githubusercontent.com/gaughanadrienne-gif/bcl-site-assets/main/data/" + file).then(function (fresh) {
        var valid = file === "events.json" ? Array.isArray(fresh.events) :
          file === "search-index.json" ? Array.isArray(fresh.records) :
          fresh.articles && typeof fresh.articles === "object" && !Array.isArray(fresh.articles);
        return valid && omitStaleRows(file, fresh) === fresh ? fresh : safe;
      }).catch(function () { return safe; });
    });
  }

  // A purge can be throttled even when the API says "finished". Big Basin
  // identifies the pre-review snapshots. If the origin is also unavailable,
  // leave native stories intact and omit only affected stale rows.
  var YEAR_END_REVIEW = new Set([
    "after-school-care-boulder-creek",
    "auto-services-boulder-creek",
    "bakeries-boulder-creek",
    "becks-shoes-boulder-creek",
    "big-basin-evacuation-czu-fire",
    "big-basin-rebuilding-plan-approved",
    "boulder-creek-emergency-contacts",
    "boulder-creek-farmers-market",
    "boulder-creek-golf-country-club",
    "boulder-creek-holiday-events",
    "boulder-creek-ioof-hall",
    "boulder-creek-library",
    "boulder-creek-power-outage-plan",
    "boulder-creek-stocking-stuffers-2026",
    "boulder-creek-tree-work-questions",
    "boulder-creek-utilities-guide",
    "boulder-creek-winter-storm-checklist",
    "childcare-boulder-creek",
    "christmas-tree-farms-near-boulder-creek",
    "churches-boulder-creek",
    "coffee-boulder-creek",
    "cruzaware-setup-guide",
    "earthquakes-santa-cruz-mountains",
    "el-nino-winter-boulder-creek",
    "fire-insurance-santa-cruz-mountains",
    "first-friday-boulder-creek",
    "fitness-boulder-creek",
    "food-delivery-boulder-creek",
    "good-vibes-boulder-creek",
    "halloween-downtown-boulder-creek",
    "health-services-boulder-creek",
    "highway-9-construction-boulder-creek",
    "hiking-boulder-creek",
    "infant-care-boulder-creek",
    "is-big-basin-open",
    "kbcz-boulder-creek-radio",
    "kitten-kornher-rescue-boulder-creek",
    "last-train-boulder-creek",
    "late-summer-wildfire-checklist-boulder-creek",
    "lille-aeske-arthouse-boulder-creek",
    "miller-property-boulder-creek",
    "miss-brookes-class-boulder-creek",
    "money-taxes-boulder-creek",
    "notary-shipping-post-office-boulder-creek",
    "pet-boarding-sitting-boulder-creek",
    "pizza-in-boulder-creek",
    "preschools-boulder-creek",
    "realtors-boulder-creek",
    "red-pearl-boulder-creek",
    "riding-the-flume-boulder-creek",
    "river-dogs-boulder-creek",
    "sawmill-boulder-creek",
    "scopazzis-boulder-creek",
    "shop-local-holiday-gift-guide-boulder-creek",
    "spa-services-boulder-creek",
    "spotlight-sirius-k9-training",
    "stumptown-supply-boulder-creek",
    "summer-camps-san-lorenzo-valley",
    "town-of-lorenzo-boulder-creek",
    "tree-house-cafe-boulder-creek",
    "twenty-years-of-rain-san-lorenzo-valley",
    "viscosity-art-glass-boulder-creek",
    "what-are-the-sirens-for-boulder-creek",
    "what-jobs-near-boulder-creek-pay",
    "wild-lilith-boulder-creek"
  ]);

  function omitStaleRows(file, data) {
    if (file === "events.json" && Array.isArray(data.events)) {
      var kept = data.events.filter(function (e) {
        if (data.updated === "2026-12-06" && isWithdrawnHangout(e)) return false;
        if (e.start === "2026-12-24T09:00" && /Early bib pickup December 12/.test(e.notice)) return false;
        if (e.start === "2026-12-20T14:00" && /25 recipe copies/.test(e.description)) return false;
        return true;
      });
      if (kept.length !== data.events.length) return Object.assign({}, data, { events: kept });
    }
    if (file === "search-index.json" && Array.isArray(data.records)) {
      var oldReview = data.records.some(function (r) {
        return r.u === "/around-town/is-big-basin-open" && r.n === "Is Big Basin Open? What's Accessible in 2026";
      });
      var records = data.records.filter(function (r) {
        if (oldReview && r.u && r.u.indexOf("/around-town/") === 0 && YEAR_END_REVIEW.has(r.u.slice(13))) return false;
        return !(r.u === "/around-town/boulder-creek-holiday-events" && /Checked December 9/.test(r.s)) &&
          !(r.n === "Holiday Cookie Exchange Fundraiser" && /2026-12-20.*25 recipe copies/.test(r.s));
      });
      if (records.length !== data.records.length) return Object.assign({}, data, { records: records, count: records.length });
    }
    if ((file === "articles-meta.json" || file === "articles.json") && data.articles) {
      var guide = data.articles["boulder-creek-holiday-events"];
      var health = data.articles["health-services-boulder-creek"];
      var oldGuide = guide && guide.reviewedAt === "2026-12-09";
      var oldLink = health && /bouldercreekdental[.]com/i.test(health.html);
      var basin = data.articles["is-big-basin-open"];
      var preReview = basin && basin.reviewedAt === "2026-07-18";
      if (oldGuide || oldLink || preReview) {
        var articles = Object.assign({}, data.articles);
        if (preReview) YEAR_END_REVIEW.forEach(function (slug) {
          if (articles[slug] && !(articles[slug].reviewedAt >= "2026-12-31")) delete articles[slug];
        });
        if (oldGuide) delete articles["boulder-creek-holiday-events"];
        if (oldLink) delete articles["health-services-boulder-creek"];
        return Object.assign({}, data, { articles: articles });
      }
    }
    return data;
  }

  function isWithdrawnHangout(e) {
    return e.title === "The Hangout" && e.start === "2026-12-11T17:00" && e.end === "2026-12-11T20:00" &&
      e.url === "https://www.bcrpd.org/kids-classes" &&
      e.notice === "Kids under 11 need an adult with them. $10, pizza and popcorn included." &&
      e.description === "Friday night drop-in at the Downtown Rec Center, 5 to 8 p.m. Families and teens welcome.";
  }

  var LISTING_FILTER_KEYS = ["q", "category", "open", "local"];

  /* Each active filter has a removable tag. Clear all appears for two or more filters; no tags render when unfiltered. */
  function activeFilterTagsHTML(state) {
    state = state || {};
    var tags = [];
    if (state.q) tags.push(["q", "Search: " + state.q]);
    if (state.category) tags.push(["category", state.category]);
    else if (state.group) tags.push(["group", state.group]);
    if (state.open) tags.push(["open", state.openLabel || "Open now"]);
    if (state.local) tags.push(["local", "In Boulder Creek"]);
    if (!tags.length) return "";
    var h = tags.map(function (t) {
      return '<button type="button" class="bcl-active-tag" data-clear="' + t[0] + '" aria-label="Remove filter: ' + esc(t[1]) + '">' + esc(t[1]) + ' <span aria-hidden="true">&times;</span></button>';
    }).join("");
    if (tags.length > 1) h += '<button type="button" class="bcl-active-clear" data-clear="all">Clear all</button>';
    return h;
  }

  function listingFilterState(search) {
    var params;
    try { params = new URLSearchParams(String(search || "")); }
    catch (err) { return { q: "", category: "", open: false, local: false }; }
    return {
      q: params.get("q") || "",
      category: params.get("category") || "",
      open: params.get("open") === "1",
      local: params.get("local") === "1"
    };
  }

  function listingFilterUrl(state, loc) {
    state = state || {};
    var base = loc && loc.href ? loc.href : String(loc || "");
    var url = new URL(base, "https://www.bouldercreeklocal.com/");
    LISTING_FILTER_KEYS.forEach(function (key) { url.searchParams.delete(key); });
    if (state.q) url.searchParams.set("q", String(state.q));
    if (state.category) url.searchParams.set("category", String(state.category));
    if (state.open) url.searchParams.set("open", "1");
    if (state.local) url.searchParams.set("local", "1");
    return url.pathname + (url.searchParams.toString() ? "?" + url.searchParams.toString() : "") + url.hash;
  }

  function toolResetUrl(kind, loc) {
    var owned = kind === "jobs" ? ["q", "extended", "tab"] : ["q"];
    if (kind === "events") owned.push("eventDate");
    var base = loc && loc.href ? loc.href : String(loc || "");
    var url = new URL(base, "https://www.bouldercreeklocal.com/");
    owned.forEach(function (key) { url.searchParams.delete(key); });
    return url.pathname + (url.searchParams.toString() ? "?" + url.searchParams.toString() : "") + url.hash;
  }

  function replaceToolResetUrl(kind, loc, historyObj) {
    var next = toolResetUrl(kind, loc);
    if (historyObj && typeof historyObj.replaceState === "function") historyObj.replaceState(null, "", next);
    return next;
  }

  /* ---------- dates shared by every tool ---------- */

  var MON_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  /* Batch D: one house style for clock times, phones and hours.
     "9 a.m.", "5:30 p.m.", "noon", "midnight"; "(831) 338-7008". */
  function clockWords(h, mi) {
    if (h === 12 && !mi) return "noon";
    if (h === 0 && !mi) return "midnight";
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + (mi ? ":" + pad2(mi) : "") + (h < 12 ? " a.m." : " p.m.");
  }

  /* "3:00 PM" from toLocaleString as "3 p.m." */
  function apClock(str) {
    return String(str)
      .replace(/\b12(?::00)? PM\b/g, "noon").replace(/\b12(?::00)? AM\b/g, "midnight")
      .replace(/\b(\d{1,2}):00 ([AP])M\b/g, "$1 $2M")
      .replace(/ AM\b/g, " a.m.").replace(/ PM\b/g, " p.m.");
  }

  function fmtPhone(s) {
    var d = String(s == null ? "" : s).replace(/\D/g, "");
    if (d.length === 11 && d.charAt(0) === "1") d = d.slice(1);
    if (d.length !== 10) return String(s == null ? "" : s);
    return "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6);
  }

  function fmtHours(s) {
    var t = String(s == null ? "" : s);
    var MER = "(a\\.?\\s?m\\.?|p\\.?\\s?m\\.?)";
    function one(h, mi, mer) {
      var hh = +h % 12, m = mi ? +mi : 0;
      if (/^p/i.test(mer)) hh += 12;
      return clockWords(hh, m);
    }
    /* "12:30-5:00 p.m." : the first time borrows the second one's meridiem */
    t = t.replace(new RegExp("\\b(\\d{1,2})(?::(\\d{2}))?\\s*(?:[-\\u2013\\u2014]|to)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*" + MER + "(?![a-z])", "gi"), function (m, h1, m1, h2, m2, mer) {
      return "{{" + h1 + "|" + (m1 || "00") + "|" + (/^p/i.test(mer) ? "P" : "A") + "}} to " + one(h2, m2, mer);
    });
    t = t.replace(new RegExp("\\b(\\d{1,2})(?::(\\d{2}))?\\s*" + MER + "(?![a-z])", "gi"), function (m, h, mi, mer) { return one(h, mi, mer); });
    t = t.replace(/\{\{(\d{1,2})\|(\d{2})\|([AP])\}\}/g, function (m, h, mi, mer) {
      var hh = +h % 12, hhP = hh + 12;
      /* keep "11 to 2 p.m." honest: an earlier hour than the end is morning */
      return clockWords(/^p/i.test(mer) ? hhP : hh, +mi).replace(/ [ap]\.m\.$/, "");
    });
    t = t.replace(/(a\.m\.|p\.m\.|noon|midnight)\s*[-\u2013\u2014]\s*(?=\d|noon|midnight)/g, "$1 to ");
    t = t.replace(/\b(Mon|Tues?|Wed(?:nes)?|Thu(?:rs)?|Fri|Sat(?:ur)?|Sun)(day)?s?\s*[-\u2013]\s*(?=(Mon|Tue|Wed|Thu|Fri|Sat|Sun))/gi, function (m, a, b) { return m.replace(/\s*[-\u2013]\s*$/, " to "); });
    return t;
  }

  /* Local calendar day as YYYY-MM-DD. ISO day keys compare correctly as
     strings, which is what the range filters rely on. */
  function todayKey(now) {
    var t = now || new Date();
    return t.getFullYear() + "-" + pad2(t.getMonth() + 1) + "-" + pad2(t.getDate());
  }

  /* Event days belong to Boulder Creek, even when the reader's browser is in
     another time zone. Intl applies the correct daylight-saving offset for the
     instant, so this covers both PST and PDT without a fixed-offset guess. */
  function pacificDayKey(now) {
    var t = isDateLike(now) ? now : new Date();
    try {
      var parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(t);
      var got = {};
      parts.forEach(function (p) { got[p.type] = p.value; });
      return got.year && got.month && got.day ? got.year + "-" + got.month + "-" + got.day : null;
    } catch (e) {
      return null;
    }
  }

  /* Opening hours are posted in Boulder Creek wall time, not the reader's. */
  function pacificClock(now) {
    try {
      var parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      }).formatToParts(now || new Date());
      var got = {};
      parts.forEach(function (p) { got[p.type] = p.value; });
      if (!got.year || !got.month || !got.day || !got.hour || !got.minute) return null;
      return { year: +got.year, month: +got.month, date: +got.day,
        day: new Date(Date.UTC(+got.year, +got.month - 1, +got.day)).getUTCDay(),
        hour: +got.hour, minute: +got.minute };
    } catch (e) { return null; }
  }

  function eventTodayKey(value) {
    var key = /^(\d{4}-\d{2}-\d{2})/.exec(String(value == null ? "" : value));
    return key ? key[1] : (pacificDayKey(value) || todayKey(isDateLike(value) ? value : new Date()));
  }

  function dayKeyToUTC(key) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(key == null ? "" : key));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
  }

  /* Whole days from dateKey to todayKey. Negative means the date is ahead of
     today, which happens when a source posts with a future date. */
  function dayAge(dateKey, today) {
    var a = dayKeyToUTC(dateKey), b = dayKeyToUTC(today || todayKey());
    if (a == null || b == null) return null;
    return Math.round((b - a) / 86400000);
  }

  function validLocalDate(y, mo, d) {
    var dt = new Date(y, mo - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
  }

  /* Source feeds use ISO, US numeric and written-month dates. Parse them as
     local calendar dates so a midnight UTC conversion cannot move a deadline
     or availability date back one day in California. */
  function flexibleLocalDate(value, todayOpt) {
    var raw = String(value || "").trim();
    var m, now = isDateLike(todayOpt) ? todayOpt : new Date();
    if (!raw) return null;
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
    if (m) return validLocalDate(+m[1], +m[2], +m[3]);
    m = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/.exec(raw);
    if (m) return validLocalDate(+m[3], +m[1], +m[2]);
    m = /^(?:[A-Za-z]+,\s+)?([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?/.exec(raw);
    if (m) {
      var mons = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
      var month = mons.indexOf(m[1].toLowerCase());
      if (month >= 0) return validLocalDate(m[3] ? +m[3] : now.getFullYear(), month + 1, +m[2]);
    }
    return null;
  }

  function readableLocalDate(dt, withWeekday, todayOpt) {
    var days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    var mons = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var now = isDateLike(todayOpt) ? todayOpt : new Date();
    return (withWeekday ? days[dt.getDay()] + ", " : "") + mons[dt.getMonth()] + " " + dt.getDate() +
      (dt.getFullYear() !== now.getFullYear() ? ", " + dt.getFullYear() : "");
  }

  // The ingestion job supplies Pacific wall time with its explicit UTC offset.
  // Day-only deadlines retain the existing end-of-day behavior.
  function jobCutoff(value) {
    if (typeof value !== "string" || (value.length !== 25 && value.length !== 29) ||
        !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?-0[78]:00$/.test(value) ||
        !jobDeadlineDay(value)) return null;
    var at = new Date(value);
    if (!isFinite(at.getTime())) return null;
    var clock = pacificClock(at);
    if (!clock || clock.year + "-" + pad2(clock.month) + "-" + pad2(clock.date) + "T" +
        pad2(clock.hour) + ":" + pad2(clock.minute) !== value.slice(0, 16)) return null;
    return at;
  }

  function jobDeadlineText(value, todayOpt) {
    var at = jobCutoff(value);
    if (at) {
      var current = isDateLike(todayOpt) ? todayOpt.getTime() : Date.now();
      var label = at.toLocaleString("en-US", {
        timeZone: "America/Los_Angeles", weekday: "long", month: "long", day: "numeric",
        year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
        second: at.getUTCSeconds() || at.getUTCMilliseconds() ? "2-digit" : undefined,
        fractionalSecondDigits: at.getUTCMilliseconds() ? 3 : undefined
      }).replace(/[\u202f\u00a0]/g, " ");
      return (current >= at.getTime() ? "Applications closed " : "Applications close ") +
        label + " Pacific" + (value.slice(11, 19) === "00:00:00" && !at.getUTCMilliseconds() ? " (start of day)" : "");
    }
    var raw = String(value || "").trim();
    if (!raw || /^(?:continuous|until filled|by date)$/i.test(raw)) return "";
    var dt = flexibleLocalDate(raw, todayOpt);
    if (!dt) return "";
    var now = isDateLike(todayOpt) ? new Date(todayOpt.getTime()) : new Date();
    now.setHours(0, 0, 0, 0);
    return (dt < now ? "Applications closed " : "Applications close ") + readableLocalDate(dt, true, now);
  }

  function rentalAvailableText(value, todayOpt) {
    var raw = String(value || "").trim();
    if (!raw) return "";
    if (/^(?:now|immediately|available now)$/i.test(raw)) return "Available now";
    var dt = flexibleLocalDate(raw, todayOpt);
    if (!dt) return "Available: " + raw;
    var now = isDateLike(todayOpt) ? new Date(todayOpt.getTime()) : new Date();
    now.setHours(0, 0, 0, 0);
    return dt <= now ? "Available now" : "Available " + readableLocalDate(dt, false, now);
  }

  /* Month-year granularity: a listing verified on the 15th is not more
     trustworthy on the 16th, and a day-precise stamp implies it is. */
  function monthYear(dateKey) {
    var m = /^(\d{4})-(\d{2})/.exec(String(dateKey == null ? "" : dateKey));
    if (!m) return "";
    var mo = +m[2];
    if (mo < 1 || mo > 12) return "";
    return MON_SHORT[mo - 1] + " " + m[1];
  }

  /* A count line used to read "UPDATED " with nothing after it whenever a feed
     shipped without a stamp, and would happily print a stamp from months ago.
     Both are worse than saying nothing, so an unparseable or stale date prints
     no claim at all rather than a claim the reader has to discount. */
  var STAMP_MAX_AGE_DAYS = 45;
  function updatedSuffix(stamp, today) {
    var age = dayAge(stamp, today);
    if (age == null || age > STAMP_MAX_AGE_DAYS) return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(stamp));
    var months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return " · Updated " + (m ? months[+m[2] - 1] + " " + (+m[3]) + ", " + m[1] : stamp);
  }

  /* ---------- listings (directory + food) ---------- */

  /* Opening-hours parsing, deliberately strict.
     hours_text is written for people, so plenty of it is honest but not
     machine-readable: "by appointment", "See school calendar", "Winter:
     Tuesday-Thursday ...". The parser accepts only known shapes and returns
     null for everything else. All listings remain available with Open now off;
     turning it on includes only readable posted hours showing open. */

  var DAY_INDEX = {
    sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2,
    wednesday: 3, wed: 3, weds: 3, thursday: 4, thu: 4, thur: 4, thurs: 4,
    friday: 5, fri: 5, saturday: 6, sat: 6
  };
  /* Words that make an hours line conditional. Any of them and we do not
     pretend to know the schedule, even if the rest of the line parses. */
  var HOURS_QUALIFIERS = /\b(appointment|varies|vary|seasonal|weather|call|see|sunset|dusk|dawn|approximate|approximately|typically|usually|generally|depending|holiday|holidays|winter|summer|spring|autumn|check)\b/;

  function normalizeHoursText(text) {
    return String(text == null ? "" : text)
      .toLowerCase()
      .replace(/[–—]/g, "-")
      .replace(/a\.m\./g, "am")
      .replace(/p\.m\./g, "pm")
      .replace(/\bnoon\b/g, "12pm")
      .replace(/\bmidnight\b/g, "12am")
      .replace(/\s+to\s+/g, "-")
      .replace(/\s*-\s*/g, "-")
      .replace(/\s+/g, " ")
      .replace(/(\d)\s+(am|pm)/g, "$1$2")
      .trim()
      .replace(/\.$/, "");
  }

  function parseClock(token, fallbackMeridiem) {
    var m = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(token);
    if (!m) return null;
    var h = +m[1], mi = m[2] ? +m[2] : 0;
    var mer = m[3] || fallbackMeridiem;
    if (mi > 59) return null;
    if (mer) {
      if (h < 1 || h > 12) return null;
      if (mer === "am") h = h === 12 ? 0 : h;
      else h = h === 12 ? 12 : h + 12;
    } else if (h > 23) return null;
    return { min: h * 60 + mi, hadMeridiem: !!m[3] };
  }

  /* "4:00-7:00 pm" only marks the end, so an unmarked start borrows the end's
     meridiem and flips when that ordering is impossible ("8-5pm" is 8am-5pm). */
  function parseTimeRange(text) {
    var parts = text.split("-");
    if (parts.length !== 2) return null;
    var endMer = (/(am|pm)$/.exec(parts[1]) || [])[1] || null;
    var end = parseClock(parts[1], null);
    var start = parseClock(parts[0], endMer);
    if (!start || !end) return null;
    if (!start.hadMeridiem && endMer && start.min >= end.min) {
      start.min = (start.min + 720) % 1440;
    }
    var e = end.min;
    if (e <= start.min) e += 1440;          /* closes after midnight */
    return { s: start.min, e: e };
  }

  function parseDayList(text) {
    var out = [];
    var chunks = text.split(/,| and /);
    for (var i = 0; i < chunks.length; i++) {
      var chunk = chunks[i].trim();
      if (!chunk) continue;
      if (chunk === "daily" || chunk === "every day" || chunk === "everyday") {
        return [0, 1, 2, 3, 4, 5, 6];
      }
      var range = chunk.split("-");
      if (range.length === 2) {
        var a = DAY_INDEX[range[0].trim()], b = DAY_INDEX[range[1].trim()];
        if (a == null || b == null) return null;
        for (var d = a; ; d = (d + 1) % 7) {
          out.push(d);
          if (d === b) break;
        }
        continue;
      }
      var one = DAY_INDEX[chunk];
      if (one == null) return null;
      out.push(one);
    }
    return out.length ? out : null;
  }

  function parseHours(text) {
    var norm = normalizeHoursText(text);
    if (!norm) return null;
    if (/^[a-z ]*24\s*\/\s*7(\s*\/\s*365)?[a-z ]*$/.test(norm)) return { always: true, intervals: [] };
    if (HOURS_QUALIFIERS.test(norm)) return null;

    var segments = norm.split(";");
    var intervals = [];
    for (var i = 0; i < segments.length; i++) {
      var seg = segments[i].trim();
      if (!seg) continue;
      var split = /^(.+?) (closed|\d.*)$/.exec(seg);
      if (!split) return null;
      var days = parseDayList(split[1].trim());
      if (!days) return null;
      if (split[2] === "closed") continue;          /* stated closures add nothing */
      var ranges = split[2].split(" and ");
      for (var r = 0; r < ranges.length; r++) {
        var span = parseTimeRange(ranges[r].trim());
        if (!span) return null;
        for (var d = 0; d < days.length; d++) {
          intervals.push({ d: days[d], s: span.s, e: span.e });
        }
      }
    }
    return intervals.length ? { always: false, intervals: intervals } : null;
  }

  function isOpenAt(parsed, when) {
    if (!parsed) return false;
    if (parsed.always) return true;
    var now = when || new Date();
    var clock = pacificClock(now);
    if (!clock) return null;
    var day = clock.day;
    var minutes = clock.hour * 60 + clock.minute;
    for (var i = 0; i < parsed.intervals.length; i++) {
      var iv = parsed.intervals[i];
      if (iv.d === day && minutes >= iv.s && minutes < iv.e) return true;
      /* an interval that runs past midnight still covers the early hours of
         the following day */
      if (iv.e > 1440 && iv.d === (day + 6) % 7 && minutes + 1440 < iv.e) return true;
    }
    return false;
  }

  /* "open", "closed", or "unknown". Unknown is never confirmation of open. */
  // A dated suffix is valid only while it exactly matches the approved text.
  // Keep the original display and decline positive matches on malformed metadata.
  function hoursWindow(listing, when) {
    var text = listing && listing.hours_text, note = listing && listing.temporary_hours;
    if (!note) return { display: text, regular: text };
    var unknown = { display: text, regular: null };
    if (!text || typeof note.suffix !== "string" || !note.suffix || !text.endsWith(note.suffix) ||
        !Array.isArray(note.closed) || !note.closed.length) return unknown;
    var clock = pacificClock(when || new Date());
    if (!clock) return unknown;
    var key = clock.year + "-" + pad2(clock.month) + "-" + pad2(clock.date);
    var last = "", closed = false;
    for (var i = 0; i < note.closed.length; i++) {
      var period = note.closed[i];
      if (!Array.isArray(period) || period.length !== 2 || !period.every(function (d) {
        if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
        var date = new Date(d + "T12:00:00Z");
        return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === d;
      }) || period[0] > period[1]) return unknown;
      if (!note.display_only && period[0] <= key && key <= period[1]) closed = true;
      if (period[1] > last) last = period[1];
    }
    var regular = text.slice(0, -note.suffix.length);
    return { display: key > last ? regular : text, regular: regular, closed: closed };
  }

  /* Posted weekly hours say nothing about holidays. On the two days most places
     close, the Open now filter is withdrawn; on the eves it stays with a note. */
  function openNowHoliday(when) {
    var clock = pacificClock(when || new Date());
    if (!clock) return null;
    var key = pad2(clock.month) + "-" + pad2(clock.date);
    var name = { "12-24": "Christmas Eve", "12-25": "Christmas Day", "12-31": "New Year's Eve", "01-01": "New Year's Day" }[key];
    if (!name) return null;
    var hide = key === "12-25" || key === "01-01";
    return { hide: hide, note: hide
      ? "Open now is off for " + name + " because many places close or change their hours. Please call before you go."
      : "Many places close early on " + name + ". Listings show regular hours, so please call before you go." };
  }

  function listingOpenState(listing, when) {
    var windowHours = hoursWindow(listing, when);
    if (windowHours.closed) return parseHours(windowHours.regular) ? "closed" : "unknown";
    var text = windowHours.regular;
    // Only the weekday interval is unconditional. Saturday showroom visits
    // require an appointment, and the text makes no Sunday promise.
    var match = /^Monday through Friday (\d+ a\.m\. to \d+ p\.m\.) (Closed Saturday and Sunday\.|Saturday \d+ a\.m\. to \d+ p\.m\. Saturday showroom visits by appointment only\.)$/.exec(text);
    if (match) {
      var clock = pacificClock(when || new Date());
      if (!clock || (match[2].startsWith("Saturday") && (clock.day === 6 || clock.day === 0))) return "unknown";
      text = "Monday-Friday " + match[1];
    }
    var parsed = parseHours(text);
    if (!parsed) return "unknown";
    var open = isOpenAt(parsed, when);
    return open == null ? "unknown" : (open ? "open" : "closed");
  }

/* Food only. A missing tag is unknown. Keep the ordinary browse view inclusive. */
  var DINING_LABELS = {breakfast:"Breakfast", lunch:"Lunch", dinner:"Dinner", menu:"With menu", takeout:"Takeout", delivery:"Delivery", outdoor:"Outdoor seating", dogs:"Dogs welcome", monday:"Open Mondays"};
  var DINING_MEALS = ["breakfast","lunch","dinner"];
  function foodMatches(l, flags) {
    var d = l.dining || {};
    return flags.every(function (key) {
      return key === "menu" ? !!d.menu : (d.tags || []).indexOf(key) >= 0;
    });
  }
  function foodActions(l) {
    var d = l.dining;
    if (!d) return "";
    var links = [d.menu, d.shop, d.action].filter(function (a) {
      return a && /^(https:\/\/[^\s]+|\/around-town\/[a-z0-9-]+(?:#bcl-menu)?|tel:\+1\d{10})$/.test(a.href);
    }).map(function (a) {
      var ext = /^https:/.test(a.href);
      return '<a href="' + esc(a.href) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') +
        ' aria-label="' + esc(a.label + " for " + l.name) + '">' + esc(a.label) + '</a>';
    }).join("");
    var tags = d.tags.filter(function (k) {return k !== "monday" && DINING_LABELS[k];}).map(function(k){return DINING_LABELS[k];});
    return (tags.length ? '<div class="bc-meals">' + tags.join(' · ') + '</div>' : '') +
      (links ? '<div class="bc-menus">' + links + '</div>' : '') +
      (d.note ? '<div class="bc-service">' + esc(d.note) + '</div>' : '');
  }
  function diningControls(root, update) {
    root.querySelector('input[type="search"]').placeholder = "Search food and drink";
    var field = document.createElement("div");
    field.className = "bc-dining";
    var options = Object.keys(DINING_LABELS);
    function group(label, keys) {
      return '<div role="group" aria-label="' + label + '"><span>' + label + '</span>' +
        keys.map(function(k) {return '<button type="button" data-option="' + k + '" aria-pressed="false">' + DINING_LABELS[k] + '</button>';}).join("") + '</div>';
    }
    field.innerHTML = group("Meal", DINING_MEALS) + group("Options", options.slice(3)) +
      '<p>Check kitchen hours and delivery to your address. Menu dates mark earlier prices.</p>';
    var style = document.createElement("style");
    style.textContent = "#bcl-food .bc-dining{margin:14px 0 12px;border-top:1px solid #ded9ca;border-bottom:1px solid #ded9ca;padding:14px 0 11px;font-family:Inter,Arial,sans-serif}\n#bcl-food .bc-dining>div{display:flex;align-items:center;gap:7px;flex-wrap:wrap}\n#bcl-food .bc-dining>div+div{margin-top:9px}\n#bcl-food .bc-dining span{width:72px;font-weight:600;font-size:14px;color:#173f36}\n#bcl-food .bc-dining button,#bcl-food .bc-menus a{border-radius:0!important;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;padding:9px 13px;min-height:40px;border:1px solid #9dae9f;background:#fffdf8;color:#173f36;text-transform:none;letter-spacing:normal;cursor:pointer;font:500 14px/1.25 Inter,Arial,sans-serif;text-decoration:none}\n#bcl-food .bc-dining button:hover{background:#edf0e9;border-color:#173f36}\n#bcl-food .bc-dining button[aria-pressed=true],#bcl-food .bc-menus a:first-child{background:#173f36;color:#fffdf8;border-color:#173f36}\n#bcl-food .bc-dining button[aria-pressed=true]:before{content:'✓';margin-right:6px}\n#bcl-food .bc-menus a:hover{background:#2f6754;color:white}\n#bcl-food .bc-dining button:focus-visible,#bcl-food .bc-menus a:focus-visible{outline:3px solid #ad472b;outline-offset:3px}\n#bcl-food .bc-dining p,#bcl-food .bc-service{font:400 13px/1.5 Inter,Arial,sans-serif;color:#465c54;margin:10px 0 0}\n#bcl-food .bc-dining p{margin-left:79px}\n#bcl-food .bc-meals{font:600 13px/1.55 Inter,Arial,sans-serif;margin:9px 0 0;color:#2f6754}\n#bcl-food .bc-menus{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 8px}\n#bcl-food .bc-service{margin:0 0 8px}\n#bcl-food .bcl-dir-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,288px),1fr))!important;gap:18px!important}\n#bcl-food .bcl-dir-card{min-width:0;overflow-wrap:anywhere}\n#bcl-food .bcl-dir-links{display:flex;gap:8px 14px;flex-wrap:wrap;align-items:center;font-size:0}\n#bcl-food .bcl-dir-links a{font-size:14px;line-height:1.45}\n@media(max-width:680px){#bcl-food .bc-dining span{width:100%}#bcl-food .bc-dining p{margin-left:0}#bcl-food .bc-dining button,#bcl-food .bc-menus a{padding:9px 11px;min-height:44px}#bcl-food .bc-dining>div+div{margin-top:14px}}\n@media(max-width:680px){\n#bcl-food .bcl-controls{display:grid!important;grid-template-columns:1fr 1fr!important;gap:6px 10px!important;margin-bottom:8px!important}\n#bcl-food .bcl-controls input[type=search]{grid-column:1/-1;min-width:0!important}\n#bcl-food .bcl-controls select,#bcl-food .bcl-controls button.bcl-filter-reset{min-width:0!important;width:100%!important}\n#bcl-food .bcl-controls button.bcl-filter-reset{grid-column:2;grid-row:2}\n#bcl-food .bcl-controls label.bcl-checklabel{display:flex;font-size:13px;gap:4px}\n#bcl-food .bc-dining{margin:6px 0;padding:10px 0}\n#bcl-food .bc-dining>div{gap:6px}\n#bcl-food .bc-dining button{padding:8px 10px;font-size:13px}\n#bcl-food .bc-dining>div+div{margin-top:10px}\n#bcl-food .bc-dining p{margin-top:8px}\n}\n@media(max-width:360px){#bcl-food .bcl-controls label.bcl-checklabel{font-size:12px}#bcl-food .bc-dining button{padding:8px 7px}}\n";
    field.appendChild(style);
    root.querySelector(".bcl-controls").after(field);
    var flags = [];
    function set(keys) {
      flags = [];
      options.forEach(function(k) {
        if (keys.indexOf(k) < 0 || (DINING_MEALS.indexOf(k) >= 0 && flags.length)) return;
        flags.push(k);
      });
      field.querySelectorAll("button").forEach(function(btn) {
        btn.setAttribute("aria-pressed", flags.indexOf(btn.dataset.option) >= 0 ? "true" : "false");
      });
    }
    field.addEventListener("click", function(e) {
      var btn = e.target.closest("button[data-option]");
      if (!btn) return;
      var k = btn.dataset.option, meal = DINING_MEALS.indexOf(k) >= 0;
      var next = flags.filter(function(f) {return meal ? DINING_MEALS.indexOf(f) < 0 : f !== k;});
      if (flags.indexOf(k) < 0) next.push(k);
      set(next);
      update(true);
    });
    return {
      read:function(){set((new URLSearchParams(location.search).get("dining") || "").split(","));},
      url:function(path) {
        var url = new URL(path, "https://www.bouldercreeklocal.com");
        if (flags.length) url.searchParams.set("dining",flags.join(","));
        else url.searchParams.delete("dining");
        return url.pathname + url.search + url.hash;
      },
      reset:function(){set([]);},
      matches:function(l){return foodMatches(l,flags);},
      active:function(){return flags.length > 0;}
    };
  }

  function listingCard(l, opts) {
    var h = '<div class="bcl-dir-card">';
    var tile = l.tile
      ? '<img class="bcl-dir-tile" src="' + REPO + "/brand/listings/" + esc(l.tile) + '" alt="" loading="lazy">'
      : '<div class="bcl-dir-mono" aria-hidden="true">' + esc((l.name || "?").charAt(0)) + "</div>";
    h += '<div class="bcl-dir-head">' + tile + '<div><div class="bcl-dir-name">' + esc(l.name) + "</div>";
    if (l.subcategory) h += '<div class="bcl-dir-sub">' + esc(l.subcategory) + "</div>";
    var badge = listingBadge(l);
    if (badge) {
      h += '<div class="bcl-dir-badge' + (badgeIsBoulderCreek(l) ? " is-bc" : "") + '">' + esc(badge) + "</div>";
    }
    h += "</div></div>";
    var dining = opts && opts.food && l.dining;
    if (dining) h += foodActions(l);
    if (l.description) h += '<div class="bcl-dir-desc">' + esc(l.description) + "</div>";
    if (l.address) h += '<div class="bcl-dir-meta">' + esc(l.address) + "</div>";
    else if (l.service_area) h += '<div class="bcl-dir-meta">Serves: ' + esc(l.service_area) + "</div>";
    /* Home-based trades do not publish residential addresses; the label explains the missing address. */
    if (l.no_storefront) h += '<div class="bcl-dir-meta">Service based, no public storefront. Contact them directly.</div>';
    /* The badge says where they are; this says they will come to you. */
    if (showsServesBoulderCreek(l)) h += '<div class="bcl-dir-serves">Serves Boulder Creek</div>';
    if (l.hours_text) h += '<div class="bcl-dir-meta">' + esc(fmtHours(String(hoursWindow(l).display).replace(/\s*\(?confirm with the business\)?\.?/gi, ""))) + "</div>";
    var links = [];
    /* Our own write-up leads the row: it is the reason the directory is more
       useful than a search result, and the external Website link is nofollow in
       the server-rendered fallback, so this is the only followed link there.
       Keep in step with the same link in build_static_listings.py. */
    if (l.article && !(dining && dining.menu && dining.menu.href === l.article + "#bcl-menu")) links.push('<a href="' + esc(l.article) + '" aria-label="Read our write-up about ' + esc(l.name) + '">Read our write-up</a>');
    if (l.phone) links.push('<a href="tel:' + esc(String(l.phone).replace(/[^0-9+]/g, "")) + '" aria-label="Call ' + esc(l.name) + ' at ' + esc(l.phone) + '">' + esc(fmtPhone(l.phone)) + "</a>");
    var dir = directionsUrl(l);
    if (dir) links.push('<a href="' + esc(dir) + '" target="_blank" rel="noopener" aria-label="Directions to ' + esc(l.name) + '">Directions</a>');
    if (l.website && !(dining && dining.menu && dining.menu.href === l.website)) links.push('<a href="' + esc(l.website) + '" target="_blank" rel="noopener" aria-label="Website for ' + esc(l.name) + '">Website</a>');
    /* Optional verified official records; keep the business website link. */
    if (Array.isArray(l.license_links)) l.license_links.forEach(function (record) {
      if (!record || typeof record.url !== "string" ||
          !/^https:\/\/www\.cslb\.ca\.gov\/OnlineServices\/CheckLicenseII\/LicenseDetail\.aspx\?LicNum=\d{5,8}$/.test(record.url)) return;
      links.push('<a href="' + esc(record.url) + '" target="_blank" rel="noopener" aria-label="Official ' + esc(record.label || "CSLB record") + ' for ' + esc(l.name) + '">' + esc(record.label || "CSLB record") + "</a>");
    });
    if (links.length) h += '<div class="bcl-dir-links">' + links.join(" · ") + "</div>";
    var answer = l.ask_local;
    if (answer && /^[a-z0-9-]+$/.test(answer.slug || "") && answer.question) {
      h += '<div class="bcl-dir-answer"><a href="/ask-a-local/' + answer.slug + '">' + esc(answer.question) + '</a></div>';
    }
    /* Collected on 51 listings and checked weekly against CSLB, but never
       shown until now. It is the strongest trust signal the directory holds. */
    if (l.license) h += '<div class="bcl-dir-licence">' + esc(l.license) + "</div>";
    /* Only worth flagging while the reader is filtering by open hours: it
       explains why a listing survived a filter it could not be tested against. */
    if (opts && opts.openNow && listingOpenState(l, opts.now) === "unknown") {
      h += '<div class="bcl-dir-flag">Hours not auto-checked</div>';
    }
    var verified = monthYear(l.verified_at);
    if (verified) h += '<div class="bcl-dir-verified">Last verified ' + esc(verified) + "</div>";
    var listingUrl = opts && opts.food ? "/food?q=" + encodeURIComponent(l.name || "") : l.article || ("/directory?q=" + encodeURIComponent(l.name || ""));
    h += '<div class="bcl-actionrow"><a href="' + esc(correctionHref(l.name, listingUrl)) + '" aria-label="Report a correction for ' + esc(l.name) + '">Fix this</a></div>';
    return h + "</div>";
  }

  function buildDirectoryHTML(rows, opts) {
    opts = opts || {};
    var byCat = {};
    rows.forEach(function (l) { (byCat[l.category] = byCat[l.category] || []).push(l); });
    var cats = orderedCategoryNames(Object.keys(byCat));
    if (opts.localFirst) {
      var inTown = function (cat) { return byCat[cat].some(badgeIsBoulderCreek); };
      cats.sort(function (a, b) { return Number(inTown(b)) - Number(inTown(a)); });
    }
    if (opts.food && cats.indexOf("Restaurant") > 0) {
      cats.splice(cats.indexOf("Restaurant"),1);
      cats.unshift("Restaurant");
    }
    var lastGroup = null, out = "";
    /* A preview limit applies to the ordered result set, not independently to
       each category. That keeps every source record reachable through Load
       more without turning a 24-card preview into nine 24-card category caps. */
    var remaining = opts.limit > 0 ? opts.limit : Infinity;
    cats.forEach(function (c) {
      if (!remaining) return;
      // A preview deliberately has no per-category nearby cap. Legacy callers
      // without a limit retain the established browse cap.
      var catCap = opts.limit > 0 ? 0 : (CAP_EXEMPT.indexOf(c) >= 0 ? 0 : (opts.cap || 0));
      var a = arrangeListings(byCat[c], catCap);
      var local = a.local.slice(0, remaining);
      remaining -= local.length;
      var nearby = a.nearby.slice(0, remaining);
      remaining -= nearby.length;
      var shown = local.length + nearby.length;
      if (!shown) return;
      var g = groupLabelOf(c);
      if (g && g !== lastGroup) { out += '<div class="bcl-group-head">' + esc(g) + "</div>"; lastGroup = g; }
      function cards(rows) {
        return rows.map(function (l) { return listingCard(l, opts); }).join("");
      }
      /* a category named like its group ("Food and Drink" under "Food & Drink") repeats the heading above it */
      var same = g && String(g).toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ") === String(c).toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ");
      out += '<div class="bcl-cat-head' + (same ? " bcl-cat-same" : "") + '"><h3>' + esc(c) + "</h3><span>" + shown + "</span></div>";
      if (local.length) {
        out += '<div class="bcl-dir-grid">' + cards(local) + "</div>";
      }
      if (nearby.length) {
        if (local.length) out += '<div class="bcl-tier-divider">Also serving the area</div>';
        out += '<div class="bcl-dir-grid">' + cards(nearby) + "</div>";
      }
    });
    return out;
  }
  /* The flat dropdown is alphabetical; on-page sections retain resident-first grouping via orderedCategoryNames. */
  function buildCategoryOptions(present) {
    return present.slice().sort(function (a, b) { return String(a).localeCompare(String(b)); })
      .map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("");
  }

  /* Chips carry the nine GROUPS, not the 36 categories. Thirty-seven chips in a
     bar that is supposed to stay on screen just moves the scanning problem into
     a smaller box; nine fit in a row or two and match the group headings the
     page already prints. The dropdown still offers every category, so the pair
     is coarse filter plus precision filter rather than two of the same thing.

     Counts are FACETED: they reflect the search box and the two checkboxes but
     not the group itself, so a zero means "nothing here matches what you have
     already asked for". A zero chip is disabled so no click can produce an
     empty page, except the active one, which must stay clickable to get out. */
  function groupBucketOf(cat) { return groupLabelOf(cat) || "Other"; }

  function orderedGroupNames(present) {
    var known = CAT_GROUPS.map(function (g) { return g[0]; })
      .filter(function (g) { return present.indexOf(g) >= 0; });
    var unknown = present.filter(function (g) { return known.indexOf(g) < 0; }).sort();
    return known.concat(unknown);
  }

  function buildGroupChips(present, counts, active, total) {
    counts = counts || {};
    var allOn = !active;
    var out = '<button type="button" class="bcl-chip' + (allOn ? " is-on" : "") +
      '" data-group="" aria-pressed="' + (allOn ? "true" : "false") + '">All<b>' + total + "</b></button>";
    orderedGroupNames(present).forEach(function (g) {
      var n = counts[g] || 0;
      var on = g === active;
      out += '<button type="button" class="bcl-chip' + (on ? " is-on" : "") +
        '" data-group="' + esc(g) + '" aria-pressed="' + (on ? "true" : "false") + '"' +
        (n || on ? "" : " disabled") + ">" + esc(g) + "<b>" + n + "</b></button>";
    });
    return out;
  }

  function addSearchJump(input, label, id) {
    var intro = document.querySelector("main .bcl-hero-lede");
    if (!intro || document.getElementById(id + "-link")) return;
    input.id = id;
    var link = document.createElement("a");
    link.id = id + "-link";
    link.className = "bcl-btn";
    link.href = "#" + id;
    link.textContent = label;
    link.addEventListener("click", function () { input.focus(); });
    intro.insertAdjacentElement("afterend", link);
  }

  function listingWords(text) {
    return String(text || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").trim().replace(/\s+/g, " ");
  }

  // Only route direct lookups. Preserve normal results for broader questions.
  function powerLookup(q) {
    var key = listingWords(q).replace(/\bpg\s*(?:&|and)?\s*e\b/g, "pge");
    return /^(?:pge|(?:pge )?(?:power|power out|no power|blackout|psps|(?:power |electric |electricity )?outages?(?: map| status)?))(?: 95006| boulder creek)?$/.test(key);
  }

  function listingMatch(l, q, directory) {
    var detail = listingWords([l.name, l.subcategory, l.description].join(" "));
    if (!directory) return detail.indexOf(q) >= 0;
    if (powerLookup(q) && l.name === "Pacific Gas and Electric Company") return true;
    var service = listingWords(l.subcategory);
    if (q === "tow") return /\btow(?:ing|s|ed)?\b/.test(detail);
    if (/^electricians?$/.test(q)) return /\belectrical\b/.test(service);
    if (/^veterinarians?$/.test(q)) return /\bveterinary\b/.test(service);
    if (/^roofers?$/.test(q)) return /\broofing\b/.test(service);
    if (q === "childcare") return /\b(?:child ?care|day ?care)\b/.test(service) && l.category === "Education & Childcare";
    if (/^[+\d(). \-]+$/.test(q)) {
      var digits = q.replace(/\D/g, "");
      var phone = String(l.phone || "").replace(/\D/g, "");
      if (digits.length >= 7 && (phone === digits || (digits.length === 7 &&
          phone.slice(-7) === digits) || (digits.length === 11 && digits[0] === "1" &&
          digits.slice(1) === phone))) return true;
    }
    return detail.indexOf(q) >= 0 || listingWords(l.address).indexOf(q) >= 0 ||
      listingWords(l.category) === q;
  }

  /* Keep the native question when a cached directory feed predates the link.
     Match both the listing and its website. Never copy contact details or HTML. */
  function nativeDirectoryAnswers(root) {
    var answers = new Map();
    if (!root.querySelectorAll) return answers;
    root.querySelectorAll('.bcl-sr-fallback li a[href^="/ask-a-local/"]').forEach(function (link) {
      var row = link.closest("li");
      var site = row && row.querySelector("strong a[href]");
      var match = /^\/ask-a-local\/([a-z0-9-]+)$/.exec(link.getAttribute("href"));
      var question = link.textContent.trim();
      if (site && match && question) {
        answers.set(site.textContent.trim(), { website: site.getAttribute("href"), slug: match[1], question: question });
      }
    });
    return answers;
  }

  function initListings(root, dataFile, label, opts) {
    var questions = dataFile === "directory.json" && nativeDirectoryAnswers(root);
    opts = opts || {};
    root.innerHTML = '<div class="bcl-count">Loading ' + esc(label) + "…</div>";
    fetchJSON(REPO + "/data/" + dataFile).then(function (data) {
      var all = data.listings || [];
      if (questions && questions.size) {
        all = all.map(function (row) {
          var answer = questions.get(row.name);
          if (row.ask_local || !answer || answer.website !== row.website) return row;
          return Object.assign({}, row, { ask_local: { slug: answer.slug, question: answer.question } });
        });
      }
      var cats = [];
      all.forEach(function (l) { if (cats.indexOf(l.category) < 0) cats.push(l.category); });

      root.innerHTML =
        '<div class="bcl-controls">' +
        '<input type="search" placeholder="Search by name or service" aria-label="Search listings">' +
        '<select aria-label="Jump to category"><option value="">All categories</option>' +
        buildCategoryOptions(cats) +
        "</select>" +
        '<label class="bcl-checklabel"><input type="checkbox" class="bcl-open-now"> <span class="bcl-open-label">Open now</span></label>' +
        '<label class="bcl-checklabel"><input type="checkbox" class="bcl-bc-only"> In Boulder Creek</label>' +
        '<button type="button" class="bcl-filter-reset">Reset filters</button>' +
        "</div>" +
        (opts.chips ? '<div class="bcl-chips" role="group" aria-label="Filter by category"></div>' : "") +
        '<div class="bcl-count" aria-live="polite"></div><div class="bcl-active-filters" role="group" aria-label="Filters in effect"></div><div class="bcl-list" id="bcl-' + esc(label.replace(/[^a-z0-9]+/gi, "-")) + '-list"></div>' +
        (opts.batchSize ? '<div class="bcl-load-more" hidden><button type="button" aria-controls="bcl-' + esc(label.replace(/[^a-z0-9]+/gi, "-")) + '-list"></button></div>' : "") +
        '<div class="bcl-note">Something wrong or missing? <a href="/contact">Send an update</a>.</div>';

      var input = root.querySelector("input");
      if (root.id === "bcl-directory") {
        addSearchJump(input, "Search listings", "bcl-search-directory");
        // Search inputs also match :focus-visible on clicks. Wait for native Tab navigation.
        document.addEventListener("keydown", function (event) {
          if (event.key !== "Tab") return;
          var lastY;
          var frames = 0;
          window.requestAnimationFrame(function reveal() {
            if (event.defaultPrevented || document.activeElement !== input || ++frames > 35) return;
            // Native focus scrolling can span several frames. Never interrupt it.
            if (window.scrollY !== lastY) {
              lastY = window.scrollY;
              window.requestAnimationFrame(reveal);
              return;
            }
            var box = input.getBoundingClientRect();
            // Leave fully offscreen jumps to the browser. Allow room for the focus ring.
            if (box.bottom <= 0 || box.top >= window.innerHeight) return;
            var gap = 8;
            var bottom = window.innerHeight - gap;
            var delta = box.top < gap ? Math.floor(box.top - gap) : Math.ceil(box.bottom - bottom);
            if (box.top < gap || box.bottom > bottom) {
              window.scrollBy({ top: delta, behavior: "instant" });
            }
          });
        });
      }
      var select = root.querySelector("select");
      var chips = root.querySelector(".bcl-chips");
      /* Sticky cannot work inside the .bcl-tool wrapper's overflow:hidden, so
         the wrapper is opted out here rather than site-wide. See the CSS. */
      if (chips && chips.closest) {
        var toolBox = chips.closest(".bcl-tool");
        /* Sticky needs the wrapper opened on desktop, but that same opening
           lets the mobile swipe rail extend the document. Keep the state in
           sync with the breakpoint, including after a reader resizes. */
        function syncStickyContainment() {
          if (!toolBox) return;
          var compact = window.matchMedia && window.matchMedia("(max-width:640px)").matches;
          if (compact) toolBox.classList.remove("bcl-has-sticky");
          else toolBox.classList.add("bcl-has-sticky");
        }
        syncStickyContainment();
        window.addEventListener("resize", syncStickyContainment);
      }
      var groupNames = [];
      cats.forEach(function (c) {
        var g = groupBucketOf(c);
        if (groupNames.indexOf(g) < 0) groupNames.push(g);
      });
      var activeGroup = "";
      var openBox = root.querySelector(".bcl-open-now");
      var bcBox = root.querySelector(".bcl-bc-only");
      var count = root.querySelector(".bcl-count");
      var list = root.querySelector(".bcl-list");
      var batchSize = Math.max(0, parseInt(opts.batchSize, 10) || 0);
      var visibleLimit = batchSize;
      var moreWrap = root.querySelector(".bcl-load-more");
      var moreBtn = moreWrap && moreWrap.querySelector("button");
      /* Search hits and shared filtered views use the same small URL state.
         Unknown categories safely fall back to All categories. */
      var dining = dataFile === "food.json" && all.some(function(l){return l.dining;}) ? diningControls(root, render) : null;
      function applyUrlState() {
        if (dining) dining.read();
        var state = listingFilterState(location.search);
        input.value = state.q;
        select.value = state.category;
        activeGroup = "";
        if (select.value !== state.category) {
          select.value = "";
          if (groupNames.indexOf(state.category) >= 0) activeGroup = state.category;
        }
        openBox.checked = state.open;
        bcBox.checked = state.local;
        syncMountedShareLinks();
      }

      /* Only published names and structured filters belong in URLs. */
      function publicName(listings, query, allowPartial) {
        var term = listingWords(query);
        if (!term) return "";
        var matches = listings.filter(function (item) {
          return item.name && listingWords(item.name).indexOf(term) >= 0;
        });
        var exact = matches.find(function (item) { return listingWords(item.name) === term; });
        if (exact) return exact.name;
        return allowPartial && term.length >= 3 && matches.length === 1 ? matches[0].name : "";
      }
      var foodListings;
      function syncUrlState() {
        if (!window.history || !window.history.replaceState) return;
        var next = listingFilterUrl({
          q: publicName(all, input.value, false),
          category: select.value || activeGroup || "",
          open: !!openBox.checked,
          local: !!bcBox.checked
        }, location);
        if (dining) next = dining.url(next);
        if (next !== location.pathname + location.search + location.hash) {
          window.history.replaceState(window.history.state, "", next);
        }
        syncMountedShareLinks();
      }

      applyUrlState();

      function render(updateUrl) {
        var q = listingWords(input.value);
        var cat = select.value;
        var now = new Date();
        var holiday = openNowHoliday(now);
        var hideOpen = !!(holiday && holiday.hide);
        var openLabel = holiday ? "Within posted hours" : "Open now";
        root.querySelector(".bcl-open-label").textContent = openLabel;
        openBox.parentNode.style.display = hideOpen ? "none" : "";
        if (hideOpen) openBox.checked = false;
        note.textContent = holiday ? holiday.note : "";
        var openNow = !!openBox.checked;
        var bcOnly = !!bcBox.checked;
        if (updateUrl) syncUrlState();
        /* Everything except the category, so the chip counts and the list are
           filtered by one predicate and cannot drift apart. */
        var base = all.filter(function (l) {
          /* Same predicate the badge uses, so the filter can never disagree
             with what the card says. Physically here, not "serves here". */
          if (dining && !dining.matches(l)) return false;
          if (bcOnly && !badgeIsBoulderCreek(l)) return false;
          /* "unknown" survives on purpose: an unparseable hours line is not
             evidence that the place is shut. */
          if (openNow && listingOpenState(l, now) !== "open") return false;
          if (!q) return true;
          return listingMatch(l, q, dataFile === "directory.json");
        });
        /* A chosen category is the narrower fact, so it wins over the group and
           the group chip only lights up to show where you are. */
        var rows = base;
        if (cat) rows = base.filter(function (l) { return l.category === cat; });
        else if (activeGroup) rows = base.filter(function (l) { return groupBucketOf(l.category) === activeGroup; });
        if (chips) {
          var counts = {};
          base.forEach(function (l) {
            var g = groupBucketOf(l.category);
            counts[g] = (counts[g] || 0) + 1;
          });
          chips.innerHTML = buildGroupChips(groupNames, counts, cat ? groupBucketOf(cat) : activeGroup, base.length);
        }
        var shown = batchSize ? Math.min(visibleLimit, rows.length) : rows.length;
        count.textContent = batchSize ? "Showing " + shown + " of " + rows.length + " matching · " + all.length + " listings" + updatedSuffix(data.updated) :
          rows.length + " of " + all.length + " listings" + updatedSuffix(data.updated);
        reportSearch(q, rows.length);
        var activeBox = root.querySelector(".bcl-active-filters");
        if (activeBox) activeBox.innerHTML = activeFilterTagsHTML({ q: (input.value || "").trim(), category: cat, group: cat ? "" : activeGroup, open: openNow, openLabel: openLabel, local: bcOnly });
        if (!rows.length) {
          var foodLink = root.id === "bcl-directory" && q.trim()
            ? ' <a class="bcl-food-fallback" href="/food">Search Food &amp; Drink</a>.'
            : '';
          list.innerHTML = '<div class="bcl-unavailable">No listings match these filters.' + (dining && dining.active() ? ' Try removing an option or resetting the filters.' : '') + foodLink + ' <a href="/contact">Suggest a listing</a>.</div>';
          if (foodLink) {
            var fallback = list.querySelector(".bcl-food-fallback");
            if (!foodListings) foodListings = fetchJSON(REPO + "/data/food.json");
            foodListings.then(function (data) {
              if (!fallback.isConnected) return;
              var name = publicName(data.listings || [], q, true);
              if (name) fallback.href = "/food?q=" + encodeURIComponent(name);
            }).catch(function () { /* keep the unfiltered Food link */ });
          }
          if (moreWrap) moreWrap.hidden = true;
          return;
        }
        list.innerHTML = buildDirectoryHTML(rows, { localFirst: dataFile === "directory.json", food: dataFile === "food.json", cap: q ? 0 : 6, limit: batchSize ? visibleLimit : 0, openNow: openNow, now: now });
        if (moreWrap) {
          var left = rows.length - shown;
          moreWrap.hidden = left <= 0;
          if (left > 0) moreBtn.textContent = "Load " + Math.min(batchSize, left) + " more";
        }
        if (openNow) {
          note.textContent = holiday
            ? "This filter uses regular posted hours in Pacific time. Holiday hours may differ. Call before you go."
            : "Open now uses posted hours in Pacific time. Only listings with readable hours showing open are included. Turn it off to see places with unknown or conditional hours, and confirm with the business before visiting.";
        }
      }
      var note = document.createElement("div");
      note.className = "bcl-count bcl-open-note";
      count.parentNode.insertBefore(note, count.nextSibling);

      /* The box filters as you type, so there is no submit to hang a "someone
         searched" event on. Wait for the typing to settle, then report the
         query once. Without the settle, "hardware" bills as eight searches and
         seven of them are zero-result noise that would poison the zero-result
         list the whole measurement is for. */
      var searchTimer = null, lastReported = "";
      function reportSearch(q, hits) {
        var term = trackText(q, 100);
        if (searchTimer) clearTimeout(searchTimer);
        if (term.length < 2) { lastReported = ""; return; }
        if (term === lastReported) return;
        searchTimer = setTimeout(function () {
          lastReported = term;
          track("directory_search", { list: label, results: hits });
          if (!hits) track("directory_zero_results", { list: label });
        }, 900);
      }

      /* Phone, directions and website are the only things a reader can DO with
         a listing, so they are what "the directory worked" looks like. */
      list.addEventListener("click", function (ev) {
        var a = ev.target && ev.target.closest ? ev.target.closest(".bcl-dir-card .bcl-dir-links a") : null;
        if (!a) return;
        var href = a.getAttribute("href") || "";
        var kind = href.indexOf("tel:") === 0 ? "phone"
          : href.indexOf("google.com/maps") > -1 ? "directions"
          : /^https?:\/\//i.test(href) && !/^https?:\/\/(www\.)?bouldercreeklocal\.com\//i.test(href) ? "website" : "";
        if (kind) track("directory_result_click", { list: label, action: kind });
      });
      /* Filter as you type, but coalesce the keystrokes: each render rebuilds
         every visible card, and on the directory that is up to 317 of them. */
      var typing = null;
      input.addEventListener("input", function () {
        if (batchSize) visibleLimit = batchSize;
        if (typing) clearTimeout(typing);
        typing = setTimeout(function () { render(true); }, 120);
      });
      /* Picking a category from the dropdown supersedes the broader group
         filter, rather than intersecting with it and silently returning
         nothing when the two disagree. */
      select.addEventListener("change", function () { activeGroup = ""; if (batchSize) visibleLimit = batchSize; render(true); });
      var activeBoxEl = root.querySelector(".bcl-active-filters");
      if (activeBoxEl) activeBoxEl.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest("[data-clear]") : null;
        if (!btn) return;
        var k = btn.getAttribute("data-clear");
        if (k === "q" || k === "all") input.value = "";
        if (k === "category" || k === "all") select.value = "";
        if (k === "group" || k === "category" || k === "all") activeGroup = "";
        if (k === "open" || k === "all") openBox.checked = false;
        if (k === "local" || k === "all") bcBox.checked = false;
        if (dining && k === "all") dining.reset();
        if (batchSize) visibleLimit = batchSize;
        render(true);
        input.focus();
      });
      openBox.addEventListener("change", function () { if (batchSize) visibleLimit = batchSize; render(true); });
      bcBox.addEventListener("change", function () { if (batchSize) visibleLimit = batchSize; render(true); });
      root.querySelector(".bcl-filter-reset").addEventListener("click", function () {
        if (typing) clearTimeout(typing);
        input.value = "";
        select.value = "";
        activeGroup = "";
        openBox.checked = false;
        bcBox.checked = false;
        visibleLimit = batchSize;
        if (dining) dining.reset();
        render(true);
        input.focus();
      });
      if (chips) {
        /* Delegated, because render() replaces the whole chip row. */
        chips.addEventListener("click", function (ev) {
          var btn = ev.target && ev.target.closest ? ev.target.closest(".bcl-chip") : null;
          if (!btn || btn.disabled) return;
          activeGroup = btn.getAttribute("data-group") || "";
          select.value = "";
          if (batchSize) visibleLimit = batchSize;
          render(true);
          /* Re-rendering destroyed the button that had focus. */
          var again = chips.querySelector('.bcl-chip[data-group="' + activeGroup + '"]');
          if (again && again.focus) again.focus();
          /* Filtering from halfway down the page leaves the reader looking at
             the middle of a list that just changed under them. */
          if (root.getBoundingClientRect && root.scrollIntoView && root.getBoundingClientRect().top < 0) {
            root.scrollIntoView();
          }
        });
      }
      if (moreBtn) {
        moreBtn.addEventListener("click", function () {
          visibleLimit += batchSize;
          render();
          if (!moreWrap.hidden) moreBtn.focus();
          else { count.setAttribute("tabindex", "-1"); count.focus(); }
        });
      }
      window.addEventListener("popstate", function () {
        applyUrlState();
        visibleLimit = batchSize;
        render(false);
      });
      render(false);
      onToolReturn(root, function () { render(false); });
      /* A search hit or a shared filter link lands here with ?q= or ?category=.
         On a phone the matching card sat two screens below the page hero with
         nothing above it to show the search had worked. Bring the result count
         to the top once, only when the visitor has not scrolled or followed an
         in-page anchor. */
      (function () {
        var st = listingFilterState(location.search);
        if (!(st.q || st.category || st.open || st.local || (dining && dining.active()))) return;
        if (location.hash || !count.getBoundingClientRect || !window.scrollTo) return;
        if ((window.pageYOffset || 0) > 40) return;
        var top = count.getBoundingClientRect().top + (window.pageYOffset || 0) - 16;
        if (top > 0) window.scrollTo(0, top);
      })();
    }).catch(function () {
      unavailable(root, "The " + label + " list", 'You can still <a href="/contact">send an update</a>.');
    });
  }

  /* ---------- jobs ---------- */

  /* An explicit closing day remains active through that Pacific day. Missing,
     invalid and open-ended dates never imply closure. Mirrors jobs/deadlines.py. */
  function jobDeadlineDay(value) {
    var raw = String(value || "").trim(), m, y, mo, d;
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?=$|[T\s])/.exec(raw);
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else {
      m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?=$|\s)/.exec(raw);
      if (m) { y = +m[3]; if (y < 100) y += 2000; mo = +m[1]; d = +m[2]; }
      else {
        m = /^(?:[A-Za-z]+,\s*)?([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})(?=$|\s)/.exec(raw);
        if (!m) return null;
        mo = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].indexOf(m[1].toLowerCase()) + 1;
        y = +m[3]; d = +m[2];
      }
    }
    return validLocalDate(y, mo, d) ? y + "-" + pad2(mo) + "-" + pad2(d) : null;
  }

  function jobIsExpired(job, todayOpt) {
    var at = jobCutoff(job && job.application_deadline);
    if (at && (todayOpt == null || isDateLike(todayOpt))) {
      return (todayOpt == null ? Date.now() : todayOpt.getTime()) >= at.getTime();
    }
    var closingDay = jobDeadlineDay(job && job.application_deadline);
    return !!closingDay && closingDay < eventTodayKey(todayOpt);
  }

  function jobTab(job) {
    return job && job.geography_tier === "remote" && job.local_employer_verified !== true ? "remote" : "local";
  }

  function jobSalaryText(job) {
    if (!job.salary_disclosed) return "Pay not listed";
    var text = job.salary_text || "";
    var annual = /^(\d{4,7})\s*-\s*(\d{4,7}) Annually$/i.exec(text);
    if (annual && job.salary_period === "year") return "$" + Number(annual[1]).toLocaleString("en-US") + " to $" + Number(annual[2]).toLocaleString("en-US") + " annually";
    // Explicit reviewed units stay visible without annualizing or discarding qualifiers.
    if (job.salary_period === "teaching_unit_semester" &&
        (!/teaching unit/i.test(text) || !/semester/i.test(text))) {
      return text + " (per teaching unit per semester)";
    }
    if (job.salary_period === "season" && !/season/i.test(text)) {
      return text + " (per season)";
    }
    return text;
  }

  /* Pay bands compare an hourly equivalent, because the feed mixes hourly,
     monthly, and annual rates in one list. Full-time conversions only: 2,080
     hours a year, 173.33 a month. Anything posted by the day, or with no
     period at all, has no honest hourly equivalent, so it sits outside the
     bands rather than being guessed into one. The bottom of a posted range is
     used, so a band means "starts at or above this rate", and the control says
     so on the page. */
  var HOURS_PER_PERIOD = { hour: 1, hourly: 1, month: 173.33, monthly: 173.33, year: 2080, annual: 2080, yearly: 2080 };
  var PAY_BANDS = [20, 25, 30];

  function jobHourlyEquivalent(job) {
    if (!job || !job.salary_disclosed) return null;
    var per = HOURS_PER_PERIOD[String(job.salary_period || "").toLowerCase()];
    if (!per) return null;
    var floor = job.salary_min != null ? job.salary_min : job.salary_max;
    floor = Number(floor);
    if (!isFinite(floor) || floor <= 0) return null;
    return floor / per;
  }

  /* posted_at is the employer's own date and is missing from some sources, so
     the fallback to our first_seen_at is stated in the control's label instead
     of being hidden inside it. */
  function jobDateKey(job) {
    return (job && (job.posted_at || job.first_seen_at)) || "";
  }

  function jobPostedWithin(job, days, today) {
    var age = dayAge(jobDateKey(job), today);
    return age != null && age < days;
  }

  /* Job rows with old or missing posting dates may be continuous recruitments. Past the cutoff, show an open-ended label instead of a misleading date. */
  var JOB_DATE_MAX_AGE_DAYS = 180;

  function jobPostedLine(job, today) {
    if (!job) return "Ongoing recruitment";
    var age = dayAge(job.posted_at, today);
    if (age != null && age <= JOB_DATE_MAX_AGE_DAYS) return "Posted " + job.posted_at;
    if (jobDeadlineText(job.application_deadline, today)) return "Posting date not provided";
    return "Ongoing recruitment";
  }

  function jobEmployers(rows) {
    var seen = {}, out = [];
    (rows || []).forEach(function (j) {
      var name = jobEmployerName(j);
      if (name && !seen[name]) { seen[name] = 1; out.push(name); }
    });
    return out.sort(function (a, b) { return String(a).localeCompare(String(b)); });
  }

  /* County postings arrive under department names, which produced ten filter
     options for one employer. The exact source value is reliable enough to
     normalize the employer while retaining the department on the card. */
  function jobEmployerName(job) {
    return job && job.source === "County of Santa Cruz" ? "County of Santa Cruz" : String((job && job.employer_name) || "");
  }

  function jobDepartmentName(job) {
    if (!job || job.source !== "County of Santa Cruz") return "";
    var name = String(job.employer_name || "");
    return /^(?:County-wide|County of Santa Cruz)$/i.test(name) ? "" : name;
  }

  function jobSortKey(job) {
    return {
      verified: job.verification_status === "verified" ? 0 : 1,
      posted: job.posted_at || "",
      title: String(job.title || "")
    };
  }

  function jobCompare(a, b) {
    var ka = jobSortKey(a), kb = jobSortKey(b);
    if (ka.verified !== kb.verified) return ka.verified - kb.verified;
    /* newest posted_at first; empty dates sort last regardless of direction */
    var ap = ka.posted, bp = kb.posted;
    if (!ap && bp) return 1;
    if (ap && !bp) return -1;
    if (ap !== bp) return ap > bp ? -1 : 1;
    return ka.title.localeCompare(kb.title);
  }

  function filterJobs(rows, opts) {
    opts = opts || {};
    var tab = opts.tab || "local";
    var q = (opts.q || "").toLowerCase();
    var rows2 = rows.filter(function (j) {
      if (jobIsExpired(j, opts.today)) return false;
      if (jobTab(j) !== tab) return false;
      if (tab === "local" && j.geography_tier === "extended" && !opts.includeExtended) return false;
      if (opts.area === "slv" && ["Boulder Creek", "Brookdale", "Ben Lomond", "Felton", "Mount Hermon", "Boulder Creek and Felton", "Lompico", "Zayante", "San Lorenzo Valley"].indexOf(j.city) < 0) return false;
      var schedule = String(j.employment_type || "").toLowerCase().replace(/-/g, " ").replace(/full\s+(?:and|&)\s+part\s+time/g, "full time, part time");
      if (/\bextra[ -]help\b/i.test(j.title || "")) schedule += ", temporary";
      if (opts.employmentType && schedule.indexOf(opts.employmentType) < 0) return false;
      if (opts.category && j.category !== opts.category) return false;
      if (opts.employer && jobEmployerName(j) !== opts.employer) return false;
      if (opts.payListedOnly && !j.salary_disclosed) return false;
      if (opts.minHourly) {
        var hourly = jobHourlyEquivalent(j);
        if (hourly == null || hourly < opts.minHourly) return false;
      }
      if (opts.postedWithinDays && !jobPostedWithin(opts.employerDateOnly ? { posted_at: j.posted_at } : j, opts.postedWithinDays, opts.today)) return false;
      if (q) {
        var hay = ((j.title || "") + " " + jobEmployerName(j) + " " + (j.employer_name || "") + " " + (j.city || "")).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    return rows2.sort(jobCompare);
  }

  var JOB_VALLEY_TOWNS = ["Boulder Creek", "Brookdale", "Ben Lomond", "Felton", "Mount Hermon", "Boulder Creek and Felton"];

  function jobAreaLabel(job) {
    if (job && job.work_mode === "remote") return "Remote within California";
    if (job && job.geography_tier === "remote") return "Remote";
    if (job && job.geography_tier === "extended") return "Extended commute";
    return job && JOB_VALLEY_TOWNS.indexOf(job.city) >= 0 ? "Valley" : "Nearby";
  }

  function jobCard(job, today) {
    var h = '<div class="bcl-job-card">';
    var employer = jobEmployerName(job), department = jobDepartmentName(job);
    h += '<div class="bcl-name"><a href="' + esc(job.canonical_url) + '" target="_blank" rel="noopener" aria-label="Open the source posting for ' + esc(job.title) + ' at ' + esc(employer) + '">' + esc(job.title) + "</a></div>";
    var tier = jobAreaLabel(job);
    h += '<div class="bcl-sub">' + esc(employer) + (department ? " · " + esc(department) : "") + (job.city && job.work_mode !== "remote" ? " · " + esc(job.city) : "") + " · " + esc(tier) + (job.work_mode === "remote" ? " · Remote with local employer" : job.work_mode === "hybrid" ? " · Hybrid" : "") + "</div>";
    if (job.commute_minutes && job.geography_tier !== "remote" && job.work_mode !== "remote") h += '<div class="bcl-meta">Estimated drive: ~' + esc(String(job.commute_minutes)) + " min; traffic and conditions vary</div>";
    if (job.field_reviewed_at) h += '<div class="bcl-meta">Job details checked ' + esc(job.field_reviewed_at) + "</div>";
    if (job.employment_type) h += '<div class="bcl-meta">' + esc(job.employment_type) + "</div>";
    h += '<div class="bcl-meta">' + esc(jobSalaryText(job)) + "</div>";
    h += '<div class="bcl-meta">' + esc(jobPostedLine(job, today)) + "</div>";
    var deadline = jobDeadlineText(job.application_deadline, today);
    if (deadline) h += '<div class="bcl-meta">' + esc(deadline) + "</div>";
    if (/\(reviewed (?:employer posting|recruitment)\)$/.test(job.source || "") && job.description_summary) {
      h += '<p class="bcl-job-notes">' + esc(job.description_summary) + "</p>";
    }
    h += '<div class="bcl-verified">SOURCE: ' + esc(job.source || "") + " · VERIFIED " + esc(job.last_verified_at || "") + "</div>";
    h += '<div class="bcl-actionrow"><a href="' + esc(job.canonical_url) + '" target="_blank" rel="noopener" aria-label="Apply for ' + esc(job.title) + ' at ' + esc(employer) + '">Apply at source</a></div>';
    h += '<div class="bcl-actionrow"><a href="' + esc(correctionHref(job.title + (employer ? " at " + employer : ""), job.canonical_url)) + '" aria-label="Report a correction for ' + esc(job.title) + '">Fix this</a></div>';
    return h + "</div>";
  }

  function arrangeJobsIntro(root) {
    var block = nativeIntroBlock(root);
    var aboutSlot = root.querySelector(".bcl-job-about-body");
    if (!block || !aboutSlot) return false;
    var content = block.querySelector(".sqs-html-content") || block;
    [].slice.call(content.children).forEach(function (n) {
      if ((n.textContent || "").trim()) aboutSlot.appendChild(n);
    });
    (block.closest(".fe-block") || block).classList.add("bcl-moved-intro");
    return true;
  }

  function initJobs(root) {
    if (!claimToolRoot(root, "jobs")) return;
    root.innerHTML = '<div class="bcl-count">Loading jobs…</div>';
    fetchJSON(REPO + "/data/jobs.json").then(function (data) {
      /* A stale data edge must not bring the retired generic remote board back. */
      var all = (data.jobs || []).filter(function (j) {
        return j.geography_tier !== "remote" || (j.local_employer_verified === true &&
          j.work_mode === "remote" && j.remote_regions === "California" && !!j.local_employer_evidence_url);
      });
      var cats = [];
      all.forEach(function (j) { if (j.category && cats.indexOf(j.category) < 0) cats.push(j.category); });
      cats.sort();

      root.innerHTML =
        '<p class="bcl-note">Jobs in the valley and nearby communities. Remote roles qualify only with a verified local employer and eligibility to work from California.</p>' +
        '<div class="bcl-controls">' +
        '<input type="search" placeholder="Search by title, employer, or city" aria-label="Search jobs">' +
        '<select class="bcl-job-area" aria-label="Job location"><option value="nearby">Valley and nearby</option><option value="slv">San Lorenzo Valley only</option><option value="extended">Include extended commute</option></select>' +
        '<select aria-label="Filter by category"><option value="">All categories</option>' +
        cats.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("") +
        "</select>" +
        '<select class="bcl-job-employer" aria-label="Filter by employer"><option value="">All employers</option></select>' +
        '<select class="bcl-job-pay" aria-label="Minimum pay"><option value="0">Any pay</option>' +
        PAY_BANDS.map(function (b) { return '<option value="' + b + '">$' + b + "+ per hour equivalent</option>"; }).join("") +
        "</select>" +
        '<select class="bcl-job-type" aria-label="Employment type"><option value="">Any work schedule</option><option value="full time">Full time</option><option value="part time">Part time</option><option value="temporary">Temporary</option></select>' +
        '<label class="bcl-checklabel"><input type="checkbox" class="bcl-pay-listed"> Pay listed</label>' +
        '<label class="bcl-checklabel"><input type="checkbox" class="bcl-fresh"> Posted in the last 7 days</label>' +
        '<button type="button" class="bcl-filter-reset">Reset filters</button>' +
        "</div>" +
        '<div class="bcl-count" role="status" aria-live="polite" aria-atomic="true"></div><div class="bcl-filter-note"></div>' +
        '<div class="bcl-list"></div><div class="bcl-job-pagination"><button type="button" class="bcl-job-more">Show more jobs</button></div>' +
        '<details class="bcl-job-about"><summary>About this board</summary><div class="bcl-job-about-body"></div></details>' +
        '<div class="bcl-note">Boulder Creek Local is not the employer and does not process applications. Verify details and apply directly with the employer. ' +
        'Something wrong or missing? <a href="/contact">Send an update</a>.</div>';
      arrangeJobsIntro(root);

      var input = root.querySelector("input");
      var select = root.querySelector('select[aria-label="Filter by category"]');
      var employerSel = root.querySelector(".bcl-job-employer");
      var paySel = root.querySelector(".bcl-job-pay");
      var payListedBox = root.querySelector(".bcl-pay-listed");
      var freshBox = root.querySelector(".bcl-fresh");
      var areaSel = root.querySelector(".bcl-job-area");
      var typeSel = root.querySelector(".bcl-job-type");
      var count = root.querySelector(".bcl-count");
      var note = root.querySelector(".bcl-filter-note");
      var list = root.querySelector(".bcl-list");
      var more = root.querySelector(".bcl-job-more");
      var visibleLimit = 20;
      var searchState = toolSearchState(location.search);
      if (searchState.q) input.value = searchState.q;
      if (searchState.includeExtended) areaSel.value = "extended";
      var tab = "local";

      /* The employer list is built from whatever is on the board today, and
         rebuilt per tab so it never offers an employer with nothing to show.
         A selection that survives the tab change is kept. */
      function syncEmployers() {
        var scope = filterJobs(all, { tab: tab, includeExtended: true });
        var names = jobEmployers(scope);
        var keep = employerSel.value;
        employerSel.innerHTML = '<option value="">All employers</option>' +
          names.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + "</option>"; }).join("");
        employerSel.value = names.indexOf(keep) >= 0 ? keep : "";
      }

      function render() {
        var minHourly = parseFloat(paySel.value) || 0;
        var rows = filterJobs(all, {
          tab: tab,
          q: input.value || "",
          category: select.value,
          employer: employerSel.value,
          minHourly: minHourly,
          payListedOnly: !!payListedBox.checked,
          postedWithinDays: freshBox.checked ? 7 : 0,
          employerDateOnly: true,
          area: areaSel.value,
          employmentType: typeSel.value,
          includeExtended: areaSel.value === "extended"
        });
        count.textContent = "Showing " + Math.min(visibleLimit, rows.length) + " of " + rows.length + " matching jobs" + updatedSuffix(data.updated);
        more.parentNode.hidden = rows.length <= visibleLimit;
        more.textContent = "Show " + Math.min(20, Math.max(0, rows.length - visibleLimit)) + " more jobs";
        var notes = [];
        if (minHourly) {
          notes.push("Pay bands use an hourly equivalent from the bottom of each posted range: annual divided by 2,080 hours, monthly by 173.33. Jobs with no posted pay, or pay posted by the day, are not in these bands.");
        }
        if (freshBox.checked) {
          notes.push("Uses the employer's posting date. Listings without a posting date are excluded; a daily refresh does not make an old job new.");
        }
        note.textContent = notes.join(" ");
        if (!rows.length) {
          list.innerHTML = input.value ? toolSearchEmptyMessage("jobs", input.value) :
            '<div class="bcl-unavailable">No jobs match right now. <a href="/contact">Suggest one</a>.</div>';
          return;
        }
        list.innerHTML = rows.slice(0, visibleLimit).map(function (job) { return jobCard(job); }).join("");
      }
      function resetBatch() { visibleLimit = 20; render(); }
      input.addEventListener("input", resetBatch);
      [select, employerSel, paySel, payListedBox, freshBox, areaSel, typeSel].forEach(function (el) { el.addEventListener("change", resetBatch); });
      more.addEventListener("click", function () {
        visibleLimit += 20; render();
        if (more.parentNode.hidden) { count.setAttribute("tabindex", "-1"); count.focus(); }
      });
      root.querySelector(".bcl-filter-reset").addEventListener("click", function () {
        input.value = ""; select.value = ""; employerSel.value = ""; paySel.value = "0";
        areaSel.value = "nearby"; typeSel.value = ""; payListedBox.checked = false; freshBox.checked = false;
        replaceToolResetUrl("jobs", location, history);
        resetBatch(); input.focus();
      });
      syncEmployers();
      render();
      // Refresh only at a cutoff or Pacific midnight. Returning tabs can miss timers.
      var deadlineTimer;
      function refreshJobs() {
        if (root.isConnected === false) return;
        render();
        scheduleJobs();
      }
      function scheduleJobs() {
        clearTimeout(deadlineTimer);
        if (root.isConnected === false) return;
        var now = new Date(), clock = pacificClock(now);
        var nextDay = clock && new Date(Date.UTC(clock.year, clock.month - 1, clock.date + 1));
        var midnight = nextDay && pacificEventInstant({
          y: nextDay.getUTCFullYear(), mo: nextDay.getUTCMonth() + 1, d: nextDay.getUTCDate(), h: 0
        });
        var next = midnight ? midnight.getTime() : now.getTime() + 60000;
        all.forEach(function (job) {
          var cutoff = jobCutoff(job.application_deadline);
          if (cutoff && cutoff > now) next = Math.min(next, cutoff.getTime());
        });
        deadlineTimer = setTimeout(refreshJobs, Math.max(10, next - Date.now()));
      }
      scheduleJobs();
      onToolReturn(root, refreshJobs);
    }).catch(function () {
      unavailable(root, "The jobs board", 'You can still <a href="/contact">send an update</a>.');
    });
  }

  /* ---------- rentals ---------- */

  function rentalCompare(a, b) {
    var av = a.verification_status === "verified" ? 0 : 1;
    var bv = b.verification_status === "verified" ? 0 : 1;
    if (av !== bv) return av - bv;
    var af = a.first_seen_at || "", bf = b.first_seen_at || "";
    if (af !== bf) return af > bf ? -1 : 1;
    var ar = a.monthly_rent == null ? Infinity : a.monthly_rent;
    var br = b.monthly_rent == null ? Infinity : b.monthly_rent;
    return ar - br;
  }

  function filterRentals(rows, opts) {
    opts = opts || {};
    var q = (opts.q || "").toLowerCase();
    var town = opts.town || "";
    var rows2 = rows.filter(function (r) {
      if (opts.minBeds && !(r.bedrooms >= opts.minBeds)) return false;
      if (opts.verifiedOnly && r.verification_status !== "verified") return false;
      /* A price ceiling cannot certify an undisclosed rent as affordable. */
      if (opts.maxRent && (!isFinite(Number(r.monthly_rent)) || Number(r.monthly_rent) <= 0 || Number(r.monthly_rent) > opts.maxRent)) return false;
      if (town && town !== "all" && r.locality !== town) return false;
      if (q) {
        var hay = ((r.headline || "") + " " + (r.city || "") + " " + (r.property_type || "")).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    return rows2.sort(rentalCompare);
  }

  function rentalMoneyText(n) {
    var s = String(Math.round(n));
    return "$" + s.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "/mo";
  }

  function rentalCard(rental, todayOpt) {
    var h = '<div class="bcl-rental-card">';
    h += '<div class="bcl-name">' + esc((rental.headline || "").replace(/^0+\s+/, "")) + "</div>";
    /* One town label. The badge already carries the SLV town, so repeating a
       matching city read as "Boulder Creek · Boulder Creek" (2026-09-13). */
    var townLabel = rental.locality || rental.postal_code || "";
    var cityLabel = rental.city && rental.city !== townLabel ? " · " + esc(rental.city) : "";
    h += '<div class="bcl-sub"><span class="bcl-badge">' + esc(townLabel) + "</span>" + cityLabel + "</div>";
    h += '<div class="bcl-meta">' + (rental.monthly_rent ? esc(rentalMoneyText(rental.monthly_rent)) : "Contact for rent") + "</div>";
    /* A studio arrives as 0 bedrooms; "0 bd" reads like missing data (2026-09-13). */
    var beds = rental.bedrooms == null || rental.bedrooms === "" ? "" : (Number(rental.bedrooms) === 0 ? "Studio" : rental.bedrooms + " bd");
    var baths = rental.bathrooms != null ? rental.bathrooms + " ba" : "";
    var squareFeet = Number(rental.square_feet) > 0 ? Math.round(Number(rental.square_feet)).toLocaleString("en-US") + " sq ft" : "";
    if (beds || baths || squareFeet) h += '<div class="bcl-meta">' + esc([beds, baths, squareFeet].filter(Boolean).join(" · ")) + "</div>";
    if (rental.property_type) h += '<div class="bcl-meta">' + esc(rental.property_type) + "</div>";
    if (rental.rental_scope && rental.rental_scope !== "entire") {
      h += '<div class="bcl-meta">' + esc(rental.rental_scope === "private-room" ? "Room in a shared home" : rental.rental_scope) + "</div>";
    }
    var available = rentalAvailableText(rental.available_date, todayOpt);
    if (available) h += '<div class="bcl-meta">' + esc(available) + "</div>";
    if (rental.furnished) h += '<div class="bcl-meta">Furnished</div>';
    h += '<div class="bcl-verified">SOURCE: ' + esc(rental.property_manager || rental.source || "") + " · VERIFIED " + esc(rental.last_verified_at || "") + "</div>";
    h += '<div class="bcl-actionrow"><a href="' + esc(rental.canonical_url) + '" target="_blank" rel="noopener" aria-label="View the original listing for ' + esc((rental.headline || "").replace(/^0+\s+/, "")) + '">View original listing</a></div>';
    h += '<div class="bcl-actionrow"><a href="' + esc(correctionHref(rental.headline, rental.canonical_url)) + '" aria-label="Report a correction for ' + esc((rental.headline || "").replace(/^0+\s+/, "")) + '">Fix this</a></div>';
    return h + "</div>";
  }

  /* Other ways to find a place. Link-outs only: these sites' terms do not
     allow copying their listings, and the housing programs publish waitlists
     and intake, not vacancies. URLs verified 2026-09-13. */
  var RENTAL_RESOURCES = [
    ["https://sfbay.craigslist.org/search/scz/apa", "Craigslist, Santa Cruz housing for rent",
      "Many valley owners list here themselves. Never pay before viewing."],
    ["https://www.zillow.com/boulder-creek-ca/rentals/", "Zillow rentals around Boulder Creek",
      "Includes owner listings this board cannot collect."],
    ["https://hacosantacruz.org/find-rental-housing/", "Housing Authority of the County of Santa Cruz",
      "Affordable housing lists, waiting lists and help finding rental housing."],
    ["https://seniornetworkservices.org/what-we-do/#shared-housing", "Senior Network Services shared housing",
      "Home-sharing matches for older adults in Santa Cruz County."]
  ];

  function rentalResourcesHTML() {
    return '<section class="bcl-rent-more" aria-labelledby="bcl-rent-more-h"><h2 id="bcl-rent-more-h">Other ways to find a place</h2><ul>' +
      RENTAL_RESOURCES.map(function (r) {
        return '<li><a href="' + esc(r[0]) + '" target="_blank" rel="noopener">' + esc(r[1]) + "</a><span>" + esc(r[2]) + "</span></li>";
      }).join("") + "</ul></section>";
  }

  /* Move native explanatory paragraphs unchanged into About this board after listings. Keep the payment warning above results. Native content remains available without JavaScript; missing blocks are a no-op. */
  function nativeIntroBlock(root) {
    var own = root.closest(".fe-block") || root.closest(".sqs-block");
    var section = root.closest(".page-section") || root.closest("section");
    if (!own || !section) return null;
    var blocks = [].slice.call(section.querySelectorAll(".sqs-block-html"));
    for (var i = blocks.length - 1; i >= 0; i--) {
      if (own.compareDocumentPosition(blocks[i]) & 2) return blocks[i];
    }
    return null;
  }

  function arrangeRentalsIntro(root) {
    var block = nativeIntroBlock(root);
    var aboutSlot = root.querySelector(".bcl-rent-about-body");
    var warnSlot = root.querySelector(".bcl-rent-warning");
    if (!block || !aboutSlot || !warnSlot) return false;
    var content = block.querySelector(".sqs-html-content") || block;
    [].slice.call(content.children).forEach(function (n) {
      var text = (n.textContent || "").trim();
      if (!text) return;
      if (!warnSlot.childNodes.length && /never wire money/i.test(text)) warnSlot.appendChild(n);
      else aboutSlot.appendChild(n);
    });
    (block.closest(".fe-block") || block).classList.add("bcl-moved-intro");
    return true;
  }

  function initRentals(root) {
    if (!claimToolRoot(root, "rentals")) return;
    root.innerHTML = '<div class="bcl-count">Loading rentals…</div>';
    fetchJSON(REPO + "/data/rentals.json").then(function (data) {
      var all = data.rentals || [];

      root.innerHTML =
        '<div class="bcl-note bcl-rent-warning" role="note"></div>' +
        '<div class="bcl-controls">' +
        '<input type="search" placeholder="Search by address, city, or property type" aria-label="Search rentals">' +
        '<select aria-label="Minimum bedrooms"><option value="0">Any beds</option><option value="1">1+ bd</option><option value="2">2+ bd</option><option value="3">3+ bd</option></select>' +
        '<select aria-label="Town" class="bcl-town-select"><option value="all">All towns</option><option value="Boulder Creek">Boulder Creek</option>' +
        '<option value="Ben Lomond">Ben Lomond</option><option value="Felton">Felton</option><option value="Brookdale">Brookdale</option></select>' +
        '<label class="bcl-rent-limit">Maximum monthly rent ($)<input type="number" class="bcl-max-rent" min="1" step="1" inputmode="numeric" placeholder="No maximum" aria-describedby="bcl-rent-limit-note"></label>' +
        '<label class="bcl-checklabel"><input type="checkbox" class="bcl-verified-only" checked> Verified only</label>' +
        '<button type="button" class="bcl-filter-reset">Reset filters</button>' +
        "</div>" +
        '<p class="bcl-note" id="bcl-rent-limit-note">A maximum rent hides listings with no published rent. Listed rent may not include utilities or other fees.</p>' +
        '<div class="bcl-count" role="status" aria-live="polite" aria-atomic="true"></div><div class="bcl-list"></div>' +
        rentalResourcesHTML() +
        '<details class="bcl-rent-about"><summary>About this board</summary><div class="bcl-rent-about-body"></div></details>' +
        '<div class="bcl-note">Boulder Creek Local is not the landlord or property manager and does not handle applications, deposits, or keys. ' +
        'Never wire money or pay a deposit before viewing a property in person and verifying the lister. Report suspicious listings. ' +
        'This site does not discriminate and does not knowingly list rentals that violate fair housing law in the San Lorenzo Valley ' +
        '(Boulder Creek, Ben Lomond, Felton, Brookdale). ' +
        '<a href="/contact">Send an update</a>.</div>';
      arrangeRentalsIntro(root);

      var input = root.querySelector("input");
      var bedsSel = root.querySelector("select");
      var townSel = root.querySelector(".bcl-town-select");
      var verifiedBox = root.querySelector(".bcl-verified-only");
      var maxRentInput = root.querySelector(".bcl-max-rent");
      var count = root.querySelector(".bcl-count");
      var list = root.querySelector(".bcl-list");
      var searchState = toolSearchState(location.search);
      if (searchState.q) input.value = searchState.q;

      function render() {
        var rows = filterRentals(all, {
          q: input.value || "",
          minBeds: parseInt(bedsSel.value, 10) || 0,
          maxRent: Math.max(0, Number(maxRentInput.value) || 0),
          verifiedOnly: !!verifiedBox.checked,
          town: townSel.value || "all"
        });
        count.textContent = rows.length + " of " + all.length + " San Lorenzo Valley rentals" + updatedSuffix(data.updated);
        if (!rows.length) {
          list.innerHTML = input.value ? toolSearchEmptyMessage("rentals", input.value) :
            '<div class="bcl-unavailable">No rentals match these filters. Try Reset filters to see the verified listings, or <a href="/contact">suggest a rental</a>.</div>';
          return;
        }
        list.innerHTML = rows.map(rentalCard).join("");
      }
      input.addEventListener("input", render);
      bedsSel.addEventListener("change", render);
      townSel.addEventListener("change", render);
      verifiedBox.addEventListener("change", render);
      maxRentInput.addEventListener("input", render);
      root.querySelector(".bcl-filter-reset").addEventListener("click", function () {
        input.value = "";
        bedsSel.value = "0";
        townSel.value = "all";
        maxRentInput.value = "";
        verifiedBox.checked = true;
        replaceToolResetUrl("rentals", location, history);
        render();
        input.focus();
      });
      render();
    }).catch(function () {
      unavailable(root, "The rentals board", 'You can still <a href="/contact">send an update</a>.');
    });
  }

  /* ---------- events ---------- */

  function evParts(s) {
    // parse "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM" as LOCAL date parts (avoid UTC off-by-one)
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!m) return null;
    return { y: +m[1], mo: +m[2], d: +m[3], h: m[4] != null ? +m[4] : null, mi: m[5] != null ? +m[5] : null };
  }

  function evDateChip(s) {
    var p = evParts(s);
    if (!p) return esc(s);
    var dt = new Date(p.y, p.mo - 1, p.d);
    var days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    var mons = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    var out = days[dt.getDay()] + " " + mons[p.mo - 1] + " " + p.d;
    if (p.h != null) {
      out += " · " + clockWords(p.h, p.mi);
    }
    return out;
  }

  function evEndSuffix(e) {
    var start = evParts(e && e.start), end = evParts(e && e.end);
    if (!start || !end || start.h == null || end.h == null) return "";
    if (start.y !== end.y || start.mo !== end.mo || start.d !== end.d) return "";
    if (start.h === end.h && (start.mi || 0) === (end.mi || 0)) return "";
    return " to " + clockWords(end.h, end.mi);
  }

  /* A run of dates that has already opened. Museum exhibits are the usual case:
     they qualify as upcoming because they have not closed, but showing them by
     their START date puts a months-old date at the top of the calendar and
     reads as a stale feed. Anything already open is labelled by when it CLOSES
     and grouped under "Happening now" instead. */
  function evIsOngoing(e, todayOpt) {
    if (!e || !e.end) return false;
    var s = evParts(e.start), n = evParts(e.end);
    if (!s || !n) return false;
    var today = eventTodayKey(todayOpt);
    var start = s.y + "-" + pad2(s.mo) + "-" + pad2(s.d);
    var end = n.y + "-" + pad2(n.mo) + "-" + pad2(n.d);
    return start < today && end >= today;
  }

  function evThroughChip(s) {
    var p = evParts(s);
    if (!p) return esc(s);
    var mons = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    return "THROUGH " + mons[p.mo - 1] + " " + p.d;
  }

  /* ---------- one event, as a calendar file ----------
     Ported from the Ambitious Harvest garden-events embed (the data-ics button
     plus a VCALENDAR built in the browser and handed over as a Blob, so no
     server is involved). Two deliberate changes for this feed: BCL events are
     either a bare "YYYY-MM-DD" or a local "YYYY-MM-DDTHH:MM", so all-day
     events are written as DTSTART;VALUE=DATE and timed ones as UTC instants
     converted from Pacific wall time on the event date. Running date-only events
     through toISOString the way the garden embed does
     would drag a date-only event back into the previous day for anyone reading
     it west of UTC, which is everyone here. */

  function icsEscape(v) {
    return String(v == null ? "" : v)
      .replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n")
      .replace(/,/g, "\\,").replace(/;/g, "\\;");
  }

  function icsStamp(now) {
    var d = now || new Date();
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + "T" +
      pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + "Z";
  }

  function icsDate(parts, addDay) {
    var d = new Date(Date.UTC(parts.y, parts.mo - 1, parts.d + (addDay ? 1 : 0)));
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate());
  }

  function icsDateTime(parts) {
    return icsDate(parts, false) + "T" + pad2(parts.h) + pad2(parts.mi || 0) + "00";
  }

  /* Match Pacific wall time against both modern offsets. The earlier match
     is the first occurrence during the fall repeat. A nonexistent spring time
     produces no file, so we never silently export a different hour. */
  function pacificEventInstant(parts) {
    var wall = Date.UTC(parts.y, parts.mo - 1, parts.d, parts.h, parts.mi || 0);
    var date = new Date(wall);
    if (date.getUTCFullYear() !== parts.y || date.getUTCMonth() + 1 !== parts.mo ||
        date.getUTCDate() !== parts.d || parts.h < 0 || parts.h > 23 ||
        (parts.mi || 0) < 0 || (parts.mi || 0) > 59) return null;
    for (var offset = 7; offset <= 8; offset++) {
      var instant = new Date(wall + offset * 3600000), clock = pacificClock(instant);
      if (clock && clock.year === parts.y && clock.month === parts.mo && clock.date === parts.d &&
          clock.hour === parts.h && clock.minute === (parts.mi || 0)) return instant;
    }
    return null;
  }

  function icsUID(e) {
    return String(e.start || "").replace(/[^0-9T]/g, "") + "-" +
      String(e.title || "event").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") +
      "@bouldercreeklocal.com";
  }

  function icsFileName(e) {
    var slug = String(e.title || "event").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return (slug || "event") + ".ics";
  }

  function icsForEvent(e, now) {
    var start = evParts(e.start);
    if (!start) return "";
    var end = evParts(e.end) || null;
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "PRODID:-//Boulder Creek Local//Events//EN", "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:" + icsUID(e),
      "DTSTAMP:" + icsStamp(now)
    ];
    if (start.h == null) {
      /* All-day: DTEND is exclusive in iCalendar, so a one-day event ends on
         the following morning and a run of days ends the day after the last. */
      lines.push("DTSTART;VALUE=DATE:" + icsDate(start, false));
      lines.push("DTEND;VALUE=DATE:" + icsDate(end && end.h == null ? end : start, true));
    } else {
      var startInstant = pacificEventInstant(start);
      var endInstant = pacificEventInstant(end && end.h != null ? end : start);
      if (!startInstant || !endInstant || endInstant < startInstant) return "";
      lines.push("DTSTART:" + icsStamp(startInstant));
      lines.push("DTEND:" + icsStamp(endInstant));
    }
    lines.push("SUMMARY:" + icsEscape(e.title));
    if (e.location) lines.push("LOCATION:" + icsEscape(e.location));
    var description = [e.description, e.notice].filter(Boolean).join(" ");
    /* Times change and this file cannot update itself, so the description
       carries the organizer link rather than implying the details are fixed. */
    if (description) lines.push("DESCRIPTION:" + icsEscape(description + (e.url ? " Confirm with the organizer: " + e.url : "")));
    else if (e.url) lines.push("DESCRIPTION:" + icsEscape("Confirm with the organizer: " + e.url));
    if (e.url) lines.push("URL:" + icsEscape(e.url));
    lines.push("END:VEVENT", "END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }

  function downloadIcs(e) {
    var body = icsForEvent(e);
    if (!body) return;
    var blob = new Blob([body], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = icsFileName(e);
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  /* Range chips and the two date boxes share one predicate so the count line,
     the chips, and the custom range can never disagree. */
  /* An event occupies a RANGE of days, not one day. A museum exhibit that opened
     in July and closes in December is on today, so "Today" and "This weekend"
     have to ask whether the event's span OVERLAPS the window, not whether its
     start day happens to fall inside it. Testing the start alone hid every
     open exhibit behind those chips. Single-day events are the same test with
     an end equal to the start, so nothing else changes. */
  function eventInRange(e, opts) {
    opts = opts || {};
    var range = opts.range || "all";
    var p = evParts(e && e.start);
    if (!p) return range === "all";
    var q = evParts((e && e.end) || (e && e.start)) || p;
    var day = Date.UTC(p.y, p.mo - 1, p.d);
    var dayEnd = Date.UTC(q.y, q.mo - 1, q.d);
    if (dayEnd < day) dayEnd = day;   // a malformed end must never shrink the span
    var todayKey2 = eventTodayKey(opts.today);
    var today = dayKeyToUTC(todayKey2);
    function overlaps(lo, hi) { return dayEnd >= lo && day <= hi; }
    if (range === "custom") {
      var from = dayKeyToUTC(opts.from), to = dayKeyToUTC(opts.to);
      var key = Date.UTC(p.y, p.mo - 1, p.d);
      var keyEnd = Date.UTC(q.y, q.mo - 1, q.d);
      if (keyEnd < key) keyEnd = key;
      if (from != null && keyEnd < from) return false;
      if (to != null && key > to) return false;
      return true;
    }
    if (range === "all") return true;
    if (range === "today") return overlaps(today, today);
    if (range === "7" || range === "30") {
      var span = today + parseInt(range, 10) * 86400000;
      return overlaps(today, span);
    }
    if (range === "weekend") {
      /* the coming (or current) Friday through Sunday, never earlier than today */
      var dow = new Date(today).getUTCDay();
      var fri = today + (dow === 6 ? -1 : dow === 0 ? -2 : 5 - dow) * 86400000;
      var sun = fri + 2 * 86400000;
      return overlaps(Math.max(fri, today), sun);
    }
    return true;
  }

  function eventMatchesQuery(e, query) {
    var q = String(query || "").toLowerCase();
    if (!q) return true;
    return ((e.title || "") + " " + (e.location || "") + " " + (e.description || "")).toLowerCase().indexOf(q) >= 0;
  }

  function eventCard(e) {
    var h = '<div class="bcl-event-card">';
    h += '<div class="bcl-event-date">' +
         (evIsOngoing(e) ? evThroughChip(e.end) : evDateChip(e.start) + evEndSuffix(e)) + "</div>";
    h += '<div class="bcl-event-title">' + esc(e.title) + "</div>";
    if (e.location) h += '<div class="bcl-event-meta">' + esc(e.location) + "</div>";
    /* Event cards deliberately don't render descriptions, so anything a reader must
       know BEFORE turning up (age limits, ticket-only) goes here or it is invisible. */
    if (e.notice) h += '<div class="bcl-event-notice">' + esc(e.notice) + "</div>";
    if (e.url) h += '<a href="' + esc(e.url) + '" target="_blank" rel="noopener" aria-label="Details for ' + esc(e.title) + '">Details</a>';
    if (e.id) h += '<button type="button" class="bcl-ics" data-ics="' + esc(e.id) + '" aria-label="Add ' + esc(e.title) + ' to your calendar">Add to calendar</button>';
    var eventUrl = e.url || ("/events?q=" + encodeURIComponent(e.title || ""));
    h += '<a class="bcl-event-correction" href="' + esc(correctionHref((e.title || "Event") + (e.start ? " on " + e.start : ""), eventUrl)) + '" aria-label="Report a correction for ' + esc(e.title || "this event") + '">Fix this</a>';
    h += '<div class="bcl-event-cat">' + esc(e.category || "Community") + "</div>";
    return h + "</div>";
  }

  /* Squarespace owns the mobile-menu interaction, including Escape and focus
     return. Mirror its existing state for assistive technology without adding
     a second toggle implementation that can drift from the platform. */
  function setHeaderMenuA11y(button, menu, expanded) {
    if (!button || !menu) return;
    if (!menu.id) menu.id = "bcl-mobile-menu";
    button.setAttribute("aria-controls", menu.id);
    button.setAttribute("aria-expanded", expanded ? "true" : "false");
  }

  function headerMenuIsOpen(button) {
    var holder = button && button.closest ? button.closest(".header-burger") : null;
    var doc = (button && button.ownerDocument) || (typeof document !== "undefined" ? document : null);
    return !!(doc && doc.body && doc.body.classList.contains("header--menu-open")) ||
      !!(button && button.classList && button.classList.contains("burger--active")) ||
      !!(holder && holder.classList.contains("burger--active")) ||
      !!(button && button.querySelector && button.querySelector(".burger--active"));
  }

  /* Squarespace keeps sibling folder panels in the menu DOM while sliding them
     sideways. They remain natively focusable even though a keyboard reader
     cannot see them. Use horizontal intersection to keep only the current
     panel, but do not reject links below the viewport: the menu scrolls
     vertically and focusing those links should scroll them into view. */
  function headerMenuFocusables(buttons, menu) {
    if (!menu) return [];
    var doc = menu.ownerDocument || document;
    var win = doc.defaultView || window;
    var menuRect = menu.getBoundingClientRect ? menu.getBoundingClientRect() : null;
    var selector = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    var nodes = (buttons || []).concat([].slice.call(menu.querySelectorAll(selector)));
    return nodes.filter(function (el, index) {
      if (!el || nodes.indexOf(el) !== index || el.disabled) return false;
      if (el.getAttribute && el.getAttribute("tabindex") === "-1") return false;
      var style = win.getComputedStyle ? win.getComputedStyle(el) : null;
      if (style && (style.display === "none" || style.visibility === "hidden")) return false;
      if (!el.getBoundingClientRect) return false;
      var rect = el.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return false;
      if (menu.contains && menu.contains(el) && menuRect && menuRect.width > 0) {
        if (rect.right <= menuRect.left || rect.left >= menuRect.right) return false;
      } else if (typeof win.innerWidth === "number") {
        if (rect.right <= 0 || rect.left >= win.innerWidth) return false;
      }
      return true;
    });
  }

  /* The platform still owns opening, closing and Escape. This handler only
     contains Tab while that native menu is open. The site-search dialog has
     its own modal focus loop and must take precedence if it is present. */
  function containHeaderMenuTab(event, buttons, menu) {
    if (!event || event.key !== "Tab" || !menu) return false;
    var doc = menu.ownerDocument || document;
    if (doc.querySelector && doc.querySelector(".bcl-search-overlay")) return false;
    var open = (buttons || []).some(headerMenuIsOpen);
    if (!open) return false;
    var focusable = headerMenuFocusables(buttons, menu);
    if (!focusable.length) return false;
    var current = focusable.indexOf(doc.activeElement);
    var next = event.shiftKey ? current - 1 : current + 1;
    if (current < 0) next = event.shiftKey ? focusable.length - 1 : 0;
    if (next < 0) next = focusable.length - 1;
    if (next >= focusable.length) next = 0;
    event.preventDefault();
    focusable[next].focus();
    return true;
  }

  function initHeaderMenuA11y() {
    var menu = document.querySelector(".header-menu");
    var buttons = [].slice.call(document.querySelectorAll(".header-burger-btn"));
    if (!menu || !buttons.length || menu.getAttribute("data-bcl-menu-a11y") === "1") return;

    if (!menu.id) {
      var id = "bcl-mobile-menu", n = 2;
      while (document.getElementById(id) && document.getElementById(id) !== menu) {
        id = "bcl-mobile-menu-" + n++;
      }
      menu.id = id;
    }
    menu.setAttribute("data-bcl-menu-a11y", "1");

    function sync() {
      buttons.forEach(function (button) {
        setHeaderMenuA11y(button, menu, headerMenuIsOpen(button));
      });
    }

    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        if (window.requestAnimationFrame) window.requestAnimationFrame(sync);
        else window.setTimeout(sync, 0);
      });
    });
    document.addEventListener("keydown", function (event) {
      containHeaderMenuTab(event, buttons, menu);
    });
    sync();

    if (typeof MutationObserver !== "undefined") {
      var observer = new MutationObserver(sync);
      observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      buttons.forEach(function (button) {
        var holder = button.closest ? button.closest(".header-burger") : null;
        observer.observe(holder || button, {
          attributes: true,
          subtree: true,
          attributeFilter: ["class"]
        });
      });
    }
  }

  /* ---------- article header: keep the Squarespace featured asset for cards and
     social metadata, but show the matching text-free watercolor while reading.
     The reading derivative uses the same 1200x630 geometry as the social card, so
     the swap does not change the reserved layout. A missing derivative falls back
     to the featured asset, which keeps new articles safe during staged uploads. ---------- */

  function articleReadingHeaderUrl(slug) {
    return REPO + "/brand/article-reading-headers/" + encodeURIComponent(slug) + ".webp";
  }

  function initArticleHeader() {
    if (!/^\/around-town\/[^\/]+\/?$/.test(location.pathname)) return;
    if (document.getElementById("bcl-article-header")) return;
    var slug = articleSlugFromPath(location.pathname);
    var og = document.querySelector('meta[property="og:image"]');
    if (!og) return;
    var socialUrl = og.getAttribute("content") || "";
    var file = socialUrl.split("?")[0].split("/").pop();
    if (file !== slug + ".jpg" && file !== slug + ".png") return;
    var target = document.querySelector(".blog-item-content");
    if (!target) return;
    var img = document.createElement("img");
    img.id = "bcl-article-header";
    img.width = 1200;
    img.height = 630;
    img.decoding = "async";
    img.setAttribute("fetchpriority", "high");
    img.src = articleReadingHeaderUrl(slug);
    img.onerror = function () {
      img.onerror = null;
      img.src = socialUrl;
    };
    // Use the article title as a safe initial fallback. Once articles.json loads,
    // a record-level imageAlt replaces it when the reading image is descriptive.
    var ogt = document.querySelector('meta[property="og:title"]');
    var title = (ogt ? ogt.getAttribute("content") : "") || document.title || "";
    title = title.replace(/\s*[|–—-]\s*Boulder Creek Local\s*$/i, "").replace(/\s*\(Copy\)\s*$/i, "").trim();
    img.alt = title || "Boulder Creek Local";
    img.style.cssText = "display:block;width:100%;height:auto;margin:0 auto 30px;border:1px solid #e3ddcf;max-width:860px;";
    target.insertBefore(img, target.firstChild);
  }

  /* ---------- article dates ----------
     Squarespace's blog date format renders "Feb 19" and, worse, writes that same
     string into the datetime attribute, so the visible date has no year and the
     machine-readable one is not a date at all. The BlogPosting JSON-LD on the
     same page already carries the full ISO datePublished, so read it from there
     rather than guessing. Purely a display repair: no date is invented, and if
     the JSON-LD is missing the markup is left exactly as Squarespace wrote it. */

  var LONG_MONTHS = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

  function articleDateFromLD(docObj) {
    var d = docObj || (typeof document !== "undefined" ? document : null);
    if (!d) return null;
    var nodes = d.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < nodes.length; i++) {
      var json;
      try { json = JSON.parse(nodes[i].textContent || "{}"); } catch (err) { continue; }
      var list = Array.isArray(json) ? json : [json];
      for (var j = 0; j < list.length; j++) {
        var o = list[j] || {};
        var type = String(o["@type"] || "");
        if (type !== "BlogPosting" && type !== "Article" && type !== "NewsArticle") continue;
        var m = String(o.datePublished || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) return { y: +m[1], mo: +m[2], d: +m[3], iso: m[1] + "-" + m[2] + "-" + m[3] };
      }
    }
    return null;
  }

  function articleDateText(parts) {
    if (!parts) return "";
    return LONG_MONTHS[parts.mo - 1] + " " + parts.d + ", " + parts.y;
  }

  /* The theme's date line shows Squarespace's publish date, which is listing
     order, not a reader fact: 68 articles carried 2025 dates beside September
     2026 facts (third review, 2026-09-25). When articles.json has a reviewed
     date, the line says when the information was last checked instead. */
  function articleCheckedText(reviewedAt) {
    var m = String(reviewedAt || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return "";
    return "Checked " + articleDateText({ y: +m[1], mo: +m[2], d: +m[3] });
  }

  function setArticleCheckedDate(reviewedAt) {
    var text = articleCheckedText(reviewedAt);
    if (!text) return false;
    var els = document.querySelectorAll("time.dt-published, time[data-content-field='published-on']");
    for (var i = 0; i < els.length; i++) {
      var t = els[i];
      t.setAttribute("datetime", String(reviewedAt).slice(0, 10));
      var span = t.querySelector("span");
      (span || t).textContent = text;
    }
    return els.length > 0;
  }

  function initArticleDates() {
    if (!/^\/around-town\/[^\/]+\/?$/.test(location.pathname)) return;
    var parts = articleDateFromLD(document);
    if (!parts) return;
    var els = document.querySelectorAll("time.dt-published, time[data-content-field='published-on']");
    for (var i = 0; i < els.length; i++) {
      var t = els[i];
      if (/^Checked /.test(t.textContent.trim())) continue;
      t.setAttribute("datetime", parts.iso);
      var span = t.querySelector("span");
      (span || t).textContent = articleDateText(parts);
    }
  }

  function articleSlugFromPath(pathname) {
    var match = String(pathname || "").match(/^\/around-town\/([^\/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function articleTitleFromMetadata() {
    var ogt = document.querySelector('meta[property="og:title"]');
    var title = (ogt ? ogt.getAttribute("content") : "") || document.title || "";
    return title.replace(/\s*[|–—-]\s*Boulder Creek Local\s*$/i, "").replace(/\s*\(Copy\)\s*$/i, "").trim();
  }

  function upsertRobots(content) {
    var meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "robots");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", content);
  }

  function ensureHiddenHeading(title) {
    if (!title) return null;
    var heading = document.querySelector("main h1, h1.entry-title");
    if (!heading) {
      heading = document.createElement("h1");
      var main = document.querySelector("main") || document.body;
      main.insertBefore(heading, main.firstChild);
    }
    if (!heading.textContent.trim()) heading.textContent = title;
    heading.classList.add("bcl-sr-only");
    return heading;
  }

  function ensureArticleHeading(title) {
    if (!title) return null;
    var heading = document.querySelector("main h1, h1.entry-title");
    if (!heading) {
      heading = document.createElement("h1");
      var main = document.querySelector("main") || document.body;
      main.insertBefore(heading, main.firstChild);
    }
    if (!heading.textContent.trim()) heading.textContent = title;
    heading.classList.remove("bcl-sr-only");
    heading.classList.add("bcl-article-title");
    return heading;
  }

  function hasNativeArticleBody(target) {
    var clone = target.cloneNode(true);
    var injected = clone.querySelector("#bcl-article-header, #bcl-article-body, .bcl-draft-state");
    while (injected) {
      injected.parentNode.removeChild(injected);
      injected = clone.querySelector("#bcl-article-header, #bcl-article-body, .bcl-draft-state");
    }
    return clone.textContent.replace(/\s+/g, " ").trim().length > 120;
  }

  var ARTICLE_META_FILE = "articles-meta.json";

  function initArticleContent() {
    var slug = articleSlugFromPath(location.pathname);
    if (!slug) return;
    var target = document.querySelector(".blog-item-content");
    if (!target) return;
    target.classList.add("bcl-article-layout");
    ensureArticleHeading(articleTitleFromMetadata());
    var nativeBody = hasNativeArticleBody(target);

    /* Every published article is served natively by Squarespace, so a normal
       article view only needs its metadata (title, checked date, reading image).
       articles-meta.json is a small fraction of the full feed. The full feed is
       fetched only when the body must be injected, or when the slug is not in the
       metadata file yet (published before the metadata was regenerated). */
    var feedFile = nativeBody ? ARTICLE_META_FILE : "articles.json";
    fetchJSON(REPO + "/data/" + feedFile).then(function (data) {
      var known = !!(data.articles || {})[slug] || (data.withheldSlugs || []).indexOf(slug) >= 0;
      if (feedFile !== "articles.json" && !known) return fetchJSON(REPO + "/data/articles.json");
      return data;
    }).then(function (data) {
      var record = (data.articles || {})[slug];
      if (record) {
        ensureArticleHeading(record.title || articleTitleFromMetadata());
        var hero = document.getElementById("bcl-article-header");
        /* Exceptional records may override the conventional reading-image path. */
        if (hero && record.headerImage) {
          hero.src = /^https?:\/\//i.test(record.headerImage) ? record.headerImage : REPO + "/" + record.headerImage.replace(/^\/+/, "");
        }
        if (hero && record.imageAlt) {
          hero.alt = record.imageAlt;
          hero.removeAttribute("aria-hidden");
        }
        /* The reviewed date is owned by articles.json, so the stamp has to appear
           whether the body is injected here or served natively by Squarespace.
           Articles migrated into the post body skip the injection path below and
           would otherwise silently lose it. */
        function appendReviewed(parent) {
          if (!record.reviewedAt) return;
          setArticleCheckedDate(record.reviewedAt);
          if (document.querySelector(".bcl-article-reviewed")) return;
          var reviewed = document.createElement("p");
          reviewed.className = "bcl-article-reviewed";
          reviewed.textContent = "Information checked " + record.reviewedAt;
          parent.appendChild(reviewed);
        }

        if (nativeBody || document.getElementById("bcl-article-body")) {
          appendReviewed(document.getElementById("bcl-article-body") || target);
          return;
        }
        var body = document.createElement("div");
        body.id = "bcl-article-body";
        body.className = "bcl-article-body";
        body.innerHTML = record.html || "";
        appendReviewed(body);
        target.appendChild(body);
        initArticleMenuNavigation(target);
        return;
      }

      if ((data.withheldSlugs || []).indexOf(slug) >= 0) {
        upsertRobots("noindex, nofollow");
        ensureArticleHeading(articleTitleFromMetadata());
        if (!nativeBody && !target.querySelector(".bcl-draft-state")) {
          var note = document.createElement("p");
          note.className = "bcl-draft-state";
          note.innerHTML = 'This guide is not published yet. <a href="/around-town">Browse published Around Town stories</a>.';
          target.appendChild(note);
        }
      }
    }).catch(function () {
      /* Leave native Squarespace content untouched when the feed is unavailable. */
    });
  }

  function articleMenuJumpLabel(menu) {
    var heading = menu && menu.querySelector ? menu.querySelector(".bcl-menu__title,.bcl-menu-h") : null;
    var text = heading && heading.textContent ? heading.textContent.toLowerCase() : "";
    if (/service|treatment|booking/.test(text)) return "Jump to services";
    if (/class|package|pass|session|offering|rate|price/.test(text)) return "Jump to offerings";
    return "Jump to menu";
  }

  function enhanceLargeLegacyMenu(menu) {
    if (!menu || menu.getAttribute("data-bcl-menu-disclosure") === "1" || menu.querySelector(".bcl-menu__group")) return;
    var sections = [].slice.call(menu.children).filter(function (child) {
      return child.classList && child.classList.contains("bcl-menu-sec");
    });
    var itemCount = menu.querySelectorAll(".bcl-menu-item").length;
    if (sections.length < 2 || (sections.length < 6 && itemCount < 30)) return;

    var lastBoundary = null;
    var sibling = sections[sections.length - 1].nextElementSibling;
    while (sibling) {
      if (sibling.classList && (sibling.classList.contains("bcl-menu-foot") || sibling.classList.contains("bcl-menu__foot") || sibling.classList.contains("bcl-menu__actions"))) {
        lastBoundary = sibling;
        break;
      }
      sibling = sibling.nextElementSibling;
    }

    sections.forEach(function (heading, index) {
      var stop = sections[index + 1] || lastBoundary;
      var details = document.createElement("details");
      var summary = document.createElement("summary");
      var panel = document.createElement("div");
      details.className = "bcl-menu__group";
      summary.className = "bcl-menu__summary";
      panel.className = "bcl-menu__panel";
      if (index === 0) details.open = true;
      details.appendChild(summary);
      details.appendChild(panel);
      menu.insertBefore(details, heading);
      summary.appendChild(heading);
      while (details.nextSibling && details.nextSibling !== stop) panel.appendChild(details.nextSibling);
    });
    menu.setAttribute("data-bcl-menu-disclosure", "1");
  }

  function initArticleMenuNavigation(root) {
    var host = root || document.querySelector(".blog-item-content");
    if (!host) return;
    var menus = [].slice.call(host.querySelectorAll(".bcl-menu"));
    if (!menus.length) return;

    menus.forEach(function (menu, index) {
      if (!menu.id) {
        var base = index ? "bcl-menu-" + (index + 1) : "bcl-menu";
        var id = base, suffix = 2;
        while (document.getElementById(id) && document.getElementById(id) !== menu) id = base + "-" + suffix++;
        menu.id = id;
      }
      enhanceLargeLegacyMenu(menu);
    });

    if (host.querySelector(".bcl-article-jump")) return;
    var paragraphs = host.querySelectorAll("p");
    var firstParagraph = null;
    for (var i = 0; i < paragraphs.length; i++) {
      var paragraph = paragraphs[i];
      if ((!paragraph.closest || !paragraph.closest(".bcl-menu")) && !paragraph.classList.contains("bcl-article-reviewed") && !paragraph.classList.contains("bcl-draft-state")) {
        firstParagraph = paragraph;
        break;
      }
    }
    if (!firstParagraph || !firstParagraph.parentNode) return;

    var jump = document.createElement("p");
    var link = document.createElement("a");
    jump.className = "bcl-article-jump";
    jump.setAttribute("data-bcl-generated-menu-jump", "1");
    link.setAttribute("href", "#" + menus[0].id);
    link.textContent = articleMenuJumpLabel(menus[0]);
    jump.appendChild(link);
    firstParagraph.parentNode.insertBefore(jump, firstParagraph.nextSibling);
  }

  function pageHeadingForPath(pathname) {
    var path = String(pathname || "").replace(/\/$/, "");
    if (path === "/contact") return "Contact and submit";
    if (path === "/jobs") return "Jobs in the San Lorenzo Valley";
    if (path === "/rentals") return "Rentals in the San Lorenzo Valley";
    if (path === "/around-town") return "Around Town";
    var category = path.match(/^\/around-town\/category\/(.+)$/);
    if (category) return decodeURIComponent(category[1].replace(/\+/g, " ")) + " articles";
    return "";
  }

  /* Around Town had no way to browse by category. The only route in was the
     category link printed under a post you had already found, so a reader who
     wanted "the business spotlights" had to stumble onto one first. This adds
     the strip, reusing the directory's chip idiom so the two browse surfaces
     read as one system.

     No counts here, unlike the directory chips: those are computed from the
     feed the same code renders, whereas a category total lives in Squarespace's
     paginated listing and could only be guessed at. A guessed number on a live
     page is worse than no number. */
  function categoryPathOf(pathname) {
    var m = String(pathname || "").replace(/\/$/, "").match(/^\/around-town\/category\/(.+)$/);
    return m ? m[1] : "";
  }

  // Squarespace gives all ten filtered URLs the parent collection's settings,
  // but emits an empty meta description. Respect native copy if it is added.
  var categoryDescriptions = {
    "Mountain Living": "Practical guides to living in the Santa Cruz Mountains, from preparing for winter storms and outages to hiring a contractor in Boulder Creek.",
    "Business Spotlights": "Meet the people behind Boulder Creek shops, restaurants and local services. Read their stories in interviews from the San Lorenzo Valley.",
    "Community Life": "Get to know Boulder Creek through its galleries, gathering places, volunteer groups and the people who bring neighbors together.",
    "Local News": "Read Boulder Creek Local reporting on jobs, businesses and changes affecting the San Lorenzo Valley, with local data and context.",
    "Events": "Explore Boulder Creek events and traditions, from First Friday to fire department fundraisers. Find stories about past celebrations and annual gatherings.",
    "Local Guides": "Find practical Boulder Creek guides to local shops, family activities, everyday errands and services in the San Lorenzo Valley.",
    "Outdoors": "Plan a walk or day trip near Boulder Creek with guides to local parks, redwood trails and visiting Big Basin in the Santa Cruz Mountains.",
    "Business Overviews": "Browse the Boulder Creek Local archive for business overviews. For individual shops, restaurants and services, visit the business directory.",
    "Town & History": "Explore Boulder Creek history through stories about the railroad, logging towns, Big Basin and the people of the San Lorenzo Valley.",
    "Food": "Find places to eat in Boulder Creek, from pizza and bakeries to coffee shops. Explore local restaurant guides, takeout and delivery options."
  };

  function setCategoryDescription(doc, pathname) {
    var raw = categoryPathOf(pathname);
    if (!raw) return;
    var category;
    try { category = decodeURIComponent(raw.replace(/\+/g, " ")); }
    catch (_) { return; }
    if (!Object.prototype.hasOwnProperty.call(categoryDescriptions, category)) return;
    var meta = doc.head.querySelector('meta[name="description" i]');
    if (meta && (meta.content || "").trim()) return;
    if (!meta) {
      meta = doc.createElement("meta");
      meta.name = "description";
      doc.head.appendChild(meta);
    }
    meta.content = categoryDescriptions[category];
  }

  function buildCategoryStrip(cats, activeSlug) {
    var out = '<a class="bcl-chip' + (activeSlug ? "" : " is-on") + '" href="/around-town"' +
      (activeSlug ? "" : ' aria-current="page"') + ">All stories</a>";
    (cats || []).forEach(function (c) {
      if (!c || !c.name || !c.url) return;
      /* Compared on the encoded tail, because the live URL is the only form
         both sides are guaranteed to agree on. */
      var slug = String(c.url).replace(/^.*\/category\//, "");
      var on = !!activeSlug && slug.toLowerCase() === activeSlug.toLowerCase();
      out += '<a class="bcl-chip' + (on ? " is-on" : "") + '" href="' + esc(c.url) + '"' +
        (on ? ' aria-current="page"' : "") + ">" + esc(c.name) + "</a>";
    });
    return out;
  }

  /* The archive's one-line description, from categories.json. Squarespace has no
     per-category description field, so category pages otherwise ship an empty
     meta description. Matched on the same encoded tail as the strip. */
  function categoryDescriptionFor(cats, activeSlug) {
    if (!activeSlug) return "";
    var hit = (cats || []).filter(function (c) {
      return c && c.url && String(c.url).replace(/^.*\/category\//, "").toLowerCase() === activeSlug.toLowerCase();
    })[0];
    return hit && hit.description ? String(hit.description) : "";
  }
  function setDescriptionMeta(text) {
    if (!text) return;
    [["name", "description"], ["property", "og:description"]].forEach(function (pair) {
      var meta = document.querySelector("meta[" + pair[0] + '="' + pair[1] + '"]');
      if (!meta) { meta = document.createElement("meta"); meta.setAttribute(pair[0], pair[1]); document.head.appendChild(meta); }
      if (!meta.getAttribute("content")) meta.setAttribute("content", text);
    });
  }

/* Local preparation. Call after native DOM readiness and again after initRain's
   successful root.innerHTML assignment. Does not alter existing page copy. */
function bclSectionJumpSpecs(rootId) {
  var specs = {
    'bcl-mountain-status': [
      ['Current mountain snapshot', 'Current snapshot', 'bcl-jump-snapshot'],
      ['How to read this page', 'Reading the panels', 'bcl-jump-status-guide'],
      ['When a panel says unavailable', 'Unavailable data', 'bcl-jump-unavailable'],
      ['Questions we get', 'Questions', 'bcl-jump-status-questions'],
      ['Official information', 'Official sources', 'bcl-jump-official']
    ],
    'bcl-rain': [
      ['This water year against the record', 'This water year', 'bcl-jump-rain-season'],
      ['Every water year on record', 'Compare years', 'bcl-jump-rain-years'],
      ['Storms this water year', 'Storm totals', 'bcl-jump-rain-storms'],
      ['How this is measured, and where it is silent', 'Sources & gaps', 'bcl-jump-rain-method']
    ],
    'bcl-legal': [
      ['Terms of Use', 'Terms of Use', 'bcl-jump-terms'],
      ['Privacy Policy', 'Privacy Policy', 'bcl-jump-privacy'],
      ['Publishing submissions', 'Your submissions', 'bcl-jump-submission-privacy'],
      ['Cookies and choices', 'Cookie choices', 'bcl-jump-cookies'],
      ['Your questions and requests', 'Privacy requests', 'bcl-jump-privacy-requests']
    ]
  };
  return specs[rootId] || [];
}

function initBclSectionJumps(doc) {
  doc = doc || document;
  ['bcl-mountain-status', 'bcl-rain', 'bcl-legal'].forEach(function (rootId) {
    var root = doc.getElementById(rootId);
    if (!root) return;
    var host = root.querySelector('.bcl-hero .bcl-wrap') || root.querySelector('.bcl-rain-hero');
    if (!host) return;
    var headings = Array.prototype.slice.call(root.querySelectorAll('h2,h3'));
    var items = bclSectionJumpSpecs(rootId).map(function (spec) {
      var heading = headings.find(function (el) {
        return el.textContent.replace(/\s+/g, ' ').trim() === spec[0];
      });
      if (!heading) return null;
      // Respect incumbent IDs and never create a duplicate elsewhere in the page.
      if (!heading.id) {
        var id = spec[2], suffix = 2;
        while (doc.getElementById(id)) id = spec[2] + '-' + suffix++;
        heading.id = id;
      }
      heading.classList.add('bcl-section-jump-target');
      return { id: heading.id, label: spec[1] };
    }).filter(Boolean);
    var previous = root.querySelector('nav[data-bcl-section-jumps]');
    // Rain's crawlable fallback has different headings. It keeps its full
    // content, without dead links or a misleading partial chart navigation.
    if (items.length < 2) { if (previous) previous.remove(); return; }
    var signature = JSON.stringify(items);
    if (previous && previous.getAttribute('data-bcl-jump-signature') === signature) return;
    if (previous) previous.remove();
    var nav = doc.createElement('nav');
    nav.className = 'bcl-section-jumps';
    nav.setAttribute('data-bcl-section-jumps', '');
    nav.setAttribute('data-bcl-jump-signature', signature);
    nav.setAttribute('aria-label', 'On this page');
    items.forEach(function (item) {
      var a = doc.createElement('a');
      a.href = '#' + item.id;
      a.textContent = item.label;
      nav.appendChild(a);
    });
    host.appendChild(nav);
  });
}

  function initCategoryNav() {
    var path = location.pathname.replace(/\/$/, "");
    var activeSlug = categoryPathOf(path);
    if (path !== "/around-town" && !activeSlug) return;
    /* The listing container varies by Squarespace layout, so try the one this
       site actually uses first and fall back rather than assuming. */
    var host = document.querySelector(".blog-masonry-wrapper, .blog-basic-grid, .blog-side-by-side, .blog-single-column");
    if (!host) {
      var first = document.querySelector(".blog-item");
      host = first && first.parentElement;
    }
    if (!host || !host.parentNode) return;
    fetchJSON(REPO + "/data/categories.json").then(function (data) {
      var cats = (data && data.categories) || [];
      if (!cats.length) return; /* Never render an empty strip. */
      var nav = document.createElement("nav");
      /* Deliberately NOT class "bcl-tool": the header injection gives that class
         overflow:hidden, which would clip the strip's own overflow-x scroller on
         a phone. It gets its own font and spacing instead. */
      nav.className = "bcl-catnav";
      nav.setAttribute("aria-label", "Browse Around Town by category");
      nav.innerHTML = buildCategoryStrip(cats, activeSlug);
      host.parentNode.insertBefore(nav, host);
      var desc = categoryDescriptionFor(cats, activeSlug);
      if (desc) {
        var intro = document.createElement("p");
        intro.className = "bcl-catnav-intro";
        intro.textContent = desc;
        host.parentNode.insertBefore(intro, host);
        setDescriptionMeta(desc);
        if (!host.querySelector("article") && host.classList.contains("blog-masonry-wrapper")) {
          var message = document.createElement("p");
          message.className = "bcl-catnav-intro";
          message.appendChild(document.createTextNode("No stories are published in this category yet. "));
          var back = document.createElement("a");
          back.href = "/around-town";
          back.textContent = "Browse all Around Town stories";
          message.appendChild(back);
          host.parentNode.insertBefore(message, host);
        }
      }
    }).catch(function () {
      /* A missing feed leaves the page exactly as Squarespace served it. */
    });
  }

  function repairPageHeadings() {
    var path = location.pathname.replace(/\/$/, "");
    if (path === "/file-uploads") upsertRobots("noindex, nofollow");

    /* A block here used to demote listing-card h1s, selecting "h1.entry-title".
       Removed 2026-08-02: the cards ship "h1.blog-title", so the selector matched
       nothing on /around-town (verified on the live page: 0 entry-title, 21
       blog-title). It was not merely dead but armed - had it ever matched, it
       replaced each card's visible title with a HIDDEN slug, blanking the
       listing. Do not "fix" it by repointing it at .blog-title for that reason.
       The underlying issue (21 h1s in the SERVED html, which is what crawlers
       read whether or not any script runs) is a template-level problem and is
       still open; client-side demotion would not have solved it anyway. */

    var title = pageHeadingForPath(path);
    if (title && ![].slice.call(document.querySelectorAll("h1")).some(function (h) { return h.textContent.trim(); })) {
      ensureHiddenHeading(title);
    }
  }

  function repairKnownLinks() {
    [].slice.call(document.querySelectorAll('a[href="https://www.bcrpd.org/kids-classes"]')).forEach(function (link) {
      link.href = "https://www.bcrpd.org/kids-classes";
    });
  }
  /* The widget pages (Food, Directory, Events, Submit) shipped with build
     scaffolding that reads oddly for visitors: placeholder "... slot" labels,
     redundant intro boxes wrapping each tool, a "Before you go" aside, and
     generic blurb-card sections ("Planned categories" / Breakfast-Lunch-
     Dinner) sitting AFTER the live listings. Strip them at runtime so each
     page is just the tool plus genuinely useful context. Idempotent, so a
     clean re-paste of the fixed source simply no-ops. */
  function repairEmbedScaffolding() {
    // Site-wide: remove placeholder "... slot" labels (e.g. "Submission form
    // slot"). Unusual enough that only build scaffolding matches.
    [].slice.call(document.querySelectorAll(".bcl-label")).forEach(function (lbl) {
      if (/\bslot\b/i.test(lbl.textContent || "")) lbl.remove();
    });
    // Widget finders: drop the redundant intro box (tool head + any
    // heading/paragraph siblings that precede the mount).
    ["bcl-food", "bcl-directory", "bcl-events"].forEach(function (id) {
      var mount = document.getElementById(id);
      if (!mount) return;
      var tool = mount.closest(".bcl-tool");
      if (!tool) return;
      var head = tool.querySelector(".bcl-tool-head");
      if (head) head.remove();
      [].slice.call(mount.parentNode.children).forEach(function (n) {
        if (n !== mount && !(id === "bcl-food" && n.matches("details.seasonal, p.weekly-notice"))) n.remove();
      });
    });
    // /food only: drop the "Before you go" hero aside.
    var foodPage = document.getElementById("bcl-page-food");
    if (foodPage) {
      [].slice.call(foodPage.querySelectorAll(".bcl-hero .bcl-card, .bcl-hero aside")).forEach(function (n) { n.remove(); });
    }
    // Generic blurb-card sections after a widget add nothing actionable.
    // Remove the card grid + its dev-language head; keep any cross-link note
    // (drop the whole section only if nothing useful remains).
    var page = document.getElementById("bcl-page-food") || document.getElementById("bcl-page-directory") || document.getElementById("bcl-page-events");
    if (page) {
      [].slice.call(page.querySelectorAll(".bcl-section.bcl-cream")).forEach(function (sec) {
        var grid = sec.querySelector(".bcl-grid-3, .bcl-grid");
        if (!grid || sec.querySelectorAll("article.bcl-card").length < 2) return;
        grid.remove();
        var head = sec.querySelector(".bcl-section-head");
        if (head) head.remove();
        if (!sec.querySelector(".bcl-note")) sec.remove();
      });
    }
  }
  /* Consolidate duplicate emergency-service caveats while preserving the 911 pointer and official-source routing. Position and regex checks no-op on clean content. */
  function repairStatusPage() {
    var page = document.getElementById("bcl-mountain-status");
    if (!page) return;
    var heroNote = page.querySelector(".bcl-hero .bcl-note");
    /* One 911 line on this page: the Call 911 button in the shortcut row. */
    if (heroNote && /call 911/i.test(heroNote.textContent)) heroNote.remove();
    // Drop the trailing "does not report whether ... safe" defensive clause.
    [].slice.call(page.querySelectorAll(".bcl-note")).forEach(function (n) {
      n.innerHTML = n.innerHTML.replace(/\s*This page points to official sources;\s*it does not report whether any road, area, or condition is safe\.?/i, "");
    });
  }

  /* Residents page: consolidate redundant summaries and add a compact jump navigation. */
  var RES_JUMP_LABELS = {
    "new resident quick start": "Quick start",
    "trash, recycling, and green waste": "Trash & recycling",
    "water and power": "Water & power",
    "emergency readiness": "Emergency",
    "roads": "Roads",
    "schools and families": "Schools",
    "permits and building": "Permits",
    "internet and cell": "Internet & cell",
    "everyday places": "Everyday places"
  };
  /* The help row and situation groups replace top grids visually. Original grids remain available to crawlers and no-JavaScript readers. */
  var RES_GROUPS = [
    ["I just moved here", "Getting settled", [
      ["Six things for your first month", "#new-resident-checklist"],
      ["New resident quick-start", "/around-town/new-resident-quick-start-boulder-creek"],
      ["Moving to Boulder Creek", "/around-town/moving-to-boulder-creek"],
      ["What it costs to live here", "/around-town/cost-of-living-boulder-creek"]]],
    ["Running the house", "Household services", [
      ["Trash, recycling and the transfer station", "#res-trash-recycling-and-green-waste"],
      ["Water and power", "#res-water-and-power"],
      ["Internet and cell, canyon by canyon", "#res-internet-and-cell"],
      ["Septic basics", "/around-town/septic-basics-boulder-creek"],
      ["Find a local service", "/directory"]]],
    ["Kids and family", "Family life", [
      ["Schools and families", "#res-schools-and-families"],
      ["Childcare, start here", "/around-town/childcare-boulder-creek"],
      ["Library, post office and rec", "#res-everyday-places"],
      ["Kids' activities", "/around-town/kids-activities-boulder-creek"]]],
    ["Before the season turns", "Roads and preparedness", [
      ["Who maintains which road", "#res-roads"],
      ["Storm and fire season prep", "#res-emergency-readiness"],
      ["Set up CruzAware alerts", "/around-town/cruzaware-setup-guide"],
      ["Check before you build or cut", "#res-permits-and-building"]]],
    ["Being part of it", "Getting involved", [
      ["Events this week", "/events"],
      ["Give Back", "/give-back"],
      ["Jobs and rentals", "/jobs"],
      ["Tell us what would help", "/contact"]]]
  ];

  function residentsHelpHTML() {
    return '<div class="bcl-wrap"><div class="bcl-res-help"><p class="bcl-res-help-k">Need help now</p>' +
      '<div class="bcl-res-help-row">' +
      '<a class="is-911" href="tel:911">Emergency: 911</a>' +
      '<a href="https://pgealerts.alerts.pge.com/outagecenter/">Power out</a>' +
      '<a href="https://protect.genasys.com/">Know your evacuation zone</a>' +
      '<a href="https://reports.bouldercreeklocal.com/community-reports">Lost or found pet</a>' +
      '</div><a class="bcl-res-help-status" href="/mountain-status">Mountain Status &rarr;</a></div></div>';
  }

  function residentsGroupsHTML(groups) {
    return '<div class="bcl-wrap"><div class="bcl-res-groups">' + (groups || RES_GROUPS).map(function (g) {
      return '<div class="bcl-res-group"><p class="bcl-res-group-k">' + esc(g[0]) + '</p><h2>' + esc(g[1]) + '</h2><ul>' +
        g[2].map(function (l) { return '<li><a href="' + esc(l[1]) + '">' + esc(l[0]) + '</a></li>'; }).join("") + '</ul></div>';
    }).join("") + '</div></div>';
  }

  var RES_RETARGET = { "#newcomer": "#new-resident-checklist" };

  function openResidentsTarget(hash) {
    if (!hash || hash.charAt(0) !== "#") return;
    var el = document.getElementById(hash.slice(1));
    if (!el) return;
    var d = el.tagName === "DETAILS" ? el : (el.closest ? el.closest("details") : null);
    /* Some targets (like #new-resident-checklist) are a group wrapper around
       their details, so open the first details inside instead. */
    if (!d && el.querySelector) d = el.querySelector("details");
    if (d) d.open = true;
    if (el.scrollIntoView) el.scrollIntoView({ block: "start" });
  }

  function redesignResidentsPage(page) {
    if (!page || document.getElementById("bcl-res-help")) return;
    var hero = page.querySelector("section.hero, .bcl-hero");
    if (!hero || hero.parentNode !== page) return;
    var help = document.createElement("section");
    help.id = "bcl-res-help";
    help.className = "bcl-res-redesign";
    help.innerHTML = residentsHelpHTML();
    var groups = document.createElement("section");
    groups.id = "bcl-res-groups";
    groups.className = "bcl-res-redesign";
    groups.setAttribute("aria-label", "Resident resources by situation");
    groups.innerHTML = residentsGroupsHTML();
    page.insertBefore(help, hero.nextSibling);
    page.insertBefore(groups, help.nextSibling);
    [].slice.call(page.querySelectorAll("section.quick-paths, #newcomer, #before-you-go, section.newsletter.utility-strip")).forEach(function (el) {
      el.classList.add("bcl-res-superseded");
    });
    /* Links that pointed at a section now hidden go to its visible successor. */
    [].slice.call(page.querySelectorAll("a[href^='#']")).forEach(function (a) {
      var to = RES_RETARGET[a.getAttribute("href")];
      if (to) a.setAttribute("href", to);
    });
    page.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
      if (a) openResidentsTarget(a.getAttribute("href"));
    });
    if (location.hash) openResidentsTarget(location.hash);
    /* community-reports.js inserts its panel right after the hero, often after
       this runs; keep Need help and the groups directly under the hero. */
    function keepOrder() {
      if (hero.nextSibling !== help) page.insertBefore(help, hero.nextSibling);
      if (help.nextSibling !== groups) page.insertBefore(groups, help.nextSibling);
    }
    keepOrder();
    if (typeof MutationObserver === "function") {
      var mo = new MutationObserver(keepOrder);
      mo.observe(page, { childList: true });
      setTimeout(function () { mo.disconnect(); }, 30000);
    }
  }

  function repairResidentsPage() {
    var page = document.getElementById("bcl-residents");
    if (!page) return;
    // 1. Remove the hero verification box.
    var heroNote = page.querySelector(".bcl-hero .bcl-note");
    if (heroNote) heroNote.remove();
    // 2. Remove the redundant "Essential links" summary grid; 3. soften the
    //    Emergency-readiness intro line.
    [].slice.call(page.querySelectorAll("section.bcl-section")).forEach(function (s) {
      var k = s.querySelector(".bcl-kicker");
      var key = k ? k.textContent.trim().toLowerCase() : "";
      if (key === "essential links") { s.remove(); return; }
      if (key === "emergency readiness") {
        // The kicker is itself a <p>, so target the intro paragraph that is a
        // DIRECT child of the section head (not the kicker inside the inner div).
        var p = s.querySelector(".bcl-section-head > p");
        if (p) p.textContent = "Set these official programs up before you need them.";
      }
    });
    // 4. Build the jump-nav from the remaining content sections.
    var links = [];
    [].slice.call(page.querySelectorAll("section.bcl-section")).forEach(function (s) {
      var k = s.querySelector(".bcl-kicker");
      var label = k && RES_JUMP_LABELS[k.textContent.trim().toLowerCase()];
      if (!label) return;
      var id = "res-" + k.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      s.id = id;
      s.style.scrollMarginTop = "80px";
      links.push('<a href="#' + id + '">' + esc(label) + "</a>");
    });
    if (links.length) {
      var hero = page.querySelector(".bcl-hero");
      if (hero) {
        var nav = document.createElement("div");
        nav.className = "bcl-jumpnav-sec";
        nav.innerHTML = '<div class="bcl-wrap"><nav class="bcl-jumpnav" aria-label="On this page">' + links.join("") + "</nav></div>";
        hero.parentNode.insertBefore(nav, hero.nextSibling);
      }
    }
    redesignResidentsPage(page);
  }

  /* ---------- pointers to the printable guides ----------
     /downloads holds nine finished PDFs and, until 2026-08-19, nothing on the
     site linked to it. These are contextual pointers, placed where somebody is
     already reading about the thing the checklist covers, rather than a banner.
     Each one no-ops if its section is not on the page, and re-running boot()
     cannot double them up. */

  var DL_BASE = REPO + "/downloads/";

  function downloadNote(id, text) {
    var p = document.createElement("p");
    p.className = "bcl-note bcl-dl-note";
    p.id = id;
    p.innerHTML = text;
    return p;
  }

  function dlLink(file, label) {
    return '<a href="' + DL_BASE + file + '" target="_blank" rel="noopener">' + esc(label) + "</a>";
  }

  function initDownloadPointers() {
    var res = document.getElementById("bcl-residents");
    if (res && !document.getElementById("bcl-dl-res")) {
      [].slice.call(res.querySelectorAll("section.bcl-section")).forEach(function (s) {
        var k = s.querySelector(".bcl-kicker");
        var key = k ? k.textContent.trim().toLowerCase() : "";
        if (key === "emergency readiness" && !document.getElementById("bcl-dl-res")) {
          s.appendChild(downloadNote("bcl-dl-res",
            "Printable versions, one page each, made for the inside of a cupboard door: " +
            dlLink("Boulder_Creek_Wildfire_Go_Bag_Checklist.pdf", "wildfire go bag") + ", " +
            dlLink("Boulder_Creek_Defensible_Space_Checklist.pdf", "defensible space") + ", " +
            dlLink("Boulder_Creek_Winter_Storm_and_Outage_Checklist.pdf", "winter storm and outage") + " and " +
            dlLink("Boulder_Creek_Emergency_Contacts.pdf", "emergency contacts") + '. All nine are on the <a href="/downloads">printable guides page</a>.'));
        }
        if (key === "new resident quick start" && !document.getElementById("bcl-dl-res-new")) {
          s.appendChild(downloadNote("bcl-dl-res-new",
            "There is a printable version of this: " +
            dlLink("New_Resident_Quick_Start.pdf", "New Resident Quick Start") +
            ', with the rest of the checklists on the <a href="/downloads">printable guides page</a>.'));
        }
      });
    }

    var status = document.getElementById("bcl-mountain-status");
    if (status && !document.getElementById("bcl-dl-status")) {
      /* Append inside .bcl-wrap: interior heroes use flex layout, so appending to the section would create an unintended sibling and reduce heading width. */
      var hero = status.querySelector(".bcl-hero .bcl-wrap");
      if (hero) {
        hero.appendChild(downloadNote("bcl-dl-status",
          "Power and cell service go out here, and this page goes with them. Print the " +
          dlLink("Boulder_Creek_Emergency_Contacts.pdf", "emergency contacts sheet") + " and the " +
          dlLink("Boulder_Creek_Winter_Storm_and_Outage_Checklist.pdf", "winter storm and outage checklist") +
          ' before you need them, or take the <a href="/downloads">whole set</a>.'));
      }
    }
  }

  /* ---------- homepage refresh ---------- */

  var EXPLORE_TILES = [
    ["mountain", "Mountain Status", "Weather, roads, smoke, and outages, with official sources.", "/mountain-status"],
    ["calendar", "Events", "Community gatherings, music, markets, and workshops.", "/events"],
    ["pin", "Directory", "Local services, shops, organizations, and contacts.", "/directory"],
    ["fork", "Food & Drink", "Restaurants, coffee, markets, and places to gather.", "/food"],
    ["house", "Resident Resources", "Utilities, preparedness, schools, and mountain life.", "/residents"],
    ["map", "Visit", "Plan a respectful visit to town and the redwoods.", "/visit"]
  ];
  var EXPLORE_ICONS = {
    mountain: '<path d="M3 20l6-11 4 6 2-3 6 8z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/>',
    pin: '<path d="M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/>',
    fork: '<path d="M7 3v8a2 2 0 004 0V3M9 11v10M17 3c-1.5 0-2.5 2-2.5 5s1 4 2.5 4 2.5-1 2.5-4-1-5-2.5-5zM17 16v5"/>',
    house: '<path d="M4 11l8-7 8 7M6 10v10h12V10"/>',
    map: '<path d="M9 4L4 6v14l5-2 6 2 5-2V4l-5 2-6-2zM9 4v14M15 6v14"/>'
  };
  function exploreIcon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + EXPLORE_ICONS[name] + "</svg>";
  }

  /* Pull published Around Town posts (title, watercolor header, date) straight
     from the live blog collection so the homepage and article pages stay
     current on their own. Same-origin JSON, so no CORS and no data upkeep. */

  var CARD_MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function blogItemsFrom(data) {
    return (data.items || []).filter(function (it) { return it && it.assetUrl && it.urlId; });
  }

  /* Squarespace pages the blog JSON, so walk it with the publishOn cursor until
     the collection runs out or the page budget does. */
  function fetchBlogItems(maxPages) {
    var out = [];
    function step(offset, page) {
      var url = "/around-town?format=json" + (offset ? "&offset=" + offset : "");
      return fetch(url, { credentials: "same-origin" })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          var items = blogItemsFrom(data);
          out = out.concat(items);
          var last = (data.items || [])[(data.items || []).length - 1];
          var more = data.pagination && data.pagination.nextPage;
          if (page + 1 >= maxPages || !more || !last || !last.publishOn) return out;
          return step(last.publishOn, page + 1);
        });
    }
    return step(0, 0);
  }

  function articleCardHTML(it) {
    var title = (it.seoData && it.seoData.seoTitle) || it.title || prettifySlug(it.urlId);
    var cat = (it.categories && it.categories[0]) || "Around Town";
    // The watercolor card already carries the title, so show a one-line
    // summary here instead of repeating it (title moves to the img alt).
    var summary = (it.seoData && it.seoData.seoDescription) || String(it.excerpt || "").replace(/<[^>]*>/g, "").trim();
    var d = new Date(it.publishOn || 0);
    var date = CARD_MONS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear();
    var url = it.fullUrl || ("/around-town/" + it.urlId);
    var img = it.assetUrl + (it.assetUrl.indexOf("?") < 0 ? "?format=750w" : "");
    return '<a class="bcl-recent-card" href="' + esc(url) + '">' +
      '<div class="bcl-recent-img"><img src="' + esc(img) + '" alt="' + esc(title) + '" loading="lazy"></div>' +
      '<div class="bcl-recent-body">' +
      '<span class="bcl-recent-cat">' + esc(cat) + "</span>" +
      '<p class="bcl-recent-sum">' + esc(summary) + "</p>" +
      '<span class="bcl-recent-date">' + esc(date) + " &middot; Around Town</span>" +
      "</div></a>";
  }

  /* The homepage features this week's spotlight in its own card, so the
     Latest strip skips that post and shows the next one instead. Either fetch
     can land first; whichever lands second redraws the strip. */
  var recentState = { root: null, items: null };
  function featuredSpotSlug() {
    var a = document.querySelector("#bcl-home-spotlight a.bcl-spot");
    var m = a && String(a.getAttribute("href") || "").match(/\/around-town\/([^\/?#]+)/);
    return m ? m[1] : "";
  }
  // These 2026 promotions remain searchable in Around Town. Filter only
  // the homepage strip, before taking its three most recent stories.
  function homeRecentArticles(items, skip) {
    var retired = ["boulder-creek-stocking-stuffers-2026", "christmas-tree-farms-near-boulder-creek",
      "boulder-creek-holiday-events", "shop-local-holiday-gift-guide-boulder-creek"];
    return items.filter(function (it) {
      return it.urlId !== skip && retired.indexOf(it.urlId) === -1;
    }).sort(function (a, b) { return (b.publishOn || 0) - (a.publishOn || 0); }).slice(0, 3);
  }

  function drawRecentArticles() {
    var root = recentState.root, items = recentState.items;
    if (!root || !items) return;
    var skip = featuredSpotSlug();
    var newest = homeRecentArticles(items, skip);
    if (!newest.length) throw new Error("no items");
    root.innerHTML = newest.map(articleCardHTML).join("");
  }

  function initRecentArticles(root) {
    if (!root) return;
    fetchBlogItems(1)
      .then(function (items) {
        recentState.root = root;
        recentState.items = items;
        drawRecentArticles();
      })
      .catch(function () {
        // If the feed is unavailable, drop the whole section rather than show an empty block.
        var sec = root.closest(".bcl-section");
        if (sec) sec.remove();
      });
  }

  /* ---------- related articles (bottom of an Around Town post) ---------- */

  /* Rank by how many categories/tags a post shares with the one being read, then
     by recency. Returns [] when there is nothing else published to point at. */
  function pickRelatedArticles(items, currentSlug, n) {
    var rows = (items || []).filter(function (it) { return it && it.urlId && it.assetUrl; });
    var current = null;
    rows.forEach(function (it) { if (it.urlId === currentSlug) current = it; });
    var mine = ((current && current.categories) || []).concat((current && current.tags) || []);
    function shared(it) {
      var theirs = (it.categories || []).concat(it.tags || []);
      var hits = 0;
      for (var i = 0; i < theirs.length; i++) if (mine.indexOf(theirs[i]) > -1) hits++;
      return hits;
    }
    return rows
      .filter(function (it) { return it.urlId !== currentSlug; })
      .sort(function (a, b) {
        var d = shared(b) - shared(a);
        if (d) return d;
        return (b.publishOn || 0) - (a.publishOn || 0);
      })
      .slice(0, n);
  }

  function initRelatedArticles() {
    var slug = articleSlugFromPath(location.pathname);
    if (!slug) return;
    if (document.getElementById("bcl-related")) return;
    var target = document.querySelector(".blog-item-content");
    if (!target) return;

    fetchBlogItems(5).then(function (items) {
      var picks = pickRelatedArticles(items, slug, 3);
      if (!picks.length) return;
      var sec = document.createElement("section");
      sec.id = "bcl-related";
      sec.className = "bcl-related";
      sec.setAttribute("aria-label", "More Around Town stories");
      sec.innerHTML = '<p class="bcl-related-kicker">Keep reading</p><h2>More from Around Town</h2>' +
        '<div class="bcl-recent">' + picks.map(articleCardHTML).join("") + "</div>";
      var host = target.parentNode || target;
      var shareEnd = document.getElementById("bcl-share-end");
      if (host === target) target.appendChild(sec);
      else if (shareEnd && shareEnd.parentNode === host) host.insertBefore(sec, shareEnd.nextSibling);
      else host.insertBefore(sec, target.nextSibling);
    }).catch(function () {
      /* No feed, no recommendations. Leave the post as it is. */
    });
  }

  /* ---------- share bar ----------
     One row of plain links, no third-party script and no tracking pixel:
     Facebook's sharer URL, a mailto, and copy link. On a phone the first button
     opens the system share sheet, which is where Text, Nextdoor and WhatsApp
     live, so none of them needs its own button. The shared URL is the page's
     canonical address, so a filter or search state never leaks into a share. */

  var SHARE_ICONS = {
    share: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M13.5 21v-7.5H16l.4-3H13.5V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4a20 20 0 0 0-2.2-.1c-2.2 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21z"/></svg>',
    email: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>'
  };

  function shareCleanTitle(raw) {
    return String(raw == null ? "" : raw).replace(/\s+/g, " ")
      .replace(/\s*[|\u2013\u2014-]\s*Boulder Creek Local\s*$/i, "")
      .replace(/\s*\(Copy\)\s*$/i, "").trim();
  }

  /* Canonical when it names this site, otherwise the address being read.
     Query string and hash are always dropped. */
  function shareCanonicalUrl(canonicalHref, loc) {
    var origin = loc.origin || (loc.protocol + "//" + loc.host);
    if (canonicalHref) {
      try {
        var u = new URL(canonicalHref, origin);
        if (/(^|\.)bouldercreeklocal\.com$/i.test(u.hostname)) return u.origin + u.pathname;
      } catch (err) { /* fall through to the page address */ }
    }
    return origin + loc.pathname;
  }

  function shareUrlAtAction(baseUrl, loc) {
    var path = String((loc && loc.pathname) || "");
    if (!/^\/(?:directory|food)\/?$/.test(path)) return baseUrl;
    var origin = loc.origin || (loc.protocol + "//" + loc.host);
    return origin + path + (loc.search || "") + (loc.hash || "");
  }

  function updateShareBarLinks(bar, url, title) {
    if (!bar || !bar.querySelectorAll) return;
    var links = shareLinks(url, title);
    [].slice.call(bar.querySelectorAll('[data-share="facebook"],[data-share="email"],[data-share="gmail"],[data-share="outlook"],[data-share="yahoo"],[data-share="mail_app"]')).forEach(function (node) {
      var method = node.getAttribute("data-share");
      node.setAttribute("href", method === "mail_app" ? links.email : links[method]);
    });
  }

  function syncMountedShareLinks() {
    if (typeof document === "undefined" || typeof location === "undefined") return;
    [].slice.call(document.querySelectorAll(".bcl-share[data-share-base-url]")).forEach(function (bar) {
      var baseUrl = bar.getAttribute("data-share-base-url") || "";
      var title = bar.getAttribute("data-share-title") || "Boulder Creek Local";
      updateShareBarLinks(bar, shareUrlAtAction(baseUrl, location), title);
    });
  }

  /* A mailto does nothing on a computer with no mail program registered, which
     is most people who read mail in a browser (reported 2026-09-13 on Windows
     Chrome). So computers also get webmail compose pages to choose from. */
  function shareLinks(url, title) {
    var t = title || "Boulder Creek Local";
    var subject = encodeURIComponent(t);
    var body = encodeURIComponent("Thought you might like this from Boulder Creek Local.\n\n" + t + "\n" + url);
    return {
      facebook: "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url),
      email: "mailto:?subject=" + subject + "&body=" + body,
      gmail: "https://mail.google.com/mail/?view=cm&fs=1&su=" + subject + "&body=" + body,
      outlook: "https://outlook.live.com/mail/0/deeplink/compose?subject=" + subject + "&body=" + body,
      yahoo: "https://compose.mail.yahoo.com/?subject=" + subject + "&body=" + body
    };
  }

  function shareBarHTML(id, url, title, opts) {
    opts = opts || {};
    var links = shareLinks(url, title);
    return '<div class="bcl-share' + (opts.cls ? " " + esc(opts.cls) : "") + '" id="' + esc(id) +
      '" role="group" aria-label="Share this page">' +
      (opts.native
        ? '<button type="button" class="bcl-share-btn is-primary" data-share="native">' + SHARE_ICONS.share + "Share</button>"
        : '<span class="bcl-share-label">Share</span>') +
      '<a class="bcl-share-btn" data-share="facebook" href="' + esc(links.facebook) + '" target="_blank" rel="noopener">' +
      SHARE_ICONS.facebook + "Facebook</a>" +
      '<a class="bcl-share-btn" data-share="email" href="' + esc(links.email) + '"' +
      (opts.native ? "" : ' aria-expanded="false" aria-controls="' + esc(id) + '-mail"') + ">" + SHARE_ICONS.email + "Email</a>" +
      /* The system sheet already offers Copy, so phones get one row of three. */
      (opts.native ? "" : '<button type="button" class="bcl-share-btn" data-share="copy">' + SHARE_ICONS.copy + "Copy link</button>") +
      '<span class="bcl-share-status" role="status" aria-live="polite"></span>' +
      (opts.native ? "" :
        '<div class="bcl-share-mail" id="' + esc(id) + '-mail" hidden><span>Send with</span>' +
        '<a data-share="gmail" href="' + esc(links.gmail) + '" target="_blank" rel="noopener">Gmail</a>' +
        '<a data-share="outlook" href="' + esc(links.outlook) + '" target="_blank" rel="noopener">Outlook</a>' +
        '<a data-share="yahoo" href="' + esc(links.yahoo) + '" target="_blank" rel="noopener">Yahoo Mail</a>' +
        '<a data-share="mail_app" href="' + esc(links.email) + '">Email app</a></div>') +
      "</div>";
  }

  /* The system sheet only on touch screens: desktop browsers expose
     navigator.share too, but their sheet offers little beyond the row itself. */
  function shareHasNative() {
    try {
      return typeof navigator.share === "function" && !!window.matchMedia &&
        window.matchMedia("(pointer: coarse)").matches;
    } catch (err) { return false; }
  }

  function shareCopy(text) {
    function fallback() {
      return new Promise(function (resolve, reject) {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:absolute;left:-9999px;top:0;";
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
        ta.remove();
        if (ok) resolve(); else reject(new Error("copy failed"));
      });
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }

  function wireShareBar(bar, url, title, surface) {
    var status = bar.querySelector(".bcl-share-status");
    function say(msg) {
      if (!status) return;
      status.textContent = msg;
      setTimeout(function () { if (status.textContent === msg) status.textContent = ""; }, 5000);
    }
    bar.addEventListener("click", function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest("[data-share]") : null;
      if (!btn || !bar.contains(btn)) return;
      var method = btn.getAttribute("data-share");
      var actionUrl = shareUrlAtAction(url, location);
      updateShareBarLinks(bar, actionUrl, title);
      var mail = bar.querySelector(".bcl-share-mail");
      /* On a computer, Email opens the choice row instead of a bare mailto. */
      if (method === "email" && mail) {
        ev.preventDefault();
        mail.hidden = !mail.hidden;
        btn.setAttribute("aria-expanded", mail.hidden ? "false" : "true");
        if (mail.hidden) return;
      }
      track("share", { method: method, content_type: surface, item_id: trackText(location.pathname) });
      if (method === "native") {
        navigator.share({ title: title, url: actionUrl }).catch(function () { /* dismissed */ });
      } else if (method === "copy") {
        shareCopy(actionUrl).then(function () { say("Link copied"); }, function () { say(actionUrl); });
      }
      /* Facebook and Email are ordinary links and navigate on their own. */
    });
  }

  function mountShareBar(id, parent, before, cls, surface) {
    if (!parent || document.getElementById(id)) return null;
    var canon = document.querySelector('link[rel="canonical"]');
    var og = document.querySelector('meta[property="og:title"]');
    var url = shareCanonicalUrl(canon ? canon.getAttribute("href") : "", location);
    var title = shareCleanTitle((og && og.getAttribute("content")) || document.title);
    var holder = document.createElement("div");
    holder.innerHTML = shareBarHTML(id, url, title, { native: shareHasNative(), cls: cls });
    var bar = holder.firstChild;
    bar.setAttribute("data-share-base-url", url);
    bar.setAttribute("data-share-title", title);
    parent.insertBefore(bar, before || null);
    wireShareBar(bar, url, title, surface);
    syncMountedShareLinks();
    return bar;
  }

  var SHARE_SKIP_PATHS = ["", "/contact", "/search"];

  /* Idempotent. Called from boot and again once the rain tracker has drawn,
     because initRain replaces its page shell, hero included. */
  function initShare() {
    if (typeof document === "undefined" || document.getElementById("bcl-home")) return;
    if (articleSlugFromPath(location.pathname)) {
      var target = document.querySelector(".blog-item-content");
      if (!target) return;
      var hero = document.getElementById("bcl-article-header");
      mountShareBar("bcl-share-top", target, hero ? hero.nextSibling : target.firstChild, "bcl-share-top", "article");
      if (target.parentNode) mountShareBar("bcl-share-end", target.parentNode, target.nextSibling, "bcl-share-end", "article");
      return;
    }
    if (SHARE_SKIP_PATHS.indexOf(location.pathname.replace(/\/$/, "")) >= 0) return;
    /* Design refresh Batch B: share buttons only on articles and On This Day. */
    if (location.pathname.replace(/\/$/, "").indexOf("/on-this-day") !== 0) return;
    var lede = document.querySelector(".bcl-rain-hero .bcl-hero-lede, .bcl-hero .bcl-hero-lede, .bcl-hub-v2 .hero-copy > p");
    /* Jobs and Rentals ship a kicker-and-title hero with no lede paragraph. */
    var host = lede ? lede.parentNode : document.querySelector(".bcl-hero > .bcl-wrap:not(.bcl-hero-grid)");
    if (!host) return;
    if (host.closest("#bcl-rain") && !host.closest(".bcl-rain-hero")) return;
    mountShareBar("bcl-share-page", host, null, "", "page");
  }

  /* ---------- homepage live board: next events, newest jobs, current rentals ---------- */

  function boardColumnHTML(heading, href, linkLabel, slotId) {
    return '<div class="bcl-board-col"><div class="bcl-board-head"><h3>' + esc(heading) +
      '</h3><a href="' + esc(href) + '">' + esc(linkLabel) + ' &rarr;</a></div>' +
      '<div id="' + esc(slotId) + '" class="bcl-board-list"></div></div>';
  }

  function boardRow(href, external, kick, title, meta) {
    return '<a class="bcl-bi" href="' + esc(href) + '"' + (external ? ' target="_blank" rel="noopener"' : "") + ">" +
      '<span class="bcl-bi-kick">' + esc(kick) + "</span>" +
      '<span class="bcl-bi-title">' + esc(title) + "</span>" +
      (meta ? '<span class="bcl-bi-meta">' + esc(meta) + "</span>" : "") + "</a>";
  }

  /* ISO date strings compare correctly as strings, so "still upcoming" is a
     plain >= against today's key. Multi-day events stay listed until they end.
     An event is a SPAN, so a run that has already opened sorts by when it
     CLOSES and sits ahead of the not-yet-started ones, the same rule the
     events page uses. Sorting the whole list by START would put a museum
     exhibit that opened in July at the top of "Happening next" under a
     three-week-old date. See evIsOngoing / evThroughChip. */
  function nextEvents(rows, todayKey, n, todayOpt) {
    todayKey = todayKey || eventTodayKey(todayOpt);
    return (rows || [])
      .filter(function (e) { return e && String(e.end || e.start || "").slice(0, 10) >= todayKey; })
      .sort(function (a, b) {
        var ao = evIsOngoing(a, todayKey), bo = evIsOngoing(b, todayKey);
        if (ao !== bo) return ao ? -1 : 1;
        if (ao && bo) return String(a.end).localeCompare(String(b.end));
        return String(a.start).localeCompare(String(b.start));
      })
      .slice(0, n);
  }

  /* True once an event's clock END has passed in Boulder Creek time. A row with
     no end time (a bar show listed only by its start) is kept for the day,
     because nothing on the page says when it is over. */
  function evHasEnded(e, nowOpt) {
    var end = evParts(e && e.end);
    if (!end || end.h == null) return false;
    var c = pacificClock(isDateLike(nowOpt) ? nowOpt : new Date());
    if (!c) return false;
    var endKey = end.y + "-" + pad2(end.mo) + "-" + pad2(end.d) + "T" + pad2(end.h) + ":" + pad2(end.mi || 0);
    var nowKey = c.year + "-" + pad2(c.month) + "-" + pad2(c.date) + "T" + pad2(c.hour) + ":" + pad2(c.minute);
    return endKey <= nowKey;
  }

  /* Homepage board only (2026-11-18). nextEvents puts every ongoing run first,
     which is right for the calendar page, but with two museum exhibits open the
     three homepage rows were two exhibits and a storytime that had ended at
     noon, and nothing for the weekend. Here dated events lead, one ongoing run
     keeps a place, and anything already over today is skipped. */
  function homeBoardEvents(rows, todayKey, n, nowOpt) {
    var live = nextEvents(rows, todayKey, (rows || []).length, nowOpt).filter(function (e) {
      return !evHasEnded(e, nowOpt);
    });
    var key = todayKey || eventTodayKey(nowOpt);
    var dated = [], ongoing = [];
    live.forEach(function (e) { (evIsOngoing(e, key) ? ongoing : dated).push(e); });
    var out = dated.slice(0, ongoing.length ? Math.max(n - 1, 0) : n);
    if (ongoing.length && out.length < n) out.push(ongoing[0]);
    var di = out.length - (ongoing.length ? 1 : 0), oi = 1;
    while (out.length < n && di < dated.length) out.splice(out.length - (ongoing.length ? 1 : 0), 0, dated[di++]);
    while (out.length < n && oi < ongoing.length) out.push(ongoing[oi++]);
    return out.slice(0, n);
  }

  /* Local jobs first; only widen to the extended commute if the valley is quiet. */
  function homeJobs(rows, n) {
    var local = filterJobs(rows, { tab: "local" });
    if (local.length >= n) return local.slice(0, n);
    return filterJobs(rows, { tab: "local", includeExtended: true }).slice(0, n);
  }

  /* Verified rentals first; fall back to the full list rather than showing nothing. */
  function homeRentals(rows, n) {
    var verified = filterRentals(rows, { verifiedOnly: true });
    if (verified.length >= n) return verified.slice(0, n);
    return filterRentals(rows, {}).slice(0, n);
  }

  /* Ongoing runs are labelled by their END date. Showing the start date of an
     exhibit that opened weeks ago is the single thing that made the homepage
     look like a dead feed (audit, 2026-08-18). */
  function homeEventRow(e, todayOpt) {
    var where = e.location ? String(e.location).split(",")[0] : "";
    var meta = [where, e.category, eventClosureNotice(e)].filter(Boolean).join(" · ");
    var kick = evIsOngoing(e, todayOpt) ? evThroughChip(e.end) : evDateChip(e.start);
    return boardRow(e.url || "/events", !!e.url, kick, e.title || "", meta);
  }

  function homeJobRow(job) {
    var meta = [job.work_mode === "remote" ? "Remote within California" : job.city, job.work_mode === "hybrid" ? "Hybrid" : "", job.employment_type, jobSalaryText(job)].filter(Boolean).join(" · ");
    return boardRow(job.canonical_url, true, job.employer_name || "", job.title || "", meta);
  }

  function homeRentalRow(rental) {
    /* A studio arrives as 0 bedrooms; "0 bd" reads like missing data (2026-09-13). */
    var beds = rental.bedrooms == null || rental.bedrooms === "" ? "" : (Number(rental.bedrooms) === 0 ? "Studio" : rental.bedrooms + " bd");
    var baths = rental.bathrooms != null ? rental.bathrooms + " ba" : "";
    var meta = [
      rental.monthly_rent ? rentalMoneyText(rental.monthly_rent) : "Contact for rent",
      beds, baths
    ].filter(Boolean).join(" · ");
    return boardRow(rental.canonical_url, true, rental.locality || rental.city || "", (rental.headline || "").replace(/^0+\s+/, ""), meta);
  }

  /* Shared loader for the three data-backed homepage strips. An empty feed states
     that plainly and a broken feed says it is unavailable; neither is an all-clear. */
  function fillHomeSlot(slotId, file, opts) {
    var slot = document.getElementById(slotId);
    if (!slot) return;
    slot.innerHTML = '<div class="bcl-count">' + esc(opts.loading) + "</div>";
    fetchJSON(REPO + "/data/" + file).then(function (data) {
      var rows = opts.pick(data[opts.key] || []);
      if (!rows.length) {
        slot.innerHTML = '<div class="bcl-unavailable">' + opts.empty + "</div>";
        return;
      }
      /* Called through a wrapper on purpose: Array.map hands the callback the
         INDEX as its second argument, and a card that takes an optional
         "today" would read that number as a date. That threw on rows 2 and 3
         and the whole column rendered as "isn't loading". */
      slot.innerHTML = rows.map(function (row) { return opts.card(row); }).join("");
    }).catch(function () {
      slot.innerHTML = '<div class="bcl-unavailable">' + esc(opts.label) +
        " isn't loading right now. That means the data is unavailable, not that there is nothing to show. " +
        '<a href="' + esc(opts.href) + '">Open the full ' + esc(opts.what) + "</a>.</div>";
    });
  }

  function initHomeBoard(home, after) {
    var today = eventTodayKey();

    var sec = document.createElement("section");
    sec.id = "bcl-home-board";
    sec.className = "bcl-section";
    sec.innerHTML = '<div class="bcl-wrap">' +
      '<div class="bcl-section-head"><div><p class="bcl-kicker">Updated every morning</p>' +
      "<h2>The local board</h2></div>" +
      '<p class="bcl-dim">Events, jobs and rentals in the San Lorenzo Valley and nearby communities. Check each listing with its source.</p></div>' +
      '<div class="bcl-board">' +
      boardColumnHTML("Happening next", "/events", "All events", "bcl-home-events") +
      boardColumnHTML("Recently added jobs", "/jobs", "All jobs", "bcl-home-jobs") +
      boardColumnHTML("Current rentals", "/rentals", "All rentals", "bcl-home-rentals") +
      "</div></div>";
    if (after && after.parentNode) after.parentNode.insertBefore(sec, after.nextSibling);
    else home.appendChild(sec);

    /* BCFD event band sits against the section edge and self-expires after its configured date. */
    if (Date.now() < Date.parse("2026-08-23T07:00:00Z") && !document.getElementById("bcl-promo-bbq") && sec.parentNode) {
      var promo = document.createElement("div");
      promo.id = "bcl-promo-bbq";
      promo.className = "bcl-promo-band";
      promo.innerHTML =
        '<div class="bcl-promo-inner">' +
        '<img class="bcl-promo-badge" src="' + REPO + '/promo/bcfd-badge.png" alt="">' +
        '<div class="bcl-promo-text">' +
        '<span class="bcl-promo-kicker">Boulder Creek Fire Department presents</span>' +
        '<span class="bcl-promo-title">Summer BBQ Dinner &amp; Dance</span>' +
        '<span class="bcl-promo-when">Saturday, <b>August 22</b> &middot; 5:30 to 11 p.m. &middot; $30 &middot; kids under 5 free</span>' +
        "</div>" +
        '<span class="bcl-promo-actions">' +
        '<a class="bcl-promo-btn" href="https://events.com/r/en_us/tickets/bcfd-summer-bbq-and-dance-boulder-creek-august-1064895" target="_blank" rel="noopener">Get Tickets</a>' +
        '<a class="bcl-promo-more" href="/around-town/bcvfd-summer-bbq-dance">Details</a>' +
        "</span></div>";
      sec.parentNode.insertBefore(promo, sec);
      loadPromoFont();
    }

    fillHomeSlot("bcl-home-events", "events.json", {
      key: "events", loading: "Loading events…", label: "The events calendar", href: "/events", what: "calendar",
      pick: function (rows) { return homeBoardEvents(rows, today, 3); },
      card: homeEventRow,
      empty: 'No verified upcoming events right now. Events appear here only after a person confirms the details with the organizer. <a href="/contact">Tell us about one</a>.'
    });
    fillHomeSlot("bcl-home-jobs", "jobs.json", {
      key: "jobs", loading: "Loading jobs…", label: "The jobs board", href: "/jobs", what: "jobs board",
      pick: function (rows) { return homeJobs(rows, 3); },
      card: homeJobRow,
      empty: 'No local job postings right now. <a href="/jobs">See remote and extended-commute roles</a>.'
    });
    fillHomeSlot("bcl-home-rentals", "rentals.json", {
      key: "rentals", loading: "Loading rentals…", label: "The rentals board", href: "/rentals", what: "rentals board",
      pick: function (rows) { return homeRentals(rows, 3); },
      card: homeRentalRow,
      empty: 'No San Lorenzo Valley rentals are listed right now. <a href="/contact">Suggest one</a>.'
    });

    return sec;
  }

  /* Homepage: add a visual "Latest from Around Town" strip, and fold the two
     redundant link-grid sections (plus the quick-links bar) into one Explore
     section. Runtime transform so the page code block stays untouched. */
  function initHome() {
    var home = document.getElementById("bcl-home");
    if (!home) return;
    /* The board and Around Town strips are appended, so a second run (a cached
       copy of this script, or a console-injected preview) would stack a duplicate
       of each. Clear our own prior work first. Explore is exempt: it replaces the
       static section it is built from, so it can never double. */
    ["bcl-home-board", "bcl-home-recent", "bcl-home-rain", "bcl-home-spotlight"].forEach(function (id) {
      var prior = document.getElementById(id);
      if (prior) prior.remove();
    });
    var sections = [].slice.call(home.querySelectorAll("section.bcl-section"));
    var usefulSec = sections.filter(function (s) {
      var k = s.querySelector(".bcl-kicker");
      return k && /useful today/i.test(k.textContent || "");
    })[0];
    var creamGrid = sections.filter(function (s) {
      return s.classList.contains("bcl-cream") && s.querySelector('a[href="/food"]') && s.querySelector('a[href="/visit"]');
    })[0];

    // The quick-links bar duplicates the Explore destinations; drop it.
    var strip = home.querySelector(".bcl-strip");
    if (strip) strip.remove();

    // Build the consolidated Explore section.
    var tiles = EXPLORE_TILES.map(function (t) {
      return '<a class="bcl-tile" href="' + t[3] + '">' +
        '<span class="bcl-tile-ico">' + exploreIcon(t[0]) + "</span>" +
        '<span class="bcl-tile-txt"><h3>' + esc(t[1]) + "</h3><p>" + esc(t[2]) + "</p></span></a>";
    }).join("");
    var exploreInner = '<div class="bcl-wrap"><div class="bcl-section-head"><div><h2>Explore Boulder Creek</h2></div><p class="bcl-dim">Where to start.</p></div><div class="bcl-explore">' + tiles + "</div></div>";

    var anchor = usefulSec || creamGrid;
    if (anchor) {
      var explore = document.createElement("section");
      explore.id = "bcl-home-explore";
      // Plain band: the live board above it already alternates into cream.
      explore.className = "bcl-section";
      explore.innerHTML = exploreInner;
      anchor.parentNode.replaceChild(explore, anchor);
    }
    if (creamGrid && creamGrid !== anchor) creamGrid.remove();

    /* Live board under the Today widget: events, jobs, rentals, then the latest
       Around Town posts. The homepage leads with what changed since yesterday. */
    var today = document.getElementById("bcl-today");
    var todaySec = today && today.closest("section");
    var lastBoardSec = todaySec ? initHomeBoard(home, todaySec) : null;

    var recent = document.createElement("section");
    recent.id = "bcl-home-recent";
    recent.className = "bcl-section bcl-cream";
    recent.innerHTML = '<div class="bcl-wrap"><div class="bcl-section-head"><div><p class="bcl-kicker">Fresh from the site</p><h2>Latest from Around Town</h2></div><a class="bcl-sec-viewall" href="/around-town">All articles &rarr;</a></div><div id="bcl-recent" class="bcl-recent"></div></div>';
    if (lastBoardSec && lastBoardSec.parentNode) {
      lastBoardSec.parentNode.insertBefore(recent, lastBoardSec.nextSibling);
    } else if (anchor && explore) {
      explore.parentNode.insertBefore(recent, explore);
    } else {
      home.appendChild(recent);
    }
    initRecentArticles(document.getElementById("bcl-recent"));

    /* Create the spotlight shell synchronously before asynchronous content arrives. This fixes ordering independently of fetch timing. Hide it until content is available and remove it on failure. */
    var spotSec = null;
    var pets = document.getElementById("bcl-missing-pets");
    if (lastBoardSec && lastBoardSec.parentNode) {
      spotSec = document.createElement("section");
      spotSec.id = "bcl-home-spotlight";
      spotSec.className = "bcl-section";
      spotSec.style.display = "none";
      /* Daily utility precedes the spotlight and board. Place the spotlight after whichever daily panel comes second. */
      var afterDaily = (pets && pets.parentNode === home) ? pets : todaySec;
      if (afterDaily && afterDaily.parentNode === lastBoardSec.parentNode) {
        afterDaily.parentNode.insertBefore(spotSec, afterDaily.nextSibling);
      } else {
        lastBoardSec.parentNode.insertBefore(spotSec, lastBoardSec.nextSibling);
      }
    }
    if (lastBoardSec) initHomeRainCard(lastBoardSec);
    initHomeSpotlight(home, spotSec);
    orderHomeDaily(home, todaySec, pets, spotSec);
  }

  /* Today leads the homepage; the missing-pets panel follows it as a one-line
     strip while it is empty (community-reports.js marks it .is-empty). The
     moment a pet is actually reported, the panel moves back above Today, so a
     live alert is never pushed down the page. Today-first is the default so an
     ordinary visit does not shift the layout after the reports load. */
  function homeDailyOrder(petsEmpty) {
    return petsEmpty === false ? ["pets", "today"] : ["today", "pets"];
  }

  function orderHomeDaily(home, todaySec, pets, spotSec) {
    if (!home || !todaySec || todaySec.parentNode !== home) return;
    /* community-reports.js inserts the panel right after the hero, often after
       this code has run, so wait for it rather than giving up. */
    if (!pets || pets.parentNode !== home) {
      if (typeof MutationObserver !== "function") return;
      var waiter = new MutationObserver(function () {
        var el = document.getElementById("bcl-missing-pets");
        if (el && el.parentNode === home) { waiter.disconnect(); orderHomeDaily(home, todaySec, el, spotSec); }
      });
      waiter.observe(home, { childList: true });
      setTimeout(function () { waiter.disconnect(); }, 30000);
      return;
    }
    function apply() {
      /* Only an explicit, rendered state counts as "not empty": a panel still
         loading has neither is-empty nor any report cards yet. */
      var hasReports = !pets.classList.contains("is-empty") && !!pets.querySelector(".bcl-reports-card");
      var order = homeDailyOrder(hasReports ? false : true);
      var first = order[0] === "today" ? todaySec : pets;
      var second = first === todaySec ? pets : todaySec;
      if (first.nextElementSibling !== second) home.insertBefore(second, first.nextSibling);
      if (first.previousElementSibling === second) home.insertBefore(first, second);
      if (spotSec && spotSec.parentNode === home && second.nextElementSibling !== spotSec) home.insertBefore(spotSec, second.nextSibling);
    }
    apply();
    if (typeof MutationObserver === "function") {
      new MutationObserver(apply).observe(pets, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
    }
  }

  /* Homepage rainfall card renders only with a usable season summary. Invalid or missing data produces no card. */
  function initHomeRainCard(afterSec) {
    if (!afterSec || !afterSec.parentNode) return;
    if (document.getElementById("bcl-home-rain")) return;

    loadRainRecord().then(function (payload) {
      var s = rainSeasonSummary(payload);
      // Both numbers must be real; the percentage is the comparison that gives
      // the total meaning, so half a card is not worth shipping.
      if (!s || s.toDate == null || s.pctOfNormal == null || s.wy !== rainWaterYear(rainPacificDay())) return;
      if (document.getElementById("bcl-home-rain")) return;

      var note = rainRankText(s.drier, s.years, s.floor);
      var sec = document.createElement("section");
      sec.id = "bcl-home-rain";
      sec.className = "bcl-section";
      sec.innerHTML = '<div class="bcl-wrap"><a class="bcl-raincard" href="/rain">' +
        '<span class="bcl-raincard-lab">Rain since October 1, water year ' + esc(String(s.wy || "")) + '</span>' +
        '<span class="bcl-raincard-val">' + esc(rainInches(s.toDate) + (s.floor ? " or more" : "")) + '</span>' +
        /* "of typical" carries no "by this date" because rainRankText already
           ends with it, and the two together read as a stutter. */
        /* "of the long-record median", never "of typical": the percentage flips
           meaning with the baseline (this year is 106% of the 1940-2023 median
           but only ~97% of the 1991-2020 normal), so the baseline has to be on
           the card or the headline claim is unfalsifiable. */
        '<span class="bcl-raincard-note">' + esc("Ben Lomond No. 4 through " + rainLongDate(s.through) + ". " + s.pctOfNormal + "% of the long-record median") +
        (note ? esc(", " + note) : esc(" by this date")) + '.</span>' +
        '<span class="bcl-raincard-go">See the rain tracker &rarr;</span>' +
        "</a></div>";
      afterSec.parentNode.insertBefore(sec, afterSec.nextSibling);
    }).catch(function () { /* no card, by design */ });
  }

  /* Homepage spotlight uses the dated data/spotlight.json schedule. Weeks start Thursday at 00:00 America/Los_Angeles for all readers, using rainPacificDay for DST-aware dates. Render only usable rows with a live article and image. Expire abandoned schedules after SPOTLIGHT_MAX_AGE_DAYS. */

  var SPOTLIGHT_FILE = "spotlight.json";
  var SPOTLIGHT_WEEK_DOW = 4; // Thursday, per the note above.
  /* Expire stale spotlight rows after SPOTLIGHT_MAX_AGE_DAYS, allowing gaps between scheduled rows. */
  var SPOTLIGHT_MAX_AGE_DAYS = 28;
  /* Validate slugs before including them in URL paths. */
  var SPOTLIGHT_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,120}$/;

  /* Return the Thursday starting the week containing dayKey. Normalize reader and schedule dates backward to the same week boundary. */
  function spotlightWeekStart(dayKey) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dayKey == null ? "" : dayKey));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = Date.UTC(y, mo - 1, d);
    var probe = new Date(t);
    /* Date.UTC rolls 2026-02-31 forward into March without complaint, so a
       round-trip is the only way to reject a date that does not exist. */
    if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
    var back = (probe.getUTCDay() - SPOTLIGHT_WEEK_DOW + 7) % 7;
    var start = new Date(t - back * 86400000);
    return start.getUTCFullYear() + "-" + pad2(start.getUTCMonth() + 1) + "-" + pad2(start.getUTCDate());
  }

  function spotlightRowIsUsable(row) {
    if (!row || typeof row !== "object") return false;
    if (typeof row.slug !== "string" || !SPOTLIGHT_SLUG_RE.test(row.slug)) return false;
    if (typeof row.business !== "string" || !row.business.trim()) return false;
    if (typeof row.blurb !== "string" || !row.blurb.trim()) return false;
    return spotlightWeekStart(row.week) != null;
  }

  /* Select the latest usable scheduled week at or before the current week, carrying it across gaps until expiry. Return null for malformed, future-only or expired schedules. */
  function spotlightPick(payload, dayKey) {
    var want = spotlightWeekStart(dayKey);
    if (!want) return null;
    var rows = payload && payload.schedule;
    if (Object.prototype.toString.call(rows) !== "[object Array]") return null;
    var best = null, bestWeek = null;
    for (var i = 0; i < rows.length; i++) {
      if (!spotlightRowIsUsable(rows[i])) continue;
      var w = spotlightWeekStart(rows[i].week);
      /* ISO dates sort correctly as strings, so no Date objects needed here. */
      if (w > want) continue;                       // not started yet
      if (bestWeek === null || w > bestWeek) { bestWeek = w; best = rows[i]; }
    }
    if (!best) return null;
    if (spotlightWeeksApart(bestWeek, want) > SPOTLIGHT_MAX_AGE_DAYS) return null;
    return best;
  }

  /* Whole days between two YYYY-MM-DD week starts. Both are already normalised
     to a Thursday by spotlightWeekStart, so this is exact and DST cannot skew it:
     Date.UTC is used on both sides. */
  function spotlightWeeksApart(fromKey, toKey) {
    var a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromKey);
    var b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toKey);
    if (!a || !b) return Infinity;
    var ta = Date.UTC(+a[1], +a[2] - 1, +a[3]);
    var tb = Date.UTC(+b[1], +b[2] - 1, +b[3]);
    return Math.round((tb - ta) / 86400000);
  }

  /* The blog item has to be the post we asked for and has to carry its own
     header image. Squarespace serves the collection listing rather than a 404
     in some misconfigurations, so the urlId is checked, not assumed. */
  function spotlightItemIsUsable(item, slug) {
    return !!(item && item.urlId === slug && typeof item.assetUrl === "string" && item.assetUrl);
  }

  function spotlightCardHTML(entry, item) {
    var href = item.fullUrl || ("/around-town/" + entry.slug);
    /* Same assetUrl the Around Town cards use, sized up because this one is
       roughly half the page wide on a desktop. */
    var img = item.assetUrl + (item.assetUrl.indexOf("?") < 0 ? "?format=1000w" : "");
    var alt = (item.seoData && item.seoData.seoTitle) || item.title || entry.business;
    return '<a class="bcl-spot" href="' + esc(href) + '">' +
      '<span class="bcl-spot-img"><img src="' + esc(img) + '" alt="' + esc(alt) + '" loading="lazy"></span>' +
      '<span class="bcl-spot-body">' +
      '<span class="bcl-spot-kick">Featured business</span>' +
      '<span class="bcl-spot-name">' + esc(entry.business) + "</span>" +
      '<span class="bcl-spot-blurb">' + esc(entry.blurb) + "</span>" +
      '<span class="bcl-spot-go">Read the spotlight &rarr;</span>' +
      "</span></a>";
  }

  /* beforeSec is the Around Town strip, which the spotlight sits above. It is
     passed with the homepage container because initRecentArticles REMOVES that
     strip when the blog feed is down, and by the time this fetch lands the
     anchor can already be detached. Measured in the preview harness: with the
     feed 404ing, anchoring on it alone dropped the spotlight card as well.
     Losing the whole card because a different section failed is not the
     fail-closed behaviour this is supposed to have, so fall back to the end of
     the homepage rather than to nothing. */
  function initHomeSpotlight(home, shell) {
    var sec = shell || null;
    /* The shell is the only thing that makes the position deterministic, but the
       card must still be able to render without one (a test harness, or a
       homepage whose board never built). Falling back to appending is the same
       fail-soft the recent strip uses. */
    function drop() {
      if (sec && sec.parentNode && sec.style.display === "none") sec.parentNode.removeChild(sec);
    }
    if (!sec && !home) return;
    /* No resolvable Pacific date means no way to know which week it is, and a
       guess would flip the card on the wrong day for everyone. */
    var day = rainPacificDay();
    if (!day) { drop(); return; }

    /* The promise is returned so a test can await the render. Nothing on the
       page depends on it; the .catch below is what keeps a failed fetch silent. */
    return fetchJSON(REPO + "/data/" + SPOTLIGHT_FILE).then(function (payload) {
      var entry = spotlightPick(payload, day);
      if (!entry) { drop(); return; } // nothing current, by design
      /* One request for the exact post instead of walking the paged collection:
         the spotlight is usually well past page 1, and /around-town/<slug>
         ?format=json returns the same item record with the same assetUrl. A slug
         that is not live 404s, which fetchJSON turns into a rejection. */
      return fetchJSON("/around-town/" + entry.slug + "?format=json").then(function (data) {
        var item = data && data.item;
        if (!spotlightItemIsUsable(item, entry.slug)) { drop(); return; }

        if (!sec) {
          if (document.getElementById("bcl-home-spotlight")) return;
          sec = document.createElement("section");
          sec.id = "bcl-home-spotlight";
          sec.className = "bcl-section";
          home.appendChild(sec);
        }
        sec.innerHTML = '<div class="bcl-wrap">' + spotlightCardHTML(entry, item) + "</div>";
        sec.style.display = "";
        try { drawRecentArticles(); } catch (e) {}

        var link = sec.querySelector("a.bcl-spot");
        if (link) {
          link.addEventListener("click", function () {
            track("spotlight_click", {
              business: trackText(entry.business),
              slug: trackText(entry.slug),
              week: trackText(entry.week)
            });
          });
        }
      });
    }).catch(function () { drop(); });
  }

  /* Add a footer route to /rain for returning readers; contextual article links provide additional discovery. */
  function initFooterToolLinks() {
    var nav = document.querySelector("nav.bcl-footer-links:not(.bcl-footer-social)");
    if (!nav) return;
    if (!nav.querySelector('a[href="/rain"]')) {
      var a = document.createElement("a");
      a.href = "/rain";
      a.textContent = "Rain";
      // Sit with the other tools rather than after Terms & Privacy.
      var rentals = nav.querySelector('a[href="/rentals"]');
      if (rentals) nav.insertBefore(a, rentals.nextSibling);
      else nav.appendChild(a);
    }
    /* Nine finished PDFs sat at /downloads with nothing anywhere on the site
       linking to them (audit, 2026-08-18). The footer is the one route that
       reaches every page without an editor session. */
    if (!nav.querySelector('a[href="/downloads"]')) {
      var dl = document.createElement("a");
      dl.href = "/downloads";
      dl.textContent = "Printable guides";
      var rain = nav.querySelector('a[href="/rain"]');
      if (rain) nav.insertBefore(dl, rain.nextSibling);
      else nav.appendChild(dl);
    }
  }

  /* ---------- site-wide action tracking ----------
     Downloads and corrections happen on pages this script does not otherwise
     build, so both are delegated off the document rather than wired per page.
     A PDF opens in a new tab, so there is no navigation to race. */
  function downloadNameFromHref(href) {
    var path = String(href || "").split("?")[0].split("#")[0];
    return decodeURIComponent(path.split("/").pop() || "");
  }

  function initActionTracking() {
    document.addEventListener("click", function (ev) {
      var t = ev.target;
      var a = t && t.closest ? t.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute("href") || "";
      if (!/\.pdf(\?|#|$)/i.test(href)) return;
      track("download_click", {
        file_name: trackText(downloadNameFromHref(href), 100),
        page_path: trackText(location.pathname, 100)
      });
    }, true);

    /* Capture intent only. Never inspect email, correction details or any
       other typed field. The MailerLite provider owns confirmation. */
    document.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest && ev.target.closest('a[href="#mlb2-43834690"]');
      if (!a) return;
      var place = a.closest(".bcl-weekend-invite") ? "events" :
        location.pathname.replace(/\/$/, "") === "/around-town/boulder-creek-holiday-events" ? "holiday_guide" : "";
      if (!place) return;
      var footer = document.getElementById("mlb2-43834690");
      var input = footer && footer.querySelector('input[type="email"]');
      if (input && input.getClientRects().length) {
        setTimeout(function () {
          input.focus({ preventScroll: true });
          input.scrollIntoView({ block: 'center', behavior: 'instant' });
        }, 0);
      }
      track("newsletter_invite_click", { placement: place });
    });
    var pendingCorrection = null;
    function stopCorrection() {
      if (!pendingCorrection) return;
      pendingCorrection.observer.disconnect();
      clearTimeout(pendingCorrection.timer);
      pendingCorrection = null;
    }
    window.addEventListener("pagehide", stopCorrection);
    document.addEventListener("submit", function (ev) {
      var f = ev.target;
      if (!f || f.tagName !== "FORM") return;
      if (f.matches("form.ml-block-form") && f.method === "post" &&
          f.action === "https://assets.mailerlite.com/jsonp/2514969/forms/193202991568783062/subscribe") {
        track("newsletter_signup_intent", {
          placement: f.closest(".bcl-inline-newsletter") ? "inline" :
            f.closest(".bcl-newsband") ? "footer" : "other"
        });
        return;
      }

      if (!/^\/contact\/?$/.test(location.pathname) || !f.matches("form.react-form-contents")) return;
      var block = f.closest(".sqs-block-form#block-yui_3_17_2_1_1788644498610_430");
      if (!block) return;
      stopCorrection();
      var topic = f.querySelector("select");
      function correctionSelected() {
        var option = topic && topic.options[topic.selectedIndex];
        return option && option.textContent.trim() === "Report a correction";
      }
      if (!correctionSelected()) return;
      track("correction_intent", { page_path: "/contact" });

      /* Only the known native acknowledgement replacing this exact form
         counts. A failed send, an old message, or a different topic cannot
         establish success. This signal does not prove inbox delivery. */
      var success = ".react-form-post-submit .form-submission-text";
      if (typeof MutationObserver === "undefined" || block.querySelector(success)) return;
      var observer = new MutationObserver(function () {
        if (!pendingCorrection || pendingCorrection.observer !== observer) return;
        if (!block.isConnected || !/^\/contact\/?$/.test(location.pathname)) {
          stopCorrection();
          return;
        }
        var message = block.querySelector(success);
        if (!message || block.querySelector("form") || !message.getClientRects().length ||
            getComputedStyle(message).visibility !== "visible") return;
        if (message.textContent.trim().indexOf("Thanks for sending this in. We'll review your message.") !== 0) return;
        stopCorrection();
        track("correction_submit", { page_path: "/contact" });
      });
      pendingCorrection = { observer: observer, timer: setTimeout(stopCorrection, 60000) };
      observer.observe(block, { childList: true, subtree: true, attributes: true, characterData: true });
    }, true);
    document.addEventListener("change", function (ev) {
      if (pendingCorrection && ev.target && ev.target.matches &&
          ev.target.matches(".sqs-block-form form.react-form-contents select")) stopCorrection();
    }, true);
  }

  /* ---------- Batch C helpers for the events page ---------- */
  var EV_TOWNS = ["Boulder Creek", "Felton", "Ben Lomond"];
  function eventTown(e) {
    var loc = String((e || {}).location || "");
    for (var i = 0; i < EV_TOWNS.length; i++) if (loc.indexOf(EV_TOWNS[i]) >= 0) return EV_TOWNS[i];
    return "";
  }
  function eventIsFree(e) {
    var t = [e.title, e.description, e.notice, e.cost, e.price].join(" ");
    return /(^|[^-\w])free\b(?!-)/i.test(t) && !/\$\s?\d/.test(String(e.notice || ""));
  }
  var EV_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var EV_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function eventDayHeading(p, todayKey) {
    var key = p.y + "-" + pad2(p.mo) + "-" + pad2(p.d);
    var t = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(todayKey || ""));
    var d = new Date(Date.UTC(p.y, p.mo - 1, p.d));
    if (t) {
      var today = Date.UTC(+t[1], +t[2] - 1, +t[3]);
      var diff = Math.round((d.getTime() - today) / 86400000);
      if (diff === 0) return "Today";
      if (diff === 1) return "Tomorrow";
    }
    var label = EV_WEEKDAYS[d.getUTCDay()] + ", " + EV_MONTHS[p.mo - 1] + " " + p.d;
    return (t && +t[1] !== p.y) ? label + ", " + p.y : label;
  }
  function eventsUpdatedWords(stamp) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(stamp || ""));
    return m ? " · Updated " + EV_MONTHS[+m[2] - 1].slice(0, 3) + " " + (+m[3]) : "";
  }

  /* Share the existing footer signup. Do not create a second subscriber form. */
  function weekendInvite(grid) {
    if (!document.getElementById("mlb2-43834690")) return;
    var first = grid.querySelector(".bcl-event-grid") || grid.querySelector(".bcl-event-card");
    if (!first) return;
    var invite = document.createElement("p");
    invite.className = "bcl-weekend-invite";
    invite.style.cssText = "grid-column:1/-1;margin:8px 0 16px;";
    invite.innerHTML = '<a style="display:inline-flex;align-items:center;min-height:44px;color:#205b48;text-decoration:underline;text-underline-offset:3px" href="#mlb2-43834690">Get next weekend’s plans on Friday</a>';
    first.insertAdjacentElement("afterend", invite);
  }

  // A suspended page can cross a closing time, midnight or a holiday boundary.
  function onToolReturn(root, update) {
    function refresh(e) {
      if (root.isConnected === false) {
        document.removeEventListener("visibilitychange", refresh);
        window.removeEventListener("pageshow", refresh);
      } else if (!document.hidden && (e.type !== "pageshow" || e.persisted)) {
        update();
      }
    }
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
  }

  // Keep the reviewed closure notice visible alongside a result even when
  // the short, indexed preview predates the notice.
  function eventSearchNotice(rec, events) {
    if (!rec || rec.t !== "event" || !Array.isArray(events)) return "";
    var day = String(rec.s || "").slice(0, 10);
    var event = events.find(function (e) {
      return e.title === rec.n && String(e.start || "").slice(0, 10) === day;
    });
    return eventClosureNotice(event);
  }

  function eventClosureNotice(event) {
    return event && /\b(?:closed|closures?)\b/i.test(event.notice || "") ? event.notice : "";
  }

  function initEvents(root) {
    root.innerHTML = '<div class="bcl-count">Loading events…</div>';
    fetchJSON(REPO + "/data/events.json").then(function (data) {
      var loadedAt = new Date();
      var now = eventTodayKey(loadedAt);
      var source = data.events || [];
      var all = source.filter(function (e) { return eventIsCurrentForSearch(e, loadedAt, now); });
      /* Stable handle for the calendar button: the feed has no ids, and a
         position in the rendered list changes every time a filter does. */
      source.forEach(function (e, i) { if (!e.id) e.id = "bclev" + i; });

      if (!all.length) {
        root.innerHTML =
          '<div class="bcl-unavailable">No verified upcoming events right now. Events appear here only after a person confirms the details with the organizer. ' +
          'Know of one? <a href="/contact">Tell us</a>.</div>';
        return;
      }

      var cats = [];
      all.forEach(function (e) { var c = e.category || "Community"; if (cats.indexOf(c) < 0) cats.push(c); });
      cats.sort();

      root.innerHTML =
        /* Design refresh Batch C: one filter row. When and where are chips; dates, type and sort sit behind More filters. */
        '<div class="bcl-ev-row">' +
        '<div class="bcl-range" role="group" aria-label="When"><button data-r="all" class="bcl-on">All upcoming</button><button data-r="today">Today</button>' +
        '<button data-r="weekend">This weekend</button><button data-r="7">Today + 7 days</button></div>' +
        '<div class="bcl-ev-chips" role="group" aria-label="Where and cost">' +
        EV_TOWNS.map(function (t) { return '<button type="button" data-town="' + esc(t) + '" aria-pressed="false">' + esc(t) + "</button>"; }).join("") +
        '<button type="button" data-free="1" aria-pressed="false">Free</button></div>' +
        '<input type="search" class="bcl-ev-q" placeholder="Search events" aria-label="Search events">' +
        '<button type="button" class="bcl-ev-more" aria-expanded="false" aria-controls="bcl-ev-morepanel">More filters</button>' +
        "</div>" +
        '<div class="bcl-ev-morepanel" id="bcl-ev-morepanel" hidden>' +
        '<div class="bcl-daterange"><label>From <input type="date" class="bcl-ev-from" aria-label="Events from date"></label>' +
        '<label>To <input type="date" class="bcl-ev-to" aria-label="Events to date"></label>' +
        '<button type="button" class="bcl-ev-clear">Clear dates</button></div>' +
        '<div class="bcl-controls">' +
        '<select class="bcl-ev-cat" aria-label="Filter by type"><option value="">All types</option>' +
        cats.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("") + "</select>" +
        '<select class="bcl-ev-sort" aria-label="Sort events"><option value="date">Soonest first</option><option value="name">Name A to Z</option><option value="type">By type</option></select>' +
        '<button type="button" class="bcl-filter-reset">Reset filters</button>' +
        "</div></div>" +
        '<div class="bcl-count" aria-live="polite"></div><div class="bcl-event-grid" id="bcl-events-list"></div>' +
        '<div class="bcl-load-more" hidden><button type="button" aria-controls="bcl-events-list"></button></div>' +
        '<div class="bcl-note">Confirm with the host before you go. <a href="/contact">Add an event</a>.</div>';

      var input = root.querySelector(".bcl-ev-q");
      addSearchJump(input, "Find events", "bcl-search-events");
      var catSel = root.querySelector(".bcl-ev-cat");
      var sortSel = root.querySelector(".bcl-ev-sort");
      var fromInput = root.querySelector(".bcl-ev-from");
      var toInput = root.querySelector(".bcl-ev-to");
      var clearBtn = root.querySelector(".bcl-ev-clear");
      var count = root.querySelector(".bcl-count");
      var grid = root.querySelector(".bcl-event-grid");
      var moreWrap = root.querySelector(".bcl-load-more");
      var moreBtn = moreWrap.querySelector("button");
      var batchSize = 24;
      var visibleLimit = batchSize;
      var range = "all";
      var rangeBtns = [].slice.call(root.querySelectorAll(".bcl-range button"));
      var town = "", freeOnly = false;
      var chipBtns = [].slice.call(root.querySelectorAll(".bcl-ev-chips button"));
      var moreToggle = root.querySelector(".bcl-ev-more"), morePanel = root.querySelector(".bcl-ev-morepanel");
      moreToggle.addEventListener("click", function () {
        var open = morePanel.hidden;
        morePanel.hidden = !open;
        moreToggle.setAttribute("aria-expanded", open ? "true" : "false");
        moreToggle.textContent = open ? "Fewer filters" : "More filters";
      });
      chipBtns.forEach(function (b) {
        b.addEventListener("click", function () {
          if (b.hasAttribute("data-free")) freeOnly = !freeOnly;
          else town = town === b.getAttribute("data-town") ? "" : b.getAttribute("data-town");
          visibleLimit = batchSize;
          track("event_filter_use", { filter: b.hasAttribute("data-free") ? "free" : "town", value: trackText(b.textContent, 40) });
          render();
        });
      });
      var searchState = toolSearchState(location.search);
      if (searchState.q) input.value = searchState.q;

      // Only honor a date that still belongs to this title in the live feed.
      var linkedDate = "";
      try { linkedDate = new URLSearchParams(location.search).get("eventDate") || ""; }
      catch (ignore) { /* keep the title-only view */ }
      if (searchState.q && /^\d{4}-\d{2}-\d{2}$/.test(linkedDate) &&
          linkedDate >= eventTodayKey() && all.some(function (event) {
            return String(event.title || "").trim() === searchState.q &&
              String(event.start || "").slice(0, 10) === linkedDate;
          })) {
        fromInput.value = toInput.value = linkedDate;
        morePanel.hidden = false;
        moreToggle.setAttribute("aria-expanded", "true");
        moreToggle.textContent = "Fewer filters";
        function releaseDate() {
          var loc = new URL(location.href);
          loc.searchParams.delete("eventDate");
          if (input.value !== searchState.q) loc.searchParams.delete("q");
          history.replaceState(null, "", loc.pathname + loc.search + loc.hash);
          linkedDate = "";
        }
        input.addEventListener("input", function () {
          if (!linkedDate) return;
          fromInput.value = toInput.value = "";
          releaseDate();
        });
        [clearBtn, fromInput, toInput].concat(rangeBtns).forEach(function (field) {
          field.addEventListener(field === fromInput || field === toInput ? "change" : "click", function () {
            if (linkedDate) releaseDate();
          });
        });
      }

      /* Typing a date is an explicit request, so it takes over from the chips
         and the chips clear themselves rather than silently fighting it. */
      function activeRange() {
        return (fromInput.value || toInput.value) ? "custom" : range;
      }

      function render() {
        var q = (input.value || "").toLowerCase();
        var cat = catSel.value;
        var mode2 = activeRange();
        var at = new Date();
        now = eventTodayKey(at);
        all = source.filter(function (e) { return eventIsCurrentForSearch(e, at, now); });
        chipBtns.forEach(function (b) {
          var on = b.hasAttribute("data-free") ? freeOnly : b.getAttribute("data-town") === town;
          b.className = on ? "bcl-on" : "";
          b.setAttribute("aria-pressed", on ? "true" : "false");
        });
        rangeBtns.forEach(function (b) {
          b.className = (mode2 !== "custom" && b.getAttribute("data-r") === range) ? "bcl-on" : "";
          b.setAttribute("aria-pressed", b.className === "bcl-on" ? "true" : "false");
        });
        var rows = all.filter(function (e) {
          if (!eventInRange(e, { range: mode2, from: fromInput.value, to: toInput.value, today: now })) return false;
          if (cat && (e.category || "Community") !== cat) return false;
          if (town && eventTown(e) !== town) return false;
          if (freeOnly && !eventIsFree(e)) return false;
          return eventMatchesQuery(e, q);
        });
        var mode = sortSel.value;
        rows.sort(function (a, b) {
          if (mode === "name") return a.title.localeCompare(b.title) || String(a.start).localeCompare(String(b.start));
          if (mode === "type") return (a.category || "").localeCompare(b.category || "") || String(a.start).localeCompare(String(b.start));
          /* Already-open runs go first as ONE block. Their start dates are in the
             past so they sort first anyway, but the month grouping below emits a
             fresh heading every time the key changes, so a stray ongoing event in
             the middle would print "Happening now" twice. */
          var ao = evIsOngoing(a, now), bo = evIsOngoing(b, now);
          /* Batch C: dated events lead; exhibits that run for weeks follow as one block. */
          if (ao !== bo) return ao ? 1 : -1;
          if (ao && bo) return String(a.end).localeCompare(String(b.end));
          return String(a.start).localeCompare(String(b.start));
        });
        var shown = Math.min(visibleLimit, rows.length);
        var visible = rows.slice(0, shown);
        count.textContent = rows.length + (rows.length === 1 ? " event" : " events") + (rows.length < all.length ? " of " + all.length : "") + eventsUpdatedWords(data.updated);
        var left = rows.length - shown;
        moreWrap.hidden = left <= 0;
        if (left > 0) moreBtn.textContent = "Load " + Math.min(batchSize, left) + " more";
        var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        /* Day headers: Today, Tomorrow, then the weekday and date. */
        function monthKey(e) {
          if (evIsOngoing(e, now)) return "Ongoing events and exhibits. Check hours before visiting.";
          var p = evParts(e.start);
          return p ? eventDayHeading(p, now) : "Undated";
        }
        if (mode === "date" && visible.length) {
          var html = "", lastKey = null;
          visible.forEach(function (e) {
            var k = monthKey(e);
            if (k !== lastKey) {
              if (lastKey !== null) html += "</div>";
              html += '<div class="bcl-cat-head"><h3>' + esc(k) + "</h3></div>" + '<div class="bcl-event-grid">';
              lastKey = k;
            }
            html += eventCard(e);
          });
          html += "</div>";
          grid.innerHTML = html;
          grid.className = "bcl-event-flow";
          weekendInvite(grid);
          return;
        }
        grid.className = "bcl-event-grid";
        grid.innerHTML = visible.length ? visible.map(eventCard).join("") : (input.value ?
          toolSearchEmptyMessage("events", input.value) :
          '<div class="bcl-unavailable">No events match. Try clearing the search or type filter.</div>');
        if (visible.length) weekendInvite(grid);
      }
      rangeBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          range = btn.getAttribute("data-r");
          fromInput.value = "";
          toInput.value = "";
          visibleLimit = batchSize;
          track("event_filter_use", { filter: "range", value: trackText(range, 40) });
          render();
        });
      });
      clearBtn.addEventListener("click", function () {
        fromInput.value = "";
        toInput.value = "";
        visibleLimit = batchSize;
        track("event_filter_use", { filter: "clear_dates", value: "" });
        render();
      });
      root.querySelector(".bcl-filter-reset").addEventListener("click", function () {
        input.value = "";
        catSel.value = "";
        sortSel.value = "date";
        fromInput.value = "";
        toInput.value = "";
        range = "all";
        visibleLimit = batchSize;
        town = "";
        freeOnly = false;
        replaceToolResetUrl("events", location, history);
        render();
        input.focus();
      });
      /* One delegated handler: the grid is rebuilt on every keystroke, so
         per-button listeners would be re-bound constantly and leak. */
      root.addEventListener("click", function (ev) {
        var t = ev.target;
        var btn = t && t.closest && t.closest("[data-ics]");
        if (btn) {
          var id = btn.getAttribute("data-ics");
          for (var i = 0; i < all.length; i++) {
            if (all[i].id === id) {
              track("event_calendar_add", { event_title: trackText(all[i].title, 100) });
              downloadIcs(all[i]);
              return;
            }
          }
          return;
        }
        /* Every link out of an event card goes to the organizer. That click is
           the whole point of the calendar, so it is the event worth counting. */
        var link = t && t.closest && t.closest(".bcl-event-card a[href]");
        if (link && !link.classList.contains("bcl-event-correction")) {
          var card = link.closest(".bcl-event-card");
          var titleEl = card && card.querySelector(".bcl-event-title");
          track("event_outbound_click", {
            event_title: trackText(titleEl ? titleEl.textContent : "", 100)
          });
        }
      });
      input.addEventListener("input", function () { visibleLimit = batchSize; render(); });
      catSel.addEventListener("change", function () {
        track("event_filter_use", { filter: "category", value: trackText(catSel.value || "all", 40) });
        visibleLimit = batchSize;
        render();
      });
      sortSel.addEventListener("change", function () {
        track("event_filter_use", { filter: "sort", value: trackText(sortSel.value, 40) });
        visibleLimit = batchSize;
        render();
      });
      fromInput.addEventListener("change", function () {
        track("event_filter_use", { filter: "date_from", value: trackText(fromInput.value, 40) });
        visibleLimit = batchSize;
        render();
      });
      toInput.addEventListener("change", function () {
        track("event_filter_use", { filter: "date_to", value: trackText(toInput.value, 40) });
        visibleLimit = batchSize;
        render();
      });
      moreBtn.addEventListener("click", function () {
        visibleLimit += batchSize;
        render();
        if (!moreWrap.hidden) moreBtn.focus();
        else { count.setAttribute("tabindex", "-1"); count.focus(); }
      });
      render();
      onToolReturn(root, render);
      // Do not rebuild the list while a reader is using it unless the day
      // changed or a known end time has passed.
      var clock = setInterval(function () {
        if (!root.isConnected) { clearInterval(clock); return; }
        if (document.hidden) return;
        var at = new Date(), day = eventTodayKey(at);
        if (day !== now || all.some(function (e) { return !eventIsCurrentForSearch(e, at, day); })) render();
      }, 30000);
    }).catch(function () {
      unavailable(root, "The events calendar", "");
    });
  }

  /* ---------- mountain status ---------- */

  function sirensLinks() {
    return '<h3>What was that siren?</h3>' +
      '<p style="font-size:.92rem;color:#1c2a26 !important;">These are the same official screens dispatchers feed. They tell you what the responders were sent to; they never replace official instructions.</p>' +
      '<ul class="bcl-links">' +
      '<li><a href="https://web.pulsepoint.org/?agencies=44020" target="_blank" rel="noopener">PulsePoint: Boulder Creek FPD live calls</a>: active and recent fire and medical calls with the units responding. Same feed on your phone via the <a href="https://www.pulsepoint.org/download" target="_blank" rel="noopener">PulsePoint Respond app</a> (follow Boulder Creek FPD).</li>' +
      '<li><a href="https://www.watchduty.org/" target="_blank" rel="noopener">Watch Duty</a>: nonprofit wildfire map with human-verified updates for Santa Cruz County.</li>' +
      '<li><a href="https://cad.chp.ca.gov/" target="_blank" rel="noopener">CHP live dispatch log</a>: pick the Monterey Communications Center for Highway 9 and 236 incidents.</li>' +
      '<li><a href="https://www2.santacruzcountyca.gov/SHF/CristaPublic/" target="_blank" rel="noopener">Sheriff calls-for-service lookup</a>: past calls by address (not live; some incident types excluded).</li>' +
      "</ul>" +
      '<p style="font-size:.85rem;color:#626c66 !important;">Law enforcement calls generally are not shown live anywhere public. An empty feed means "not shown," not "nothing happening." For evacuation decisions, rely on <a href="https://www.cruzaware.org/" target="_blank" rel="noopener" style="color:#2e6b46 !important;">CruzAware</a> and official orders.</p>';
  }

  function aqiCategory(v) {
    if (v == null || isNaN(v)) return null;
    if (v <= 50) return "Good";
    if (v <= 100) return "Moderate";
    if (v <= 150) return "Unhealthy for sensitive groups";
    if (v <= 200) return "Unhealthy";
    if (v <= 300) return "Very unhealthy";
    return "Hazardous";
  }

  /* Batch C: the glanceable status row at the top of Mountain Status. Each
     feed reports into its own line as it lands; a feed that fails says so in
     gray, which is never an all-clear. */
  function statusRowSet(el, key, tone, text) {
    var root = el && el.closest ? (el.closest("#bcl-mountain-status") || el.closest("#bcl-status, .bcl-status-root")) : null;
    var row = root && root.querySelector('.bcl-strow[data-k="' + key + '"]');
    if (!row) return;
    row.setAttribute("data-tone", tone);
    var t = row.querySelector(".bcl-strow-txt");
    if (t) t.textContent = text;
  }

  // Bound both the response and JSON body. A stalled source must not strand a panel.
  function statusJSON(url) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 9000);
    return fetch(url, { cache: "no-store", signal: controller.signal }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).finally(function () { clearTimeout(timer); });
  }

  function recentSource(ms, minutes, now) {
    var age = (now == null ? Date.now() : +now) - ms;
    return Number.isFinite(ms) && age >= -300000 && age <= minutes * 60000;
  }

  function checkedAir(d, now) {
    var c = d.current || {};
    var at = Date.parse(c.time + "Z") - d.utc_offset_seconds * 1000;
    if (!Number.isFinite(c.us_aqi) || c.us_aqi < 0 || !Number.isFinite(d.utc_offset_seconds) ||
        !recentSource(at, 120, now)) throw new Error("Missing or old air estimate");
    return { aqi: c.us_aqi, at: new Date(at).toISOString() };
  }

  function fillAQI(el) {
    return statusJSON("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + NWS_POINT.lat + "&longitude=" + NWS_POINT.lon + "&current=us_aqi,pm2_5&timezone=America%2FLos_Angeles")
      .then(function (d) {
        var c = d.current || {};
        var air = checkedAir(d), cat = aqiCategory(air.aqi);
        if (cat === null) throw new Error("no aqi");
        statusRowSet(el, "air", c.us_aqi <= 50 ? "ok" : c.us_aqi <= 150 ? "watch" : "bad", cat + " (modeled AQI " + Math.round(c.us_aqi) + ")");
        el.innerHTML =
          '<div class="bcl-name">Air quality: ' + esc(cat) + "</div>" +
          '<div class="bcl-sub">US AQI ' + Math.round(c.us_aqi) + (Number.isFinite(c.pm2_5) && c.pm2_5 >= 0 ? " · PM2.5 " + Math.round(c.pm2_5) + ' <span style="text-transform:none">µg/m³</span>' : "") + "</div>" +
          '<p>Model time ' + esc(riverTimeText(air.at)) + '. Modeled estimate for Boulder Creek from <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, using <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noopener">Copernicus Atmosphere Monitoring Service (CAMS)</a> data. During smoke events, confirm with the <a href="https://fire.airnow.gov/" target="_blank" rel="noopener">AirNow Fire and Smoke Map</a>, which uses ground monitors.</p>' + statusRetrievedHTML();
      })
      .catch(function () {
        statusRowSet(el, "air", "unknown", "Not loading. Check AirNow.");
        el.innerHTML = '<div class="bcl-name">Air quality: unavailable</div><p>The estimate didn\'t load; that is not an all-clear. Check the <a href="https://fire.airnow.gov/" target="_blank" rel="noopener">AirNow Fire and Smoke Map</a>.</p>';
      });
  }

  function caltransPlaceLabel(begin) {
    begin = begin || {};
    var nearby = String(begin.beginNearbyPlace || "").trim();
    var worksite = String(begin.beginLocationName || "").trim();
    if (nearby && worksite && nearby.toLowerCase() !== worksite.toLowerCase()) return nearby + " (" + worksite + ")";
    return nearby || worksite || "?";
  }

  /* The card a reader sees is route + place + type + delay, and Caltrans files
     one record per log entry, so a single project can arrive as several rows
     that render as the same sentence. Two identical "SR-9 near Boulder Creek:
     alternating lanes, est. delay 5 min" cards shipped on 2026-08-18 that way
     (closure C9LA logs 17 and 18). Key the dedupe off exactly the fields that
     reach the page: two rows a reader cannot tell apart are one card. */
  function caltransCardKey(l) {
    var b = ((l || {}).location || {}).begin || {};
    var c = (l || {}).closure || {};
    var mins = parseInt(c.estimatedDelay, 10);
    return [
      b.beginRoute || "",
      caltransPlaceLabel(b),
      closureDetail(l), caltransSchedule(l),
      mins > 0 ? mins : "",
      (c.closureTimestamp || {}).closureStartDate || "",
      (c.closureTimestamp || {}).closureEndDate || ""
    ].join("|");
  }

  function dedupeCaltrans(rows) {
    var seen = {}, out = [];
    (rows || []).forEach(function (l) {
      var k = caltransCardKey(l);
      if (seen[k]) return;
      seen[k] = 1;
      out.push(l);
    });
    return out;
  }

  function statusRetrievedHTML(now) {
    return '<div class="bcl-meta bcl-retrieved">Retrieved ' + esc(apClock((now || new Date()).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }))) + '. Source observations may be older.</div>';
  }

  function caltransSchedule(l, now) {
    var c = (l || {}).closure || {}, t = c.closureTimestamp || {};
    var indefinite = t.isClosureEndIndefinite === 'true';
    var end = Number(t.closureEndEpoch), expired = !indefinite && end > 0 && end * 1000 < +(now || new Date());
    function words(ymd) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || '');
      if (!m) return '';
      var mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return mons[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1];
    }
    var startText = words(t.closureStartDate);
    var endText = words(t.closureEndDate);
    function scheduledTime(value) {
      var match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value || '');
      if (!match || +match[1] > 23 || +match[2] > 59) return '';
      var hour = +match[1];
      return ' at ' + clockWords(hour, +match[2]);
    }
    if (startText) startText += scheduledTime(t.closureStartTime);
    if (endText) endText += scheduledTime(t.closureEndTime);
    var label = c.durationOfClosure === 'Long Term' ? 'Long-term work' : 'Scheduled work';
    if (fullRoadClosure(l)) label = c.durationOfClosure === "Long Term" ? "Long-term closure" : "Scheduled closure";
    if (startText) label += ' from ' + startText;
    if (indefinite) label += '; no scheduled end';
    else if (endText) label += ' through ' + endText;
    else if (!startText) return '';
    if (expired) label += (label.endsWith('.') ? ' ' : '. ') + 'Scheduled end has passed; Caltrans still marks this closure in effect. Check QuickMap.';
    return label;
  }

  function sortCaltrans(rows) {
    var rank = { 'SR-9': 0, 'SR-236': 0, 'SR-35': 1, 'SR-17': 1, 'SR-1': 2 };
    return rows.slice().sort(function (a, b) {
      var aa = (a.location || {}).begin || {}, bb = (b.location || {}).begin || {};
      var ar = rank[aa.beginRoute], br = rank[bb.beginRoute];
      if (ar == null) ar = 3;
      if (br == null) br = 3;
      var ap = LOCAL_ALLOWLIST.indexOf(aa.beginNearbyPlace), bp = LOCAL_ALLOWLIST.indexOf(bb.beginNearbyPlace);
      if (ap < 0) ap = LOCAL_ALLOWLIST.length;
      if (bp < 0) bp = LOCAL_ALLOWLIST.length;
      return ar - br || ap - bp || caltransCardKey(a).localeCompare(caltransCardKey(b));
    });
  }

  function checkedRoads(d, now) {
    if (!d || !Array.isArray(d.data) || !d.data.length) throw new Error("Empty district feed");
    var oldest = Infinity;
    d.data.forEach(function (r) {
      var l = r.lcs || {}, b = (l.location || {}).begin || {}, c = l.closure || {};
      var at = Number((l.recordTimestamp || {}).recordEpoch) * 1000;
      if (!b.beginCounty || !b.beginRoute || !recentSource(at, 30, now) ||
          ["true", "false"].indexOf((c.code1097 || {}).isCode1097) < 0 ||
          ["true", "false"].indexOf((c.code1098 || {}).isCode1098) < 0) {
        throw new Error("Incomplete or old Caltrans records");
      }
      oldest = Math.min(at, oldest);
    });
    return new Date(oldest).toISOString();
  }

  function fullRoadClosure(l) {
    return /^full(?: closure)?$/i.test(String((l.closure || {}).typeOfClosure || "").trim());
  }

  function closureDetail(l) {
    var end = l.location.end || {}, c = l.closure;
    var place = end.endLocationName || end.endNearbyPlace;
    var work = c.typeOfWork;
    return (place && place !== l.location.begin.beginLocationName && !/^not reported$/i.test(place) ? " to " + place : "") +
      ": " + (fullRoadClosure(l) ? "full closure" : (c.typeOfClosure || "closure").toLowerCase()) +
      (work && !/^not reported$/i.test(work) ? " (" + work + ")" : "");
  }

  function fillCaltrans(el, onFull) {
    var ROUTES = { "SR-9": 1, "SR-236": 1, "SR-35": 1, "SR-17": 1, "SR-1": 1 };
    return statusJSON("https://cwwp2.dot.ca.gov/data/d5/lcs/lcsStatusD05.json")
      .then(function (d) {
        var issued = checkedRoads(d);
        var rows = d.data.map(function (r) { return r.lcs; }).filter(function (l) {
          if (!l) return false;
          var b = (l.location || {}).begin || {};
          var c = l.closure || {};
          /* code1097/code1098 are objects, not strings. 1097 = closure in effect,
             1098 = closure finished, so active means 1097 set and 1098 not yet. */
          var active = (c.code1097 || {}).isCode1097 === "true" && (c.code1098 || {}).isCode1098 !== "true";
          return active && b.beginCounty === "Santa Cruz" && ROUTES[b.beginRoute];
        });
        rows = dedupeCaltrans(sortCaltrans(rows));
        var total = rows.length;
        var on9 = rows.filter(function (l) { return ((l.location || {}).begin || {}).beginRoute === "SR-9"; });
        var full9 = on9.filter(fullRoadClosure).length;
        var other = on9.length - full9;
        if (onFull) onFull(full9);
        if (full9) {
          function urgent(l) { return l.location.begin.beginRoute === "SR-9" && fullRoadClosure(l); }
          rows.sort(function (a,b) { return Number(urgent(b)) - Number(urgent(a)); });
        }
        statusRowSet(el, "hwy9", full9 ? "bad" : on9.length ? "watch" : "info",
          !on9.length ? "No lane work listed. Check current restrictions." :
          full9 ? full9 + (full9 === 1 ? " full closure" : " full closures") +
          (other ? ", " + other + (other === 1 ? " other lane restriction" : " other lane restrictions") : "") :
          on9.length + (on9.length === 1 ? " work zone" : " work zones") + " in the lane closure feed");
        rows = rows.slice(0, 6);
        var h = "";
        if (total) {
          h = '<div class="bcl-name">Caltrans lane closure reports: ' + total + "</div>";
          rows.forEach(function (l) {
            var b = l.location.begin, c = l.closure;
            /* estimatedDelay is bare minutes as a string; it also arrives as
               "Not Reported" or "0", neither of which is worth saying out loud. */
            var mins = parseInt(c.estimatedDelay, 10);
            var delay = mins > 0 ? ", est. delay " + mins + " min" : "";
            h += '<div class="bcl-meta">' + esc(b.beginRoute) + " near " + esc(caltransPlaceLabel(b)) + esc(closureDetail(l)) + delay + "</div>";
            var schedule = caltransSchedule(l);
            if (schedule) h += '<div class="bcl-meta">' + esc(schedule) + '</div>';
          });
          if (total > rows.length) {
            h += '<div class="bcl-meta">Showing ' + rows.length + " of " + total + ". See QuickMap for the rest.</div>";
          }
        } else {
          h = '<div class="bcl-name">No matching work in the Caltrans lane closure feed</div><div class="bcl-meta">Highways 1, 9, 17, 35, and 236 in Santa Cruz County, per the Caltrans lane closure feed.</div>';
        }
        h += '<p>Caltrans records from ' + esc(riverTimeText(issued)) + '. Work zones do not establish whether a road is passable. <a href="https://roads.dot.ca.gov/?roadnumber=9">Check Highway 9 restrictions</a>.</p>';
        h += '<p>Highways 1, 9, 17, 35, and 236 in Santa Cruz County. Highway 9 and 236 closures appear first. County roads like Bear Creek and Jamison Creek are not in this feed. Check <a href="https://quickmap.dot.ca.gov/" target="_blank" rel="noopener">QuickMap</a> and the <a href="https://experience.arcgis.com/experience/09f637a4d84946edbb5aab283766c9de/" target="_blank" rel="noopener">county road dashboard</a> before you drive.</p>';
        el.innerHTML = h + statusRetrievedHTML();
        return total;
      })
      .catch(function () {
        statusRowSet(el, "hwy9", "unknown", "Unverified. Check QuickMap.");
        el.innerHTML = '<div class="bcl-name">Road reports unavailable or out of date</div><p>That is not an all-clear. Check <a href="https://quickmap.dot.ca.gov/" target="_blank" rel="noopener">Caltrans QuickMap</a> and the <a href="https://experience.arcgis.com/experience/09f637a4d84946edbb5aab283766c9de/" target="_blank" rel="noopener">county road dashboard</a>.</p>';
        return null;
      });
  }

  /* Big Trees is downstream of Boulder Creek. Keep height and flow times
     separate and never interpret stage as a safety verdict. */
  var RIVER = {
    site: "11160500",
    name: "San Lorenzo River at Big Trees",
    place: "Felton, downstream of Boulder Creek",
    usgs: "https://waterdata.usgs.gov/monitoring-location/USGS-11160500/",
    lid: "BTEC1",
    nws: "https://water.noaa.gov/gauges/BTEC1"
  };
  var RIVER_CATEGORY_ORDER = ["action", "minor", "moderate", "major"];
  var RIVER_CATEGORY_LABELS = { action: "Action", minor: "Minor flood", moderate: "Moderate flood", major: "Major flood" };

  function riverReading(json, now) {
    var out = { stage: null, flow: null, provisional: false };
    if (!json || !Array.isArray(json.features)) return null;
    json.features.forEach(function (f) {
      var p = f.properties || {};
      var key = p.parameter_code === "00065" ? "stage" : p.parameter_code === "00060" ? "flow" : "";
      if (!key || p.monitoring_location_id !== "USGS-" + RIVER.site || p.statistic_id !== "00011" ||
          p.unit_of_measure !== (key === "stage" ? "ft" : "ft^3/s") ||
          !/^-?\d+(?:\.\d+)?$/.test(String(p.value)) || !Number.isFinite(+p.value) ||
          +p.value < 0 || !recentSource(Date.parse(p.time), 1440, now)) return;
      if (out[key] != null && Date.parse(out[key + "At"]) >= Date.parse(p.time)) return;
      out[key] = +p.value;
      out[key + "At"] = p.time;
      if (p.approval_status === "Provisional") out.provisional = true;
    });
    return (out.stage == null && out.flow == null) ? null : out;
  }

  function riverFloodCategories(json) {
    if (!json || json.usgsId !== RIVER.site || json.lid !== RIVER.lid ||
        !json.flood || json.flood.stageUnits !== "ft") return [];
    var cats = json.flood.categories || {};
    return RIVER_CATEGORY_ORDER.filter(function (k) {
      return cats[k] && Number.isFinite(cats[k].stage) && cats[k].stage > 0;
    }).map(function (k) {
      return { key: k, label: RIVER_CATEGORY_LABELS[k] || k, stage: cats[k].stage };
    });
  }

  function riverTimeText(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "" : apClock(d.toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }));
  }

  /* A gauge that stops reporting does not error, it just keeps serving its last
     observation, so the card has to say how old the number is. On 2026-08-18 the
     latest reading was from Aug 16 and nothing on the page said so. The gauge
     normally reports every 15 to 30 minutes; flag readings after two hours and omit them after a day. */
  var RIVER_STALE_HOURS = 2;

  function riverAge(iso, nowOpt) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return null;
    var now = isDateLike(nowOpt) ? new Date(nowOpt.getTime()) : new Date();
    var hours = (now.getTime() - d.getTime()) / 3600000;
    if (hours < 0) hours = 0;
    var words;
    if (hours < 1) words = "less than an hour old";
    else if (hours < 2) words = "1 hour old";
    else if (hours < 48) words = Math.round(hours) + " hours old";
    else words = Math.round(hours / 24) + " days old";
    return { hours: hours, stale: hours >= RIVER_STALE_HOURS, words: words };
  }

  function riverAgeHTML(iso, nowOpt) {
    var age = riverAge(iso, nowOpt);
    if (!age) return '<div class="bcl-meta">This reading carries no timestamp, so its age cannot be shown.</div>';
    var when = riverTimeText(iso);
    if (!age.stale) return '<div class="bcl-meta">Reading from ' + esc(when) + ", " + esc(age.words) + ".</div>";
    return '<div class="bcl-meta bcl-river-stale"><strong>Not current.</strong> The latest reading is from ' +
      esc(when) + ", " + esc(age.words) + ". The gauge usually reports every 15 to 30 minutes, so this number " +
      'describes the river then, not now. Check the <a href="' + RIVER.usgs + '" target="_blank" rel="noopener">USGS gauge page</a>.</div>';
  }

  function riverCardHTML(reading, cats, nowOpt) {
    var h = '<div class="bcl-name">' + esc(RIVER.name) + "</div>" +
      '<div class="bcl-sub">' + esc(RIVER.place) + "</div>" +
      '<div class="bcl-river-rows">';
    if (reading.stage != null) h += "<div><b>Gage height</b><span>" + reading.stage.toFixed(2) + " ft</span></div>";
    if (reading.flow != null) h += "<div><b>Streamflow</b><span>" + Math.round(reading.flow) + " cfs</span></div>";
    h += "</div>";
    if (reading.stageAt && reading.flowAt && reading.stageAt !== reading.flowAt) {
      h += "<b>Gage height</b>" + riverAgeHTML(reading.stageAt, nowOpt) +
        "<b>Streamflow</b>" + riverAgeHTML(reading.flowAt, nowOpt);
    } else h += riverAgeHTML(reading.stageAt || reading.flowAt, nowOpt);
    if (reading.stage == null || reading.flow == null) {
      h += '<p>' + (reading.stage == null ? "Gage height" : "Streamflow") + ' unavailable.</p>';
    }
    h += '<div class="bcl-meta">USGS gauge ' + esc(RIVER.site) +
      (reading.provisional ? ". Provisional data, subject to revision." : ".") + "</div>";
    if (cats && cats.length) {
      h += '<p class="bcl-river-cats">National Weather Service stages for this gauge: ' +
        cats.map(function (c) { return esc(c.label) + " " + c.stage + " ft"; }).join(", ") +
        '. Those thresholds are published by the <a href="' + RIVER.nws + '" target="_blank" rel="noopener">NWS river forecast page</a>, which is where flooding is called, not here.</p>';
    }
    h += '<p><a href="' + RIVER.usgs + '" target="_blank" rel="noopener">USGS gauge page</a> · ' +
      '<a href="' + RIVER.nws + '" target="_blank" rel="noopener">NWS river forecast</a></p>';
    return h;
  }

  function fillRiver(el) {
    if (!el) return;
    var iv = "https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items?monitoring_location_id=USGS-" + RIVER.site + "&f=json";
    var cats = [], reading, retrieved;
    function paint() {
      if (!reading) return;
      var stale = [reading.stageAt, reading.flowAt].some(function (t) { return t && riverAge(t).stale; });
      var label = reading.stage != null ? reading.stage.toFixed(2) + " ft" : Math.round(reading.flow) + " cfs";
      statusRowSet(el, "river", stale ? "unknown" : "info", stale ? "Older reading. Check USGS." :
        label + " at Big Trees, " + riverTimeText(reading.stageAt || reading.flowAt));
      el.innerHTML = riverCardHTML(reading, cats) + statusRetrievedHTML(retrieved);
    }
    var thresholds = statusJSON("https://api.water.noaa.gov/nwps/v1/gauges/" + RIVER.lid).then(function (d) {
      cats = riverFloodCategories(d);
      paint();
    }).catch(function () { /* Thresholds are optional. */ });
    var gauge = statusJSON(iv).then(function (d) {
      reading = riverReading(d);
      if (!reading) throw new Error("no reading");
      retrieved = new Date();
      paint();
    }).catch(function () {
      statusRowSet(el, "river", "unknown", "Gauge not loading. Check USGS.");
      el.innerHTML = '<div class="bcl-name">River gauge: unavailable</div>' +
        "<p>The San Lorenzo River reading didn't load. That means there is no reading here, not that the river is low. " +
        'Check the <a href="' + RIVER.usgs + '" target="_blank" rel="noopener">USGS gauge page</a> and the ' +
        '<a href="' + RIVER.nws + '" target="_blank" rel="noopener">NWS river forecast</a>.</p>';
    });
    return Promise.all([thresholds, gauge]);
  }

  function rightNowStatic() {
    return '<div class="bcl-card" id="bcl-st-power" data-kind="Power · official links">' +
      '<div class="bcl-name">Power</div>' +
      '<div class="bcl-actionrow"><a href="https://pgealerts.alerts.pge.com/outage-tools/outage-map/" target="_blank" rel="noopener">Search PG&amp;E’s outage map by address</a></div>' +
      '<p>BCL does not track outages. Choose Current Outages on PG&amp;E’s map. During widespread outages, updates can take up to 30 minutes. Future PSPS Outages is a separate tab.</p>' +
      '<div class="bcl-actionrow"><a href="https://www.pge.com/en/account/manage-my-account/online-account-preferences/outage-alerts.html" target="_blank" rel="noopener">Get outage alerts for your address</a></div>' +
      '<div class="bcl-actionrow">Report an outage: <a href="tel:18007435002">1-800-743-5002</a></div>' +
      '<div class="bcl-meta">Downed line? Call 911 first, then PG&amp;E at 1-800-743-5000.</div></div>' +
      '<div class="bcl-card" data-kind="Fire and sirens · official links">' +
      '<div class="bcl-name">Sirens and smoke</div>' +
      '<div class="bcl-actionrow"><a href="https://web.pulsepoint.org/?agencies=44020" target="_blank" rel="noopener">See what the fire trucks are on: live BCFD calls</a></div>' +
      '<div class="bcl-actionrow"><a href="https://www.watchduty.org/" target="_blank" rel="noopener">Check for wildfire near you: Watch Duty</a></div>' +
      '<div class="bcl-actionrow"><a href="https://www.fire.ca.gov/incidents" target="_blank" rel="noopener">CAL FIRE incident list</a></div>' +
      '<div class="bcl-actionrow">Fire cameras near the valley: <a href="https://cameras.alertcalifornia.org/?id=Axis-Brookdale" target="_blank" rel="noopener">Brookdale</a> and <a href="https://cameras.alertcalifornia.org/?id=Axis-MtBielawski" target="_blank" rel="noopener">Mt. Bielawski</a> (ALERTCalifornia; steerable cameras for situational awareness, not an alert or all-clear)</div>' +
      '<div class="bcl-meta">Evacuation decisions come from <a href="https://www.cruzaware.org/" target="_blank" rel="noopener">CruzAware</a> and official orders only.</div></div>';
  }

  /* The Squarespace block carries a no-JS line ("Live status is available
     below" plus the sentence naming the feeds) so a reader without
     JavaScript is not left with an empty page. With the tool running it is
     two lines of meta copy sitting between the reader and the snapshot they
     came for. Hide it rather than remove it: crawlers and the no-JS path
     still get it, and a second boot() cannot double-hide anything. */
  function hideStatusFallbackCopy(root) {
    var body = root.parentNode;
    if (!body) return;
    var kids = [].slice.call(body.children), i, el;
    for (i = 0; i < kids.length; i++) {
      el = kids[i];
      if (el === root) break;
      if (/^h[1-6]$/i.test(el.tagName) && /live status is available below/i.test(el.textContent || "")) {
        el.className += " bcl-jsfallback";
        if (kids[i + 1] && kids[i + 1].tagName === "P" && kids[i + 1] !== root) {
          kids[i + 1].className += " bcl-jsfallback";
        }
      }
    }
  }

  /* Progressive disclosure for the evergreen guide under the snapshot.
     The guide is ~1,000 words: methodology, limitations, failure guidance and
     eight FAQs, all expanded, running about three times the height of the
     live snapshot above it. A resident checking whether Highway 9 is moving
     should not scroll past a manual to reach the next thing.

     Nothing is deleted and no copy is rewritten. Each H3 section becomes a
     closed <details>; each FAQ H4 becomes its own. The FAQPage JSON-LD is a
     separate script block and is untouched, and collapsed content stays in
     the DOM, so parsers see exactly what they saw before.

     Two things stay open on purpose: "Related pages", which is navigation,
     and the paragraph of three phone numbers, which is the one piece of the
     guide somebody in an outage actually needs at a glance. */
  /* The original H3/H4 element moves INTO the summary rather than having its
     text copied out. Copying left the heading behind as an orphan above the
     rows and doubled the guide's word count, and a summary built from bare
     text would have dropped the heading level that screen readers and the
     page outline depend on. */
  function statusDisc(heading, nodes, open) {
    var d = document.createElement("details");
    d.className = "bcl-disc";
    if (open) d.open = true;
    var s = document.createElement("summary");
    s.appendChild(heading);
    var wrap = document.createElement("div");
    wrap.className = "bcl-disc-body";
    nodes.forEach(function (n) { wrap.appendChild(n); });
    d.appendChild(s);
    d.appendChild(wrap);
    return d;
  }

  function collapseStatusGuide() {
    var guide = document.getElementById("bcl-status-guide");
    if (!guide || guide.getAttribute("data-bcl-collapsed") === "1") return;
    guide.setAttribute("data-bcl-collapsed", "1");

    var kids = [].slice.call(guide.children), out = [], i, el, heading, group, keepVisible;

    for (i = 0; i < kids.length; i++) {
      el = kids[i];
      if (el.tagName !== "H3" && el.tagName !== "H4") { out.push(el); continue; }

      heading = el;
      group = [];
      keepVisible = null;
      for (i = i + 1; i < kids.length; i++) {
        if (kids[i].tagName === "H3" || kids[i].tagName === "H4") { i--; break; }
        /* Pull the emergency phone numbers back out of the collapsed body. */
        if (!keepVisible && /^three numbers worth keeping/i.test((kids[i].textContent || "").trim())) {
          keepVisible = kids[i];
          continue;
        }
        group.push(kids[i]);
      }

      /* "Questions we get" and "Related pages" are signposts, not content:
         the first labels the eight FAQ rows that follow, the second holds one
         short paragraph of links. Both stay as plain headings. */
      if (!group.length || /^(questions we get|related pages)/i.test((heading.textContent || "").trim())) {
        out.push(heading);
        group.forEach(function (n) { out.push(n); });
      } else {
        out.push(statusDisc(heading, group, false));
      }
      if (keepVisible) out.push(keepVisible);
    }

    out.forEach(function (n) { guide.appendChild(n); });
    /* Close each run of rows with a bottom rule so a stack reads as a list
       rather than as rows that trail off. */
    [].slice.call(guide.querySelectorAll(".bcl-disc")).forEach(function (d) {
      var next = d.nextElementSibling;
      if (!next || next.className.indexOf("bcl-disc") < 0) d.className += " bcl-disc-last";
    });
  }

  function initStatusShortcuts(root) {
    if (document.getElementById('bcl-status-shortcuts')) return;
    var host = document.querySelector('.bcl-hero .bcl-wrap');
    if (!host) host = root;
    var nav = document.createElement('nav');
    nav.id = 'bcl-status-shortcuts';
    nav.className = 'bcl-status-shortcuts';
    nav.setAttribute('aria-label', 'Official roads, power and alerts');
    nav.innerHTML = '<a href="https://www.cruzaware.org/">Sign up for CruzAware</a>' + '<a href="https://quickmap.dot.ca.gov/">State roads</a>' +
      '<a href="https://santacruzcountyca.gov/Default.aspx?TabID=7953">County emergency updates and evacuation map</a>' +
      '<a href="https://experience.arcgis.com/experience/09f637a4d84946edbb5aab283766c9de/">County roads</a>' +
      '<a href="https://pgealerts.alerts.pge.com/outage-tools/outage-map/">Power outages</a>' +
      '<a href="https://www.watchduty.org/">Watch Duty</a>' +
      '<a href="https://web.pulsepoint.org/?agencies=44020">PulsePoint</a>' +
      '<a class="bcl-sc-911" href="tel:911">Call 911</a>';
    /* Batch C: answer first. The official links sit under the status row
       instead of in the hero, ahead of any data. */
    var rowList = root && root.querySelector ? root.querySelector(".bcl-strows") : null;
    if (rowList) { rowList.parentNode.insertBefore(nav, rowList.nextSibling); return; }
    if (host === root) host.insertBefore(nav, host.firstChild);
    else {
      var heading = host.querySelector('h1'), intro = heading && heading.nextElementSibling;
      host.insertBefore(nav, intro ? intro.nextSibling : host.firstChild);
    }
  }

  /* The banner states only what official sources reported, never a verdict on
     conditions this page cannot see (power, county roads, what a river reading
     means). alerts: NWS event names, or null when NWS could not be checked.
     roads: count of active Caltrans closures, or null when the feed failed. */
  function statusVerdictHTML(alerts, roads, full9) {
    var warning = full9 && roads >= full9 ?
      '<div class="bcl-verdict-title">Highway 9: ' + esc(String(full9)) + (full9 === 1 ? " full closure" : " full closures") + ' reported by Caltrans.</div>' : "";
    var emergency = '<div class="bcl-verdict is-alert" role="alert"><div class="bcl-verdict-mark" aria-hidden="true">!</div><div>' + warning;
    var roadLine = roads === undefined ? "Checking the Caltrans lane closure feed." : roads == null ? "Caltrans closures could not be checked; see QuickMap."
      : roads === 0 ? "No matching lane work listed. Check current road restrictions."
      : roads + " Caltrans lane closure report" + (roads === 1 ? "" : "s") + " on nearby state highways. Check restrictions before driving.";
    if (alerts == null) {
      return (warning ? emergency : '<div class="bcl-verdict is-unknown" role="status"><div class="bcl-verdict-mark" aria-hidden="true">?</div><div>') +
        '<div class="bcl-verdict-title">Weather alerts could not be checked.</div>' +
        '<p>That is not an all-clear. Check <a href="https://www.cruzaware.org/">CruzAware</a> and <a href="https://forecast.weather.gov/MapClick.php?lat=37.1261&amp;lon=-122.1222">weather.gov</a>. ' + esc(roadLine) + '</p>' +
        '</div></div>';
    }
    if (alerts.length) {
      return emergency +
        '<div class="bcl-verdict-title">' + (alerts.length === 1 ? "Weather alert in effect: " : alerts.length + " weather alerts in effect: ") + esc(alerts.join(", ")) + '</div>' +
        '<p>See <a href="https://forecast.weather.gov/MapClick.php?lat=37.1261&amp;lon=-122.1222">local NWS details</a>. <a href="https://www.cruzaware.org/">Sign up for CruzAware</a>. ' + esc(roadLine) + '</p>' +
        '</div></div>';
    }
    return (warning ? emergency : '<div class="bcl-verdict is-neutral" role="status"><div class="bcl-verdict-mark" aria-hidden="true">i</div><div>') +
      '<div class="bcl-verdict-title">NWS lists no active alerts for the downtown Boulder Creek point.</div>' +
      '<p>' + esc(roadLine) + ' Power and county roads are not tracked here; use the buttons below.</p>' +
      '</div></div>';
  }

  // NWS commonly starts a headline with the event. Keep the complete headline,
  // including issue and expiry times. Never combine distinct alerts.
  function alertHeadlineHTML(p) {
    var event = String(p.event || "Weather alert").trim();
    var headline = typeof p.headline === "string" ? p.headline.trim() : "";
    var prefix = headline.slice(0, event.length);
    if (event && prefix.toLowerCase() === event.toLowerCase() &&
        (!headline[event.length] || /[\s:,.\u2013\u2014-]/.test(headline[event.length]))) {
      return "<strong>" + esc(prefix) + "</strong>" + esc(headline.slice(event.length));
    }
    return "<strong>" + esc(event) + "</strong>" + (headline ? " " + esc(headline) : "");
  }

  function recentRainHTML() {
    var maps = "https://www.cnrfc.noaa.gov/precipMaps.php?group=sf&amp;hour=";
    return '<nav class="bcl-recent-rain" aria-label="Recent rain">' +
      '<strong>Recent rain</strong>' +
      '<a href="https://santacruz.onerain.com/rain/">Santa Cruz County gauges</a>' +
      '<a href="' + maps + '6&amp;synoptic=0">NOAA 6-hour map</a>' +
      '<a href="' + maps + '24&amp;synoptic=0">NOAA 24-hour map</a>' +
      '<span>Stations and time periods vary. Check the observation time.</span></nav>';
  }

  function checkedAlerts(d, now) {
    var time = now == null ? Date.now() : +now;
    if (!d || d.type !== "FeatureCollection" || !Array.isArray(d.features) ||
        !recentSource(Date.parse(d.updated), 30, time)) throw new Error("Unverified NWS feed");
    d.features.forEach(function (a) {
      var p = a.properties || {};
      if (typeof p.event !== "string" || !p.event.trim() || p.status !== "Actual" || !["Alert", "Update"].includes(p.messageType) ||
          !(Date.parse(p.expires) > time) || (p.ends && !(Date.parse(p.ends) > time))) {
        throw new Error("Unverified alert");
      }
    });
    return d.features;
  }

  function initStatus(root) {
    root.innerHTML =
      '<div class="bcl-verdict is-unknown" role="status"><div class="bcl-verdict-mark" aria-hidden="true">&#8230;</div><div><div class="bcl-verdict-title">Checking official alerts&#8230;</div><p>This page links to official sources; it never replaces them.</p></div></div>' +
      '<ul class="bcl-strows" aria-label="Conditions at a glance">' +
      [["hwy9", "Highway 9", "Checking Caltrans", "#bcl-st-roads"], ["power", "Power", "Not tracked here. See the PG&E outage map.", "#bcl-st-power"],
        ["air", "Air", "Checking", "#bcl-st-air"], ["weather", "Weather", "Checking alerts", "#bcl-st-weather"], ["river", "River", "Checking the gauge", "#bcl-st-river"]]
        .map(function (r) {
          return '<li class="bcl-strow" data-k="' + r[0] + '" data-tone="' + (r[0] === "power" ? "info" : "unknown") + '"><a href="' + r[3] + '"><span class="bcl-strow-dot" aria-hidden="true"></span>' +
            '<b>' + esc(r[1]) + '</b><span class="bcl-strow-txt">' + esc(r[2]) + "</span></a></li>";
        }).join("") + "</ul>" +
      recentRainHTML() +
      '<h3>Right now</h3>' +
      /* Use one grid with uniform column counts and card widths. grid-auto-rows:1fr supplies equal heights. */
      '<div class="bcl-status-grid">' +
      '<div class="bcl-card bcl-aqi" id="bcl-st-air" data-kind="Air · modeled estimate"><div class="bcl-count">Checking air quality…</div></div>' +
      '<div class="bcl-card bcl-roads" id="bcl-st-roads" data-kind="Roads · Caltrans closures"><div class="bcl-count">Checking Caltrans closures…</div></div>' +
      '<div class="bcl-card bcl-river" id="bcl-st-river" data-kind="River · USGS gauge"><div class="bcl-count">Checking the river gauge…</div></div>' +
      rightNowStatic() +
      "</div>" +
      '<p class="bcl-note">Each available panel shows when it was retrieved. An unavailable panel is not an all-clear.</p>' +
      '<div class="bcl-nws" id="bcl-st-weather" style="margin-top:18px;"><div class="bcl-count">Checking National Weather Service…</div></div>' +
      sirensLinks();

    hideStatusFallbackCopy(root);
    collapseStatusGuide();
    initStatusShortcuts(root);

    var nwsRoot = root.querySelector(".bcl-nws");
    nwsRoot.innerHTML = '<div class="bcl-nws-alerts">Checking NWS alerts…</div><div class="bcl-nws-forecast">Checking the forecast…</div>';
    var details = nwsRoot.querySelector(".bcl-nws-alerts");
    var forecast = nwsRoot.querySelector(".bcl-nws-forecast");
    var point = NWS_POINT.lat + "," + NWS_POINT.lon;
    var link = '<a href="https://forecast.weather.gov/MapClick.php?lat=37.1261&amp;lon=-122.1222">NWS alerts and forecast for Boulder Creek</a>';
    var host = root.closest("#bcl-mountain-status") || root;
    var heading = host.querySelector("h1");
    var verdict = root.querySelector(".bcl-verdict");
    if (heading) heading.insertAdjacentElement("afterend", verdict);
    var last = 0;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "bcl-btn bcl-refresh";
    var summary = root.querySelector(".bcl-strows");
    verdict.insertAdjacentElement("afterend", summary);
    summary.insertAdjacentElement("afterend", button);

    // Keep the previous, timestamped snapshot visible while rechecking.
    // Alert availability never depends on the forecast or highway feeds.
    function refresh() {
      if (!root.isConnected || button.disabled) return;
      last = Date.now();
      button.disabled = true;
      button.textContent = "Checking sources…";
      var names, roads, checked, full9;
      function banner() {
        var el = host.querySelector(".bcl-verdict");
        if (el && names !== undefined) el.outerHTML = statusVerdictHTML(names, roads, full9);
      }
      var roadCheck = fillCaltrans(root.querySelector(".bcl-roads"), function (n) { full9 = n; }).then(function (n) {
        roads = n;
        banner();
      });
      var alertCheck = statusJSON("https://api.weather.gov/alerts/active?point=" + point).then(function (d) {
        var alerts = checkedAlerts(d);
        names = alerts.map(function (a) { return a.properties.event; });
        checked = new Date();
        statusRowSet(nwsRoot, "weather", names.length ? "bad" : "info",
          (names.length ? names.join(", ") : "No NWS alerts listed for this point") + " · " + riverTimeText(checked));
        details.innerHTML = alerts.map(function (a) {
          var p = a.properties;
          return '<div class="bcl-alert">' + alertHeadlineHTML(p) + '</div>';
        }).join("") + '<p>' + link + '</p>' + statusRetrievedHTML(checked);
        banner();
      }).catch(function () {
        names = null;
        statusRowSet(nwsRoot, "weather", "unknown", "Alerts unverified. Check NWS.");
        details.innerHTML = '<p>Alerts unavailable or out of date. Check ' + link + '.</p>';
        banner();
      });
      var forecastCheck = statusJSON("https://api.weather.gov/points/" + point).then(function (p) {
        if (!/^https:\/\/api\.weather\.gov\/gridpoints\/MTR\//.test(p.properties.forecast)) throw new Error("Unexpected NWS grid");
        return statusJSON(p.properties.forecast);
      }).then(function (d) {
        var p = d.properties, periods = p.periods.slice(0, 4);
        if (!recentSource(Date.parse(p.updateTime), 720) || !periods.length ||
            !(Date.parse(periods[0].endTime) > Date.now())) throw new Error("Old forecast");
        forecast.innerHTML = '<h3>Forecast (NWS)</h3><div class="bcl-forecast-grid">' +
          periods.map(function (v) {
            if (!v.name || !(v.detailedForecast || v.shortForecast)) throw new Error("Incomplete forecast");
            return '<div class="bcl-card"><div class="bcl-name">' + esc(v.name) + "</div><p>" +
              esc(v.detailedForecast || v.shortForecast) + "</p></div>";
          }).join("") + "</div><p>Forecast updated " + esc(riverTimeText(p.updateTime)) + ".</p>" + statusRetrievedHTML();
      }).catch(function () { forecast.innerHTML = '<p>Forecast unavailable or out of date. Check ' + link + '.</p>'; });
      Promise.allSettled([alertCheck, roadCheck, forecastCheck, fillAQI(root.querySelector(".bcl-aqi")),
        fillRiver(root.querySelector(".bcl-river"))]).then(function () {
        button.textContent = "Refresh conditions";
        button.disabled = false;
      });
    }
    button.addEventListener("click", refresh);
    function resume() {
      if (!root.isConnected) {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", resume);
      } else if (!document.hidden && Date.now() - last >= 300000) refresh();
    }
    var timer = setInterval(resume, 30000);
    document.addEventListener("visibilitychange", resume);
    refresh();
  }

  /* ---------- SLV rain and water year tracker ----------
     History layer for Mountain Status, never a replacement for it. Mountain
     Status answers "what is happening right now"; this answers "how does this
     season compare with the eighty-seven years on record". The two are linked
     both ways and neither speaks for the other.

     Data: data/rain.json, rebuilt by rain/refresh_rain.py from NOAA ACIS,
     station USC00040673 (Ben Lomond No. 4, 435 ft, daily since 1937). The
     refresh compares daily and monthly water-year aggregates where both
     series exist, rejects disagreements, and lists years without a monthly
     comparison. Historical amounts still need their source/parity checks.

     Freshness rules, the Mountain Status standard applied to a record rather
     than to live conditions:
       * every number wears the date it was read and the age of that reading;
       * a gap in the record is stated as a gap, with the dates, and season
         totals that contain one are called a floor rather than a total;
       * a station that has stopped reporting is reported as behind, never as
         a dry spell, and the reader is sent to the live sources;
       * a failed fetch says the record is unavailable, which is not an
         all-clear about rain, drought, or anything else.

     Colour: one validated hue #2a7d55 on surface #fffdf8 (all six dataviz
     checks pass). The historical band and median are deliberately neutral
     gray, not a second hue, because this is an emphasis chart: the current
     season is the series, history is context. Two steps of the brand green
     fail the normal-vision separation floor, so emphasis is carried by direct
     labels. See agent-memory/bcl-chart-palette.md. */

  var RAIN = {
    file: "rain.json",
    article: "/around-town/twenty-years-of-rain-san-lorenzo-valley",
    status: "/mountain-status",
    nws: "https://forecast.weather.gov/MapClick.php?lat=37.1261&amp;lon=-122.1222",
    acis: "https://www.rcc-acis.org/",
    hue: "#2a7d55",
    surface: "#fffdf8",
    grid: "#e6e1d4",
    ink: "#1c2a26",
    muted: "#626c66",
    band90: "#eae6d8",
    band50: "#d9d4c2",
    stale_days: 4
  };

  /* The canonical 365-day water year, October through September, built from the
     month lengths so it cannot drift from the Python side. February 29 shares
     February 28's slot: its rain still lands in every later cumulative total. */
  var RAIN_MONTHS = [[10, 31], [11, 30], [12, 31], [1, 31], [2, 28], [3, 31],
                     [4, 30], [5, 31], [6, 30], [7, 31], [8, 31], [9, 30]];
  var RAIN_WY_DAYS = 365;

  function rainMonthStarts() {
    var out = [], i = 1;
    RAIN_MONTHS.forEach(function (m) {
      out.push({ month: m[0], start: i, end: i + m[1] - 1, label: MON_SHORT[m[0] - 1] });
      i += m[1];
    });
    return out;
  }

  function rainWaterYear(dayKey) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dayKey || ""));
    if (!m) return null;
    return +m[2] >= 10 ? +m[1] + 1 : +m[1];
  }

  function rainWaterYearDay(dayKey) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dayKey || ""));
    if (!m) return null;
    var month = +m[2], day = Math.min(+m[3], month === 2 ? 28 : 31);
    var starts = rainMonthStarts(), i;
    for (i = 0; i < starts.length; i++) {
      if (starts[i].month === month) return starts[i].start + day - 1;
    }
    return null;
  }

  /* Today in Pacific time, computed for the date in question. Never a fixed
     UTC offset: America/Los_Angeles is -7 in summer and -8 from the first
     Sunday in November, and a constant silently shifts every date across that
     boundary. If the browser cannot resolve the zone we return null and the
     page omits the age lines rather than printing a guess. */
  function rainPacificDay(now) {
    return pacificDayKey(now);
  }

  function rainInches(n) {
    return (n == null || isNaN(n)) ? "" : Number(n).toFixed(2) + " in";
  }

  function rainLongDate(dayKey) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dayKey || ""));
    if (!m) return "";
    return MON_SHORT[+m[2] - 1] + " " + +m[3] + ", " + m[1];
  }

  function rainAgeWords(days) {
    if (days == null) return "";
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    return days + " days ago";
  }

  /* What the reader is told about how current the record is. Two separate
     clocks, because they fail separately: the station can stop reporting while
     the file rebuilds fine, and the file can go stale while the station reports. */
  function checkedRain(d, today) {
    var c = (d || {}).current || {};
    var through = c.through;
    if (!d || !d.station || d.station.id !== "USC00040673" || !d.band || !d.totals ||
        !/^\d{4}-\d{2}-\d{2}$/.test(through) || !Number.isFinite(Date.parse(through)) ||
        new Date(through).toISOString().slice(0, 10) !== through || (today && through > today) ||
        !Number.isFinite(c.to_date) || c.to_date < 0 || rainWaterYear(through) !== c.wy ||
        !Array.isArray(c.cumulative) || c.day_index !== rainWaterYearDay(through) ||
        c.cumulative[c.day_index - 1] !== c.to_date || !Array.isArray(d.band.p50) ||
        d.band.p50.length !== 365 || d.band.p50[c.day_index - 1] !== c.normal_to_date || !Array.isArray(c.gaps) ||
        c.missing_days !== c.gaps.length || !Number.isFinite(Date.parse(d.generated_at)) ||
        !d.updated || d.updated < through || (today && d.updated > today)) throw new Error("Invalid rain record");
    return d;
  }

  function loadRainRecord() {
    var today = rainPacificDay();
    function read(url) {
      return statusJSON(url).then(function (d) { return checkedRain(d, today); });
    }
    var origin = "https://raw.githubusercontent.com/gaughanadrienne-gif/bcl-site-assets/main/data/" + RAIN.file;
    return read(REPO + "/data/" + RAIN.file).then(function (d) {
      if (!today || d.updated === today) return d;
      return read(origin).then(function (fresh) {
        return fresh.current.through >= d.current.through &&
          Date.parse(fresh.generated_at) > Date.parse(d.generated_at) ? fresh : d;
      }).catch(function () { return d; });
    }, function () { return read(origin); });
  }

  // Show a newer daily observation separately. Only the checked daily/monthly
  // build can change the totals, storm boundaries, rankings and chart.
  function newerDaily(d, day) {
    if (!d || !d.meta || d.meta.uid !== 2629 || !Array.isArray(d.data) || d.data.length !== 1) return "";
    var row = d.data[0];
    if (!Array.isArray(row) || row[0] !== day) return "";
    if (row[1] === "T") return "a trace of rain";
    return /^\d+(?:\.\d{1,2})?$/.test(String(row[1])) ? rainInches(+row[1]) : "";
  }

  function showDaily(root, current, today) {
    if (!today || today <= current.through || rainWaterYear(today) !== current.wy) return;
    statusJSON("https://data.rcc-acis.org/StnData?sid=USC00040673&sdate=" + today +
      "&edate=" + today + "&elems=pcpn&output=json").then(function (d) {
      var amount = newerDaily(d, today);
      var box = root.querySelector(".bcl-rain-daily");
      if (amount && box) box.textContent = "Ben Lomond No. 4 reported " + amount + " for " + rainLongDate(today) +
        ". The charts and totals through " + rainLongDate(current.through) + " exclude this newer reading.";
    }).catch(function () { /* Keep the dated history and its delay notice. */ });
  }

  function rainFreshness(payload, today) {
    var current = (payload || {}).current || {};
    var obsAge = current.through ? dayAge(current.through, today) : null;
    var fileAge = payload && payload.updated ? dayAge(payload.updated, today) : null;
    return {
      through: current.through || "",
      observationAge: obsAge,
      fileAge: fileAge,
      behind: obsAge != null && obsAge > RAIN.stale_days,
      knownToday: !!today
    };
  }

  function rainFreshnessHTML(payload, today) {
    var f = rainFreshness(payload, today);
    var station = (payload || {}).station || {};
    var h = '<div class="bcl-count">';
    if (f.through) {
      h += "GAUGE READINGS INCLUDED THROUGH " + esc(rainLongDate(f.through).toUpperCase());
      if (f.knownToday && f.observationAge != null) {
        h += " · " + esc(rainAgeWords(f.observationAge).toUpperCase());
      }
    } else {
      h += "NO READING DATE IN THIS FILE";
    }
    if (payload && payload.updated) {
      h += " · RECORD REBUILT " + esc(rainLongDate(payload.updated).toUpperCase());
    }
    h += "</div>";
    if (f.through && today && f.through < today) {
      h += '<p class="bcl-note bcl-rain-daily" role="status">This daily record excludes rain after ' +
        esc(rainLongDate(f.through)) + '. New readings can arrive after the daily update.</p>';
    }
    if (f.behind || !f.through) {
      h += '<div class="bcl-note"><strong>The gauge record is behind.</strong> ' +
        "Ben Lomond No. 4 is a once-a-day cooperative gauge and its readings reach NOAA on a delay, " +
        "so rain that fell in the last few days may not be counted here yet. A season total that has " +
        "stopped moving means the record has stopped arriving, not that it has stopped raining. " +
        'For what is falling now, use the <a href="' + RAIN.nws + '" target="_blank" rel="noopener">National Weather Service</a> ' +
        'and <a href="' + RAIN.status + '">Mountain Status</a>.</div>';
    } else if (station.name) {
      h += '<p class="bcl-rain-src">Source: NOAA cooperative gauge ' + esc(station.name) +
        " (" + esc(station.id || "") + "), " + esc(station.elevation_ft || "") +
        ' ft, daily rainfall since ' + esc(station.record_starts || "") +
        ', read through the <a href="' + RAIN.acis + '" target="_blank" rel="noopener">NOAA Regional Climate Centers ACIS service</a>. ' +
        'This is history, not a forecast: for current conditions see <a href="' + RAIN.status + '">Mountain Status</a>.</p>';
    }
    return h;
  }

  /* The gap sentence. It says how many readings are missing, when they fell,
     and what that does to the season total, because "7 missing days" means
     something very different in January than in July. */
  function rainGapNote(current) {
    var gaps = (current || {}).gaps || [];
    var n = (current || {}).missing_days || 0;
    if (!n) {
      if (current.accumulated_days) return "Multi-day totals are included. Rainfall on individual days may be unknown.";
      return "No missing daily readings through " + rainLongDate(current.through) + ".";
    }
    var wet = (current || {}).wet_season_gaps || 0;
    var s = n === 1 ? "One day" : n + " days";
    var note = s + " of this water year " + (n === 1 ? "has" : "have") +
      " no reading at the gauge, so the season total is a floor rather than a full total: " +
      "the true figure is at least that much.";
    if (wet === 0) {
      note += " All of the gaps fall outside the wet half of the year, October through March, " +
        "which is when nearly all of the valley's rain arrives, but the amount missed is unknown.";
    } else {
      note += " " + (wet === 1 ? "One gap falls" : wet + " of the gaps fall") +
        " inside the wet season, October through March, when a single missed day can cost inches.";
    }
    if (gaps.length && gaps.length <= 14) {
      note += " Missing: " + gaps.map(rainLongDate).join(", ") + ".";
    }
    if ((current || {}).accumulated_days) {
      note += " " + current.accumulated_days +
        " reading" + (current.accumulated_days === 1 ? "" : "s") +
        " arrived as a multi-day accumulated total, which keeps the season sum right while leaving those individual days unknown.";
    }
    return note;
  }

  /* Season to date against the same date in the reportable years. Deliberately
     phrased as a count of years, not a percentile: "wetter than 36 of 67 years
     by this date" is checkable, and it does not imply a smoothness the record
     does not have. */
  function rainSeasonSummary(payload) {
    var current = (payload || {}).current || {};
    var record = (payload || {}).record || {};
    var normal = current.normal_to_date;
    var pct = (normal != null && normal > 0 && current.to_date != null)
      ? Math.round((current.to_date / normal) * 100) : null;
    return {
      wy: current.wy,
      toDate: current.to_date,
      normal: normal,
      pctOfNormal: pct,
      drier: current.drier_years_to_date,
      years: current.years_compared,
      through: current.through,
      median: record.median,
      floor: !!current.missing_days
    };
  }

  function rainRankText(drier, years, incomplete) {
    if (incomplete) return "Incomplete observations; rank not available";
    if (drier == null || !years) return "";
    if (drier === 0) return "no compared year has a lower recorded total by this date";
    if (drier === years) return "the wettest start to a year in the record";
    return "wetter than " + drier + " of " + years + " years by this date";
  }

  /* Derive the median/mean explanation from record counts. Missing data returns an empty string and leaves the plain median tile. */
  function rainSkewNote(payload) {
    var rec = (payload || {}).record || {};
    var totals = (payload || {}).totals || {};
    if (rec.mean == null) return "";
    var vals = Object.keys(totals).map(function (k) { return totals[k]; })
      .filter(function (v) { return typeof v === "number"; });
    if (!vals.length) return "The average is " + rainInches(rec.mean) + ".";
    var big = vals.filter(function (v) { return v > 60; }).length;
    if (!big) return "The average is " + rainInches(rec.mean) + ".";
    return "The average is " + rainInches(rec.mean) + ", pulled up by the wettest years: " +
      big + " of " + vals.length + " topped 60 inches.";
  }

  function rainStatsHTML(payload) {
    var s = rainSeasonSummary(payload);
    var tiles = [];
    tiles.push(["Season to date, water year " + (s.wy || ""),
                s.floor ? rainInches(s.toDate) + " or more" : rainInches(s.toDate),
                s.through ? "through " + rainLongDate(s.through) : ""]);
    /* Label statistics explicitly as median or mean: the rainfall record is right-skewed, so these summaries are not interchangeable. */
    tiles.push(["Median by this date", rainInches(s.normal),
                "median of " + (s.years || 0) + " years with enough data to compare"]);
    tiles.push(["Against that median",
                s.pctOfNormal != null ? s.pctOfNormal + "%" : "not available",
                s.floor ? "Incomplete observations; rank not available" : rainRankText(s.drier, s.years, s.floor)]);
    tiles.push(["Median full water year", rainInches(s.median),
                "median, October to September. " + rainSkewNote(payload)]);
    return '<div class="bcl-rain-tiles">' + tiles.map(function (t) {
      return '<div class="bcl-rain-tile"><span class="bcl-rain-tile-label">' + esc(t[0]) +
        '</span><span class="bcl-rain-tile-value">' + esc(t[1]) +
        '</span><span class="bcl-rain-tile-note">' + esc(t[2]) + "</span></div>";
    }).join("") + "</div>";
  }

  /* ---------- chart A: this season against the record ----------
     Emphasis form. One series in the accent hue (this water year), history as
     neutral washes behind it. Month-wide hit rectangles carry <title> text so
     the chart has native tooltips without any hover JS, and the month table
     below it carries every number for anyone the tooltips do not reach. */

  function rainNiceMax(v) {
    var step = v > 60 ? 20 : 10;
    return Math.max(step, Math.ceil((v * 1.04) / step) * step);
  }

  function rainSeasonChart(payload) {
    var band = (payload || {}).band || {};
    var current = (payload || {}).current || {};
    var series = current.cumulative || [];
    var p10 = band.p10 || [], p50 = band.p50 || [], p90 = band.p90 || [];
    var p25 = band.p25 || [], p75 = band.p75 || [];
    if (p50.length !== RAIN_WY_DAYS) return "";

    var W = 860, H = 362, L = 46, R = 18, T = 26, B = 56;
    var PW = W - L - R, PH = H - T - B;
    var ymax = rainNiceMax(Math.max(p90[p90.length - 1] || 0,
                                    series.length ? series[series.length - 1] : 0));
    function X(i) { return L + (i - 1) * PW / (RAIN_WY_DAYS - 1); }
    function Y(v) { return T + PH - (Math.max(0, v) / ymax) * PH; }

    function areaPath(hi, lo) {
      var d = [], i;
      for (i = 0; i < RAIN_WY_DAYS; i++) d.push((i ? "L" : "M") + X(i + 1).toFixed(1) + "," + Y(hi[i]).toFixed(1));
      for (i = RAIN_WY_DAYS - 1; i >= 0; i--) d.push("L" + X(i + 1).toFixed(1) + "," + Y(lo[i]).toFixed(1));
      return d.join(" ") + " Z";
    }
    function linePath(values) {
      var d = [], i;
      for (i = 0; i < values.length; i++) d.push((i ? "L" : "M") + X(i + 1).toFixed(1) + "," + Y(values[i]).toFixed(1));
      return d.join(" ");
    }

    var p = [];
    p.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" width="100%" role="img" ' +
      'aria-label="' + esc("Water year " + (current.wy || "") + " rainfall so far at the Ben Lomond No. 4 gauge, " +
        rainInches(current.to_date) + " through " + rainLongDate(current.through) +
        ", drawn against the range of the " + ((payload.record || {}).reportable_years || 0) +
        " reportable years on record. The median total by this date is " + rainInches(current.normal_to_date) + ".") + '" ' +
      'style="max-width:' + W + 'px;height:auto;display:block;margin:0 auto;font-family:inherit">');
    p.push("<desc>" + esc("Season-to-date rainfall accumulates from October 1. The two gray bands are the middle " +
      "80 percent and the middle half of the reportable years on record; the thin gray line is the median. " +
      "The dotted vertical line marks the last reading at the gauge: this year's line stops there and nothing " +
      "beyond it is a projection. Years missing more than five days of record are left out of the comparison " +
      "rather than estimated.") + "</desc>");
    p.push('<rect width="' + W + '" height="' + H + '" fill="' + RAIN.surface + '"/>');

    var step = ymax > 60 ? 20 : 10, v;
    for (v = 0; v <= ymax; v += step) {
      p.push('<line x1="' + L + '" y1="' + Y(v).toFixed(1) + '" x2="' + (L + PW) + '" y2="' + Y(v).toFixed(1) +
        '" stroke="' + RAIN.grid + '" stroke-width="1"/>');
      p.push('<text x="' + (L - 8) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end" font-size="11" fill="' +
        RAIN.muted + '" style="font-variant-numeric:tabular-nums">' + v + "</text>");
    }
    p.push('<text x="' + (L - 8) + '" y="' + (T - 10) + '" text-anchor="end" font-size="11" fill="' + RAIN.muted + '">inches</text>');

    if (p10.length === RAIN_WY_DAYS && p90.length === RAIN_WY_DAYS) {
      p.push('<path d="' + areaPath(p90, p10) + '" fill="' + RAIN.band90 + '"/>');
    }
    if (p25.length === RAIN_WY_DAYS && p75.length === RAIN_WY_DAYS) {
      p.push('<path d="' + areaPath(p75, p25) + '" fill="' + RAIN.band50 + '"/>');
    }
    p.push('<path d="' + linePath(p50) + '" fill="none" stroke="' + RAIN.muted + '" stroke-width="1"/>');

    if (series.length > 1) {
      p.push('<path d="' + linePath(series) + '" fill="none" stroke="' + RAIN.hue +
        '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>');
      var lastI = series.length, lastV = series[series.length - 1];
      /* A hairline drops from the last reading to the axis. Without it the
         median line carrying on past the end dot can read as a forecast of
         where this year is heading, which this page must never imply. */
      p.push('<line x1="' + X(lastI).toFixed(1) + '" y1="' + Y(lastV).toFixed(1) + '" x2="' + X(lastI).toFixed(1) +
        '" y2="' + Y(0).toFixed(1) + '" stroke="' + RAIN.muted + '" stroke-width="1" stroke-dasharray="2 3" opacity="0.7"/>');
      p.push('<circle cx="' + X(lastI).toFixed(1) + '" cy="' + Y(lastV).toFixed(1) + '" r="4.5" fill="' + RAIN.hue +
        '" stroke="' + RAIN.surface + '" stroke-width="2"/>');
      /* The one direct label: the number the whole chart exists to show.
         It flips to the left of the dot once the season runs past the middle,
         so it can never be clipped by the right edge. */
      var lx = X(lastI), anchor = "start", dx = 9;
      if (lx > L + PW * 0.6) { anchor = "end"; dx = -9; }
      p.push('<text x="' + (lx + dx).toFixed(1) + '" y="' + (Y(lastV) - 8).toFixed(1) + '" text-anchor="' + anchor +
        '" font-size="11.5" fill="' + RAIN.ink + '" stroke="' + RAIN.surface + '" stroke-width="3.5" paint-order="stroke" ' +
        'style="font-variant-numeric:tabular-nums">' + esc(Number(lastV).toFixed(2)) + " in</text>");
      p.push('<text x="' + (lx + dx).toFixed(1) + '" y="' + (Y(lastV) - 21).toFixed(1) + '" text-anchor="' + anchor +
        '" font-size="10" fill="' + RAIN.muted + '" stroke="' + RAIN.surface + '" stroke-width="3" paint-order="stroke">WY' +
        esc(current.wy || "") + "</text>");
    }

    p.push('<line x1="' + L + '" y1="' + Y(0).toFixed(1) + '" x2="' + (L + PW) + '" y2="' + Y(0).toFixed(1) +
      '" stroke="' + RAIN.grid + '" stroke-width="1"/>');
    rainMonthStarts().forEach(function (m) {
      p.push('<text x="' + X(m.start + (m.end - m.start) / 2).toFixed(1) + '" y="' + (T + PH + 16) +
        '" text-anchor="middle" font-size="10.5" fill="' + RAIN.muted + '">' + esc(m.label) + "</text>");
      /* Invisible month-wide hit target so the chart has real tooltips with no
         hover script. Native <title> works for mouse users and is exposed to
         assistive tech; the month table below carries the same numbers. */
      var seasonEnd = Math.min(m.end, series.length);
      var partial = seasonEnd >= m.start && seasonEnd < m.end;
      var tip = (partial ? "Through " + rainLongDate(current.through) : m.label) + ": season total " +
        (seasonEnd >= m.start && series.length >= m.start ? rainInches(series[seasonEnd - 1]) : "no reading yet") +
        ", median " + rainInches(p50[(partial ? seasonEnd : m.end) - 1]) + (partial ? " through the same date" : " by the end of the month");
      p.push('<rect x="' + X(m.start).toFixed(1) + '" y="' + T + '" width="' + (X(m.end) - X(m.start) || 1).toFixed(1) +
        '" height="' + PH + '" fill="transparent"><title>' + esc(tip) + "</title></rect>");
    });
    /* Two lines: as one line the caption ran past the 860-unit viewBox and was
       clipped at the right edge on desktop (2026-09-13). */
    p.push('<text x="' + L + '" y="' + (H - 20) + '" font-size="10.5" fill="' + RAIN.muted + '">' +
      esc("Water year runs October 1 to September 30. Bands and median from the " +
        ((payload.record || {}).reportable_years || 0) + " water years complete enough to report.") +
      '<tspan x="' + L + '" dy="13">' +
      esc("This year's line stops at the last reading, marked by the dotted line.") + "</tspan></text>");
    p.push("</svg>");
    return p.join("");
  }

  function rainSeasonLegendHTML(payload) {
    var years = ((payload || {}).record || {}).reportable_years || 0;
    return '<div class="bcl-rain-key">' +
      '<span><i class="bcl-rain-sw-line"></i>This water year</span>' +
      '<span><i class="bcl-rain-sw-b50"></i>Middle half of the ' + years + ' years on record</span>' +
      '<span><i class="bcl-rain-sw-b90"></i>Middle 80 percent</span>' +
      '<span><i class="bcl-rain-sw-med"></i>Median year</span>' +
      "</div>";
  }

  /* The table view. Every chart in this tool has one, so nothing is available
     only by hovering. */
  function rainMonthTable(payload) {
    var band = (payload || {}).band || {};
    var current = (payload || {}).current || {};
    var series = current.cumulative || [];
    var p50 = band.p50 || [];
    if (p50.length !== RAIN_WY_DAYS) return "";
    var rows = rainMonthStarts().map(function (m) {
      var haveStart = series.length >= m.start;
      var end = Math.min(m.end, series.length);
      var partial = haveStart && end < m.end;
      var before = m.start > 1 ? (series.length >= m.start - 1 ? series[m.start - 2] : null) : 0;
      var monthTotal = (haveStart && before != null) ? Math.round((series[end - 1] - before) * 100) / 100 : null;
      return "<tr><th scope=\"row\">" + esc(partial ? "Through " + rainLongDate(current.through) : m.label) + "</th><td>" +
        (monthTotal == null ? "no reading yet" : esc(rainInches(monthTotal))) + "</td><td>" +
        (haveStart ? esc(rainInches(series[end - 1])) : "no reading yet") + "</td><td>" +
        esc(rainInches(p50[(haveStart ? end : m.end) - 1])) + "</td></tr>";
    }).join("");
    return '<details class="bcl-rain-details"><summary>Month by month, as a table</summary>' +
      '<table class="bcl-rain-table"><caption>Water year ' + esc(current.wy || "") +
      ' at the Ben Lomond No. 4 gauge, against the median of the reportable years.</caption><thead><tr>' +
      "<th scope=\"col\">Month</th><th scope=\"col\">Rain that month</th>" +
      "<th scope=\"col\">Season total</th><th scope=\"col\">Median to the same date</th>" +
      "</tr></thead><tbody>" + rows + "</tbody></table></details>";
  }

  /* ---------- chart B: every reportable water year ----------
     Same geometry the rainfall article already proved: one hue for every
     column, median and mean as labelled hairlines, and selective direct
     labels rather than a second colour. A selected year is marked with an ink
     tick and its own label, never by recolouring the column, because two
     steps of this green fail the dataviz separation floor. */

  function rainTotalsChart(payload, scope, selectedWy) {
    var totals = (payload || {}).totals || {};
    var record = (payload || {}).record || {};
    var years = Object.keys(totals).map(Number).sort(function (a, b) { return a - b; });
    if (!years.length) return "";
    if (scope === "recent") years = years.slice(-20);
    var y0 = years[0], y1 = years[years.length - 1];
    var span = y1 - y0 + 1;

    /* The right margin is wide on purpose: the median and mean labels live
       OUTSIDE the plot. The article's first chart anchored them in the longest
       stretch of missing years and they still landed on the 1944 to 1949
       columns, because the widest gap in this record is only three years wide.
       Outside the plot they cannot collide with a column at all. */
    var W = 860, H = 360, L = 46, R = 80, T = 40, B = 62;
    var PW = W - L - R, PH = H - T - B;
    var ymax = rainNiceMax(Math.max.apply(null, years.map(function (y) { return totals[y]; })));
    var bandW = PW / span;
    var bw = Math.min(24, Math.max(4, bandW - 2));
    var rad = Math.min(4, bw / 2);
    function X(year) { return L + (year - y0) * PW / span; }
    function Y(v) { return T + PH - (Math.max(0, v) / ymax) * PH; }

    var p = [];
    p.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" width="100%" role="img" ' +
      'aria-label="' + esc("Column chart of water-year rainfall totals at the Ben Lomond No. 4 gauge, " + y0 +
        " to " + y1 + ". The median is " + record.median + " inches and the mean is " + record.mean + " inches.") + '" ' +
      'style="max-width:' + W + 'px;height:auto;display:block;margin:0 auto;font-family:inherit">');
    p.push("<desc>" + esc("One column per water year, October to September. Years missing more than five days of " +
      "record are left out rather than estimated, which is why some years have no column.") + "</desc>");
    p.push('<rect width="' + W + '" height="' + H + '" fill="' + RAIN.surface + '"/>');

    var step = ymax > 60 ? 20 : 10, v;
    for (v = 0; v <= ymax; v += step) {
      p.push('<line x1="' + L + '" y1="' + Y(v).toFixed(1) + '" x2="' + (L + PW) + '" y2="' + Y(v).toFixed(1) +
        '" stroke="' + RAIN.grid + '" stroke-width="1"/>');
      p.push('<text x="' + (L - 8) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end" font-size="11" fill="' +
        RAIN.muted + '" style="font-variant-numeric:tabular-nums">' + v + "</text>");
    }
    p.push('<text x="' + (L - 8) + '" y="' + (T - 14) + '" text-anchor="end" font-size="11" fill="' + RAIN.muted + '">inches</text>');

    years.forEach(function (year) {
      var val = totals[year];
      var x = X(year) + (bandW - bw) / 2, yy = Y(val), h = (T + PH) - yy, r = Math.min(rad, h);
      p.push('<path d="M' + x.toFixed(2) + "," + (T + PH).toFixed(1) + " L" + x.toFixed(2) + "," + (yy + r).toFixed(2) +
        " Q" + x.toFixed(2) + "," + yy.toFixed(2) + " " + (x + r).toFixed(2) + "," + yy.toFixed(2) +
        " L" + (x + bw - r).toFixed(2) + "," + yy.toFixed(2) +
        " Q" + (x + bw).toFixed(2) + "," + yy.toFixed(2) + " " + (x + bw).toFixed(2) + "," + (yy + r).toFixed(2) +
        " L" + (x + bw).toFixed(2) + "," + (T + PH).toFixed(1) + ' Z" fill="' + RAIN.hue + '"><title>' +
        esc("Water year " + year + ": " + Number(val).toFixed(2) + " inches") + "</title></path>");
    });

    var yr;
    [[record.median, "median " + record.median], [record.mean, "mean " + record.mean]].forEach(function (ref) {
      if (ref[0] == null) return;
      p.push('<line x1="' + L + '" y1="' + Y(ref[0]).toFixed(1) + '" x2="' + (L + PW) + '" y2="' + Y(ref[0]).toFixed(1) +
        '" stroke="' + RAIN.ink + '" stroke-width="1" opacity="0.55"/>');
      p.push('<text x="' + (L + PW + 6) + '" y="' + (Y(ref[0]) + 3.5).toFixed(1) + '" font-size="10.5" fill="' +
        RAIN.ink + '" opacity="0.85">' + esc(ref[1]) + "</text>");
    });

    /* Selective direct labels: the extremes in view, plus whichever year the
       reader has looked up. Tall bars label above the cap; short bars label on
       their own row below the axis with a leader line, so no neighbouring
       column can crop them. */
    var marked = {};
    var ordered = years.slice().sort(function (a, b) { return totals[b] - totals[a]; });
    ordered.slice(0, 3).forEach(function (y) { marked[y] = 1; });
    ordered.slice(-2).forEach(function (y) { marked[y] = 1; });
    if (selectedWy && totals[selectedWy] != null) marked[selectedWy] = 1;
    Object.keys(marked).map(Number).forEach(function (year) {
      var val = totals[year];
      /* Centred text is clamped inside the plot so the first and last columns'
         labels cannot run off the edge. Measured, not hoped for. */
      var x = Math.min(Math.max(X(year) + bandW / 2, L + 20), L + PW - 20);
      var lab = Number(val).toFixed(2).replace(/0$/, "");
      if (Y(val) > T + PH * 0.5) {
        p.push('<line x1="' + x.toFixed(1) + '" y1="' + (T + PH + 2) + '" x2="' + x.toFixed(1) + '" y2="' + (T + PH + 26) +
          '" stroke="' + RAIN.muted + '" stroke-width="1" opacity="0.5"/>');
        p.push('<text x="' + x.toFixed(1) + '" y="' + (T + PH + 37) + '" text-anchor="middle" font-size="10.5" fill="' +
          RAIN.ink + '" stroke="' + RAIN.surface + '" stroke-width="3" paint-order="stroke" ' +
          'style="font-variant-numeric:tabular-nums">' + year + ": " + esc(lab) + "</text>");
      } else {
        p.push('<text x="' + x.toFixed(1) + '" y="' + (Y(val) - 8).toFixed(1) + '" text-anchor="middle" font-size="10.5" fill="' +
          RAIN.ink + '" stroke="' + RAIN.surface + '" stroke-width="3" paint-order="stroke" ' +
          'style="font-variant-numeric:tabular-nums">' + esc(lab) + "</text>");
        p.push('<text x="' + x.toFixed(1) + '" y="' + (Y(val) - 19).toFixed(1) + '" text-anchor="middle" font-size="10" fill="' +
          RAIN.muted + '" stroke="' + RAIN.surface + '" stroke-width="3" paint-order="stroke">' + year + "</text>");
      }
    });

    p.push('<line x1="' + L + '" y1="' + (T + PH) + '" x2="' + (L + PW) + '" y2="' + (T + PH) + '" stroke="' + RAIN.grid + '" stroke-width="1"/>');
    var tick = span > 40 ? 10 : (span > 12 ? 5 : 2);
    for (yr = Math.ceil(y0 / tick) * tick; yr <= y1; yr += tick) {
      p.push('<text x="' + (X(yr) + bandW / 2).toFixed(1) + '" y="' + (T + PH + 15) + '" text-anchor="middle" font-size="11" fill="' +
        RAIN.muted + '" style="font-variant-numeric:tabular-nums">' + yr + "</text>");
    }
    p.push('<text x="' + L + '" y="' + (H - 8) + '" font-size="10.5" fill="' + RAIN.muted + '">' +
      esc("Water years at the Ben Lomond No. 4 gauge. Years missing more than five days of record are omitted.") + "</text>");
    p.push("</svg>");
    return p.join("");
  }

  /* ---------- lookups ---------- */

  function rainYearLookup(payload, wy) {
    var totals = (payload || {}).totals || {};
    var record = (payload || {}).record || {};
    wy = +wy;
    if (!wy) return null;
    var excluded = ((payload || {}).excluded || []).filter(function (r) { return r.wy === wy; })[0];
    if (totals[wy] == null) {
      if (!excluded) return { wy: wy, known: false };
      return {
        wy: wy, known: true, reportable: false, inches: excluded.inches,
        missing: excluded.missing, partial: !!excluded.partial
      };
    }
    var ranked = Object.keys(totals).map(Number).sort(function (a, b) { return totals[b] - totals[a]; });
    var rank = ranked.indexOf(wy) + 1;
    var inches = totals[wy];
    return {
      wy: wy, known: true, reportable: true, inches: inches, rank: rank, of: ranked.length,
      driestRank: ranked.length - rank + 1,
      pctOfMedian: record.median ? Math.round((inches / record.median) * 100) : null
    };
  }

  function rainOrdinal(n) {
    if (n == null) return "";
    var mod100 = n % 100, mod10 = n % 10;
    if (mod100 >= 11 && mod100 <= 13) return n + "th";
    if (mod10 === 1) return n + "st";
    if (mod10 === 2) return n + "nd";
    if (mod10 === 3) return n + "rd";
    return n + "th";
  }

  function rainLookupMessage(look) {
    if (!look) return "";
    if (!look.known) {
      return "Water year " + look.wy + " is not in this record.";
    }
    if (!look.reportable) {
      var why = look.partial
        ? "that water year is not finished yet"
        : look.missing + " days have no reading, more than the five this record allows";
      return "Water year " + look.wy + " is not reportable: " + why + ". " +
        "The days that were recorded add up to " + rainInches(look.inches) +
        ", which is a floor, not a total. It is left out of the averages and the chart rather than estimated.";
    }
    var side = look.rank <= look.of / 2
      ? rainOrdinal(look.rank) + " wettest"
      : rainOrdinal(look.driestRank) + " driest";
    return "Water year " + look.wy + ": " + rainInches(look.inches) + ", " + side +
      " of the " + look.of + " reportable years" +
      (look.pctOfMedian != null ? ", " + look.pctOfMedian + " percent of the median year" : "") + ".";
  }

  function rainExtremesHTML(payload) {
    function table(rows, heading) {
      if (!rows || !rows.length) return "";
      return "<table class=\"bcl-rain-table\"><caption>" + esc(heading) + "</caption><thead><tr>" +
        "<th scope=\"col\">Rank</th><th scope=\"col\">Water year</th><th scope=\"col\">Inches</th></tr></thead><tbody>" +
        rows.map(function (r) {
          return "<tr><th scope=\"row\">" + esc(rainOrdinal(r.rank)) + "</th><td>" + esc(r.wy) +
            "</td><td>" + esc(Number(r.inches).toFixed(2)) + "</td></tr>";
        }).join("") + "</tbody></table>";
    }
    return '<div class="bcl-rain-two">' +
      table((payload || {}).wettest, "Wettest water years on record") +
      table((payload || {}).driest, "Driest water years on record") +
      "</div>";
  }

  function rainStormsHTML(payload) {
    var current = (payload || {}).current || {};
    var rows = current.storms || [];
    if (!rows.length) {
      return "<p>No storm in water year " + esc(current.wy || "") + " has yet totalled half an inch at this gauge" +
        (current.missing_days ? ", among the days that were recorded" : "") +
        ". Storm totals appear here as the season's rain arrives.</p>";
    }
    return '<table class="bcl-rain-table"><caption>' +
      esc("Storms of half an inch or more, water year " + (current.wy || "") +
        ". A storm here is a run of consecutive days with measurable rain at this one gauge.") +
      "</caption><thead><tr><th scope=\"col\">Dates</th><th scope=\"col\">Days</th>" +
      "<th scope=\"col\">Total</th><th scope=\"col\">Wettest day</th></tr></thead><tbody>" +
      rows.map(function (s) {
        var when = s.start === s.end ? rainLongDate(s.start)
          : rainLongDate(s.start) + " to " + rainLongDate(s.end);
        var atEdge = s.end === current.through;
        var marker = s.incomplete && (!atEdge || current.missing_days)
          ? "gap alongside, total incomplete" : atEdge ? "may continue after this reading" : "";
        return "<tr><th scope=\"row\">" + esc(when) + (marker
          ? ' <span class="bcl-rain-flag">' + marker + '</span>' : "") +
          "</th><td>" + esc(s.days) + "</td><td>" + esc(Number(s.inches).toFixed(2)) +
          "</td><td>" + esc(Number(s.wettest_day).toFixed(2)) + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  /* The controls row. Every child is either a label-plus-control pair or a
     full-width sibling with an explicit order, never a message tucked inside a
     control group: a flex row with align-items:flex-end would otherwise leave
     the two selects sitting at different heights the moment the aria-live
     region fills. Tested filled, not just empty. */
  function rainControlsHTML(payload, message) {
    var totals = (payload || {}).totals || {};
    var excluded = ((payload || {}).excluded || []);
    var options = Object.keys(totals).map(Number).sort(function (a, b) { return b - a; })
      .map(function (wy) { return '<option value="' + wy + '">' + wy + "</option>"; });
    var gappy = excluded.map(function (r) { return r.wy; }).sort(function (a, b) { return b - a; })
      .map(function (wy) { return '<option value="' + wy + '">' + wy + " (not reportable)</option>"; });
    return '<div class="bcl-rain-controls">' +
      '<div class="bcl-rain-field"><label for="bcl-rain-year">Look up a water year</label>' +
      '<select id="bcl-rain-year"><option value="">Choose a year</option>' +
      options.join("") + gappy.join("") + "</select></div>" +
      '<div class="bcl-rain-field"><label for="bcl-rain-scope">Show</label>' +
      '<select id="bcl-rain-scope"><option value="all">Every reportable year</option>' +
      '<option value="recent">The last twenty reportable years</option></select></div>' +
      '<p class="bcl-rain-msg" id="bcl-rain-msg" role="status" aria-live="polite">' +
      esc(message || "") + "</p></div>";
  }

  function rainMethodHTML(payload) {
    var record = (payload || {}).record || {};
    var excluded = (payload || {}).excluded || [];
    var named = excluded.filter(function (r) { return !r.partial; })
      .map(function (r) { return r.wy; });
    var unchecked = ((payload || {}).method || {}).monthly_unchecked_years;
    var coverage = !Array.isArray(unchecked) ? "Monthly comparison coverage was not supplied in this snapshot." :
      unchecked.length ? "No monthly comparison is available for water years: " + unchecked.join(", ") + "." :
      "Every water year represented in this snapshot has a monthly comparison.";
    return "<h2>How this is measured, and where it is silent</h2>" +
      "<p>Daily water-year totals are compared with the monthly aggregation where both series exist. " +
      "A disagreement prevents publication. " + esc(coverage) + "</p>" +
      "<p>Rain here is counted by <strong>water year</strong>, October 1 through September 30, named for the " +
      "calendar year it ends in. A water year holds exactly one winter, which is how storms actually arrive. " +
      "Splitting rainfall by calendar year cuts every wet season in half.</p>" +
      "<p>Of the " + esc((record.last_water_year || 0) - (record.first_water_year || 0) + 1) +
      " water years this gauge has recorded, <strong>" + esc(record.reportable_years || 0) +
      "</strong> are complete enough to report, meaning five or fewer days with no reading. " +
      "Those " + esc(record.reportable_years || 0) + " years, " + esc(record.first_reportable || "") +
      " through " + esc(record.last_reportable || "") + ", are the only ones behind the averages, the " +
      "shaded ranges and the rankings on this page. The rest are named and left out rather than patched: " +
      esc(named.slice(0, 30).join(", ")) + ". Estimating a missing storm would make the chart look " +
      "complete and the numbers wrong.</p>" +
      "<p>The median water year here is <strong>" + esc(rainInches(record.median)) +
      "</strong> and the average is <strong>" + esc(rainInches(record.mean)) +
      "</strong>. The gap between them is the point: a handful of enormous years pull the average above the " +
      "middle of the record. The seasonal median describes the middle of this water-year record; it does not size a culvert, " +
      "ditch or storage tank. Drainage design needs site-specific peak design flow and design-storm analysis. " +
      "Ask a qualified local engineer and the permitting agency about your site. " +
      (record.wettest_day ? "The wettest single day in the whole record is " +
        esc(rainLongDate(record.wettest_day.date)) + ", at " + esc(rainInches(record.wettest_day.inches)) + ". " : "") +
      "</p>" +
      "<p>One gauge is not a valley. Ben Lomond No. 4 sits at 435 feet, about five miles down-canyon from " +
      "downtown Boulder Creek, and rainfall at your own place will differ with elevation, canyon and aspect. " +
      "It is used here because it is the only nearby gauge with a record long enough to say what normal means. " +
      'The <a href="' + RAIN.article + '">full write-up of this record</a> covers how closely Boulder Creek ' +
      "tracks it.</p>";
  }

  /* The page title. initRain replaces the crawlable shell, and the shell's hero
     went with it, so the tool renders its own. Copy is the shell's, minus the
     hard-coded year count, which would go stale. */
  function rainHeroHTML() {
    return '<header class="bcl-rain-hero"><p class="bcl-kicker">San Lorenzo Valley rain tracker</p>' +
      "<h1>How much rain has the valley actually had?</h1>" +
      '<p class="bcl-hero-lede">Daily rain at Ben Lomond No. 4, about five miles down the valley from Boulder Creek. Compare this season with the ' +
      "historical median, past water years and individual storms.</p></header>";
  }

  function initRain(root) {
    root.innerHTML = '<div class="bcl-count">Loading the rainfall record…</div>' + recentRainHTML();
    loadRainRecord().then(function (payload) {
      if (!payload || !payload.current || !payload.band || !payload.totals) {
        throw new Error("unexpected shape");
      }
      var today = rainPacificDay();
      var scope = "all", selected = null;

      root.innerHTML =
        rainHeroHTML() +
        rainFreshnessHTML(payload, today) +
        rainStatsHTML(payload) +
        '<p class="bcl-note">Rain since the latest daily reading may be missing from these totals.</p>' +
        recentRainHTML() +
        '<div class="bcl-note bcl-rain-gap">' + esc(rainGapNote(payload.current)) + "</div>" +
        '<section class="bcl-rain-sec"><h2>This water year against the record</h2>' +
        '<div class="bcl-rain-chart" id="bcl-rain-season" tabindex="0" role="region" aria-label="Season rainfall chart, scroll horizontally to explore"></div>' +
        rainSeasonLegendHTML(payload) +
        rainMonthTable(payload) + "</section>" +
        '<section class="bcl-rain-sec"><h2>Every water year on record</h2>' +
        rainControlsHTML(payload, "") +
        '<div class="bcl-rain-chart" id="bcl-rain-totals" tabindex="0" role="region" aria-label="Annual rainfall totals chart, scroll horizontally to explore"></div>' +
        rainExtremesHTML(payload) + "</section>" +
        '<section class="bcl-rain-sec"><h2>Storms this water year</h2>' +
        '<div id="bcl-rain-storms">' + rainStormsHTML(payload) + "</div></section>" +
        '<section class="bcl-rain-sec">' + rainMethodHTML(payload) + "</section>" +
        '<div class="bcl-note">One rain gauge\'s history. Not a forecast or an alert. For roads, air and official alerts, use <a href="' + RAIN.status + '">Mountain Status</a>.</div>';

      showDaily(root, payload.current, today);
      root.querySelector("#bcl-rain-season").innerHTML = rainSeasonChart(payload);
      initShare();
      initBclSectionJumps();

      var totalsEl = root.querySelector("#bcl-rain-totals");
      var msgEl = root.querySelector("#bcl-rain-msg");
      var yearEl = root.querySelector("#bcl-rain-year");
      var scopeEl = root.querySelector("#bcl-rain-scope");

      function draw() {
        totalsEl.innerHTML = rainTotalsChart(payload, scope, selected);
      }
      draw();

      yearEl.addEventListener("change", function () {
        selected = yearEl.value ? +yearEl.value : null;
        msgEl.textContent = selected ? rainLookupMessage(rainYearLookup(payload, selected)) : "";
        draw();
      });
      scopeEl.addEventListener("change", function () {
        scope = scopeEl.value === "recent" ? "recent" : "all";
        draw();
      });
    }).catch(function () {
      unavailable(root, "The rainfall record",
        'That is not a statement about rain, drought, or how wet this season has been. ' +
        'For current conditions use <a href="' + RAIN.status + '">Mountain Status</a> and the ' +
        '<a href="' + RAIN.nws + '" target="_blank" rel="noopener">National Weather Service</a>.');
      root.insertAdjacentHTML("beforeend", recentRainHTML());
    });
  }

  /* ---------- today module (home page) ---------- */

  function initToday(root) {
    var today = eventTodayKey();
    var todayParts = evParts(today);
    var now = new Date(Date.UTC(todayParts.y, todayParts.mo - 1, todayParts.d));
    /* Calmer card (her pick, Dec 7, 2026): three tiles for weather, air and
       alerts, On This Day in a light panel, one row of links. Events live in
       the Happening next board below, so the card no longer repeats them. */
    var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var mons = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var stamp = days[now.getUTCDay()] + ", " + mons[now.getUTCMonth()] + " " + now.getUTCDate();
    function tile(cls, label) {
      return '<div class="bcl-tdt ' + cls + '"><strong>…</strong><span>' + label + "</span></div>";
    }
    root.innerHTML =
      '<div class="bcl-today">' +
      '<div class="bcl-today-head"><h2>Today in Boulder Creek</h2><span>' + stamp + "</span></div>" +
      '<div class="bcl-today-alerts" hidden></div>' +
      '<div class="bcl-today-tiles">' +
      tile("bcl-td-wx", "Weather") +
      tile("bcl-td-air", "Air quality") +
      tile("bcl-td-al", "Weather alerts") +
      "</div>" +
      '<div class="bcl-today-otd" hidden></div>' +
      '<div class="bcl-today-links"><a href="/mountain-status">Roads, power, and conditions</a><a href="/events">Full calendar</a></div>' +
      "</div>";

    var wx = root.querySelector(".bcl-td-wx");
    var air = root.querySelector(".bcl-td-air");
    var alt = root.querySelector(".bcl-td-al");
    var al = root.querySelector(".bcl-today-alerts");
    var otdBox = root.querySelector(".bcl-today-otd");
    function setTile(el, value, label, tone) {
      el.innerHTML = "<strong>" + value + "</strong><span>" + label + "</span>";
      if (tone) el.setAttribute("data-tone", tone); else el.removeAttribute("data-tone");
    }
    /* "Mostly Sunny" reads as "Mostly sunny" */
    function sentence(t) {
      t = String(t || "").trim();
      return t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : "";
    }

    /* One checked line of local history. A failed fetch just leaves it hidden. */
    fetchJSON(REPO + OTD_FILE).then(function (data) {
      var html = otdTodayHTML(data, today);
      if (html) { otdBox.innerHTML = html; otdBox.hidden = false; }
    }).catch(function () {});

    /* Current conditions come from the hourly grid; the daily period supplies the
       high/low so the line reads as "right now, and where today is heading". */
    fetchJSON("https://api.weather.gov/points/" + NWS_POINT.lat + "," + NWS_POINT.lon)
      .then(function (p) {
        var props = p.properties || {};
        return Promise.all([
          fetchJSON(props.forecast),
          fetchJSON(props.forecastHourly).catch(function () { return null; })
        ]);
      })
      .then(function (res) {
        var p0 = ((res[0].properties || {}).periods || [])[0];
        var now = res[1] && ((res[1].properties || {}).periods || [])[0];
        if (!p0 && !now) throw new Error("no period");
        var temp = now ? now.temperature : p0.temperature;
        var words = sentence((now || p0).shortForecast);
        var trail = p0 ? (p0.isDaytime ? "high " : "low ") + esc(String(p0.temperature)) : "";
        setTile(wx, esc(String(temp)) + "°", esc(words) + (words && trail ? ", " : "") + trail || "Weather");
      }).catch(function () { setTile(wx, '<a href="https://forecast.weather.gov/MapClick.php?lat=37.1261&amp;lon=-122.1222" target="_blank" rel="noopener">Forecast</a>', "Weather"); });

    /* Active NWS alerts for the Boulder Creek point. An empty list is an explicit
       "none active as of <time>", and a failed fetch is never rendered as all-clear. */
    statusJSON("https://api.weather.gov/alerts/active?point=" + NWS_POINT.lat + "," + NWS_POINT.lon)
      .then(function (d) {
        var feats = checkedAlerts(d);
        if (!feats.length) {
          setTile(alt, "None", "Weather alerts");
          alt.title = "No active National Weather Service alerts for Boulder Creek, checked " + apClock(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
          return;
        }
        setTile(alt, feats.length === 1 ? "1 active" : feats.length + " active", "Weather alerts", "alert");
        al.hidden = false;
        al.innerHTML = feats.slice(0, 3).map(function (a) {
          var p = a.properties || {};
          return '<div class="bcl-alert">' + alertHeadlineHTML(p) +
            ' <a href="https://forecast.weather.gov/MapClick.php?lat=37.1261&amp;lon=-122.1222" target="_blank" rel="noopener">Details at weather.gov</a></div>';
        }).join("");
      })
      .catch(function () {
        /* never an all-clear when the check failed */
        setTile(alt, "Unknown", 'Not loading. <a href="https://forecast.weather.gov/MapClick.php?lat=37.1261&amp;lon=-122.1222" target="_blank" rel="noopener">Check weather.gov</a>');
      });

    statusJSON("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + NWS_POINT.lat + "&longitude=" + NWS_POINT.lon + "&current=us_aqi&timezone=America%2FLos_Angeles")
      .then(function (d) {
        var v = checkedAir(d).aqi;
        var cat = aqiCategory(v);
        if (cat === null) throw new Error("no aqi");
        setTile(air, esc(cat), "Air quality, AQI " + Math.round(v), v > 100 ? "alert" : "");
      }).catch(function () { setTile(air, '<a href="https://fire.airnow.gov/" target="_blank" rel="noopener">AirNow</a>', "Air quality"); });

  }

  /* ---------- On This Day (home Today panel, /on-this-day hub and date views) ----------
     One checked entry per calendar day lives in data/on-this-day.json, keyed MM-DD.
     Date views are /on-this-day?day=december-7 on a single Squarespace page, so
     366 days need no 366 pages. A day with no entry says so; nothing is filled in. */

  var OTD_FILE = "/data/on-this-day.json";
  var OTD_PATH = "/on-this-day";
  var OTD_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var OTD_MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  /* "2026-12-07" (or a Date) to "12-07", in Boulder Creek's calendar. */
  function otdKeyFromDay(value) {
    var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(eventTodayKey(value));
    return m ? m[1] + "-" + m[2] : null;
  }

  function otdValidKey(key) {
    var m = /^(\d{2})-(\d{2})$/.exec(String(key == null ? "" : key));
    if (!m) return false;
    var mo = +m[1], d = +m[2];
    return mo >= 1 && mo <= 12 && d >= 1 && d <= OTD_MONTH_DAYS[mo - 1];
  }

  function otdLabel(key) {
    if (!otdValidKey(key)) return "";
    return OTD_MONTHS[+key.slice(0, 2) - 1] + " " + (+key.slice(3));
  }

  function otdSlug(key) {
    if (!otdValidKey(key)) return "";
    return OTD_MONTHS[+key.slice(0, 2) - 1].toLowerCase() + "-" + (+key.slice(3));
  }

  /* "december-7", "December 7" or "12-07" to "12-07"; anything else to null. */
  function otdParseSlug(slug) {
    var s = String(slug == null ? "" : slug).trim().toLowerCase().replace(/[\s_]+/g, "-");
    if (otdValidKey(s)) return s;
    var m = /^([a-z]+)-0*(\d{1,2})$/.exec(s);
    if (!m) return null;
    var mo = OTD_MONTHS.map(function (x) { return x.toLowerCase(); }).indexOf(m[1]);
    if (mo < 0) return null;
    var key = pad2(mo + 1) + "-" + pad2(+m[2]);
    return otdValidKey(key) ? key : null;
  }

  function otdHref(key) {
    return OTD_PATH + "?day=" + otdSlug(key);
  }

  /* Whole calendar years between the entry's year and today's year. */
  function otdYearsAgo(year, today) {
    var m = /^(\d{4})/.exec(eventTodayKey(today));
    var y = parseInt(year, 10);
    if (!m || isNaN(y)) return null;
    return +m[1] - y;
  }

  function otdYearsAgoText(year, today) {
    var n = otdYearsAgo(year, today);
    if (n == null || n < 1) return "";
    return n === 1 ? "1 year ago" : n + " years ago";
  }

  function otdAllKeys() {
    var out = [];
    for (var mo = 1; mo <= 12; mo++) {
      for (var d = 1; d <= OTD_MONTH_DAYS[mo - 1]; d++) out.push(pad2(mo) + "-" + pad2(d));
    }
    return out;
  }

  /* Step through the calendar from key, wrapping at the year's ends. With days
     given, skip to the nearest day that has an entry. */
  function otdShift(key, delta, days) {
    var all = otdAllKeys();
    var i = all.indexOf(key);
    if (i < 0 || !delta) return i < 0 ? null : key;
    for (var n = 1; n <= all.length; n++) {
      var k = all[(i + delta * n + all.length * n) % all.length];
      if (!days || days[k]) return k;
    }
    return null;
  }

  function otdEntry(data, key) {
    var e = data && data.days && data.days[key];
    return e && e.t && e.y ? e : null;
  }

  function otdSourceHTML(e) {
    if (!e.s) return "";
    var src = esc(e.s);
    if (e.u && /^https:\/\//.test(e.u)) {
      src += ' · <a href="' + esc(e.u) + '" target="_blank" rel="noopener">Read the source</a>';
    }
    return '<p class="bcl-otd-src">Source: ' + src + "</p>";
  }

  function otdStoryHTML(e) {
    if (!e.a || !e.a[0] || !/^\/around-town\/[a-z0-9-]+$/.test(String(e.a[1] || ""))) return "";
    return '<p class="bcl-otd-story">More in Around Town: <a href="' + esc(e.a[1]) + '">' + esc(e.a[0]) + "</a></p>";
  }

  function otdKindText(e) {
    return e.k === "pub" ? "Reported on this day" : "";
  }

  /* The block inside the homepage Today panel. */
  function otdTodayHTML(data, today) {
    var key = otdKeyFromDay(today);
    var e = otdEntry(data, key);
    var shown = key, lead = "";
    if (!e) {
      shown = otdShift(key, 1, data && data.days);
      e = shown && otdEntry(data, shown);
      if (!e) return "";
      lead = "next";
    }
    var when = (lead ? "On " + esc(otdLabel(shown)) + " in " : "On this day in ") + esc(String(e.y));
    return '<p class="bcl-today-otd-when">' + when + "</p>" +
      '<div class="bcl-today-otd-text">' + esc(e.t) + "</div>" +
      '<div class="bcl-today-otd-links"><a href="' + otdHref(shown) + '">More from ' + esc(otdLabel(shown)) + "</a></div>";
  }

  function otdCardHTML(key, e, today, headTag) {
    var ago = otdYearsAgoText(e.y, today);
    var kind = otdKindText(e);
    return '<article class="bcl-otd-card">' +
      '<p class="bcl-otd-kick">' + esc(otdLabel(key)) + ", " + esc(String(e.y)) + (ago ? " · " + esc(ago) : "") + (kind ? " · " + esc(kind) : "") + "</p>" +
      "<" + headTag + ' class="bcl-otd-text">' + esc(e.t) + "</" + headTag + ">" +
      otdSourceHTML(e) + otdStoryHTML(e) +
      "</article>";
  }

  function otdCalendarHTML(data, todayK, currentK) {
    var html = '<div class="bcl-otd-months">';
    for (var mo = 1; mo <= 12; mo++) {
      html += '<div class="bcl-otd-month"><h3>' + OTD_MONTHS[mo - 1] + '</h3><div class="bcl-otd-days">';
      for (var d = 1; d <= OTD_MONTH_DAYS[mo - 1]; d++) {
        var k = pad2(mo) + "-" + pad2(d);
        var cls = (k === todayK ? " bcl-otd-today" : "") + (k === currentK ? " bcl-otd-current" : "");
        if (otdEntry(data, k)) {
          html += '<a class="bcl-otd-day' + cls + '" href="' + otdHref(k) + '" aria-label="' + otdLabel(k) + '">' + d + "</a>";
        } else {
          html += '<span class="bcl-otd-day bcl-otd-empty' + cls + '" title="Nothing checked for ' + otdLabel(k) + ' yet">' + d + "</span>";
        }
      }
      html += "</div></div>";
    }
    return html + "</div>";
  }

  function otdCount(data) {
    return otdAllKeys().filter(function (k) { return otdEntry(data, k); }).length;
  }

  var OTD_NOTE = '<p class="bcl-otd-note">Each entry was checked against the source text in the Boulder Creek Local history archive before it went up. Most come from old newspapers, so a date can be the day something happened or, where marked, the day a paper reported it. Days with nothing that checked out are left empty rather than filled in. ' +
    'Know something that happened on one of them, or spot a mistake? <a href="' + correctionHref("On This Day in Boulder Creek", "https://www.bouldercreeklocal.com/on-this-day") + '">Tell us</a>.</p>';

  function otdHubHTML(data, today) {
    var key = otdKeyFromDay(today);
    var e = otdEntry(data, key);
    var top = e
      ? '<div class="bcl-section-head"><h2>Today, ' + esc(otdLabel(key)) + "</h2></div>" + otdCardHTML(key, e, today, "p")
      : '<div class="bcl-section-head"><h2>Today, ' + esc(otdLabel(key)) + '</h2></div><p class="bcl-otd-none">Nothing checked for today yet. ' +
        (otdShift(key, 1, data.days) ? 'The next day with an entry is <a href="' + otdHref(otdShift(key, 1, data.days)) + '">' + esc(otdLabel(otdShift(key, 1, data.days))) + "</a>." : "") + "</p>";
    return top +
      '<div class="bcl-section-head bcl-otd-browse"><h2>Browse the year</h2></div>' +
      '<p class="bcl-otd-count">' + otdCount(data) + " of 366 days have an entry so far.</p>" +
      otdCalendarHTML(data, key, null) + OTD_NOTE;
  }

  function otdDayHTML(data, key, today) {
    var e = otdEntry(data, key);
    var prev = otdShift(key, -1, data.days), next = otdShift(key, 1, data.days);
    var nav = '<nav class="bcl-otd-nav" aria-label="Other days">' +
      (prev ? '<a href="' + otdHref(prev) + '">Previous: ' + esc(otdLabel(prev)) + "</a>" : "<span></span>") +
      (next ? '<a href="' + otdHref(next) + '">Next: ' + esc(otdLabel(next)) + "</a>" : "") + "</nav>";
    var body = e
      ? otdCardHTML(key, e, today, "p") +
        '<p class="bcl-otd-fix"><a href="' + correctionHref("On This Day: " + otdLabel(key) + ", " + e.y, "https://www.bouldercreeklocal.com" + otdHref(key)) + '">Suggest a correction</a></p>'
      : '<p class="bcl-otd-none">Nothing checked for ' + esc(otdLabel(key)) + " yet. Know something that happened on this day in Boulder Creek? " +
        '<a href="' + correctionHref("On This Day: " + otdLabel(key), "https://www.bouldercreeklocal.com" + otdHref(key)) + '">Tell us</a>.</p>';
    return '<p class="bcl-otd-crumb"><a href="' + OTD_PATH + '">On This Day</a> · ' + esc(otdLabel(key)) + "</p>" +
      '<div class="bcl-section-head"><h2>' + esc(otdLabel(key)) + " in Boulder Creek history</h2></div>" +
      body + nav +
      '<div class="bcl-section-head bcl-otd-browse"><h2>Pick another day</h2></div>' +
      otdCalendarHTML(data, otdKeyFromDay(today), key) + OTD_NOTE;
  }

  function otdDayFromLocation() {
    try {
      var p = new URLSearchParams(window.location.search).get("day");
      return p == null ? null : (otdParseSlug(p) || "bad");
    } catch (e) { return null; }
  }

  function initOnThisDay(root) {
    var today = eventTodayKey();
    var slot = root.querySelector(".bcl-otd-app") || root;
    slot.innerHTML = '<p class="bcl-otd-loading">Loading the calendar of days…</p>';
    fetchJSON(REPO + OTD_FILE).then(function (data) {
      if (!data || !data.days) throw new Error("no days");
      var key = otdDayFromLocation();
      if (key && key !== "bad") {
        slot.innerHTML = otdDayHTML(data, key, today);
        try { document.title = otdLabel(key) + " in Boulder Creek history · Boulder Creek Local"; } catch (e) {}
        track("otd_day_view", { day: otdSlug(key) });
      } else {
        slot.innerHTML = (key === "bad" ? '<p class="bcl-otd-none">That date was not recognised, so here is the whole year.</p>' : "") + otdHubHTML(data, today);
      }
    }).catch(function () {
      unavailable(slot, "On This Day");
    });
  }

  /* ---------- thumbnail alt text ----------
     Squarespace has no asset-level alt field, so blog-list / related-post featured
     images fall back to the filename (slug.jpg) as their alt. Since these are title
     cards (headline baked into the image) shown as image-only links, rewrite those
     filename-alts to a readable title derived from the slug. Self-maintaining. */

  function prettifySlug(slug) {
    var low = { of: 1, the: 1, and: 1, a: 1, to: 1, "in": 1, on: 1, by: 1, "for": 1, with: 1, at: 1 };
    var up = { slv: "SLV", bcvfd: "BCVFD", bcfd: "BCFD" };
    var cap = { san: "San", lorenzo: "Lorenzo" };
    return slug.split("-").map(function (w, i) {
      var lw = w.toLowerCase();
      if (up[lw]) return up[lw];
      if (cap[lw]) return cap[lw];
      if (low[lw] && i > 0) return lw;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  }

  function fixThumbAlts() {
    var imgs = document.querySelectorAll("img[alt]");
    for (var k = 0; k < imgs.length; k++) {
      var im = imgs[k];
      if (im.id === "bcl-article-header") continue;
      var m = (im.getAttribute("alt") || "").match(/^([a-z0-9]+(?:-[a-z0-9]+)+)\.(jpg|jpeg|png)$/i);
      if (m && (im.src || "").indexOf("squarespace-cdn") > -1) {
        im.setAttribute("alt", prettifySlug(m[1].toLowerCase()));
      }
    }
  }

  function initThumbAlts() {
    fixThumbAlts();
    [400, 1200, 3000].forEach(function (ms) { setTimeout(fixThumbAlts, ms); });
    if (typeof MutationObserver !== "undefined") {
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; fixThumbAlts(); }, 300);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  /* ---------- boot ---------- */

  function loadPromoFont() {
    if (document.getElementById("bcl-promo-font")) return;
    var fl = document.createElement("link");
    fl.id = "bcl-promo-font";
    fl.rel = "stylesheet";
    fl.href = "https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&display=swap";
    document.head.appendChild(fl);
  }

  /* Event ticker stays off /mountain-status, avoids duplicates and expires after its configured date. */
  function initPromoTicker() {
    if (Date.now() >= Date.parse("2026-08-23T07:00:00Z")) return;
    if (location.pathname.indexOf("/mountain-status") === 0) return;
    if (document.getElementById("bcl-ticker-bbq")) return;
    var bar = document.createElement("a");
    bar.id = "bcl-ticker-bbq";
    bar.className = "bcl-ticker";
    bar.href = "https://events.com/r/en_us/tickets/bcfd-summer-bbq-and-dance-boulder-creek-august-1064895";
    bar.target = "_blank";
    bar.rel = "noopener";
    bar.innerHTML = 'BCFD Summer BBQ &amp; Dance &middot; Sat, <b>Aug 22</b> &middot; 5:30 to 11 p.m. &middot; <u>Get tickets</u>';
    document.body.insertBefore(bar, document.body.firstChild);
    loadPromoFont();
  }

  /* ---------- site search -------------------------------------------------
     One overlay searching everything: articles, businesses, food, events,
     jobs, rentals. The index is a purpose-built file (data/search-index.json,
     ~196KB, 723 records) fetched LAZILY on first open, so no page pays for it
     unless the reader actually searches. articles.json itself is ~1.4MB and
     would be absurd to load for this.

     The trigger is injected into the existing nav by JS, so shipping this
     needs no Code Injection edit - only the usual SHA repin. */

  var SEARCH_TYPES = {
    page: "Pages",
    business: "Businesses",
    food: "Food & Drink",
    article: "Around Town",
    event: "Events",
    job: "Jobs",
    rental: "Rentals"
  };
  /* Order results by what a resident most often wants, not alphabetically. */
  var SEARCH_ORDER = ["page", "business", "food", "article", "event", "job", "rental"];

  /* Tool records keep stable board routes in the static index. Add a reader's
     query at render time, then restore it before each board's first render. */
  function toolSearchHref(record, activeRecords) {
    var r = record || {};
    var paths = { event: "/events", job: "/jobs", rental: "/rentals" };
    var path = paths[r.t];
    var href = String(r.u || "");
    var name = String(r.n || "").trim();
    if (!path || href !== path || !name) return href;
    /* All qualifying jobs share one local board, including local-employer
       remote roles. A search hit can include the extended geography tier. */
    var extra = r.t === "job" ? "&extended=1" : "";
    // Preserve the chosen date only for repeated events with distinct dates.
    var stamp = r.t === "event" && /^(\d{4}-\d{2}-\d{2})\b/.exec(r.s || "");
    if (stamp && (activeRecords || []).some(function (other) {
      return other && other.t === "event" && other.n === r.n &&
        /^\d{4}-\d{2}-\d{2}\b/.test(other.s || "") && other.s.slice(0, 10) !== stamp[1];
    })) extra = "&eventDate=" + stamp[1];
    return path + "?q=" + encodeURIComponent(name) + extra;
  }

  function toolSearchState(search) {
    var q = "", tab = "local", includeExtended = false;
    try {
      var params = new URLSearchParams(String(search || ""));
      q = String(params.get("q") || "").trim();
      if (params.get("tab") === "remote") tab = "remote";
      includeExtended = params.get("extended") === "1";
    } catch (e) { /* show the board's normal default in older browsers */ }
    return { q: q, tab: tab, includeExtended: includeExtended };
  }

  function toolSearchEmptyMessage(kind, query) {
    var labels = { events: "events", jobs: "jobs", rentals: "rentals" };
    var label = labels[kind] || "results";
    return '<div class="bcl-unavailable">No ' + label + ' match "' + esc(query) +
      '" right now. Try editing or clearing the search. <a href="/contact">Tell us what you were looking for</a>.</div>';
  }

  /* Jobs and Rentals are loaded by the site-wide immutable footer. This root
     marker makes an accidental second script tag harmless without replacing
     the first load's in-flight fetch or its event listeners. */
  function claimToolRoot(root, name) {
    if (!root) return false;
    var attr = "data-bcl-init-" + name;
    if (root.getAttribute(attr) === "true") return false;
    root.setAttribute(attr, "true");
    return true;
  }

  function searchTerms(q) {
    return String(q || "").toLowerCase().split(/[^a-z0-9']+/).filter(function (t) {
      return t.length > 1;
    });
  }

  function eventIsCurrentForSearch(event, todayOpt, todayKeyOpt) {
    var end = evParts((event && event.end) || (event && event.start));
    if (!end) return false;
    var endKey = end.y + "-" + pad2(end.mo) + "-" + pad2(end.d);
    var day = todayKeyOpt || eventTodayKey(todayOpt);
    // A date alone has no clock. Only compare explicit local end times when
    // the caller supplies an instant, or requests the current time.
    if (endKey !== day) return endKey > day;
    return (todayOpt != null && !isDateLike(todayOpt)) || !evHasEnded(event, todayOpt);
  }

  /* The search index intentionally contains the full feed, including past
     events. Filter it against events.json at read time so recurring events and
     exhibits use their real end dates instead of a brittle title/date guess. */
  function filterActiveJobSearchRecords(records, todayOpt) {
    return (records || []).filter(function (rec) {
      return !rec || rec.t !== "job" || !jobIsExpired({ application_deadline: rec.deadline }, todayOpt);
    });
  }

  function filterCurrentSearchRecords(records, events, todayOpt) {
    var active = null;
    if (Array.isArray(events)) {
      active = {};
      var day = eventTodayKey(todayOpt);
      events.forEach(function (event) {
        var start = evParts(event && event.start);
        if (start && eventIsCurrentForSearch(event, todayOpt, day)) {
          var eventKey = String(event.title || "").trim().toLowerCase() + "\n" +
            start.y + "-" + pad2(start.mo) + "-" + pad2(start.d);
          active[eventKey] = true;
        }
      });
    }
    return (records || []).filter(function (rec) {
      if (rec && rec.t === "job") return !jobIsExpired({ application_deadline: rec.deadline }, todayOpt);
      if (!rec || rec.t !== "event") return true;
      if (active) {
        var indexedStart = /^(\d{4}-\d{2}-\d{2})\b/.exec(String(rec.s || ""));
        var recordKey = String(rec.n || "").trim().toLowerCase() + "\n" +
          (indexedStart ? indexedStart[1] : "");
        return !!active[recordKey];
      }
      /* Graceful fallback if events.json is temporarily unavailable. Ongoing
         records say so in the indexed snippet; other rows begin with ISO day. */
      if (/\bongoing\b/i.test(rec.s || "")) return true;
      var m = /\b(\d{4}-\d{2}-\d{2})\b/.exec(rec.s || "");
      return !m || dayAge(m[1], eventTodayKey(todayOpt)) <= 0;
    });
  }

  /* Score one record. Word-boundary and prefix hits beat mid-word ones, and a
     name hit beats a body hit, so "plumb" ranks a plumber above an article
     that mentions plumbing once. Returns 0 when any term is missing, making
     multi-word queries AND rather than OR. */
  function scoreRecord(rec, terms) {
    if (!terms.length) return 0;
    var name = (rec.n || "").toLowerCase();
    var snip = (rec.s || "").toLowerCase();
    var keys = (rec.k || "").toLowerCase();
    var total = 0;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i], s = 0;
      if (name === t) s = 120;
      else if (name.indexOf(t) === 0) s = 90;
      else if (new RegExp("\\b" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(name)) s = 70;
      else if (name.indexOf(t) >= 0) s = 40;
      if (!s && keys.indexOf(t) >= 0) s = 25;
      if (!s && snip.indexOf(t) >= 0) s = 12;
      if (!s) return 0;
      total += s;
    }
    return total;
  }

  function searchRecords(records, q, limit) {
    var terms = searchTerms(q);
    if (!terms.length) return [];
    // Keep verified destinations available even when the index cannot load.
    var hits = [];
    function direct(name, url, rank) {
      hits.push({ rec: { t: "page", n: name, u: url }, score: rank, i: -rank });
    }
    var power = powerLookup(q);
    if (power) {
      direct("Search PG&E’s outage map by address", "https://pgealerts.alerts.pge.com/outage-tools/outage-map/", 2000);
      direct("Mountain Status", "/mountain-status", 1900);
    } else if (listingWords(q) === "map") {
      direct("Local map", "/map", 2000);
    } else if (/^lost (?:&|and) found$/.test(listingWords(q))) {
      direct("Lost & Found", "https://reports.bouldercreeklocal.com/community-reports", 2000);
    }
    var pinned = hits.map(function (h) { return h.rec.u; });
    for (var i = 0; i < records.length; i++) {
      if (pinned.indexOf(records[i].u) !== -1) continue;
      var sc = power && records[i].t === "business" && records[i].n === "Pacific Gas and Electric Company"
        ? 1800 : scoreRecord(records[i], terms);
      if (sc > 0) hits.push({ rec: records[i], score: sc, i: i });
    }
    hits.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.i - b.i;                      /* stable: index order breaks ties */
    });
    return hits.slice(0, limit || 40);
  }

  function groupHits(hits) {
    var by = {};
    hits.forEach(function (h, i) {
      var type = h.rec.t;
      if (!by[type]) by[type] = { type: type, score: h.score || 0, first: i, items: [] };
      by[type].score = Math.max(by[type].score, h.score || 0);
      by[type].items.push(h.rec);
    });
    return Object.keys(by).map(function (type) { return by[type]; }).sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var ai = SEARCH_ORDER.indexOf(a.type), bi = SEARCH_ORDER.indexOf(b.type);
      if (ai < 0) ai = SEARCH_ORDER.length;
      if (bi < 0) bi = SEARCH_ORDER.length;
      return ai !== bi ? ai - bi : a.first - b.first;
    }).map(function (g) {
      return { type: g.type, label: SEARCH_TYPES[g.type] || g.type, items: g.items };
    });
  }

  function initSiteSearch() {
    if (document.getElementById("bcl-search-btn")) return;
    /* The mobile trigger lives beside the burger so it never covers content.
       Desktop keeps the existing floating control: the live Squarespace header
       scrolls away, so a header-only desktop control would disappear mid-page. */
    function searchButton(id) {
      var button = document.createElement("button");
      button.id = id;
      button.className = "bcl-search-btn bcl-search-btn--fixed";
      button.type = "button";
      button.setAttribute("aria-label", "Search Boulder Creek Local");
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<circle cx="11" cy="11" r="7"></circle><line x1="16.5" y1="16.5" x2="21" y2="21"></line></svg>' +
        '<span class="bcl-search-btn-label">Search</span>';
      return button;
    }

    var triggers = [];
    var desktopButton = searchButton("bcl-search-btn");
    desktopButton.classList.add("bcl-search-btn--desktop");
    document.body.appendChild(desktopButton);
    triggers.push(desktopButton);
    var mobileHost = document.querySelector(".header-display-mobile");
    if (mobileHost) {
      var mobileButton = searchButton("bcl-search-btn-mobile");
      mobileButton.classList.add("bcl-search-btn--mobile");
      mobileHost.insertBefore(mobileButton, mobileHost.querySelector(".header-burger"));
      triggers.push(mobileButton);
    }
    if (!mobileHost) {
      var fallbackHost = document.querySelector("main") || document.body;
      var fallbackButton = searchButton("bcl-search-btn-mobile");
      fallbackButton.classList.add("bcl-search-btn--mobile");
      fallbackButton.classList.add("bcl-search-btn--inflow");
      fallbackHost.insertBefore(fallbackButton, fallbackHost.firstChild);
      triggers.push(fallbackButton);
    }
    var btn = triggers[0];

    var overlay = null, records = null, loading = false, active = -1, rows = [];
    var sourceRecords = null, sourceEvents = null;
    onToolReturn(document.documentElement, function () {
      if (overlay) overlay.querySelector(".bcl-search-input").dispatchEvent(new Event("input"));
    });
    var returnFocus = btn;

    function close() {
      if (!overlay) return;
      overlay.remove();
      overlay = null;
      active = -1;
      document.removeEventListener("keydown", onKey, true);
      if (returnFocus && returnFocus.focus) returnFocus.focus();
    }

    function go() {
      if (active >= 0 && rows[active]) { window.location.href = rows[active].href; return true; }
      return false;
    }

    function onKey(e) {
      if (!overlay) return;
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key === "Tab") {
        var focusable = [].slice.call(overlay.querySelectorAll('input:not([disabled]),button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])'));
        if (!focusable.length) { e.preventDefault(); return; }
        var first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) {
          e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus();
        }
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!rows.length) return;
        e.preventDefault();
        active += (e.key === "ArrowDown" ? 1 : -1);
        if (active < 0) active = rows.length - 1;
        if (active >= rows.length) active = 0;
        rows.forEach(function (r, i) {
          r.classList.toggle("is-active", i === active);
          if (i === active && r.scrollIntoView) r.scrollIntoView({ block: "nearest" });
        });
        return;
      }
      if (e.key === "Enter" && go()) e.preventDefault();
    }

    function render(list, q) {
      var out = overlay.querySelector(".bcl-search-results");
      rows = []; active = -1;
      if (!q) { out.innerHTML = '<p class="bcl-search-hint">Search businesses, articles, events, jobs and rentals.</p>'; return; }
      if (!list.length) {
        out.innerHTML = '<p class="bcl-search-hint">Nothing matched "' + esc(q) +
          '". Try a shorter word, or <a href="/contact">tell us what is missing</a>.</p>';
        return;
      }
      var html = "";
      groupHits(list).forEach(function (g) {
        html += '<p class="bcl-search-group">' + esc(g.label) + "</p>";
        g.items.forEach(function (r) {
          html += '<a class="bcl-search-hit" href="' + esc(toolSearchHref(r, records)) + '"><strong>' + esc(r.t === "rental" ? r.n.replace(/^0+\s+/, "") : r.n) + "</strong>" +
            (r.s ? "<span>" + esc(eventSearchNotice(r, sourceEvents) || r.s) + "</span>" : "") + "</a>";
        });
      });
      out.innerHTML = html;
      rows = [].slice.call(out.querySelectorAll(".bcl-search-hit"));
    }

    function open(e) {
      if (overlay) return;
      if (e && e.currentTarget) returnFocus = e.currentTarget;
      overlay = document.createElement("div");
      overlay.className = "bcl-search-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Search Boulder Creek Local");
      overlay.innerHTML =
        '<div class="bcl-search-panel">' +
        '<div class="bcl-search-bar">' +
        '<input type="search" class="bcl-search-input" placeholder="Search Boulder Creek Local" ' +
        'aria-label="Search Boulder Creek Local" autocomplete="off">' +
        '<button type="button" class="bcl-search-close" aria-label="Close search">Close</button>' +
        "</div>" +
        '<div class="bcl-search-results" aria-live="polite"></div>' +
        "</div>";
      document.body.appendChild(overlay);
      document.addEventListener("keydown", onKey, true);

      var input = overlay.querySelector(".bcl-search-input");
      overlay.querySelector(".bcl-search-close").addEventListener("click", close);
      overlay.addEventListener("mousedown", function (e) { if (e.target === overlay) close(); });
      input.focus();
      render([], "");

      function run() {
        if (!overlay || !overlay.contains(input)) return;
        var q = input.value.trim();
        if (!records) {
          var directHits = searchRecords([], q, 40);
          rows = []; active = -1;
          if (directHits.length) render(directHits, q);
          else overlay.querySelector(".bcl-search-results").innerHTML = loading
            ? '<p class="bcl-search-hint">Loading the index...</p>'
            : '<p class="bcl-search-hint">Search is unavailable right now. ' +
              'The <a href="/directory">directory</a> and <a href="/around-town">archive</a> still work.</p>';
          return;
        }
        records = filterCurrentSearchRecords(sourceRecords, sourceEvents, new Date());
        render(searchRecords(records, q, 40), q);
      }
      input.addEventListener("input", run);

      if (!records && !loading) {
        loading = true;
        fetchJSON(REPO + "/data/search-index.json").then(function (d) {
          return fetchJSON(REPO + "/data/events.json").then(function (eventData) {
            return { index: d, events: (eventData && eventData.events) || [] };
          }).catch(function () { return { index: d, events: null }; });
        }).then(function (bundle) {
          sourceRecords = records = (bundle.index && bundle.index.records) || [];
          sourceEvents = bundle.events;
          loading = false;
          if (overlay) overlay.querySelector(".bcl-search-input").dispatchEvent(new Event("input"));
        }).catch(function () {
          loading = false;
          if (overlay) overlay.querySelector(".bcl-search-input").dispatchEvent(new Event("input"));
        });
      }
    }

    triggers.forEach(function (trigger) { trigger.addEventListener("click", open); });
    var articleHost = articleSlugFromPath(location.pathname) && document.querySelector(".blog-item-content");
    if (articleHost) {
      document.body.classList.add("bcl-article-search-page");
      var articleBtn = btn.cloneNode(true);
      articleBtn.id = "bcl-article-search";
      articleBtn.className = "bcl-search-btn bcl-article-search";
      articleBtn.addEventListener("click", open);
      articleHost.insertBefore(articleBtn, articleHost.firstChild);
    }
    /* "/" opens search from anywhere, unless the reader is typing in a field. */
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || overlay) return;
      var el = document.activeElement, tag = el && el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el && el.isContentEditable)) return;
      e.preventDefault();
      open();
    });
  }

  /* ===== Design refresh, Batch A (approved Dec 7, 2026) =====
     One block so it can be read, changed or removed in one place.
     1. No eyebrows: the small caps labels above headings are hidden. They are
        hidden, not deleted, because the Residents jump-nav and section logic
        read .bcl-kicker text. Fact labels (On This Day date line, board row
        dates, Today box On This Day line) move under the text as plain meta.
     2. Empty band: hub pages (Visit, Residents, Map) lost the top padding rule
        that other tool pages get from :has(.bcl-full).
     3. One button style: square corners, Inter, rust for primary, forest
        outline for secondary.
     4. Search in the desktop header; the floating button shows only once the
        header has scrolled away and hides over the newsletter band and footer.
     5. One newsletter signup: the inline box is dropped on Home and Residents,
        where it sat right above the footer signup, and the Jobs one uses the
        same name and words as the footer band. */
  var BATCH_A_CSS_ID = "bcl-batch-a-css-v1";
  var EYEBROW_SEL = ".bcl-kicker,.hb-kicker,.bcl-res-group-k,.bcl-label,.bcl-related-kicker,.bcl-spot-kick,.bcl-promo-kicker,.bcl-recent-cat";
  var NEWSLETTER_NAME = "The local letter";
  var NEWSLETTER_TEXT = "Local events, a weekly business spotlight, and useful things to know about living here. In your inbox every Friday.";

  function batchACSS() {
    var meta = "font-family:Inter,Arial,sans-serif !important;font-size:.82rem !important;font-weight:400 !important;letter-spacing:0 !important;text-transform:none !important;";
    return [
      /* 1. eyebrows */
      EYEBROW_SEL + ",.bcl-eyebrow-off{display:none !important;}",
      /* Mountain Status cards drew their category label with ::before. */
      "#bcl-status .bcl-card::before{content:none !important;display:none !important;}",
      /* Residents "Need help now" is the panel's only title, so it stays as
         plain bold text rather than a small caps label. */
      ".bcl-res-help-k{font-family:Inter,Arial,sans-serif !important;font-size:.95rem !important;font-weight:700 !important;letter-spacing:0 !important;text-transform:none !important;}",
      ".bcl-otd-card{display:flex;flex-direction:column;}",
      ".bcl-otd-card>*{order:2;}.bcl-otd-card>.bcl-otd-text{order:0;}",
      ".bcl-otd-card>.bcl-otd-kick{order:1;" + meta + "color:#626c66 !important;margin:-4px 0 12px !important;}",
      ".bcl-bi{display:flex !important;flex-direction:column;}",
      ".bcl-bi>*{order:2;}.bcl-bi>.bcl-bi-title{order:0;}",
      ".bcl-bi>.bcl-bi-kick{order:1;" + meta + "font-size:.8rem !important;color:#626c66 !important;margin:2px 0 0 !important;}",

      /* 2. empty band above hub pages */
      "main .page-section:has(.bcl-hub-v2),main .page-section:has(#bcl-map){padding-top:0 !important;}",
      /* 3. one button style */
      ".hb-btn,.bcl-mapbtn{border-radius:0 !important;font-family:Inter,Arial,sans-serif !important;font-weight:700 !important;letter-spacing:.03em !important;text-transform:none !important;}",
      ".hb-btn{background:#a54024 !important;border:1px solid #a54024 !important;color:#fff !important;}",
      ".hb-btn:hover{background:#82301d !important;border-color:#82301d !important;}.hb-btn:focus-visible{outline:3px solid #102f2b !important;outline-offset:4px;}",
      "body .bcl-tier-divider,body .bcl-load-more button,body .bcl-recent-date,body .bcl-badge,body .bcl-chip.bcl-sq,body .bcl-chip span,body .bcl-cat-head span,body .bcl-count,body .bcl-event-date,body .bcl-event-cat,body .bcl-ics,body .bcl-verified,body .bcl-dir-verified,body .bcl-dir-sub,body .bcl-dir-badge.bcl-sq{font-size:max(13px,.8125rem)!important;line-height:1.45!important;}",
      ".bcl-mapbtn{background:transparent !important;border:1px solid #173f36 !important;color:#173f36 !important;}",
      ".bcl-mapbtn:hover{background:#173f36 !important;color:#fff !important;}",
      ".header-menu .theme-btn--primary,.header-menu .btn,.header-actions .btn,.header-skip-link{border-radius:0 !important;font-family:Inter,Arial,sans-serif !important;}",
      ".bcl-share-btn{border-radius:0 !important;}",
      /* 4. search */
      ".bcl-head-search{display:inline-flex;align-items:center;gap:7px;background:none;border:0;padding:6px 2px;margin:0 24px 0 26px;cursor:pointer;color:#173f36;font:600 13px/1 Inter,Arial,sans-serif;letter-spacing:.26px;}",
      ".bcl-head-search svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;}",
      ".bcl-head-search:hover{color:#d56e47;}",
      ".bcl-head-search:focus-visible{outline:3px solid #d56e47;outline-offset:3px;}",
      ".bcl-search-btn--fixed.bcl-search-btn--desktop{transition:opacity .2s,transform .2s;}",
      ".bcl-search-btn--fixed.bcl-search-btn--rest{opacity:0;transform:translateY(10px);pointer-events:none;}",
      "@media (max-width:1199px){.bcl-head-search span{display:none;}.bcl-head-search{margin:0 18px 0 20px;}}",
      /* Below this the nav already needs the room; the floating button stays on. */
      "@media (max-width:1049px){.bcl-head-search{display:none;}}",
      /* 5. one newsletter */
      "#bcl-inline-newsletter-home,#bcl-inline-newsletter-residents{display:none !important;}"
    ].join("\n");
  }

  function batchAEyebrowFallback() {
    /* Catches any eyebrow added later under a class not in EYEBROW_SEL: a
       short uppercase, letter-spaced line sitting right above a heading in a
       BCL block. Data labels are not followed by a heading, so they stay. */
    var root = document.querySelectorAll(".bcl, [id^='bcl-']");
    for (var r = 0; r < root.length; r++) {
      var cands = root[r].querySelectorAll("p, span, div");
      for (var i = 0; i < cands.length; i++) {
        var el = cands[i];
        if (el.children.length || el.classList.contains("bcl-eyebrow-off")) continue;
        var t = (el.textContent || "").trim();
        if (!t || t.length > 45) continue;
        var next = el.nextElementSibling;
        if (!next || !/^H[1-4]$/.test(next.tagName)) continue;
        var cs = window.getComputedStyle(el);
        if (cs.textTransform !== "uppercase" && parseFloat(cs.letterSpacing) < 0.8) continue;
        el.classList.add("bcl-eyebrow-off");
      }
    }
  }

  function batchAHeaderSearch() {
    var actions = document.querySelector(".header-display-desktop .header-actions--right");
    var fixed = document.getElementById("bcl-search-btn");
    if (!actions || !fixed || document.getElementById("bcl-head-search")) return;
    var b = document.createElement("button");
    b.type = "button";
    b.id = "bcl-head-search";
    b.className = "bcl-head-search";
    b.setAttribute("aria-label", "Search the site");
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg><span>Search</span>';
    b.addEventListener("click", function () { fixed.click(); });
    var cta = actions.querySelector(".header-actions-action--cta");
    actions.insertBefore(b, cta || actions.firstChild);

    if (!("IntersectionObserver" in window)) return;
    var header = document.querySelector("header#header") || document.querySelector("header");
    var watch = [header, document.querySelector(".bcl-newsband"), document.getElementById("footer-sections")].filter(Boolean);
    var seen = {};
    function update() {
      var anyVisible = false;
      for (var k in seen) {
        /* The header only stands in for the floating button while its own
           Search control is showing (it is hidden on narrower desktops). */
        if (k === "0" && !b.offsetWidth) continue;
        if (seen[k]) anyVisible = true;
      }
      fixed.classList.toggle("bcl-search-btn--rest", anyVisible);
      fixed.setAttribute("tabindex", anyVisible ? "-1" : "0");
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { seen[watch.indexOf(en.target)] = en.isIntersecting; });
      update();
    });
    watch.forEach(function (n) { io.observe(n); });
    window.addEventListener("resize", update);
    fixed.classList.add("bcl-search-btn--rest");
  }

  function batchANewsletter() {
    if (!/^\/jobs\/?$/.test(location.pathname)) return;
    var tries = 0;
    (function rename() {
      var box = document.getElementById("bcl-inline-newsletter-jobs");
      if (!box) { if (++tries < 40) setTimeout(rename, 250); return; }
      var h = box.querySelector("h2"), p = box.querySelector("h2 + p");
      if (h) h.textContent = NEWSLETTER_NAME;
      if (p) p.textContent = NEWSLETTER_TEXT;
    })();
  }

  function initBatchA() {
    if (!document.getElementById(BATCH_A_CSS_ID)) {
      var st = document.createElement("style");
      st.id = BATCH_A_CSS_ID;
      st.appendChild(document.createTextNode(batchACSS()));
      (document.body || document.head).appendChild(st);
    }
    try { batchAHeaderSearch(); } catch (e) {}
    try { batchANewsletter(); } catch (e) {}
    batchAEyebrowFallback();
    /* Home board, spotlight and On This Day render after data loads. */
    setTimeout(batchAEyebrowFallback, 1500);
    setTimeout(batchAEyebrowFallback, 4000);
  }
  /* ===== end Batch A ===== */

  /* ===== Design refresh, Batch A2 (Dec 7, 2026: full page-by-page audit) =====
     Follows Batch A. Everything below works on the rendered page so it also
     covers blocks drawn by bcl-archive.js, bcl-usability.js, Squarespace's own
     blog lists and anything a tool re-renders later.
     1. No small caps or mono labels: small text set in IBM Plex Mono, uppercase
        or wide letter spacing becomes plain Inter; text typed in capitals is put
        into sentence case, keeping acronyms and place names.
     2. A label never sits above a heading: article and list meta, event dates
        and the On This Day crumb move under their headings.
     3. Square corners, no shadows, no thick left accent bars. True circles
        (map pins, counts, logo dots) stay round.
     4. Text runs at the body width: section intros, ledes and notes widen to
        46rem; cramped grids get fewer, wider columns; phone panels go edge to
        edge so text is not squeezed by two layers of padding.
     5. Around Town cards use the text-free watercolor instead of the title
        card with the baked-in label, and show the title as text.
     6. One newsletter signup per page: the Jobs inline box is dropped. */
  var BATCH_A2_CSS_ID = "bcl-batch-a2-css-v1";
  var A2_SCOPE = "main, #footer-sections, .bcl-search-btn--fixed";
  var A2_SKIP = "#header, .header-menu, svg, code, pre, input, select, textarea, option, script, style, noscript";

  function batchA2CSS() {
    var plain = "font-family:Inter,Arial,sans-serif !important;text-transform:none !important;letter-spacing:normal !important;font-variant:normal !important;";
    return [
      ".bcl-plain{" + plain + "}",
      ".bcl-plain-sm{font-size:.8rem !important;}",
      ".bcl-sq{border-radius:0 !important;}",
      ".bcl-noshadow{box-shadow:none !important;}",
      /* 2. labels under headings */
      ".blog-item-top-wrapper .blog-item-title{order:1 !important;}",
      ".blog-item-top-wrapper .blog-item-meta-wrapper{order:2 !important;margin-top:10px !important;}",
      ".blog-item-top-wrapper:has(.bcl-article-title) .blog-item-meta-wrapper{box-sizing:border-box;width:100%;max-width:680px;margin-left:auto !important;margin-right:auto !important;}",
      ".blog-item-summary .blog-title{order:0 !important;}",
      ".blog-item-summary .blog-meta-section{order:1 !important;margin:2px 0 10px !important;}",
      ".bcl-event-card>.bcl-event-title{order:-1 !important;}",
      ".bcl-otd-crumb{margin:8px 0 18px !important;}",
      ".bcl-group-head{font-family:'Cormorant Garamond',Georgia,serif !important;font-size:1.55rem !important;font-weight:500 !important;letter-spacing:0 !important;text-transform:none !important;color:#173f36 !important;line-height:1.15 !important;padding:0 0 8px !important;margin:40px 0 8px !important;}",
      ".bcl-recent-title{display:block;font-family:'Cormorant Garamond',Georgia,serif;font-size:1.35rem;line-height:1.15;color:#173f36;margin:0 0 8px;}",
      /* 4. widths */
      ".bcl-section-head:not(:has(>.bcl-sec-viewall)){grid-template-columns:1fr !important;gap:10px !important;}",
      ".bcl-section-head:has(>.bcl-sec-viewall){grid-template-columns:1fr auto !important;align-items:end !important;}",
      ".bcl-section-head p,.bcl-hero-lede,.bcl-note,.bcl-download-copy{max-width:46rem !important;}",
      "#bcl-status .bcl-status-grid{grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr)) !important;}",
      ".bcl-event-grid{grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr)) !important;}",
      ".bcl-related .bcl-recent{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr)) !important;}",
      "#bcl-home .bcl-reports-wrap{max-width:1560px !important;padding:0 clamp(22px,5vw,64px) !important;}",
      "#bcl-home-band,#bcl-home .bcl-home-band{max-width:1560px !important;padding-left:clamp(22px,5vw,64px) !important;padding-right:clamp(22px,5vw,64px) !important;}",
      "#bcl-home .hb-card{max-width:460px !important;}",
      "#bcl-home .hb-card p{font-size:1rem !important;line-height:1.55 !important;}",
      "@media (max-width:600px){",
      "  .bcl-wrap:has(>.bcl-tool){padding-left:0 !important;padding-right:0 !important;}",
      "  .bcl-wrap>.bcl-tool{border-left:0 !important;border-right:0 !important;}",
      "  .bcl-verdict{padding:14px !important;gap:10px !important;}",
      "  .bcl-verdict-mark{flex:0 0 24px !important;width:24px !important;height:24px !important;}",
      "}",
      /* 6. one newsletter */
      "#bcl-inline-newsletter-jobs{display:none !important;}"
    ].join("\n");
  }

  var A2_ACRONYMS = ["PSPS", "EPSS", "NWS", "AQI", "USGS", "USPS", "THEMAT", "CSLB", "PG&E", "SLV", "SLVWD", "SLVUSD", "CZU", "CAL FIRE", "BCVFD", "NOAA", "CHP", "RSVP", "YMCA", "LLC", "ADA", "DMV", "FAQ", "PDF", "ACIS", "UV", "EV", "ID", "US AQI", "PM2.5", "SCCO", "CA", "KSCO", "II", "III"];
  var A2_PLACES = ["Boulder Creek", "Santa Cruz", "San Lorenzo", "Ben Lomond", "Felton", "Brookdale", "Big Basin", "Scotts Valley", "Bear Creek", "Zayante", "Lompico", "Los Gatos", "Highway", "California", "Park Hall", "Around Town", "Mountain Status", "On This Day", "Boulder Creek Local"];
  var A2_CAL = ["January", "February", "March", "April", "June", "July", "August", "September", "October", "November", "December", "Jan", "Feb", "Mar", "Apr", "Jun", "Jul", "Aug", "Sep", "Sept", "Oct", "Nov", "Dec", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "Mon", "Tue", "Tues", "Wed", "Thu", "Thur", "Thurs", "Fri", "Sat", "Sun"];

  function a2Re(word) { return new RegExp("(^|[^A-Za-z0-9])(" + word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![A-Za-z0-9])", "gi"); }

  /* Sentence case for text typed in capitals. Pure function, exported for tests. */
  function smartCase(s) {
    var out = String(s).toLowerCase();
    out = out.replace(/(^\s*|[.!?:]\s+|\s[·|•]\s+)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    A2_PLACES.concat(A2_CAL).forEach(function (w) {
      out = out.replace(a2Re(w), function (m, a) { return a + w; });
    });
    A2_ACRONYMS.forEach(function (w) {
      out = out.replace(a2Re(w), function (m, a) { return a + w; });
    });
    out = out.replace(/\bmay(?=\s+\d)/g, "May").replace(/\bi\b/g, "I");
    out = out.replace(/(\d)\s?(am|pm)\b/g, function (m, d, ap) { return d + " " + ap.toUpperCase(); });
    return out;
  }

  var A2_CAL_CAPS = /\b(JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER|JAN|FEB|MAR|APR|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY|MON|TUES?|WED|THU(?:RS?)?|FRI|SAT|SUN)\b/g;
  /* Label words typed in capitals inside mixed lines ("SOURCE: x · VERIFIED"). */
  var A2_LABEL_CAPS = /\b(SOURCE|SOURCES|VERIFIED|UPDATED|POSTED|CHECKED|LISTED|NEW|FREE|CLOSED|OPEN|TODAY|TONIGHT|NOTE|SHARE|SHOWING|DEADLINE|PAY|STATUS)\b/g;
  function a2CalWords(v) {
    var cap = function (w) { return w.charAt(0) + w.slice(1).toLowerCase(); };
    var out = String(v).replace(A2_CAL_CAPS, cap);
    if (/[a-z]/.test(out)) out = out.replace(A2_LABEL_CAPS, function (w, _a, i) {
      var before = out.slice(0, i);
      return (!before.trim() || /[:.!?\u00b7|\u2022]\s*$/.test(before)) ? cap(w) : w.toLowerCase();
    });
    return out;
  }

  function a2IsShouty(t) {
    var letters = t.replace(/[^A-Za-z]/g, "");
    if (letters.length < 3 || /[a-z]/.test(t)) return false;
    /* A lone acronym ("NWS", "PDF") stays as typed. */
    return smartCase(t).replace(/[^A-Za-z]/g, "") !== letters;
  }

  function a2Skip(el) { return !el || !el.closest || !!el.closest(A2_SKIP); }

  var a2Seen = typeof WeakSet !== "undefined" ? new WeakSet() : null;

  function a2Element(el, win) {
    if (a2Seen) { if (a2Seen.has(el)) return; a2Seen.add(el); }
    if (a2Skip(el)) return;
    var cs = win.getComputedStyle(el);
    if (cs.display === "none") return;
    var size = parseFloat(cs.fontSize) || 16;
    var own = "";
    for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3) own += c.nodeValue;
    own = own.trim();
    /* 1. plain labels: only small text that carries its own words, not bare numbers */
    if (own && size <= 16.5 && /[A-Za-z]{2}/.test(own)) {
      var mono = /plex mono|monospace/i.test(cs.fontFamily);
      var caps = cs.textTransform === "uppercase" || cs.fontVariant.indexOf("small-caps") >= 0;
      var spaced = parseFloat(cs.letterSpacing) > 0.5;
      if (mono || caps || spaced) {
        el.classList.add("bcl-plain");
        if (size < 12.5) el.classList.add("bcl-plain-sm");
      }
    }
    /* 3. shapes */
    var w = el.offsetWidth, h = el.offsetHeight;
    var rad = Math.max(parseFloat(cs.borderTopLeftRadius) || 0, parseFloat(cs.borderTopRightRadius) || 0, parseFloat(cs.borderBottomLeftRadius) || 0, parseFloat(cs.borderBottomRightRadius) || 0);
    /* Pins, counts and dots stay round; a round button with a word in it does not. */
    var circle = w && h && Math.abs(w - h) <= 4 && rad >= Math.min(w, h) / 2 - 1 && !/[A-Za-z]{2}/.test(el.textContent || "");
    if (rad >= 2 && !circle) el.classList.add("bcl-sq");
    if (cs.boxShadow && cs.boxShadow !== "none" && !circle) el.classList.add("bcl-noshadow");
    var bl = parseFloat(cs.borderLeftWidth) || 0;
    if (bl >= 3 && cs.borderLeftStyle !== "none" && bl > (parseFloat(cs.borderTopWidth) || 0) + 1) {
      var bt = parseFloat(cs.borderTopWidth) || 0;
      if (bt > 0) el.style.setProperty("border-left", cs.borderTopWidth + " " + cs.borderTopStyle + " " + cs.borderTopColor, "important");
      else el.style.setProperty("border-left", "0", "important");
    }
    /* 4. text held to a short fixed measure inside a wide column */
    var mw = cs.maxWidth;
    if (own && /px$/.test(mw)) {
      var px = parseFloat(mw);
      if (px >= 200 && px < 700 && size <= 18 && own.length > 60 && !/^H[1-6]$/.test(el.tagName) && !el.closest("article:not(.page-regions), .bcl-article-layout, .blog-item-content-wrapper, .hb-card, .bcl-event-card, .bcl-recent-card, .bcl-card, form")) el.style.setProperty("max-width", "46rem", "important");
    }
  }

  function a2TextNodes(root) {
    if (!root || !document.createTreeWalker) return;
    var tw = document.createTreeWalker(root, 4, null, false), n, list = [];
    while ((n = tw.nextNode())) list.push(n);
    list.forEach(function (t) {
      var v = t.nodeValue;
      if (!v || v.length > 160) return;
      var p = t.parentElement;
      if (a2Skip(p)) return;
      var size = parseFloat(window.getComputedStyle(p).fontSize) || 16;
      if (size > 18) return;
      if (a2IsShouty(v.trim())) { t.nodeValue = smartCase(v); return; }
      /* Mixed lines like "WED DEC 9 · 11 AM to 12 PM": only the day and
         month words are in capitals, so only those change. */
      var fixed = a2CalWords(v);
      if (fixed !== v) t.nodeValue = fixed;
    });
  }

  function a2MoveCrumb() {
    var c = document.querySelector(".bcl-otd-crumb:not([data-bcl-moved])");
    if (!c) return;
    var h = c.nextElementSibling;
    if (h && !/^H[1-3]$/.test(h.tagName)) h = h.querySelector("h1, h2, h3");
    if (!h) return;
    c.setAttribute("data-bcl-moved", "1");
    h.parentNode.insertBefore(c, h.nextSibling);
  }

  function a2ReadingSlug(a) {
    var href = a && a.getAttribute && a.getAttribute("href");
    if (!href) return "";
    var m = href.replace(/^https?:\/\/[^\/]+/, "").match(/^\/around-town\/([^\/?#]+)\/?(?:[?#].*)?$/);
    if (!m || m[1] === "category" || m[1] === "tag") return "";
    return decodeURIComponent(m[1]);
  }

  function a2Cards(root) {
    var imgs = (root || document).querySelectorAll(".bcl-recent-img img, .bcl-spot-img img, .blog-item img, .summary-thumbnail-container img");
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (img.getAttribute("data-bcl-reading")) continue;
      var item = img.closest(".blog-item, .summary-item, .bcl-recent-card, .bcl-spot");
      var a = img.closest("a") || (item && item.querySelector("a[href*='/around-town/']"));
      if (!a && item && item.tagName === "A") a = item;
      var slug = a2ReadingSlug(a);
      if (!slug) continue;
      (function (img, url) {
        var orig = { src: img.getAttribute("src"), srcset: img.getAttribute("srcset"), dsrc: img.getAttribute("data-src"), dimg: img.getAttribute("data-image") };
        img.setAttribute("data-bcl-reading", "1");
        img.onerror = function () {
          img.onerror = null;
          if (orig.dsrc) img.setAttribute("data-src", orig.dsrc);
          if (orig.dimg) img.setAttribute("data-image", orig.dimg);
          if (orig.srcset) img.setAttribute("srcset", orig.srcset);
          if (orig.src) img.setAttribute("src", orig.src);
        };
        img.removeAttribute("srcset");
        if (orig.dsrc) img.setAttribute("data-src", url);
        if (orig.dimg) img.setAttribute("data-image", url);
        img.setAttribute("src", url);
      })(img, articleReadingHeaderUrl(slug));
      var card = img.closest(".bcl-recent-card");
      if (card && !card.querySelector(".bcl-recent-title")) {
        var body = card.querySelector(".bcl-recent-body");
        var t = document.createElement("span");
        t.className = "bcl-recent-title";
        t.textContent = img.getAttribute("alt") || "";
        if (body && t.textContent) body.insertBefore(t, body.querySelector(".bcl-recent-sum") || body.firstChild);
      }
    }
  }

  function a2Pass(roots) {
    var win = window;
    roots.forEach(function (root) {
      if (!root || root.nodeType !== 1) return;
      if (root.matches && root.matches(A2_SCOPE)) a2Element(root, win);
      var els = root.getElementsByTagName("*");
      for (var i = 0; i < els.length; i++) a2Element(els[i], win);
      a2TextNodes(root);
    });
    try { a2MoveCrumb(); } catch (e) {}
    try { a2Cards(document); } catch (e) {}
  }

  function initBatchA2() {
    if (!document.querySelector) return;
    if (!document.getElementById(BATCH_A2_CSS_ID)) {
      var st = document.createElement("style");
      st.id = BATCH_A2_CSS_ID;
      st.appendChild(document.createTextNode(batchA2CSS()));
      (document.body || document.head).appendChild(st);
    }
    function all() { return Array.prototype.slice.call(document.querySelectorAll(A2_SCOPE)); }
    a2Pass(all());
    if (typeof MutationObserver === "undefined") return;
    var pending = [], timer = null;
    var mo = new MutationObserver(function (recs) {
      recs.forEach(function (r) {
        for (var i = 0; i < r.addedNodes.length; i++) {
          var n = r.addedNodes[i];
          if (n.nodeType === 1) pending.push(n);
          else if (n.nodeType === 3 && n.parentElement) pending.push(n.parentElement);
        }
      });
      if (timer) return;
      timer = setTimeout(function () {
        timer = null;
        var batch = pending.filter(function (n) { return n.isConnected && n.closest && n.closest(A2_SCOPE); });
        pending = [];
        if (batch.length) a2Pass(batch);
      }, 120);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    /* Late layout (fonts, lazy images) can change what reads as a circle. */
    setTimeout(function () { a2Pass(all()); }, 2500);
  }
  /* ===== end Batch A2 ===== */

  /* ===== Design refresh, Batch B: plain copy on Squarespace-held text =====
     The page text below lives in Squarespace blocks and the footer injection.
     Each entry swaps one exact line, so a block already edited by hand no-ops. */
  var BATCH_B_CSS_ID = "bcl-batch-b-css-v1";
  var B_SWAPS = [
    { path: "", from: "Gathered in one place, with the source shown for everything.", to: "Every listing links to where it came from." },
    { path: "*", sel: "footer h2, [aria-label='Boulder Creek Local footer'] h2", from: "Useful local information, gathered with care.", to: "Made in Boulder Creek by a lifelong local." },
    { path: "/mountain-status", startsWith: "Every panel in the snapshot above is fetched", to: "Pulled live from the official sources each time you open this page." },
    { path: "/mountain-status", cut: " What follows does not change from day to day: it is the map of the page, not a report on conditions." },
    { path: "/visit", sel: "h1", fromLoose: "Start in town. Leave room to wander.", to: "A day in Boulder Creek." },
    { path: "/visit", from: "A walk among the redwoods. A stop along Central Avenue. Leave a little of the day unplanned.", to: "Where to eat, park and walk, from someone who lives here." },
    { path: "/visit", sel: "h2", from: "A little planning goes a long way.", to: "Before you drive up" },
    { path: "/visit", sel: "h2", from: "Leave room for a local story.", to: "Stories from town" },
    { path: "/directory", sel: "h2", from: "Useful details you can act on.", to: "Find a business" },
    { path: "/about", sel: "h2", from: "It started with a childcare search.", to: "I started this site while trying to find childcare here." },
    { path: "/rain", startsWith: "This is a record, not a warning.", to: "One rain gauge's history. Not a forecast or an alert." },
    { path: "/contact", cut: "the Local Letter", to: "the local letter" }
  ];
  function bNorm(t) { return String(t || "").replace(/\s+/g, " ").trim(); }
  function bPathMatches(rule) {
    var here = location.pathname.replace(/\/$/, "");
    return rule.path === "*" || here === rule.path;
  }
  function bSwapText(root) {
    B_SWAPS.forEach(function (r) {
      if (!bPathMatches(r)) return;
      var els = [].slice.call(root.querySelectorAll(r.sel || "h1, h2, h3, p, .bcl-note, .bcl-hero-lede"));
      els.forEach(function (el) {
        var t = bNorm(el.textContent);
        if (r.fromLoose && bNorm(t.replace(/([.!?])(?=\S)/g, "$1 ")) === r.fromLoose) { el.textContent = r.to; return; }
        if (r.from && t === r.from && !el.querySelector("a")) { el.textContent = r.to; return; }
        if (r.startsWith && t.indexOf(r.startsWith) === 0) {
          var links = el.querySelector("a");
          if (links && r.path === "/rain") {
            el.innerHTML = r.to + ' For roads, air and official alerts, use <a href="/mountain-status">Mountain Status</a>.';
          } else el.textContent = r.to;
          return;
        }
        if (r.from && !r.startsWith && t !== r.from && t.indexOf(r.from) >= 0) {
          /* Part of a longer paragraph with links: change only the text node. */
          [].slice.call(el.childNodes).forEach(function (n) {
            if (n.nodeType === 3 && n.nodeValue.indexOf(r.from) >= 0) n.nodeValue = n.nodeValue.replace(r.from, r.to);
          });
        }
        if (r.cut) {
          [].slice.call(el.childNodes).forEach(function (n) {
            if (n.nodeType === 3 && n.nodeValue.indexOf(r.cut) >= 0) n.nodeValue = n.nodeValue.split(r.cut).join(r.to || "");
          });
        }
      });
    });
  }
  function bEventsTidy() {
    if (location.pathname.replace(/\/$/, "") !== "/events") return;
    [].slice.call(document.querySelectorAll("main h2")).forEach(function (h) {
      if (bNorm(h.textContent) !== "Plans change.") return;
      var sec = h.closest("section") || h.parentNode;
      if (sec && !sec.querySelector("#bcl-events, .bcl-event-grid")) sec.remove();
    });
  }
  function bRentalsLede() {
    if (location.pathname.replace(/\/$/, "") !== "/rentals" || document.getElementById("bcl-b-rentals-lede")) return;
    var h1 = document.querySelector("main h1");
    if (!h1) return;
    var p = document.createElement("p");
    p.id = "bcl-b-rentals-lede";
    p.className = "bcl-hero-lede";
    p.textContent = "Rentals here are scarce and go fast. Most are never listed.";
    h1.parentNode.insertBefore(p, h1.nextSibling);
  }
  function initBatchB() {
    if (typeof document === "undefined") return;
    if (!document.getElementById(BATCH_B_CSS_ID)) {
      var st = document.createElement("style");
      st.id = BATCH_B_CSS_ID;
      st.textContent = [
        "main select, footer select{border-radius:0 !important;}",
        "#bcl-b-rentals-lede{max-width:34em;margin:12px 0 0;}"
      ].join("\n");
      document.head.appendChild(st);
    }
    var run = function () { bSwapText(document); bEventsTidy(); bRentalsLede(); };
    run();
    /* Squarespace and the page tools draw some blocks late; catch them once more. */
    setTimeout(run, 800);
    setTimeout(run, 2500);
  }
  /* ===== end Batch B ===== */

  /* ===== Design refresh, Batch C: answer first (Dec 7, 2026) =====
     Approved with the review doc. Script-level fixes 7 to 11:
     1. Events: one filter row (built in initEvents), styled here.
     2. Mountain Status: the status row (built in initStatus), styled here.
     3. Directory: one category system. The group chips stay; the 38-item
        dropdown is hidden but kept, so shared ?category= links still work.
     4. Homepage: Today box, the local board, spotlight, map, Around Town,
        rain, Explore. Missing pets folds into one line in the Today box while
        nothing is reported; a real report moves the panel back above Today.
        The spotlight's article is not repeated in Around Town. The rain card
        speaks plainly.
     5. Spotlight articles: published date, a box with where to find the
        business (from the directory data), share buttons once. */
  var BATCH_C_CSS_ID = "bcl-batch-c-css-v1";
  function batchCCSS() {
    return [
      /* 1. events row */
      "#bcl-events .bcl-ev-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin:0 0 14px;}",
      "#bcl-events .bcl-ev-row .bcl-range{margin:0;}",
      "#bcl-events .bcl-ev-chips{display:flex;flex-wrap:wrap;gap:8px;}",
      "#bcl-events .bcl-range button,#bcl-events .bcl-ev-chips button,#bcl-events .bcl-ev-more{font-family:Inter,Arial,sans-serif !important;font-size:.85rem !important;letter-spacing:normal !important;text-transform:none !important;padding:8px 14px;min-height:40px;border:1px solid #173f36;background:#fffdf8 !important;color:#173f36 !important;border-radius:0 !important;cursor:pointer;}",
      "#bcl-events .bcl-range button.bcl-on,#bcl-events .bcl-ev-chips button.bcl-on{background:#173f36 !important;color:#f5f1e7 !important;}",
      "#bcl-events .bcl-ev-more{border-style:dashed;}",
      "#bcl-events .bcl-ev-q{flex:1 1 200px;min-width:0;min-height:40px;padding:8px 12px;border:1px solid #c9c2b2;border-radius:0;font-size:.95rem;}",
      "#bcl-events .bcl-ev-morepanel{padding:12px 0 4px;border-top:1px solid #e3ddcf;margin:0 0 14px;}",
      "#bcl-events .bcl-count{font-family:Inter,Arial,sans-serif !important;letter-spacing:normal !important;text-transform:none !important;font-size:.85rem;}",
      "@media (max-width:640px){#bcl-events .bcl-ev-row{gap:8px;}#bcl-events .bcl-range,#bcl-events .bcl-ev-chips{flex-wrap:nowrap;overflow-x:auto;max-width:100%;padding-bottom:2px;}#bcl-events .bcl-range button,#bcl-events .bcl-ev-chips button{flex:0 0 auto;}#bcl-events .bcl-ev-q{flex-basis:100%;}}",
      /* 2. status row */
      ".bcl-strows{list-style:none;margin:18px 0 8px;padding:0;border-top:1px solid #e3ddcf;}",
      ".bcl-strow{margin:0;padding:0;border-bottom:1px solid #e3ddcf;}",
      ".bcl-strow a{display:grid;grid-template-columns:14px 7.5em 1fr;align-items:baseline;gap:10px;padding:11px 2px;color:#1f2a26 !important;text-decoration:none !important;}",
      ".bcl-strow a:hover .bcl-strow-txt{text-decoration:underline;}",
      ".bcl-strow b{font-weight:600;color:#173f36;}",
      ".bcl-strow-dot{width:11px;height:11px;border-radius:50% !important;background:#a7a99f;align-self:center;}",
      ".bcl-strow[data-tone=ok] .bcl-strow-dot{background:#2a7d55;}",
      ".bcl-strow[data-tone=watch] .bcl-strow-dot{background:#c98a1b;}",
      ".bcl-strow[data-tone=bad] .bcl-strow-dot{background:#b3412f;}",
      ".bcl-strow[data-tone=info] .bcl-strow-dot{background:#5d7a8c;}",
      "@media (max-width:640px){.bcl-strow a{grid-template-columns:12px 6.2em 1fr;gap:8px;font-size:.95rem;}}",
      "#bcl-status .bcl-status-shortcuts{margin:14px 0 26px;}",
      /* 3. directory: one category system */
      "#bcl-directory .bcl-controls select{display:none !important;}",
      "#bcl-directory .bcl-cat-same{display:none !important;}",
      /* every rule that once set the mono label face, in plain type even before the page scan runs (phones) */
      ".bcl-chip,.bcl-count,.bcl-load-more button,.bcl-card .bcl-sub,.bcl-verified,.bcl-ticker,.bcl-promo-kicker,.bcl-promo-when,.bcl-promo-more,.bcl-verdict,.bcl-res-superseded,.bcl-event-date,.bcl-event-cat,.bcl-cat-head span,.bcl-search-btn--fixed,.bcl-search-group,.bcl-dir-sub,.bcl-dir-badge,.bcl-dir-licence,.bcl-dir-verified,.bcl-dir-flag,.bcl-daterange button,.bcl-ics,.bcl-river-rows div b,.bcl-group-head,.bcl-tier-divider,.bcl-range button,.bcl-today-head span,.bcl-today-row b,.bcl-today-ev span,.bcl-today-otd b,.bcl-otd-kick,.bcl-otd-crumb,.bcl-otd-day,.bcl-recent-cat,.bcl-recent-date,.bcl-board-head a,.bcl-bi-kick,.bcl-today-noalert,.bcl-related-kicker,.bcl-share-label,.bcl-share .bcl-share-btn,.bcl-raincard-lab,.bcl-spot-kick,.bcl-jumpnav a,.bcl-tab,.bcl-badge,.bcl-article-jump,.bcl-menu__p,.bcl-menu-price,.bcl-article-reviewed,.bcl-rain-tile-label,.bcl-rain-field label,.bcl-rain-table thead th,.bcl-rain-flag,.bcl-rain-details summary{font-family:Inter,Arial,sans-serif !important;text-transform:none !important;letter-spacing:normal !important;}",
      /* Batch D: menu dropdowns as quiet panels */
      ".header-nav-folder-content{text-align:left !important;background:#fffdf8 !important;border:1px solid #d8d1c1 !important;border-radius:0 !important;box-shadow:0 10px 24px rgba(23,63,54,.10) !important;padding:8px 0 !important;min-width:210px !important;}",
      ".header-nav-folder-item{margin:0 !important;}",
      ".header-nav-folder-item a{display:block !important;padding:9px 18px !important;font-family:Inter,Arial,sans-serif !important;font-size:.9rem !important;letter-spacing:normal !important;text-transform:none !important;color:#173f36 !important;line-height:1.3 !important;}",
      ".header-nav-folder-item a:hover,.header-nav-folder-item a:focus-visible{background:#f5f1e7 !important;}",
      ".header-nav-folder-item--active a{font-weight:600 !important;}",
      ".bcl-article-layout .bcl-article-reviewed{max-width:none !important;margin-left:0 !important;margin-right:0 !important;}",
      ".bcl-cat-head span{font-family:Inter,Arial,sans-serif !important;font-size:.85rem !important;letter-spacing:normal !important;}",
      "@media (min-width:641px){#bcl-directory .bcl-chips{max-height:none !important;overflow:visible !important;}}",
      /* late-drawn card sublines (river, air, jobs, listings) in plain type */
      ".bcl-card .bcl-sub,.bcl-sub{font-family:Inter,Arial,sans-serif !important;font-size:.82rem !important;letter-spacing:normal !important;text-transform:none !important;color:#4b5550 !important;}",
      /* 4. homepage */
      ".bcl-today .bcl-today-pets{font-size:.95rem;line-height:1.45;margin:0 0 14px !important;padding:12px 14px;border-radius:10px;background:#a8492a !important;color:#ffffff !important;}",
      ".bcl-today .bcl-today-pets a,#bcl-today #bcl-today-pets a,#bcl-today-pets a{color:#ffffff !important;text-decoration:underline;}",
      "#bcl-missing-pets.bcl-c-folded{display:none !important;}",
      /* 5. article business box */
      ".bcl-bizbox{box-sizing:border-box;max-width:none;margin:36px 0 8px;padding:20px 22px;border:1px solid #d8d1c1;background:#fffdf8;}",
      ".bcl-bizbox h2{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.5rem;font-weight:500;color:#173f36;margin:0 0 10px;}",
      ".bcl-bizbox dl{display:grid;grid-template-columns:7em 1fr;gap:6px 12px;margin:0 0 14px;}",
      ".bcl-bizbox dt{font-weight:600;color:#173f36;}",
      ".bcl-bizbox dd{margin:0;}",
      ".bcl-bizbox .bcl-bizbox-links{display:flex;flex-wrap:wrap;gap:8px 18px;}",
      "@media (max-width:640px){.bcl-bizbox dl{grid-template-columns:1fr;gap:2px;}.bcl-bizbox dd{margin:0 0 8px;}}",
      ".bcl-meta-sep{margin:0 .45em;color:#8a8f88;}"
    ].join("\n");
  }

  /* 4. homepage order and the folded pets panel */
  var C_HOME_ORDER = ["bcl-home-board", "bcl-home-spotlight", "bcl-home-band", "bcl-home-recent", "bcl-home-rain", "bcl-home-explore"];
  function cHomeOrder() {
    var home = document.getElementById("bcl-home");
    var today = document.getElementById("bcl-today");
    var todaySec = today && today.closest("section");
    if (!home || !todaySec || todaySec.parentNode !== home) return;
    var pets = document.getElementById("bcl-missing-pets");
    var hasReports = !!(pets && !pets.classList.contains("is-empty") && pets.querySelector(".bcl-reports-card"));
    var empty = !!(pets && pets.classList.contains("is-empty"));
    if (pets) pets.classList.toggle("bcl-c-folded", empty && !hasReports);
    var box = today.querySelector(".bcl-today");
    var line = document.getElementById("bcl-today-pets");
    /* Calmer Today card: nothing about pets on a quiet day; one clay line
       when a pet has been reported. */
    if (hasReports && box) {
      if (!line) {
        line = document.createElement("p");
        line.id = "bcl-today-pets";
        line.className = "bcl-today-pets";
        line.innerHTML = 'A missing pet has been reported. <a href="#bcl-missing-pets">See the report</a>';
        var head = box.querySelector(".bcl-today-head");
        box.insertBefore(line, head ? head.nextSibling : box.firstChild);
      }
    } else if (line) line.remove();
    /* After Today (or after the pets panel when it leads), in a fixed order. */
    var after = (hasReports && pets.parentNode === home && pets.nextElementSibling === todaySec) ? todaySec :
      (pets && pets.parentNode === home && todaySec.nextElementSibling === pets ? pets : todaySec);
    C_HOME_ORDER.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || el.parentNode !== home) return;
      if (after.nextElementSibling !== el) home.insertBefore(el, after.nextSibling);
      after = el;
    });
  }
  function cHomeDedupe() {
    var spot = document.querySelector("#bcl-home-spotlight a.bcl-spot, #bcl-home-spotlight a[href*='/around-town/']");
    var recent = document.getElementById("bcl-recent");
    if (!recent) return;
    /* Spotlight links that live in the page's own header injection count too. */
    var hrefs = [].slice.call(document.querySelectorAll("#bcl-home-spotlight a[href*='/around-town/'], #bcl-home a.bcl-spot[href*='/around-town/']"))
      .map(function (a) { return a.getAttribute("href").replace(/[?#].*$/, "").replace(/\/$/, ""); });
    if (!spot && !hrefs.length) return;
    [].slice.call(recent.children).forEach(function (card) {
      var a = card.matches && card.matches("a") ? card : card.querySelector("a[href*='/around-town/']");
      if (!a) return;
      var h = (a.getAttribute("href") || "").replace(/^https?:\/\/[^\/]+/, "").replace(/[?#].*$/, "").replace(/\/$/, "");
      if (hrefs.indexOf(h) >= 0) card.classList.add("bcl-batch-hidden");
    });
  }
  function initBatchCHome() {
    if (!document.getElementById("bcl-home")) return;
    var run = function () { cHomeOrder(); cHomeDedupe(); };
    run();
    [600, 1500, 3000, 6000].forEach(function (ms) { setTimeout(run, ms); });
    var home = document.getElementById("bcl-home");
    if (typeof MutationObserver === "function" && home) {
      var busy = false;
      new MutationObserver(function () {
        if (busy) return;
        busy = true;
        setTimeout(function () { busy = false; cHomeOrder(); cHomeDedupe(); }, 50);
      }).observe(home, { childList: true });
      var pets = document.getElementById("bcl-missing-pets");
      if (pets) new MutationObserver(function () { cHomeOrder(); }).observe(pets, { attributes: true, attributeFilter: ["class"], childList: true });
    }
  }

  /* 5. spotlight articles */
  function cNormName(n) { return String(n || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim(); }
  function cDateWords(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
    return m ? LONG_MONTHS[+m[2] - 1] + " " + (+m[3]) + ", " + m[1] : "";
  }
  function initBatchCArticle() {
    var slug = articleSlugFromPath(location.pathname);
    if (!slug) return;
    /* Share once, at the end. */
    var top = document.getElementById("bcl-share-top") || document.querySelector(".bcl-share-top");
    if (top) top.remove();
    /* Category and date read as two facts, not one run-on line. */
    [].slice.call(document.querySelectorAll(".blog-item-meta-wrapper")).forEach(function (w) {
      if (w.querySelector(".bcl-meta-sep")) return;
      var cat = w.querySelector(".blog-item-category, .blog-categories-list, a[href*='category']");
      var time = w.querySelector("time");
      if (cat && time) {
        var sep = document.createElement("span");
        sep.className = "bcl-meta-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "·";
        var catTop = cat;
        while (catTop.parentNode && catTop.parentNode !== w && !catTop.parentNode.contains(time)) catTop = catTop.parentNode;
        catTop.parentNode.insertBefore(sep, catTop.nextSibling);
      }
    });
    /* The ISO checked date at the end reads as machine output. */
    var content = document.querySelector(".blog-item-content") || document.querySelector("main");
    if (content) {
      [].slice.call(content.querySelectorAll("p, div, span")).forEach(function (el) {
        if (el.children.length) return;
        var m = /^(\s*Information checked )(\d{4}-\d{2}-\d{2})(\.?\s*)$/.exec(el.textContent || "");
        if (m) el.textContent = m[1] + cDateWords(m[2]) + ".";
      });
    }
    if (document.getElementById("bcl-bizbox")) return;
    Promise.all([
      fetchJSON(REPO + "/data/" + SPOTLIGHT_FILE),
      fetchJSON(REPO + "/data/directory.json").catch(function () { return { listings: [] }; }),
      fetchJSON(REPO + "/data/food.json").catch(function () { return { listings: [] }; })
    ]).then(function (res) {
      var entry = ((res[0] || {}).schedule || []).filter(function (r) { return r && r.slug === slug; })[0];
      if (!entry || !entry.business) return;
      /* Published date: the week the spotlight ran. */
      var pub = cDateWords(entry.week);
      if (pub) {
        [].slice.call(document.querySelectorAll("time.dt-published, time[data-content-field='published-on']")).forEach(function (t) {
          if (t.getAttribute("data-c")) return;
          t.setAttribute("data-c", "1");
          t.setAttribute("datetime", entry.week);
          var span = t.querySelector("span");
          (span || t).textContent = "Published " + pub;
        });
      }
      var want = cNormName(entry.business);
      var pool = ((res[2] || {}).listings || []).concat((res[1] || {}).listings || []);
      var biz = pool.filter(function (l) { return cNormName(l.name) === want; })[0] ||
        pool.filter(function (l) { var n = cNormName(l.name); return n && (n.indexOf(want) === 0 || want.indexOf(n) === 0); })[0];
      if (!biz || document.getElementById("bcl-bizbox")) return;
      var rows = [];
      if (biz.address) rows.push(["Where", esc(biz.address)]);
      else if (biz.locality) rows.push(["Where", esc(biz.locality) + (biz.no_storefront ? ", no storefront" : "")]);
      if (biz.hours_text) rows.push([biz.address ? "Hours" : "Find them", esc(fmtHours(hoursWindow(biz).display))]);
      if (biz.phone) rows.push(["Phone", '<a href="tel:' + esc(String(biz.phone).replace(/[^\d+]/g, "")) + '">' + esc(fmtPhone(biz.phone)) + "</a>"]);
      var links = [];
      if (biz.website) links.push('<a href="' + esc(biz.website) + '" target="_blank" rel="noopener">Website</a>');
      links.push('<a href="/directory?q=' + encodeURIComponent(biz.name) + '">In the directory</a>');
      if (biz.lat != null || biz.address) links.push('<a href="/map">On the town map</a>');
      var box = document.createElement("aside");
      box.id = "bcl-bizbox";
      box.className = "bcl-bizbox";
      box.setAttribute("aria-label", "About " + biz.name);
      box.innerHTML = "<h2>Visit " + esc(biz.name) + "</h2>" +
        (rows.length ? "<dl>" + rows.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + "</dl>" : "") +
        '<div class="bcl-bizbox-links">' + links.join("") + "</div>";
      var endShare = document.getElementById("bcl-share-end") || document.querySelector(".bcl-share-end");
      var target = document.querySelector(".blog-item-content");
      if (endShare && endShare.parentNode) endShare.parentNode.insertBefore(box, endShare);
      else if (target && target.parentNode) target.parentNode.insertBefore(box, target.nextSibling);
    }).catch(function () { /* no box, by design */ });
  }

  function initBatchC() {
    if (typeof document === "undefined") return;
    if (!document.getElementById(BATCH_C_CSS_ID)) {
      var st = document.createElement("style");
      st.id = BATCH_C_CSS_ID;
      st.textContent = batchCCSS();
      document.head.appendChild(st);
    }
    initBatchCHome();
    initBatchCArticle();
    setTimeout(initBatchCArticle, 1500);
  }
  /* ===== end Batch C ===== */

  // Retire only the dated 2026 guide and its companion promotion after Jan 1 Pacific.
  function seasonalDining() {
    var panel = document.querySelector("details.seasonal #holiday-dining");
    var card = panel && panel.closest("details.seasonal");
    var link = document.querySelector('a[href="/food#holiday-dining"]');
    var promo = link && link.closest("li");
    if (card && card.textContent.indexOf("Dec 24, 2026 to Jan 1, 2027") < 0) card = null;
    if (promo && link.textContent.trim() !== "Where can we eat over Christmas and New Year’s?") promo = null;
    if (!card && !promo) return;
    var cutoff = Date.parse("2027-01-02T00:00:00-08:00"), timer;
    function update() {
      clearTimeout(timer);
      var left = cutoff - Date.now();
      if (left > 0) {
        timer = setTimeout(update, Math.min(86400000, left));
        return;
      }
      if (card) {
        var note = card.nextElementSibling;
        if (note && note.matches(".weekly-notice") && note.textContent.indexOf("Check holiday service separately") >= 0) note.remove();
        card.remove();
      }
      if (promo) {
        var group = promo.closest("details");
        var label = group && group.querySelector("summary small");
        if (label && label.textContent.trim() === "Food pickups, room rentals, classes, kids and holiday meals") {
          label.textContent = "Food pickups, room rentals, classes and kids";
        }
        promo.remove();
      }
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", update);
    }
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    update();
  }

  function boot() {
    setCategoryDescription(document, location.pathname);
    seasonalDining();
    legacyFullWidthFallback();
    injectCSS();
    initHeaderMenuA11y();
    repairKnownLinks();
    repairEmbedScaffolding();
    repairStatusPage();
    repairResidentsPage();
    repairPageHeadings();
    initDownloadPointers();
    initCategoryNav();
    initBclSectionJumps();
    if (BCL_CODE_URL) {
      var extraModules = [];
      if (/^\/contact\/?$/.test(location.pathname)) extraModules.push('bcl-contact.js');
      if (/^\/around-town(?:\/category\/[^/]+)?\/?$/.test(location.pathname)) extraModules.push('bcl-archive.js');
      if (document.querySelector('#bcl-downloads,#bcl-give-back,#bcl-jobs,#bcl-directory,#bcl-rentals')) extraModules.push('bcl-usability.js');
      extraModules.forEach(function (name) {
        if (document.querySelector('script[data-bcl-module="' + name + '"]')) return;
        var moduleScript = document.createElement('script');
        moduleScript.src = new URL(name, BCL_CODE_URL).href;
        moduleScript.setAttribute('data-bcl-module', name);
        document.head.appendChild(moduleScript);
      });
    }
    initArticleHeader();
    initArticleDates();
    initArticleContent();
    initArticleMenuNavigation();
    initRelatedArticles();
    initThumbAlts();
    var d = document.getElementById("bcl-directory");
    /* Chips are directory-only: /food has few enough categories that the
       dropdown already covers it, and a second control there would be noise. */
    if (d) initListings(d, "directory.json", "directory", { chips: true, batchSize: 24 });
    var f = document.getElementById("bcl-food");
    if (f) initListings(f, "food.json", "food and drink");
    var e = document.getElementById("bcl-events");
    if (e) initEvents(e);
    var s = document.getElementById("bcl-status");
    if (s) initStatus(s);
    initSiteSearch();
    initPromoTicker();
    initFooterToolLinks();
    initActionTracking();
    if (document.getElementById("bcl-home")) initHome();
    var t = document.getElementById("bcl-today");
    if (t) initToday(t);
    var j = document.getElementById("bcl-jobs");
    if (j) initJobs(j);
    var rn = document.getElementById("bcl-rentals");
    if (rn) initRentals(rn);
    var rain = document.getElementById("bcl-rain");
    if (rain) initRain(rain);
    var otd = document.getElementById("bcl-otd");
    if (otd) initOnThisDay(otd);
    initShare();
    initBatchA();
    initBatchA2();
    initBatchB();
    initBatchC();
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { fmtPhone: fmtPhone, fmtHours: fmtHours, clockWords: clockWords, sortCaltrans: sortCaltrans, caltransSchedule: caltransSchedule, statusRetrievedHTML: statusRetrievedHTML, fillAQI: fillAQI, fillCaltrans: fillCaltrans, fillRiver: fillRiver, monthYear: monthYear, updatedSuffix: updatedSuffix, todayKey: todayKey, dayAge: dayAge, parseHours: parseHours, isOpenAt: isOpenAt, listingOpenState: listingOpenState, openNowHoliday: openNowHoliday, hoursWindow: hoursWindow, pacificClock: pacificClock, listingCard: listingCard, jobHourlyEquivalent: jobHourlyEquivalent, jobDateKey: jobDateKey, jobPostedWithin: jobPostedWithin, jobEmployers: jobEmployers, PAY_BANDS: PAY_BANDS, icsForEvent: icsForEvent, icsFileName: icsFileName, eventInRange: eventInRange, eventMatchesQuery: eventMatchesQuery, eventCard: eventCard, evIsOngoing: evIsOngoing, evThroughChip: evThroughChip, riverReading: riverReading, riverFloodCategories: riverFloodCategories, riverCardHTML: riverCardHTML, riverAge: riverAge, riverAgeHTML: riverAgeHTML, RIVER_STALE_HOURS: RIVER_STALE_HOURS, caltransCardKey: caltransCardKey, dedupeCaltrans: dedupeCaltrans, checkedRoads: checkedRoads, checkedAlerts: checkedAlerts, alertHeadlineHTML: alertHeadlineHTML, recentRainHTML: recentRainHTML, checkedAir: checkedAir, checkedRain: checkedRain, newerDaily: newerDaily, statusVerdictHTML: statusVerdictHTML, articleDateFromLD: articleDateFromLD, articleDateText: articleDateText, articleCheckedText: articleCheckedText, downloadNameFromHref: downloadNameFromHref, track: track, trackText: trackText, isDateLike: isDateLike, setHeaderMenuA11y: setHeaderMenuA11y, headerMenuFocusables: headerMenuFocusables, containHeaderMenuTab: containHeaderMenuTab, articleMenuJumpLabel: articleMenuJumpLabel, RIVER: RIVER, RAIN: RAIN, RAIN_WY_DAYS: RAIN_WY_DAYS, rainMonthStarts: rainMonthStarts, rainWaterYear: rainWaterYear, rainWaterYearDay: rainWaterYearDay, rainPacificDay: rainPacificDay, rainFreshness: rainFreshness, rainFreshnessHTML: rainFreshnessHTML, rainGapNote: rainGapNote, rainSeasonSummary: rainSeasonSummary, rainRankText: rainRankText, rainSkewNote: rainSkewNote, rainStatsHTML: rainStatsHTML, rainNiceMax: rainNiceMax, rainSeasonChart: rainSeasonChart, rainSeasonLegendHTML: rainSeasonLegendHTML, rainMonthTable: rainMonthTable, rainTotalsChart: rainTotalsChart, rainYearLookup: rainYearLookup, rainOrdinal: rainOrdinal, rainLookupMessage: rainLookupMessage, rainExtremesHTML: rainExtremesHTML, rainStormsHTML: rainStormsHTML, rainControlsHTML: rainControlsHTML, rainMethodHTML: rainMethodHTML, rainHeroHTML: rainHeroHTML, rentalResourcesHTML: rentalResourcesHTML, RENTAL_RESOURCES: RENTAL_RESOURCES, rainLongDate: rainLongDate, rainAgeWords: rainAgeWords, rainInches: rainInches, isLocal: isLocal, localityRank: localityRank, arrangeListings: arrangeListings, listingBadge: listingBadge, badgeIsBoulderCreek: badgeIsBoulderCreek, servesBoulderCreek: servesBoulderCreek, showsServesBoulderCreek: showsServesBoulderCreek, directionsUrl: directionsUrl, SLV_LOCALITIES: SLV_LOCALITIES, orderedCategoryNames: orderedCategoryNames, groupLabelOf: groupLabelOf, buildDirectoryHTML: buildDirectoryHTML, buildCategoryOptions: buildCategoryOptions, buildGroupChips: buildGroupChips, groupBucketOf: groupBucketOf, orderedGroupNames: orderedGroupNames, buildCategoryStrip: buildCategoryStrip, categoryDescriptionFor: categoryDescriptionFor, categoryPathOf: categoryPathOf, CAP_EXEMPT: CAP_EXEMPT, jobTab: jobTab, filterJobs: filterJobs, jobSalaryText: jobSalaryText, jobCard: jobCard, jobAreaLabel: jobAreaLabel, JOB_VALLEY_TOWNS: JOB_VALLEY_TOWNS, jobPostedLine: jobPostedLine, JOB_DATE_MAX_AGE_DAYS: JOB_DATE_MAX_AGE_DAYS, filterRentals: filterRentals, rentalCard: rentalCard, articleSlugFromPath: articleSlugFromPath, ARTICLE_META_FILE: ARTICLE_META_FILE, pageHeadingForPath: pageHeadingForPath, nextEvents: nextEvents, homeRecentArticles: homeRecentArticles, homeBoardEvents: homeBoardEvents, evHasEnded: evHasEnded, homeJobs: homeJobs, homeRentals: homeRentals, homeEventRow: homeEventRow, homeJobRow: homeJobRow, homeRentalRow: homeRentalRow, spotlightWeekStart: spotlightWeekStart, spotlightWeeksApart: spotlightWeeksApart, SPOTLIGHT_MAX_AGE_DAYS: SPOTLIGHT_MAX_AGE_DAYS, spotlightRowIsUsable: spotlightRowIsUsable, spotlightPick: spotlightPick, spotlightItemIsUsable: spotlightItemIsUsable, spotlightCardHTML: spotlightCardHTML, initHomeSpotlight: initHomeSpotlight, residentsGroupsHTML: residentsGroupsHTML, residentsHelpHTML: residentsHelpHTML, RES_GROUPS: RES_GROUPS, homeDailyOrder: homeDailyOrder, SPOTLIGHT_FILE: SPOTLIGHT_FILE, SPOTLIGHT_WEEK_DOW: SPOTLIGHT_WEEK_DOW, pickRelatedArticles: pickRelatedArticles, articleCardHTML: articleCardHTML, searchTerms: searchTerms, scoreRecord: scoreRecord, searchRecords: searchRecords, groupHits: groupHits, toolSearchHref: toolSearchHref, toolSearchState: toolSearchState, toolSearchEmptyMessage: toolSearchEmptyMessage, claimToolRoot: claimToolRoot, SEARCH_ORDER: SEARCH_ORDER, shareCleanTitle: shareCleanTitle, shareCanonicalUrl: shareCanonicalUrl, shareLinks: shareLinks, shareBarHTML: shareBarHTML, initShare: initShare };
    module.exports.setCategoryDescription = setCategoryDescription;
    module.exports.openResidentsTarget = openResidentsTarget;
    module.exports.fetchJSON = fetchJSON;
    module.exports.isWithdrawnHangout = isWithdrawnHangout;
    module.exports.RES_RETARGET = RES_RETARGET;
    module.exports.flexibleLocalDate = flexibleLocalDate;
    module.exports.jobDeadlineText = jobDeadlineText;
    module.exports.filterActiveJobSearchRecords = filterActiveJobSearchRecords;
    module.exports.jobDeadlineDay = jobDeadlineDay;
    module.exports.jobIsExpired = jobIsExpired;
    module.exports.rentalAvailableText = rentalAvailableText;
    module.exports.correctionHref = correctionHref;
    module.exports.listingFilterState = listingFilterState;
    module.exports.activeFilterTagsHTML = activeFilterTagsHTML;
    module.exports.listingFilterUrl = listingFilterUrl;
    module.exports.toolResetUrl = toolResetUrl;
    module.exports.replaceToolResetUrl = replaceToolResetUrl;
    module.exports.pacificDayKey = pacificDayKey;
    module.exports.eventTodayKey = eventTodayKey;
    module.exports.shareUrlAtAction = shareUrlAtAction;
    module.exports.updateShareBarLinks = updateShareBarLinks;
    module.exports.jobEmployerName = jobEmployerName;
    module.exports.jobDepartmentName = jobDepartmentName;
    module.exports.evEndSuffix = evEndSuffix;
    module.exports.eventSearchNotice = eventSearchNotice;
    module.exports.eventIsCurrentForSearch = eventIsCurrentForSearch;
    module.exports.filterCurrentSearchRecords = filterCurrentSearchRecords;
    module.exports.caltransPlaceLabel = caltransPlaceLabel;
    module.exports.otdKeyFromDay = otdKeyFromDay;
    module.exports.otdValidKey = otdValidKey;
    module.exports.otdLabel = otdLabel;
    module.exports.otdSlug = otdSlug;
    module.exports.otdParseSlug = otdParseSlug;
    module.exports.otdHref = otdHref;
    module.exports.otdYearsAgo = otdYearsAgo;
    module.exports.otdYearsAgoText = otdYearsAgoText;
    module.exports.otdAllKeys = otdAllKeys;
    module.exports.otdShift = otdShift;
    module.exports.otdTodayHTML = otdTodayHTML;
    module.exports.otdHubHTML = otdHubHTML;
    module.exports.otdDayHTML = otdDayHTML;
    module.exports.smartCase = smartCase;
    module.exports.a2IsShouty = a2IsShouty;
    module.exports.a2CalWords = a2CalWords;
    module.exports.a2ReadingSlug = a2ReadingSlug;
  }
})();

// Interactive sections in the local guides. The underlying lists also work without JS.
(function () {
  if (typeof document === "undefined" || !document.querySelector || !document.querySelector(".bcl-resource, [data-laundry-calculator]")) return;
  var style = document.createElement("style");
  style.textContent = ".bcl-resource{color:#1c302a;font:400 16px/1.55 Inter,Arial,sans-serif;scroll-margin-top:115px}.bcl-resource a{color:#205843;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}.bcl-resource h2,.bcl-resource .explain :is(h3,h4),.bcl-resource .sub{font-family:\"Cormorant Garamond\",Georgia,serif;font-weight:600;letter-spacing:-.025em;line-height:1.06;color:#0d2c26;margin:0}.bcl-resource h2{font-size:clamp(2.35rem,5vw,3.65rem);max-width:17em}.bcl-resource p{margin:9px 0}.bcl-resource .stamp{color:#52665b;font-size:13px}.bcl-resource .intro{font-size:1.1em;line-height:1.53;margin:21px 0;max-width:72ch}.bcl-resource .advice,.bcl-resource .end{background:#f5f1e7;padding:15px 22px;font-size:.945em;margin:22px 0;border-left:3px solid #a14f39}.bcl-resource .end{border-color:#2f6754}.bcl-resource .sub{font-size:2em;margin:28px 0 16px}.bcl-resource .list{border-bottom:1px solid #bfcbbd}.bcl-resource .listing{border-top:1px solid #cbd3c9;display:grid;grid-template-columns:24% 1fr;gap:20px;padding:25px 0;break-inside:avoid}.bcl-resource .key{color:#8b412f;font-size:1.12em}.bcl-resource .key span{display:block;font-size:.8em;color:#415d53;margin:3px 0}.bcl-resource .explain :is(h3,h4){font-size:1.83em}.bcl-resource .where{color:#3c5b4e;font-size:.92em;font-weight:500;margin-top:4px}.bcl-resource .actions{display:flex;flex-wrap:wrap;gap:7px 24px;font-size:.9em;font-weight:600;margin-top:13px}.bcl-resource [hidden]{display:none!important}\n@media(max-width:680px){.bcl-resource .listing{display:block;padding:21px 0}.bcl-resource .key{display:flex;flex-wrap:wrap;gap:2px 13px;align-items:baseline;margin-bottom:8px;font-size:1em}.bcl-resource .key span{font-size:.9em;margin:0}.bcl-resource .advice,.bcl-resource .end{padding:14px 16px}.bcl-resource .intro{font-size:1em}.bcl-resource .explain :is(h3,h4){font-size:1.65em}}\n.bcl-resource .controls{display:flex;align-items:center;gap:7px;margin:27px 0 15px;flex-wrap:wrap}.bcl-resource .controls button{background:#fffdf8;color:#173f36;padding:10px 15px;border:1px solid #a0b6a8;font:500 14px Inter,sans-serif}.bcl-resource .controls button[aria-pressed=true],.bcl-resource .controls button:hover{background:#173f36;color:white;border-color:#173f36}.bcl-resource .status{font:12px \"IBM Plex Mono\",monospace;margin-left:auto;color:#52665b}\n@media(max-width:680px){.bcl-resource .controls button{font-size:13px;padding:10px}.bcl-resource .status{display:block;margin:4px 0;width:100%}}@media print{.bcl-resource .controls{display:none}.bcl-resource .listing[hidden]{display:grid!important}.bcl-resource .sub[hidden],.bcl-resource .list[hidden]{display:block!important}}\n\n.bcl-resource .listing{scroll-margin-top:15px}.bcl-resource .listing:focus{outline:none}.bcl-resource .explain{min-width:0}.bcl-resource .explain ul{padding-left:22px}.bcl-resource .explain a{text-decoration-thickness:1px}.laundry-calc{margin:18px 0 3px;padding:20px;background:#f5f1e7;border-top:3px solid #2f6754;color:#173f36;font:15px/1.46 Inter,sans-serif}.laundry-calc b{font-size:1.13em}.laundry-calc .fields{display:grid;grid-template-columns:1.15fr 1fr 1fr;gap:12px;margin:14px 0}.laundry-calc label{font-weight:600;font-size:14px}.laundry-calc input,.laundry-calc select{font:16px Inter,sans-serif;width:100%;min-width:0;border:1px solid #95a99d;background:white;color:#173f36;margin-top:5px;height:43px;padding:6px;box-sizing:border-box}.laundry-calc output{display:block;font-weight:600;margin:12px 0 7px}.laundry-calc small{display:block;font-size:13px}.bcl-resource .list .key strong{line-height:1.3;display:inline-block}.bcl-resource .explain p{overflow-wrap:anywhere}\n.bcl-resource .advice .call-note{display:block;margin:3px 0 9px}.bcl-resource .advice .local-line{display:flex;align-items:center;justify-content:space-between;gap:0 12px;flex-wrap:wrap;padding:7px 0;border-top:1px solid #d6d1c5;line-height:1.45}.bcl-resource .local-line a{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}.bcl-resource .advice:has(.local-line){break-inside:avoid;max-width:630px}.bcl-resource .advice .local-line:last-child{padding-bottom:0}@media(max-width:410px){.bcl-resource .advice .local-line{font-size:14px}}\n@media(max-width:580px){.laundry-calc .fields{grid-template-columns:1fr 1fr}.laundry-calc label:first-child{grid-column:1/-1}.laundry-calc{padding:14px}.laundry-calc label{font-size:13px}.bcl-resource .controls{gap:5px}.bcl-resource .controls button{padding:10px 9px}}\n.bcl-resource h2,.bcl-resource .explain h3{text-wrap:balance}\n@media print{.laundry-calc{display:none}.bcl-resource .listing{break-inside:avoid}}\n.bcl-resource .holiday-contacts{max-width:100%!important}.bcl-resource .holiday-contacts .local-line{padding:5px 0}.bcl-resource .date-check{font-size:.96em;margin-top:7px;padding-top:9px;border-top:1px solid #b6c2b5}.bcl-resource .date-check summary{font-weight:600;cursor:pointer;color:#205843}.bcl-resource .date-check p{margin:11px 0}.bcl-resource .date-check[open] summary{margin-bottom:12px}\n@media(min-width:760px){.bcl-resource .holiday-contacts{display:grid;grid-template-columns:1fr 1.1fr;column-gap:35px;align-content:start}.bcl-resource .holiday-contacts>strong{grid-column:1;grid-row:1}.bcl-resource .holiday-contacts .call-note{grid-column:1;grid-row:2/6}.bcl-resource .holiday-contacts .local-line{grid-column:2}.bcl-resource .holiday-contacts .local-line:first-of-type{border:0}.bcl-resource .date-check{grid-column:1/-1}}\n@media print{.bcl-resource .date-check::details-content{content-visibility:visible!important;display:block!important}.bcl-resource .holiday-contacts{display:block;break-inside:auto}}\n\n.seasonal,.weekly-notice{width:90%;max-width:980px;margin:0 auto;box-sizing:border-box}.seasonal{border-block:1px solid #c2cbbe}.seasonal>summary{font:600 16px/1.5 Inter,sans-serif;padding:16px 12px;background:#f5f1e7;cursor:pointer;color:#173f36}.seasonal>summary span{display:inline-block;font-size:13px;font-weight:400;margin-left:10px}.seasonal[open] .bcl-resource{padding-top:24px}.weekly-notice{font:14px/1.5 Inter,sans-serif;color:#43584f;padding:12px 0 20px}.seasonal .bcl-resource p.intro{max-width:72ch;padding:0;margin:21px 0;font-size:1.1em;line-height:1.53}.seasonal .bcl-resource h2{text-wrap:balance}@media(max-width:550px){.seasonal>summary span{display:block;margin-left:18px}.seasonal>summary{font-size:14px;padding:12px 5px}}";
  document.head.appendChild(style);
(function(){function mount(){
document.querySelectorAll('.bcl-resource').forEach(a=>{
 if(a.querySelector('.controls'))return;
 const ui=document.createElement('div');
 ui.className='controls';ui.setAttribute('role','group');ui.setAttribute('aria-label','Filter this guide');
 const values=JSON.parse(a.dataset.filters);
 ['All',...values].forEach(label=>{const button=document.createElement('button');button.type='button';button.dataset.filter=label;button.textContent=label;ui.appendChild(button)});
 const status=document.createElement('span');status.className='status';status.setAttribute('aria-live','polite');ui.appendChild(status);
 (a.querySelector('.advice')||a.querySelector('.intro')).after(ui);
 const buttons=a.querySelectorAll('button[data-filter]');
 function filter(button){
  const term=button.dataset.filter;
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  let count=0;
  a.querySelectorAll('.listing').forEach(r=>{
    const terms=r.dataset.tags.split(a.dataset.id==='food'?' ':'|');
    r.hidden=term!=='All'&&!terms.includes(term);
    if(!r.hidden)count++;
  });
  a.querySelectorAll('.list').forEach(list=>{
    list.hidden=!list.querySelector('.listing:not([hidden])');
    if(list.previousElementSibling.matches('.sub'))list.previousElementSibling.hidden=list.hidden;
  });
  a.querySelector('.status').textContent=count+(count===1?' result':' results');
 }
 buttons.forEach(b=>b.addEventListener('click',()=>filter(b)));
 filter(buttons[0]);
});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();})();

(function(){
const target=document.querySelector('#laundry-cost-boulder-creek .explain, [data-laundry-calculator]');
if(!target||target.querySelector('.laundry-calc'))return;
const box=document.createElement('div');
box.className='laundry-calc';
box.innerHTML='<b>Estimate one wash and dry</b><p>For a 45-pound dryer at The Mat. Split a larger load and count the total time across dryers.</p><div class="fields"><label>Washer<select aria-label="Washer size"><option value="700">20 lb · $7</option><option value="1200">40 lb · $12</option><option value="1600">60 lb · $16</option><option value="1900">80 lb · $19</option></select></label><label>Dryer minutes<input type="number" min="0" max="999" value="32" step="1"></label><label>QR scans<input type="number" min="0" max="99" value="0" step="1"></label></div><output aria-live="polite"></output><small>Use zero scans for the app or kiosk. Each dryer starts a new four-minute block. For two dryers, round each time up before adding.</small>';
target.appendChild(box);
const [size,minutes,scans]=box.querySelectorAll('select,input'),result=box.querySelector('output');
const money=n=>'$'+(n/100).toFixed(2);
function update(){
 if([minutes,scans].some(x=>!x.value||!x.validity.valid)){result.textContent='Enter whole numbers from 0 to 999 minutes and 0 to 99 scans.';return;}
 const w=Number(size.value),d=Math.ceil(Number(minutes.value)/4)*25,q=Number(scans.value)*25;
 result.textContent=money(w+d+q)+' total · '+money(d)+' drying · '+money(q)+' QR fees';
}
box.addEventListener('input',update);box.addEventListener('change',update);update();
})();

if(document.querySelector("#holiday-dining"))(function(){function reveal(){if(location.hash==='#holiday-dining'){const el=document.querySelector('#holiday-dining')?.closest('details.seasonal');if(!el)return;el.open=true;el.scrollIntoView()}}window.addEventListener('hashchange',reveal);reveal()})();
})();
