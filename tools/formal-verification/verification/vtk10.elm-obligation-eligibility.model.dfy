// ACT-CLINEMM-VTK-10-02 — GENERATED Elm→Dafny REPRESENTATION MODEL. DO NOT EDIT.
//
// Regenerated deterministically by tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts
// from the pinned production sources under apps/vscode/elm/task-work-ledger/src/.
//
// WHOLE-FILE PINS (SHA-256):
//   Transition.elm bf7685a6a3310973ef3e0bd2ab5b0a913df7f5ed2bb924bfc98b219ddfabd0e1
//   Domain.elm d567d748caf8d76dfc8bac9aa8ae8424927a48d7e6e82cbada6d40d13fd69b6c
//
// DECLARATION SPANS (SHA-256 of the exact captured source span):
//   Transition.elm isOpen d8d053291a9a8babc80a7a412ab105dc2fafb285e8206a55644bb7359e09589c
//   Transition.elm eligibilityRefusal d4d769680f6c1727ace70ef7bb049fc5f7615031cc81f17b24b98e3367b3ea3b
//   Transition.elm isEligible 7d6f53d7aa46272356461c4365fd17a696a2fef83e090952ca999315fc399134
//   Domain.elm findItem 86fc1b0458a1af0e80e1fc42b0e32575e17760c21c40e8a20a5d9babae489984
//   Domain.elm hasTerminalDisposition f1df4d459d3ea29156b1bd7fa34ea0043f9434ca49b1784908352ac0df010a57
//   Domain.elm applicabilityApplies ea9e2d877a13c305db721b5bd4722c92be15f7a9672879054943016b9f7674f1
//   Domain.elm unresolvedDependencies e85210d30da5ee20faee8cf58edb49eb90357291d11f8c6c6e970f8a409f5bae
//   Domain.elm dependenciesSatisfied de3d0141cdfd67af911fb1a786cf965c08e049ce7371f3614e132ec2a988f801
//   Domain.elm type WorkState 80102354efe85f06864d5ca7ac27e159c89c1c1e8f24795f97aebeaf31c0ac97
//   Domain.elm type EvidenceApplicability cc626f42a947529ca3d3c4f43a7dd80b2543748f15b66b7e420e59707a899cd4
//   Transition.elm type EligibilityRefusal 0a7830d0e8f089c13a19c0417e3c21dea1d85cb8fa5563593761046ded624d5a
//
// CLOSURE (measured from the parsed declarations): [applicabilityApplies, eligibilityRefusal, findItem, hasTerminalDisposition, isEligible, isOpen, unresolvedDependencies]
// SIBLINGS (in the authority pool, not reachable from the roots): [dependenciesSatisfied]
// REFERENCE EDGES: {"isOpen":[],"eligibilityRefusal":["isOpen","unresolvedDependencies"],"isEligible":["eligibilityRefusal"],"findItem":[],"hasTerminalDisposition":[],"applicabilityApplies":[],"unresolvedDependencies":["applicabilityApplies","findItem","hasTerminalDisposition"],"dependenciesSatisfied":["applicabilityApplies","findItem","hasTerminalDisposition"]}
// OBSERVED FIELDS: [blockers, dependencies, itemId, items, qualificationApplicability, state, suspended]
// PROJECTED RECORD FIELDS:
//   WorkItem: [itemId, state, dependencies, blockers, qualificationApplicability]
//   Model: [suspended, items]
//
// CORRESPONDENCE RULES EXERCISED:
//   R-TYPE-NULLARY: Elm `type X = A | B` ⇒ Dafny `datatype X = A | B`
//   R-TYPE-STRING-ARG: Elm `| C String` ⇒ Dafny `| C(value: string)`
//   R-IF-CHAIN: Elm `if c then a else e` ⇒ Dafny nested if/then/else, branch order preserved
//   R-OP-OR-AND-EQ: Elm `||`, `&&`, `==` ⇒ Dafny `||`, `&&`, `==`
//   R-NOT: Elm `not x` ⇒ Dafny `!(x)`
//   R-LIST-EMPTY: Elm `List.isEmpty xs` ⇒ Dafny `|xs| == 0`
//   R-APP: Elm `f a b` (arity from the sort signature) ⇒ Dafny `f(a, b)`
//   R-FIELD: Elm record access `x.f` ⇒ Dafny datatype destructor `(x).f`
//   R-MAYBE-CASE: Elm `case e of Just x -> a  Nothing -> b` ⇒ Dafny `(match e case Just(x) => a case Nothing => b)`
//   R-JUST-NOTHING: Elm `Just x` ⇒ `Just(x)`; `Nothing` ⇒ `Nothing`; `True`/`False` ⇒ `true`/`false`
//   R-HEAD-OF-FILTER: Elm `List.head (List.filter (\v -> P) XS)` ⇒ first-match recursion over XS returning Maybe<T> (ordered list, FIRST match wins)
//   R-LIST-FILTER: Elm `List.filter (\v -> P) XS` ⇒ `(if P(XS[0]) then [XS[0]] else []) + f(XS[1..])` (ORDER AND MULTIPLICITY PRESERVED)
//   R-LIST-ALL: Elm `List.all (\v -> P) XS` ⇒ `P(XS[0]) && f(XS[1..])`, `true` on `[]`
//
// The record projection is the DECLARED representation: the closure is
// mechanically checked to observe ONLY these fields, and Elm is a pure
// language with no reflection, so a field never read cannot influence the
// decision. Fields outside the projection are irrelevant by construction.

