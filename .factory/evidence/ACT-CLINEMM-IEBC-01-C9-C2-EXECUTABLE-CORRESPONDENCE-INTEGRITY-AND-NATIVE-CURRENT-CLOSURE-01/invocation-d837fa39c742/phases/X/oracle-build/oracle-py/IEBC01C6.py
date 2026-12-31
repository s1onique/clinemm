import sys
from typing import Callable, Any, TypeVar, NamedTuple
from math import floor
from itertools import count

import module_ as module_
import _dafny as _dafny
import System_ as System_
import IEBC01C3 as IEBC01C3

# Module: IEBC01C6

class default__:
    def  __init__(self):
        pass

    @staticmethod
    def IsCanonicalDomain(raw):
        return ((IEBC01C3.default__.IsCanonicalDigits(raw)) and ((len(raw)) == (1))) and (((_dafny.CodePoint('2')) <= ((raw)[0])) and (((raw)[0]) <= (_dafny.CodePoint('8'))))

    @staticmethod
    def Classify(input_):
        source0_ = input_
        if True:
            if source0_.is_Absent:
                return Classification_AbsentDefault8()
        if True:
            d_0_raw_ = source0_.raw
            if default__.IsCanonicalDomain(d_0_raw_):
                return Classification_ExplicitOperatorEnvironment()
            elif True:
                return Classification_InvalidDefaultEight(_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "not a canonical 2..8 MiB value")))

    @staticmethod
    def ResolvedMib(input_):
        source0_ = input_
        if True:
            if source0_.is_Absent:
                return default__.DefaultMib
        if True:
            d_0_raw_ = source0_.raw
            if default__.IsCanonicalDomain(d_0_raw_):
                return (ord((d_0_raw_)[0])) - (ord(_dafny.CodePoint('0')))
            elif True:
                return default__.DefaultMib

    @staticmethod
    def PrimaryOf(ps, id_):
        while True:
            with _dafny.label():
                if (len(ps)) == (0):
                    return PrimaryDoc_PrimaryDoc(id_, 0, 0, False)
                elif (((ps)[0]).pid) == (id_):
                    return (ps)[0]
                elif True:
                    in0_ = _dafny.SeqWithoutIsStrInference((ps)[1::])
                    in1_ = id_
                    ps = in0_
                    id_ = in1_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def Verify(e, p):
        if not((p).present):
            return Verdict_Unverifiable()
        elif ((p).pid) != ((e).qid):
            return Verdict_Unverifiable()
        elif ((p).revision) < ((e).indexRevision):
            return Verdict_Unverifiable()
        elif True:
            return Verdict_Verified((p).bytes_)

    @staticmethod
    def AllVerified(es, ps, i):
        if (i) == (len(es)):
            return True
        elif True:
            return ((default__.Verify((es)[i], default__.PrimaryOf(ps, ((es)[i]).qid))).is_Verified) and (default__.AllVerified(es, ps, (i) + (1)))

    @staticmethod
    def VerifiedSum(es, ps, i):
        d_0___accumulator_ = 0
        while True:
            with _dafny.label():
                if (i) == (len(es)):
                    return (0) + (d_0___accumulator_)
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + (((default__.Verify((es)[i], default__.PrimaryOf(ps, ((es)[i]).qid))).bytes_ if (default__.Verify((es)[i], default__.PrimaryOf(ps, ((es)[i]).qid))).is_Verified else 0))
                    in0_ = es
                    in1_ = ps
                    in2_ = (i) + (1)
                    es = in0_
                    ps = in1_
                    i = in2_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def ReceiptExact(s, count, aggregate):
        return (((((s).inventoryKnown) and ((s).evictionSucceeded)) and ((len((s).entries)) <= (count))) and (default__.AllVerified((s).entries, (s).primaries, 0))) and ((default__.VerifiedSum((s).entries, (s).primaries, 0)) <= (aggregate))

    @staticmethod
    def Persist(s, arriving, arrivingPrimary):
        return StoreState_StoreState(((s).entries) + (_dafny.SeqWithoutIsStrInference([arriving])), ((s).primaries) + (_dafny.SeqWithoutIsStrInference([arrivingPrimary])), (s).inventoryKnown, (s).evictionSucceeded)

    @staticmethod
    def TierRank(t):
        source0_ = t
        if True:
            if source0_.is_CriticalCapsule:
                return 0
        if True:
            if source0_.is_CausalMinima:
                return 1
        if True:
            if source0_.is_StagnationDiagnostic:
                return 2
        if True:
            if source0_.is_DogfoodDiagnostic:
                return 3
        if True:
            if source0_.is_TwlShadowDiagnostic:
                return 4
        if True:
            return 5

    @staticmethod
    def Precedes(a, b):
        return ((default__.TierRank((a).tier)) < (default__.TierRank((b).tier))) or (((default__.TierRank((a).tier)) == (default__.TierRank((b).tier))) and (((a).itemId) < ((b).itemId)))

    @staticmethod
    def Insert(x, s):
        d_0___accumulator_ = _dafny.SeqWithoutIsStrInference([])
        while True:
            with _dafny.label():
                if (len(s)) == (0):
                    return (d_0___accumulator_) + (_dafny.SeqWithoutIsStrInference([x]))
                elif default__.Precedes(x, (s)[0]):
                    return (d_0___accumulator_) + ((_dafny.SeqWithoutIsStrInference([x])) + (s))
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + (_dafny.SeqWithoutIsStrInference([(s)[0]]))
                    in0_ = x
                    in1_ = _dafny.SeqWithoutIsStrInference((s)[1::])
                    x = in0_
                    s = in1_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def SortInventory(s):
        if (len(s)) == (0):
            return _dafny.SeqWithoutIsStrInference([])
        elif True:
            return default__.Insert((s)[0], default__.SortInventory(_dafny.SeqWithoutIsStrInference((s)[1::])))

    @staticmethod
    def CandidatesOf(s):
        d_0___accumulator_ = _dafny.SeqWithoutIsStrInference([])
        while True:
            with _dafny.label():
                if (len(s)) == (0):
                    return (d_0___accumulator_) + (_dafny.SeqWithoutIsStrInference([]))
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + (_dafny.SeqWithoutIsStrInference([((s)[0]).bytes_]))
                    in0_ = _dafny.SeqWithoutIsStrInference((s)[1::])
                    s = in0_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def ReconcileIndex(s, currentMib):
        return s

    @staticmethod
    def ExportBoundFor(currentMib):
        return (IEBC01C3.default__.PolicyForMib(currentMib)).exportMemberBytes

    @staticmethod
    def AuthorityFor(p, currentMib):
        return ExportAuthority_ExportAuthority(p, default__.ExportBoundFor(currentMib))

    @staticmethod
    def ExportC6Decide(state, exportBound):
        source0_ = state
        if True:
            if source0_.is_ArchiveIncomplete:
                return C6Export_C6ExportRefused(_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "incomplete archive")), 0)
        if True:
            d_0_members_ = source0_.members
            d_1_manifestBytes_ = source0_.manifestBytes
            d_2_total_ = (IEBC01C3.default__.SumInts(d_0_members_)) + (d_1_manifestBytes_)
            if (d_2_total_) <= (exportBound):
                return C6Export_C6ExportAccepted(d_2_total_)
            elif True:
                return C6Export_C6ExportRefused(_dafny.SeqWithoutIsStrInference(map(_dafny.CodePoint, "over bound")), d_2_total_)

    @_dafny.classproperty
    def DefaultMib(instance):
        return 8

