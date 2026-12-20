# CHP-03 selective experiment shortlist (decision-relevant gaps only; NOT executed)

Each item is a small, differentiated experiment that would resolve a contract gap that static source
cannot settle. None of these were run in C5.

| # | Gap | Experiment (design only) | Discriminating observation |
| --- | --- | --- | --- |
| 1 | tool.read directory acceptance (ClineMM) | Issue a read_files request naming a directory at the pinned ClineMM build | Does it enumerate, error, or return empty — vs OpenCode's paged listing contract |
| 2 | context.compaction ClineMM summarizer-model selection | Trigger compaction with a configured summarizer model and a different active model | Which model actually produces the summary (source shows the seam, not the resolution order) |
| 3 | tool.grep backend vs model-visible contract | Same pattern via OpenCode grep and ClineMM search_codebase with binary and long lines | Truncation/line-cap and binary exclusion surface actually returned to the model |
| 4 | cm.policy.shadow required-fact availability | With the dogfood shadow observer enabled, observe whether captured facts reach the downstream consumer | Whether required facts are present and used, or merely recorded (remains UNKNOWN statically) |
| 5 | context.search retrieval quality | Fixed query set against both session indexes with a measured recall/precision | Measured retrieval quality (explicitly not claimed in C5) |
| 6 | context.compaction.background staleness | OpenCode background summarize while a new user turn arrives | Whether the promoted summary is applied, dropped, or re-derived |
