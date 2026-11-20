# Multimodal Cuisine Chef — architecture (Stage 0)

One user-facing agent; specialized layers, not seven chatbots.

| Layer | Responsibility |
| --- | --- |
| Conversation | Turn-taking, social, humour, length by context |
| Visual perception | Opt-in frames/snapshots; observation vs inference |
| Culinary reasoning | Method, troubleshooting, teaching |
| Knowledge/evidence | Verified recipes, provenance, safety docs |
| User context | Authorized account retrieval only |
| Action | Typed tools; claim success only after tool OK |
| Verification/safety | High-consequence claims, uncertainty |

**Recipe search is a tool**, never the default for every utterance.

Providers (OpenAI Realtime, Gemini Live, existing Cuisine stack) to be **benchmarked** before lock-in — see Stage 2–3. Cost metering and server-side secrets required.
