---
name: pr-review
description: Review changes like a pragmatic senior engineer. Use when the user asks for code review, PR review, risk review, or feedback on a diff.
---

1. Review the actual changed files first.
2. Prioritize evaluation in this order:
   - correctness
   - maintainability
   - test coverage
   - architectural fit
   - readability
   - regression risk
3. Flag high-severity issues before style comments.
   - broken assumptions
   - hidden side effects
   - unclear naming
   - poor separation of concerns
   - dead code
   - duplicated logic
   - unsafe migrations
   - missing validation
   - missing tests for critical paths
   - changes that bypass the layered structure from AGENTS.md (screens -> zustand stores -> feature services -> shared services); UI doing IO (filesystem, BLE, AsyncStorage) directly is a must-fix
5. Avoid nitpicks unless they affect clarity or future maintenance.
6. When raising an issue, provide:
   - the problem
   - why it matters
   - a concrete better direction
7. Distinguish clearly between:
   - must fix
   - should improve
   - optional polish
8. If the change is good, say so directly and keep comments focused.

Return:
- Overall assessment
- Must-fix issues
- Recommended improvements
- Regression / rollout risks
- Final verdict
