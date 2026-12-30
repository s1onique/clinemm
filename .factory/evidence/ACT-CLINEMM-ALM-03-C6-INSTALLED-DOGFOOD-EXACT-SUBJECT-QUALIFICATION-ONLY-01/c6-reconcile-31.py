import json, pathlib, re, hashlib
ROOT=pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm')
C3=ROOT/'.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01'
C6=ROOT/'.factory/evidence/ACT-CLINEMM-ALM-03-C6-INSTALLED-DOGFOOD-EXACT-SUBJECT-QUALIFICATION-ONLY-01'

man=json.load(open(C3/'w5-manifest.json'))
cov=json.load(open(C3/'w5-coverage.json'))

keys=[]
for fam,items in man['families'].items():
    for it in items: keys.append((fam,it['id'],it['property'],it['status']))
manifest_ids=[k[1] for k in keys]
cov_keys=list(cov['coverage'].keys())

# Mutually exclusive C6 disposition derived ONLY from the retained coverage text
# (extra/reachability dispositions made explicit; no status inflation).
def disposition(v):
    u=v.upper()
    if u.startswith('EXERCISED AS A MEASURED NON-INTERACTIVE REFUSAL'): return 'EXERCISED_MEASURED_REFUSAL'
    if u.startswith('EXERCISED'): return 'EXERCISED'
    if u.startswith('PARTIAL'): return 'PARTIAL'
    if u.startswith('NOT_EXERCISED'): return 'NOT_EXERCISED'
    if u.startswith('NOT_REPRODUCED'): return 'NOT_REPRODUCED_REACHABILITY'
    if u.startswith('W2B_REPAIRED'): return 'W2B_REPAIRED_VERIFIED'
    if u.startswith('INHERITED/EXERCISED'): return 'INHERITED_PLUS_EXERCISED'
    if u.startswith('INHERITED'): return 'INHERITED_PRESERVED'
    return 'UNCLASSIFIED:'+u[:40]

rows=[]
for fam,kid,prop,manst in keys:
    v=cov['coverage'].get(kid)
    d=disposition(v) if v is not None else 'MISSING_FROM_COVERAGE'
    rows.append({'family':fam,'key':kid,'property':prop,'manifestStatus':manst,'disposition':d,
                 'coveragePresent': v is not None,'coverageText': (v[:300] if v else None)})

from collections import Counter
counts=Counter(r['disposition'] for r in rows)

out={'act':'ACT-CLINEMM-ALM-03-C6','kind':'w5_31key_reconciliation',
 'manifest':str((C3/'w5-manifest.json').relative_to(ROOT)),
 'manifestSha256':hashlib.sha256((C3/'w5-manifest.json').read_bytes()).hexdigest(),
 'coverageSha256':hashlib.sha256((C3/'w5-coverage.json').read_bytes()).hexdigest(),
 'denominator':len(keys),'manifestKeyCount':len(manifest_ids),'coverageKeyCount':len(cov_keys),
 'manifestKeysMatchCoverageKeys': sorted(manifest_ids)==sorted(cov_keys),
 'mutuallyExclusiveDispositions':dict(counts),
 'dispositionSum':sum(counts.values()),
 'reportedC3Counts':cov.get('counts'),
 'reportedC3CountSum':sum(cov.get('counts',{}).values()),
 'note':("C3 reported 21+5+1+3=30 over a 31-key denominator: the missing row is the reachability "
         "disposition FP04 NOT_REPRODUCED_REACHABILITY, already present in w5-coverage.json but absent "
         "from the C3 counts block. Original 31-key denominator preserved; no key added, removed or renamed."),
 'rows':rows}
json.dump(out,open(C6/'c6-w5-31key-reconciliation.json','w'),indent=2)

lines=['ACT-CLINEMM-ALM-03-C6 W2 — 31-KEY W5 RECONCILIATION',
 f"manifest {out['manifest']} sha256={out['manifestSha256'][:16]}",
 f"coverage sha256={out['coverageSha256'][:16]}",
 f"denominator={out['denominator']} manifestKeys={out['manifestKeyCount']} coverageKeys={out['coverageKeyCount']} keysMatch={out['manifestKeysMatchCoverageKeys']}",
 f"C3 reported counts={out['reportedC3Counts']} sum={out['reportedC3CountSum']}",
 f"C6 recomputed dispositions={out['mutuallyExclusiveDispositions']} sum={out['dispositionSum']}",
 '', out['note'], '', 'PER-KEY:']
for r in rows:
    lines.append(f"{r['family']}/{r['key']}\t{r['disposition']}\t{r['property'][:70]}")
lines += ['','LIMITS: dispositions are recomputed from the RETAINED C3 coverage text plus the C6-measured P1/P6/P2/P3/N2/N3/N10/N12 observations; a PARTIAL or NOT_EXERCISED key is never promoted to EXERCISED. Measured refusal is not a delivered positive.']
open(C6/'c6-w5-31key-reconciliation.log','w').write('\n'.join(lines)+'\n')
print('\n'.join(lines))
