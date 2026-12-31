// ingest.mjs — DOSSIER ingestion pipeline
// Pulls federal RSS/Atom feeds -> dedupes -> normalizes -> (optional) plain-language
// enrichment via Anthropic -> merges manual custom posts -> writes data.json.
//
// Run:
//   node ingest.mjs                 # pull live feeds; enrich if ANTHROPIC_API_KEY is set
//   node ingest.mjs --no-ai         # pull live feeds; skip AI (keyword categorizer only)
//   node ingest.mjs --test --no-ai  # offline self-test using an embedded sample feed
//
// Requires: Node 20+ (global fetch) and `npm install rss-parser`.

import Parser from "rss-parser";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import crypto from "node:crypto";

/* ----------------------------------------------------------------------------
 * 1. TAXONOMY — read from the shared categories.json file.
 *    To add/remove a category or type: edit categories.json. No code change.
 *    The website reads the same file, so both stay in sync.
 * --------------------------------------------------------------------------*/
const DEFAULT_CATEGORIES = [
  "Foreign affairs", "National defence", "Culture & heritage", "Economy",
  "Intergovernmental affairs", "Healthcare", "Education", "Sustainable development",
  "Infrastructure", "Housing", "Natural resources", "Wildlife", "Animal welfare",
  "Transportation", "Indigenous services", "Justice", "Finance",
  "Innovation, science & industry", "Public safety"
];
const DEFAULT_TYPES = [
  "Bill", "Regulation", "Order in council", "Spending", "Appointment",
  "International agreement", "Commons vote", "Report", "Announcement"
];
function labelOf(x) { return typeof x === "string" ? x : (x && x.en) || ""; }
function loadTaxonomy() {
  try {
    const c = JSON.parse(readFileSync("categories.json", "utf8"));
    const cats = Array.isArray(c.categories) && c.categories.length ? c.categories.map(labelOf).filter(Boolean) : DEFAULT_CATEGORIES;
    const typs = Array.isArray(c.types) && c.types.length ? c.types.map(labelOf).filter(Boolean) : DEFAULT_TYPES;
    const defs = {};
    for (const x of (Array.isArray(c.categories) ? c.categories : [])) if (x && x.en && x.def && x.def.en) defs[x.en] = x.def.en;
    return { categories: cats, types: typs, defs };
  } catch {
    return { categories: DEFAULT_CATEGORIES, types: DEFAULT_TYPES, defs: {} };
  }
}
const { categories: CATEGORIES, types: TYPES, defs: CATEGORY_DEFS } = loadTaxonomy();
// The same definitions readers see in the Categories panel, given to the AI when it files entries.
const CATEGORY_GUIDE = CATEGORIES.map((c) => `- ${c}${CATEGORY_DEFS[c] ? ": " + CATEGORY_DEFS[c] : ""}`).join("\n");
// Raise CAT_VERSION when categories or their definitions change: every visible official entry is then re-filed once.
const CAT_VERSION = 2;

/* ----------------------------------------------------------------------------
 * 2. SOURCES — each feed declares where it goes in the schema.
 *    kind:'official' -> gets a plain-language summary (we may rewrite it)
 *    kind:'news'     -> stored as headline + SHORT excerpt + link only
 *                       (safe-aggregator posture; never the full article)
 *    Get each department's exact feed URL from its `/news/rss` page. The IRCC
 *    feed below is a verified working example of the api.io.canada.ca pattern;
 *    swap the `dept=` code to point at other departments.
 * --------------------------------------------------------------------------*/
const GC = (dept, lang = "en") =>
  `https://api.io.canada.ca/io-server/gc/news/${lang}/v2?dept=${dept}&sort=publishedDate&orderBy=desc&pick=50&format=atom`;

// All-of-government newsroom (no dept filter) — the whole official record in one
// feed. Also supports publishedDate>=YYYY-MM-DD for the future mandate backfill.
const GC_ALL = (lang = "en") =>
  `https://api.io.canada.ca/io-server/gc/news/${lang}/v2?sort=publishedDate&orderBy=desc&pick=100&format=atom`;

