# Offline media acceptance rehearsal

This optional manual suite is intended to run after the normal locked-dependency
installation and current-source web build. It **never** uses physical camera or
microphone input, a production account, database, API key, or order endpoint.
No binaries are downloaded by the scripts. The real app's barcode decoder,
voice transport, and LiveKit authorization/relay are exercised with synthetic
fixtures. It is separate from default CI because browser media and a local
LiveKit binary are optional prerequisites.

## Prerequisites

- Node 20+; installed root, backend and e2e dependencies using their lockfiles.
- Run `npm run build:web` from the repository root using ordinary local build
  configuration. Do not put production secrets in the bundle. The browser
  intercepts all API requests and blocks off-origin network requests.
- A trusted, locally installed Chromium/Chrome compatible with the locked
  Playwright version. Either use its existing Playwright Chromium installation
  or set `CHLOE_CHROME` to the absolute Chrome executable path.
- The optional relay test requires a trusted, already installed LiveKit server
  (tested with 1.8.4); set `CHLOE_LIVEKIT_SERVER` to its absolute executable
  path. Reserve free loopback TCP ports 17880/17881 and UDP port 17882.
- Optionally set `CHLOE_CERT_EVIDENCE` to an existing private output directory
  for screenshots. No screenshots, logs, generated media or credentials belong
  in the repository.

Run these from the checkout root, not the production deployment:

```sh
node e2e/media-rehearsal/scanner.cjs
node e2e/media-rehearsal/voice.cjs
CHLOE_LIVEKIT_SERVER=/absolute/path/to/livekit-server node e2e/media-rehearsal/livekit.cjs
```

All scripts generate an EAN-13 Y4M video and 440 Hz audio WAV in a private
temporary directory and remove it on exit. Chrome receives only those files.
They block name resolution to nonlocal destinations and intercept web
requests; the relay has only loopback addresses, random ephemeral test keys
and no configured external ICE service. No externally visible post or room is
created. An optional separate installed checkout's dependencies can be pointed
to explicitly with `CHLOE_CERT_ROOT` (app root) and
`CHLOE_PLAYWRIGHT_MODULE` (already-installed playwright-core module).

## What to expect

- Scanner: mobile-size web Pantry; fallback WASM decoder (native browser
  detector explicitly disabled). Denial makes no lookup. Retry decodes the
  generated EAN-13 3017620422003, uses one mocked product lookup, ends camera
  tracks, and preserves the saved barcode after page reload.
- Voice: the actual web transport's permission-denial path requests no token.
  On retry it negotiates real local WebRTC with a local peer that mimics the
  provider's SDP and transcript protocol. Assert one token and one SDP
  exchange, measurable mic level and decoded incoming audio, both synthetic
  transcript events, and capture cleanup. Transcript strings are deliberately
  generated fixtures, **not speech-to-text results**.
- Cook Together: actual studio permissions, token grants and a real local
  LiveKit server; two Chromium clients decode video frames and measure
  non-silent audio. Stage approval changes publishing rights; blocking kicks
  the guest and denies a new grant; ending closes the room. This exercises
  backend authorization and media transport, not every frontend room control.

## What this does not certify

A local fake-camera/mic test cannot prove physical iOS, Android, or Safari
camera/mic, native permission handling, audio routing, or barcode focus in the
real world. The scanner lookup is synthetic; the voice peer is not OpenAI
speech recognition or TTS, and the local relay is not the deployed hosted
LiveKit service. Real-device acceptance must use an authorized test device,
synthetic barcode/tone, a test account/room, explicit media permissions,
permission denial/retry, end-of-session cleanup, and a second viewer. Hosted
provider acceptance requires separate bounded authenticated tests and
non-sensitive aggregate logs, not posting or ordering against production.
