# Camera UX — Cook Together

Three layouts (same session, resize without killing voice):

| Mode | Layout | Best for |
| --- | --- | --- |
| Camera focus | Large preview, floating mic | Show food / troubleshoot |
| Cook Together | Preview above step + timer | Guided cook |
| Hands-free | Big steps, expandable preview | Minimal touch |

**Physical setup:** Stable stand outside splash/heat; ~30–45° down at pot; never over burner.  
**Honesty:** Visible simmer/brown/consistency only — **not** safe internal temperature from video.  
**OS PiP:** Only when verified; otherwise in-app floating preview.  
**States:** OFF → PERMISSION → CONNECTING → ACTIVE → ANALYZING → PAUSED → RECONNECTING → FAILED → ENDED. No fake listening.

Implementation order: conversation fix (done) → voice state machine → opt-in camera → Cook Together wiring. Concept mockups are illustrative.