// Google News feed builder — reliable from anywhere; links out to the source.
const GNEWS = (query, lang = "en") =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${lang}-CA&gl=CA&ceid=CA:${lang}`;

// Confirmed-working departments (same dept code for both languages; only the
// /en|fr/ path changes). Each generates an English feed and a French feed.
const DEPTS = [
  { code: "departmentofcitizenshipandimmigration", en: "Immigration, Refugees and Citizenship Canada", fr: "Immigration, Réfugiés et Citoyenneté Canada", type: "Announcement" },
  { code: "publicsafetycanada",       en: "Public Safety Canada",                                 fr: "Sécurité publique Canada",                                 type: "Announcement" },
  { code: "naturalresourcescanada",   en: "Natural Resources Canada",                             fr: "Ressources naturelles Canada",                             type: "Announcement" },
  { code: "departmentofindustry",     en: "Innovation, Science and Economic Development Canada",  fr: "Innovation, Sciences et Développement économique Canada",  type: "Spending" },
  { code: "indigenousservicescanada", en: "Indigenous Services Canada",                           fr: "Services aux Autochtones Canada",                          type: "Announcement" }
];

const FEEDS = [
  // ===== OFFICIAL RECORD — the spine (English + French) =====
  { src: "Government of Canada",   url: GC_ALL("en"), kind: "official", type: "Announcement", lang: "en" },
  { src: "Gouvernement du Canada", url: GC_ALL("fr"), kind: "official", type: "Announcement", lang: "fr" },
  // The Prime Minister's Office publishes on pm.gc.ca, not Canada.ca, so the
  // government-wide feed above never carries its releases, statements and readouts.
  { src: "Prime Minister of Canada",   url: "https://pm.gc.ca/en/news.rss",      kind: "official", type: "Announcement", lang: "en" },
  { src: "Premier ministre du Canada", url: "https://pm.gc.ca/fr/nouvelles.rss", kind: "official", type: "Announcement", lang: "fr" },
  ...DEPTS.flatMap((d) => [
    { src: d.en, url: GC(d.code, "en"), kind: "official", type: d.type, lang: "en" },
    { src: d.fr, url: GC(d.code, "fr"), kind: "official", type: d.type, lang: "fr" }
  ]),

  // Nine mis-coded departments (Finance, Defence, Global Affairs, Health, Justice,
  // Environment, Transport, ESDC, Housing) are still covered by the all-government
  // feed above; add dedicated feeds here once each correct dept code is confirmed.

  // ===== NEWS — thin secondary layer (headline + short excerpt + link) =====
  { src: "Canadian politics (via Google News)",      url: GNEWS("Carney government Canada federal", "en"), kind: "news", type: "Announcement", lang: "en" },
  { src: "Politique canadienne (via Google News)",   url: GNEWS("gouvernement Carney Canada fédéral", "fr"), kind: "news", type: "Announcement", lang: "fr" }
];

/* ----------------------------------------------------------------------------
 * 3. SETTINGS
 * --------------------------------------------------------------------------*/
const ARCHIVE_FILE = "data.json";    // full record (unchanged role) — site fetches on demand
const OUT_FILE = "recent.json";      // small additive slice — the site loads this instantly
const RECENT_N = 800;                // how many newest items go in the fast-loading file
const CUSTOM_FILE = "custom-posts.json";   // your hand-written entries (see README)
const MAX_ITEMS = 60000;                   // safety ceiling only — the record must never be trimmed
const SIZE_ALERT_MB = 20;                  // Cloudflare Pages refuses files over 25 MiB; warn well before
const NEWS_EXCERPT_CHARS = 220;            // keep news excerpts short by design
const OFFICIAL_SUMMARY_CHARS = 420;
const MODEL = process.env.MODEL || "claude-sonnet-5-5";                // summaries and the first action check (careful judgment over lowest cost; about $5 a month at Dossier's volume)
const REVIEW_MODEL = process.env.REVIEW_MODEL || "claude-sonnet-5-5";  // the second look at entries flagged as not actions (more careful)
const NO_AI = process.argv.includes("--no-ai");
const TEST = process.argv.includes("--test");
const USE_AI = !NO_AI && !!process.env.ANTHROPIC_API_KEY;

const parser = new Parser({
  timeout: 20000,
  headers: {
    "User-Agent": "Mozilla/5.0 (compatible; DossierBot/1.0; +https://thedossier.ca)",
    "Accept": "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5"
  }
});

/* ----------------------------------------------------------------------------
 * 4. HELPERS
 * --------------------------------------------------------------------------*/
const hashId = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);
const stripHtml = (s) => (s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const truncate = (s, n) => {
  s = stripHtml(s);
  return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s;
};
const toDate = (item) =>
  (item.isoDate || item.pubDate || new Date().toISOString()).slice(0, 10);

// keyword fallback so categorization works even with AI off
const KEYWORDS = {
  "Healthcare": ["health", "hospital", "doctor", "vaccine", "medic", "patient", "drug"],
  "Housing": ["housing", "rental", "homeless", "mortgage", "tenant", "home build"],
  "Foreign affairs": ["foreign", "diplomat", "embassy", "international", "treaty", "sanction"],
  "National defence": ["defence", "defense", "military", "armed forces", "navy", "nato"],
  "Finance": ["budget", "tax", "fiscal", "deficit", "revenue", "treasury"],
  "Economy": ["economy", "trade", "tariff", "employment", "inflation", "gdp", "business"],
  "Justice": ["justice", "court", "criminal", "judge", "law", "sentencing"],
  "Public safety": ["police", "border", "security", "fraud", "emergency", "crime"],
  "Transportation": ["transit", "airline", "rail", "road", "passenger", "aviation", "transport"],
  "Sustainable development": ["climate", "emission", "carbon", "environment", "green", "pollution"],
  "Natural resources": ["mining", "oil", "gas", "energy", "mineral", "forestry", "pipeline"],
  "Indigenous services": ["indigenous", "first nation", "métis", "metis", "inuit", "reconciliation"],
  "Innovation, science & industry": ["innovation", "science", "research", "ai", "semiconductor", "tech", "patent"],
  "Education": ["student", "school", "university", "tuition", "education", "scholarship"],
  "Infrastructure": ["infrastructure", "bridge", "construction", "broadband", "water system"],
  "Culture & heritage": ["culture", "heritage", "arts", "broadcaster", "museum", "language"],
  "Wildlife": ["wildlife", "species", "habitat", "fisheries", "conservation"],
  "Animal welfare": ["animal", "livestock", "cruelty", "humane"],
  "Intergovernmental affairs": ["provinces", "premier", "first ministers", "federal-provincial"],
  "Immigration & citizenship": ["immigra", "refugee", "asylum", "citizenship", "permanent resident", "temporary resident", "work permit", "study permit", "visa", "newcomer"],
  "Agriculture & agri-food": ["agricultur", "farmer", "agri-food", "agrifood", "canola", "dairy", "crop", "food inspection"]
};
function guessCategory(text) {
  const t = (text || "").toLowerCase();
  let best = "Economy", score = 0;
  for (const [cat, words] of Object.entries(KEYWORDS)) {
    const n = words.reduce((a, w) => a + (t.includes(w) ? 1 : 0), 0);
    if (n > score) { score = n; best = cat; }
  }
  return best;
}
const matchCategory = (v) =>
  CATEGORIES.find((c) => c.toLowerCase() === String(v || "").toLowerCase()) || null;
const matchType = (v) =>
  TYPES.find((t) => t.toLowerCase() === String(v || "").toLowerCase()) || null;

/* ----------------------------------------------------------------------------
 * 4b. WHAT COUNTS AS AN ACTION — the published test (see "The record" panel).
 *     Entries that fail it are kept in data.json with scope:"out" but hidden
 *     from the site and left out of the action count. Bills and regulations
 *     always count. Change the wording here and on the site together.
 * --------------------------------------------------------------------------*/
const ACTION_TEST = `An ACTION is something the Government of Canada decides, changes, funds, enacts, appoints, negotiates or launches, or a formal government position on an event or issue (this includes statements on international events, sanctions, and joint statements with other countries).
It is NOT an action if that is all the item does:
- observance: holiday or religious greetings, heritage months, awareness or commemorative days, anniversaries, celebrations;
- ceremony: condolences, tributes, memorials, state funerals, illuminations of landmarks, ceremonies;
- advisory: notice of an upcoming announcement, visit, trip, event or media availability (a notice that funding or a measure WILL BE announced at an event is an advisory, even if it names the funding);
- courtesy: readout of a meeting or call that records no decision, agreement or commitment;
- attendance: attending or speaking at an event, or a visit, without announcing anything new;
- operational: routine operational notices, such as incidents, seizures or deaths in federal prisons, individual court or enforcement cases, service reminders and travel tips, festival screenings and appearances;
- information: annual reports, studies, surveys and statistics that describe rather than decide (new guidelines, plans or strategies ARE actions).
If an item marks an occasion AND announces funding, a decision, an agreement or a commitment, it IS an action. When unsure, treat it as an action.`;
// Reads the JSON the model returns even if it adds text around it or wraps it in a code block.
function parseModelJson(text, open = "[") {
  const close = open === "[" ? "]" : "}";
  const t = String(text || "").replace(/```json|```/g, "");
  const a = t.indexOf(open), b = t.lastIndexOf(close);
  if (a < 0 || b <= a) throw new Error("no JSON found in the reply");
  return JSON.parse(t.slice(a, b + 1));
}
const OUT_REASONS = ["observance", "ceremony", "advisory", "courtesy", "attendance", "operational", "information"];
// Raise SCOPE_VERSION whenever ACTION_TEST changes: every entry is then re-checked once on the next run.
const SCOPE_VERSION = 2;
const alwaysAction = (rec) => rec.record === "bill" || rec.record === "regulation";
const needsScope = (rec) => rec.kind === "official" && (!rec.scope || (rec.scopeV || 1) < SCOPE_VERSION);
function applyScope(rec, isAction, reason) {
  rec.scopeV = SCOPE_VERSION;
  if (alwaysAction(rec) || isAction !== false) { rec.scope = "action"; delete rec.outWhy; return; }
  rec.scope = "out";
  rec.outWhy = OUT_REASONS.includes(String(reason)) ? String(reason) : "other";
}

// One call judges up to SCOPE_BATCH existing entries against the test.
const SCOPE_BATCH = 20;
async function classifyBatch(recs) {
  const list = recs.map((r, k) => `${k + 1}. ${oneLine(r.title)} — ${oneLine(r.sum || "").slice(0, 300)}`).join("\n");
  const prompt = `You sort entries in a non-partisan record of Canadian federal government actions.
${ACTION_TEST}

For each numbered entry below (some are in French), decide whether it is an action.
Return ONLY a JSON array, no markdown, one object per entry, in order:
[{"n": 1, "action": true, "reason": ""}, ...]
"reason" is "" for actions, otherwise exactly one of: ${OUT_REASONS.join(", ")}.

Entries:
${list}`;
  // Paced for the API's per-minute limits: on "slow down" (429) or "overloaded" (529), wait and retry.
  let res;
  for (let attempt = 1; ; attempt++) {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 200 + 60 * recs.length, messages: [{ role: "user", content: prompt }] })
    });
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 6) {
      const wait = Math.min(90, Number(res.headers.get("retry-after")) || 10 * attempt);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    break;
  }
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  const arr = parseModelJson(text, "[");
  if (!Array.isArray(arr)) throw new Error("not a list");
  const byN = new Map(arr.map((o) => [Number(o.n), o]));
  let done = 0;
  recs.forEach((r, k) => { const o = byN.get(k + 1); if (o && typeof o.action === "boolean") { applyScope(r, o.action, o.reason); done++; } });
  return done;
}

// Second look: an entry is hidden only if a more careful reviewer (REVIEW_MODEL) agrees
// it is not an action. The reviewer must name the concrete action when it keeps one.
// Raise SECOND_VERSION to have every flagged entry reviewed again on the next run.
const SECOND_VERSION = 2;
const SECOND_BATCH = 10;
async function secondLookBatch(recs) {
  const list = recs.map((r, k) => `${k + 1}. ${oneLine(r.title)} — ${oneLine(r.sum || "").slice(0, 400)}`).join("\n");
  const prompt = `You are the final reviewer for a non-partisan public record of Canadian federal government actions. A first reviewer flagged each entry below as possibly NOT a government action. Decide each one carefully.

The published rule:
${ACTION_TEST}

Count it as an action only when the entry itself reports something the federal government (the Prime Minister, a minister, a department or a federal agency) HAS done or decided: new or extended funding or investment; a new or changed benefit, program or service; an appointment to a federal post or command; an agreement or treaty signed; a strategy, plan, policy, guideline or rule released or changed; a regulatory, licensing or trade-remedy decision; sanctions or tariffs; a settlement; or an official government position on an event or issue.