datatype WorkState = Pending | InProgress | Blocked | AwaitingVerification | Verified | Attested | Decomposed | Withdrawn

datatype EvidenceApplicability = Applicable | NotApplicable(value: string)

datatype EligibilityRefusal = RefusedSuspended | RefusedClosedState | RefusedBlocked | RefusedDependency

datatype WorkItem = WorkItem(itemId: string, state: WorkState, dependencies: seq<string>, blockers: seq<string>, qualificationApplicability: EvidenceApplicability)

datatype Model = Model(suspended: bool, items: seq<WorkItem>)

// Elm `Maybe a` correspondence: NULLARY Nothing + Just with a payload.
datatype Maybe<T> = Nothing | Just(value: T)

function eligibilityRefusal(m: Model, item: WorkItem): Maybe<EligibilityRefusal> {
  (if (m).suspended then Just(RefusedSuspended) else (if !(isOpen((item).state)) then Just(RefusedClosedState) else (if (((item).state == Blocked) && !((|(item).blockers| == 0))) then Just(RefusedBlocked) else (if !((|unresolvedDependencies(m, (item).dependencies)| == 0)) then Just(RefusedDependency) else Nothing))))
}

function isEligible(m: Model, item: WorkItem): bool {
  (eligibilityRefusal(m, item) == Nothing)
}

function isOpen(state: WorkState): bool {
  ((((state == Pending) || (state == InProgress)) || (state == Blocked)) || (state == AwaitingVerification))
}

function unresolvedDependencies_filter(model: Model, dependencyIds: seq<string>): seq<string>
  decreases |dependencyIds|
{
  if |dependencyIds| == 0 then []
  else (if (match findItem(dependencyIds[0], model) case Just(item) => !((hasTerminalDisposition((item).state) && applicabilityApplies(item))) case Nothing => true) then [dependencyIds[0]] else []) + unresolvedDependencies_filter(model, dependencyIds[1..])
}

// correspondence: R-LIST-FILTER (order and multiplicity preserved)
function unresolvedDependencies(model: Model, dependencyIds: seq<string>): seq<string> { unresolvedDependencies_filter(model, dependencyIds) }

function findItem_headFilter(itemId: string, xs: seq<WorkItem>): Maybe<WorkItem>
  decreases |xs|
{
  if |xs| == 0 then Nothing
  else if ((xs[0]).itemId == itemId) then Just(xs[0])
  else findItem_headFilter(itemId, xs[1..])
}

// correspondence: R-HEAD-OF-FILTER (ordered list, FIRST match wins)
function findItem(itemId: string, model: Model): Maybe<WorkItem> { findItem_headFilter(itemId, (model).items) }

function hasTerminalDisposition(state: WorkState): bool {
  (((state == Verified) || (state == Attested)) || (state == Withdrawn))
}

function applicabilityApplies(item: WorkItem): bool {
  ((item).qualificationApplicability == Applicable)
}

function dependenciesSatisfied_all(model: Model, dependencyIds: seq<string>): bool
  decreases |dependencyIds|
{
  if |dependencyIds| == 0 then true
  else (match findItem(dependencyIds[0], model) case Just(item) => (hasTerminalDisposition((item).state) && applicabilityApplies(item)) case Nothing => false) && dependenciesSatisfied_all(model, dependencyIds[1..])
}

// correspondence: R-LIST-ALL (recursive conjunction, true on [])
function dependenciesSatisfied(model: Model, dependencyIds: seq<string>): bool { dependenciesSatisfied_all(model, dependencyIds) }
