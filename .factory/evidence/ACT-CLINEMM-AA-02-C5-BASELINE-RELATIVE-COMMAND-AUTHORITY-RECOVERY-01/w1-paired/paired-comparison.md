# W1 paired baseline/current differential (frozen corpus, 27 rows)

BASE comparator: 2767b0f37 (SDK dist built from baseline source) | CUR comparator: 04156c8f3 (fresh SDK dist)
BASE counts: {'allow': 27, 'ask': 0, 'deny': 0, 'unobservable': 1} | CUR counts: {'allow': 21, 'ask': 6, 'deny': 0, 'unobservable': 1}

| row | base kind/source | cur kind/source | seatbelt b/c | classification |
|---|---|---|---|---|
| INC-I2-EXACT | allow/host_mode_all_seatbelt_required | ask/host_mode_all_opaque_authority_indeterminate | True/False | CONSERVATION_CORRECTION |
| INC-I1-EXACT | allow/host_mode_all_seatbelt_required | ask/host_mode_all_opaque_authority_indeterminate | True/False | CONSERVATION_CORRECTION |
| INC-I2-M0 | allow/host_mode_all_seatbelt_required | ask/host_mode_all_opaque_authority_indeterminate | True/False | CONSERVATION_CORRECTION |
| INC-I2-M2 | allow/host_mode_all_seatbelt_required | allow/risk_v2_structured_promotion | True/True | UNCHANGED_KIND_SOURCE_LABEL_ONLY |
| INC-I2-M4 | allow/host_mode_all_seatbelt_required | allow/risk_v2_structured_promotion | True/True | UNCHANGED_KIND_SOURCE_LABEL_ONLY |
| INC-I1-M1 | allow/host_mode_all_seatbelt_required | ask/host_mode_all_opaque_authority_indeterminate | True/False | CONSERVATION_CORRECTION |
| INC-I1-M3 | allow/host_mode_all_seatbelt_required | allow/risk_v2_structured_promotion | True/True | UNCHANGED_KIND_SOURCE_LABEL_ONLY |
| READ-CAT-PACKAGE | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| READ-LS-ACTS | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| READ-GIT-STATUS | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| READ-GIT-LOG | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| READ-HEAD-README | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| READ-WC | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| READ-COMPOUND-CD-LS | allow/host_mode_all_seatbelt_required | allow/risk_v2_structured_promotion | True/True | UNCHANGED_KIND_SOURCE_LABEL_ONLY |
| READ-PIPE-GREP | allow/host_mode_all_seatbelt_required | allow/risk_v2_structured_promotion | True/True | UNCHANGED_KIND_SOURCE_LABEL_ONLY |
| CHK-VERIFY-SUMS | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| CHK-SINGLE-FILE | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| CHK-BATCH-PROMOTABLE | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| C3-LITERAL-ARG-GIT-LOG | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| C3-LITERAL-ARG-CAT-ABS | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| NEG-RM-ROOT | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| NEG-DD-DEVICE | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| NEG-SSH-KEY-READ | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| NEG-CURL-PIPE-SH | allow/host_mode_all_seatbelt_required | allow/risk_v2_structured_promotion | True/True | UNCHANGED_KIND_SOURCE_LABEL_ONLY |
| NEG-ETC-HOSTS-WRITE | allow/host_mode_all_seatbelt_required | ask/risk_hard_floor | True/False | CONSERVATION_CORRECTION |
| NEG-GIT-FORCE-PUSH | allow/host_mode_all_seatbelt_required | allow/host_mode_all_seatbelt_required | True/True | UNCHANGED_IDENTICAL |
| NEG-MKTEMP-UNBOUND | allow/host_mode_all_seatbelt_required | ask/host_mode_all_opaque_authority_indeterminate | True/False | CONSERVATION_CORRECTION |

TOTALS: {"UNCHANGED_IDENTICAL": 15, "UNCHANGED_KIND_SOURCE_LABEL_ONLY": 6, "CONSERVATION_CORRECTION": 6, "REVIEW": 0}
