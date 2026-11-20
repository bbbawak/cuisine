# Cuisine Chef — Conversation Memory

## What persists today

| Store | Scope | Content |
| --- | --- | --- |
| AssistantDock `history` | In-session UI thread | User/chef turns + `answer` metadata (`suggest`, `category`, `meal`) |
| `priorChefIntent(history)` | Derived | Last suggest / recommend_category for follow-ups |
| `focus.current` | In-session | Last selected recipe id/title |
| Full-page assistant `lines` | In-session | Chat lines; prior suggest inferred when category follow-up fires |

## Follow-up examples (implemented)

1. What should I cook? → `suggest`  
2. why soup do you recommed → `recommend_category` soup (uses prior meal when present)  
3. soup (bare, after suggest) → narrow to soup  
4. something spicy (after suggest/category) → mood filter

## Not yet durable

- Cross-refresh conversation summaries
- Server-side thread store for guests
- Multi-hour cooking-session memory bound to Chef chat

Account cooking sessions remain a separate persistence path (`cook-sessions`), not the chat thread.
