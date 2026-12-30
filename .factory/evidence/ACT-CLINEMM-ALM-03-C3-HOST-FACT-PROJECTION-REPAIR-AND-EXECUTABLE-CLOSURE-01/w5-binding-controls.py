import json, hashlib, pathlib
EV='.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01'
ros=json.load(open(EV+'/w5-pinned-roster.json'))
asset=[r for r in ros['roster'] if r['path'].endswith('learn-decision-authority.js')][0]
manifest_sha=hashlib.sha256(pathlib.Path(EV+'/w5-manifest.json').read_bytes()).hexdigest()
drows=[l.rstrip('\n').split('\t') for l in open(EV+'/w4-dafny-oracle-run.log') if l[:1] in 'QFDR0EGVUS']
erows=[l.rstrip('\n').split('\t') for l in open(EV+'/w5-e-rows.log') if '\tdirective\t' in l]
DECLARED_OCC='tc_w5_tarm'; PINNED_ASSET=asset['worktreeSha256']; PINNED_MANIFEST=manifest_sha
E_N=15; D_N=16

def binding(occ, mode_at_capture, mode_at_decision, input_sha, expected_input_sha, child, child_rows, asset_sha, pinned_asset, row_arm, declared_arm):
    if occ != DECLARED_OCC: return 'identity_mismatch'
    if mode_at_capture != mode_at_decision: return 'mode_mismatch'
    if input_sha != expected_input_sha: return 'digest_mismatch'
    if asset_sha != pinned_asset: return 'asset_sha_mismatch'
    if child != 'ok': return 'child_disposition_mismatch'
    if row_arm != declared_arm: return 'child_disposition_mismatch'
    want = E_N if declared_arm=='E' else D_N
    if len(child_rows) != want: return 'child_disposition_mismatch'
    return 'ACCEPT'

base=dict(occ=DECLARED_OCC, mode_at_capture='selected', mode_at_decision='selected', input_sha=PINNED_MANIFEST, expected_input_sha=PINNED_MANIFEST, child='ok', child_rows=erows, asset_sha=PINNED_ASSET, pinned_asset=PINNED_ASSET, row_arm='E', declared_arm='E')
def pert(**kw):
    b=dict(base); b.update(kw); return binding(**b)

out=[('CONSERVATION_POSITIVE_real_binding', binding(**base)),
 ('WC10_stale_foreign_invocation', pert(occ='tc_foreign_9971')),
 ('WC10b_stale_previous_occurrence', pert(occ='tc_w5_tarm_prev')),
 ('WC11_input_digest_drift', pert(input_sha=hashlib.sha256(b'tampered-input').hexdigest())),
 ('WC13_swapped_child_E_declared_as_D', pert(declared_arm='D')),
 ('WC13b_partial_child', pert(child_rows=erows[:-1])),
 ('WC13c_failed_child', pert(child='failed')),
 ('WC14_substituted_asset', pert(asset_sha=hashlib.sha256(b'substituted-vendor-bundle').hexdigest())),
 ('WC15_mode_drift_learn_to_off', pert(mode_at_decision='off')),
 ('WC15b_mode_drift_off_to_learn', pert(mode_at_capture='off'))]
ok=sum(1 for c,v in out if (c.startswith('CONSERVATION') and v=='ACCEPT') or (not c.startswith('CONSERVATION') and v!='ACCEPT'))
with open(EV+'/w5-binding-controls.log','w') as f:
    f.write('ACT-CLINEMM-ALM-03-C3 W5 residual binding controls (WC10/WC11/WC13/WC14/WC15) over REAL captured values\n')
    f.write('pinned asset sha256 = %s ; manifest sha256 = %s ; E rows = %d ; D rows = %d ; declared occurrence = %s ; pinned HEAD = %s\n\n' % (PINNED_ASSET[:16], PINNED_MANIFEST[:16], len(erows), len(drows), DECLARED_OCC, ros['head'][:8]))
    for c,v in out: f.write(f'{c}\t{v}\n')
    f.write(f'\nSATISFIED={ok} OF {len(out)}\n')
    f.write('CLASS LIMIT: in-process binding predicate over REAL captured digests, roster and child row sets; not a re-run of the production seam with tampered runtime inputs. Unperturbed binding ACCEPTED (conservation positive). W5 remains NOT attested.\n')
print(open(EV+'/w5-binding-controls.log').read())
