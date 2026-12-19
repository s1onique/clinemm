# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 — terminal disposition (PARTIAL, C5-D6)

## Identity
- Entry HEAD/TREE: `1e9d0aae70317dc4ea69f469df00828134365d94` / `da07c5f31cc593db49193338d46d412ef8df0fcf` (tracked clean at admission; manifests of both predecessors verified OK).
- Frozen model SHA-256 unchanged: `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`.
- Cohort A source+evidence subject: `d44926d237af43842177be05356773f4c0642e9d` / `207e3b6e7394146e128f6855158adf219a1cfe20` (evidence commit `27810e5fc1470ab0440707d8846af527289c4160`).
- Cohort B source subject: `3ab414acb2d2566de4ce17650792dffe48b68d7a` / `8cb42664880519d47b6fc4d942775a87721bd10f`.
- Map commit: `6d54b07b8264b7ae65143fa9530164d938560436` / `e1de879c9be2a797e55518772852cecb843f125b`.
- Latest evidence commit at the time of writing: `df40e77b3d751f81172c5b3e78a14437b525327b` / `0f4036e148ea1e87bd98f2516093b77e421b745d` (this file's commit follows it).

## Earned locally (KILLED_CONCRETE_MUTANT, named semantic tokens)
| Protection | Variants | Designated case | Token |
| --- | --- | --- | --- |
| RP-15-SEATBELT-OBLIGATION | PM-RP15-OBLIGATION, PM-RP15-UNAVAILABLE | SP-S02-BARRIER | SP_S02_BARRIER_DECISION_OBLIGATION_TYPED / SP_S02_BARRIER_NO_HOST_SHELL_FALLBACK |
| RP-17-HARDENED-PLAN | PM-RP17-CONSUME, PM-RP17-VETO | RP-17 / X04-1 | RP17_RAW_COMMAND_NOT_SUBSTITUTED / RP17_INVALID_REQUIRED_PLAN_VETO |
| RP-16-CREATE-ONLY-ROOT | PM-RP16-LEAK | S04d | PER_COMMAND_CAPABILITY_LEAK |
| RP-18-TEMP-READER-SNAPSHOT | PM-RP18-EXPIRY, PM-RP18-SNAPSHOT | T02 / T04 | RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT / RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT |

Scoped canonical replays (invocation-supplied subject/run/variant set):
- cohort A (run `c5arun3`) accepted `e7e61f5db7b1a5d2320e91bd0478c49488506c59f59443aaf553ab301235b7dc`.
- cohort B (run `c5brun2`) accepted `49fa6ef8412c0af3a93f50688f5896a4c6032ef0fb04f73468e583dc17064fd6`.
- Full AA required-coverage guard still fails closed (`AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY`).

## Executed scope property (local receipt only)
- SP-S02-BARRIER run `c5sps02run1` at `d44926d2...`: ordered real observations
  (authorization decision → availability before write `seatbelt-experimental` → availability after write `null`
  → real manager entry with the obligation → refusal with prepares 0 / supervisors 0);
  validator ACCEPTED `9e2037f3c9f6c9121432d428a4f7a0d7945b45746b68e376a6a630c0c4a0ca76`;
  9/9 negative self-controls rejected at their expected tokens.

## NOT established — remaining (C5-D6)
- `SP-MKT-ROOT-DOWNSTREAM`: the downstream backend/profile validation of the MKT-2b-v host `getconf`
  RAW root fallback was NOT driven. `RAW_HOST_GETCONF_ROOT` vs `CANONICALIZED_AT_BACKEND` unobserved;
  no receipt written for it and no claim made.
- Canonical gate regression suite and the broader affected manager/sandbox/policy/parsing suites were
  not executed in this session (dedicated C5 suite 51/51 zero-skip, apps/vscode lint, check-types and
  repository hygiene were executed and passed at `6d54b07b...`).
- RP-03 unqualified; RP-08/RP-14 guard receipts, RP-13 canonical integration, SP-P06-A2-A7-SCOPE and
  the final machine joins remain outstanding.
- AA01 parent disposition: D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE. LIVE_STATUS=NOT_LIVE.
  ANALYZED_OS_COMMAND_EXECUTION=NOT_CLAIMED. NATIVE_SEATBELT_ENFORCEMENT=NOT_CLAIMED.
  VSIX_BUILT_OR_INSTALLED_BY_ACT=NO.
- Protected stash `stash@{0}` SEP01-baseline-vscode preserved; foreign prunable worktrees untouched;
  the owned detached worktrees were cleaned up by the producer.
