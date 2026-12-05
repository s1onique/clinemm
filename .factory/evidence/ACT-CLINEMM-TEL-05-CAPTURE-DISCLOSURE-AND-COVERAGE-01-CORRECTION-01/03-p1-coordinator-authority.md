# TEL-05 CORRECTION-01 — P1 — Coordinator authority

## Are multiple live coordinators production-reachable?

ANSWER: the ARCHIVE'S AUTHORITY is a single coordinator by construction,
and that is now witnessed BEHAVIOURALLY rather than asserted.

`liveObservationCapacityCoordinator` (`apps/vscode/src/sdk/background-notify-coordinator.ts`)
is ONE module-level registration slot:

  - it is SET in the coordinator's constructor (`liveObservationCapacityCoordinator = this`),
    so a coordinator constructed later REPLACES the registration rather
    than joining it;
  - it is CLEARED in `dispose()`, and only when the disposed coordinator
    IS the registered one (`if (liveObservationCapacityCoordinator === this)`),
    so disposing a SUPERSEDED coordinator does not unregister the live
    one.

Production reachability of more than one LIVE (un-disposed) coordinator
instance: only `SdkController` constructs one
(`new BackgroundNotifyCoordinator` at `src/sdk/SdkController.ts`), and a
second SdkController would replace the registration rather than add to
it. Either way the ARCHIVE reads the ONE registered coordinator, so the
captured capacity is that coordinator's OWN state and is NEVER an
aggregate over coordinators.

## A03 now asserts the ACTUAL captured values and the PROVENANCE

The pre-correction A03 asserted only the `HOST_SCOPED` label. It now
asserts:

  - the member's ACTUAL captured values — the registered coordinator's
    own `capacity.limit` (9) and `capacity.used` (0);
  - the PROVENANCE — the index entry's reason names the LIVE
    OBSERVATION-CAPACITY COORDINATOR as the source of the values;
  - that the capacity is NOT described as a host-wide AGGREGATE — the
    reason must not contain "runtime-wide", because no aggregation is
    implemented.

## The discriminator (A03, extended)

Three captures against the live slot, each exported:

  1. with coordinator `foreign` (limit 9) registered -> the captured
     limit is 9;
  2. after constructing `superseded` (limit 5), which REPLACES the
     registration -> the captured limit is 5, NOT a sum or a maximum
     over coordinators;
  3. after disposing `foreign` (the SUPERSEDED one) -> the captured
     limit is STILL 5, because disposing a superseded coordinator does
     not unregister the live one;
  4. after disposing `superseded` (the REGISTERED one) -> the archive
     reports EXPLICIT unavailability (`LIVE_UNOBSERVABLE`, reason "no
     live observation-capacity coordinator") and the member does NOT
     carry the earlier `"limit":9`.

## No-historical-fallback semantics preserved

The no-historical-fallback rule holds: a disposed coordinator's values
are never resurrected from a historical snapshot, and the diagnostic for
a historical incident predating the acquisition reports NOT CAPTURED
rather than an absent coordinator.

## Capture-time evidence stays immutable during a later export

A04 (manual) and A09 (automatic) both witness it: the coordinator's
state changes AFTER the incident was captured — the automatic route
occupies a second slot so the coordinator's `used` becomes 2 — and the
exported member still carries the CAPTURED copy (`used 1`).

## Observed test output

    cd apps/vscode
    bunx vitest run --config vitest.config.ts src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts

    v src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts (10 tests) 77ms
     Test Files  1 passed (1)
          Tests  10 passed (10)
