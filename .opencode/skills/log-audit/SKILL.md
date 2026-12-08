---
name: log-audit
description: Audits application and service logs, explains likely causes, and recommends safe, verifiable fixes.
---

# Log Audit

When the user provides logs or asks you to investigate logs:

1. Identify the error messages, timestamps, affected component, and relevant surrounding events. Quote only the minimum useful excerpts.
2. Separate directly observed evidence from hypotheses. State uncertainty when logs do not establish a single cause.
3. Trace the most likely failure to its source, checking relevant configuration or code when available. For container issues, inspect container status and configuration, and read the problematic container's logs before diagnosing.
4. For this repository's Compose services, use `npm run logs:collect -- --since 24h --tail 500` to collect bounded local logs. The collector redacts common credentials and writes only under ignored `logs/`; do not copy raw secrets into reports.
5. When auditing E2B abuse or availability, inspect authentication, trusted origins, proxy-derived client identity, request and code limits, per-client rate limits, daily request budget, concurrency caps, and sandbox cleanup. These in-process limits do not replace a shared limiter for multi-replica deployment.
6. Recommend the smallest practical fix. Give precise file edits or commands, explain important risks, and avoid destructive actions unless the user explicitly authorizes them.
7. If asked to apply a fix, make the smallest appropriate change and verify it with a relevant test, command, or log check. Report what was changed and what remains unverified.
8. Include a concrete way to confirm recovery and, when useful, a way to detect recurrence.
9. Protect sensitive data: do not reproduce credentials, tokens, personal data, or other secrets found in logs. Redact them in excerpts and flag possible exposure.
10. Do not invent context, claim a fix succeeded without verification, or suggest deleting logs as a diagnostic shortcut.
