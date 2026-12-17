# ACT-CLINEMM-VTK-TOCA-01-C3 — Evidence Manifest

Fresh C3 evidence root (no predecessor root was modified). Produced on
subject `8dcdbfb0a` (evidence-only closure follows).

| Path | Class | Produced by |
| --- | --- | --- |
| `terminal-report.md` | report (D2 partial) | model-authored, backed by the files below |
| `manifest.md` | this manifest | model-authored |
| `SHA-256SUMS` | integrity | `shasum -a 256` over the files above/below (excluding `SHA-256SUMS` and `manifest.md`) |
| `w0-corr-run1/corr/correspondence-receipt.txt` | executed receipt | `tools/formal-verification/verification/vtk_toca.correspondence.ts` with fresh `TOCA_EVIDENCE_OUT` |
| `w0-corr-run1/corr/correspondence.log` | executed log | same invocation |
| `w1-a-run1/corr/correspondence-receipt.txt` | executed receipt | same gate after W1-A bridge extension |
| `w1-a-run1/corr/correspondence.log` | executed log | same invocation |
| `gates/repository-hygiene.log` | executed log | `bun run verify:repository-hygiene` (exit 0) |
| `gates/check-types.log` | executed log | `cd apps/vscode && bun run check-types` (exit 0) |

## Predecessor evidence (read-only, byte-preserved)

- `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01/`
- `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C1/`
- `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C2/` (includes its own `SHA-256SUMS`)
