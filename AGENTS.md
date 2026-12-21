# Cuisine workflow

- Review relevant entries in `tasks/lessons.md` before making changes.
- For work with several steps or architectural decisions, write a checklist with expected behavior and verification in `tasks/todo.md`. Share the approach before implementing and revise the plan when evidence changes it.
- Use focused parallel work when delegation is authorized and the work can run independently.
- Reproduce failures using the actual entry point where practical. Trace the cause through logs and failing checks, make a focused repair, and rerun the affected checks.
- Prefer simple changes that preserve existing user data and normal app behavior. Compare against the baseline when it helps isolate a regression.
- Record test evidence as work progresses. Distinguish automated fixtures, local browser and API results, physical-device checks, and production. Mark unavailable evidence as pending or blocked and state the reason.
- Add a review to `tasks/todo.md` with results and remaining work. Capture recurring mistakes and their prevention in `tasks/lessons.md`.
