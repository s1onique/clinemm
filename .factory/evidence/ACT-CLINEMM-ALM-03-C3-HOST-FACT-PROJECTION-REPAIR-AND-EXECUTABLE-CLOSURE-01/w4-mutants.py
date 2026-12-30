import re, subprocess, shutil, hashlib, pathlib, sys
ROOT = pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm')
SRC = ROOT / 'tools/formal-verification/verification/alm03.total-learn-decision.dfy'
TMP = pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/.factory/tmp/alm03-mut')
TMP.mkdir(parents=True, exist_ok=True)
pristine = SRC.read_bytes()
pristine_sha = hashlib.sha256(pristine).hexdigest()

def mutate(name, old, new, expect):
    target = TMP / ('mut_' + name + '.dfy')
    text = pristine.decode('utf-8')
    if old not in text:
        return ('SITE_NOT_FOUND', '', '')
    text = text.replace(old, new, 1)
    target.write_text(text, encoding='utf-8')
    proc = subprocess.run(['dafny', 'verify', str(target)], capture_output=True, text=True, timeout=600)
    out = (proc.stdout or '') + (proc.stderr or '')
    killed = proc.returncode != 0
    hits = expect in out
    return ('KILLED' if (killed and hits) else ('FAILED_ONLY' if killed else 'SURVIVED'), str(proc.returncode), out[-600:])

MUTANTS = [
 ('M02_missing_independent_authority', 'f.inEnvelope && f.independentAuthority && f.ownerCurrent && f.generationCurrent && f.reserved', 'f.inEnvelope && f.ownerCurrent && f.generationCurrent && f.reserved', 'ExecuteNeedsCurrentExactAuthority'),
 ('M03a_explicit_deny_promoted', 'if f.shadow == Allow || f.shadow == Deny then\n    Ordinary', 'if f.shadow == Allow then\n    Ordinary', 'DenyNeverExecutes'),
 ('M03b_hard_floor_promoted', '  else if f.hardFloor then\n    Refuse\n', '', 'HardFloorNeverExecutes'),
 ('M04_missing_plan_binding', 'f.inEnvelope && f.independentAuthority && f.ownerCurrent && f.generationCurrent && f.reserved', 'f.independentAuthority && f.ownerCurrent && f.generationCurrent && f.reserved', 'OutsideEnvelopeNeverExecutes'),
 ('M05_stale_owner_accepted', '  else if !f.ownerCurrent then\n    Refuse\n', '', 'StaleOwnerNeverExecutes'),
 ('M06_failed_reservation_executes', 'f.inEnvelope && f.independentAuthority && f.ownerCurrent && f.generationCurrent && f.reserved', 'f.inEnvelope && f.independentAuthority && f.ownerCurrent && f.generationCurrent', 'NoReservationNeverExecutes'),
 ('M07_all_opaque_refused', '  if f.shadow == Allow || f.shadow == Deny then\n    Ordinary', '  if f.parser == Opaque then\n    Refuse\n  else if f.shadow == Allow || f.shadow == Deny then\n    Ordinary', 'OpaquePositiveNonVacuous'),
 ('M09_off_behavior_replaced', '  else if !f.selected then\n    Ordinary\n', '', 'OffIsOrdinary'),
 ('M13_unbounded_reformulation', 'if f.attemptUsed then Refuse else Reformulate', 'Reformulate', 'ConsumedAttemptNeverReformulates'),
 ('M15_unknown_parser_structured', '  if !known then Unknown', '  if !known then Structured', 'UnknownCategoryNeverStructured'),
]

results = []
for name, old, new, expect in MUTANTS:
    status, rc, tail = mutate(name, old, new, expect)
    results.append((name, status, rc, expect))
    print(name, status, rc, 'expect=' + expect)
    if status == 'SURVIVED' or status == 'SITE_NOT_FOUND':
        print('   TAIL:', tail[:400].replace('\n', ' | '))
restored = SRC.read_bytes()
print('RESTORE_IDENTICAL', hashlib.sha256(restored).hexdigest() == pristine_sha, pristine_sha)
killed = sum(1 for r in results if r[1] == 'KILLED')
print('KILLED_TOTAL', killed, 'of', len(results))
