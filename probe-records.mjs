// Official-records probe, round 2 (read-only).
// Round 1 confirmed Parliament (bills, votes) and the Canada Gazette; those are
// now built into ingest.mjs. This round works out how to read the two sources
// that have no ready-made feed: the orders-in-council registry and the
// Parliamentary Budget Officer. It writes nothing, changes nothing and uses no
// API credit.

const UA = "Mozilla/5.0 (compatible; DossierBot/1.0; +https://thedossier.ca)";
const cut = (s, n) => { s = String(s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
const text = (h) => String(h).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

async function get(url, opts = {}) {
  const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(30000), ...opts, headers: { "User-Agent": UA, Accept: "*/*", ...(opts.headers || {}) } });
  return { status: res.status, ct: res.headers.get("content-type") || "?", url: res.url, cookie: res.headers.get("set-cookie") || "", body: await res.text() };
}
function show(r, label) {
  console.log(`\n${label}\n  HTTP ${r.status} · ${r.ct} · ${(r.body.length / 1024).toFixed(0)} KB${r.url ? ` · ${r.url}` : ""}`);
}

/* ---------------- ORDERS IN COUNCIL ---------------- */
console.log("=== ORDERS IN COUNCIL ===");
const OIC = "https://orders-in-council.canada.ca/index.php?lang=en";
let cookie = "", form = null;
try {
  const r = await get(OIC);
  show(r, `GET ${OIC}`);
  cookie = (r.cookie.match(/[^;,\s]+=[^;,\s]+/g) || []).filter((c) => !/^(path|expires|domain|max-age|samesite)=/i.test(c)).join("; ");
  console.log(`  cookies: ${cookie || "(none)"}`);
  for (const m of r.body.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    if (!/pcNumber/.test(m[2])) continue;
    const attrs = m[1].replace(/\s+/g, " ").trim();
    const fields = [];
    for (const f of m[2].matchAll(/<(input|select|textarea|button)\b([^>]*)>/gi)) {
      const a = f[2];
      const name = (a.match(/name="([^"]*)"/i) || [])[1];
      if (!name) continue;
      const type = (a.match(/type="([^"]*)"/i) || [])[1] || f[1].toLowerCase();
      const value = (a.match(/value="([^"]*)"/i) || [])[1] || "";
      fields.push({ name, type, value });
    }
    for (const s of m[2].matchAll(/<select\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/gi)) {
      const opts = [...s[2].matchAll(/<option\b[^>]*value="([^"]*)"[^>]*>([\s\S]*?)<\/option>/gi)].map((o) => `${o[1]}=${cut(text(o[2]), 30)}`);
      const f = fields.find((x) => x.name === s[1]);
      if (f) { f.options = opts.slice(0, 8).join(" | ") + (opts.length > 8 ? ` | …(${opts.length} options)` : ""); f.value = (s[2].match(/<option\b[^>]*selected[^>]*value="([^"]*)"/i) || s[2].match(/<option\b[^>]*value="([^"]*)"/i) || [])[1] || ""; }
    }
    form = { attrs, fields };
    console.log(`  SEARCH FORM ${attrs}`);
    for (const f of fields) console.log(`    - ${f.name} [${f.type}] default="${cut(f.value, 40)}"${f.options ? `  options: ${f.options}` : ""}`);
  }
} catch (e) { console.log(`  FAILED — ${e.message}`); }

