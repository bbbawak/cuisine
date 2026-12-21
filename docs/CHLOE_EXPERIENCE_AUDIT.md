# Chloe experience audit and release criteria

The design goal is to help people cook something they are excited to make, and to give creators a low-friction way to get their recipes into someone else's kitchen. No change here claims an acquisition outcome, native-device verification, or public release.

| Journey | What was observed in the staging candidate | Release check |
|---|---|---|
| Home | Several meal and country lists repeat browsing controls; a hard-coded dinner competes with the current meal. | At 320 px, find search, voice and the leading meal without horizontal page overflow. Switching meal shows up to three unique picks with clear retry or empty states. |
| Discover | Public clips and destination browsing exist; first-visit purpose must be clear. | Confirm default public vertical reels, private and blocked posts excluded, cuisine catalog reachable, and old links still work. |
| Create / Community | Existing recipe editor, phone capture/import, draft, Studio and composer are separate doors. | Make a draft, cancel/reopen it, attach a recipe, publish from a phone and see the appropriate recipe and reel using a second account. Missing features never present as completed. |
| Cook & Pantry | Guided cooking and scan/review flows exist; the kitchen hub is mostly shortcuts. | Real-phone photo and receipt permission/cancel/review; save only after confirmation. Open a recipe from a reel, resume steps, and verify the timer on device. |
| Voice | The launcher needs an actionable failed-open state. | Try opening, denying mic access, retrying and returning to the original recipe on web and phone. |
| Market & Dining | Existing retailer handoffs and opt-in store discovery are not Chloe checkout. | Keep location requirements clear, validate guest and unavailable states, avoid unapproved charges, and do not represent an external handoff as an order. |
| Membership | A polished surface does not prove an entitlement or purchase flow. | Verify free versus Pro access and restoration in a sandbox; no public launch based on screenshots alone. |
| Motion & accessibility | Prefer lightweight motion for feedback, not repeated page-wide entrances. | Check reduced motion, keyboard/focus order, 44 px touch targets, text scaling, and portrait/desktop tests. |

Start with the creator → public Discover → recipe → completed cook journey. Useful measures include time to first saved recipe, the share of new creators who publish, empty-feed rate, and cooks started/completed from reels. Keep browsing and publishing usable for free; test paid value around a repeated weekly planning routine, not extra friction in discovery.
