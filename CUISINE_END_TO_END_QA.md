# Cuisine End-to-End QA

**Date:** 2026-11-18  
**Label:** Simulated + automated unit smoke — not a substitute for live multi-account prod QA.

## Automated

| Suite | Result |
| --- | --- |
| `backend/test/chef-turn.test.js` | 14 passing |
| Node smoke: community message store | Pass (send, list, self-block) |
| Node smoke: compound Jacinta message intent | Pass |

## Persona simulations (critique)

| Persona | Journey | Risk noted |
| --- | --- | --- |
| Beginner | Pantry empty → add → cook | Needs clear empty-state (present) |
| Busy parent | 30-min dinner via Chloe | Local surprise path; agent if clarify fails |
| Voice user | Chloe Mode mic | Browser permission failures |
| Returning user | Friends + message | Must be signed in; confirm gate |
| Allergy-aware | Clarify before cook | Session allergy ask path exists |
| Slow mobile | Agent turns | Still network-bound |

## Post-deploy smoke checklist (gamma hard-refresh)

- [ ] My Pantry loads; What can I cook? navigates
- [ ] Chloe: “What do you think I can cook tomorrow?” → planning, not bogus title
- [ ] Signed-in: friends count; message confirm → delivered only after yes
- [ ] Explore search still opens recipes
- [ ] Dock Sound-on speaks after text

## Failures / residual

- Full 14-persona live study not run.
- Creator Studio publish loop not re-run this wave.
