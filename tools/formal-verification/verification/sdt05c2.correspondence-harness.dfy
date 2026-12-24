// ACT-CLINEMM-SDT-05-C2-NATIVE-READ-ADMISSION-AND-FINAL-PUBLICATION-BOUNDARY-CLOSURE-01
//
// Executable DELTA-ORACLE harness for the C2 successor model. It instantiates
// the VERIFIED projections over the frozen C2 vectors and prints one row per
// vector. The production correspondence test runs the SAME vectors through the
// REAL seams (instrumented default reader + registered tool publication
// boundary) and compares the full row field-by-field.
//
// Row schemas (frozen):
//   FA: SDT05C2_FA|<id>|stop=<none|authority|cancel>|opens=<n>|reads=<n>|returned=<n>|charged=<n>|closed=<0|1>
//   FB: SDT05C2_FB|<id>|status=<s>|cause=<c>|disclosed=<n>|readBytes=<n>|column=<n>|previewUnits=<n>
//
// Run: dafny run --target:py tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy
include "sdt05c2.native-read-and-publication-boundary.dfy"

method EmitFA(id: string, trace: seq<NativeEvent>) {
  var s := RunNative(InitialNative(), trace);
  print "SDT05C2_FA|", id,
    "|stop=", StopLabel(s.stopReason),
    "|opens=", s.opens,
    "|reads=", s.readDispatches,
    "|returned=", s.bytesReturned,
    "|charged=", s.chargedBytes,
    "|closed=", if s.isClosed then "1" else "0", "\n";
}

method EmitFB(id: string, row: PubRow, auth: PubAuthority) {
  var p := Publish(row, auth);
  print "SDT05C2_FB|", id,
    "|status=", p.status,
    "|cause=", p.cause,
    "|disclosed=", p.disclosed,
    "|readBytes=", p.readBytes,
    "|column=", p.column,
    "|previewUnits=", p.previewUnits, "\n";
}

// --- FA traces (frozen) -----------------------------------------------------
// Valid control: reads the 7-byte fixture once, closes the handle.
function ValidTrace(): seq<NativeEvent> {
  [Observe(BeforeLstat, Permitted),
   Observe(AfterLstatBeforeOpen, Permitted),
   TryOpen,
   Observe(AfterOpenBeforeStat, Permitted),
   Observe(AfterDescriptorStatBeforeRead, Permitted),
   Observe(BeforeEachChunk, Permitted),
   TryRead(7), CompleteRead(7),
   Observe(AfterContent, Permitted),
   Observe(AfterMetadata, Permitted),
   CloseHandle]
}

// A1 — authority lost during lstat: no open, no read, no close.
function A1Trace(): seq<NativeEvent> {
  [Observe(BeforeLstat, Permitted),
   Observe(AfterLstatBeforeOpen, StopAuthority),
   TryOpen, TryRead(7), CloseHandle]
}

// A2 — authority lost at the descriptor stat: open, no read, handle closed.
function A2Trace(): seq<NativeEvent> {
  [Observe(BeforeLstat, Permitted),
   Observe(AfterLstatBeforeOpen, Permitted),
   TryOpen,
   Observe(AfterOpenBeforeStat, Permitted),
   Observe(AfterDescriptorStatBeforeRead, StopAuthority),
   TryRead(7), CloseHandle]
}

// A3 — cancelled at the descriptor stat: open, no read, handle closed.
function A3Trace(): seq<NativeEvent> {
  [Observe(BeforeLstat, Permitted),
   Observe(AfterLstatBeforeOpen, Permitted),
   TryOpen,
   Observe(AfterOpenBeforeStat, Permitted),
   Observe(AfterDescriptorStatBeforeRead, StopCancel),
   TryRead(7), CloseHandle]
}

// A4 — short first chunk (3 bytes) then authority lost before the next chunk.
function A4Trace(): seq<NativeEvent> {
  [Observe(BeforeLstat, Permitted),
   Observe(AfterLstatBeforeOpen, Permitted),
   TryOpen,
   Observe(AfterOpenBeforeStat, Permitted),
   Observe(AfterDescriptorStatBeforeRead, Permitted),
   Observe(BeforeEachChunk, Permitted),
   TryRead(7), CompleteRead(3),
   Observe(BeforeEachChunk, StopAuthority),
   TryRead(4), CloseHandle]
}

// --- FB candidates / authority observations (frozen) -----------------------
function CandComplete(): PubRow {
  PubRow("complete", "none", 1, 7, 1048576, 1, 6)
}

function CandTruncated(): PubRow {
  PubRow("truncated", "limit", 1, 7, 1048576, 1, 6)
}

function AuthOk(): PubAuthority { PubAuthority(true, true, true) }
function AuthRevoked(): PubAuthority { PubAuthority(false, true, true) }
function AuthStaleBinding(): PubAuthority { PubAuthority(true, false, true) }
function AuthPathDenied(): PubAuthority { PubAuthority(true, true, false) }

method Main() {
  // C2-FA — receiving-side native read admission.
  EmitFA("fa-valid-control", ValidTrace());
  EmitFA("fa-a1-loss-after-lstat", A1Trace());
  EmitFA("fa-a2-loss-after-descriptor-stat", A2Trace());
  EmitFA("fa-a3-cancel-after-descriptor-stat", A3Trace());
  EmitFA("fa-a4-short-chunk-then-loss", A4Trace());

  // C2-FB — final publication boundary.
  EmitFB("fb-valid-control", CandComplete(), AuthOk());
  EmitFB("fb-revoked-post-kernel", CandComplete(), AuthRevoked());
  EmitFB("fb-changed-binding", CandComplete(), AuthStaleBinding());
  EmitFB("fb-path-denied-same-epoch", CandComplete(), AuthPathDenied());
  EmitFB("fb-partial-candidate-revoked", CandTruncated(), AuthRevoked());
}
