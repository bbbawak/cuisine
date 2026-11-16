# Worldwide source register: what the 8,900 are

Generated 2026-11-16T07:11:13.286Z by `scripts/source-inventory.mjs` from `source_leads.csv`. Read-only. No recipe page was fetched; one public robots.txt was fetched for each of the top 60 domains.

## The answer to "domains, recipe pages or extracted recipes?"

**Neither of the three exactly. They are search-result URLs ("source leads").** The register holds **9,336 country-by-search associations** that resolve to **8,342 distinct URLs** on **2,649 distinct domains**, across 199 countries and territories. The package's own README says they are unreviewed, "NOT counts of dishes, tested recipes, cookbooks, or reusable images". **Reviewed full recipes: 1. Images collected: 0.** So "8,900" (the figure you quoted) is closest to the 8,342 URLs; it is not 8,342 recipes and not 2,649 sites worth crawling.

## What the URLs are
| Kind of URL | URLs | Share |
|---|---:|---:|
| other website (unclassified) | 4494 | 53.9% |
| reference / catalogue entry | 1537 | 18.4% |
| PDF document | 1477 | 17.7% |
| social / video | 444 | 5.3% |
| book retail listing | 220 | 2.6% |
| institution / academic | 170 | 2.0% |

By URL pattern only (a hint, not a classification): 1,222 look like a single recipe page; 234 look like a category, tag, search or archive page. The rest are unclassified.

301 URLs appear under more than one country. 1,984 of 2,649 domains contribute exactly one URL, so most of the register is a long tail of single pages, not a few crawlable sites.

## Review and rights status recorded in the package
| Field | Value | Associations |
|---|---|---:|
| status | Search-discovered; relevance and recipe accuracy unreviewed | 9336 |
| image_status | Not collected | 9336 |
| reuse_permission | Not established | 9336 |
| search_type | Cookbook search | 4572 |
| search_type | Recipe search | 4764 |

Every row is search-discovered and unreviewed, and reuse permission is "Not established" for all of them. Nothing in this package grants permission to copy recipe text, photographs or book pages.

## Top 30 domains
| Domain | URLs | Countries | Kind |
|---|---:|---:|---|
| en.wikipedia.org | 1087 | 192 | reference / catalogue entry |
| world.food | 525 | 134 | other website (unclassified) |
| reddit.com | 391 | 113 | social / video |
| recettesafricaines.com | 245 | 29 | other website (unclassified) |
| books.google.com | 244 | 119 | reference / catalogue entry |
| copperapp.app | 132 | 103 | other website (unclassified) |
| nationaldishrecipes.com | 131 | 69 | other website (unclassified) |
| fabulousfusionfood.com | 104 | 55 | other website (unclassified) |
| foodandwine.com | 90 | 73 | other website (unclassified) |
| theguardian.com | 84 | 72 | other website (unclassified) |
| fr.wikipedia.org | 78 | 57 | reference / catalogue entry |
| bookshop.org | 74 | 54 | book retail listing |
| stevensbooks.com | 60 | 52 | other website (unclassified) |
| bonappetit.com | 55 | 54 | other website (unclassified) |
| youtube.com | 48 | 35 | social / video |
| abebooks.com | 47 | 32 | book retail listing |
| apnews.com | 47 | 38 | other website (unclassified) |
| simonandschuster.com | 45 | 37 | other website (unclassified) |
| phaidon.com | 39 | 22 | other website (unclassified), PDF document |
| savoryliferecipes.com | 37 | 22 | other website (unclassified) |
| epicurious.com | 35 | 33 | other website (unclassified) |
| allrecipes.com | 34 | 33 | other website (unclassified) |
| 196flavors.com | 34 | 31 | other website (unclassified) |
| es.wikipedia.org | 32 | 20 | reference / catalogue entry |
| cntraveler.com | 31 | 38 | other website (unclassified) |
| newyorker.com | 29 | 29 | other website (unclassified) |
| pageturnercookbooks.com | 29 | 26 | other website (unclassified) |
| penguinrandomhouse.com | 29 | 23 | other website (unclassified) |
| marymartin.com | 28 | 18 | PDF document, other website (unclassified) |
| vogue.com | 26 | 29 | other website (unclassified) |

