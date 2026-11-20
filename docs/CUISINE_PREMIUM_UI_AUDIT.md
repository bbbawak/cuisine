# Premium UI audit

## Priority order executed

1. Design tokens + `/dev/components` showcase  
2. Navigation tabs + buttons (`PremiumTabs`, `ActionButton`, `Button` outline secondary)  
3. Recipe cards + search (kit card variants; HomeSearch retained intelligence)  
4. Loading (`FindingLoader`) + motion tokens  
5. Hands-free / dock Chef living meter  
6. Application shell Discover/Cook/Create  

## Before → after themes

| Pattern | Before | After |
| --- | --- | --- |
| Nav | Home / Explore / Watch | Discover / Cook / Create |
| Buttons | Soft fill secondary | Outline secondary + icon primary |
| Chef | Text-only status | Shared waveform meter + FAB |
| Cards | Grid/row only | Featured/compact + save |

## Not yet fully migrated

Every Pressable in legacy screens; Community feed chrome; Studio tooling tabs still denser workspace layout (intentional variant).
