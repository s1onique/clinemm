# W5 — commit identity and seal

## Qualifying (delivery) commit

| Fact | Value |
| --- | --- |
| commit | 5184c8e350bbc691fa3d32c35df04ff643db54d2 |
| tree | 470711dbea3b1af9e3501d7e560b3b61ba3b7d18 |
| parent | 9b86bbb8aad236ecfb6503d43b1dadbdc088fa4e |
| subject | ACT-CLINEMM-AA-05-32-C4-C1-W02 residual: strict comparator repair + B09/B10 manager witness |
| production delta | NONE (11 files added: 1 witness test + 10 ACT evidence files) |

## Seal successor

`W5/SHA256SUMS` is an EVIDENCE-ONLY successor commit on top of the qualifying commit: it adds this
identity note and the manifest itself and changes nothing else. Non-self-referential: the manifest
hashes the qualifying bytes, never itself.
