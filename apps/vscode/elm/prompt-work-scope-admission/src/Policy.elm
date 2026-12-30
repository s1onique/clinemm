module Policy exposing (decide, decideObserved, decideRequest, Observation)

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


{-| Bounded internal projection of the NORMALIZED parser facts, carried on the
SAME outbound decision message and bound to the SAME occurrence identity.

It exists so the executable correspondence harness can read the facts the
shipping parser actually produced instead of being handed a hand-written
expected key. It is NOT a second decision surface: it never feeds back into
`decide`, and `decide` remains a pure `Request -> Decision`.
-}
type alias Observation =
    { classification : String
    , dialect : String
    , lifecycle : String
    , facts : Maybe ScopeFacts
    , obligations : Maybe Obligations
    , malformedReason : Maybe ReasonCode
    }


decideObserved : Request -> ( Decision, Observation )
decideObserved request =
    if request.lifecycle /= FreshLocal then
        -- Restore/rebuild/resume, queued follow-ups, terminal wakes,
        -- automatic continuation and preexisting committed ledger items
        -- are NOT reclassified as new ACTs. The incumbent path is
        -- preserved and the gate contributes nothing.
        ( { verdict = AdmitIncumbent
          , reasonCode = ReasonIncumbentLifecycleNotFreshLocal
          , suggestionCode = NoSuggestion
          , structured = False
          , effects = allEffects
          }
        , { classification = "lifecycle"
          , dialect = "none"
          , lifecycle = lifecycleTag request.lifecycle
          , facts = Nothing
          , obligations = Nothing
          , malformedReason = Nothing
          }
        )

    else
        decideFreshLocalObserved request.prompt


decide : Request -> Decision
decide request =
    Tuple.first (decideObserved request)


{-| Compatibility alias used by the Elm tests and the correspondence
harness. Identical to `decide`.
-}
decideRequest : Request -> Decision
decideRequest =
    decide


decideFreshLocal : String -> Decision
decideFreshLocal rawPrompt =
    Tuple.first (decideFreshLocalObserved rawPrompt)


decideFreshLocalObserved : String -> ( Decision, Observation )
decideFreshLocalObserved rawPrompt =
    let
        normalized =
            normalizeNewlines rawPrompt
    in
    if String.length normalized > maxPromptChars then
        if looksStructuredEnvelope normalized then
            ( rejectInvalid ReasonInvalidInputTooLarge SuggestShrinkInput True
            , malformedObservation (dialectTag (envelopeDialect normalized)) ReasonInvalidInputTooLarge
            )

        else
            ( incumbent ReasonIncumbentUnstructured False
            , unstructuredObservation
            )

    else
        case envelopeDialect normalized of
            NoActEnvelope ->
                ( incumbent ReasonIncumbentUnstructured False
                , unstructuredObservation
                )

            StrictActEnvelope ->
                case parseAct normalized of
                    Err reason ->
                        ( rejectInvalid reason SuggestCorrectActFields True
                        , malformedObservation "strict" reason
                        )

                    Ok act ->
                        structuredObservation "strict" act

            LegacyActEnvelope ->
                case parseLegacyAct normalized of
                    Err reason ->
                        ( rejectInvalid reason SuggestCorrectActFields True
                        , malformedObservation "legacy" reason
                        )

                    Ok act ->
                        structuredObservation "legacy" act


structuredObservation : String -> ParsedAct -> ( Decision, Observation )
structuredObservation dialect act =
    let
        facts =
            factsOf act
    in
    ( decideParsed act
    , { classification = "structured"
      , dialect = dialect
      , lifecycle = "fresh_local"
      , facts = Just facts
      , obligations = Just act.obligations
      , malformedReason = Nothing
      }
    )


malformedObservation : String -> ReasonCode -> Observation
malformedObservation dialect reason =
    { classification = "malformed"
    , dialect = dialect
    , lifecycle = "fresh_local"
    , facts = Nothing
    , obligations = Nothing
    , malformedReason = Just reason
    }


unstructuredObservation : Observation
unstructuredObservation =
    { classification = "unstructured"
    , dialect = "none"
    , lifecycle = "fresh_local"
    , facts = Nothing
    , obligations = Nothing
    , malformedReason = Nothing
    }


{-| Wire tag of the request's typed lifecycle context. The observation echoes
the ACTUAL lifecycle the host supplied, so the correspondence harness can
select the oracle row from observed data instead of a hand-written key.
-}
lifecycleTag : Lifecycle -> String
lifecycleTag lifecycle =
    case lifecycle of
        FreshLocal ->
            "fresh_local"

        Restore ->
            "restore"

        QueuedFollowUp ->
            "queued_followup"

        AutomaticContinuation ->
            "automatic_continuation"

        OtherLifecycle ->
            "other"


dialectTag : EnvelopeDialect -> String
dialectTag dialect =
    case dialect of
        NoActEnvelope ->
            "none"

        StrictActEnvelope ->
            "strict"

        LegacyActEnvelope ->
            "legacy"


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
    envelopeDialect text /= NoActEnvelope


