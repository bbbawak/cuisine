# Chloe user questions — Dec 27 sweep

Typed to Chloe in Chrome, one conversation in this order, the way a user would. "Live before" is
https://chefbuddy-gamma.vercel.app at fb02741b. "After fix" is the local build with this commit's changes.
Script: scratchpad `usertest.cjs` (Playwright, Chrome, no sign-in, mic not granted).

| # | Group | Question | Live before | After fix |
|---|---|---|---|---|
| 1 | Getting started | Hi Chloe | ✅ greeting | ✅ |
| 2 | Getting started | What can you help me with? | ❌ "not a recipe request" | ✅ explains what she does |
| 3 | Deciding | What should I cook tonight? | ✅ 3 varied ideas | ✅ |
| 4 | Deciding | Something quick under 30 minutes | ✅ | ✅ |
| 5 | Deciding | Give me a vegetarian dinner idea | ✅ | ✅ |
| 6 | Deciding | I want something spicy | ✅ | ✅ |
| 7 | Deciding | What is a good Thanksgiving side dish? | ✅ | ✅ |
| 8 | Deciding | Suggest a healthy breakfast | ✅ | ✅ |
| 9 | Cuisines | Show me Nigerian food | ❌ server error, generic line | ✅ Nigerian dishes |
| 10 | Cuisines | What is a classic Italian dish? | ✅ | ✅ |
| 11 | Cuisines | Tell me about Ethiopian cuisine | ❌ "not a recipe request" | ✅ |
| 12 | Cuisines | Show me Mexican recipes | ⚠️ one card only | ✅ several recipes |
| 13 | Cuisines | What is jollof rice? | ✅ | ✅ |
| 14 | Cuisines | Find a Japanese recipe | ✅ | ✅ |
| 15 | Recipe | Show me jollof rice | ✅ card | ✅ |
| 16 | Recipe | What are the ingredients? | ❌ "not a recipe request" | ✅ from the card |
| 17 | Recipe | Make it for 2 | ✅ | ✅ |
| 18 | Recipe | How long does it take? | ❌ refused (then 30–40 min, wrong) | ✅ 65 min, matches card |
| 19 | Recipe | How do I make it? | ✅ scaled to 2 | ✅ |
| 20 | Recipe | Next step / Repeat that / Go back | ✅ | ✅ |
| 21 | Recipe | What can I prep ahead? | ❌ "not a recipe request" | ✅ |
| 22 | Recipe | Can I substitute the tomato paste? | ❌ "not a recipe request" | ✅ |
| 23 | Timers | Set a timer for 10 minutes / How much time is left? / Cancel the timer | ✅ | ✅ |
| 24 | Kitchen help | How do I know when chicken is done? | ❌ "not a recipe request" | ✅ 165°F |
| 25 | Kitchen help | What can I use instead of eggs? | ❌ "not a recipe request" | ✅ |
| 26 | Kitchen help | How many cups are in a pint? | ❌ "not a recipe request" | ✅ 2 |
| 27 | Kitchen help | How do I keep rice from getting mushy? | ❌ "not a recipe request" | ✅ |
| 28 | Kitchen help | How long can cooked rice stay in the fridge? | ❌ (model said 4–6 days) | ✅ 3–4 days (USDA) |
| 29 | Fridge | I have eggs, spinach and onions. What can I cook? | ❌ garbled "keep … what can i cook? in mind" | ✅ suggests a dish |
| 30 | Shopping | Add milk, eggs and bread to my grocery list | ✅ (❌ after an allergy) | ✅ also after an allergy |
| 31 | Shopping | Add two onions / What is on my grocery list? | ✅ (❌ after an allergy) | ✅ |
| 32 | Shopping | How much are eggs near 30303? | ✅ store prices | ✅ |
| 33 | Shopping | What is the price of milk near 30303? | ✅ | ✅ |
| 34 | Shopping | Find grocery stores near 30303 | ❌ "sign in to review a basket" | ⚠️ honest "not connected": no Instacart key |
| 35 | Shopping | Make a shopping list for jollof rice | ✅ saved list | ✅ |
| 36 | Planning | Plan my dinners for the week | ⚠️ text plan, no saved draft | ⚠️ asks preferences first |
| 37 | Planning | Plan a dinner party for 8 people | ✅ | ✅ |
| 38 | Allergy | I am allergic to peanuts | ✅ | ✅ |
| 39 | Allergy | Add peanut butter and apples to my grocery list | ❌ refused | ✅ added |
| 40 | Allergy | What can I use instead of butter? | ❌ refused | ✅ |
| 41 | Allergy | Plan my dinners for the week | ❌ confusing refusal | ✅ explains one screened dinner at a time |
| 42 | Allergy | What should I make tonight? | ❌ refused | ✅ picks a peanut-free recipe |
| 43 | Diet | I am vegetarian | ✅ Abom (vegan card) | ✅ |
| 44 | Going out | Find Italian restaurants in Atlanta | ✅ opens Dining | ✅ |

Voice (spoken, Chrome fake mic, live fb02741b): hear-check, dinner ideas, jollof step 1, next step,
5-minute timer, time left, egg prices near 30303, milk and bread added, Italian in Atlanta — 9/9.

Still open:
- Nearby grocery store list needs an Instacart Developer Platform key (not set locally or in Vercel).
- "Plan my dinners for the week" answers in chat; it does not build a saved week draft on its own.
- Anonymous users get 40 AI answers an hour; after that Chloe says she's using short built-in answers.
- Real-microphone check on the owner's Mac is still pending (the harness has no macOS mic permission).
