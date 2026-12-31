// ACT-CLINEMM-OPD-02 — ADVERSE CONTROL M16 (LEAK UNBOUNDED PROSE).
// Expected disposition: REJECTED.
include "../opd02.pause-authority.dfy"

module Opd02MutantM16 {
  import opened Opd02PauseAuthority

  // THE MUTATION: the projected detail can carry RAW unbounded prose.
  datatype DetailM16 =
    | BoundedDetailM16(detail: PauseDetail)
    | UnboundedProseM16(text: string)

  function ProjectDetailM16(d: PauseDiagnosis, raw: string): DetailM16
  {
    match d
    case DiagnosisIntegrityFault(_) => UnboundedProseM16(raw)
    case _ => BoundedDetailM16(DetailOf(d))
  }

  // REQUIRED property (T9): the detail is drawn from the CLOSED vocabulary
  // only. Must FAIL.
  lemma M16_NoUnboundedProse(d: PauseDiagnosis, raw: string)
    ensures !ProjectDetailM16(d, raw).UnboundedProseM16?
  { }
}
