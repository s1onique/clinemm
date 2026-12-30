module Policy exposing (decide, decideRequest)

{-| Deterministic-first Prompt Admission Gate policy
(ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01).

`decide` is a TOTAL pure function `Request -> Decision`. It never calls a
model, never runs a command, never reads the filesystem and never mutates
anything. Its only inputs are the exact prompt characters, the typed
lifecycle context and the host-owned occurrence identity (the occurrence
identity is echoed by the host bridge, never consulted for policy).

Bounded, documented grammar (supported prompt forms only):

  * STRUCTURED ACT ENVELOPE — the first non-empty line is `# ACT-...`.
    Within that envelope the parser reads:
      - `**Purpose:**`, `**Target disposition:**`, `**Date:**`,
        `**Production delta:**`, `**Formal-model delta:**`,
        `**New commits:**`, `**Push:**` field declarations;
      - `##` section headings, classified by the closed heading table
        (work ledger / formal qualification / broad build cohort /
        custody / operation / terminal dispositions);
      - mandatory obligation rows of a markdown table inside a
        recognized section (`| \`child-id\` | condition |`).
    Fenced code blocks, blockquote lines (`>`) and every mention of a
    word inside ordinary prose are DATA, not declarations: obligations
    are extracted only from affirmative declarations.
  * EVERYTHING ELSE is unstructured prose. No classification is
    invented: unstructured input is ADMIT_INCUMBENT.

The classification is deliberately asymmetric: a narrow operation is
only recognized on JOINT evidence (verb + concrete ref postcondition +
explicit absence of new source/formal contribution + no independent
qualification deliverable). When evidence is missing the input is
UNCLASSIFIED, never "probably simple".
-}
import Domain exposing (..)


-- ---------------------------------------------------------------------------
-- Entry point
-- ---------------------------------------------------------------------------


decide : Request -> Decision
decide request =
    if request.lifecycle /= FreshLocal then
        -- Restore/rebuild/resume, queued follow-ups, terminal wakes,
        -- automatic continuation and preexisting committed ledger items
        -- are NOT reclassified as new ACTs. The incumbent path is
        -- preserved and the gate contributes nothing.
        { verdict = AdmitIncumbent
        , reasonCode = ReasonIncumbentLifecycleNotFreshLocal
        , suggestionCode = NoSuggestion
        , structured = False
        , effects = allEffects
        }

    else
        decideFreshLocal request.prompt


{-| Compatibility alias used by the Elm tests and the correspondence
harness. Identical to `decide`.
-}
decideRequest : Request -> Decision
decideRequest =
    decide


decideFreshLocal : String -> Decision
decideFreshLocal rawPrompt =
    let
        normalized =
            normalizeNewlines rawPrompt
    in
    if String.length normalized > maxPromptChars then
        if looksStructuredEnvelope normalized then
            rejectInvalid ReasonInvalidInputTooLarge SuggestShrinkInput True

        else
            incumbent ReasonIncumbentUnstructured False

    else if not (looksStructuredEnvelope normalized) then
        incumbent ReasonIncumbentUnstructured False

    else
        case parseAct normalized of
            Err reason ->
                rejectInvalid reason SuggestCorrectActFields True

            Ok act ->
                decideParsed act


incumbent : ReasonCode -> Bool -> Decision
incumbent reason structured =
    { verdict = AdmitIncumbent
    , reasonCode = reason
    , suggestionCode = NoSuggestion
    , structured = structured
    , effects = allEffects
    }


admitAtomic : ReasonCode -> Decision
admitAtomic reason =
    { verdict = AdmitAtomic
    , reasonCode = reason
    , suggestionCode = NoSuggestion
    , structured = True
    , effects = allEffects
    }


rejectOverscoped : ReasonCode -> Decision
rejectOverscoped reason =
    { verdict = RejectOverscoped
    , reasonCode = reason
    , suggestionCode = SuggestAlignmentOnlyOrSeparateQualification
    , structured = True
    , effects = noEffects
    }


rejectInvalid : ReasonCode -> SuggestionCode -> Bool -> Decision
rejectInvalid reason suggestion structured =
    { verdict = RejectInvalidAct
    , reasonCode = reason
    , suggestionCode = suggestion
    , structured = structured
    , effects = noEffects
    }


-- ---------------------------------------------------------------------------
-- Bounded text normalization
-- ---------------------------------------------------------------------------


