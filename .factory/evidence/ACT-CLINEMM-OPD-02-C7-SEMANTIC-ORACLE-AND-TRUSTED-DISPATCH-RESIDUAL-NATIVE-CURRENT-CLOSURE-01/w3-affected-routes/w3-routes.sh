set -u
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/apps/vscode
export PATH=/opt/homebrew/bin:$PATH
echo '### OPD02 route (vitest.config.opd02.ts)'
./node_modules/.bin/vitest run --config vitest.config.opd02.ts 2>&1 | tail -6; echo opd02_route_exit=${PIPESTATUS[0]}
echo '### C1 successor route (vitest.config.opd02c7c1.ts)'
./node_modules/.bin/vitest run --config vitest.config.opd02c7c1.ts 2>&1 | tail -6; echo c1_successor_exit=${PIPESTATUS[0]}
echo '### CTX C1 owning (4 files)'
./node_modules/.bin/vitest run src/sdk/__tests__/context-accounting-c1-bridge.test.ts src/sdk/__tests__/context-accounting-c1-conservation.test.ts src/sdk/__tests__/context-accounting-report.test.ts src/sdk/__tests__/context-accounting-task-footer.integration.test.ts 2>&1 | tail -6; echo ctx_c1_owning_exit=${PIPESTATUS[0]}
echo '### CTX C2 suites (4 files)'
./node_modules/.bin/vitest run src/sdk/__tests__/context-accounting-c2-capacity.test.ts src/sdk/__tests__/context-accounting-c2-coverage.test.ts src/sdk/__tests__/context-accounting-c2-lifetime.test.ts src/sdk/__tests__/context-accounting-c2-q03-receiving.test.ts 2>&1 | tail -6; echo ctx_c2_suites_exit=${PIPESTATUS[0]}
echo ROUTES_DONE
