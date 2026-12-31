import sys
from typing import Callable, Any, TypeVar, NamedTuple
from math import floor
from itertools import count

import module_ as module_
import _dafny as _dafny
import System_ as System_

# Module: IEBC01C3

class default__:
    def  __init__(self):
        pass

    @staticmethod
    def ValidMib(m):
        return ((default__.MinMib) <= (m)) and ((m) <= (default__.MaxMib))

    @staticmethod
    def MaxInt(x, y):
        if (x) > (y):
            return x
        elif True:
            return y

    @staticmethod
    def PolicyForMib(m):
        return Policy_Policy(m, (m) * (default__.MiB), default__.MaxInt(default__.AggregateFloor, ((m) * (default__.MiB)) * (default__.RetainedCount)), ((m) * (default__.MiB)) * (4), default__.RetainedCount, ConfigSource_OperatorEnvironment())

    @staticmethod
    def IsCanonicalDigits(s):
        def lambda0_(forall_var_0_):
            d_0_i_: int = forall_var_0_
            return not (((1) <= (d_0_i_)) and ((d_0_i_) < (len(s)))) or (((_dafny.CodePoint('0')) <= ((s)[d_0_i_])) and (((s)[d_0_i_]) <= (_dafny.CodePoint('9'))))

        return ((len(s)) > (0)) and ((((_dafny.CodePoint('0')) <= ((s)[0])) and (((s)[0]) <= (_dafny.CodePoint('9'))) if (len(s)) == (1) else (((_dafny.CodePoint('1')) <= ((s)[0])) and (((s)[0]) <= (_dafny.CodePoint('9')))) and (_dafny.quantifier(_dafny.IntegerRange(1, len(s)), True, lambda0_))))

    @staticmethod
    def ResolveMib(raw):
        if ((default__.IsCanonicalDigits(raw)) and ((len(raw)) == (1))) and (((_dafny.CodePoint('2')) <= ((raw)[0])) and (((raw)[0]) <= (_dafny.CodePoint('8')))):
            return (ord((raw)[0])) - (ord(_dafny.CodePoint('0')))
        elif True:
            return 2

    @staticmethod
    def Cost(d):
        if (d).lossFlag:
            return (d).contentBytes
        elif True:
            return ((d).contentBytes) + (1)

    @staticmethod
    def Fits(d, budget):
        return (default__.Cost(d)) <= (budget)

    @staticmethod
    def Decide(final, budget):
        if default__.Fits(final, budget):
            return Admission_Admit(final)
        elif True:
            return Admission_Refuse(final)

    @staticmethod
    def SumCands(s):
        d_0___accumulator_ = 0
        while True:
            with _dafny.label():
                if (len(s)) == (0):
                    return (0) + (d_0___accumulator_)
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + (((s)[0]))
                    in0_ = _dafny.SeqWithoutIsStrInference((s)[1::])
                    s = in0_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def Greedy(cands, budget, i, used):
        d_0___accumulator_ = _dafny.SeqWithoutIsStrInference([])
        while True:
            with _dafny.label():
                if (i) == (len(cands)):
                    return (d_0___accumulator_) + (_dafny.SeqWithoutIsStrInference([]))
                elif ((used) + (((cands)[i]))) <= (budget):
                    d_0___accumulator_ = (d_0___accumulator_) + (_dafny.SeqWithoutIsStrInference([i]))
                    in0_ = cands
                    in1_ = budget
                    in2_ = (i) + (1)
                    in3_ = (used) + (((cands)[i]))
                    cands = in0_
                    budget = in1_
                    i = in2_
                    used = in3_
                    raise _dafny.TailCall()
                elif True:
                    in4_ = cands
                    in5_ = budget
                    in6_ = (i) + (1)
                    in7_ = used
                    cands = in4_
                    budget = in5_
                    i = in6_
                    used = in7_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def PickedCost(cands, picked):
        d_0___accumulator_ = 0
        while True:
            with _dafny.label():
                if (len(picked)) == (0):
                    return (0) + (d_0___accumulator_)
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + ((((cands)[(picked)[0]]) if ((0) <= ((picked)[0])) and (((picked)[0]) < (len(cands))) else 0))
                    in0_ = cands
                    in1_ = _dafny.SeqWithoutIsStrInference((picked)[1::])
                    cands = in0_
                    picked = in1_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def DropOldest(records, protected, n):
        d_0___accumulator_ = _dafny.SeqWithoutIsStrInference([])
        while True:
            with _dafny.label():
                if ((len(records)) == (0)) or ((n) == (0)):
                    return (d_0___accumulator_) + (records)
                elif ((records)[0]) in (protected):
                    d_0___accumulator_ = (d_0___accumulator_) + (_dafny.SeqWithoutIsStrInference([(records)[0]]))
                    in0_ = _dafny.SeqWithoutIsStrInference((records)[1::])
                    in1_ = protected
                    in2_ = n
                    records = in0_
                    protected = in1_
                    n = in2_
                    raise _dafny.TailCall()
                elif True:
                    in3_ = _dafny.SeqWithoutIsStrInference((records)[1::])
                    in4_ = protected
                    in5_ = (n) - (1)
                    records = in3_
                    protected = in4_
                    n = in5_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def SumEntries(es):
        d_0___accumulator_ = 0
        while True:
            with _dafny.label():
                if (len(es)) == (0):
                    return (0) + (d_0___accumulator_)
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + (((es)[0]))
                    in0_ = _dafny.SeqWithoutIsStrInference((es)[1::])
                    es = in0_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def Retain(es, aggregate, count):
        while True:
            with _dafny.label():
                if (len(es)) > (count):
                    in0_ = _dafny.SeqWithoutIsStrInference((es)[1::])
                    in1_ = aggregate
                    in2_ = count
                    es = in0_
                    aggregate = in1_
                    count = in2_
                    raise _dafny.TailCall()
                elif ((len(es)) > (1)) and ((default__.SumEntries(es)) > (aggregate)):
                    in3_ = _dafny.SeqWithoutIsStrInference((es)[1::])
                    in4_ = aggregate
                    in5_ = count
                    es = in3_
                    aggregate = in4_
                    count = in5_
                    raise _dafny.TailCall()
                elif True:
                    return es
                break

    @staticmethod
    def TaskProofEligible(r):
        return ((r).scope) == (Scope_TaskScoped())

    @staticmethod
    def SelectById(acquired, ids):
        d_0___accumulator_ = _dafny.SeqWithoutIsStrInference([])
        while True:
            with _dafny.label():
                if (len(ids)) == (0):
                    return (d_0___accumulator_) + (_dafny.SeqWithoutIsStrInference([]))
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + ((_dafny.SeqWithoutIsStrInference([(acquired)[(ids)[0]]]) if ((0) <= ((ids)[0])) and (((ids)[0]) < (len(acquired))) else _dafny.SeqWithoutIsStrInference([])))
                    in0_ = acquired
                    in1_ = _dafny.SeqWithoutIsStrInference((ids)[1::])
                    acquired = in0_
                    ids = in1_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def SumInts(s):
        d_0___accumulator_ = 0
        while True:
            with _dafny.label():
                if (len(s)) == (0):
                    return (0) + (d_0___accumulator_)
                elif True:
                    d_0___accumulator_ = (d_0___accumulator_) + ((s)[0])
                    in0_ = _dafny.SeqWithoutIsStrInference((s)[1::])
                    s = in0_
                    raise _dafny.TailCall()
                break

    @staticmethod
    def ExportDecide(members, manifestBytes, exportBound):
        d_0_total_ = (default__.SumInts(members)) + (manifestBytes)
        if (d_0_total_) <= (exportBound):
            return ExportResult_ExportAccepted(d_0_total_)
        elif True:
            return ExportResult_ExportRefused(d_0_total_)

    @_dafny.classproperty
    def MinMib(instance):
        return 2
    @_dafny.classproperty
    def MaxMib(instance):
        return 8
    @_dafny.classproperty
    def MiB(instance):
        return 1048576
    @_dafny.classproperty
    def AggregateFloor(instance):
        return 12582912
    @_dafny.classproperty
    def RetainedCount(instance):
        return 4

