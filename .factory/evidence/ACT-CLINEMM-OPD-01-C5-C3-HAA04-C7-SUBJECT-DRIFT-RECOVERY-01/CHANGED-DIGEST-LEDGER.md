# Changed-digest ledger — C5-C2 → C5-C3 successor manifest

Successor: `tools/formal-verification/verification/opd01c5c3.correspondence.manifest.json`
SHA-256 `5fa71063ef181d92c30e29423491aeddb381c591bc2c9990d79c65022bd0af1c`.
Predecessor (preserved byte-exact): `opd01c5c2.correspondence.manifest.json`
SHA-256 `3c1e9687f051433e2298a496ceb166c378a0b7c5d26b2a6452b421899e10a199`.
Roster: exactly the 40 required keys (`OPD_REQUIRED_SUBJECT_KEYS`), unchanged:
missing=[] extra=[] duplicateKeys=[] malformedHashes=[] missingFiles=[].

Changed count = 4; unchanged count = 36 (byte-identical to C5-C2).

| Subject key | C5-C2 digest | C5-C3 digest | Reason |
| --- | --- | --- | --- |
| `production:agent-runtime` | `a489785e69b22515f19d75510ae5aa01e13abdf602bfa1a8ee7b4e8361905942` | `c503bbd95643a384c6239a7700a270fb6fc0aaf8c3f1d53f05fa365232d3a488` | HAA-04-03-C7 (`497cda9027cd7d3102553a785cdcee47d352944c`) moved `enforcePhysicalAdmission()` before `observeProviderRequestSubmitted(request)` (12 insert / 3 delete). |
| `gate:kernels` | `a7266dd5a297d777bdff5a99b13a1f72889b105e7f18387c9d4280abab2b1a82` | `ae14e6f933c522f6e514507109569315cd5ac102189570b7f9a591a2eae8c9de` | `OPD_MANIFEST` switched to the C5-C3 successor. |
| `gate:vtk-qualify` | `55bec1de68ab6875ef3bcee55c0bb81302e0348f6de8f207e379f4c069a0c20c` | `465821c7081b1296e21fa59a0a2bcea5f38f8e4020ed14a02c632760787628b6` | Added `OpdQualifySeam` + `opdSourceAdmissionPreflight` + `opdUnscopedEarlySourceAdmissionPreflight`; fail-fast preflight before costly layers in `qualifyOpdTarget` and unscoped `main`. |
| `driver:c5` | `0954bc2e2db9fc277dfab1c38d3c1ec16436a28c1b40a9ff3a1941f221cfe3dc` | `dc1bb1afae19506a03ebea00041195a9c234a78fd489c0bf4ddfae2c1f2959f5` | `DEFAULT_MANIFEST` in `verification/opd01c5.formal-verify.ts` switched to the C5-C3 successor. |

Conserved byte-exact (unchanged): both frozen Dafny models, oracle, witness roster,
source-admission validator, identity-sets, all 13 mutant `.dfy`, all route configs,
and every other production source.

Reproduce: `logs/w0-w1-admission-receipt.txt`.