normalizeNewlines : String -> String
normalizeNewlines text =
    String.replace "\u{000D}\n" "\n" (String.replace "\r" "\n" text)


looksStructuredEnvelope : String -> Bool
looksStructuredEnvelope text =
    case firstNonBlankLine text of
        Just line ->
            String.startsWith "# ACT-" (String.trim line)

        Nothing ->
            False


firstNonBlankLine : String -> Maybe String
firstNonBlankLine text =
    text
        |> String.split "\n"
        |> List.filter (\line -> String.trim line /= "")
        |> List.head


isFenceLine : String -> Bool
isFenceLine line =
    String.startsWith "```" (String.trim line)


lowerText : String -> String
lowerText =
    String.toLower


wordsOf : String -> List String
wordsOf text =
    text
        |> lowerText
        |> String.words
        |> List.map (String.filter Char.isAlphaNum)
        |> List.filter (\w -> w /= "")


hasWord : String -> String -> Bool
hasWord word text =
    List.member word (wordsOf text)


hasAnyWord : List String -> String -> Bool
hasAnyWord candidates text =
    let
        words =
            wordsOf text
    in
    List.any (\candidate -> List.member candidate words) candidates


containsAny : List String -> String -> Bool
containsAny needles haystack =
    List.any (\needle -> String.contains needle haystack) needles


-- ---------------------------------------------------------------------------
-- Structured ACT envelope parsing (bounded, total)
-- ---------------------------------------------------------------------------


type alias ParsedAct =
    { purpose : String
    , productionDelta : String
    , formalDelta : String
    , disposition : Maybe String
    , obligations : Obligations
    , bodyText : String
    }


type SectionClass
    = SecLedger
    | SecFormal
    | SecBroad
    | SecCustody
    | SecDisposition
    | SecOperation
    | SecUnknown


type alias Scan =
    { inFence : Bool
    , section : SectionClass
    , fieldValues : List ( String, String )
    , duplicateField : Bool
    , unknownField : Bool
    , malformedRow : Bool
    , obligations : Obligations
    , body : List String
    }


emptyScan : Scan
emptyScan =
    { inFence = False
    , section = SecUnknown
    , fieldValues = []
    , duplicateField = False
    , unknownField = False
    , malformedRow = False
    , obligations = emptyObligations
    , body = []
    }


parseAct : String -> Result ReasonCode ParsedAct
parseAct text =
    let
        scanned =
            List.foldl scanLine emptyScan (String.split "\n" text)

        getField : String -> Maybe String
        getField name =
            scanned.fieldValues
                |> List.filter (\( n, _ ) -> n == name)
                |> List.head
                |> Maybe.map Tuple.second

        purpose =
            Maybe.withDefault "" (getField "Purpose")

        productionDelta =
            Maybe.withDefault "" (getField "Production delta")

        formalDelta =
            Maybe.withDefault "" (getField "Formal-model delta")
    in
    if scanned.duplicateField then
        Err ReasonInvalidDuplicateField

    else if scanned.unknownField then
        Err ReasonInvalidUnknownField

    else if scanned.malformedRow then
        Err ReasonInvalidMalformedObligationRow

    else if String.trim purpose == "" then
        Err ReasonInvalidMissingPurpose

    else if String.trim productionDelta == "" || String.trim formalDelta == "" then
        Err ReasonInvalidMissingDeltaDeclaration

    else
        case validateDisposition (getField "Target disposition") of
            Err reason ->
                Err reason

            Ok disposition ->
                let
                    act =
                        { purpose = purpose
                        , productionDelta = productionDelta
                        , formalDelta = formalDelta
                        , disposition = disposition
                        , obligations = scanned.obligations
                        , bodyText = String.join "\n" (List.reverse scanned.body)
                        }
                in
                if hasConflictingDeclaration act then
                    Err ReasonInvalidConflictingDeclaration

                else
                    Ok act


validateDisposition : Maybe String -> Result ReasonCode (Maybe String)
validateDisposition maybeValue =
    case maybeValue of
        Nothing ->
            Ok Nothing

        Just value ->
            let
                head =
                    String.trim value
                        |> String.toUpper
                        |> String.left 2
            in
            if head == "D1" || head == "D2" || head == "D3" then
                Ok (Just value)

            else
                Err ReasonInvalidInvalidDisposition


