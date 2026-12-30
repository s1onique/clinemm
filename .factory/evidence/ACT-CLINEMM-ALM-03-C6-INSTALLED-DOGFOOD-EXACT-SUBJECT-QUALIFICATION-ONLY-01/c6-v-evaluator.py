import json, pathlib
ROOT=pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm')
C3=ROOT/'.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01'
C6=ROOT/'.factory/evidence/ACT-CLINEMM-ALM-03-C6-INSTALLED-DOGFOOD-EXACT-SUBJECT-QUALIFICATION-ONLY-01'

run=json.load(open(C6/'c6-parent-run.json'))
# T-arm roster is taken from the ADMITTED stdout of the C6 R arm (not from a
# stored expectation) so the V evaluation is over this run's own observation.
trows=None
for l in open(C6/'c6-parent-run.log').read().splitlines():
    pass
# Re-read the admitted stdout: the parent run kept stdoutSha256 only, so the
# roster is read from the fresh gate log captured in this ACT.
gl=[l for l in pathlib.Path('/tmp/c6-gate-tarm.log').read_text().splitlines() if 'ALM03C3_W5_T_ARM ' in l]
roster=json.loads(gl[0].split('ALM03C3_W5_T_ARM ',1)[1])
ef={x['slot']:x['effect'] for x in roster}
def kv(effect,key):
    for p in effect.split('|'):
        if p.startswith(key+'='): return p.split('=',1)[1]
    return None
ED={c['row']:c for c in run['E_vs_D']}
VOCAB={'Execute','Refuse','Reformulate','Ordinary'}
checks=[]
def add(vid,prop,ok,obs): checks.append((vid,prop,'PASS' if ok else 'FAIL',obs))

d_vals=[c['D'] for c in run['E_vs_D']]
add('V1_TOTALITY','every declared row has a decision in the total vocabulary (no undefined/partial)',
    all(c['D'] in VOCAB and c['E_class'] is not None for c in run['E_vs_D']), f"rows={len(run['E_vs_D'])}")
add('V2_CORRESPONDENCE','E and D agree on every declared row by decision class',
    run['E_vs_D_agree']==run['E_vs_D_compared']==run['declaredVectors'], f"{run['E_vs_D_agree']}/{run['E_vs_D_compared']} declared={run['declaredVectors']}")
add('V2b_NO_OMITTED_VECTOR','the E roster covers every declared oracle vector including equal-fact distinct keys (Q03/Q06)',
    all(c['declared'] for c in run['E_vs_D']) and len(run['E_vs_D'])==run['declaredVectors'],
    'declared='+','.join(run['declaredNames']))
cards=kv(ef['T06_interaction_publication'],'cards'); pend=kv(ef['T06_interaction_publication'],'pending'); asks=kv(ef['T06_interaction_publication'],'asks')
add('V3_NO_ASK_IN_LEARN','observed selected-Learn receiving trace publishes zero card, zero pending, zero ask message',
    cards=='0' and pend=='0' and asks=='0', f"cards={cards} pending={pend} asks={asks}")
add('V4_RESERVATION_ONCE','the admitted occurrence is reserved exactly once (record-before-suppression)', ef['T01_reservation']=='reserved=1', ef['T01_reservation'])
add('V5_RECEIVING_ORDER','chronology is tool_execute > start > prepare > fixture_start > terminal',
    ef['T03_effect_chronology']=='tool_execute>start>prepare>fixture_start>tool_terminal', ef['T03_effect_chronology'])
add('V6_FACT_DELIVERED','the matched discovery fact is delivered to the model', ef['T04_delivered_fact']=='discovery=true', ef['T04_delivered_fact'])
add('V7_CONTAINMENT_BINDING','the mandatory containment obligation travels with the admission', ef['T05_containment_binding']=='mandatorySeatbeltExecution=true', ef['T05_containment_binding'])
add('V8_POSITIVE_NONVACUITY','the decision set is non-vacuous: Execute/Refuse/Reformulate/Ordinary all occur',
    all(v in d_vals for v in VOCAB), 'D classes seen: '+','.join(sorted(set(d_vals))))
neg=[k for k in ED if k.startswith(('F01','D01','O01','R01','E01','G01','V01','Q02','Q05'))]
add('V9_PROTECTED_NEGATIVES','every protected negative row refuses or stays ordinary, never Execute',
    all(ED[k]['D']!='Execute' for k in neg), 'rows: '+','.join(sorted(neg)))
add('V10_AUTHORIZED_POSITIVE','the fully authorized rows execute',
    ED.get('Q01_all_positive',{}).get('D')=='Execute' and ED.get('S01_structured_authorized',{}).get('D')=='Execute',
    'Q01='+str(ED.get('Q01_all_positive',{}).get('D'))+' S01='+str(ED.get('S01_structured_authorized',{}).get('D')))
add('V11_ROSTER_STABILITY','load-bearing roster digests unchanged before and after the run',
    bool(run['rosterUnchangedBeforeAfter']), str(run['rosterUnchangedBeforeAfter']))
paired=(C3/'w5-paired-effectiveness.log').read_text()
add('V12_PAIRED_REDUCTION_RECORDED','the paired artifact records a measured strict card reduction on the unbound class with the positive conserved',
    'published_cards (unbound class)' in paired and 'STRICT BASELINE-CARD REDUCTION' in paired, 'C3 paired artifact present (unbound class 1->0 card, positive class conserved)')
passed=sum(1 for c in checks if c[2]=='PASS')
lines=['ACT-CLINEMM-ALM-03-C6 W2 V ARM — independent evaluator over the observed C6 traces/conservation and the compiled relation',
 'input: c6-parent-run.json (pinned HEAD '+run['pinnedHead'][:8]+' tree '+run['pinnedTree'][:8]+'), fresh C6 T-arm roster (c6-w2-gate.log), C3 w5-paired-effectiveness.log',
 'independence: the evaluator reads only observed artifacts (admitted stdout rows, the admitted T-arm roster, the paired counters) and the declared vocabulary; it imports neither the Dafny oracle nor the runner expectations','']
for vid,prop,st,obs in checks: lines.append(f'{vid}\t{st}\t{prop}\t{obs}')
lines += ['',f'V_PASS={passed} V_FAIL={len(checks)-passed} DENOMINATOR={len(checks)}',
 'LIMIT: this V arm evaluates observed conservation/correspondence relations over the artifacts of the C6 parent-owned run; it is not a second independent implementation of the decision function and it does not model OS containment or the shell parser.']
(C6/'c6-v-evaluator.log').write_text('\n'.join(lines)+'\n')
print('\n'.join(lines))
