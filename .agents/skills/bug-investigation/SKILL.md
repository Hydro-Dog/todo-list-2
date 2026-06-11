---
name: bug-investigation
description: Investigate a bug systematically and identify the root cause. Use when the user asks why something is broken, inconsistent, flaky, or failing.
---

1. Restate the bug in precise terms:
   - expected behavior
   - actual behavior
   - where it happens
   - when it happens
2. Reconstruct the execution path relevant to the bug.
3. Trace inputs, transformations, side effects, and outputs.
4. Identify the narrowest point where behavior diverges from expectation.
5. Distinguish clearly between:
   - symptom
   - trigger
   - root cause
6. Do not guess when evidence is missing. State uncertainty explicitly.
7. Prefer inspecting the surrounding code path over proposing a rewrite.
8. When proposing a fix:
   - explain why it addresses the root cause
   - mention what it does not solve
   - keep the fix as small as practical
9. Call out missing validation, race conditions, stale state, type mismatches, lifecycle issues, caching issues, or contract violations when relevant.
10. Suggest one or two targeted tests that would have caught the bug earlier.

Return:
- Bug summary
- Root cause
- Minimal fix
- Why the fix works
- Preventive tests or guards
