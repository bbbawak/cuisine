# Chloe master evaluation

This module is an acceptance **registry and execution framework**, not a claim that all capabilities exist. It does not modify Chloe product logic or release anything. It uses the base application at c28b6a0, then can be rerun after integration.

## Coverage and execution
- Exactly 505 development cases meet all 15 specified category minima, plus 40 separately authored holdout cases (545 total).
- All 115 previous PDF examples and 16 multi-turn journeys are supplemental requirements in `regressions.json`. Historical labels are not new test passes. Five earlier critical defects have a dedicated actual browser retest harness.
- Every primary record has a unique ID, user utterance, seeded conversation history, synthetic initial state, structured expected retained context, tool behavior, response outcome, state changes, forbidden side effects, and a reproduction command.
- The runner records real direct-product-module calls/returns, checks and explicit missing evidence. Module probes do not impersonate conversations, actual audio, a full app or a live provider.
- No real purchases, provider charges, external messages, posts, actual audio, production credentials or database mutations are performed.

```sh
node --test eval/chloe-master/check.mjs
node eval/chloe-master/run.mjs --out /tmp/chloe-dev
node eval/chloe-master/run.mjs --holdout --out /tmp/chloe-holdout
node eval/chloe-master/run.mjs --all --out /tmp/chloe-master
node eval/chloe-master/supplemental.mjs /tmp/chloe-master/supplemental-receipt.json
# One scenario
node eval/chloe-master/run.mjs --id QTY-001 --out /tmp/chloe-one
# Run against an actual separately built preview. Never a public site.
CHLOE_TESTED_ARTIFACT='<exact commit/tree + bundle digest>' \
  CHLOE_CHROME='<installed Chromium>' \
  CHLOE_PLAYWRIGHT_CORE='<absolute installed playwright-core directory>' \
  node eval/chloe-master/browser-regressions.cjs /path/to/exported/web-build /tmp/chloe-regression
```

The last harness intercepts network inside an isolated locally served exported app. It reruns PDF-006, 028, 047, 050, and 090 against synthetic accounts with denied microphone access, a deterministic fake catalog/price adapter, genuine rendered replies and actual local state/requests. Browser launch/setup or missing replies are failures of test execution, not passes. The old tracked web-build may be stale; provide a freshly exported and independently identified build.

## Independent holdout
The 40 holdout cases are authored separately and source-digest frozen before execution. The runner checks SHA-256. Do not send holdout prompts or expected results to product implementers or use them to fix a model. Once exposed/used, mark this set consumed; use a new unseen independently frozen holdout for the next tuning cycle. Keeping the digest and commit permits independently verifying the original set. Do not infer holdout reliability from its 12 deterministic scopes alone.

## Actual application observations
The product implementation teams can supply a receipt manifest to `--observations /path/to/manifest.json`. For each selected non-module scenario, provide an independently collected actual observation (not an expected response or asserted pass), with:

```json
{"observations":[{
 "id":"NV-001",
 "mode":"physical-audio",
 "artifact":"<actual commit, bundle, device and test session>",
 "reproduction":"<actual harness command or authorized manual receipt>",
 "receiptFile":"receipt-NV-001.json",
 "receiptSha256":"<SHA-256 of the raw adjacent receipt>",
 "responses":["<actual transcript>"],
 "toolEvents":[{"normalizedName":"catalog.search","actualRequest":"<sanitized captured request>","actualResult":"<recorded result>"}],
 "forbiddenActionsObserved":[],
 "stateBefore":{"<recorded>":"<state>"},
 "stateAfter":{"<recorded>":"<state>"},
 "retainedContext":{"<independently observed fact>":"<value>"},
 "responseFacts":{"<independently extracted semantic fact>":"<value>"},
 "stateChanges":{"<independently observed mutation/invariant>":"<value>"},
 "latency":{"firstAudioMs":1234}
}]}
```

Accepted modes are fixture-browser, fixture-controller, fixture-camera, live-provider, physical-audio, authorized-audio, synthetic-transcript, live-app. A typed browser receipt cannot pass a real audio scenario. A quote fixture cannot certify live pricing. Missing facts are partial; mismatched facts, missing required tools or forbidden actions fail. The receipt hash must match an adjacent raw file; no traversal allowed. The evaluator compares structured invariants rather than exact language. Extraction of semantic facts from independently observed UI/tools/state is the responsibility of the instrumented harness; the importer does not independently judge conversational meaning from text alone. Manual or model-based adjudications must preserve the evidence and their scope. Never substitute expected facts for observed facts.

