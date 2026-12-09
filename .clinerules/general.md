# Repository working conventions

The always-loaded contract (repository `AGENTS.md`) owns the protected
invariants and the engineering methodology. This file holds the recurring
working conventions that are easy to get wrong.

**When a convention here earns its place:** the user had to intervene or
correct you; several attempts were needed to get something working; you
discovered something that required reading many files to understand; a change
touched files you would not have guessed; or something worked differently than
you expected. Proactively propose adding a convention when any of these
happen — do not wait to be asked.

**What does not belong here:** anything derivable from reading a few files,
obvious patterns, or standard practices. Keep this file high-signal.

The substantive conventions now live with the work they describe:

- Build, lint, test, dev-host and desktop commands; cloud-agent environment;
  codebase search hygiene; state-key plumbing; cancelled-message rendering;
  expression-expansion lint repairs; VSIX prerequisites →
  the `clinemm-repo-operations` skill.
- Networking and proxying; persisted state and storage; gRPC/protobuf
  authoring; Bun-vs-Node; SDK transport qualification; the debug harness →
  the `clinemm-extension-platform` skill.
- Extension architecture and state flow → the `clinemm-architecture` skill.
