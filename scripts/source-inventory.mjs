// Inventory of the worldwide source-research register. Read-only. It reads the CSV from the research package and, optionally,
// fetches one public robots.txt per top domain (a plain GET, one request per domain, polite spacing). It fetches no recipe page.
//   node scripts/source-inventory.mjs /path/to/source_leads.csv [--robots 60]
// Writes docs/CUISINE_SOURCE_INVENTORY.md and benchmark/results/source-inventory.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv.slice(2).find((arg) => !arg.startsWith('--') && /\.csv$/i.test(arg));
if (!file) { console.error('Give the path to source_leads.csv'); process.exit(2); }
const robotsCount = (() => { const at = process.argv.indexOf('--robots'); return at >= 0 ? Number(process.argv[at + 1]) || 0 : 0; })();

function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const [header, ...body] = parseCsv(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const records = body.filter((row) => row.length >= header.length).map((row) => Object.fromEntries(header.map((name, index) => [name, row[index]])));

const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
const RETAIL = /(^|\.)(amazon\.[a-z.]+|kitchenartsandletters\.com|bookshop\.org|barnesandnoble\.com|abebooks\.com|booktopia\.com|kobo\.com|thriftbooks\.com|ebay\.[a-z.]+|etsy\.com|alibris\.com|waterstones\.com|bookdepository\.com|blackwells\.co\.uk|hive\.co\.uk|wordery\.com|powells\.com|indiebound\.org|redshelf\.com|vitalsource\.com|scribd\.com|everand\.com)$/;
const SOCIAL = /(^|\.)(facebook\.com|instagram\.com|youtube\.com|youtu\.be|tiktok\.com|pinterest\.[a-z.]+|reddit\.com|x\.com|twitter\.com|threads\.net|linkedin\.com|quora\.com|medium\.com|tumblr\.com)$/;
const REFERENCE = /(^|\.)(wikipedia\.org|wikimedia\.org|wikidata\.org|wikibooks\.org|wikisource\.org|britannica\.com|goodreads\.com|worldcat\.org|openlibrary\.org|books\.google\.[a-z.]+|google\.[a-z.]+|librarything\.com)$/;
const INSTITUTION = /(\.gov(\.[a-z]{2})?$|\.edu(\.[a-z]{2})?$|\.ac\.[a-z]{2}$|(^|\.)(archive\.org|loc\.gov|fao\.org|unesco\.org|un\.org|who\.int|europa\.eu|jstor\.org|researchgate\.net|academia\.edu|nih\.gov|sciencedirect\.com|springer\.com|frontiersin\.org|mdpi\.com|tandfonline\.com|wiley\.com|cambridge\.org|oup\.com)$)/;
const kindOf = (url) => {
  const h = host(url);
  if (!h) return 'invalid URL';
  if (/\.pdf($|[?#])/i.test(url)) return 'PDF document';
  if (RETAIL.test(h)) return 'book retail listing';
  if (SOCIAL.test(h)) return 'social / video';
  if (REFERENCE.test(h)) return 'reference / catalogue entry';
  if (INSTITUTION.test(h)) return 'institution / academic';
  return 'other website (unclassified)';
};

const byUrl = new Map();
for (const record of records) {
  const url = String(record.url || '').trim();
  if (!byUrl.has(url)) byUrl.set(url, { url, domain: host(url), kind: kindOf(url), countries: new Set(), searchTypes: new Set(), titles: new Set() });
  const item = byUrl.get(url);
  item.countries.add(record.country); item.searchTypes.add(record.search_type); item.titles.add(record.title);
}
const urls = [...byUrl.values()];
const domains = new Map();
for (const item of urls) { if (!domains.has(item.domain)) domains.set(item.domain, { domain: item.domain, urls: 0, kinds: new Set(), countries: new Set() }); const d = domains.get(item.domain); d.urls += 1; d.kinds.add(item.kind); item.countries.forEach((country) => d.countries.add(country)); }
const domainList = [...domains.values()].sort((a, b) => b.urls - a.urls);
const count = (list, key) => list.reduce((acc, item) => { const value = typeof key === 'function' ? key(item) : item[key]; acc[value] = (acc[value] || 0) + 1; return acc; }, {});
const countsBy = (field) => count(records, (row) => row[field] || '(blank)');

// Pages that look like a single recipe versus a landing, listing, search or tag page. A URL pattern is a hint, not a classification.
const recipeLike = urls.filter((item) => /\/(recipe|recipes|receta|recettes|rezept|ricetta|resep|oppskrift|przepis|resepi|tarif|recette|cooking)\b[^?#]*\/[^/?#]+/i.test(item.url) && !/\/(category|tag|search|collection|cuisine|country|page)\//i.test(item.url));
const listingLike = urls.filter((item) => /\/(category|categories|tag|tags|search|collection|collections|cuisine|cuisines|country|page\/\d+|archive|results)\b/i.test(item.url) || /[?&](s|q|search|query)=/.test(item.url));

let robots = [];
if (robotsCount) {
  for (const domain of domainList.slice(0, robotsCount)) {
    const entry = { domain: domain.domain, urls: domain.urls, status: 'unreachable', disallowAll: null, blocksAIBots: [], crawlDelay: null };
    try {
      const response = await fetch(`https://${domain.domain}/robots.txt`, { headers: { 'user-agent': 'cuisine-source-inventory (read-only robots check)' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
      entry.status = String(response.status);
      const text = response.ok && /text|plain/i.test(response.headers.get('content-type') || 'text/plain') ? (await response.text()).slice(0, 200000) : '';
      if (text) {
        const groups = []; let current = null;
        for (const line of text.split(/\r?\n/)) {
          const clean = line.replace(/#.*/, '').trim(); if (!clean) continue;
          const [name, ...rest] = clean.split(':'); const value = rest.join(':').trim();
          if (/^user-agent$/i.test(name)) { if (!current || current.rules.length) { current = { agents: [], rules: [] }; groups.push(current); } current.agents.push(value.toLowerCase()); }
          else if (current) current.rules.push([name.toLowerCase(), value]);
        }
        const star = groups.filter((group) => group.agents.includes('*'));
        entry.disallowAll = star.some((group) => group.rules.some(([name, value]) => name === 'disallow' && value === '/'));
        entry.crawlDelay = star.flatMap((group) => group.rules).find(([name]) => name === 'crawl-delay')?.[1] || null;
        entry.blocksAIBots = ['gptbot', 'ccbot', 'claudebot', 'anthropic-ai', 'google-extended', 'perplexitybot', 'bytespider'].filter((bot) => groups.some((group) => group.agents.includes(bot) && group.rules.some(([name, value]) => name === 'disallow' && value === '/')));
      }
    } catch (error) { entry.status = `unreachable (${String(error.name || error.message).slice(0, 30)})`; }
    robots.push(entry);
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
}

const countryRows = parseCsv(fs.readFileSync(path.join(path.dirname(file), 'country_coverage.csv'), 'utf8').replace(/^\uFEFF/, ''));
const coverage = countryRows.slice(1).filter((row) => row.length > 4).map((row) => ({ region: row[0], country: row[1], cookbook: Number(row[2]), recipe: Number(row[3]), reviewed: Number(row[4]), images: Number(row[5]) }));
const perCountry = coverage.map((row) => ({ ...row, total: row.cookbook + row.recipe })).sort((a, b) => a.total - b.total);
const out = {
  generatedAt: new Date().toISOString(), source: path.basename(file),
  associations: records.length, distinctUrls: urls.length, distinctDomains: domains.size,
  urlsAppearingInSeveralCountries: urls.filter((item) => item.countries.size > 1).length,
  byKind: count(urls, 'kind'), bySearchType: countsBy('search_type'), byStatus: countsBy('status'), byImageStatus: countsBy('image_status'), byReusePermission: countsBy('reuse_permission'),
  recipeLikeUrls: recipeLike.length, listingLikeUrls: listingLike.length,
  domainsWithOneUrl: domainList.filter((d) => d.urls === 1).length, top30Domains: domainList.slice(0, 30).map((d) => ({ domain: d.domain, urls: d.urls, countries: d.countries.size, kinds: [...d.kinds] })),
  countriesCovered: coverage.length, reviewedFullRecipes: coverage.reduce((sum, row) => sum + row.reviewed, 0), imagesCollected: coverage.reduce((sum, row) => sum + row.images, 0),
  thinnestCountries: perCountry.slice(0, 12), robots,
};
fs.writeFileSync(path.join(root, 'benchmark/results/source-inventory.json'), `${JSON.stringify(out, null, 1)}\n`);

const pct = (n, total) => `${((n / total) * 100).toFixed(1)}%`;
const table = (obj, total) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([key, value]) => `| ${key} | ${value} | ${pct(value, total)} |`).join('\n');
const md = [
  '# Worldwide source register: what the 8,900 are', '',
  `Generated ${out.generatedAt} by \`scripts/source-inventory.mjs\` from \`${out.source}\`. Read-only. No recipe page was fetched${robotsCount ? `; one public robots.txt was fetched for each of the top ${robotsCount} domains` : ''}.`, '',
  '## The answer to "domains, recipe pages or extracted recipes?"', '',
  `**Neither of the three exactly. They are search-result URLs ("source leads").** The register holds **${out.associations.toLocaleString()} country-by-search associations** that resolve to **${out.distinctUrls.toLocaleString()} distinct URLs** on **${out.distinctDomains.toLocaleString()} distinct domains**, across ${out.countriesCovered} countries and territories. The package's own README says they are unreviewed, "NOT counts of dishes, tested recipes, cookbooks, or reusable images". **Reviewed full recipes: ${out.reviewedFullRecipes}. Images collected: ${out.imagesCollected}.** So "8,900" (the figure you quoted) is closest to the ${out.distinctUrls.toLocaleString()} URLs; it is not ${out.distinctUrls.toLocaleString()} recipes and not ${out.distinctDomains.toLocaleString()} sites worth crawling.`, '',
  '## What the URLs are', '| Kind of URL | URLs | Share |', '|---|---:|---:|', table(out.byKind, urls.length), '',
  `By URL pattern only (a hint, not a classification): ${out.recipeLikeUrls.toLocaleString()} look like a single recipe page; ${out.listingLikeUrls.toLocaleString()} look like a category, tag, search or archive page. The rest are unclassified.`, '',
  `${out.urlsAppearingInSeveralCountries.toLocaleString()} URLs appear under more than one country. ${out.domainsWithOneUrl.toLocaleString()} of ${out.distinctDomains.toLocaleString()} domains contribute exactly one URL, so most of the register is a long tail of single pages, not a few crawlable sites.`, '',
  '## Review and rights status recorded in the package', '| Field | Value | Associations |', '|---|---|---:|',
  ...[['status', out.byStatus], ['image_status', out.byImageStatus], ['reuse_permission', out.byReusePermission], ['search_type', out.bySearchType]].flatMap(([field, values]) => Object.entries(values).map(([value, n]) => `| ${field} | ${value} | ${n} |`)), '',
  'Every row is search-discovered and unreviewed, and reuse permission is "Not established" for all of them. Nothing in this package grants permission to copy recipe text, photographs or book pages.', '',
  '## Top 30 domains', '| Domain | URLs | Countries | Kind |', '|---|---:|---:|---|', ...out.top30Domains.map((d) => `| ${d.domain} | ${d.urls} | ${d.countries} | ${d.kinds.join(', ')} |`), '',
  ...(robots.length ? ['## robots.txt of the top domains (permission signal only; not a licence)', '| Domain | URLs | robots.txt | Disallows all for `*` | Blocks AI crawlers | Crawl-delay |', '|---|---:|---|---|---|---|', ...robots.map((r) => `| ${r.domain} | ${r.urls} | ${r.status} | ${r.disallowAll === null ? 'n/a' : r.disallowAll ? 'yes' : 'no'} | ${r.blocksAIBots.join(', ') || 'none named'} | ${r.crawlDelay || '-'} |`), '',
    `Of ${robots.length} domains checked: ${robots.filter((r) => r.disallowAll).length} disallow every path for all crawlers; ${robots.filter((r) => r.blocksAIBots.length).length} name at least one AI crawler and block it; ${robots.filter((r) => !/^2/.test(r.status)).length} gave no readable robots.txt. robots.txt says what automated fetching the site allows. It does not say who owns the recipe text or photographs, and terms of service can be stricter.`, ''] : []),
  '## Coverage', `Thinnest countries by lead count: ${out.thinnestCountries.map((row) => `${row.country} (${row.total})`).join(', ')}. No country is marked complete in the package, and a lead count says nothing about how many dishes a country has.`, '',
  '## What the ingestion design should therefore be (design only; nothing is built or fetched)',
  '1. **Treat the register as a work queue of leads, not content.** Store each URL with its country associations, discovered-by search, kind (above), and a review state starting at `unreviewed`.',
  '2. **Triage before any fetch.** Drop retail listings and social posts (they hold no usable recipe), keep PDFs and institution pages for human reading, and rank single-recipe pages from domains whose robots.txt and terms allow it.',
  '3. **No copying of text or photographs.** Rights are "Not established" everywhere. Use a source to learn a dish (name, region, ingredient list, method outline), then write the recipe independently, as the package itself requires. Record page-level provenance and the source URL.',
  '4. **Per-domain permission record** (robots.txt result, terms URL, a person’s decision, date) before any automated fetch of that domain, and a per-domain rate limit.',
  '5. **Dedupe by canonical URL and by dish/alias**, and keep regional versions separate (the package’s own rule).',
  '6. **Gates:** discovered → triaged → permitted → read by a person → drafted independently → editorially reviewed → image decision. A recipe reaches the app only after the last gate, with its sources and review state shown.',
  '7. **Cost control:** extraction by a model runs only on URLs that passed `permitted` and only after an approved budget.', '',
  '## Limits', '- Kind classification is by domain and URL pattern. "Other website" is unclassified, not recipe pages.', '- robots.txt was read for the top domains only; the long tail is unchecked.', '- Titles in the register can carry unverified claims ("authentic", "tested"); they are not evidence.',
].join('\n');
fs.writeFileSync(path.join(root, 'docs/CUISINE_SOURCE_INVENTORY.md'), `${md}\n`);
console.log(md.slice(0, 6000));
