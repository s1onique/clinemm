import json, pathlib, hashlib
ROOT=pathlib.Path('/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm')
EV=ROOT/'.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01'
run=json.load(open(EV/'w5-parent-run.json'))
rows_rows=[l for l in open(EV/'w5-t-arm.log').read().splitlines() if 'ALM03C3_W5_T_ARM ' in l]
roster=json.loads(rows_rows[0].split('ALM03C3_W5_T_ARM ',1)[1])
ef={x['slot']:x['effect'] for x in roster}
def kv(effect,key):
    for p in effect.split('|'):
        if p.startswith(key+'='): return p.split('=',1)[1]
    return None
ED={c['row']:c for c in run['E_vs_D']}
VOCAB={'Execute','Refuse','Reformulate','Ordinary'}
checks=[]
def add(vid, prop, ok, obs): checks.append((vid,prop,'PASS' if ok else 'FAIL',obs))
# V1 totality over the admitted rows
d_vals=[c['D'] for c in run['E_vs_D']]
e_vals=[c['E'] for c in run['E_vs_D']]
add('V1_TOTALITY','every declared row has a decision in the total vocabulary (no undefined/partial)', all(c['D'] in VOCAB and c['E'] is not None for c in run['E_vs_D']), f"rows={len(run['E_vs_D'])} D_vocab_ok={all(v in VOCAB for v in d_vals)}")
# V2 correspondence
add('V2_CORRESPONDENCE','E and D agree on every declared row by decision class', run['E_vs_D_agree']==run['E_vs_D_compared'], f"{run['E_vs_D_agree']}/{run['E_vs_D_compared']}")
# V3 observed zero-ask in the real receiving trace
cards=kv(ef['T06_interaction_publication'],'cards'); pend=kv(ef['T06_interaction_publication'],'pending'); asks=kv(ef['T06_interaction_publication'],'asks')
add('V3_NO_ASK_IN_LEARN','observed selected-Learn receiving trace publishes zero card, zero pending, zero ask message', cards=='0' and pend=='0' and asks=='0', f"cards={cards} pending={pend} asks={asks}")
# V4 reservation conservation
add('V4_RESERVATION_ONCE','the admitted occurrence is reserved exactly once (record-before-suppression)', ef['T01_reservation']=='reserved=1', ef['T01_reservation'])
# V5 receiving order
add('V5_RECEIVING_ORDER','chronology is tool_execute > start > prepare > fixture_start > terminal, i.e. prepare precedes any start', ef['T03_effect_chronology']=='tool_execute>start>prepare>fixture_start>tool_terminal', ef['T03_effect_chronology'])
# V6 delivery
add('V6_FACT_DELIVERED','the matched discovery fact is delivered to the model', ef['T04_delivered_fact']=='discovery=true', ef['T04_delivered_fact'])
# V7 containment binding
add('V7_CONTAINMENT_BINDING','the mandatory containment obligation travels with the admission', ef['T05_containment_binding']=='mandatorySeatbeltExecution=true', ef['T05_containment_binding'])
# V8 positive non-vacuity
add('V8_POSITIVE_NONVACUITY','the decision set is non-vacuous: Execute/Refuse/Reformulate/Ordinary all occur', all(v in d_vals for v in VOCAB), 'D classes seen: '+','.join(sorted(set(d_vals))))
# V9 refusal conservation on the gate rows
neg=[k for k in ED if k.startswith(('F01','D01','O01','R01','E01','G01','V01','Q02','Q05'))]
add('V9_PROTECTED_NEGATIVES','every protected negative row refuses or stays ordinary, never Execute', all(ED[k]['D']!='Execute' for k in neg), 'rows: '+','.join(sorted(neg)))
# V10 owner/authority positive
add('V10_AUTHORIZED_POSITIVE','the fully authorized rows execute', ED.get('Q01_all_positive',{}).get('D')=='Execute' and ED.get('S01_structured_authorized',{}).get('D')=='Execute', 'Q01='+str(ED.get('Q01_all_positive',{}).get('D'))+' S01='+str(ED.get('S01_structured_authorized',{}).get('D')))
# V11 roster stability
add('V11_ROSTER_STABILITY','load-bearing roster digests unchanged before and after the run', bool(run['rosterUnchangedBeforeAfter']), str(run['rosterUnchangedBeforeAfter']))
# V12 paired reduction (declared artifact presence)
pl=(EV/'w5-paired-effectiveness.log').read_text()
add('V12_PAIRED_REDUCTION_RECORDED','the paired artifact records a measured strict card reduction on the unbound class with the positive conserved', 'published_cards (unbound class)' in pl and 'STRICT BASELINE-CARD REDUCTION: NOW DEMONSTRATED' in pl, 'paired log present')
passed=sum(1 for c in checks if c[2]=='PASS')
lines=['ACT-CLINEMM-ALM-03-C3 W5 V ARM — independent evaluator over the observed traces/conservation and the compiled relation',
 'input: w5-parent-run.json (pinned HEAD '+run['pinnedHead'][:8]+'), w5-t-arm.log (admitted roster), w5-paired-effectiveness.log',
 'independence: the evaluator reads only observed artifacts (admitted stdout rows, the admitted T-arm roster, the paired counters) and the declared vocabulary; it imports neither the Dafny oracle nor the runner expectations','']
for vid,prop,st,obs in checks: lines.append(f'{vid}\t{st}\t{prop}\t{obs}')
lines += ['',f'V_PASS={passed} V_FAIL={len(checks)-passed} DENOMINATOR={len(checks)}',
 'LIMIT: this V arm evaluates observed conservation/correspondence relations over the artifacts of the parent-owned run; it is not a second independent implementation of the decision function and it does not model OS containment or the shell parser.']
(EV/'w5-v-evaluator.log').write_text('\n'.join(lines)+'\n')
print('\n'.join(lines))
