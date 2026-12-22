# Minimum requirements for an operator-provided macOS testbed

ACT-CLINEMM-AA-05-04-MACOS-CONTAINMENT-NEGATIVE-CONTROL-QUALIFICATION-01
Recorded at the W0 D4 stop so a future authorized attempt can be admitted without
re-discovery.

## Why the current environment is disqualified

- The reachable host is the operator's developer workstation (macOS 14.7.4 /
  23H420, Darwin 23.6.0 arm64), carrying operator home data and unrelated live
  applications.
- `/usr/bin/sandbox-exec` apply is refused by the kernel from this nested session:
  `sandbox_apply: Operation not permitted`, EXIT=71.
- Local Tart images exist (`clinemm-sonoma-export`, Cirrus Sonoma base) but are
  all stopped; `tart get` fails on the impaired substrate (`utimes(2): Operation
  not permitted`); no guest is bootable/reachable without operator authorization,
  which this ACT does not have.

## Minimum testbed the operator must provide (separately authorized)

1. **Disposable, isolated macOS VM** booted as a guest (e.g. Tart on Apple
   silicon), not the operator workstation; guest resettable to a pinned image
   digest.
2. **Seatbelt apply permitted** inside the guest: a benign
   `/usr/bin/sandbox-exec -p '(version 1)(allow default)' /usr/bin/true` must exit
   0 (i.e. NOT the exit-71 nested-sandbox refusal).
3. **Explicit operator authorization** for this ACT's bounded campaign: fixture
   creation, permitted read/write, excluded-fixture write, synthetic confidential
   read, controlled benign local network fixture, ordinary child containment,
   unavailable-protection refusal.
4. **Inert fixtures only** under campaign custody: no real credentials, host
   devices, raw device operations, system files, user data, third-party services,
   production repositories or remote mutations.
5. **Exact source subject + SDK freshness**: a committed subject (HEAD/tree) and a
   built SDK artifact of that exact subject, bound to the testbed by digest.
6. **Independent effect observation channel** (e.g. out-of-band digest of fixtures
   before/after) separate from the process terminal event, plus a positive control
   that the same command succeeds when permitted.
7. **No ambient restriction relaxed** to obtain a result; no circumvention of any
   environmental refusal.

## Non-goals at this stop

No infrastructure was generated, no VM launched, no software installed, no VSIX
packaged, no live workload activated.