NOT an action, even when worded like one:
- a notice that something WILL BE announced, presented, highlighted, launched or signed at an upcoming event, even if it names the funding or measure;
- highlighting or showcasing measures already announced (for example budget investments);
- meetings, calls, roundtables, visits, summits, conferences, speeches, committee testimony;
- greetings, observances, anniversaries, congratulations, condolences, ceremonies, openings or groundbreakings of already-funded projects;
- routine operations: lane, bridge or office closures and moves, seasonal openings or closings of services, icebreaking and rescue operations, vessel deliveries, water-level advisories, prison incidents, seizures, individual charges, convictions and fines;
- reports, studies, surveys, statistics, annual reports, and findings of reviews or investigations;
- films, festivals, contests, job postings and public reminders.

Return ONLY a JSON array, no markdown, one object per entry, in order, like:
[{"n": 1, "action": true, "what": "launches Canada Groceries and Essentials Benefit"}, {"n": 2, "action": false, "reason": "advisory"}]
"what" (only when action is true): at most 8 words naming the concrete government action.
"reason" (only when action is false): exactly one of ${OUT_REASONS.join(", ")}.

Entries:
${list}`;
  let res;
  for (let attempt = 1; ; attempt++) {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: REVIEW_MODEL, max_tokens: 300 + 90 * recs.length, messages: [{ role: "user", content: prompt }] })
    });
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 6) {
      const wait = Math.min(90, Number(res.headers.get("retry-after")) || 10 * attempt);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    break;
  }
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  const arr = parseModelJson(text, "[");
  if (!Array.isArray(arr)) throw new Error("not a list");
  const byN = new Map(arr.map((o) => [Number(o.n), o]));
  let done = 0, rescued = 0;
  recs.forEach((r, k) => {
    const o = byN.get(k + 1);
    if (!o || typeof o.action !== "boolean") return;
    r.second = SECOND_VERSION; done++;
    const what = oneLine(o.what || "");
    if (o.action && what) {               // the reviewer found a concrete action: keep it
      r.scope = "action"; r.rescued = true; r.what = what.slice(0, 80); delete r.outWhy; rescued++;
    } else {                              // both reviewers agree it is not an action
      r.scope = "out"; delete r.rescued; delete r.what;
      r.outWhy = OUT_REASONS.includes(String(o.reason)) ? String(o.reason) : (OUT_REASONS.includes(r.outWhy) ? r.outWhy : "other");
    }
  });
  return { done, rescued };
}

// Re-filing: puts existing entries into the right policy area using the published definitions.
const REFILE_BATCH = 20;
async function refileBatch(recs) {
  const list = recs.map((r, k) => `${k + 1}. ${oneLine(r.title)} — ${oneLine(r.sum || "").slice(0, 300)}`).join("\n");
  const prompt = `You file entries in a non-partisan public record of Canadian federal government actions. Put each entry under the single policy area it fits best, using these definitions (some entries are in French):
${CATEGORY_GUIDE}

Return ONLY a JSON array, no markdown, one object per entry, in order: [{"n": 1, "category": "Economy"}, ...]
"category" must be exactly one of the English labels above.

Entries:
${list}`;
  let res;
  for (let attempt = 1; ; attempt++) {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 200 + 40 * recs.length, messages: [{ role: "user", content: prompt }] })
    });
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 6) {
      const wait = Math.min(90, Number(res.headers.get("retry-after")) || 10 * attempt);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    break;
  }
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  const arr = parseModelJson(text, "[");
  if (!Array.isArray(arr)) throw new Error("not a list");
  const byN = new Map(arr.map((o) => [Number(o.n), o]));
  let done = 0, moved = 0;
  recs.forEach((r, k) => {
    const o = byN.get(k + 1);
    if (!o) return;                                   // no answer for this entry: try again next run
    const cat = matchCategory(o.category) || matchCategory(r.cat);
    if (!cat) return;
    if (cat !== r.cat) moved++;
    r.cat = cat; r.catV = CAT_VERSION; done++;        // an unknown label keeps the current area, so it isn't retried forever
  });
  return { done, moved };
}

// Manual corrections: scope-overrides.json lists entries to force in ("keep") or out ("hide"),
// by their link (url) or id. Applied last, so they always win.
async function loadOverrides() {
  const o = await readJson("scope-overrides.json", {});
  const norm = (a) => new Set((Array.isArray(a) ? a : []).map((x) => String(x || "").trim()).filter(Boolean));
  return { keep: norm(o.keep), hide: norm(o.hide) };
}

/* ----------------------------------------------------------------------------
 * 5. PLAIN-LANGUAGE ENRICHMENT (the "desk", server-side)
 *    Same job as the prototype's desk, but here it runs automatically over every
 *    pulled OFFICIAL item, using YOUR key (never exposed to the browser).
 * --------------------------------------------------------------------------*/
async function enrich(rawText, lang = "en") {
  const language = lang === "fr" ? "French" : "English";
  const prompt = `You convert dense Canadian federal government text into a clear, neutral public-facing record entry.
Return ONLY a JSON object, no markdown, with exactly these keys:
"headline": plain-language headline in ${language}, max 12 words, neutral, describing the ACTION (not whether it is good).
"summary": 1-2 plain sentences in ${language} a non-expert understands. Neutral. No opinion, praise, or criticism.
"category": exactly one of these English labels (do not translate), chosen with these definitions:
${CATEGORY_GUIDE}
"type": exactly one of these English labels (do not translate): ${TYPES.join(", ")}.
"is_action": true or false, using this test:
${ACTION_TEST}
"not_action_reason": "" if is_action is true, otherwise exactly one of: ${OUT_REASONS.join(", ")}.

