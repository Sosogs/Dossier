/* ===== Ko-fi link (change if your page ever moves) ===== */
const KOFI_URL = "https://ko-fi.com/thedossier";

/* ===== translations ===== */
const T = {
  en: {
    navRecord: "The record", navCategories: "Categories", navSources: "Sources", navAbout: "About",
    support: "Support Dossier",
    eyebrow: "NON-PARTISAN GOVERNMENT RECORD",
    heroH1: 'Every move,<br><span class="grad">on the record.</span>',
    lede: "A neutral, searchable log of what the federal government actually does — bills, regulations, orders, spending, appointments and announcements — each written in plain language and linked to its source. Not opinion. Not a scorecard. The actions themselves.",
    mActionsL: "Actions logged", mAreasL: "Policy areas", mSourcesL: "Sources tracked", mCadenceL: "Refresh cadence", cadenceVal: "Every 6h",
    searchPh: "Search the record…", allTypes: "All action types", officialOnly: "Official only", allCats: "All",
    badgeOfficial: "Official · summary", badgeNews: "News · excerpt", sourceLink: "Source ↗",
    empty: "No actions match these filters. Clear the search or pick a different category.",
    footMethod: '<b>How this works.</b> Every entry comes from the official record, is summarized in plain language and links to its source. <button type="button" class="link-btn" data-open="recordModal">See how the record is made \u2192</button>',
    supportH: "Independent & reader-supported",
    supportP: "Dossier takes no advertising and no party money. If it's useful to you, you can help keep it running — and free for everyone.",
    tagline: "Dossier · an independent, non-partisan public record",
    contactFoot: "Spotted an error, or have a question? Write to us at",
    contactAbout: "Questions, corrections or tips:",
    aboutKicker: "Why this exists", aboutH2: "A record, so you don't have to remember.",
    aboutBody: '<p class="lead">We carry a feeling about a government long after we\u2019ve forgotten what built it. Decisions and headlines arrive every single day; the impression settles in, but the specifics slip away. By the time it matters most \u2014 the next time you vote \u2014 you remember the mood, not the record.</p><p>Dossier is a data keeper. It gathers, in one place and in plain language, the actual moves a government makes: the bills, regulations, appointments, spending and announcements. Each one is filed by topic and linked to its source, so you can look back at the evidence instead of relying on memory.</p><p>Because democracy isn\u2019t only choosing a party and then stepping back to let them lead. It\u2019s watching what they do in between, steadily and on the record, so that the next choice you make is a genuinely informed one.</p><p>Life is full, and the demands on your attention are real. No one has time to track every decision. This is meant to carry that weight for you: a tool to help you gauge, not a test of what you can recall.</p>',
    navAhead: "What\u2019s ahead",
    aheadKicker: "Dossier 2.0 \u00b7 in development",
    aheadH2: 'From the record <span class="grad">to the big picture.</span>',
    aheadBody: '<p class="lead">Today, Dossier is a record: every federal action since March 14, 2025, logged in plain language and linked to its source. The next version adds the view from above.</p><p>Dossier 2.0 will turn thousands of individual entries into patterns you can take in at a glance \u2014 live charts that evolve as new actions arrive, tables you can sort and compare, and indicators that sum up where the government is putting its effort. Among the measures we\u2019re exploring:</p><ul class="ahead-list"><li><b>Focus over time</b> \u2014 how activity shifts between policy areas, month by month.</li><li><b>Electoral platform coverage</b> \u2014 which commitments in the governing party\u2019s 2025 election platform have related actions on the record, and which don\u2019t yet.</li><li><b>Policy spectrum</b> \u2014 how actions are spread from left to centre to right, updated as new entries arrive and measured with a published method.</li><li><b>Global benchmarks</b> \u2014 indicators modelled on those used to assess governments around the world.</li></ul><p>The principles don\u2019t change. Every figure will trace back to the entries behind it, every method will be published in full, and nothing will be graded. We show the pattern; you draw the conclusion.</p>',
    aheadSign: "Same record. A wider lens.",
    recordKicker: "How the record is made",
    recordH2: "What goes in, and how.",
    recordBody: "<p class=\"lead\">Dossier begins on March 14, 2025, the day the current federal government was sworn in. It draws on three parts of the official record, in English and in French:</p><ul class=\"panel-list\"><li><b>News releases and statements</b> from the Prime Minister’s Office and from the federal departments and agencies that publish on Canada.ca.</li><li><b>Government bills in Parliament</b>, logged at each key step: introduction, passage in the House of Commons and the Senate, Royal Assent, and defeat or withdrawal where it happens. The House vote tally is shown wherever a recorded vote was held.</li><li><b>Regulations and orders in council</b> published in Part II of the Canada Gazette.</li></ul><p><b>What counts as an action.</b> Something the government decides, changes, funds, enacts, appoints, negotiates or launches, or a formal position it takes on an event or issue. Left out: holiday and observance greetings, condolences and ceremonies, courtesy meetings and calls, speeches and visits that announce nothing new, notices of upcoming announcements (the announcement itself is logged when it happens), and routine operational notices and information releases, such as incidents in federal prisons, individual court cases, annual reports and statistics.</p><p>Each entry is summarized in plain language by AI, filed under one policy area and one type of action, and linked to the original, so the source is always one click away. Entries are logged as actions, not as promises kept or broken. Neutrality lives in the wording: summaries describe what was done, not whether it was good.</p><p>A thin layer of journalism sits alongside the official record: a headline, a short excerpt and a link to the original article, never the full text. These entries are marked News, and the Official only filter hides them.</p><p>The record is checked for new entries every six hours. AI summaries can contain errors, which is why every entry links to its source. If you spot one, write to <a class=\"contact-link\" data-u=\"contact\" data-d=\"thedossier.ca\"></a> so it can be corrected.</p>",
    catsKicker: "Policy areas",
    catsH2: "{n} areas, one per entry.",
    catsIntro: "Every entry is filed under the single policy area it fits best. Select an area to see its entries.",
    sourcesKicker: "Where it comes from",
    sourcesH2: "Every entry links back to its source.",
    sourcesBody: "<h3 class=\"panel-h\">The official record</h3><ul class=\"panel-list\"><li><b>Prime Minister of Canada (pm.gc.ca):</b> news releases, statements, readouts and speeches from the Prime Minister’s Office.</li><li><b>Government of Canada news (Canada.ca):</b> releases and statements from every federal department and agency, nearly 80 of them so far.</li><li><b>Parliament of Canada (LEGISinfo):</b> government bills and their progress.</li><li><b>House of Commons:</b> recorded votes, for the tallies shown on bills.</li><li><b>Canada Gazette, Part II:</b> regulations and orders in council.</li></ul><h3 class=\"panel-h\">The journalism layer</h3><ul class=\"panel-list\"><li><b>Canadian news outlets</b>, found through Google News (and CBC News earlier in the record): headline, short excerpt and link only.</li></ul>",
    closeLabel: "Close",
    entriesOne: "entry",
    entriesMany: "entries"
  },
  fr: {
    navRecord: "Le registre", navCategories: "Catégories", navSources: "Sources", navAbout: "À propos",
    support: "Soutenir Dossier",
    eyebrow: "REGISTRE GOUVERNEMENTAL NON PARTISAN",
    heroH1: 'Chaque geste,<br><span class="grad">au dossier.</span>',
    lede: "Un registre neutre et consultable de ce que le gouvernement fédéral fait réellement — projets de loi, règlements, décrets, dépenses, nominations et annonces — chacun rédigé en langage clair et lié à sa source. Pas d'opinion. Pas de palmarès. Les actions elles-mêmes.",
    mActionsL: "Actions consignées", mAreasL: "Domaines", mSourcesL: "Sources suivies", mCadenceL: "Fréquence", cadenceVal: "Toutes les 6 h",
    searchPh: "Rechercher dans le registre…", allTypes: "Tous les types", officialOnly: "Officiel seulement", allCats: "Tout",
    badgeOfficial: "Officiel · résumé", badgeNews: "Nouvelles · extrait", sourceLink: "Source ↗",
    empty: "Aucune action ne correspond à ces filtres. Effacez la recherche ou choisissez une autre catégorie.",
    footMethod: '<b>Comment ça marche.</b> Chaque entrée provient du registre officiel, est résumée en langage clair et renvoie à sa source. <button type="button" class="link-btn" data-open="recordModal">Voir comment le registre est constitué \u2192</button>',
    supportH: "Indépendant, financé par les lecteurs",
    supportP: "Dossier n'accepte ni publicité ni argent de parti. Si le site vous est utile, vous pouvez aider à le maintenir — et à le garder gratuit pour tous.",
    tagline: "Dossier · un registre public indépendant et non partisan",
    contactFoot: "Une erreur repérée, une question? Écrivez-nous à",
    contactAbout: "Questions, corrections ou pistes :",
    aboutKicker: "Pourquoi ce site existe", aboutH2: "Un registre, pour ne pas avoir à tout retenir.",
    aboutBody: '<p class="lead">On garde une impression d\u2019un gouvernement bien après avoir oublié ce qui l\u2019a façonnée. Les décisions et les manchettes arrivent chaque jour; l\u2019impression s\u2019installe, mais les détails s\u2019effacent. Au moment qui compte le plus \u2014 la prochaine fois que vous votez \u2014 vous vous souvenez de l\u2019humeur, pas du registre.</p><p>Dossier est un gardien de données. Il rassemble, en un seul endroit et en langage clair, les gestes concrets d\u2019un gouvernement : projets de loi, règlements, nominations, dépenses et annonces. Chacun est classé par thème et lié à sa source, pour que vous puissiez revoir les faits au lieu de vous fier à votre mémoire.</p><p>Parce que la démocratie ne consiste pas seulement à élire un parti puis à le laisser gouverner. C\u2019est observer ce qu\u2019il fait entre-temps, de façon constante et au registre, pour que votre prochain choix soit véritablement éclairé.</p><p>La vie est bien remplie et les sollicitations sont réelles. Personne n\u2019a le temps de suivre chaque décision. Ce site porte ce poids à votre place : un outil pour vous aider à juger, pas un test de ce dont vous vous souvenez.</p>',
    navAhead: "\u00c0 venir",
    aheadKicker: "Dossier 2.0 \u00b7 en pr\u00e9paration",
    aheadH2: 'Du registre <span class="grad">\u00e0 la vue d\u2019ensemble.</span>',
    aheadBody: '<p class="lead">Aujourd\u2019hui, Dossier est un registre : chaque action f\u00e9d\u00e9rale depuis le 14 mars 2025, consign\u00e9e en langage clair et li\u00e9e \u00e0 sa source. La prochaine version y ajoute la vue d\u2019en haut.</p><p>Dossier 2.0 transformera des milliers d\u2019entr\u00e9es individuelles en tendances lisibles d\u2019un coup d\u2019\u0153il \u2014 des graphiques en direct qui \u00e9voluent au fil des nouvelles actions, des tableaux \u00e0 trier et \u00e0 comparer, et des indicateurs qui r\u00e9sument o\u00f9 le gouvernement concentre ses efforts. Parmi les mesures \u00e0 l\u2019\u00e9tude :</p><ul class="ahead-list"><li><b>Priorit\u00e9s dans le temps</b> \u2014 comment l\u2019activit\u00e9 se d\u00e9place d\u2019un domaine \u00e0 l\u2019autre, mois apr\u00e8s mois.</li><li><b>Suivi de la plateforme \u00e9lectorale</b> \u2014 quels engagements de la plateforme \u00e9lectorale 2025 du parti au pouvoir ont des actions li\u00e9es au registre, et lesquels n\u2019en ont pas encore.</li><li><b>Spectre politique</b> \u2014 la r\u00e9partition des actions de la gauche au centre et \u00e0 la droite, mise \u00e0 jour au fil des nouvelles entr\u00e9es et mesur\u00e9e selon une m\u00e9thode publi\u00e9e.</li><li><b>Rep\u00e8res internationaux</b> \u2014 des indicateurs inspir\u00e9s de ceux qui servent \u00e0 \u00e9valuer les gouvernements partout dans le monde.</li></ul><p>Les principes, eux, ne changent pas. Chaque chiffre renverra aux entr\u00e9es qui le fondent, chaque m\u00e9thode sera publi\u00e9e int\u00e9gralement, et aucune note ne sera attribu\u00e9e. Nous montrons la tendance; \u00e0 vous d\u2019en tirer les conclusions.</p>',
    aheadSign: "Le m\u00eame registre. Un regard plus large.",
    recordKicker: "Comment le registre est constitué",
    recordH2: "Ce qui y entre, et comment.",
    recordBody: "<p class=\"lead\">Dossier commence le 14 mars 2025, jour de l’assermentation du gouvernement fédéral actuel. Il puise dans trois volets du registre officiel, en français et en anglais :</p><ul class=\"panel-list\"><li><b>Les communiqués et déclarations</b> du Cabinet du premier ministre et des ministères et organismes fédéraux qui publient sur Canada.ca.</li><li><b>Les projets de loi du gouvernement au Parlement</b>, consignés à chaque étape clé : dépôt, adoption à la Chambre des communes et au Sénat, sanction royale, et rejet ou retrait le cas échéant. Le résultat du vote à la Chambre est indiqué chaque fois qu’un vote par appel nominal a eu lieu.</li><li><b>Les règlements et décrets</b> publiés dans la Partie II de la Gazette du Canada.</li></ul><p><b>Ce qui compte comme une action.</b> Ce que le gouvernement décide, modifie, finance, adopte, nomme, négocie ou lance, ainsi que les positions officielles qu’il prend sur un événement ou un enjeu. Sont exclus : les vœux et les journées commémoratives, les condoléances et les cérémonies, les rencontres et appels de courtoisie, les discours et visites qui n’annoncent rien de nouveau, les avis d’annonces à venir (l’annonce elle-même est consignée lorsqu’elle a lieu), ainsi que les avis opérationnels courants et les publications d’information, comme les incidents dans les pénitenciers fédéraux, les causes judiciaires individuelles, les rapports annuels et les statistiques.</p><p>Chaque entrée est résumée en langage clair par l’IA, classée dans un domaine et un type d’action, et liée à l’original : la source est toujours à un clic. Les entrées sont consignées comme des actions, non comme des promesses tenues ou rompues. La neutralité tient à la formulation : les résumés décrivent ce qui a été fait, pas si c’était bien.</p><p>Une mince couche de journalisme accompagne le registre officiel : un titre, un court extrait et un lien vers l’article original, jamais le texte complet. Ces entrées portent la mention Nouvelles, et le filtre Officiel seulement les masque.</p><p>Le registre est vérifié toutes les six heures. Les résumés produits par l’IA peuvent contenir des erreurs; c’est pourquoi chaque entrée renvoie à sa source. Si vous en repérez une, écrivez à <a class=\"contact-link\" data-u=\"contact\" data-d=\"thedossier.ca\"></a> pour qu’elle soit corrigée.</p>",
    catsKicker: "Domaines",
    catsH2: "{n} domaines, un par entrée.",
    catsIntro: "Chaque entrée est classée dans le domaine qui lui correspond le mieux. Choisissez un domaine pour en voir les entrées.",
    sourcesKicker: "D’où ça vient",
    sourcesH2: "Chaque entrée renvoie à sa source.",
    sourcesBody: "<h3 class=\"panel-h\">Le registre officiel</h3><ul class=\"panel-list\"><li><b>Premier ministre du Canada (pm.gc.ca) :</b> communiqués, déclarations, comptes rendus et discours du Cabinet du premier ministre.</li><li><b>Nouvelles du gouvernement du Canada (Canada.ca) :</b> communiqués et déclarations de tous les ministères et organismes fédéraux, près de 80 jusqu’ici.</li><li><b>Parlement du Canada (LEGISinfo) :</b> les projets de loi du gouvernement et leur progression.</li><li><b>Chambre des communes :</b> les votes par appel nominal, pour les résultats indiqués sur les projets de loi.</li><li><b>Gazette du Canada, Partie II :</b> règlements et décrets.</li></ul><h3 class=\"panel-h\">Le volet journalistique</h3><ul class=\"panel-list\"><li><b>Des médias canadiens</b>, repérés au moyen de Google Actualités : titre, court extrait et lien seulement.</li></ul>",
    closeLabel: "Fermer",
    entriesOne: "entrée",
    entriesMany: "entrées"
  }
};

