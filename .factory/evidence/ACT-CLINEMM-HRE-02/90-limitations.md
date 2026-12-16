# 90 - Limitations (HRE-02 + A1)

- **Feature attribution is vocabulary-first.** Path-level symbol attribution over historical trees
  was not computed; the `SOURCE_PATH` basis is used only as a fallback and `DOMAIN_FALLBACK`
  assigns 605 commits to F13 by domain, which inflates F13.
- **Attribution witness is a RULE-BASED BOUNDED SCREEN** (48 records, 18 confirmed / 9
  contradicted / 28 ambiguous), not a human audit and not a statistical accuracy estimate.
- **F14 is under-counted (2 commits).** Dogfood infrastructure work is largely absorbed by F13/F03.
  This is disclosed rather than patched beyond the one permitted correction (C1).
- **Two predecessor acceleration figures (41%, 13%) are NOT reproducible** from the committed
  datasets; the exact EPOCH rates 39.717/39.857/13.600 are the likely origin (INFERRED).
- **Live activation is unobserved.** Every capability is `LIVE_UNOBSERVED`; no dogfood launch was
  performed as part of this reconnaissance.
- **Epoch heatmap uses UTC date prefixes** from `author_timestamp`, while HRE-01 used the local
  author day; boundary commits may shift by one day.
- **Protected stashes and worktrees were inventoried, not inspected.**
- **No economics.** Tokens, cost, requests and provider identity per outcome remain unmeasurable.