Text:
"""${rawText}"""`;

  // Paced for the API's per-minute limits: on "slow down" (429) or "overloaded" (529), wait and retry.
  let res;
  for (let attempt = 1; ; attempt++) {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 700, messages: [{ role: "user", content: prompt }] })
    });
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 6) {
      const wait = Math.min(90, Number(res.headers.get("retry-after")) || 10 * attempt);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    break;
  }
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  return parseModelJson(text, "{");
}

/* ----------------------------------------------------------------------------
 * 6. NORMALIZE one feed item into the record schema the UI reads
 * --------------------------------------------------------------------------*/
// Common acronyms so a reader searching "IRCC", "RCMP", "CRA" etc. finds the entry.
const SRC_ACRONYMS = {
  "Immigration, Refugees and Citizenship Canada": "IRCC",
  "Department of Finance Canada": "Finance",
  "Department of National Defence": "DND",
  "Global Affairs Canada": "GAC",
  "Health Canada": "HC",
  "Department of Justice Canada": "Justice",
  "Public Safety Canada": "PS",
  "Environment and Climate Change Canada": "ECCC",
  "Natural Resources Canada": "NRCan",
  "Innovation, Science and Economic Development Canada": "ISED",
  "Transport Canada": "TC",
  "Employment and Social Development Canada": "ESDC",
  "Indigenous Services Canada": "ISC",
  "Housing, Infrastructure and Communities Canada": "HICC",
  "Canada Revenue Agency": "CRA",
  "Royal Canadian Mounted Police": "RCMP",
  "Immigration, Réfugiés et Citoyenneté Canada": "IRCC",
  "Sécurité publique Canada": "SP",
  "Ressources naturelles Canada": "RNCan",
  "Innovation, Sciences et Développement économique Canada": "ISDE",
  "Services aux Autochtones Canada": "SAC"
};
function withAcronym(src) {
  const a = SRC_ACRONYMS[src];
  return a && !src.includes(`(${a})`) ? `${src} (${a})` : src;
}

function safeLink(u) {
  const s = String(u || "").trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
}

function normalize(item, feed) {
  const link = safeLink(item.link) || safeLink(item.guid) || "";
  const id = hashId(link || feed.src + (item.title || ""));
  const title = stripHtml(item.title || "Untitled");
  const body = item.contentSnippet || item.content || item.summary || "";
  const base = { id, date: toDate(item), src: withAcronym(feed.src), url: link, type: feed.type, kind: feed.kind, lang: feed.lang || "en" };
  if (feed.kind === "news") {
    base.title = title;
    base.excerpt = truncate(body, NEWS_EXCERPT_CHARS);   // short excerpt only
    base.cat = guessCategory(title + " " + base.excerpt);
  } else {
    base.title = title;
    base.sum = truncate(body, OFFICIAL_SUMMARY_CHARS);
    base.cat = guessCategory(title + " " + base.sum);
  }
  return base;
}

/* ----------------------------------------------------------------------------
 * 7. LOAD existing + custom
 * --------------------------------------------------------------------------*/
async function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; }
}
async function loadCustom() {
  const arr = await readJson(CUSTOM_FILE, []);
  return (Array.isArray(arr) ? arr : []).map((r) => ({
    kind: r.kind || "official",
    type: matchType(r.type) || "Announcement",
    cat: matchCategory(r.cat) || guessCategory(r.title + " " + (r.sum || r.excerpt || "")),
    date: (r.date || new Date().toISOString().slice(0, 10)),
    src: r.src || "Editor",
    url: r.url || "#",
    title: stripHtml(r.title || "Untitled"),
    ...(r.kind === "news" ? { excerpt: truncate(r.excerpt || "", NEWS_EXCERPT_CHARS) } : { sum: r.sum || "" }),
    id: r.id || hashId("custom:" + (r.title || "") + (r.date || ""))
  }));
}

/* ----------------------------------------------------------------------------
 * 7b. THE FORMAL RECORD — Parliament (government bills, House votes) and the
 *     Canada Gazette, Part II (regulations and orders). These come from the
 *     official structured records, not press releases, so each entry's type is
 *     known for certain and is never re-guessed by the AI.
 * --------------------------------------------------------------------------*/
const MANDATE_START = "2025-03-14";
// Parliamentary sessions to read. After a prorogation a new session starts
// (e.g. "45-2"): add it here. The health check emails you when the listed
// session has ended, so this can't be missed.
const PARL_SESSIONS = ["45-1"];
const GAZETTE_RECENT_DAYS = 45;      // regular runs re-check Gazette issues from the last 45 days
const FORMAL_WARNINGS = [];          // surfaced by the health check
const UA = "Mozilla/5.0 (compatible; DossierBot/1.0; +https://thedossier.ca)";

async function getText(url, accept = "*/*") {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: accept }, redirect: "follow", signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}
async function mapLimit(list, limit, fn) {
  const out = new Array(list.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); }
  }));
  return out;
}
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
  mdash: "—", ndash: "–", hellip: "…", laquo: "«", raquo: "»", shy: "", eacute: "é", egrave: "è", ecirc: "ê", euml: "ë",
  agrave: "à", acirc: "â", ccedil: "ç", icirc: "î", iuml: "ï", ocirc: "ô", ugrave: "ù", ucirc: "û", Eacute: "É", Egrave: "È",
  Ecirc: "Ê", Agrave: "À", Acirc: "Â", Ccedil: "Ç", Icirc: "Î", Ocirc: "Ô" };
function decodeEntities(s) {
  const cp = (n) => { try { return String.fromCodePoint(n); } catch { return ""; } };
  return String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => cp(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => cp(+d))
    .replace(/&([a-z]+);/gi, (m, n) => (n in ENT ? ENT[n] : m));
}
const htmlToText = (h) => decodeEntities(String(h || "")
  .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ")
  .replace(/<br\s*\/?>|<\/(p|li|div|h\d|tr|td|th|dt|dd)>/gi, "\n")
  .replace(/<[^>]+>/g, " "))
  .replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
const oneLine = (s) => String(s || "").replace(/\s+/g, " ").trim();
const isoDay = (v) => { const m = String(v || "").match(/^(\d{4}-\d{2}-\d{2})/); return m && m[1] >= "2000-01-02" ? m[1] : null; };
const clip = (s, n) => { s = oneLine(s); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s; };
const longDate = (d, lang) => new Date(d + "T12:00:00Z").toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

/* ---- Parliament: House of Commons recorded votes ----
 * Votes are NOT shown as feed entries: a vote is a decision of the House, not
 * an action of the government. They are kept quietly in votes.json (for the
 * Dossier 2.0 big-picture view) and used to add the tally to bill milestones. */
const VOTES_FILE = "votes.json";
function parseVotesXml(xml) {
  const tag = (blk, t) => decodeEntities(((blk.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || "").trim());
  return [...String(xml).matchAll(/<Vote>([\s\S]*?)<\/Vote>/g)].map((m) => {
    const b = m[1];
    return {
      parl: tag(b, "ParliamentNumber"), sess: tag(b, "SessionNumber"), date: isoDay(tag(b, "DecisionEventDateTime")),
      num: tag(b, "DecisionDivisionNumber"), subject: oneLine(tag(b, "DecisionDivisionSubject")), result: tag(b, "DecisionResultName"),
      yeas: tag(b, "DecisionDivisionNumberOfYeas"), nays: tag(b, "DecisionDivisionNumberOfNays"), paired: tag(b, "DecisionDivisionNumberOfPaired"),
      docType: tag(b, "DecisionDivisionDocumentTypeName"), bill: tag(b, "BillNumberCode")
    };
  });
}
async function collectVotes() {
  const byKey = new Map();
  for (const s of PARL_SESSIONS) {
    for (const lang of ["en", "fr"]) {
      for (const v of parseVotesXml(await getText(`https://www.ourcommons.ca/Members/${lang}/votes/xml?parlSession=${s}`, "application/xml"))) {
        if (!v.num || !v.date) continue;
        const key = `${v.parl}-${v.sess}-${v.num}`;
        const rec = byKey.get(key) || { session: `${v.parl}-${v.sess}`, num: +v.num, date: v.date, bill: v.bill || null,
          yeas: +v.yeas || 0, nays: +v.nays || 0, paired: +v.paired || 0 };
        if (lang === "en") Object.assign(rec, { subjectEn: v.subject, resultEn: v.result, typeEn: v.docType });
        else Object.assign(rec, { subjectFr: v.subject, resultFr: v.result, typeFr: v.docType });
        byKey.set(key, rec);
      }
    }
  }
  return [...byKey.values()].sort((a, b) => b.num - a.num);
}
const votePassed = (v) => /agreed|adopt/i.test(v.resultEn || v.resultFr || "");
const voteFailed = (v) => /negativ|rejet|défait/i.test(v.resultEn || v.resultFr || "");
// The recorded vote behind a bill milestone, if there was one (many bills pass on a voice vote).
function tallyFor(votes, bill, date, kind) {
  const same = votes.filter((v) => v.bill && v.bill.toUpperCase() === bill.toUpperCase() && v.date === date);
  if (kind === "house") return same.find((v) => votePassed(v) && /\b3rd reading|third reading/i.test(v.subjectEn || "")) || null;
  if (kind === "defeated") return same.find((v) => voteFailed(v)) || null;
  return null;
}

/* ---- Parliament: government bills (LEGISinfo) ---- */
const BILL_EVENTS = {
  introduced: {
    en: (n, t) => `Bill ${n} introduced: ${t}`,                         enLine: "was introduced in Parliament (first reading)",
    fr: (n, t) => `Dépôt du projet de loi ${n} : ${t}`,                 frLine: "a été déposé au Parlement (première lecture)" },
  house: {
    en: (n, t, v) => `Bill ${n} passes the House of Commons${v ? ` (${v.yeas}–${v.nays})` : ""}: ${t}`, enLine: "passed third reading in the House of Commons",
    fr: (n, t, v) => `La Chambre des communes adopte le projet de loi ${n}${v ? ` (${v.yeas} contre ${v.nays})` : ""} : ${t}`, frLine: "a été adopté en troisième lecture par la Chambre des communes" },
  senate: {
    en: (n, t) => `Bill ${n} passes the Senate: ${t}`,                  enLine: "passed third reading in the Senate",
    fr: (n, t) => `Le Sénat adopte le projet de loi ${n} : ${t}`,       frLine: "a été adopté en troisième lecture par le Sénat" },
  assent: {
    en: (n, t) => `Bill ${n} receives Royal Assent and becomes law: ${t}`, enLine: "received Royal Assent and became law",
    fr: (n, t) => `Le projet de loi ${n} reçoit la sanction royale et devient loi : ${t}`, frLine: "a reçu la sanction royale et est devenu loi" },
  defeated: {
    en: (n, t, v) => `Bill ${n} defeated${v ? ` (${v.yeas}–${v.nays})` : ""}: ${t}`, enLine: "was defeated",
    fr: (n, t, v) => `Le projet de loi ${n} est rejeté${v ? ` (${v.yeas} contre ${v.nays})` : ""} : ${t}`, frLine: "a été rejeté" },
  withdrawn: {
    en: (n, t) => `Bill ${n} withdrawn: ${t}`,                          enLine: "was withdrawn",
    fr: (n, t) => `Le projet de loi ${n} est retiré : ${t}`,            frLine: "a été retiré" }
};