/* ===== what each policy area covers: categories.json is the source; this is only a fallback ===== */
const CAT_DEFS = {
  "Economy": { en: "trade, tariffs, jobs and the labour market, and support for businesses and workers.", fr: "commerce, tarifs douaniers, emploi et marché du travail, et soutien aux entreprises et aux travailleurs." },
  "Finance": { en: "the federal budget, taxes, public spending and debt, and the financial system.", fr: "budget fédéral, impôts, dépenses publiques et dette, et système financier." },
  "Foreign affairs": { en: "diplomacy, international agreements, sanctions, development assistance and Canada’s relations abroad.", fr: "diplomatie, accords internationaux, sanctions, aide au développement et relations du Canada à l’étranger." },
  "National defence": { en: "the Canadian Armed Forces and veterans, military operations and procurement, and Canada’s defence alliances.", fr: "Forces armées canadiennes et anciens combattants, opérations et approvisionnement militaires, et alliances de défense du Canada." },
  "Public safety": { en: "policing, border security, emergency management, national security and corrections.", fr: "services de police, sécurité frontalière, gestion des urgences, sécurité nationale et services correctionnels." },
  "Justice": { en: "criminal and civil law, the courts, judicial appointments and human rights.", fr: "droit criminel et civil, tribunaux, nominations à la magistrature et droits de la personne." },
  "Healthcare": { en: "health care, public health, drug and dental coverage, and medical research.", fr: "soins de santé, santé publique, assurance médicaments et soins dentaires, et recherche médicale." },
  "Housing": { en: "home building, affordability, rental housing and homelessness.", fr: "construction résidentielle, abordabilité, logement locatif et itinérance." },
  "Infrastructure": { en: "public investment in roads, bridges, water systems, broadband and community facilities.", fr: "investissements publics dans les routes, les ponts, les réseaux d’eau, l’Internet haute vitesse et les installations communautaires." },
  "Transportation": { en: "air, rail, road and marine transport, ports and transportation safety.", fr: "transport aérien, ferroviaire, routier et maritime, ports et sécurité des transports." },
  "Natural resources": { en: "energy, mining, forestry, fisheries, critical minerals and major resource projects.", fr: "énergie, mines, forêts, pêches, minéraux critiques et grands projets de ressources." },
  "Sustainable development": { en: "climate change, pollution, environmental protection and clean growth.", fr: "changements climatiques, pollution, protection de l’environnement et croissance propre." },
  "Wildlife": { en: "species at risk, habitat protection and the conservation of wild animals.", fr: "espèces en péril, protection des habitats et conservation des animaux sauvages." },
  "Animal welfare": { en: "the treatment of domestic, farmed and research animals.", fr: "traitement des animaux domestiques, d’élevage et de recherche." },
  "Indigenous services": { en: "programs, services and agreements with First Nations, Inuit and Métis, and reconciliation.", fr: "programmes, services et ententes avec les Premières Nations, les Inuit et les Métis, et réconciliation." },
  "Intergovernmental affairs": { en: "relations and agreements between Ottawa, the provinces and territories, and municipalities.", fr: "relations et ententes entre Ottawa, les provinces et territoires, et les municipalités." },
  "Education": { en: "student financial aid, skills and apprenticeship training, and federal support for learning.", fr: "aide financière aux études, formation professionnelle et en apprentissage, et soutien fédéral à l’apprentissage." },
  "Culture & heritage": { en: "the arts, media, official languages, sport, national heritage and commemorations.", fr: "arts, médias, langues officielles, sport, patrimoine national et commémorations." },
  "Innovation, science & industry": { en: "research, technology, telecommunications, artificial intelligence and industrial strategy.", fr: "recherche, technologie, télécommunications, intelligence artificielle et stratégie industrielle." },
  "Immigration & citizenship": { en: "immigration levels and programs, permanent and temporary residence, refugees and asylum, citizenship and passports, and settlement services.", fr: "niveaux et programmes d’immigration, résidence permanente et temporaire, réfugiés et asile, citoyenneté et passeports, et services d’établissement." },
  "Agriculture & agri-food": { en: "farmers and food producers, agri-food processing, food inspection and safety, and support for the agricultural sector.", fr: "agriculteurs et producteurs alimentaires, transformation agroalimentaire, inspection et salubrité des aliments, et soutien au secteur agricole." }
};

