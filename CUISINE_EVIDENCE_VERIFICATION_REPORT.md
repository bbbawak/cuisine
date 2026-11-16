# Evidence verification report (`evidence.v1.json`)

Run date: 2026-11-10. Source read: English Wikipedia MediaWiki API (no key, no cost). Nothing was deployed. `CUISINE_BASELINE_REPORT.md` was not edited.

## Verdict

**The audit completed, and the original evidence did not pass.** It was complete in count (564 of 564) and wrong in substance: tiers were populated, but some were not supported by the pages behind them. I fixed the check, repaired the pointers I could confirm, and re-verified. The result below passes the completeness and consistency checks. It does not pass a "fully supported" check: 24 dishes need a human decision and 60 have no usable Wikipedia evidence.

## Exact counts

| Measure | Before (original file) | After (repaired, independently re-read) |
|---|---:|---:|
| Dishes in ground truth | 564 | 564 |
| Evidence records present | 564 | 564 |
| Missing or duplicate or extra evidence records | 0 | 0 |
| Unique dish ids | 564 | 564 |
| Tier A | 439 | 456 |
| Tier B | 67 | 48 |
| Tier C | 58 | 60 |
| Stored status differs from an independent live read | not measured | **0 of 564** |
| Corrupt or half-written files | 0 | 0 (no `.tmp` files left) |

Independent verdicts after the repair (`benchmark/results/evidence-integrity/result.json`):

| Verdict | Dishes | Meaning |
|---|---:|---|
| Verified A | 438 | Page defines a food, names the dish or an alias, and names an asserted country |
| Verified B, identity only | 42 | Page defines and names the dish; no asserted country named |
| **Needs manual review** | **24** | 18 A and 6 B. Every one is a case of several benchmark dishes resting on one page (see below) |
| **No usable evidence** | **60** | 30 not found, 19 page does not name the dish, 8 page is another subject, 3 disambiguation |
| Mismatch with live read | 0 | |
| Not read | 0 | |

Tier changes caused by the repair, per dish: A→A 426, B→B 46, C→C 33, **A→C 13, B→C 14** (27 downgrades), **C→A 23, B→A 7, C→B 2** (32 upgrades, nearly all from corrected Wikipedia titles).

## What was wrong

The original check asked only whether a page exists and names an asserted country or demonym. It did not ask whether the page is about a dish. Pages that were accepted:

| Dish | Original tier | The page actually was |
|---|---|---|
| Tapalapa | B | a town and municipality in Chiapas, Mexico |
| Achu | A | "Achu is a name"; confirmed by a Cameroonian politician |
| Menemen | A | a municipality and district of İzmir, Turkey |
| Dovi | B | an arrondissement in Benin |
| Yassa | B | the Mongol oral law code |
| Griot | B | a West African historian and storyteller |
| La bandera | B | a 2024 Spanish film |
| Kokoda | B | a station town in Papua New Guinea |
| Moros y Cristianos | B | a Spanish festival |
| Karahi | A | a cooking pot |
| Frango piri-piri | A | the piri piri chilli cultivar |
| Tibs | A | the "Ethiopian cuisine" page |
| Lovo | A | the "earth oven" page |

Also: three disambiguation entries (`kapana`, `shuwa`, `bannock`) carried confirmed countries. That was a script bug (countries were computed before the status).

## What I changed

1. `benchmark/lib/page-judge.mjs` (new). A page earns A or B only if its first sentence names a food, the page names the dish or an alias (spelling and joined-word variants allowed), and, for A, an asserted country is written as a proper noun (so "Turkey" counts and "turkey" the bird and "Chile pepper" do not).
2. `benchmark/verify-ground-truth.mjs`. Uses the judge. Adds statuses `wrong-page` and `identity-unconfirmed`. A disambiguation page confirms no country. A checkpoint made under older rules is never reused (`JUDGE` version). It still writes atomically and refuses to overwrite `evidence.v1.json` when incomplete (exit 2).
3. `benchmark/verify-evidence-integrity.mjs` (new). Re-reads every page, recomputes each status, compares it with the stored file, quotes the supporting sentence, and flags shared pages. Writes a checkpoint after every batch and writes results atomically. Exit 0 only if complete and clean, 2 if incomplete, 3 if complete with issues.
4. `benchmark/suggest-titles.mjs` (new). Finds candidate pages by Wikipedia search and applies the same judge. It only suggests. I reviewed each suggestion by hand.
5. `benchmark/ground-truth/dishes.v1.txt`. **37 Wikipedia title pointers corrected.** Dish names, countries, aliases and defining ingredients were not touched. The pre-repair file is `dishes.v1.before-pointer-repair.txt`. Examples: `Tapalapa (bread)`, `Achu (soup)`, `Menemen (food)`, `Yassa (food)`, `Griot (food)`, `Moros y Cristianos (dish)`, `Chicken karahi`, `Gołąbki` for holubtsi.
6. Suggestions I rejected, so they stay unevidenced: Escovitch fish → "Festival (food)" (a different dish), Frango piri-piri → "Cafreal", Poisson cru → "Lomi-lomi salmon", Köttbullar → a company page, and every suggestion that was only a cuisine page.
7. `benchmark/test/evidence.test.mjs` (new, offline, 7 tests, all pass).