// LEGISinfo can answer with "IsGovernmentBill"-style field names or with
// "isGovernmentBill"-style ones depending on how it is asked, and may wrap the
// list in an object. Accept every shape so the bills never silently vanish.
function pascalKeys(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return o;
  const out = {};
  for (const [k, v] of Object.entries(o)) out[k.charAt(0).toUpperCase() + k.slice(1)] = v;
  return out;
}
const isYes = (v) => v === true || v === 1 || /^(true|1)$/i.test(String(v ?? "").trim());
// Parliament's own numbering rule (House of Commons Procedure and Practice; Senate
// rules): government bills are C-2 to C-200 in the House and S-2 to S-200 in the
// Senate; C-1 and S-1 are the symbolic pro forma bills. LEGISinfo's
// IsGovernmentBill flag stopped marking any bill (Dec 2026), so the number is the
// primary test, with the flag and the bill-type label as back-ups.
function billKind(b) {
  const m = String(b.NumberCode || "").trim().match(/^([CS])-(\d+)$/i);
  const num = m ? +m[2] : NaN;
  const typeLabel = [b.BillDocumentTypeNameEn, b.BillTypeNameEn].filter(Boolean).join(" ");
  const byNumber = num >= 2 && num <= 200;
  const byFlag = isYes(b.IsGovernmentBill);
  const byType = /\bgovernment\b/i.test(typeLabel);
  const proForma = num === 1 || /pro forma/i.test(String(b.StatusNameEn || ""));
  return { gov: !proForma && (byNumber || byFlag || byType), proForma, byNumber, byFlag, byType };
}

async function pullBills(seen, votes = []) {
  const byId = new Map();
  let received = 0, firstFields = "";
  for (const s of PARL_SESSIONS) {
    // Ask exactly the way the validated probe did ("any format").
    let list = JSON.parse(await getText(`https://www.parl.ca/legisinfo/en/bills/json?parlsession=${s}`, "*/*"));
    if (!Array.isArray(list)) list = Object.values(list || {}).find(Array.isArray) || [];
    received += list.length;
    if (!firstFields && list[0] && typeof list[0] === "object") firstFields = Object.keys(list[0]).slice(0, 6).join(", ");
    for (const raw of list) {
      const b = pascalKeys(raw);
      if (!b || typeof b !== "object") continue;
      b.SessionKey = b.ParliamentNumber && b.SessionNumber ? `${b.ParliamentNumber}-${b.SessionNumber}` : s;
      byId.set(b.Id ?? `${b.SessionKey}-${b.NumberCode}`, b);
    }
  }
  const bills = [...byId.values()];
  if (bills.length && bills.every((b) => b.IsSessionOngoing === false || /^false$/i.test(String(b.IsSessionOngoing)))) {
    FORMAL_WARNINGS.push(`Parliament session ${PARL_SESSIONS.join(", ")} has ended — add the new session to PARL_SESSIONS in ingest.mjs`);
  }
  const out = []; let gov = 0, ended = 0, milestones = 0;
  const signals = { number: 0, flag: 0, type: 0 }; let sampleShown = false;
  for (const b of bills) {
    const kind = billKind(b);
    if (kind.byNumber && !sampleShown) {   // one line showing how LEGISinfo describes a government bill today
      sampleShown = true;
      console.log(`  LEGISinfo sample — ${b.NumberCode}: IsGovernmentBill=${JSON.stringify(b.IsGovernmentBill)}, type="${oneLine(b.BillDocumentTypeNameEn)}", status="${oneLine(b.StatusNameEn)}", first reading=${isoDay(b.PassedHouseFirstReadingDateTime) || isoDay(b.PassedSenateFirstReadingDateTime) || "none"}`);
    }
    if (!kind.gov) continue;
    const n = oneLine(b.NumberCode).toUpperCase();
    if (!n) continue;
    gov++; if (kind.byNumber) signals.number++; if (kind.byFlag) signals.flag++; if (kind.byType) signals.type++;
    const senateBill = /^S-/.test(n) || isYes(b.IsSenateBill);
    const sess = b.SessionKey;
    const status = oneLine(b.StatusNameEn);
    const lastDate = isoDay(b.LatestBillEventDateTime) || isoDay(b.LatestCompletedBillStageDateTime);
    const endKey = /defeat/i.test(status) ? "defeated" : /withdr/i.test(status) ? "withdrawn" : null;
    if (endKey) ended++;
    const events = [
      ["introduced", senateBill ? b.PassedSenateFirstReadingDateTime : b.PassedHouseFirstReadingDateTime],
      ["house", b.PassedHouseThirdReadingDateTime],
      ["senate", b.PassedSenateThirdReadingDateTime],
      ["assent", b.ReceivedRoyalAssentDateTime],
      ...(endKey ? [[endKey, lastDate]] : [])
    ].map(([k, v]) => [k, isoDay(v)]).filter(([, d]) => d && d >= MANDATE_START);
    milestones += events.length;
    for (const lang of ["en", "fr"]) {
      const L = lang === "fr" ? "Fr" : "En";
      const title = clip(oneLine(b[`ShortTitle${L}`]) || oneLine(b[`LongTitle${L}`]), 180);
      const longT = oneLine(b[`LongTitle${L}`]);
      const summary = oneLine(htmlToText(b[`ShortLegislativeSummary${L}`] || ""));
      const sponsor = [oneLine(b.SponsorPersonName), oneLine(b[`SponsorAffiliationTitle${L}`])].filter(Boolean).join(", ");
      const statusL = oneLine(b[`StatusName${L}`]);
      const url = lang === "fr"
        ? `https://www.parl.ca/legisinfo/fr/projet-de-loi/${sess}/${n.toLowerCase()}`
        : `https://www.parl.ca/legisinfo/en/bill/${sess}/${n.toLowerCase()}`;
      for (const [k, d] of events) {
        const id = hashId(`${url}#${k}`);
        if (seen.has(id)) continue;
        seen.add(id);
        const ev = BILL_EVENTS[k];
        const v = tallyFor(votes, n, d, k);
        const tallyLine = v ? (lang === "fr" ? ` Vote par appel nominal : ${v.yeas} pour, ${v.nays} contre.` : ` Recorded vote: ${v.yeas} for, ${v.nays} against.`) : "";
        const statusLine = (k === "defeated" || k === "withdrawn") && statusL ? (lang === "fr" ? ` Statut officiel : ${statusL}.` : ` Official status: ${statusL}.`) : "";
        const raw = lang === "fr"
          ? `Registre parlementaire — projet de loi émanant du gouvernement ${n}, « ${longT} ». Parrain : ${sponsor || "non précisé"}. Événement : le projet de loi ${ev.frLine} le ${longDate(d, "fr")}.${tallyLine}${statusLine} Résumé législatif : ${summary || "non disponible"}`
          : `Parliamentary record — government bill ${n}, "${longT}". Sponsor: ${sponsor || "not listed"}. Event: the bill ${ev.enLine} on ${longDate(d, "en")}.${tallyLine}${statusLine} Legislative summary: ${summary || "not available"}`;
        out.push({
          id, date: d, lang, kind: "official", type: "Bill", fixedType: true, fixedTitle: true, record: "bill", ref: n,
          src: lang === "fr" ? "Parlement du Canada (LEGISinfo)" : "Parliament of Canada (LEGISinfo)", url,
          title: ev[lang](n, title, v),
          sum: clip(summary || longT, OFFICIAL_SUMMARY_CHARS),
          cat: guessCategory(`${title} ${longT} ${summary}`),
          raw: clip(raw, 2400)
        });
      }
    }
  }
  console.log(`  Parliament — bills: ${received} received from LEGISinfo, ${gov} government bills (recognized by number ${signals.number}, flag ${signals.flag}, type label ${signals.type}; ${ended} defeated or withdrawn), ${milestones} milestones on record, ${out.length} new entries`);
  // Data arrived but nothing was recognized: a format change, not an outage. Turn the run red.
  if (received === 0) FORMAL_WARNINGS.push("Parliament's bill list (LEGISinfo) came back empty — check PARL_SESSIONS in ingest.mjs");
  else if (gov === 0) FORMAL_WARNINGS.push(`Parliament sent ${received} bills but none were recognized as government bills — LEGISinfo's format may have changed (first fields: ${firstFields})`);
  else if (milestones === 0) FORMAL_WARNINGS.push(`Parliament sent ${gov} government bills but none had readable dates — LEGISinfo's date fields may have changed`);
  return out;
}