class ConfigSource:
    @_dafny.classproperty
    def AllSingletonConstructors(cls):
        return [ConfigSource_Default(), ConfigSource_OperatorEnvironment(), ConfigSource_InvalidDefault()]
    @classmethod
    def default(cls, ):
        return lambda: ConfigSource_Default()
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Default(self) -> bool:
        return isinstance(self, ConfigSource_Default)
    @property
    def is_OperatorEnvironment(self) -> bool:
        return isinstance(self, ConfigSource_OperatorEnvironment)
    @property
    def is_InvalidDefault(self) -> bool:
        return isinstance(self, ConfigSource_InvalidDefault)

class ConfigSource_Default(ConfigSource, NamedTuple('Default', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.ConfigSource.Default'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ConfigSource_Default)
    def __hash__(self) -> int:
        return super().__hash__()

class ConfigSource_OperatorEnvironment(ConfigSource, NamedTuple('OperatorEnvironment', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.ConfigSource.OperatorEnvironment'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ConfigSource_OperatorEnvironment)
    def __hash__(self) -> int:
        return super().__hash__()

class ConfigSource_InvalidDefault(ConfigSource, NamedTuple('InvalidDefault', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.ConfigSource.InvalidDefault'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ConfigSource_InvalidDefault)
    def __hash__(self) -> int:
        return super().__hash__()


class Policy:
    @classmethod
    def default(cls, ):
        return lambda: Policy_Policy(int(0), int(0), int(0), int(0), int(0), ConfigSource.default()())
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Policy(self) -> bool:
        return isinstance(self, Policy_Policy)

class Policy_Policy(Policy, NamedTuple('Policy', [('configuredMib', Any), ('perIncidentBytes', Any), ('aggregateRetainedBytes', Any), ('exportMemberBytes', Any), ('retainedCount', Any), ('source', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Policy.Policy({_dafny.string_of(self.configuredMib)}, {_dafny.string_of(self.perIncidentBytes)}, {_dafny.string_of(self.aggregateRetainedBytes)}, {_dafny.string_of(self.exportMemberBytes)}, {_dafny.string_of(self.retainedCount)}, {_dafny.string_of(self.source)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Policy_Policy) and self.configuredMib == __o.configuredMib and self.perIncidentBytes == __o.perIncidentBytes and self.aggregateRetainedBytes == __o.aggregateRetainedBytes and self.exportMemberBytes == __o.exportMemberBytes and self.retainedCount == __o.retainedCount and self.source == __o.source
    def __hash__(self) -> int:
        return super().__hash__()


class Doc:
    @classmethod
    def default(cls, ):
        return lambda: Doc_Doc(int(0), False)
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Doc(self) -> bool:
        return isinstance(self, Doc_Doc)

class Doc_Doc(Doc, NamedTuple('Doc', [('contentBytes', Any), ('lossFlag', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Doc.Doc({_dafny.string_of(self.contentBytes)}, {_dafny.string_of(self.lossFlag)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Doc_Doc) and self.contentBytes == __o.contentBytes and self.lossFlag == __o.lossFlag
    def __hash__(self) -> int:
        return super().__hash__()


class Admission:
    @classmethod
    def default(cls, ):
        return lambda: Admission_Admit(Doc.default()())
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Admit(self) -> bool:
        return isinstance(self, Admission_Admit)
    @property
    def is_Refuse(self) -> bool:
        return isinstance(self, Admission_Refuse)

class Admission_Admit(Admission, NamedTuple('Admit', [('doc', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Admission.Admit({_dafny.string_of(self.doc)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Admission_Admit) and self.doc == __o.doc
    def __hash__(self) -> int:
        return super().__hash__()

class Admission_Refuse(Admission, NamedTuple('Refuse', [('doc', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Admission.Refuse({_dafny.string_of(self.doc)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Admission_Refuse) and self.doc == __o.doc
    def __hash__(self) -> int:
        return super().__hash__()


class Candidate:
    @classmethod
    def default(cls, ):
        return lambda: int(0)
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Candidate(self) -> bool:
        return isinstance(self, Candidate_Candidate)

class Candidate_Candidate(Candidate, NamedTuple('Candidate', [('bytes_', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Candidate.Candidate({_dafny.string_of(self.bytes_)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Candidate_Candidate) and self.bytes_ == __o.bytes_
    def __hash__(self) -> int:
        return super().__hash__()


class Entry:
    @classmethod
    def default(cls, ):
        return lambda: int(0)
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Entry(self) -> bool:
        return isinstance(self, Entry_Entry)

class Entry_Entry(Entry, NamedTuple('Entry', [('bytes_', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Entry.Entry({_dafny.string_of(self.bytes_)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Entry_Entry) and self.bytes_ == __o.bytes_
    def __hash__(self) -> int:
        return super().__hash__()


class Scope:
    @_dafny.classproperty
    def AllSingletonConstructors(cls):
        return [Scope_TaskScoped(), Scope_SessionScoped(), Scope_HostScoped(), Scope_IdentityUnbound()]
    @classmethod
    def default(cls, ):
        return lambda: Scope_TaskScoped()
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_TaskScoped(self) -> bool:
        return isinstance(self, Scope_TaskScoped)
    @property
    def is_SessionScoped(self) -> bool:
        return isinstance(self, Scope_SessionScoped)
    @property
    def is_HostScoped(self) -> bool:
        return isinstance(self, Scope_HostScoped)
    @property
    def is_IdentityUnbound(self) -> bool:
        return isinstance(self, Scope_IdentityUnbound)

class Scope_TaskScoped(Scope, NamedTuple('TaskScoped', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Scope.TaskScoped'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Scope_TaskScoped)
    def __hash__(self) -> int:
        return super().__hash__()

class Scope_SessionScoped(Scope, NamedTuple('SessionScoped', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Scope.SessionScoped'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Scope_SessionScoped)
    def __hash__(self) -> int:
        return super().__hash__()

class Scope_HostScoped(Scope, NamedTuple('HostScoped', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Scope.HostScoped'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Scope_HostScoped)
    def __hash__(self) -> int:
        return super().__hash__()

class Scope_IdentityUnbound(Scope, NamedTuple('IdentityUnbound', [])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Scope.IdentityUnbound'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Scope_IdentityUnbound)
    def __hash__(self) -> int:
        return super().__hash__()


class Rec:
    @classmethod
    def default(cls, ):
        return lambda: Rec_Rec(int(0), Scope.default()())
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_Rec(self) -> bool:
        return isinstance(self, Rec_Rec)

class Rec_Rec(Rec, NamedTuple('Rec', [('id_', Any), ('scope', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.Rec.Rec({_dafny.string_of(self.id_)}, {_dafny.string_of(self.scope)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, Rec_Rec) and self.id_ == __o.id_ and self.scope == __o.scope
    def __hash__(self) -> int:
        return super().__hash__()


class ExportResult:
    @classmethod
    def default(cls, ):
        return lambda: ExportResult_ExportAccepted(int(0))
    def __ne__(self, __o: object) -> bool:
        return not self.__eq__(__o)
    @property
    def is_ExportAccepted(self) -> bool:
        return isinstance(self, ExportResult_ExportAccepted)
    @property
    def is_ExportRefused(self) -> bool:
        return isinstance(self, ExportResult_ExportRefused)

class ExportResult_ExportAccepted(ExportResult, NamedTuple('ExportAccepted', [('totalBytes', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.ExportResult.ExportAccepted({_dafny.string_of(self.totalBytes)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ExportResult_ExportAccepted) and self.totalBytes == __o.totalBytes
    def __hash__(self) -> int:
        return super().__hash__()

class ExportResult_ExportRefused(ExportResult, NamedTuple('ExportRefused', [('totalBytes', Any)])):
    def __dafnystr__(self) -> str:
        return f'IEBC01C3.ExportResult.ExportRefused({_dafny.string_of(self.totalBytes)})'
    def __eq__(self, __o: object) -> bool:
        return isinstance(__o, ExportResult_ExportRefused) and self.totalBytes == __o.totalBytes
    def __hash__(self) -> int:
        return super().__hash__()