{-| EXPLICIT STRUCTURAL ENVELOPE DISCRIMINATOR (deterministic, total).

Two positively identified ACT envelope dialects and one absence:

  * `StrictActEnvelope` - the first non-blank line is an ACT heading AND the
    document declares at least one strict `**Field:**` declaration. This is
    the grammar the PAG evidence was qualified on; its strict validation
    (mandatory Purpose, mandatory delta declarations, duplicate /
    conflicting / unknown / invalid-disposition / malformed-row rejection)
    is UNCHANGED.

  * `LegacyActEnvelope` - the first non-blank line is an ACT heading (either
    `# ACT-...` or the historical bare `ACT-...` identifier line) AND the
    document carries at least one historical plain `Field: value` header
    declaration. The historical envelope has no `**Field:**` bold
    declarations, aliases the disposition as `Disposition sought`, carries
    `Scope` metadata and has no newer delta declarations. That absence is
    recognized as an ABSENCE: it is never read as `NONE`, so no trusted
    "no production change" fact is invented and no atomic verdict can
    arise from it.

  * `NoActEnvelope` - no ACT heading, or an ACT heading with neither a
    strict declaration nor a historical declaration. Unsupported legacy
    prose/metadata therefore stays ordinary incumbent input and is NEVER
    reclassified as malformed merely because it starts with an ACT
    heading.
-}
envelopeDialect : String -> EnvelopeDialect
envelopeDialect text =
    case firstNonBlankLine text of
        Nothing ->
            NoActEnvelope

        Just rawLine ->
            let
                line =
                    String.trim rawLine
            in
            if not (isActHeadingLine line) then
                NoActEnvelope

            else if hasStrictFieldDeclaration text then
                StrictActEnvelope

            else if not (List.isEmpty (legacyHeaderPairs text)) then
                LegacyActEnvelope

            else
                NoActEnvelope


type EnvelopeDialect
    = NoActEnvelope
    | StrictActEnvelope
    | LegacyActEnvelope


isActHeadingLine : String -> Bool
isActHeadingLine line =
    String.startsWith "# ACT-" line || isBareActIdentifier line


{-| The historical ACT title line: a bare `ACT-...` identifier at the start of
the document, carrying only upper-case letters, digits and hyphens.
-}
isBareActIdentifier : String -> Bool
isBareActIdentifier line =
    String.startsWith "ACT-" line
        && String.length line > 4
        && List.all (\c -> Char.isUpper c || Char.isDigit c || c == '-') (String.toList line)


{-| Positive identification of the STRICT dialect: at least one top-level
(non-fenced, non-quoted) `**Name:**` declaration with a field-name-shaped
name. Grounded in actual declarations, never in position alone.
-}
hasStrictFieldDeclaration : String -> Bool
hasStrictFieldDeclaration text =
    Tuple.second
        (List.foldl strictFieldEvidence ( False, False ) (String.split "\n" text))


strictFieldEvidence : String -> ( Bool, Bool ) -> ( Bool, Bool )
strictFieldEvidence rawLine ( inFence, found ) =
    let
        trimmed =
            String.trim rawLine
    in
    if isFenceLine rawLine then
        ( not inFence, found )

    else if inFence || found then
        ( inFence, found )

    else if String.startsWith ">" trimmed then
        ( inFence, found )

    else if String.startsWith "**" trimmed then
        ( inFence
        , fieldPairsFromLine trimmed
            |> List.any (\( name, _ ) -> isFieldNameShape (String.trim name))
        )

    else
        ( inFence, found )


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


{-| Historical disposition validation: the strict `D1`/`D2`/`D3` prefix OR the
historical `(D1)` marker carried anywhere in the declared disposition name.
A declared disposition that carries neither is a recognizable malformed
supported declaration and still fails closed.
-}
validateLegacyDisposition : Maybe String -> Result ReasonCode (Maybe String)
validateLegacyDisposition maybeValue =
    case maybeValue of
        Nothing ->
            Ok Nothing

        Just value ->
            let
                upper =
                    String.trim value |> String.toUpper

                head =
                    String.left 2 upper
            in
            if head == "D1" || head == "D2" || head == "D3" || containsAny [ "(D1)", "(D2)", "(D3)" ] upper then
                Ok (Just value)

            else
                Err ReasonInvalidInvalidDisposition