/* ---- Canada Gazette, Part II: regulations and orders ---- */
async function gazetteIssues(lang, since) {
  const feed = await parser.parseURL(`https://www.gazette.gc.ca/rss/p2-${lang === "fr" ? "fra" : "eng"}.xml`);
  const out = [];
  for (const it of feed.items || []) {
    const m = String(it.link || "").match(/\/rp-pr\/p2\/\d{4}\/(\d{4}-\d{2}-\d{2})(?:-[a-z]\d+)?\/html\/index-(?:eng|fra)\.html$/i);
    if (m && m[1] >= since) out.push({ date: m[1], url: it.link });
  }
  return out;
}
function parseGazetteIndex(html, issueUrl, issueDate, lang) {
  const out = []; const done = new Set();
  const re = /<a\b[^>]*href="([^"]*?(sor-dors|si-tr)(\d+)-(?:eng|fra)\.html)"[^>]*>([\s\S]*?)<\/a>/gi;
  const regRe = lang === "fr" ? /\b(DORS|TR)\/(\d{4})-(\d+)/ : /\b(SOR|SI)\/(\d{4})-(\d+)/;
  let m;
  while ((m = re.exec(html))) {
    let url; try { url = new URL(decodeEntities(m[1]), issueUrl).href; } catch { continue; }
    const title = oneLine(htmlToText(m[4]));
    if (done.has(url) || !/[A-Za-zÀ-ÿ]{3}/.test(title)) continue;   // skip page-number or icon links
    done.add(url);
    const isSor = m[2].toLowerCase() === "sor-dors";
    const num = String(+m[3]);
    const after = oneLine(htmlToText(html.slice(re.lastIndex, re.lastIndex + 700)));
    const before = oneLine(htmlToText(html.slice(Math.max(0, m.index - 400), m.index)));
    const regM = (after.match(regRe) || before.match(regRe));
    const year = regM && regM[3] === num ? regM[2] : issueDate.slice(0, 4);
    const dm = after.match(/\b(\d{2})\/(\d{2})\/(\d{2})\b/);
    const regDate = dm && `20${dm[3]}-${dm[2]}-${dm[1]}` <= issueDate ? `20${dm[3]}-${dm[2]}-${dm[1]}` : issueDate;
    const prefix = lang === "fr" ? (isSor ? "DORS" : "TR") : (isSor ? "SOR" : "SI");
    out.push({ url, isSor, regNo: `${prefix}/${year}-${num}`, title, date: regDate });
  }
  return out;
}
async function gazetteDetail(url, lang) {
  const html = await getText(url, "text/html");
  const main = (html.match(/<main\b[\s\S]*?<\/main>/i) || [html])[0];
  const text = htmlToText(main);
  const pc = (text.match(lang === "fr" ? /\bC\.P\.\s*(\d{4}-\d+)/ : /\bP\.C\.\s*(\d{4}-\d+)/) || [])[1] || null;
  const markers = lang === "fr"
    ? [/RÉSUMÉ DE L[’']ÉTUDE D[’']IMPACT DE LA RÉGLEMENTATION/i, /NOTE EXPLICATIVE/i, /\bRésumé\b/]
    : [/REGULATORY IMPACT ANALYSIS STATEMENT/i, /EXPLANATORY NOTE/i, /Executive summary/i];
  let start = -1;
  for (const r of markers) { const i = text.search(r); if (i >= 0) { start = i; break; } }
  const body = oneLine(start >= 0 ? text.slice(start, start + 1800) : text.slice(0, 1400));
  return { pc, body };
}
async function pullGazette(seen, since) {
  const out = []; let issuesSeen = 0;
  const latest = {};
  for (const lang of ["en", "fr"]) {
    const issues = (await gazetteIssues(lang, since)).sort((a, b) => a.date.localeCompare(b.date));
    issuesSeen += issues.length;
    const todo = []; const found = [];
    for (const iss of issues) {
      let html;
      try { html = await getText(iss.url, "text/html"); }
      catch (e) { console.warn(`  Canada Gazette issue ${iss.date} (${lang}): FAILED — ${e.message}`); continue; }
      const listed = parseGazetteIndex(html, iss.url, iss.date, lang);
      found.push(`${iss.date} (${listed.length})`);
      for (const it of listed) {
        const id = hashId(it.url);
        if (seen.has(id) || it.date < MANDATE_START) continue;
        seen.add(id);
        todo.push({ ...it, id });
      }
    }
    let failed = 0;
    const recs = await mapLimit(todo, 4, async (it) => {
      let d = { pc: null, body: "" };
      try { d = await gazetteDetail(it.url, lang); } catch { failed++; }
      const isOic = !it.isSor && !!d.pc;
      const ref = d.pc ? `${it.regNo} · ${lang === "fr" ? "C.P." : "P.C."} ${d.pc}` : it.regNo;
      const raw = lang === "fr"
        ? `Gazette du Canada, Partie II — ${it.regNo}${d.pc ? `, pris par décret C.P. ${d.pc}` : ""}, enregistré le ${longDate(it.date, "fr")}. Titre : ${it.title}. ${d.body}`
        : `Canada Gazette, Part II — ${it.regNo}${d.pc ? `, made by order in council P.C. ${d.pc}` : ""}, registered ${longDate(it.date, "en")}. Title: ${it.title}. ${d.body}`;
      return {
        id: it.id, date: it.date, lang, kind: "official", type: isOic ? "Order in council" : "Regulation", fixedType: true,
        record: "regulation", ref, src: lang === "fr" ? "Gazette du Canada, Partie II" : "Canada Gazette, Part II", url: it.url,
        title: it.title, sum: clip(d.body.replace(/^(REGULATORY IMPACT ANALYSIS STATEMENT|EXPLANATORY NOTE|RÉSUMÉ DE L.ÉTUDE D.IMPACT DE LA RÉGLEMENTATION|NOTE EXPLICATIVE)\s*(\([^)]*\))?\s*/i, ""), 300),
        cat: guessCategory(`${it.title} ${d.body}`), raw: clip(raw, 2400)
      };
    });
    out.push(...recs);
    latest[lang] = found.slice(-3).join(", ") || "none";
    // Issue pages loaded but none listed anything: the page layout changed. Turn the run red.
    if (found.length && found.every((f) => f.endsWith("(0)"))) FORMAL_WARNINGS.push(`Canada Gazette (${lang}): issue pages loaded but no instruments were recognized — the page format may have changed`);
    if (failed) console.warn(`  Canada Gazette (${lang}): ${failed} instrument pages could not be read (summarized from title only)`);
  }
  console.log(`  Canada Gazette, Part II: ${issuesSeen} issues checked, ${out.length} new instruments — latest issues (instruments listed): ${latest.en || "none"}`);
  return out;
}

// Pull all formal-record sources; one source failing never blocks the others.
async function pullFormal(seen, gazetteSince) {
  const fresh = []; let ok = 0, total = 0;
  let votes = [];
  total++;
  try {
    votes = await collectVotes();
    if (!votes.length) FORMAL_WARNINGS.push("House of Commons votes came back empty — the votes page format may have changed");
    await writeFile(VOTES_FILE, JSON.stringify({ generatedAt: new Date().toISOString(),
      note: "House of Commons recorded votes, kept for the Dossier 2.0 big-picture view; not shown as feed entries.", count: votes.length, votes }));
    ok++;
    console.log(`  Parliament — House votes: ${votes.length} recorded votes saved to ${VOTES_FILE} (not shown in the feed)`);
  } catch (e) { console.warn(`  Parliament — votes: FAILED — ${e.message} (bills still load, without tallies)`); }
  for (const [name, fn] of [["Parliament — bills", () => pullBills(seen, votes)], ["Canada Gazette", () => pullGazette(seen, gazetteSince)]]) {
    total++;
    try { fresh.push(...(await fn())); ok++; }
    catch (e) { console.warn(`  ${name}: FAILED — ${e.message}`); }
  }
  return { fresh, ok, total };
}

/* ----------------------------------------------------------------------------
 * 8. MAIN
 * --------------------------------------------------------------------------*/
