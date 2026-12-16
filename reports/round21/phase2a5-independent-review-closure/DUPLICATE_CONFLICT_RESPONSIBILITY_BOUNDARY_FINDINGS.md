# Duplicate / Conflict Responsibility Boundary Findings

**Audit**: Round 21 Phase 2A.5 independent review closure. **Read-only.** **Fixed evidence commit**: `d66732f1d4044cd58918d8b93f3c3f4927415a78` (plus planning graph `3505ba5…`).
**Source**: C4 local candidate `verify_r21_c4.py`, 71413 B, sha256 `940d567394b91702dece35ec1b3834a6819afcea2ac4334a746b40d707181854`, 893 lines. **This file has no established GitHub commit ownership**; all line references are to this exact SHA version.

Status vocabulary used: `VERIFIED` = directly read in this audit; `STATICALLY_DERIVED` = consequence of source code; `REPORTED` = prior evidence report; `UNKNOWN` = not established; `NOT_TESTED` = no runtime evidence.

## A. Detector responsibilities (VERIFIED source facts)

| Detector | Scope / key | Output | Source lines |
|---|---|---|---|
| `duplicates` | pre-dedup scan limited to `source_role=='authoritative'` and `source_section=='§51.2'`; key `(operation, field)`; same status → `dups`, different status → `conflicts` | `IR/duplicate` via mk_finding at 731; legacy `('IR/'+op, …)` at 732; `IR['conflicts']` at 724 | 431–439 |
| `ir_dups` | roles in {authoritative, derived, comparison, inherited}; key `(source_section, source_role, operation, field, condkey, inheritance_origin)`; `condkey` = condition_expression only when status CONDITIONAL else `''`; compares each record to the first record of the group | `IR/dup` at 725; legacy `IR/dup` at 734 | 441–451 |
| `ir_conf` | inside the same `ir_dups` loop: same key but different status (or condition mismatch) → append | `IR/conflict` at 726; legacy at 735 | 449–450 |
| `ir_condconf` | only `status=='CONDITIONAL'`; key `(source_section, source_role, operation, field, inheritance_origin)`; collects condition_expression set; reports if >1 distinct | `IR/condconf` at 728; legacy at 737 | 423–430 |
| `dup_report` | token-level `seen` dictionary over each token sequence; returns message list only | string messages returned to `diffs` (legacy output), not a canonical finding | 118–123; calls 742,743,745,746,747,749 |

## B. Semantic differences and unresolved responsibility boundaries

- `duplicates` key is `(operation, field)` (435 lines); `ir_dups` key is the six-part tuple above (445 lines); `ir_dups` also includes `operation` plus `condkey`.
- **CONDITIONAL different expressions**: if two §51.2 authoritative records share field and both status CONDITIONAL but condition_expression differs, `duplicates` can put them in the same (operation,field) group and append a `dups` tuple (since status equal), whereas `ir_dups` uses condkey in its key so it will not group them. `ir_condconf` treats the two different expressions as a condition conflict. **STATICALLY_DERIVED; no runtime incidence recorded (baseline: duplicates=0, ir_dups=0, ir_conf=0, ir_condconf=0).**
- **status conflict responsibility overlap**: `duplicates` appends to `conflicts` when status differs for the same (op,field) among §51.2 authoritative records; `ir_conf` appends for same six-part key with different status. For same-key cases both can emit `IR/conflict` via different lines (724 and 726) — overlapping responsibility. **STATICALLY_DERIVED.**
- **Cross-condition status differences**: `duplicates` keys only (op,field) and therefore can compare across different condition expressions; `ir_conf` requires same condkey and therefore cannot group across them; `ir_condconf` only covers the multi-expression CONDITIONAL set. Whether the cross-condition status difference is fully caught after retirement of duplicates is **OPEN/not proven** (DUP-04).

## C. ir_dups internal boundaries (STATICALLY_DERIVED; not runtime defects)

- **First-record comparison only**: `grp[k]` keeps one record; each later record is compared with it (446–451). With three or more records in one group and mixed statuses, later same-status pairs need not be reported as duplicates. (DUP-05)
- **`source_token` not in key** (445 line): two records differing only in source_token enter the same group and can be reported duplicate; whether this is correct/over-merge is not proven; source_token is carried by records. (DUP-06)
- **IR/dup output omits role/condition_expression/inheritance_origin**: mk_finding call at 725 passes section, operation, field, expected, actual, token; mk_finding signature defaults role=None, cond=None, origin=None. The internal grouping key is richer than the emitted JSON. (DUP-07)
- These are static source findings or open risks; no claim of an observed runtime defect is made and no new fixture was run.

## D. S007–S012 static path possibilities (REPORTED trace; not actual trigger counts)

| Site | existing path (static) |
|---|---|
| S007 | IR/duplicate + IR/dup + legacy |
| S008 | IR/duplicate + IR/dup + legacy |
| S009 | IR/dup + legacy |
| S010 | IR/dup + legacy |
| S011 | IR/dup + legacy |
| S012 | IR/duplicate + IR/dup + legacy |

These are **static path possibilities only**, not actual trigger counts or runtime test results. The trace is `reports/round21/phase2a4-stage-r-evidence/T03_DUPLICATE_SITE_TRACE.json` @237c (5633 B, sha c6418b4a…). Baseline IR has duplicates=ir_dups=ir_conf=ir_condconf=0 (633 records; exit 0); then no actual duplicates were observed. Per-site runtime behavior remains **NOT_TESTED**/UNKNOWN.

## E. Line-number corrections and C4 anchor

- **`expand()` actual call = line 299** (both intent and onlysig: line 299 `intent_cell=expand(...); onlysig_cell=expand(...)`); line 300 is the status loop and 301 the token loop. Do not continue to cite 300/301 for S007/S008 calls. Evidence: code lines 139–146, 298–304; prior T03-01/t03-02 notes that said 300/301 are corrected here.
- **C4 provenance**: 71413 B, SHA-256 `940d567394b91702dece35ec1b3834a6819afcea2ac4334a746b40d707181854`, 893 lines; it is a **local candidate snapshot** only. No `verify_r21_c4.py` (or other C3/C4 file) appears in the GitHub tree at `3505…` or `d667…`; **no GitHub commit ownership is established**. Do not claim one. Line references are valid only for this SHA version.
- **Related**: T03-02 evidence reported old S007/S008 expand line 300/301; that is an off-by-one citation defect, not a change of finding.