class ConfigInput:
    @classmethod
    def default(cls, ):
        return lambda: ConfigInput_Absent()
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Absent(self) -> bool:
        return isinstance(self, ConfigInput_Absent)
    @property
    def is_Present(self) -> bool:
        return isinstance(self, ConfigInput_Present)

class ConfigInput_Absent(ConfigInput, NamedTuple('Absent', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.ConfigInput.Absent'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ConfigInput_Absent)
    def __hash__(self) -> int:
        return super().__hash__()

class ConfigInput_Present(ConfigInput, NamedTuple('Present', [('raw', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.ConfigInput.Present({self.raw.VerbatimString(True)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ConfigInput_Present) and self.raw == __o.raw
    def __hash__(self) -> int:
        return super().__hash__()


class Classification:
    @classmethod
    def default(cls, ):
        return lambda: Classification_AbsentDefault8()
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_AbsentDefault8(self) -> bool:
        return isinstance(self, Classification_AbsentDefault8)
    @property
    def is_InvalidDefaultEight(self) -> bool:
        return isinstance(self, Classification_InvalidDefaultEight)
    @property
    def is_ExplicitOperatorEnvironment(self) -> bool:
        return isinstance(self, Classification_ExplicitOperatorEnvironment)

class Classification_AbsentDefault8(Classification, NamedTuple('AbsentDefault8', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Classification.AbsentDefault8'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Classification_AbsentDefault8)
    def __hash__(self) -> int:
        return super().__hash__()

class Classification_InvalidDefaultEight(Classification, NamedTuple('InvalidDefaultEight', [('reason', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Classification.InvalidDefaultEight({self.reason.VerbatimString(True)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Classification_InvalidDefaultEight) and self.reason == __o.reason
    def __hash__(self) -> int:
        return super().__hash__()

class Classification_ExplicitOperatorEnvironment(Classification, NamedTuple('ExplicitOperatorEnvironment', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Classification.ExplicitOperatorEnvironment'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Classification_ExplicitOperatorEnvironment)
    def __hash__(self) -> int:
        return super().__hash__()


class Measured:
    @_dafny.classproperty
    def AllSingletonConstructors(cls):
        return [Measured_Measured(), Measured_Unmeasured()]
    @classmethod
    def default(cls, ):
        return lambda: Measured_Measured()
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Measured(self) -> bool:
        return isinstance(self, Measured_Measured)
    @property
    def is_Unmeasured(self) -> bool:
        return isinstance(self, Measured_Unmeasured)

class Measured_Measured(Measured, NamedTuple('Measured', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Measured.Measured'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Measured_Measured)
    def __hash__(self) -> int:
        return super().__hash__()

class Measured_Unmeasured(Measured, NamedTuple('Unmeasured', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Measured.Unmeasured'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Measured_Unmeasured)
    def __hash__(self) -> int:
        return super().__hash__()


class QuotaEntry:
    @classmethod
    def default(cls, ):
        return lambda: QuotaEntry_QuotaEntry(int(0), int(0), int(0), Measured.default()())
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_QuotaEntry(self) -> bool:
        return isinstance(self, QuotaEntry_QuotaEntry)

class QuotaEntry_QuotaEntry(QuotaEntry, NamedTuple('QuotaEntry', [('qid', Any), ('indexRevision', Any), ('indexBytes', Any), ('measurement', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.QuotaEntry.QuotaEntry({_dafny.string_of(self.qid)}, {_dafny.string_of(self.indexRevision)}, {_dafny.string_of(self.indexBytes)}, {_dafny.string_of(self.measurement)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, QuotaEntry_QuotaEntry) and self.qid == __o.qid and self.indexRevision == __o.indexRevision and self.indexBytes == __o.indexBytes and self.measurement == __o.measurement
    def __hash__(self) -> int:
        return super().__hash__()


class PrimaryDoc:
    @classmethod
    def default(cls, ):
        return lambda: PrimaryDoc_PrimaryDoc(int(0), int(0), int(0), False)
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_PrimaryDoc(self) -> bool:
        return isinstance(self, PrimaryDoc_PrimaryDoc)

class PrimaryDoc_PrimaryDoc(PrimaryDoc, NamedTuple('PrimaryDoc', [('pid', Any), ('revision', Any), ('bytes_', Any), ('present', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.PrimaryDoc.PrimaryDoc({_dafny.string_of(self.pid)}, {_dafny.string_of(self.revision)}, {_dafny.string_of(self.bytes_)}, {_dafny.string_of(self.present)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, PrimaryDoc_PrimaryDoc) and self.pid == __o.pid and self.revision == __o.revision and self.bytes_ == __o.bytes_ and self.present == __o.present
    def __hash__(self) -> int:
        return super().__hash__()


class Verdict:
    @classmethod
    def default(cls, ):
        return lambda: Verdict_Verified(int(0))
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Verified(self) -> bool:
        return isinstance(self, Verdict_Verified)
    @property
    def is_Unverifiable(self) -> bool:
        return isinstance(self, Verdict_Unverifiable)

class Verdict_Verified(Verdict, NamedTuple('Verified', [('bytes_', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Verdict.Verified({_dafny.string_of(self.bytes_)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Verdict_Verified) and self.bytes_ == __o.bytes_
    def __hash__(self) -> int:
        return super().__hash__()

class Verdict_Unverifiable(Verdict, NamedTuple('Unverifiable', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Verdict.Unverifiable'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Verdict_Unverifiable)
    def __hash__(self) -> int:
        return super().__hash__()


class StoreState:
    @classmethod
    def default(cls, ):
        return lambda: StoreState_StoreState(_dafny.Seq({}), _dafny.Seq({}), False, False)
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_StoreState(self) -> bool:
        return isinstance(self, StoreState_StoreState)

class StoreState_StoreState(StoreState, NamedTuple('StoreState', [('entries', Any), ('primaries', Any), ('inventoryKnown', Any), ('evictionSucceeded', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.StoreState.StoreState({_dafny.string_of(self.entries)}, {_dafny.string_of(self.primaries)}, {_dafny.string_of(self.inventoryKnown)}, {_dafny.string_of(self.evictionSucceeded)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, StoreState_StoreState) and self.entries == __o.entries and self.primaries == __o.primaries and self.inventoryKnown == __o.inventoryKnown and self.evictionSucceeded == __o.evictionSucceeded
    def __hash__(self) -> int:
        return super().__hash__()


class Tier:
    @_dafny.classproperty
    def AllSingletonConstructors(cls):
        return [Tier_CriticalCapsule(), Tier_CausalMinima(), Tier_StagnationDiagnostic(), Tier_DogfoodDiagnostic(), Tier_TwlShadowDiagnostic(), Tier_HepCompactionDiagnostic()]
    @classmethod
    def default(cls, ):
        return lambda: Tier_CriticalCapsule()
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_CriticalCapsule(self) -> bool:
        return isinstance(self, Tier_CriticalCapsule)
    @property
    def is_CausalMinima(self) -> bool:
        return isinstance(self, Tier_CausalMinima)
    @property
    def is_StagnationDiagnostic(self) -> bool:
        return isinstance(self, Tier_StagnationDiagnostic)
    @property
    def is_DogfoodDiagnostic(self) -> bool:
        return isinstance(self, Tier_DogfoodDiagnostic)
    @property
    def is_TwlShadowDiagnostic(self) -> bool:
        return isinstance(self, Tier_TwlShadowDiagnostic)
    @property
    def is_HepCompactionDiagnostic(self) -> bool:
        return isinstance(self, Tier_HepCompactionDiagnostic)

class Tier_CriticalCapsule(Tier, NamedTuple('CriticalCapsule', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Tier.CriticalCapsule'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Tier_CriticalCapsule)
    def __hash__(self) -> int:
        return super().__hash__()

class Tier_CausalMinima(Tier, NamedTuple('CausalMinima', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Tier.CausalMinima'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Tier_CausalMinima)
    def __hash__(self) -> int:
        return super().__hash__()

class Tier_StagnationDiagnostic(Tier, NamedTuple('StagnationDiagnostic', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Tier.StagnationDiagnostic'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Tier_StagnationDiagnostic)
    def __hash__(self) -> int:
        return super().__hash__()

class Tier_DogfoodDiagnostic(Tier, NamedTuple('DogfoodDiagnostic', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Tier.DogfoodDiagnostic'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Tier_DogfoodDiagnostic)
    def __hash__(self) -> int:
        return super().__hash__()

class Tier_TwlShadowDiagnostic(Tier, NamedTuple('TwlShadowDiagnostic', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Tier.TwlShadowDiagnostic'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Tier_TwlShadowDiagnostic)
    def __hash__(self) -> int:
        return super().__hash__()

class Tier_HepCompactionDiagnostic(Tier, NamedTuple('HepCompactionDiagnostic', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Tier.HepCompactionDiagnostic'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Tier_HepCompactionDiagnostic)
    def __hash__(self) -> int:
        return super().__hash__()


class InventoryItem:
    @classmethod
    def default(cls, ):
        return lambda: InventoryItem_InventoryItem(int(0), Tier.default()(), int(0))
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_InventoryItem(self) -> bool:
        return isinstance(self, InventoryItem_InventoryItem)

class InventoryItem_InventoryItem(InventoryItem, NamedTuple('InventoryItem', [('itemId', Any), ('tier', Any), ('bytes_', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.InventoryItem.InventoryItem({_dafny.string_of(self.itemId)}, {_dafny.string_of(self.tier)}, {_dafny.string_of(self.bytes_)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, InventoryItem_InventoryItem) and self.itemId == __o.itemId and self.tier == __o.tier and self.bytes_ == __o.bytes_
    def __hash__(self) -> int:
        return super().__hash__()


class Provenance:
    @classmethod
    def default(cls, ):
        return lambda: Provenance_CapturedMib(int(0))
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_CapturedMib(self) -> bool:
        return isinstance(self, Provenance_CapturedMib)
    @property
    def is_LegacyUnknown(self) -> bool:
        return isinstance(self, Provenance_LegacyUnknown)

class Provenance_CapturedMib(Provenance, NamedTuple('CapturedMib', [('mib', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Provenance.CapturedMib({_dafny.string_of(self.mib)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Provenance_CapturedMib) and self.mib == __o.mib
    def __hash__(self) -> int:
        return super().__hash__()

class Provenance_LegacyUnknown(Provenance, NamedTuple('LegacyUnknown', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.Provenance.LegacyUnknown'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Provenance_LegacyUnknown)
    def __hash__(self) -> int:
        return super().__hash__()


class SealedOriginal:
    @classmethod
    def default(cls, ):
        return lambda: SealedOriginal_SealedOriginal(Provenance.default()(), int(0), int(0))
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_SealedOriginal(self) -> bool:
        return isinstance(self, SealedOriginal_SealedOriginal)

class SealedOriginal_SealedOriginal(SealedOriginal, NamedTuple('SealedOriginal', [('mib', Any), ('bytes_', Any), ('hash_', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.SealedOriginal.SealedOriginal({_dafny.string_of(self.mib)}, {_dafny.string_of(self.bytes_)}, {_dafny.string_of(self.hash_)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, SealedOriginal_SealedOriginal) and self.mib == __o.mib and self.bytes_ == __o.bytes_ and self.hash_ == __o.hash_
    def __hash__(self) -> int:
        return super().__hash__()


class ExportAuthority:
    @classmethod
    def default(cls, ):
        return lambda: ExportAuthority_ExportAuthority(Provenance.default()(), int(0))
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_ExportAuthority(self) -> bool:
        return isinstance(self, ExportAuthority_ExportAuthority)

class ExportAuthority_ExportAuthority(ExportAuthority, NamedTuple('ExportAuthority', [('capturedTag', Any), ('currentBound', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.ExportAuthority.ExportAuthority({_dafny.string_of(self.capturedTag)}, {_dafny.string_of(self.currentBound)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ExportAuthority_ExportAuthority) and self.capturedTag == __o.capturedTag and self.currentBound == __o.currentBound
    def __hash__(self) -> int:
        return super().__hash__()


class ArchiveState:
    @classmethod
    def default(cls, ):
        return lambda: ArchiveState_ArchiveComplete(_dafny.Seq({}), int(0))
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_ArchiveComplete(self) -> bool:
        return isinstance(self, ArchiveState_ArchiveComplete)
    @property
    def is_ArchiveIncomplete(self) -> bool:
        return isinstance(self, ArchiveState_ArchiveIncomplete)

class ArchiveState_ArchiveComplete(ArchiveState, NamedTuple('ArchiveComplete', [('members', Any), ('manifestBytes', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.ArchiveState.ArchiveComplete({_dafny.string_of(self.members)}, {_dafny.string_of(self.manifestBytes)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ArchiveState_ArchiveComplete) and self.members == __o.members and self.manifestBytes == __o.manifestBytes
    def __hash__(self) -> int:
        return super().__hash__()

class ArchiveState_ArchiveIncomplete(ArchiveState, NamedTuple('ArchiveIncomplete', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.ArchiveState.ArchiveIncomplete'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ArchiveState_ArchiveIncomplete)
    def __hash__(self) -> int:
        return super().__hash__()


class C6Export:
    @classmethod
    def default(cls, ):
        return lambda: C6Export_C6ExportAccepted(int(0))
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_C6ExportAccepted(self) -> bool:
        return isinstance(self, C6Export_C6ExportAccepted)
    @property
    def is_C6ExportRefused(self) -> bool:
        return isinstance(self, C6Export_C6ExportRefused)

class C6Export_C6ExportAccepted(C6Export, NamedTuple('C6ExportAccepted', [('totalBytes', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.C6Export.C6ExportAccepted({_dafny.string_of(self.totalBytes)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, C6Export_C6ExportAccepted) and self.totalBytes == __o.totalBytes
    def __hash__(self) -> int:
        return super().__hash__()

class C6Export_C6ExportRefused(C6Export, NamedTuple('C6ExportRefused', [('reason', Any), ('totalBytes', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C6.C6Export.C6ExportRefused({self.reason.VerbatimString(True)}, {_dafny.string_of(self.totalBytes)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, C6Export_C6ExportRefused) and self.reason == __o.reason and self.totalBytes == __o.totalBytes
    def __hash__(self) -> int:
        return super().__hash__()