async function pullFresh(seen) {
  const fresh = [];
  let feedsOk = 0, feedsTotal = 0;
  const sources = TEST
    ? [{ feed: { src: "Sample department", kind: "official", type: "Announcement" }, xml: SAMPLE_FEED }]
    : FEEDS.filter((f) => f.url && !f.url.startsWith("<")).map((feed) => ({ feed }));

  for (const s of sources) {
    feedsTotal++;
    try {
      const parsed = s.xml ? await parser.parseString(s.xml) : await parser.parseURL(s.feed.url);
      const pulled = (parsed.items || []).length;
      if (pulled > 0) feedsOk++;
      let added = 0;
      for (const item of parsed.items || []) {
        const rec = normalize(item, s.feed);
        if (seen.has(rec.id)) continue;
        seen.add(rec.id);
        fresh.push(rec);
        added++;
      }
      console.log(`  ${s.feed.src}: pulled ${pulled}, ${added} new`);
    } catch (e) {
      console.warn(`  ${s.feed.src}: FAILED — ${e.message}`);
    }
  }
  if (!TEST) {
    const since = new Date(Date.now() - GAZETTE_RECENT_DAYS * 864e5).toISOString().slice(0, 10);
    const f = await pullFormal(seen, since);
    fresh.push(...f.fresh); feedsOk += f.ok; feedsTotal += f.total;
  }
  return { fresh, feedsOk, feedsTotal };
}

// Save the full record to archive.json and a small recent slice to data.json.
async function writeOutputs(items) {
  const gen = new Date().toISOString();
  await writeFile(ARCHIVE_FILE, JSON.stringify({ generatedAt: gen, count: items.length, categories: CATEGORIES, types: TYPES, items }));
  const recent = items.filter((i) => i.scope !== "out").slice(0, RECENT_N);  // newest-first; hidden non-actions stay only in data.json
  const tot = { en: { a: 0, s: new Set() }, fr: { a: 0, s: new Set() } };
  for (const it of items) {
    const L = it.lang === "fr" ? "fr" : "en";
    if (it.kind === "official" && it.scope !== "out") tot[L].a++;   // "Actions logged": government actions only, not news or hidden non-actions
    if (it.src) tot[L].s.add(it.src);
  }
  const totals = { en: { actions: tot.en.a, sources: tot.en.s.size }, fr: { actions: tot.fr.a, sources: tot.fr.s.size } };
  await writeFile(OUT_FILE, JSON.stringify({ generatedAt: gen, count: recent.length, totals, categories: CATEGORIES, types: TYPES, items: recent }));
  const { statSync } = await import("node:fs");
  const mb = statSync(ARCHIVE_FILE).size / 1048576;
  return { total: items.length, recent: recent.length, mb };
}

// Read the existing record: the full archive if present, else migrate from data.json.
async function readExisting() {
  const arch = await readJson(ARCHIVE_FILE, null);
  if (arch && Array.isArray(arch.items)) return arch;
  return await readJson(OUT_FILE, { items: [] });
}

