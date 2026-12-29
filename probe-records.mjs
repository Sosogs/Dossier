// Official-records probe, round 3 (read-only).
// Round 2 found the Parliamentary Budget Officer's publication data
// (rest-393962616e6b.pbo-dpb.ca/publications) and saw the orders-in-council
// registry refuse every connection. This round works out how the PBO list pages
// back through older reports and how each report's public page is addressed,
// and records exactly why the registry refused. It writes nothing, changes
// nothing and uses no API credit.

import { lookup } from "node:dns/promises";

const UA = "Mozilla/5.0 (compatible; DossierBot/1.0; +https://thedossier.ca)";
const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const cut = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
const why = (e) => { const c = e && e.cause; return cut([e && e.message, c && (c.code || c.name), c && c.message].filter(Boolean).join(" · "), 300); };

async function get(url, opts = {}) {
  const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(opts.timeout || 30000),
    headers: { "User-Agent": opts.ua || UA, Accept: opts.accept || "*/*" } });
  return { status: res.status, ct: res.headers.get("content-type") || "?", url: res.url, body: await res.text() };
}
async function tryGet(label, url, opts) {
  try {
    const r = await get(url, opts);
    console.log(`\n${label}\n  GET ${url}\n  HTTP ${r.status} · ${r.ct} · ${(r.body.length / 1024).toFixed(0)} KB${r.url !== url ? ` · now at ${r.url}` : ""}`);
    return r;
  } catch (e) {
    console.log(`\n${label}\n  GET ${url}\n  FAILED — ${why(e)}`);
    return null;
  }
}
const pageTitle = (html) => cut((String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "(no title)", 120);

/* ---------------- PARLIAMENTARY BUDGET OFFICER ---------------- */
console.log("=== PARLIAMENTARY BUDGET OFFICER ===");
const API = "https://rest-393962616e6b.pbo-dpb.ca/";
let first = null;
const r1 = await tryGet("1. Publication list, page 1", `${API}publications`, { accept: "application/json" });
if (r1 && r1.status === 200) {
  let j = null;
  try { j = JSON.parse(r1.body); } catch (e) { console.log(`  not JSON — ${why(e)}`); }
  if (j) {
    const data = Array.isArray(j) ? j : Array.isArray(j.data) ? j.data : [];
    console.log(`  top-level keys: ${Array.isArray(j) ? "(a plain list)" : Object.keys(j).join(", ")}`);
    for (const k of Object.keys(Array.isArray(j) ? {} : j)) if (k !== "data") console.log(`  ${k}: ${cut(JSON.stringify(j[k]), 600)}`);
    console.log(`  records on this page: ${data.length}`);
    if (data.length) {
      first = data[0];
      console.log(`  fields in a record: ${Object.keys(first).join(", ")}`);
      if (first.metadata && typeof first.metadata === "object") console.log(`  fields in metadata: ${Object.keys(first.metadata).join(", ")}`);
      console.log(`  first record, in full (cut at 2500 characters):\n    ${cut(JSON.stringify(first), 2500)}`);
      const dates = data.map((d) => String(d.release_date || d.is_published || "").slice(0, 10)).filter(Boolean).sort();
      console.log(`  release dates on this page: ${dates[0]} → ${dates.at(-1)}`);
      const prefixes = {};
      for (const d of data) { const p = String(d.id || d.internal_id || "").split("-")[0] || "?"; prefixes[p] = (prefixes[p] || 0) + 1; }
      console.log(`  kinds of publication (by id prefix): ${JSON.stringify(prefixes)}`);
      console.log("  first 12 on this page:");
      for (const d of data.slice(0, 12)) console.log(`    ${String(d.release_date || "").slice(0, 10)}  ${d.id}  ${cut(d.title_en, 90)}`);
      // Anything in the record that looks like a web address or a slug.
      const links = [];
      const walk = (o, path) => {
        if (o && typeof o === "object") { for (const [k, v] of Object.entries(o)) walk(v, path ? `${path}.${k}` : k); return; }
        if (typeof o === "string" && (/^https?:\/\//.test(o) || /slug|url|link|path|permalink/i.test(path))) links.push(`${path} = ${cut(o, 160)}`);
      };
      walk(first, "");
      console.log(`  web addresses or slugs inside the first record:${links.length ? "\n    " + links.slice(0, 25).join("\n    ") : " none"}`);
    }
  }
}

console.log("\n2. Paging back through older publications");
for (const q of ["page=2", "page=5", "page=10", "page=30", "per_page=100", "page=2&per_page=100", "limit=100", "after=2025-03-01"]) {
  const r = await tryGet(`  ?${q}`, `${API}publications?${q}`, { accept: "application/json" });
  if (r && r.status === 200) {
    try {
      const j = JSON.parse(r.body); const data = Array.isArray(j) ? j : j.data || [];
      const dates = data.map((d) => String(d.release_date || "").slice(0, 10)).filter(Boolean).sort();
      console.log(`  records: ${data.length} · dates ${dates[0] || "-"} → ${dates.at(-1) || "-"} · first id ${data[0] && data[0].id}`);
    } catch { console.log("  not JSON"); }
  }
}

console.log("\n3. The home page feed the site itself uses");
for (const path of ["feed/publications?page=1", "feed/publications,blogs,research-tools,news-releases?page=1"]) {
  const r = await tryGet(`  ${path}`, `${API}${path}`, { accept: "application/json" });
  if (r && r.status === 200) console.log(`  starts with: ${cut(r.body, 900)}`);
}

console.log("\n4. One publication by its id");
if (first && first.id) {
  for (const path of [`publications/${first.id}`, `publications/${encodeURIComponent(first.id)}?lang=en`]) {
    const r = await tryGet(`  ${path}`, `${API}${path}`, { accept: "application/json" });
    if (r && r.status === 200) console.log(`  starts with: ${cut(r.body, 1500)}`);
  }
}

console.log("\n5. Where each report's public page lives (the site answers 404 for pages that don't exist)");
if (first && first.id) {
  const id = first.id;
  const slugEn = String(first.title_en || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const candidates = [
    `https://www.pbo-dpb.ca/en/publications/${id}`,
    `https://www.pbo-dpb.ca/en/publications/${id}--${slugEn}`,
    `https://www.pbo-dpb.ca/en/publications/${id.toLowerCase()}`,
    `https://www.pbo-dpb.ca/fr/publications/${id}`,
    `https://www.pbo-dpb.ca/en/publication/${id}`,
    `https://www.pbo-dpb.ca/en/reports/${id}`
  ];
  for (const u of candidates) {
    const r = await tryGet("  candidate", u, { accept: "text/html" });
    if (r) console.log(`  page title: ${pageTitle(r.body)}`);
  }
}

/* ---------------- ORDERS IN COUNCIL ---------------- */
console.log("\n=== ORDERS IN COUNCIL (why did it refuse?) ===");
const host = "orders-in-council.canada.ca";
try { const a = await lookup(host, { all: true }); console.log(`  name lookup: ${a.map((x) => x.address).join(", ")}`); }
catch (e) { console.log(`  name lookup FAILED — ${why(e)}`); }
await tryGet("  as Dossier", `https://${host}/index.php?lang=en`, { timeout: 20000 });
await tryGet("  as an ordinary browser", `https://${host}/index.php?lang=en`, { ua: BROWSER_UA, accept: "text/html", timeout: 20000 });
await tryGet("  plain http", `http://${host}/index.php?lang=en`, { timeout: 20000 });
await tryGet("  another Government of Canada site, for comparison", "https://www.canada.ca/en.html", { timeout: 20000 });

console.log("\nProbe complete.");