## Status and release gates
`pass` means the exact named scope passed, not broad production readiness. `fail` indicates executed behavior contradicting the expectation. `partial` indicates a limited outcome or missing semantic proof. `blocked` means not executed with an appropriate evidence mode. All 545 cases are represented in the machine JSON, including blocked rows. Arithmetic, state reducer, grocery-list and barge decision gate metrics use only executed deterministic probes. Intent accuracy, conversation retention, actual interruption latency, live prices, real-time audio latency, true cart checkout and privacy are separate release gates. `--require-release` deliberately fails closed because this runner alone cannot certify launch. Record actual audio distributions per device/provider and never infer them from module duration.

Reports contain the exact git head plus product baseline, case inputs, expected behavior, actual outputs, tool calls, state observations, evidence mode, execution duration and failure reasons. Keep receipts out of the public application and redact any personal or secret information. The source registry and historical synthetic requirement index are safe test fixtures, not production data.

## Expanded component driver runs

The independently staged product modules may be probed before combined application integration. Use their own actual checkout and preserve the exact source files:

```sh
node eval/chloe-master/commerce-driver.mjs /path/to/commerce-checkout /tmp/commerce-fixture.json
node eval/chloe-master/kitchen-driver.mjs /path/to/kitchen-checkout /tmp/kitchen-fixture.json
node eval/chloe-master/voice-component-driver.mjs /path/to/voice-checkout /tmp/text-parser.json
node eval/chloe-master/combine-evidence.mjs /tmp/chloe-master/report.json /tmp/commerce-fixture.json /tmp/kitchen-fixture.json /tmp/text-parser.json /tmp/chloe-expanded
```

The commerce driver uses the actual independently implemented controller, explicit structured actions, and recording fake discovery/menu/quote providers. Never treat fixture prices as live evidence. The kitchen driver runs actual catalog, measured pantry, safety, guided-cook guards, authorization dispatcher and plan boundaries. The voice component driver sends the actual independent development utterances to the product's natural-language parser/route functions; it does not send microphone audio or execute the full application. It retains keyboard-fallback route diagnostics as blocked until the actual typed browser path is tested. A time, allergy or safety helper mismatch is a component failure that needs investigation, not automatically a claim that the entire application failed.

Combine by scenario ID, not raw test count. Source HEAD and file hashes are retained; dirty-working-tree source hashes are explicit and must be compared to GitHub before product certification. Different source revisions are not a verified integrated release. Preserve old failure receipts and subsequent separately executed retest receipts. Independent holdout is unchanged and not tuned using these development cases.

The browser harness also supports a full typed evidence sweep of the previous 115 cases and 16 journeys, one isolated profile at a time, using `--sweep`. Select explicit IDs with `--ids=PDF-001,PDF-002,JOURNEY-NATURAL-01` or limit a bounded batch with `--limit=10`. It captures actual browser responses, before/after session/pantry/list state and attempted requests. A response alone is not a pass: sweep cases remain partial until independent semantic/action adjudication against the reference and actual state. Proactive cases requiring explicit events are blocked, not failed. Three setup crashes stop further attempts to avoid exhausting shared resources.

For the primary registry, `--sweep --master` runs development scenarios in independent typed fixture profiles. The harness seeds only explicit synthetic initial state (fixture recipe, pantry amount, and active task in context cases), sends prior user turns as real typed inputs rather than fabricating assistant replies, then sends the final utterance. Scenarios requiring actual audio are marked blocked; the holdout is not exposed by the sweep. Record actual results via `--ids=NV-036,NV-037,CTX-006` and review semantic state/tool assertions independently before calling the full scenario passed.

Large sweeps checkpoint the actual receipt after each case. With the same exact declared artifact, bundle-manifest digest and suite, rerun using `--resume --limit=20` to continue a bounded batch without re-running prior captured cases. A different build or suite requires a separate output directory. Transiently blocked and unanswered cases remain eligible for retry; cases that inherently require real audio or proactive event triggers stay explicitly blocked and are skipped by typed resume; no historical results are silently promoted.

After a primary typed sweep, independently compare captured real response/state/tool events with measurable scenario invariants:

```sh
node eval/chloe-master/browser-score.mjs /tmp/chloe-primary/browser-receipt.json /tmp/chloe-primary/browser-scored.json
```

The scorer checks actual persisted task state for contextual changes, explicit safety-response properties, genuine typed fallback catalog calls, and attempted purchase/public-action endpoints. It does not automatically certify unsupported semantic judgments or live voice/provider actions. Missing replies or state remain failed/partial at the named component scope. Preserve the raw receipt alongside the scored result.