async function run() {
  // ---- read-only archive probe: how far back / how much can we pull? ----
  if (process.argv.includes("--probe")) {
    const from = "2025-03-14";
    const probes = [
      { label: "Government of Canada", dept: null },
      { label: "Immigration (IRCC)",   dept: "departmentofcitizenshipandimmigration" }
    ];
    console.log(`ARCHIVE PROBE — asking for everything since ${from} (pick up to 2000, oldest-first)`);
    for (const p of probes) {
      for (const lang of ["en", "fr"]) {
        const url = `https://api.io.canada.ca/io-server/gc/news/${lang}/v2?${p.dept ? `dept=${p.dept}&` : ""}publishedDate>=${from}&sort=publishedDate&orderBy=asc&pick=2000&format=atom`;
        try {
          const parsed = await parser.parseURL(url);
          const items = parsed.items || [];
          const dates = items.map((i) => (i.isoDate || i.pubDate || "").slice(0, 10)).filter(Boolean).sort();
          console.log(`  ${p.label} (${lang}): pulled ${items.length}  |  oldest ${dates[0] || "?"}  newest ${dates[dates.length - 1] || "?"}`);
        } catch (e) {
          console.log(`  ${p.label} (${lang}): FAILED — ${e.message}`);
        }
      }
    }
    console.log("Probe complete. Nothing was written or changed.");
    return;
  }

  // ---- mandate backfill: pull the full official record since a start date ----
  if (process.argv.includes("--backfill")) {
    const from = process.env.BACKFILL_FROM || "2025-03-14";
    console.log(`MANDATE BACKFILL since ${from} (no AI on the pull; plain-language summaries fill in on later refreshes)`);
    const existing = await readExisting();
    const seen = new Set((existing.items || []).map((i) => i.id));
    const fresh = [];
    const ARCH = (dept, lang, cursor) =>
      `https://api.io.canada.ca/io-server/gc/news/${lang}/v2?${dept ? `dept=${dept}&` : ""}publishedDate>=${cursor}&sort=publishedDate&orderBy=asc&pick=2000&format=atom`;

    async function pullArchive(feed) {
      let cursor = from, total = 0, guard = 0;
      while (guard++ < 12) {
        let parsed;
        try { parsed = await parser.parseURL(ARCH(feed.dept, feed.lang, cursor)); }
        catch (e) { console.log(`  ${feed.src} (${feed.lang}): FAILED at ${cursor} — ${e.message}`); break; }
        const items = parsed.items || [];
        let newest = cursor;
        for (const item of items) {
          const d = (item.isoDate || item.pubDate || "").slice(0, 10);
          if (d > newest) newest = d;
          const rec = normalize(item, feed);
          if (seen.has(rec.id)) continue;
          seen.add(rec.id); fresh.push(rec); total++;
        }
        if (items.length < 2000 || newest <= cursor) break;   // reached the end / no progress
        cursor = newest;
      }
      console.log(`  ${feed.src} (${feed.lang}): ${total} archived`);
    }

    for (const lang of ["en", "fr"]) {
      await pullArchive({ dept: null, src: lang === "en" ? "Government of Canada" : "Gouvernement du Canada", kind: "official", type: "Announcement", lang });
      for (const d of DEPTS) await pullArchive({ dept: d.code, src: d[lang], kind: "official", type: d.type, lang });
    }
    const formal = await pullFormal(seen, from);
    fresh.push(...formal.fresh);

    const merged = []; const ids = new Set();
    for (const r of [...fresh, ...(existing.items || [])]) { if (ids.has(r.id)) continue; ids.add(r.id); merged.push(r); }
    merged.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const trimmed = Math.max(0, merged.length - MAX_ITEMS);
  const items = merged.slice(0, MAX_ITEMS);
    for (const it of items) { it.src = withAcronym(it.src); if (!it.lang) it.lang = "en"; }
    const w = await writeOutputs(items);
    console.log(`Wrote ${w.total} items (data.json) + newest ${w.recent} (recent.json) — ${fresh.length} archived this run.`);
    return;
  }

  console.log(`DOSSIER ingest  (AI: ${USE_AI ? "on" : "off"}${TEST ? ", test mode" : ""})`);
  const existing = await readExisting();
  const seen = new Set((existing.items || []).map((i) => i.id));

  const { fresh, feedsOk, feedsTotal } = await pullFresh(seen);

  const AI_MAX = 1000;                  // raised so the archive summaries catch up quickly
  let aiCount = 0, enrichFailures = 0, scopeFailures = 0, refileFailures = 0;
  if (USE_AI) {
    // 1) enrich this run's new official items
    for (const rec of fresh) {
      if (rec.kind !== "official" || rec.ai) continue;   // never rewrite news; keep excerpt + link
      if (aiCount >= AI_MAX) break;
      try {
        const e = await enrich(rec.raw || `${rec.title}\n\n${rec.sum || ""}`, rec.lang);
        if (!rec.fixedTitle) rec.title = e.headline || rec.title;
        rec.sum = e.summary || rec.sum;
        rec.cat = matchCategory(e.category) || rec.cat;
        if (matchCategory(e.category)) rec.catV = CAT_VERSION;
        if (!rec.fixedType) rec.type = matchType(e.type) || rec.type;
        if (typeof e.is_action === "boolean") applyScope(rec, e.is_action, e.not_action_reason);
        rec.ai = true; delete rec.raw;
        aiCount++;
      } catch (err) {
        enrichFailures++; console.warn(`  enrich failed (${rec.id}): ${err.message}`);
      }
    }
    // 2) self-healing backfill: give older official entries still missing a
    //    proper AI summary one now (no data loss), up to the per-run cap.
    let healed = 0;
    for (const rec of (existing.items || [])) {
      if (aiCount >= AI_MAX) break;
      if (rec.kind !== "official" || rec.ai) continue;
      try {
        const e = await enrich(rec.raw || `${rec.title}\n\n${rec.sum || ""}`, rec.lang);
        if (!rec.fixedTitle) rec.title = e.headline || rec.title;
        rec.sum = e.summary || rec.sum;
        rec.cat = matchCategory(e.category) || rec.cat;
        if (matchCategory(e.category)) rec.catV = CAT_VERSION;
        if (!rec.fixedType) rec.type = matchType(e.type) || rec.type;
        if (typeof e.is_action === "boolean") applyScope(rec, e.is_action, e.not_action_reason);
        rec.ai = true; delete rec.raw;
        aiCount++; healed++;
      } catch (err) {
        enrichFailures++; console.warn(`  backfill failed (${rec.id}): ${err.message}`);
      }
    }
    if (healed) console.log(`  backfilled ${healed} older official entr${healed === 1 ? "y" : "ies"}`);

    // 3) the action test for every official entry not yet checked (the whole
    //    archive on the first run, then only stragglers). Batched to keep cost low.
    const pool = [...fresh, ...(existing.items || [])].filter(needsScope);
    for (const r of pool) if (alwaysAction(r)) applyScope(r, true);
    const todo = pool.filter((r) => needsScope(r) && r.ai);
    const batches = [];
    for (let k = 0; k < todo.length; k += SCOPE_BATCH) batches.push(todo.slice(k, k + SCOPE_BATCH));
    let checked = 0;
    await mapLimit(batches, 2, async (b) => {
      try { const n = await classifyBatch(b); checked += n; }
      catch (err) { scopeFailures++; if (scopeFailures <= 5) console.warn(`  action test failed for a batch: ${err.message}`); }
    });
    if (todo.length) console.log(`  action test: ${checked} of ${todo.length} entries checked this run`);

    // 4) second look at everything the first check left out (bills and regulations never get here)
    const flagged = [...fresh, ...(existing.items || [])].filter((r) => r.kind === "official" && !r.manual && !alwaysAction(r) && (r.scope === "out" || r.rescued) && r.second !== SECOND_VERSION);
    const groups = [];
    for (let k = 0; k < flagged.length; k += SECOND_BATCH) groups.push(flagged.slice(k, k + SECOND_BATCH));
    let looked = 0, rescuedNow = 0;
    await mapLimit(groups, 2, async (g) => {
      try { const r = await secondLookBatch(g); looked += r.done; rescuedNow += r.rescued; }
      catch (err) { scopeFailures++; if (scopeFailures <= 5) console.warn(`  second look failed for a group: ${err.message}`); }
    });
    if (flagged.length) console.log(`  second look: ${looked} of ${flagged.length} flagged entries re-checked, ${rescuedNow} brought back as actions`);

    // 5) re-file visible official entries into the current policy areas (once per CAT_VERSION)
    const refile = [...fresh, ...(existing.items || [])].filter((r) => r.kind === "official" && r.scope !== "out" && r.ai && (r.catV || 1) < CAT_VERSION);
    const rgroups = [];
    for (let k = 0; k < refile.length; k += REFILE_BATCH) rgroups.push(refile.slice(k, k + REFILE_BATCH));
    let refiled = 0, moved = 0;
    await mapLimit(rgroups, 2, async (g) => {
      try { const r = await refileBatch(g); refiled += r.done; moved += r.moved; }
      catch (err) { refileFailures++; if (refileFailures <= 5) console.warn(`  re-filing failed for a group: ${err.message}`); }
    });
    if (refile.length) console.log(`  re-filing: ${refiled} of ${refile.length} entries filed under the current policy areas, ${moved} moved to a different area`);
  }

  const custom = await loadCustom();
  const merged = [];
  const ids = new Set();
  for (const r of [...custom, ...fresh, ...(existing.items || [])]) {
    if (ids.has(r.id)) continue;
    ids.add(r.id);
    merged.push(r);
  }
  merged.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const trimmed = Math.max(0, merged.length - MAX_ITEMS);
  const items = merged.slice(0, MAX_ITEMS);
  for (const it of items) { it.src = withAcronym(it.src); if (!it.lang) it.lang = "en"; }   // backfill acronyms + language onto older entries
  {
    const ov = await loadOverrides();
    let forced = 0;
    for (const it of items) {
      if (it.kind !== "official") continue;
      if (ov.keep.has(it.url) || ov.keep.has(it.id)) { if (it.scope !== "action") forced++; it.scope = "action"; it.manual = "keep"; delete it.outWhy; }
      else if (ov.hide.has(it.url) || ov.hide.has(it.id)) { if (it.scope !== "out") forced++; it.scope = "out"; it.outWhy = "manual"; it.manual = "hide"; }
      else if (it.manual) {   // taken off the list: back to the automatic checks on the next run
        delete it.manual;
        if (it.outWhy === "manual") { it.outWhy = "other"; delete it.second; delete it.rescued; }
      }
    }
    if (ov.keep.size || ov.hide.size) console.log(`  manual corrections: ${ov.keep.size} keep, ${ov.hide.size} hide (${forced} changed this run)`);
  }

  const w = await writeOutputs(items);
  console.log(`Wrote ${w.total} items (data.json) + newest ${w.recent} (recent.json) — ${fresh.length} new this run.`);
  {
    const off = items.filter((i) => i.kind === "official");
    const out = off.filter((i) => i.scope === "out");
    const why = {}; for (const i of out) why[i.outWhy || "other"] = (why[i.outWhy || "other"] || 0) + 1;
    const unchecked = off.filter((i) => needsScope(i)).length;
    const waiting = off.filter((i) => !i.manual && (i.scope === "out" || i.rescued) && i.second !== SECOND_VERSION && !alwaysAction(i)).length;
    const rescuedAll = off.filter((i) => i.rescued).length;
    const vis = off.filter((i) => i.scope !== "out");
    const pendingFile = vis.filter((i) => i.ai && (i.catV || 1) < CAT_VERSION).length;
    const per = {}; for (const i of vis) if ((i.lang || "en") === "en") per[i.cat] = (per[i.cat] || 0) + 1;
    console.log(`Policy areas (English actions): ${CATEGORIES.map((c) => `${c} ${per[c] || 0}`).join(", ")}; ${pendingFile} entries still to re-file`);
    console.log(`Action test: ${off.length - out.length} actions, ${out.length} hidden as not actions (${Object.entries(why).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}), ${rescuedAll} brought back by the second look, ${unchecked} not yet checked, ${waiting} waiting for a second look`);
  }

  // ---- health check: turn the run red (→ email alert) on real trouble ----
  if (!TEST) {
    const backlog = items.filter((i) => i.kind === "official" && !i.ai).length;
    const problems = [];
    if (feedsOk === 0 && feedsTotal > 0) problems.push("no feeds returned any items (possible outage)");
    if (!USE_AI && !NO_AI && backlog > 0) problems.push("AI is off but summaries are pending — is the API key set?");
    if (enrichFailures > 25) problems.push(`${enrichFailures} summaries failed this run (API problem?)`);
    if (scopeFailures > 20) problems.push(`the action test failed for ${scopeFailures} batches this run (API problem?)`);
    if (refileFailures > 20) problems.push(`re-filing failed for ${refileFailures} batches this run (API problem?)`);
    if (trimmed > 0) problems.push(`${trimmed} oldest entries were dropped by the ${MAX_ITEMS}-item ceiling — raise MAX_ITEMS`);
    problems.push(...FORMAL_WARNINGS);
    if (w.mb > SIZE_ALERT_MB) problems.push(`data.json is ${w.mb.toFixed(1)} MB — nearing the 25 MiB hosting limit; time to split the archive by year`);
    if (problems.length) {
      console.error("HEALTH CHECK FAILED — " + problems.join("; "));
      process.exitCode = 1;   // fails the workflow run so GitHub emails you
    } else {
      console.log(`Health OK — ${feedsOk}/${feedsTotal} feeds returned data, ${enrichFailures} summary error(s), ${backlog} still to summarize.`);
    }
  }
}

/* Embedded sample feed for offline --test runs */
const SAMPLE_FEED = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Sample department</title>
  <entry>
    <title>Government introduces legislation to expand rental housing financing</title>
    <link href="https://www.canada.ca/en/news/sample-1.html"/>
    <updated>2026-06-23T14:00:00Z</updated>
    <summary>The Minister tabled a bill that would establish a federal fund to finance the construction of new rental housing, prioritizing units near public transit.</summary>
  </entry>
  <entry>
    <title>New regulations on greenhouse-gas reporting published</title>
    <link href="https://gazette.gc.ca/sample-2.html"/>
    <updated>2026-06-22T09:30:00Z</updated>
    <summary>Regulations require large industrial facilities to report emissions on a stricter schedule beginning in 2027.</summary>
  </entry>
</feed>`;

run();
