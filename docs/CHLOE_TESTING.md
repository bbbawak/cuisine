# Running Chloe's tests

Install once: `npm ci`, `npm ci --prefix backend`, `npm ci --prefix e2e`. Browser tests also need Google Chrome.

| Command | What it checks |
|---|---|
| `npm test` or `npm run test:unit` | Rules and replies, without a server |
| `npm run test:integration` | The real API and a real temporary database |
| `npm run test:security` | Two accounts, sessions, signed messages, hostile input |
| `npm run test:missions` | The fifteen shopper missions |
| `npm run test:performance` | 100 requests at once on this computer |
| `npm run test:e2e` | Chloe in Chrome at phone size |
| `npm run test:all` | All of the above |
| `npm run typecheck`, `npm run test:design`, `npm run build:web` | Types, design rules, production build |
| `npm run report:chloe` | Builds the readiness report from the latest results |

Each command exits with an error if anything failed. Results are saved in `test-results/`.

The tests blank the store, map and ordering keys, so they can't buy anything. Stores, prices and cards are made up. A pass does not prove that a live provider works. The spoken test, `scripts/chloe-voice-check.cjs`, uses real speech and the real voice service, so it costs a little and is run by hand.
