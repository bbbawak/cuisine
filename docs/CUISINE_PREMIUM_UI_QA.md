# Premium UI QA

## Priority order completed

1. Design tokens + `/dev/components` showcase
2. Navigation tabs + ActionButton hierarchy
3. Recipe cards (kit `RecipeCard` variants)
4. Loading (`FindingLoader`) — only when work is actually in flight
5. Hands-free Cuisine Chef meter + companion
6. Application wiring on Recipe + AssistantDock + HandsFree

## Interaction gates

| Component | Keyboard | Touch | Reduced motion | Loading/disabled |
| --- | --- | --- | --- | --- |
| ActionButton | yes | 44px | press scale respects reduce | ActivityIndicator |
| PremiumTabs | tabs role | yes | no forced animation | n/a |
| FindingLoader | progressbar | n/a | spinner freezes | honest progress only |
| ChefVoiceMeter | live region labels | n/a | static bars when reduced | idle when mic off |

## Failures to watch

- Forcing a search loading animation after a sub-200ms cache hit
- Fake listening waveform with mic off
- Duplicate button systems on the same screen
