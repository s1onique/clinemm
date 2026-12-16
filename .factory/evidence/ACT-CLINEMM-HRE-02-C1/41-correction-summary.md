# 41 - Correction summary

## What this correction is

A measurement and presentation correction over frozen historical data. No production source,
runtime behaviour, feature activation, ledger semantics or protected state was changed.

## Derivation chain (executable, no manual percentage tables)

```
preserved HRE-01 census (58/58 manifest members verified)
        |
        v
SHA-bound join with HRE-02 feature attribution   (3,027 == 3,027, exact set equality)
        |
        v
tools/derive-metrics.ts  ->  20-canonical-metrics.json + corrected CSV/JSON datasets
        |
        v
tools/generate-figures.ts ->  bilingual SVG + reconciled chart datasets
        |
        v
tools/verify-measurements.ts -> 8 RED witnesses, 18 gates, 7 adversarial witnesses
```

## Verified populations

- 4,193 post-baseline main-reachable = 3,027 fork-exclusive + 1,166 shared with the pinned upstream
- 1,221 production-changing fork-exclusive commits
- 146 observed days over a 153-day calendar span; the final day is partial
- Equal-length windows ending 2026-12-15: 7 d 296 vs 353 (0.84x), 14 d 649 vs 332 (1.95x), 30 d 1,035 vs 203 (5.10x)
- Production-changing, same windows: 7 d 0.82x, 14 d 2.31x, 30 d 5.38x
- Checkpoint rate growth 16.0158 -> 26.6691 commits/day, ratio 1.6652 (independent increment rederivation reproduced 1082 and 1153)

## Presentation status

11 figures x 2 languages as SVG, plus 11 reconciled datasets and a figures manifest. PDF and PNG are
withheld with the exact reason recorded in `presentation-figures/figures-manifest.json`.
