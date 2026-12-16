# ACT-CLINEMM-HRE-02-C1 tools

Deterministic, dependency-free (Bun + Node standard library only).

```bash
# bind the frozen inputs (extract the preserved archive, verify 58/58, then symlink/copy):
#   <input>/hre01/   extracted HRE-01 archive
#   <input>/hre02/   .factory/evidence/ACT-CLINEMM-HRE-02 (read-only)

bun tools/derive-metrics.ts    --input <input> --output <out>
bun tools/generate-figures.ts  --metrics <out>/20-canonical-metrics.json --output <out>
bun tools/verify-measurements.ts --input <input> --metrics <out>/20-canonical-metrics.json \
    --figures <out>/presentation-figures/data --output <out> --adversarial --workdir /tmp/hre02c1-adv
```

`verify-measurements.ts` exits non-zero on any gate failure or an unrejected adversarial mutation.
Unavailable optional metrics are reported as `INPUT_UNAVAILABLE`/`UNKNOWN`, never as failure.

## Status of the original generator

`ORIGINAL_GENERATOR_UNAVAILABLE`: the predecessor README pointed at `/tmp/hre02/gen-figures.py`,
which was never committed. `generate-figures.ts` is a replacement, not a recovery: it reproduces the
required corrected graphics from the existing datasets and does not claim byte-identical output.
