# Constitution

Cross-cutting principles that apply to every spec in this project, regardless
of feature. Individual specs should reference this rather than restating it.

## Principles

1. **Responsive.** The site must be usable on both mobile and desktop screen
   sizes — this applies to every page and feature, not just the timeline.
2. **Low ongoing cost.** Prefer free-tier or low-cost services; avoid
   recurring paid subscriptions where reasonably avoidable.
3. **Reader privacy.** Reader-submitted data (emails, names on comments) is
   never shared, sold, or exposed beyond what's needed for the site to
   function.
4. **Sustainable for solo maintenance.** Features should stay simple enough
   that the author can maintain the site alone, while traveling, without it
   becoming a chore. This is a guardrail against scope creep, not just a
   nice-to-have.
5. **Targeted testing, not full coverage.** Exhaustive automated test
   coverage fights principle 4. Three things get deliberate, automated
   coverage: non-trivial logic (e.g. input sanitization, digest batching,
   reminder-cadence math) via unit tests; code that deletes, emails or guards
   access, against a real database; and security-critical paths (e.g.
   the password gate correctly blocking unauthenticated access) via a small
   number of end-to-end tests. Everything else may be verified manually.
