# Motion system

## Tokens (`motion`)

- micro 160ms — press feedback  
- tab 220ms — tabs, chef pulse  
- sheet 260ms — drawers / sheets  
- card 240ms — card reveals  
- hero 1100ms — photographic crossfade (Home)

## Rules

- Prefer opacity/transform; avoid layout thrash.  
- Never fake progress when the operation finishes faster than the animation.  
- Respect `useReduceMotion` / `prefers-reduced-motion`.  
- Chef waveform animates only for live states (listening / speaking / thinking).