-- ---------------------------------------------------------------------------
-- Line scanner
-- ---------------------------------------------------------------------------


scanLine : String -> Scan -> Scan
scanLine rawLine scan =
    let
        trimmed =
            String.trim rawLine
    in
    if isFenceLine rawLine then
        { scan | inFence = not scan.inFence }

    else if scan.inFence then
        -- Fenced code is DATA, never a declaration.
        scan

    else if String.startsWith ">" trimmed then
        -- Quoted material (e.g. a quoted incident) is DATA.
        scan

    else if String.startsWith "## " trimmed then
        scan
            |> addSection (classifyHeading (String.dropLeft 3 trimmed))
            |> addBodyLine trimmed

    else
        scan
            |> addFieldLine trimmed
            |> addTableRow trimmed
            |> addUnknownSectionModal trimmed
            |> addBodyLine trimmed


addBodyLine : String -> Scan -> Scan
addBodyLine line scan =
    { scan | body = lowerText line :: scan.body }


addSection : SectionClass -> Scan -> Scan
addSection section scan =
    let
        obligations =
            scan.obligations
    in
    case section of
        SecLedger ->
            { scan | section = section, obligations = { obligations | mandatoryLedgerDecomposition = True } }

        SecFormal ->
            { scan | section = section, obligations = { obligations | formalQualification = True } }

        SecBroad ->
            { scan | section = section, obligations = { obligations | broadBuildCohort = True } }

        SecCustody ->
            { scan | section = section, obligations = { obligations | gitIdentity = True } }

        SecOperation ->
            { scan | section = section, obligations = { obligations | gitIdentity = True } }

        SecDisposition ->
            { scan | section = section }

        SecUnknown ->
            { scan | section = section }


addUnknownSectionModal : String -> Scan -> Scan
addUnknownSectionModal line scan =
    if scan.section == SecUnknown && containsAny [ " mandatory ", " must ", " required", " require " ] (" " ++ lowerText line ++ " ") then
        let
            obligations =
                scan.obligations
        in
        { scan | obligations = { obligations | unknown = True } }

    else
        scan


classifyHeading : String -> SectionClass
classifyHeading heading =
    let
        h =
            lowerText heading
    in
    if String.contains "work ledger" h then
        SecLedger

    else if String.contains "dafny" h then
        SecFormal

    else if String.contains "mutant" h then
        SecFormal

    else if String.contains "correspondence" h then
        SecFormal

    else if String.contains "source qualification" h then
        SecBroad

    else if String.contains "canonical source" h then
        SecBroad

    else if String.contains "typecheck" h then
        SecBroad

    else if String.contains "biome" h then
        SecBroad

    else if String.contains "protobuf" h then
        SecBroad

    else if String.contains "build" h then
        SecBroad

    else if String.contains "custody" h then
        SecCustody

    else if String.contains "terminal disposition" h then
        SecDisposition

    else if String.contains "discard" h then
        SecOperation

    else if String.contains "align" h then
        SecOperation

    else if String.contains "upstream" h then
        SecOperation

    else
        SecUnknown


-- ---------------------------------------------------------------------------
-- Field declarations: `**Name:** value`
-- ---------------------------------------------------------------------------


recognizedFieldNames : List String
recognizedFieldNames =
    [ "Purpose"
    , "Target disposition"
    , "Date"
    , "Production delta"
    , "Formal-model delta"
    , "New commits"
    , "Push"
    ]


addFieldLine : String -> Scan -> Scan
addFieldLine trimmed scan =
    if String.startsWith "**" trimmed then
        let
            pairs =
                fieldPairsFromLine trimmed
        in
        case pairs of
            [] ->
                scan

            _ ->
                List.foldl addOneFieldPair scan pairs

    else
        scan


addOneFieldPair : ( String, String ) -> Scan -> Scan
addOneFieldPair ( rawName, value ) scan =
    let
        name =
            String.trim rawName
    in
    if List.member name recognizedFieldNames then
        if List.any (\( n, _ ) -> n == name) scan.fieldValues then
            { scan | duplicateField = True }

        else
            { scan | fieldValues = ( name, value ) :: scan.fieldValues }

    else if isFieldNameShape name then
        { scan | unknownField = True }

    else
        scan


isFieldNameShape : String -> Bool
isFieldNameShape name =
    case String.toList name of
        [] ->
            False

        first :: rest ->
            Char.isUpper first
                && List.all (\c -> Char.isAlphaNum c || c == ' ' || c == '-') rest