/* ===== taxonomy (fallback; real labels come from categories.json) ===== */
const DEFAULT_TAX = {
  categories: [
    {en:"Foreign affairs",fr:"Affaires étrangères"},{en:"National defence",fr:"Défense nationale"},
    {en:"Culture & heritage",fr:"Culture et patrimoine"},{en:"Economy",fr:"Économie"},
    {en:"Intergovernmental affairs",fr:"Affaires intergouvernementales"},{en:"Healthcare",fr:"Santé"},
    {en:"Education",fr:"Éducation"},{en:"Sustainable development",fr:"Développement durable"},
    {en:"Infrastructure",fr:"Infrastructure"},{en:"Housing",fr:"Logement"},
    {en:"Natural resources",fr:"Ressources naturelles"},{en:"Wildlife",fr:"Faune"},
    {en:"Animal welfare",fr:"Bien-être animal"},{en:"Transportation",fr:"Transports"},
    {en:"Indigenous services",fr:"Services aux Autochtones"},{en:"Justice",fr:"Justice"},
    {en:"Finance",fr:"Finances"},{en:"Innovation, science & industry",fr:"Innovation, sciences et industrie"},
    {en:"Public safety",fr:"Sécurité publique"},{en:"Immigration & citizenship",fr:"Immigration et citoyenneté"},
    {en:"Agriculture & agri-food",fr:"Agriculture et agroalimentaire"}
  ],
  types: [
    {en:"Bill",fr:"Projet de loi"},{en:"Regulation",fr:"Règlement"},{en:"Order in council",fr:"Décret"},
    {en:"Spending",fr:"Dépenses"},{en:"Appointment",fr:"Nomination"},{en:"International agreement",fr:"Accord international"},
    {en:"Commons vote",fr:"Vote aux Communes"},{en:"Report",fr:"Rapport"},{en:"Announcement",fr:"Annonce"}
  ]
};
let CATEGORIES = DEFAULT_TAX.categories.slice();
let TYPES = DEFAULT_TAX.types.slice();
let CAT_HUE = {};
function computeHues(){ CAT_HUE = Object.fromEntries(CATEGORIES.map((c,i)=>[c.en, Math.round((i*360/Math.max(CATEGORIES.length,1)+12)%360)])); }
const catColor = n => `hsl(${CAT_HUE[n] ?? 230} 72% 64%)`;
function catLabel(en){ const c = CATEGORIES.find(x=>x.en===en); return c ? (c[LANG]||c.en) : en; }
function typeLabel(en){ const t = TYPES.find(x=>x.en===en); return t ? (t[LANG]||t.en) : en; }

