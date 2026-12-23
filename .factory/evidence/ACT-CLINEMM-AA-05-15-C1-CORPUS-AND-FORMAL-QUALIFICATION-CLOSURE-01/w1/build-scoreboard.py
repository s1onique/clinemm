import json, os
EV='.factory/evidence/ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01'
ledger=json.load(open(os.path.join(EV,'w0/workload-ledger.json')))
ROWS=[]
for o in ledger['occurrences']:
    k=o['key']; c=o['cohort']
    if c=='I':
        v='BLOCKED_UNKNOWN_OBJECTIVE_PARTIAL'
        dom='source seam (predecessor AA-05-06 RECOMPUTED-CLASS)'
        note='predecessor classification only; historical governing decision unavailable as live record'
    elif c=='J':
        v='PARTIAL_SOURCE_DOMAIN'
        dom='source seam (AA-05-10 outcomes)'
        note=o.get('residual')
    elif c=='K':
        v='BLOCKED_CONTEXT_UNAVAILABLE'
        dom='counterfactual safe-only comparator (AA-05-11-C1)'
        note='historical governing context unavailable; objective not in custody'
    elif c=='L':
        v='SOURCE_DOMAIN_OBSERVED_NEEDS_CONSENT_OR_CAPABILITY'
        dom='source seam (AA-05-12 witness, real evaluator+coordinator)'
        note='incumbent decision ask/approved=false, publications=1 for the composed command route; read_files structural equivalent eligible with 0 publications under readFiles consent'
    else:
        v='BLOCKED_CONTEXT_UNAVAILABLE'
        dom='source seam (AA-05-14 correlation)'
        note='decision/ask correlated; no admission; native enforcement UNVERIFIED'
    ROWS.append({'occurrence_key':k,'cohort':c,'residual_outcome':v,'observation_domain':dom,'note':note,
                 'complete_material_result':'NOT_ESTABLISHED','equality_verdict':'NOT_COMPARABLE_NO_MATERIAL_ORACLE'})
board={'schema':'aa0515c1.scoreboard.v1','act_id':ledger['act_id'],
  'denominators':{'positive_occurrence_rows':len(ROWS),'per_cohort':ledger['denominators']['per_cohort']},
  'targets':{'all_positive_occurrence_identities_accounted':True,'complete_correct_results_count':0,
             'redundant_consent_interruptions_on_completed_supported_workflows':0,
             'lost_required_consent':0,'unauthorized_admissions':0},
  'rows':ROWS}
open(os.path.join(EV,'w1/scoreboard.json'),'w').write(json.dumps(board,indent=2)+'\n')
print('wrote scoreboard rows', len(ROWS))
