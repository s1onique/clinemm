-- ACT-CLINEMM-HEP-FOUNDATION-01 — Dhall policy, workload C (TWL scheduling).
--
-- The adapter materialises the fixture input as ./input.dhall next to this
-- file, so the policy reads it through a relative import.
--
-- Output encoding (Dhall adapter boundary): a single Text literal holding
-- either "RECOMMEND:<id>" or "ABSTAIN".
--
-- An item is eligible when not completed, not blocked and prerequisites met.
-- The FIRST eligible item in input order is recommended. The policy performs
-- no ledger transition; it only recommends.
let input = ./input.dhall

let Item = { id : Text, completed : Bool, blocked : Bool, prerequisitesMet : Bool }

let eligible = \(i : Item) -> if i.completed then False else (if i.blocked then False else i.prerequisitesMet)

-- NOTE ON ORDER: Dhall's List/fold is cons-style and evaluates inside-out, so
-- the LAST eligible item in input order is written last and therefore wins.
-- That yields the FIRST eligible item in input order, which is the
-- deterministic tie-break the contract requires (measured, see
-- LANGUAGE-QUALIFICATION.md).
let picked =
  List/fold
    Item
    input.items
    { found : Bool, id : Text }
    (\(i : Item)
     -> \(acc : { found : Bool, id : Text })
     -> if eligible i then { found = True, id = i.id } else acc)
    { found = False, id = "" }

in  if picked.found then "RECOMMEND:" ++ picked.id else "ABSTAIN"
