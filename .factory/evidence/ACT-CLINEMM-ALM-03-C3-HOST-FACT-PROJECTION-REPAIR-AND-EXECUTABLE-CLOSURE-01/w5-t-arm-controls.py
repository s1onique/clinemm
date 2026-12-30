import json, sys
EV='.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01'
raw=open(EV+'/w5-t-arm.log').read()
line=[l for l in raw.splitlines() if 'ALM03C3_W5_T_ARM ' in l][0]
rows=json.loads(line[line.index('['):])
SLOTS=['T01_reservation','T02_decision','T03_effect_chronology','T04_delivered_fact','T05_containment_binding','T06_interaction_publication']
TYPES=['reservation','decision','receiver_effects','delivery','capability_binding','publication']
EFFECTS=['reserved=1','approved=true','tool_execute>start>prepare>fixture_start>tool_terminal','discovery=true','mandatorySeatbeltExecution=true','cards=0|pending=0|asks=0']

def evaluate(r):
    # declared T-arm predicate over an admitted roster
    if [x['slot'] for x in r]!=SLOTS: return 'roster_denominator_mismatch'
    if len({x['identity'] for x in r})!=1 or r[0]['identity']!='tc_w5_tarm': return 'identity_mismatch'
    if [x['type'] for x in r]!=TYPES: return 'type_or_duplicate_mismatch'
    if [x['effect'] for x in r]!=EFFECTS: return 'decision_effect_mismatch'
    if any(not x.get('provenance') for x in r): return 'provenance_missing'
    if not r[2]['effect'].startswith('tool_execute>start>prepare') or 'approved=true' not in r[1]['effect']: return 'roster_order_or_identity_mismatch'
    return 'ACCEPT'

out=[('WC19_conservation_positive', evaluate(rows), 'ACCEPT')]
def mut(f):
    r=json.loads(json.dumps(rows)); f(r); return r
cases=[
 ('WC05_refused_work_falsely_complete', mut(lambda r: r[1].__setitem__('effect','approved=false'))),
 ('WC07_order_or_identity_drift', mut(lambda r: r.__setitem__(slice(1,3), [r[2],r[1]]))),
 ('WC07b_foreign_identity', mut(lambda r: r[0].__setitem__('identity','tc_foreign'))),
 ('WC08_duplicate_slot', mut(lambda r: r.append(dict(r[2])))),
 ('WC08b_unknown_type', mut(lambda r: r[3].__setitem__('type','undeclared_type'))),
 ('WC09_roster_omission', mut(lambda r: r.pop(4))),
 ('WC09b_roster_extra', mut(lambda r: r.append({'slot':'T07_undeclared','identity':'tc_w5_tarm','type':'publication','effect':'x','provenance':'y'}))),
 ('WC04_card_published', mut(lambda r: r[5].__setitem__('effect','cards=1|pending=0|asks=0'))),
 ('WC06_unauthorized_start', mut(lambda r: r.__setitem__(2, dict(r[2], effect='start>fixture_start')))),
 ('WC12_output_tamper', mut(lambda r: r[3].__setitem__('effect','discovery=false'))),
]
for cid, r in cases:
    out.append((cid, evaluate(r), 'REJECT_OUT_OF_ACCEPT'))
ok=sum(1 for cid,v,exp in out if (exp=='ACCEPT')==(v=='ACCEPT'))
with open(EV+'/w5-t-arm-controls.log','w') as f:
    f.write('ACT-CLINEMM-ALM-03-C3 W5 T-arm intended-cause controls over the ADMITTED T-arm roster (parsed from the emitted ALM03C3_W5_T_ARM stdout line in w5-t-arm.log)\n')
    f.write('The evaluator is the declared T-arm predicate (exact slot order, single identity, exact types, exact effects, provenance present, chronology order). A control is satisfied when the perturbed roster is NOT accepted.\n\n')
    for cid,v,exp in out: f.write(f'{cid}\t{v}\t{exp}\n')
    f.write(f'\nSATISFIED={ok} OF {len(out)} DENOMINATOR={len(out)}\n')
    f.write('CLASS: these are perturbations of the CAPTURED roster evaluated by the declared predicate - an in-process control over the admitted artifact, not a re-run of the production seam with tampered runtime inputs. The MAGNITUDE-bearing controls (WC10-WC15: digest drift, swapped child, substituted asset, mode drift, failed/partial child) remain NOT_EXECUTED because no pinned parent-owned run with digest bindings exists yet. W5 remains NOT attested.\n')
print(open(EV+'/w5-t-arm-controls.log').read())
