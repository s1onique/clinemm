// ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified decision contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// decision functions (`Normalize`, `InModelCatalog`, `Decide`) over the frozen
// finite population, so every emitted row is a PRODUCED value from the
// verified contract — not a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/mps02.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/mps02witness
//   bun <clean-disposable-dir>/mps02witness.js
include "mps02.skill-invocation-mode.dfy"

function RawName(r: RawMode): string
{
  match r
  case Absent => "absent"
  case BoolFalse => "false"
  case BoolTrue => "true"
  case Malformed => "malformed"
}

function ChannelName(c: Channel): string
{
  match c
  case ModelChannel => "model"
  case UserChannel => "user"
}

function OriginName(o: Origin): string
{
  match o
  case HostUser => "host"
  case ModelControlled => "model"
}

function DecisionName(d: Decision): string
{
  match d
  case Invoke(_) => "invoke"
  case Refuse => "refuse"
}

function BoolName(b: bool): string
{
  if b then "true" else "false"
}

/**
 * Emit the complete finite population:
 *   4 raw modes x 2 enabled x 2 model admission x 2 channels x 2 origins = 64 rows
 * plus the fixed identity used for the row (id = 7, arbitrary but fixed) and
 * the model-catalogue membership of the record.
 *
 * `Main` asserts NOTHING: the correspondence runner compares these rows against
 * the production decision seam observed through REAL production functions.
 */
method Main()
{
  var raws: seq<RawMode> := [Absent, BoolFalse, BoolTrue, Malformed];
  var chs: seq<Channel> := [ModelChannel, UserChannel];
  var origins: seq<Origin> := [HostUser, ModelControlled];
  for i := 0 to |raws| {
    for e := 0 to 2 {
      var enabled := e == 1;
      for a := 0 to 2 {
        var admitted := a == 1;
        var rec := Record(7, enabled, raws[i], admitted);
        var cat := InModelCatalog(rec);
        for c := 0 to |chs| {
          for o := 0 to |origins| {
            var d := Decide(rec, chs[c], origins[o]);
            print RawName(raws[i]), "|", BoolName(enabled), "|", BoolName(admitted),
                  "|", ChannelName(chs[c]), "|", OriginName(origins[o]),
                  "|", BoolName(cat), "|", DecisionName(d), "\n";
          }
        }
      }
    }
  }
}
