-- ACT-CLINEMM-HEP-FOUNDATION-01 — Dhall policy, workload B (knowledge retrieval).
--
-- The adapter materialises the fixture input as ./input.dhall next to this
-- file, so the policy reads it through a relative import.
--
-- Output encoding (Dhall adapter boundary): a single Text literal holding
-- the qualifying identities joined by "," ("" for an empty result).
--
-- A record qualifies when relevant AND verified AND applicable. Duplicate
-- identities are preserved; the policy does not deduplicate.
--
-- NOTE ON ORDER: Dhall's List/fold is cons-style and evaluates inside-out, so
-- the accumulator is PREPENDED. That preserves the input order of the
-- qualifying records (measured, see LANGUAGE-QUALIFICATION.md).
let filter = ./Prelude/List/filter
let map = ./Prelude/List/map
let input = ./input.dhall

let Rec = { id : Text, relevant : Bool, verified : Bool, applicable : Bool, notes : List Text }

let qualifies = \(r : Rec) -> r.relevant && r.verified && r.applicable

let matched = filter Rec qualifies input.records

let identities = map Rec Text (\(r : Rec) -> r.id) matched

let joined =
  List/fold
    Text
    identities
    { found : Bool, out : Text }
    (\(x : Text)
     -> \(acc : { found : Bool, out : Text })
     -> if acc.found then { found = True, out = x ++ "," ++ acc.out } else { found = True, out = x })
    { found = False, out = "" }

in  joined.out
