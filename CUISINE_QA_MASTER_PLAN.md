# Cuisine QA master plan

This file records the audit that was actually started. It is not a claim that the 1,250-case program has been executed.

## Run on 25 Nov 2026

- Production opened in a browser: `https://chefbuddy-gamma.vercel.app/home` and `/kitchen`.
- Conversation routing executed in Node for 10 prompts through `interpretChefChatTurn` and `resolveChloeLocalReply`.
- Mocha: `chloe-care`, `chef-voice`, `chef-turn`, `chloe-voice-stage1`. 44 passing after the banter fix.
- Microphone audio was not fed into the browser. Long sessions of 5–90 minutes were not run.

## Still required

Synthetic speech into the real microphone path, all 36 Chloe screens triggered by conversation, retailer sandbox calls, two-account isolation, community accounts, Studio export, and the full route click-through.