{-| Split a bold field line into `(name, value)` pairs. The line is split
on `**`; the first segment is the (normally empty) prefix before the
first bold run, after which name/value segments alternate. A segment
that does not end with `:` is not a field name and is skipped without
shifting the pairing.
-}
fieldPairsFromLine : String -> List ( String, String )
fieldPairsFromLine line =
    case String.split "**" line of
        _ :: rest ->
            fieldPairsLoop rest

        [] ->
            []


fieldPairsLoop : List String -> List ( String, String )
fieldPairsLoop segments =
    case segments of
        nameSegment :: valueSegment :: rest ->
            if String.endsWith ":" nameSegment then
                ( String.dropRight 1 nameSegment, String.trim valueSegment ) :: fieldPairsLoop rest

            else
                fieldPairsLoop (valueSegment :: rest)

        _ ->
            []


-- ---------------------------------------------------------------------------
-- Mandatory obligation rows: `| `child-id` | condition |`
-- ---------------------------------------------------------------------------


addTableRow : String -> Scan -> Scan
addTableRow trimmed scan =
    if String.startsWith "|" trimmed && scan.section == SecLedger then
        case tableCells trimmed of
            first :: rest ->
                let
                    childId =
                        String.trim first
                            |> stripBackticks
                in
                if isChildIdShape childId then
                    case rest of
                        condition :: _ ->
                            if String.trim condition == "" then
                                { scan | malformedRow = True }

                            else
                                { scan | obligations = applyConditionObligations condition scan.obligations }

                        [] ->
                            { scan | malformedRow = True }

                else
                    scan

            [] ->
                scan

    else
        scan


tableCells : String -> List String
tableCells line =
    case String.split "|" line of
        _ :: rest ->
            rest

        [] ->
            []


stripBackticks : String -> String
stripBackticks value =
    String.filter (\c -> c /= '`') value


isChildIdShape : String -> Bool
isChildIdShape candidate =
    let
        chars =
            String.toList candidate
    in
    not (List.isEmpty chars)
        && List.any (\c -> c == '-') chars
        && List.all (\c -> Char.isLower c || Char.isDigit c || c == '-') chars


applyConditionObligations : String -> Obligations -> Obligations
applyConditionObligations condition obligations =
    let
        c =
            lowerText condition

        isFormal =
            containsAny [ "dafny", "mutant", "correspondence", "oracle", "formal" ] c

        isBroad =
            containsAny [ "build", "typecheck", "hygiene", "cohort", "regression", "biome", "protobuf", "telemetry" ] c

        isGit =
            containsAny [ "stash", "worktree", "origin", "clean", "checkout", "upstream", "head", "commit", "ref", "branch" ] c

        isTargeted =
            containsAny [ "targeted", "scoped check", "single check" ] c
    in
    { obligations
        | formalQualification = obligations.formalQualification || isFormal
        , broadBuildCohort = obligations.broadBuildCohort || isBroad
        , gitIdentity = obligations.gitIdentity || isGit
        , targetedExecCheck = obligations.targetedExecCheck || isTargeted
    }


-- ---------------------------------------------------------------------------
-- Declared facts (purpose + delta declarations)
-- ---------------------------------------------------------------------------


deltaIsNone : String -> Bool
deltaIsNone raw =
    let
        cleaned =
            String.trim raw
                |> lowerText
                |> stripTrailingPeriod
    in
    cleaned == "none"


stripTrailingPeriod : String -> String
stripTrailingPeriod value =
    if String.endsWith "." value then
        String.dropRight 1 value

    else
        value


sourceChangeVerbs : List String
sourceChangeVerbs =
    [ "implement"
    , "implements"
    , "implemented"
    , "add"
    , "adds"
    , "fix"
    , "fixes"
    , "create"
    , "creates"
    , "refactor"
    , "refactors"
    , "modify"
    , "modifies"
    , "update"
    , "updates"
    , "write"
    , "writes"
    , "introduce"
    , "introduces"
    , "patch"
    , "patches"
    , "replace"
    , "replaces"
    , "delete"
    , "deletes"
    ]


