# C2 delta to the C1 operator usage note

The C1 operator usage note (`.factory/evidence/ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01/operator-usage-note.md`)
is RETAINED verbatim. Exactly two observable behaviours changed, both narrower:

1. **Disabled capability no longer records a dormant grant.**
   Running `ClineMM: Authorize Task Evidence View` while the capability is
   disabled now stops before the view picker and the confirmation dialog and
   reports that nothing was authorized and no grant was recorded. The C1 note's
   "a grant may be recorded while disabled; nothing is disclosed until the
   capability is enabled" sentence no longer describes the product: enable the
   capability through the ordinary activation seam first, then authorize.
   The same rule is enforced at the trusted commitment boundary, so a capability
   that becomes unavailable while the confirmation dialog is open also commits
   nothing.

2. **A confirmation that goes stale because the grant state changed is refused.**
   If the grant for the task is revoked, replaced or released while the
   confirmation dialog is open, the confirmation is obsolete: it is refused with
   "authorization request superseded" and nothing is authorized. A revocation is
   never undone by an earlier confirmation. Run the control again to decide about
   the current state — a fresh, explicit confirmation works normally.

Everything else is unchanged: same commands, same closed view vocabulary, same
one-view task-scoped grant, same revocation control, same read-only bounded
output (4096 UTF-16 code units, 24 items), `task-evidence-view` still DEFAULT_OFF
in stable and dogfood profiles, and the flag alone still grants nothing.
