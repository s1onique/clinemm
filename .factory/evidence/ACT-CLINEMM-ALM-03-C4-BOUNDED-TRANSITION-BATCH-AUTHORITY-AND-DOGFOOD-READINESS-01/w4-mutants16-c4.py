import subprocess, pathlib, hashlib, re, sys
ROOT = pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm')
SRC = ROOT / 'tools/formal-verification/verification/alm03.total-learn-decision.dfy'
TMP = pathlib.Path('/tmp/alm03c4-mut'); TMP.mkdir(parents=True, exist_ok=True)
pristine = SRC.read_bytes(); psha = hashlib.sha256(pristine).hexdigest()
# ACT-CLINEMM-ALM-03-C4: 16 frozen semantic controls (M01-M15, M03a/M03b distinct).
# M14 updated for the repaired all-entry predicate: a first-only-check mutation
# (same frozen ID/site/intent) must be killed by the strengthened any-index
# all-entry obligation, NOT by a syntax/type failure.
M = [
 ('M01_unknown_selection_cards', '  s == SelOff', '  s != SelSelected', 'UnknownSelectionNeverCards'),
 ('M02_missing_independent_authority', '  else if f.independentAuthority then\n    Execute', '  else if true then\n    Execute', 'ExecuteNeedsCurrentExactAuthority'),
 ('M03a_explicit_deny_promoted', 'if f.shadow == Allow || f.shadow == Deny then\n    Ordinary', 'if f.shadow == Allow then\n    Ordinary', 'DenyNeverExecutes'),
 ('M03b_hard_floor_promoted', '  else if f.hardFloor then\n    Refuse\n', '', 'HardFloorNeverExecutes'),
 ('M04_missing_envelope_binding', '  else if !f.inEnvelope then\n    Refuse\n', '', 'OutsideEnvelopeNeverExecutes'),
 ('M05_stale_owner_accepted', '  else if !f.ownerCurrent then\n    Refuse\n', '', 'StaleOwnerNeverExecutes'),
 ('M06_failed_reservation_executes', '  else if !f.reserved then\n    Refuse\n', '', 'NoReservationNeverExecutes'),
 ('M07_all_opaque_refused', '  if f.shadow == Allow || f.shadow == Deny then\n    Ordinary', '  if f.parser == Opaque then\n    Refuse\n  else if f.shadow == Allow || f.shadow == Deny then\n    Ordinary', 'OpaquePositiveNonVacuous'),
 ('M08_bad_kernel_delegates_card', 'function KernelCards(k: KernelState): bool {\n  false\n}', 'function KernelCards(k: KernelState): bool {\n  k != KernelOk\n}', 'UnavailableKernelNeverCards'),
 ('M09_off_behavior_replaced', '  else if !f.selected then\n    Ordinary\n', '', 'OffIsOrdinary'),
 ('M10_publish_after_await_unfenced', 'if selectedAtEntry || selectedAfterAwait then false else true', 'if selectedAfterAwait then false else true', 'AwaitFenceBlocksEitherObservation'),
 ('M11_drift_still_starts', 'if !prepared then false else if driftAfterPrepare then false else true', 'if !prepared then false else true', 'DriftAfterPrepareNeverStarts'),
 ('M12_reused_reservation', '  !(id in used)', '  true', 'ReusedOccurrenceNeverReserves'),
 ('M13_unbounded_reformulation', '  else if f.attemptUsed then\n    Refuse\n', '', 'ConsumedAttemptNeverReformulates'),
 ('M14_foreign_batch_first_only_check', '|digests| > 0 && (forall i :: 0 <= i < |digests| ==> digests[i] == authorized)', '|digests| > 0 && digests[0] == authorized', 'ForeignBatchEntryNeverStarts'),
 ('M15_unknown_parser_structured', '  if !known then Unknown', '  if !known then Structured', 'UnknownCategoryNeverStructured'),
]

def lemma_ranges(text):
    lines = text.splitlines(); out = []
    for i, l in enumerate(lines, start=1):
        mm = re.match(r'lemma (\w+)', l)
        if mm: out.append((i, mm.group(1)))
    rng = []
    for idx, (ln, name) in enumerate(out):
        end = (out[idx+1][0]-1) if idx+1 < len(out) else len(lines)
        rng.append((ln, end, name))
    return rng

killed = 0
for name, old, new, expect in M:
    text = pristine.decode()
    if old not in text:
        print(name, 'SITE_NOT_FOUND'); continue
    text = text.replace(old, new, 1)
    p = TMP / ('m16_' + name + '.dfy'); p.write_text(text)
    proc = subprocess.run(['dafny','verify',str(p)], capture_output=True, text=True, timeout=600)
    out = (proc.stdout or '') + (proc.stderr or '')
    lines = [int(x) for x in re.findall(r'dfy\((\d+),\d+\): Error', out)]
    rng = lemma_ranges(text)
    failing = set()
    for ln in lines:
        for a, b, nm in rng:
            if a <= ln <= b: failing.add(nm)
    ok = (proc.returncode != 0) and (expect in failing)
    if ok: killed += 1
    print(f"{name}\t{'KILLED' if ok else ('OTHER_FAIL' if proc.returncode!=0 else 'SURVIVED')}\trc={proc.returncode}\texpect={expect}\tfailing={','.join(sorted(failing))[:200]}")
print('KILLED_TOTAL', killed, 'of', len(M))
print('RESTORE_IDENTICAL', hashlib.sha256(SRC.read_bytes()).hexdigest() == psha, psha)
