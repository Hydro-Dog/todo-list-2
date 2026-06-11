---
name: architecture-review
description: Review repository architecture and suggest pragmatic improvements. Use when the user asks to assess structure, layering, coupling, boundaries, or refactoring direction.
---

1. Inspect the repository structure before making conclusions.
2. Identify the main layers and responsibilities:
   - UI / presentation
   - application / orchestration
   - domain / business logic
   - infrastructure / IO / external services
3. Trace dependency direction between modules.
4. Flag the following problems when present:
   - business logic inside UI or controllers
   - infrastructure leaking into domain code
   - circular dependencies
   - oversized modules with mixed responsibilities
   - duplicated logic across features
   - hidden coupling through shared utils or global state
   - code that breaks the layering from AGENTS.md: UI doing IO (filesystem, BLE, AsyncStorage) directly, services importing React, or transport used not through the DeviceTransport interface
5. Prefer concrete findings over generic architecture advice.
6. Base conclusions only on code and files visible in the repository.
7. For each major issue, explain:
   - what is wrong
   - why it matters
   - the smallest realistic improvement
8. Suggest refactoring in incremental steps, not big-bang rewrites.
9. Prefer the feature-first target shape from AGENTS.md: domain code colocated under `src/features/<domain>` (store/services/types), thin composition-only screens, shared infrastructure in `src/shared`, and protocol/config kept in sync with docs/ble-protocol.json.
10. If the current architecture is acceptable, say so clearly and only suggest high-leverage improvements.

Return:
- Summary
- Key architectural issues
- Recommended target shape
- Step-by-step refactoring plan
- Risks / trade-offs