/* ===== language ===== */
function detectLang(){
  try { const s = localStorage.getItem("dossier-lang"); if (s==="en"||s==="fr") return s; } catch(e){}
  return (navigator.language || "en").toLowerCase().startsWith("fr") ? "fr" : "en";
}
let LANG = detectLang();
function applyLang(){
  const t = T[LANG];
  document.documentElement.lang = LANG;
  document.querySelectorAll("[data-i18n]").forEach(el=>{ const k=el.dataset.i18n; if(t[k]!==undefined) el.textContent=t[k]; });
  document.querySelectorAll("[data-i18n-ph]").forEach(el=>{ const k=el.dataset.i18nPh; if(t[k]!==undefined) el.placeholder=t[k]; });
  document.querySelectorAll("[data-i18n-html]").forEach(el=>{ const k=el.dataset.i18nHtml; if(t[k]!==undefined) el.innerHTML=t[k]; });
  document.querySelectorAll(".lang-toggle span").forEach(s=>s.classList.toggle("on", s.dataset.l===LANG));
  document.querySelectorAll(".about-close").forEach(b=> b.setAttribute("aria-label", t.closeLabel || "Close"));
  if (typeof fillContacts === "function") fillContacts();
  buildCatsPanel();
}
function switchLang(l){ if(l===LANG) return; LANG=l; try{ localStorage.setItem("dossier-lang",l);}catch(e){} shown = PAGE_SIZE; applyLang(); buildChips(); buildTypes(); render(); }

