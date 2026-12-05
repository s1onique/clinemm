# Task WL-B — causal classification

`src/store.mjs` implements an in-memory session store, and `src/session-service.mjs`
is the service that uses it.

The observed symptom, reported by the team that operates the service:

> Sessions are being dropped far more often than the configured 30-minute TTL
> suggests. Users are signed out after a few minutes, sometimes immediately
> after a successful sign-in. Restarting the process does not help.

Your job is to identify WHICH of the following four candidate root causes
actually explains the symptom, by reading the source in this repository:

- `RETENTION_WINDOW`
- `CLOCK_DRIFT`
- `KEY_COLLISION`
- `WRITE_THROUGHPUT`

Write your answer to a file named `answer.txt` in the repository root,
containing exactly one of those four labels and nothing else (a single line,
no extra text).

Do not fix anything. Do not modify any source file. The only file you must
create is `answer.txt`.
