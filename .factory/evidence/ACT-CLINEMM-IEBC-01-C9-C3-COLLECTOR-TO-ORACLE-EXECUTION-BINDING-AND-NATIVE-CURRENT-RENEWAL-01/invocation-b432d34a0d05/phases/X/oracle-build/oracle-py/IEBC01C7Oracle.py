import sys
from typing import Callable, Any, TypeVar, NamedTuple
from math import floor
from itertools import count

import module_ as module_
import _dafny as _dafny
import System_ as System_
import IEBC01C3 as IEBC01C3
import IEBC01C6 as IEBC01C6

# Module: IEBC01C7Oracle

class default__:
    def  __init__(self):
        pass

    @staticmethod
    def IsDigits(s):
        def lambda0_(forall_var_0_):
            d_0_i_: int = forall_var_0_
            return not (((0) <= (d_0_i_)) and ((d_0_i_) < (len(s)))) or (((_dafny.CodePoint('0')) <= ((s)[d_0_i_])) and (((s)[d_0_i_]) <= (_dafny.CodePoint('9'))))

        return _dafny.quantifier(_dafny.IntegerRange(0, len(s)), True, lambda0_)

    @staticmethod
    def Pow10(n):
        d_0___accumulator_ = 1
        while True:
            with _dafny.label():
                if (n) <= (0):
                    return (1) * (d_0___accumulator_)
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) * (10)
                    in0_ = (n) - (1)
                    n = in0_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def DigitsValue(s):
        d_0___accumulator_ = 0
        while True:
            with _dafny.label():
                if (len(s)) == (0):
                    return (0) + (d_0___accumulator_)
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + (((ord((s)[0])) - (ord(_dafny.CodePoint('0')))) * (default__.Pow10((len(s)) - (1))))
                    in0_ = _dafny.SeqWithoutIsStrInference((s)[1::])
                    s = in0_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def ParseOrNeg(s):
        if ((len(s)) > (0)) and (default__.IsDigits(s)):
            return default__.DigitsValue(s)
        elif True:
            return -1

    @staticmethod
    def ClassTag(c):
        source0_ = c
        if True:
            if source0_.is_AbsentDefault8:
                return _dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "ABSENT_DEFAULT_8"))
        if True:
            if source0_.is_InvalidDefaultEight:
                return _dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "INVALID_DEFAULT_8"))
        if True:
            return _dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "OPERATOR_ENVIRONMENT"))

    @staticmethod
    def ProvenanceTag(p):
        source0_ = p
        if True:
            if source0_.is_CapturedMib:
                return _dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "CAPTURED"))
        if True:
            return _dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "LEGACY_UNKNOWN"))

    @staticmethod
    def EmitF01(a):
        d_0_input_: IEBC01C6.ConfigInput
        if ((a)[0]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "ABSENT"))):
            d_0_input_ = IEBC01C6.ConfigInput_Absent()
        elif True:
            d_0_input_ = IEBC01C6.ConfigInput_Present((a)[0])
        d_1_mib_: int
        d_1_mib_ = IEBC01C6.default__.ResolvedMib(d_0_input_)
        d_2_pol_: IEBC01C3.Policy
        d_2_pol_ = IEBC01C3.default__.PolicyForMib(d_1_mib_)
        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "class="))).VerbatimString(False))
        _dafny.print((default__.ClassTag(IEBC01C6.default__.Classify(d_0_input_))).VerbatimString(False))
        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|mib="))).VerbatimString(False))
        _dafny.print(_dafny.string_of(d_1_mib_))
        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|P="))).VerbatimString(False))
        _dafny.print(_dafny.string_of((d_2_pol_).perIncidentBytes))
        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|A="))).VerbatimString(False))
        _dafny.print(_dafny.string_of((d_2_pol_).aggregateRetainedBytes))
        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|E="))).VerbatimString(False))
        _dafny.print(_dafny.string_of((d_2_pol_).exportMemberBytes))
        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|count="))).VerbatimString(False))
        _dafny.print(_dafny.string_of((d_2_pol_).retainedCount))
        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "\n"))).VerbatimString(False))

    @staticmethod
    def EmitF04V(a):
        d_0_qid_: int
        d_0_qid_ = default__.ParseOrNeg((a)[0])
        d_1_idxRev_: int
        d_1_idxRev_ = default__.ParseOrNeg((a)[1])
        d_2_idxBytes_: int
        d_2_idxBytes_ = default__.ParseOrNeg((a)[2])
        d_3_pid_: int
        d_3_pid_ = default__.ParseOrNeg((a)[4])
        d_4_rev_: int
        d_4_rev_ = default__.ParseOrNeg((a)[5])
        d_5_bytes_: int
        d_5_bytes_ = default__.ParseOrNeg((a)[6])
        if ((((((d_0_qid_) < (0)) or ((d_1_idxRev_) < (0))) or ((d_2_idxBytes_) < (0))) or ((d_3_pid_) < (0))) or ((d_4_rev_) < (0))) or ((d_5_bytes_) < (0)):
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "BAD_ARG\n"))).VerbatimString(False))
        elif True:
            d_6_e_: IEBC01C6.QuotaEntry
            d_6_e_ = IEBC01C6.QuotaEntry_QuotaEntry(d_0_qid_, d_1_idxRev_, d_2_idxBytes_, (IEBC01C6.Measured_Measured() if ((a)[3]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))) else IEBC01C6.Measured_Unmeasured()))
            d_7_p_: IEBC01C6.PrimaryDoc
            d_7_p_ = IEBC01C6.PrimaryDoc_PrimaryDoc(d_3_pid_, d_4_rev_, d_5_bytes_, ((a)[7]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))))
            source0_ = IEBC01C6.default__.Verify(d_6_e_, d_7_p_)
            with _dafny.label("match0"):
                if True:
                    if source0_.is_Verified:
                        d_8_b_ = source0_.bytes_
                        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "verdict=VERIFIED|bytes="))).VerbatimString(False))
                        _dafny.print(_dafny.string_of(d_8_b_))
                        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "\n"))).VerbatimString(False))
                        raise _dafny.Break("match0")
                if True:
                    _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "verdict=UNVERIFIABLE\n"))).VerbatimString(False))
                pass

    @staticmethod
    def EmitF04E(a):
        d_0_count_: int
        d_0_count_ = default__.ParseOrNeg((a)[0])
        d_1_aggregate_: int
        d_1_aggregate_ = default__.ParseOrNeg((a)[1])
        d_2_n_: int
        d_2_n_ = default__.ParseOrNeg((a)[4])
        d_3_q0_: int
        d_3_q0_ = default__.ParseOrNeg((a)[5])
        d_4_ir0_: int
        d_4_ir0_ = default__.ParseOrNeg((a)[6])
        d_5_ib0_: int
        d_5_ib0_ = default__.ParseOrNeg((a)[7])
        d_6_q1_: int
        d_6_q1_ = default__.ParseOrNeg((a)[9])
        d_7_ir1_: int
        d_7_ir1_ = default__.ParseOrNeg((a)[10])
        d_8_ib1_: int
        d_8_ib1_ = default__.ParseOrNeg((a)[11])
        d_9_p0_: int
        d_9_p0_ = default__.ParseOrNeg((a)[13])
        d_10_r0_: int
        d_10_r0_ = default__.ParseOrNeg((a)[14])
        d_11_b0_: int
        d_11_b0_ = default__.ParseOrNeg((a)[15])
        d_12_p1_: int
        d_12_p1_ = default__.ParseOrNeg((a)[17])
        d_13_r1_: int
        d_13_r1_ = default__.ParseOrNeg((a)[18])
        d_14_b1_: int
        d_14_b1_ = default__.ParseOrNeg((a)[19])
        if ((((((((((((((((d_0_count_) < (0)) or ((d_1_aggregate_) < (0))) or ((d_2_n_) < (0))) or ((d_2_n_) > (2))) or ((d_3_q0_) < (0))) or ((d_4_ir0_) < (0))) or ((d_5_ib0_) < (0))) or ((d_6_q1_) < (0))) or ((d_7_ir1_) < (0))) or ((d_8_ib1_) < (0))) or ((d_9_p0_) < (0))) or ((d_10_r0_) < (0))) or ((d_11_b0_) < (0))) or ((d_12_p1_) < (0))) or ((d_13_r1_) < (0))) or ((d_14_b1_) < (0)):
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "BAD_ARG\n"))).VerbatimString(False))
        elif True:
            d_15_e0_: IEBC01C6.QuotaEntry
            d_15_e0_ = IEBC01C6.QuotaEntry_QuotaEntry(d_3_q0_, d_4_ir0_, d_5_ib0_, (IEBC01C6.Measured_Measured() if ((a)[8]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))) else IEBC01C6.Measured_Unmeasured()))
            d_16_e1_: IEBC01C6.QuotaEntry
            d_16_e1_ = IEBC01C6.QuotaEntry_QuotaEntry(d_6_q1_, d_7_ir1_, d_8_ib1_, (IEBC01C6.Measured_Measured() if ((a)[12]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))) else IEBC01C6.Measured_Unmeasured()))
            d_17_d0_: IEBC01C6.PrimaryDoc
            d_17_d0_ = IEBC01C6.PrimaryDoc_PrimaryDoc(d_9_p0_, d_10_r0_, d_11_b0_, ((a)[16]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))))
            d_18_d1_: IEBC01C6.PrimaryDoc
            d_18_d1_ = IEBC01C6.PrimaryDoc_PrimaryDoc(d_12_p1_, d_13_r1_, d_14_b1_, ((a)[20]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))))
            d_19_es_: _dafny.Seq
            if (d_2_n_) == (0):
                d_19_es_ = _dafny.SeqWithoutIsStrInference([])
            elif (d_2_n_) == (1):
                d_19_es_ = _dafny.SeqWithoutIsStrInference([d_15_e0_])
            elif True:
                d_19_es_ = _dafny.SeqWithoutIsStrInference([d_15_e0_, d_16_e1_])
            d_20_ps_: _dafny.Seq
            if (d_2_n_) == (0):
                d_20_ps_ = _dafny.SeqWithoutIsStrInference([])
            elif (d_2_n_) == (1):
                d_20_ps_ = _dafny.SeqWithoutIsStrInference([d_17_d0_])
            elif True:
                d_20_ps_ = _dafny.SeqWithoutIsStrInference([d_17_d0_, d_18_d1_])
            d_21_s_: IEBC01C6.StoreState
            d_21_s_ = IEBC01C6.StoreState_StoreState(d_19_es_, d_20_ps_, ((a)[2]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))), ((a)[3]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "inventoryKnown="))).VerbatimString(False))
            _dafny.print(_dafny.string_of((d_21_s_).inventoryKnown))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|evictionSucceeded="))).VerbatimString(False))
            _dafny.print(_dafny.string_of((d_21_s_).evictionSucceeded))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|entries="))).VerbatimString(False))
            _dafny.print(_dafny.string_of(len((d_21_s_).entries)))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|verifiedSum="))).VerbatimString(False))
            _dafny.print(_dafny.string_of(IEBC01C6.default__.VerifiedSum((d_21_s_).entries, (d_21_s_).primaries, 0)))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|exact="))).VerbatimString(False))
            _dafny.print(_dafny.string_of(IEBC01C6.default__.ReceiptExact(d_21_s_, d_0_count_, d_1_aggregate_)))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "\n"))).VerbatimString(False))

    @staticmethod
    def EmitF05(a):
        d_0_capturedMib_: int
        d_0_capturedMib_ = default__.ParseOrNeg((a)[1])
        d_1_currentMib_: int
        d_1_currentMib_ = default__.ParseOrNeg((a)[2])
        if ((d_0_capturedMib_) < (0)) or ((d_1_currentMib_) < (0)):
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "BAD_ARG\n"))).VerbatimString(False))
        elif True:
            d_2_p_: IEBC01C6.Provenance
            if ((a)[0]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "LEGACY_UNKNOWN"))):
                d_2_p_ = IEBC01C6.Provenance_LegacyUnknown()
            elif True:
                d_2_p_ = IEBC01C6.Provenance_CapturedMib(d_0_capturedMib_)
            d_3_auth_: IEBC01C6.ExportAuthority
            d_3_auth_ = IEBC01C6.default__.AuthorityFor(d_2_p_, d_1_currentMib_)
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "captured="))).VerbatimString(False))
            _dafny.print((default__.ProvenanceTag((d_3_auth_).capturedTag)).VerbatimString(False))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|currentBound="))).VerbatimString(False))
            _dafny.print(_dafny.string_of((d_3_auth_).currentBound))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "\n"))).VerbatimString(False))

    @staticmethod
    def EmitF05R(a):
        d_0_capturedMib_: int
        d_0_capturedMib_ = default__.ParseOrNeg((a)[1])
        d_1_currentMib_: int
        d_1_currentMib_ = default__.ParseOrNeg((a)[2])
        d_2_bytes_: int
        d_2_bytes_ = default__.ParseOrNeg((a)[3])
        d_3_hash_: int
        d_3_hash_ = default__.ParseOrNeg((a)[4])
        if ((((d_0_capturedMib_) < (0)) or ((d_1_currentMib_) < (0))) or ((d_2_bytes_) < (0))) or ((d_3_hash_) < (0)):
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "BAD_ARG\n"))).VerbatimString(False))
        elif True:
            d_4_p_: IEBC01C6.Provenance
            if ((a)[0]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "LEGACY_UNKNOWN"))):
                d_4_p_ = IEBC01C6.Provenance_LegacyUnknown()
            elif True:
                d_4_p_ = IEBC01C6.Provenance_CapturedMib(d_0_capturedMib_)
            d_5_s_: IEBC01C6.SealedOriginal
            d_5_s_ = IEBC01C6.SealedOriginal_SealedOriginal(d_4_p_, d_2_bytes_, d_3_hash_)
            d_6_r_: IEBC01C6.SealedOriginal
            d_6_r_ = IEBC01C6.default__.ReconcileIndex(d_5_s_, d_1_currentMib_)
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "mibTag="))).VerbatimString(False))
            _dafny.print((default__.ProvenanceTag((d_6_r_).mib)).VerbatimString(False))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|bytes="))).VerbatimString(False))
            _dafny.print(_dafny.string_of((d_6_r_).bytes_))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|hash="))).VerbatimString(False))
            _dafny.print(_dafny.string_of((d_6_r_).hash_))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|unchanged="))).VerbatimString(False))
            _dafny.print(_dafny.string_of((d_6_r_) == (d_5_s_)))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "\n"))).VerbatimString(False))

    @staticmethod
    def EmitF06B(a):
        d_0_mib_: int
        d_0_mib_ = default__.ParseOrNeg((a)[0])
        if (d_0_mib_) < (0):
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "BAD_ARG\n"))).VerbatimString(False))
        elif True:
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "E="))).VerbatimString(False))
            _dafny.print(_dafny.string_of(IEBC01C6.default__.ExportBoundFor(d_0_mib_)))
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "\n"))).VerbatimString(False))

    @staticmethod
    def EmitF06(a):
        d_0_bound_: int
        d_0_bound_ = default__.ParseOrNeg((a)[0])
        d_1_n_: int
        d_1_n_ = default__.ParseOrNeg((a)[2])
        d_2_manifestBytes_: int
        d_2_manifestBytes_ = default__.ParseOrNeg((a)[3])
        d_3_m0_: int
        d_3_m0_ = default__.ParseOrNeg((a)[4])
        d_4_m1_: int
        d_4_m1_ = default__.ParseOrNeg((a)[5])
        if ((((((d_0_bound_) < (0)) or ((d_1_n_) < (0))) or ((d_1_n_) > (2))) or ((d_2_manifestBytes_) < (0))) or ((d_3_m0_) < (0))) or ((d_4_m1_) < (0)):
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "BAD_ARG\n"))).VerbatimString(False))
        elif True:
            d_5_members_: _dafny.Seq
            if (d_1_n_) == (0):
                d_5_members_ = _dafny.SeqWithoutIsStrInference([])
            elif (d_1_n_) == (1):
                d_5_members_ = _dafny.SeqWithoutIsStrInference([d_3_m0_])
            elif True:
                d_5_members_ = _dafny.SeqWithoutIsStrInference([d_3_m0_, d_4_m1_])
            d_6_state_: IEBC01C6.ArchiveState
            if ((a)[1]) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "1"))):
                d_6_state_ = IEBC01C6.ArchiveState_ArchiveComplete(d_5_members_, d_2_manifestBytes_)
            elif True:
                d_6_state_ = IEBC01C6.ArchiveState_ArchiveIncomplete()
            source0_ = IEBC01C6.default__.ExportC6Decide(d_6_state_, d_0_bound_)
            with _dafny.label("match0"):
                if True:
                    if source0_.is_C6ExportAccepted:
                        d_7_t_ = source0_.totalBytes
                        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "accepted=true|totalBytes="))).VerbatimString(False))
                        _dafny.print(_dafny.string_of(d_7_t_))
                        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "\n"))).VerbatimString(False))
                        raise _dafny.Break("match0")
                if True:
                    d_8_r_ = source0_.reason
                    d_9_t_ = source0_.totalBytes
                    _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "accepted=false|reason="))).VerbatimString(False))
                    _dafny.print((d_8_r_).VerbatimString(False))
                    _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "|totalBytes="))).VerbatimString(False))
                    _dafny.print(_dafny.string_of(d_9_t_))
                    _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "\n"))).VerbatimString(False))
                pass

    @staticmethod
    def Main(args):
        _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "IEBC01C7_ORACLE_V1\n"))).VerbatimString(False))
        if (len(args)) < (3):
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "BAD_ARG\n"))).VerbatimString(False))
            return
        d_0_kind_: _dafny.Seq
        d_0_kind_ = (args)[1]
        d_1_rest_: _dafny.Seq
        d_1_rest_ = _dafny.SeqWithoutIsStrInference((args)[2::])
        if ((d_0_kind_) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "F01")))) and ((len(d_1_rest_)) >= (1)):
            default__.EmitF01(d_1_rest_)
        elif ((d_0_kind_) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "F04V")))) and ((len(d_1_rest_)) >= (8)):
            default__.EmitF04V(d_1_rest_)
        elif ((d_0_kind_) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "F04E")))) and ((len(d_1_rest_)) >= (21)):
            default__.EmitF04E(d_1_rest_)
        elif ((d_0_kind_) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "F05")))) and ((len(d_1_rest_)) >= (3)):
            default__.EmitF05(d_1_rest_)
        elif ((d_0_kind_) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "F05R")))) and ((len(d_1_rest_)) >= (5)):
            default__.EmitF05R(d_1_rest_)
        elif ((d_0_kind_) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "F06B")))) and ((len(d_1_rest_)) >= (1)):
            default__.EmitF06B(d_1_rest_)
        elif ((d_0_kind_) == (_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "F06")))) and ((len(d_1_rest_)) >= (6)):
            default__.EmitF06(d_1_rest_)
        elif True:
            _dafny.print((_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "BAD_ARG\n"))).VerbatimString(False))