function describeResults(body) {
  const t = text(body);
  const pcs = [...new Set(t.match(/\b20\d{2}-\d{3,4}\b/g) || [])];
  console.log(`  P.C.-style numbers found: ${pcs.length}${pcs.length ? ` (e.g. ${pcs.slice(0, 6).join(", ")})` : ""}`);
  const links = [...new Set([...body.matchAll(/href="([^"]+)"/gi)].map((m) => m[1].replace(/&amp;/g, "&")).filter((h) => /attach|pcNumber|details|view|\.pdf/i.test(h)))];
  console.log(`  result-like links: ${links.length}${links.length ? ` (e.g. ${links.slice(0, 4).join("  |  ")})` : ""}`);
  const i = t.search(/\b20\d{2}-\d{3,4}\b/);
  if (i >= 0) console.log(`  text around first result: ${cut(t.slice(Math.max(0, i - 200), i + 900), 1100)}`);
  else console.log(`  page text starts: ${cut(t.slice(0, 600), 600)}`);
  const pages = t.match(/(\d+)\s*(results?|résultats?|records?|of\s+\d+)/i);
  if (pages) console.log(`  count hint: "${pages[0]}"`);
}

if (form) {
  const base = Object.fromEntries(form.fields.filter((f) => !["submit", "button", "reset", "checkbox", "radio"].includes(f.type)).map((f) => [f.name, f.value]));
  const submitVal = (form.fields.find((f) => f.name === "searchList") || {}).value || "Search";
  delete base.clear;
  const action = (form.attrs.match(/action="([^"]*)"/i) || [])[1];
  const target = action ? new URL(action, OIC).href : OIC;
  const variants = [
    ["ISO dates", { fromDate: "2026-09-01", toDate: "2026-10-19" }],
    ["ISO dates + search button", { fromDate: "2026-09-01", toDate: "2026-10-19", searchList: submitVal }],
    ["slash dates + search button", { fromDate: "2026/09/01", toDate: "2026/10/19", searchList: submitVal }],
    ["P.C. number only + search button", { pcNumber: "2025-0300", searchList: submitVal }]
  ];
  for (const [label, over] of variants) {
    try {
      const body = new URLSearchParams({ ...base, ...over, leaveBlank: "" }).toString();
      const r = await get(target, { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: OIC, ...(cookie ? { Cookie: cookie } : {}) } });
      show(r, `POST ${target}  [${label}]  body: ${cut(body, 300)}`);
      describeResults(r.body);
    } catch (e) { console.log(`\nPOST [${label}] FAILED — ${e.message}`); }
  }
}
for (const u of [
  "https://orders-in-council.canada.ca/results.php?lang=en&fromDate=2026-09-01&toDate=2026-10-19",
  "https://orders-in-council.canada.ca/attachment.php?attach=47000&lang=en"
]) {
  try { const r = await get(u, cookie ? { headers: { Cookie: cookie } } : {}); show(r, `GET ${u}`); describeResults(r.body); }
  catch (e) { console.log(`\nGET ${u} FAILED — ${e.message}`); }
}

/* ---------------- PARLIAMENTARY BUDGET OFFICER ---------------- */
console.log("\n=== PARLIAMENTARY BUDGET OFFICER ===");
let apiRoot = "https://rest-393962616e6b.pbo-dpb.ca/";
try {
  const r = await get("https://www.pbo-dpb.ca/en/publications");
  show(r, "GET https://www.pbo-dpb.ca/en/publications");
  apiRoot = (r.body.match(/data-apiroot="([^"]+)"/) || [])[1] || apiRoot;
  console.log(`  apiroot: ${apiRoot}`);
  const scripts = [...new Set([...r.body.matchAll(/<script\b[^>]*src="([^"]+\.js)"/gi), ...r.body.matchAll(/<link\b[^>]*href="([^"]+\.js)"/gi)].map((m) => new URL(m[1], "https://www.pbo-dpb.ca/").href))];
  console.log(`  scripts: ${scripts.length}`);
  const found = new Set();
  for (const s of scripts.slice(0, 12)) {
    try {
      const js = (await get(s)).body;
      for (const m of js.matchAll(/["'`]([^"'`\s]{0,80}(publication|report|search|feed|rss)[^"'`\s]{0,80})["'`]/gi)) {
        if (/\.(css|png|svg|woff)/i.test(m[1]) || m[1].length < 4) continue;
        found.add(m[1]);
      }
      for (const m of js.matchAll(/apiroot[\s\S]{0,160}/gi)) found.add("…" + cut(m[0], 160));
    } catch {}
  }
  console.log(`  strings in the site's code mentioning publications/reports/search/feed (up to 40):`);
  [...found].slice(0, 40).forEach((f) => console.log(`    ${cut(f, 200)}`));
} catch (e) { console.log(`  FAILED — ${e.message}`); }
for (const path of ["", "publications", "api/publications", "v1/publications", "en/publications", "publications?lang=en", "api/v1/publications", "search"]) {
  const u = new URL(path, apiRoot).href;
  try {
    const r = await get(u, { headers: { Accept: "application/json" } });
    show(r, `GET ${u}`);
    console.log(`  starts with: ${cut(r.body, 500)}`);
  } catch (e) { console.log(`\nGET ${u} FAILED — ${e.message}`); }
}
for (const u of ["https://www.pbo-dpb.ca/en/feed", "https://www.pbo-dpb.ca/feed.xml", "https://www.pbo-dpb.ca/sitemap.xml", "https://www.pbo-dpb.ca/en/publications.rss"]) {
  try { const r = await get(u); show(r, `GET ${u}`); console.log(`  starts with: ${cut(r.body, 300)}`); }
  catch (e) { console.log(`\nGET ${u} FAILED — ${e.message}`); }
}

console.log("\nProbe complete.");