{-| Parse a positively identified LEGACY ACT envelope.

Deliberate, documented differences from the strict dialect:

  * the absence of `Production delta` / `Formal-model delta` is RECOGNIZED as
    an absence (the value stays empty, which is NOT the `NONE` declaration).
    No trusted "no production change" fact is invented, so `sourceChange`
    stays true and an atomic verdict cannot arise from the absence;
  * an unrecognized plain header word is ignored (unsupported legacy
    metadata is not reclassified as malformed);
  * `Purpose` is not mandatory.

Recognizable CONTRADICTORY/MALFORMED supported declarations still fail
closed: duplicate recognized declaration, invalid disposition, conflicting
declaration and malformed obligation row.
-}
parseLegacyAct : String -> Result ReasonCode ParsedAct
parseLegacyAct text =
    let
        pairs =
            List.map (\( name, value ) -> ( canonicalLegacyField name, value )) (legacyHeaderPairs text)

        scanned =
            List.foldl scanLineLegacy emptyScan (String.split "\n" text)

        getField : String -> Maybe String
        getField name =
            pairs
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
    if hasDuplicateFieldName pairs then
        Err ReasonInvalidDuplicateField

    else if scanned.malformedRow then
        Err ReasonInvalidMalformedObligationRow

    else
        case validateLegacyDisposition (getField "Target disposition") of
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
-- Legacy (historical) ACT envelope parsing (bounded, total)
-- ---------------------------------------------------------------------------


{-| Recognized HISTORICAL plain header field names.

`Disposition sought` is the historical alias of `Target disposition`; `Scope`
is historical scope metadata. Both are treated EXPLICITLY here and remain
unknown fields in the strict dialect (a `**Scope:**` declaration is still
`invalid_unknown_field` there).
-}
legacyFieldNames : List String
legacyFieldNames =
    [ "Disposition sought"
    , "Target disposition"
    , "Purpose"
    , "Date"
    , "Scope"
    , "Production delta"
    , "Formal-model delta"
    , "New commits"
    , "Push"
    ]


{-| Canonical name for duplicate/alias accounting. `Disposition sought` and
`Target disposition` are the SAME declaration, so declaring both is a
duplicate.
-}
canonicalLegacyField : String -> String
canonicalLegacyField name =
    if name == "Disposition sought" then
        "Target disposition"

    else
        name


{-| A historical plain declaration line: `Name: value` where `Name` is a
recognized historical field. Non-declaration lines (bold, heading, table,
quote, prose) return `Nothing` so the header block ends there.
-}
legacyFieldPair : String -> Maybe ( String, String )
legacyFieldPair rawLine =
    let
        line =
            String.trim rawLine
    in
    if String.length line < 2 then
        Nothing

    else if String.startsWith "**" line || String.startsWith "#" line || String.startsWith "|" line || String.startsWith ">" line then
        Nothing

    else
        case List.filter (\name -> String.startsWith (name ++ ":") line) legacyFieldNames of
            name :: _ ->
                Just ( name, String.trim (String.dropLeft (String.length name + 1) line) )

            [] ->
                Nothing


{-| The historical header block: the contiguous run of plain `Field: value`
declaration lines immediately after the ACT title line (leading blank lines
tolerated). Declarations are recognized ONLY inside this block, so body prose
of the form `Some sentence: rest` is never mistaken for a declaration.
-}
legacyHeaderPairs : String -> List ( String, String )
legacyHeaderPairs text =
    let
        lines =
            String.split "\n" text

        afterTitle =
            dropFirstNonBlank lines

        headerLines =
            takeWhile (\rawLine -> legacyFieldPair rawLine /= Nothing) (dropLeadingBlankLines afterTitle)
    in
    List.filterMap legacyFieldPair headerLines


dropFirstNonBlank : List String -> List String
dropFirstNonBlank lines =
    case lines of
        [] ->
            []

        first :: rest ->
            if String.trim first == "" then
                dropFirstNonBlank rest

            else
                rest


dropLeadingBlankLines : List String -> List String
dropLeadingBlankLines lines =
    case lines of
        [] ->
            []

        first :: rest ->
            if String.trim first == "" then
                dropLeadingBlankLines rest

            else
                lines


takeWhile : (a -> Bool) -> List a -> List a
takeWhile predicate list =
    case list of
        [] ->
            []

        first :: rest ->
            if predicate first then
                first :: takeWhile predicate rest

            else
                []


hasDuplicateFieldName : List ( String, String ) -> Bool
hasDuplicateFieldName pairs =
    let
        names =
            List.map Tuple.first pairs
    in
    List.any (\name -> List.length (List.filter (\n -> n == name) names) > 1) names


-- ---------------------------------------------------------------------------
-- Line scanner
-- ---------------------------------------------------------------------------


scanLine : String -> Scan -> Scan
scanLine rawLine scan =
    scanLineWith addFieldLine rawLine scan


{-| Legacy scanner: identical section/obligation/body handling, but it reads
NO strict `**Field:**` declarations. The legacy dialect's declarations come
from the bounded plain header block only.
-}
scanLineLegacy : String -> Scan -> Scan
scanLineLegacy rawLine scan =
    scanLineWith (\_ s -> s) rawLine scan


scanLineWith : (String -> Scan -> Scan) -> String -> Scan -> Scan
scanLineWith addField rawLine scan =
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
            |> addField trimmed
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