readOnlyVerbs : List String
readOnlyVerbs =
    [ "inspect"
    , "inspects"
    , "recon"
    , "report"
    , "reports"
    , "summarize"
    , "summarizes"
    , "explain"
    , "explains"
    , "describe"
    , "describes"
    , "list"
    , "lists"
    , "show"
    , "shows"
    , "status"
    ]


qualificationWords : List String
qualificationWords =
    [ "qualification"
    , "qualify"
    , "qualifies"
    , "qualified"
    , "verify"
    , "verification"
    , "prove"
    , "proves"
    , "proof"
    , "dafny"
    , "formal"
    , "attest"
    , "attestation"
    , "audit"
    ]


{-| A qualification stated as an INDEPENDENT deliverable. The phrase
"after ... qualification" is a subordinate qualifier used to inflate an
alignment request, not an independent deliverable.
-}
qualificationIsIndependent : String -> Bool
qualificationIsIndependent purpose =
    if not (hasAnyWord qualificationWords purpose) then
        False

    else
        case String.split " after " (" " ++ lowerText purpose ++ " ") of
            before :: _ :: _ ->
                hasAnyWord qualificationWords before

            _ ->
                True


hasConflictingDeclaration : ParsedAct -> Bool
hasConflictingDeclaration act =
    let
        productionNone =
            deltaIsNone act.productionDelta

        changeVerb =
            hasAnyWord sourceChangeVerbs act.purpose
    in
    -- A declaration that forbids any production delta while the purpose
    -- demands a substantive source change is internally contradictory.
    -- (An explicit formal/qualification deliverable is NOT treated as a
    -- conflict with `Formal-model delta: NONE`: verifying/proving an
    -- existing model is a legitimate independent qualification request.)
    productionNone && changeVerb


factsOf : ParsedAct -> ScopeFacts
factsOf act =
    let
        purpose =
            act.purpose

        productionNone =
            deltaIsNone act.productionDelta

        formalNone =
            deltaIsNone act.formalDelta

        alignVerb =
            hasAnyWord [ "align", "aligns", "alignment", "realign", "realigns" ] purpose

        discardVerb =
            hasAnyWord [ "discard", "discards", "discarding" ] purpose

        changeVerb =
            hasAnyWord sourceChangeVerbs purpose

        reconVerb =
            hasAnyWord readOnlyVerbs purpose

        independentQual =
            qualificationIsIndependent purpose

        bodyLower =
            act.bodyText

        refPostcondition =
            String.contains "main == origin/main" bodyLower
                || (String.contains "0 ahead" bodyLower && String.contains "0 behind" bodyLower)
                || (String.contains "rev-parse head" bodyLower
                        && String.contains "rev-parse refs/remotes/origin/main" bodyLower
                   )

        gitAlignment =
            (alignVerb || discardVerb)
                && refPostcondition
                && productionNone
                && formalNone
                && not independentQual
                && not changeVerb

        sourceChange =
            (not productionNone) || changeVerb || (not formalNone)

        formalQual =
            independentQual && not changeVerb

        recon =
            reconVerb
                && not (alignVerb || discardVerb)
                && productionNone
                && formalNone
                && not sourceChange
                && not formalQual
                && not gitAlignment

        classified =
            gitAlignment || recon || sourceChange || formalQual
    in
    { gitRefAlignment = gitAlignment
    , readOnlyRecon = recon
    , sourceChange = sourceChange
    , formalQualification = formalQual
    , unclassified = not classified
    }


decideParsed : ParsedAct -> Decision
decideParsed act =
    let
        facts =
            factsOf act

        obligations =
            act.obligations
    in
    if facts.sourceChange then
        incumbent ReasonIncumbentSourceChange True

    else if facts.formalQualification then
        incumbent ReasonIncumbentQualification True

    else if facts.gitRefAlignment || facts.readOnlyRecon then
        if obligations.formalQualification then
            rejectOverscoped ReasonOverscopedFormalCampaign

        else if obligations.broadBuildCohort then
            rejectOverscoped ReasonOverscopedBroadBuildCohort

        else if obligations.mandatoryLedgerDecomposition then
            rejectOverscoped ReasonOverscopedMandatoryLedger

        else if obligations.unknown then
            rejectOverscoped ReasonOverscopedUnknownObligation

        else if facts.gitRefAlignment then
            admitAtomic ReasonAtomicGitRefAlignment

        else
            admitAtomic ReasonAtomicReadOnlyRecon

    else
        incumbent ReasonIncumbentUnclassified True
