# MC-01 — the substrate probes that decided the W1 substrate

These are the **preserved** transcripts of the CLI probes that were run during
W1 setup, **before** either experimental arm ran. They are the evidence for
the substrate deviation recorded in `../../W1-PAIRED-EXECUTION.md` §W1.1.

Every file is a raw CLI transcript (JSONL events on stdout, the CLI's own
stderr separately). None of them is a production artifact and none of them
changed any production behaviour: they were read-only or short-lived probes
of the CLI's own approval and storage paths.

| File | What it shows | The decisive line |
| --- | --- | --- |
| `probe-a.cli-headless-commands.jsonl` | The CLI one-shot path refusing a command headlessly | `Tool "run_commands" requires approval in a TTY session` (the refusal for the non-yolo, non-plan one-shot run) |
| `probe-c.cli-plan-mode.jsonl` | The same refusal in plan mode | the same refusal, second independent invocation |
| `probe-d.cli-yolo.jsonl` | `--yolo` not helping: the local backend still uses the terminal approver | `Tool "run_commands" requires approval in a TTY session` |
| `probe-f.cli-desktop-approval.jsonl` | The desktop approval channel unusable on this host | `Desktop tool approval IPC is not configured` |
| `probe-b.pty.stderr.txt` | No pseudo-TTY can be allocated on this host | `script: openpty: Operation not permitted` |
| `probe-g.cli-sqlite-readonly.stderr.txt` | The operator's home data dir is not writable for the CLI's SQLite session store | `SQLiteError: attempt to write a readonly database` / `SQLITE_READONLY` |

## How to read them

Each `.jsonl` file is one JSON object per line with the CLI's event shape
(`{"ts": …, "type": …, "event": …}` for agent events and
`{"ts": …, "type": "run_result", …}` for the terminal result). The refusal
appears twice per probe: once in the `content_end` event of the tool call and
once in the assistant's final text, which quotes it back.

## What the probes decided

Together they **falsify** the W0 §W0.5 plan to run the arms on the CLI
one-shot path: every command the task requires (reproduce the failing test,
edit the source, re-run the test) needs an approval the CLI cannot obtain in
this headless, no-TTY, no-pseudo-TTY environment. The replacement substrate
and the reasoning behind it are recorded in `../../W1-PAIRED-EXECUTION.md`
§W1.1 and apply **identically** to both arms.

## Which scripts are these probes from

The experiment's **actual** harness is `../mc01-arm-harness.ts` (one file, used
by both arms) — that is the only harness the trajectories came from. The
probes above were produced by throwaway exploratory scripts written during
W1 setup; those scripts were **superseded** and are deliberately **not**
retained, because a reader must not mistake an abandoned probe for the
experiment's harness. What is retained is their **output** — the transcripts
that actually falsified the CLI plan — because that output is the evidence.

The `probe-b.pty.stderr.txt` transcript is the record of a pseudo-TTY attempt
that this host refuses (`out of pty devices` / `openpty: Operation not
permitted`); it is preserved because it is the observation that closed the
"just allocate a TTY" escape route.
