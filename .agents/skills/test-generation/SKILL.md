---
name: test-generation
description: Generate meaningful tests for important behavior and failure modes. Use when the user asks to add tests, improve confidence, or cover regressions.
---

1. Read the target code and identify the behavior that actually matters.
2. Prioritize tests for:
   - business-critical logic
   - branching behavior
   - edge cases
   - regressions
   - failure handling
3. Avoid trivial tests that only mirror implementation details.
4. Prefer behavior-oriented assertions over brittle internal assertions.
5. Keep tests readable and maintainable.
6. Reuse the repository's existing testing style, helpers, and conventions.
7. Add the smallest useful set of tests that materially improves confidence.
8. If a function is hard to test, point out the design reason briefly.
9. When appropriate, distinguish between:
   - unit tests
   - integration tests
   - end-to-end tests
10. If the user asks for tests around a bug, include a regression test first.

Return:
- Test strategy
- Recommended cases
- Concrete test code
- Gaps that remain untested