The original evidence is kept as `ground-truth/evidence.v1.original-before-judge.json` (also in git at `130cb6c`).

## Interrupted runs: evidence from this session

* First independent run: Wikimedia answered 429, then stopped answering. The script read 200 of 564 pages, exited with code 2, reported `complete: false`, and kept its checkpoint. No pass was recorded.
* Second run resumed from the checkpoint (364 remaining) and finished.
* Pipeline runs used the 45 s and longer 429 back-off and finished each time (three 429 waits in the last run). Each full run takes about 2 to 4 minutes.
* No `.tmp` files remain. A full kill-mid-write drill (sending SIGKILL during a write) was **not** performed; atomic rename is the design, and the incomplete-run behavior above was observed.

## Manual review list (24)

Several benchmark dishes point at one page. This is a question for a culinary reviewer: separate dishes or one dish under several names? Each page does name each dish, so the evidence supports the identity. It does not settle whether the benchmark double-counts.

| Page | Dishes |
|---|---|
| Ugali | sadza, nshima, posho, ugali |
| Moambe chicken | muamba-de-galinha, moambe-chicken |
| Panipuri | pani-puri, fuchka |
| Börek | borek, burek |
| Harees | jareesh, harees (related but possibly distinct) |
| Pilaf | pilau, plov |
| Tzatziki | tarator, tzatziki (a cold soup and a dip may differ) |
| Lūʻau (food) | rourou, palusami |
| Dolma, Stuffed leaves, Sancocho, 'Ota 'ika, Fufu, Fried plantain | dolma; sarma; sancocho and sancocho-panameno; oka; fufu; kelewele |

## No usable evidence (60)

* Not found (30): supakanja, garba, to, cassava-leaves, palm-butter-soup, poulet-dg, kati-kati, beignets-haricots, fouti, liboke, fumbwa, poulet-nyembwe, urojo, mishkaki, zanzibar-pizza, wali-wa-nazi, misir-wat, gomen, mhajeb, ojja, poha, kuku-sabzi, crni-rizot, plokkfiskur, kjotsupa, conch-salad, completo, causa-limena, bori-bori, mumu.
* Page does not name the dish (19): alloco, foutou-banane, doro-wat, tibs, mahshi, lu-rou-fan, kacchi-biryani, luqaimat, draniki, sarmale, verivorst, spanakopita, gemista, kartoffelsalat, kottbullar, escovitch-fish, sancocho-panameno, whitebait-fritters, poisson-cru.
* Page is another subject (8): dovi, frango-piri-piri, tanjia, kalua-pig, la-bandera, asado, kokoda, lovo.
* Disambiguation (3): pap-and-vleis, kapana, shuwa.

These dishes are not claimed to be fake. Many are real, regional dishes that English Wikipedia does not cover or covers under a broader page. This is the point you made: Wikipedia cannot be the authority. Those 60 need a regional or published culinary source, or a verified local creator.

## Limits of this verification

* **Tier A means "the page names an asserted country", not "the dish originates there".** Wikipedia describes Domoda as "a Senegalese dish" and says Tapalapa originates in Senegal. The ground truth lists both under The Gambia. Wikipedia names The Gambia as a place where each is eaten, so both hold tier A for GM. Origin is **not** established, and which country "owns" a dish is not something this audit decides. Gambian dishes need a regional source before any origin claim.
* One source family only. Nothing here verifies a recipe, an ingredient list, or authenticity.
* The judge is a heuristic (first-sentence food nouns, name match). It was tuned against failures I read by hand, so it can still pass a page that mentions the dish but is mainly about something else. The 438 verified A pages were not each read by a person. I read the first sentences of roughly 40 flagged or repaired pages.
* The scoring judge and the integrity script share `page-judge.mjs`. They are independent in fetching and recomputing, not in rules. A bug in the shared rules would hide in both.
* The frozen benchmark `v1` request files (SHA-256 unchanged) carry the earlier tiers. A rebuild as `v2` is needed before benchmark numbers reflect the repaired evidence. I did not rebuild, because that would change the baseline mid-comparison.
* Not run: human culinary review, a second source family, Wikidata cross-check.

## Commands

```
node benchmark/verify-ground-truth.mjs --fresh        # exit 0, 564/564, A 456, B 48, C 60
node benchmark/verify-evidence-integrity.mjs --refetch # exit 3 (complete, 24 review + 60 no evidence), 0 mismatches
node --test benchmark/test/evidence.test.mjs          # 7 pass, 0 fail
node benchmark/suggest-titles.mjs [id ...]            # suggestions only
```

Logs: `benchmark/results/verify-ground-truth-run2.log`, `run3.log`, `evidence-integrity-run1.log` (incomplete, 200 of 564), `run2.log`, `run3.log`.
