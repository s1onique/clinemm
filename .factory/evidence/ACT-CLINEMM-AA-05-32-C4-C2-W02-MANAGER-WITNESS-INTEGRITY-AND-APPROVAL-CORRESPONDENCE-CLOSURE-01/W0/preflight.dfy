// ACT-CLINEMM-AA-05-32-C4-C2 W0 disposable executable preflight.
// This is NOT part of the qualified model and carries no qualification claim.
method Preflight(n: int) returns (r: int)
  requires n >= 0
  ensures r == n
{
  r := n;
}
