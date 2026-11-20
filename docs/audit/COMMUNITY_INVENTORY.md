# Community surface inventory (from audit discovery)

Canonical hub: `/challenges/feed` → `src/features/community/FeedScreen.tsx`.

## Routes
| Surface | Route | Notes |
|---|---|---|
| Feed / Following | `/challenges/feed`, `?lane=foryou\|following` | |
| Composer | `?compose=post\|video&recipe=` | Inline, not a separate page |
| Post detail | `?post=` | In-feed; no `/post/[id]` |
| Groups | `?lane=groups` (+ redirect `/challenges/groups`) | `GroupsBoard` |
| Live lobby | `?lane=live` (+ `/challenges/events`) | Host/Join → `/studio/[code]` |
| Reels lane | `?lane=videos` | Hidden unless deep-linked |
| Shorts | `/shorts`, `?start=` | Full-screen reels |
| Clips Discover | `/home/discover` | |
| Profiles | `/studio/chef/[username]`, `/studio/me` | Not `/profile/user/…` for social |
| Notifications | `/profile/notifications` (More uses `/home/notifications`) | |
| Leaderboard | `/profile/leaderboard` | |
| Cook-together | `/studio/host`, `/studio/[code]` | Primary live |
| Legacy live | `/live/[id]` | Parallel older stack |
| Challenge create/detail/duet | `/challenges/create`, `/[id]`, `/duet` | Peripheral / lightly linked |

## Entry points
Home `CommunityLinks`, More → Community, recipe “Share in Community”, Cook Mode finish share, Studio publish/end-session share, Explore `@user`, celebration cook-together.

## Auth states
Signed-out can browse; Post/like/comment/follow/group join → sign-in. Audience: Public / Friends / Followers / Only me. Group: join / request / leave / owner approve. Studio: host / cohost / viewer.

## QA accounts
- Local Playwright: `e2e/tests/fixtures.ts` → `POST /api/accounts/register`
- Staging provision: `CUISINE_STAGING=1` + `CUISINE_PROVISION_KEY` → `/api/accounts/provision` (not public register)

## E2E
`e2e/tests/community.spec.ts`, `community-navigation.spec.ts`. Navigation e2e may still expect a primary Community tab (drift vs More-only TabBar).

## Orphans / stubs
Challenge create/detail sample content; unused `LiveCookingSession.tsx` / `CookingSocialHub.tsx`; Reels lane only via deep link; three video surfaces (feed lane / shorts / discover).

Source discovery: [Community inventory](937f6b85-6d6d-4899-95bb-cc933a84bec9), [Home/Explore map](5ed6d8a6-8157-46d3-9262-f5943efa00bf).