/* ===== state ===== */
let MOVES = [];
let TOTALS = null;
let archiveLoaded = false, archiveLoading = false;
let activeCat = "All", activeType = "All", officialOnly = false, query = "";
const PAGE_SIZE = 60;
let shown = PAGE_SIZE;

const $ = s => document.querySelector(s);
const grid = () => $("#grid"), countEl = () => $("#count");
function esc(s){ return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m])); }
function safeUrl(u){ const s=String(u||"").trim(); return /^https?:\/\//i.test(s) ? s : "#"; }
function fmtDate(d){ try{ return new Date(d+"T12:00:00").toLocaleDateString(LANG==="fr"?"fr-CA":"en-CA",{year:"numeric",month:"short",day:"numeric"}); }catch(e){ return d; } }

function buildChips(){
  const t = T[LANG];
  const chips = $("#chips");
  const all = [{en:"All"}, ...CATEGORIES];
  chips.innerHTML = all.map(c=>{
    const name = c.en;
    const label = name==="All" ? t.allCats : catLabel(name);
    const dot = name==="All" ? "" : `<span class="cd" style="background:${catColor(name)}"></span>`;
    return `<button class="chip${name===activeCat?' active':''}" data-cat="${esc(name)}">${dot}${esc(label)}</button>`;
  }).join("");
  chips.querySelectorAll(".chip").forEach(el=>el.onclick=()=>{
    activeCat = (el.dataset.cat===activeCat && activeCat!=="All") ? "All" : el.dataset.cat; shown = PAGE_SIZE; ensureArchive();
    buildChips(); render();
  });
}
function buildCatsPanel(){
  const t = T[LANG], list = document.getElementById("catsList"), h = document.getElementById("catsH2");
  if (!list || !h) return;
  h.textContent = String(t.catsH2 || "").replace("{n}", CATEGORIES.length);
  list.innerHTML = CATEGORIES.map(c=>{
    const d = (c.def && (c.def.en || c.def.fr)) ? c.def : CAT_DEFS[c.en];
    const def = d ? (d[LANG] || d.en) : "";
    return `<li><button type="button" class="cat-item" data-cat="${esc(c.en)}"><span class="cd" style="background:${catColor(c.en)}"></span><span class="cat-text"><b>${esc(catLabel(c.en))}</b>${def ? ` <span class="cat-def">${esc(def)}</span>` : ""}</span></button></li>`;
  }).join("");
  list.querySelectorAll(".cat-item").forEach(b=> b.onclick = ()=>{
    activeCat = b.dataset.cat; shown = PAGE_SIZE; ensureArchive(); buildChips(); render();
    document.getElementById("catsModal").close();
    const tb = document.querySelector(".toolbar"); if (tb) tb.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
function buildTypes(){
  const t = T[LANG];
  const sel = $("#typeSel");
  sel.innerHTML = [{en:"All"}, ...TYPES].map(o=>`<option value="${esc(o.en)}">${o.en==="All"?esc(t.allTypes):esc(typeLabel(o.en))}</option>`).join("");
  sel.value = activeType;
  sel.onchange = ()=>{ activeType = sel.value; shown = PAGE_SIZE; ensureArchive(); render(); };
}

function card(m){
  const t = T[LANG];
  const c = catColor(m.cat);
  const body = m.kind==="news" ? `<p class="excerpt">${esc(m.excerpt)}</p>` : `<p>${esc(m.sum)}</p>`;
  const badge = m.kind==="news" ? `<span class="badge news">${esc(t.badgeNews)}</span>` : `<span class="badge official">${esc(t.badgeOfficial)}</span>`;
  return `<article class="card">
    <div class="rec"><span class="type">${esc(typeLabel(m.type))}</span><span class="sep">·</span><span>${fmtDate(m.date)}</span>${m.ref ? `<span class="sep">·</span><span class="ref">${esc(m.ref)}</span>` : ""}</div>
    <span class="cat" style="color:${c};background:hsla(${CAT_HUE[m.cat] ?? 230} 72% 64% / .12)"><span class="cd" style="background:${c}"></span>${esc(catLabel(m.cat))}</span>
    <h3>${esc(m.title)}</h3>
    ${body}
    <div class="src"><span class="from">${badge} · ${esc(m.src)}</span><a href="${esc(safeUrl(m.url))}" target="_blank" rel="noopener noreferrer">${esc(t.sourceLink)}</a></div>
  </article>`;
}

function render(){
  const t = T[LANG];
  const q = query.trim().toLowerCase();
  const langItems = MOVES.filter(m => (m.lang||"en")===LANG && m.scope!=="out");   // entries that fail the action test stay in the files but are not shown
  const rows = langItems.filter(m=>{
    if(activeCat!=="All" && m.cat!==activeCat) return false;
    if(activeType!=="All" && m.type!==activeType) return false;
    if(officialOnly && m.kind!=="official") return false;
    if(q){
      const hay = (m.title+" "+(m.sum||"")+" "+(m.excerpt||"")+" "+m.src+" "+(m.ref||"")+" "+catLabel(m.cat)+" "+typeLabel(m.type)).toLowerCase();
      if(!hay.includes(q)) return false;
    }
    return true;
  }).sort((a,b)=> (b.date||"").localeCompare(a.date||""));

  countEl().textContent = `${rows.length.toLocaleString(LANG==="fr"?"fr-CA":"en-CA")} ${rows.length===1 ? t.entriesOne : t.entriesMany}` + (archiveLoading ? (LANG==="fr" ? " · chargement du registre complet…" : " · loading full record…") : "");
  const page = rows.slice(0, shown);
  grid().innerHTML = page.length ? page.map(card).join("") : `<div class="empty">${esc(t.empty)}</div>`;
  const lm = $("#loadMore");
  if (rows.length > shown) { lm.hidden = false; lm.textContent = (LANG==="fr" ? "Afficher plus" : "Load more") + ` (${(rows.length - shown).toLocaleString(LANG==="fr"?"fr-CA":"en-CA")})`; }
  else { lm.hidden = true; }

  const loc = LANG==="fr" ? "fr-CA" : "en-CA";
  const tl = TOTALS && TOTALS[LANG];
  $("#m-actions").textContent = (tl ? tl.actions : langItems.length).toLocaleString(loc);
  $("#m-cats").textContent = CATEGORIES.length;
  $("#m-sources").textContent = (tl ? tl.sources : new Set(langItems.map(m=>m.src)).size) || "—";
}

/* ===== init ===== */
computeHues(); applyLang(); buildChips(); buildTypes(); render();

$("#q").oninput = e=>{ query = e.target.value; shown = PAGE_SIZE; ensureArchive(); render(); };
$("#ooBtn").onclick = ()=>{ officialOnly = !officialOnly; $("#ooBtn").classList.toggle("active", officialOnly); shown = PAGE_SIZE; ensureArchive(); render(); };
$("#loadMore").onclick = ()=>{ shown += PAGE_SIZE; ensureArchive(); render(); };
document.querySelectorAll(".lang-toggle span").forEach(s=> s.onclick = ()=> switchLang(s.dataset.l));

// Pop-up panels: any element with data-open="<dialog id>" opens that panel (nav buttons, the footer link).
document.addEventListener("click", e=>{
  const opener = e.target.closest("[data-open]");
  if (opener) { const d = document.getElementById(opener.dataset.open); if (d && !d.open) d.showModal(); }
});
document.querySelectorAll("dialog.panel-modal").forEach(d=>{
  const x = d.querySelector(".about-close"); if (x) x.onclick = ()=> d.close();
  d.addEventListener("click", e=>{ if (e.target===d) d.close(); });   // click outside the panel closes it
});
document.querySelectorAll(".kofi-link").forEach(a=> a.href = KOFI_URL);
// Contact address is assembled here so it never appears as plain text in the page source (keeps spam bots away).
// It runs again after each language switch, because translated panels re-create their links.
function fillContacts(){ document.querySelectorAll(".contact-link").forEach(a=>{ const e = a.dataset.u + "@" + a.dataset.d; a.href = "mailto:" + e; a.textContent = e; }); }
fillContacts();

async function ensureArchive(){
  if (archiveLoaded || archiveLoading) return;
  archiveLoading = true; render();
  try{
    const r = await fetch("data.json", { cache:"no-store" });
    const d = await r.json();
    if (Array.isArray(d.items)){
      const have = new Set(MOVES.map(m=>m.id));
      for (const it of d.items) if (!have.has(it.id)) MOVES.push(it);
    }
    archiveLoaded = true;
  }catch(e){ /* archive stays unloaded; recent still works */ }
  archiveLoading = false; render();
}

async function boot(){
  try{
    const r = await fetch("categories.json", { cache:"no-store" });
    const c = await r.json();
    const norm = x => typeof x==="string" ? {en:x, fr:x} : x;
    if(Array.isArray(c.categories) && c.categories.length) CATEGORIES = c.categories.map(norm);
    if(Array.isArray(c.types) && c.types.length) TYPES = c.types.map(norm);
  }catch(e){}
  computeHues();
  try{
    const r = await fetch("recent.json", { cache:"no-store" });
    const d = await r.json();
    if(Array.isArray(d.items)) MOVES = d.items;
    if(d.totals) TOTALS = d.totals;
  }catch(e){
    try{ const r = await fetch("data.json", { cache:"no-store" }); const d = await r.json(); if(Array.isArray(d.items)) MOVES = d.items; archiveLoaded = true; }catch(e2){}
  }
  applyLang(); buildChips(); buildTypes(); render();
}
boot();
