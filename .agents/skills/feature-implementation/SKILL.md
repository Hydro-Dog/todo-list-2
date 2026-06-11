---
name: feature-implementation
description: Implement a feature with clean boundaries and production-oriented decisions. Use when the user asks to add new functionality, endpoints, workflows, or UI behavior.
---

1. Infer the feature goal from the user request and repository context.
2. Before coding, identify:
   - entry points
   - affected modules
   - data flow
   - validation rules
   - edge cases
3. Implement changes as feature modules following the project structure from AGENTS.md: keep store/services/types grouped under `src/features/<domain>`, screens composition-only under `src/screens`, and cross-cutting code in `src/shared`. Device transport is used only through the `DeviceTransport` interface.
4. Preserve existing architectural boundaries where possible.
5. Separate concerns:
   - UI rendering
   - state management / orchestration
   - domain rules
   - persistence / API / external calls
6. Reuse existing patterns if they are reasonable.
7. Avoid introducing abstractions unless they reduce real duplication or complexity.
8. Add type-safe interfaces at module boundaries.
9. Include validation and explicit error handling for user input and external data.
10. Prefer small, reviewable changes over broad refactors unless required by the feature.
11. If the requirement is underspecified, implement the safest sensible version and note assumptions explicitly.
12. Add or update tests for critical behavior when tests exist in the repo.

Return:
- Assumptions
- Implementation plan
- Code changes
- Edge cases handled
- Follow-up improvements if needed