## robots.txt of the top domains (permission signal only; not a licence)
| Domain | URLs | robots.txt | Disallows all for `*` | Blocks AI crawlers | Crawl-delay |
|---|---:|---|---|---|---|
| en.wikipedia.org | 1087 | 200 | no | none named | - |
| world.food | 525 | 200 | no | gptbot, ccbot, claudebot, anthropic-ai, google-extended, bytespider | - |
| reddit.com | 391 | 200 | yes | none named | - |
| recettesafricaines.com | 245 | 200 | no | none named | - |
| books.google.com | 244 | 200 | no | none named | - |
| copperapp.app | 132 | 200 | no | none named | - |
| nationaldishrecipes.com | 131 | 200 | no | gptbot, ccbot, claudebot, anthropic-ai, google-extended, bytespider | - |
| fabulousfusionfood.com | 104 | 200 | no | none named | - |
| foodandwine.com | 90 | 200 | no | ccbot, claudebot, anthropic-ai, google-extended, perplexitybot, bytespider | - |
| theguardian.com | 84 | 200 | no | ccbot, claudebot, anthropic-ai, perplexitybot, bytespider | - |
| fr.wikipedia.org | 78 | 200 | no | none named | - |
| bookshop.org | 74 | 200 | no | gptbot, ccbot, claudebot, google-extended, perplexitybot, bytespider | - |
| stevensbooks.com | 60 | 200 | no | gptbot, ccbot, claudebot, anthropic-ai, google-extended, bytespider | - |
| bonappetit.com | 55 | 200 | no | ccbot, claudebot, google-extended, perplexitybot, bytespider | - |
| youtube.com | 48 | 200 | no | none named | - |
| abebooks.com | 47 | 200 | no | none named | - |
| apnews.com | 47 | 200 | no | gptbot, ccbot, claudebot, anthropic-ai, perplexitybot | - |
| simonandschuster.com | 45 | 200 | no | none named | - |
| phaidon.com | 39 | 200 | no | none named | - |
| savoryliferecipes.com | 37 | 200 | no | none named | - |
| epicurious.com | 35 | 200 | no | ccbot, claudebot, google-extended, perplexitybot, bytespider | - |
| allrecipes.com | 34 | 200 | no | ccbot, claudebot, anthropic-ai, google-extended, perplexitybot, bytespider | - |
| 196flavors.com | 34 | 200 | yes | none named | 120 |
| es.wikipedia.org | 32 | 200 | no | none named | - |
| cntraveler.com | 31 | 200 | no | ccbot, claudebot, google-extended, perplexitybot, bytespider | - |
| newyorker.com | 29 | 200 | no | ccbot, claudebot, google-extended, perplexitybot, bytespider | - |
| pageturnercookbooks.com | 29 | 200 | no | none named | 30 |
| penguinrandomhouse.com | 29 | 200 | no | none named | - |
| marymartin.com | 28 | unreachable (TypeError) | n/a | none named | - |
| vogue.com | 26 | 200 | no | ccbot, claudebot, google-extended, perplexitybot, bytespider | - |
| spintheglobeofficial.com | 26 | 200 | no | none named | - |
| seriouseats.com | 25 | 200 | no | ccbot, claudebot, anthropic-ai, google-extended, perplexitybot, bytespider | - |
| app.ckbk.com | 25 | 200 | no | none named | - |
| static1.squarespace.com | 25 | 404 | n/a | none named | - |
| goodreads.com | 24 | 200 | no | gptbot, ccbot | - |
| kitchentomytable.com | 23 | 200 | no | none named | - |
| scribd.com | 23 | 200 | no | ccbot, claudebot, bytespider | - |
| bloomsbury.com | 20 | 200 | no | gptbot | - |
| washingtonpost.com | 19 | 200 | no | ccbot, claudebot, anthropic-ai, perplexitybot, bytespider | - |
| kitchenartsandletters.com | 18 | 200 | no | none named | - |
| elpais.com | 18 | 200 | no | ccbot, claudebot, perplexitybot, bytespider | - |
| tuttlepublishing.com | 18 | 200 | no | none named | - |
| kitchenpause.com | 17 | 200 | no | none named | - |
| rizzoliusa.com | 17 | 200 | no | none named | - |
| books.apple.com | 16 | 200 | no | none named | - |
| academia.edu | 15 | 200 | yes | gptbot, google-extended | - |
| thriftbooks.com | 15 | 200 | no | none named | - |
| business.walmart.com | 15 | 200 | no | none named | - |
| interlinkbooks.com | 15 | 200 | no | gptbot, ccbot, claudebot, anthropic-ai, google-extended, bytespider | - |
| ft.com | 14 | 200 | no | ccbot, claudebot, anthropic-ai, google-extended, perplexitybot, bytespider | 1 |
| eatyourbooks.com | 14 | 429 | n/a | none named | - |
| lemonde.fr | 12 | 200 | no | ccbot, claudebot, anthropic-ai, google-extended, bytespider | - |
| bakukitchen.com | 12 | 200 | no | ccbot, anthropic-ai, google-extended | - |
| fao.org | 12 | 200 | no | none named | - |
| play.google.com | 12 | 200 | no | none named | - |
| visitandorra.com | 12 | 200 | no | none named | - |
| my-gambia.com | 11 | 200 | no | none named | - |
| thespruceeats.com | 11 | 200 | no | ccbot, claudebot, anthropic-ai, google-extended, perplexitybot, bytespider | - |
| penguinrandomhouseretail.com | 11 | 200 | no | none named | - |
| publishing.hardiegrant.com | 11 | 200 | no | none named | - |

