# Changed-digest ledger — C5-C3 → C5-C4 successor manifest

Successor: `tools/formal-verification/verification/opd01c5c4.correspondence.manifest.json`
SHA-256 `0848a1926e55fb5f823225bb662ca47fe78aabee8483eb620872b7766f78a1d7`.
Predecessor (preserved byte-exact): `opd01c5c3.correspondence.manifest.json`
SHA-256 `5fa71063ef181d92c30e29423491aeddb381c591bc2c9990d79c65022bd0af1c`
(C5-C1 and C5-C2 manifests also preserved byte-exact).
Roster: exactly the 40 required keys (`OPD_REQUIRED_SUBJECT_KEYS`), unchanged:
missing=[] extra=[] duplicateKeys=[] malformedHashes=[] missingFiles=[].

Changed count = 3; unchanged count = 37 (byte-identical to C5-C3).

| Subject key | C5-C3 digest | C5-C4 digest | Reason |
| --- | --- | --- | --- |
| `production:SdkController` | `efff5b66f14deb302f4535f4a20d80e0df381aa113130ecaa9e7624a7b9c2d81` | `d1ee6d61c286aa0b81618680c0de9154a9ca5511a043f9219ac7b66287438c7d` | ACT-CLINEMM-AA-05-09 (`330bedb9f9c9e987963a3fbf2934bf332723ec0c`) — 49 pure insertions / 0 deletions: import of `task-resource-scope-review`, ephemeral `taskResourceScopeReview` field, operator `reviewTaskResourceScope()` RPC. Semantic conservation proven by the C5-C4 non-interference witness. |
| `gate:kernels` | `ae14e6f933c522f6e514507109569315cd5ac102189570b7f9a591a2eae8c9de` | `331ebf523d6287995b7d55dbed2362abddd14b4b2eb1cecba3d049757349d642` | `OPD_MANIFEST` switched to the C5-C4 successor. |
| `driver:c5` | `dc1bb1afae19506a03ebea00041195a9c234a78fd489c0bf4ddfae2c1f2959f5` | `85cf647a6ba97ccc126d3cc639721b683078b1974f5dadd980d00be2d144b33e` | `DEFAULT_MANIFEST` in `verification/opd01c5.formal-verify.ts` switched to the C5-C4 successor. |

Conserved byte-exact (unchanged): both frozen Dafny models (c3c3, c8), oracle,
witness roster, source-admission validator, identity-sets, all 13 mutant `.dfy`,
the 4 frozen OPD test files, both route configs, `gate:vtk-qualify`, and every
other production source (including `production:agent-runtime`).

Production delta of this ACT: **NONE** (the successor manifest binds the
AA-05-09 production bytes; no production line was edited by C5-C4).

Reproduce: `logs/w0-red-validator.txt`, `logs/w1-admission-green-on-committed.txt`.