Of 60 domains checked: 3 disallow every path for all crawlers; 25 name at least one AI crawler and block it; 3 gave no readable robots.txt. robots.txt says what automated fetching the site allows. It does not say who owns the recipe text or photographs, and terms of service can be stricter.

## Coverage
Thinnest countries by lead count: Thailand (13), Mozambique (17), France (19), Italy (22), Hungary (23), United Kingdom (24), Taiwan (25), Cuba (26), Mexico (26), Saint Kitts and Nevis (26), Brazil (27), Equatorial Guinea (28). No country is marked complete in the package, and a lead count says nothing about how many dishes a country has.

## What the ingestion design should therefore be (design only; nothing is built or fetched)
1. **Treat the register as a work queue of leads, not content.** Store each URL with its country associations, discovered-by search, kind (above), and a review state starting at `unreviewed`.
2. **Triage before any fetch.** Drop retail listings and social posts (they hold no usable recipe), keep PDFs and institution pages for human reading, and rank single-recipe pages from domains whose robots.txt and terms allow it.
3. **No copying of text or photographs.** Rights are "Not established" everywhere. Use a source to learn a dish (name, region, ingredient list, method outline), then write the recipe independently, as the package itself requires. Record page-level provenance and the source URL.
4. **Per-domain permission record** (robots.txt result, terms URL, a person’s decision, date) before any automated fetch of that domain, and a per-domain rate limit.
5. **Dedupe by canonical URL and by dish/alias**, and keep regional versions separate (the package’s own rule).
6. **Gates:** discovered → triaged → permitted → read by a person → drafted independently → editorially reviewed → image decision. A recipe reaches the app only after the last gate, with its sources and review state shown.
7. **Cost control:** extraction by a model runs only on URLs that passed `permitted` and only after an approved budget.

## Limits
- Kind classification is by domain and URL pattern. "Other website" is unclassified, not recipe pages.
- robots.txt was read for the top domains only; the long tail is unchecked.
- Titles in the register can carry unverified claims ("authentic", "tested"); they are not evidence.
