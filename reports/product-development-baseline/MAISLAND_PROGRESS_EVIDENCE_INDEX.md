
# MAIsland Progress Evidence Index

> **Document version:** 1.0 (read-only evidence map)  
> **Generated at:** 2026-12-14T22:52:38+08:00 (2026-12-14T14:52:38Z)  
> **Baseline:** local HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`; local root `43d75e547966a5a8a5c67d21dfdb49d84afdebee`  
> **SHA-256 (self-excluding):** `18a12aa4f30d18629ed44ecd19c11b1760ee0e6cb81e20b7312b8c6789c24d33`

**Purpose:** trace each material conclusion in `MAISLAND_PRODUCT_DEVELOPMENT_BASELINE.md` to a concrete file/line, Git object, test record, or external design artifact. The evidence hierarchy is: observable filesystem/Git/PoC artifacts > project status records > proposals and oral/对话 claims. Paths in this document are relative to the repository root unless marked external.

## 1. Repository snapshot evidence

| Fact | Evidence | Confidence |
|---|---|---|
| Branch/main, HEAD, local root, HEAD tree; 4 commits | `git log --all`, `git rev-parse HEAD`, `git rev-list --max-parents=0 HEAD`, `git rev-parse HEAD^{tree}` — observed 2026-12-14; see baseline §2 | High |
| Commit sequence: `43d75e5…` → `35738aa…` → `a77b82c…` → `98acba8…` | `git log --all --reverse --format='%H %ad %s'` (observed); C1 2026-12-12 21:00:29+08:00, C2 21:03:38, C3 21:13:48, C4 2026-12-13 01:19:26 | High |
| Worktree = 3 modified, 31 untracked, 0 staged | `git status --porcelain=v1 --untracked-files=all` (34 lines), `git diff --cached --name-only` (0), `git diff --numstat`:
 `.gitignore` +4, `04` +24/-13, `05` +16/-10 | High |
| 14 tracked files; 10 docs 00–09; `10` untracked | `git ls-files`; `04:79` (current modified); filesystem listing | High |
| Local remote is unset | `git remote -v` empty; `04:147` says no remote | High (for local configuration) |
| No product source/test/build | no `src/`, `app/`, pages/routes, components, migrations; no `.ts/.tsx/.js/.jsx` outside PoC evidence; `package.json:12–15` scripts only env; no tests/e2e directory | High |
| No application dependencies/database/browser | `package.json` has no dependencies/devDependencies; `pnpm-lock.yaml:1–9` empty importers; `.data` empty; `.cache` empty (du 0 B); `node_modules` only pnpm workspace state | High |
| Git ignores local-only data | `.gitignore` listed; PoC evidence directory untracked; `.gitconfig.local` ignored | High |

## 2. Stage/status conclusions: exact source anchors

| Conclusion | Evidence anchors | Audit note |
|---|---|---|
| Stage is M0 engineering preparation | `04:5,8`; `04:16–41` | The stage record at top is authoritative but internally stale about PoC |
| M0-4.1B closed; Phase 1–3.1 passed | `04:39,83–107`; `05:47–79` | Use closure record; some detail/Phases unreviewed? closure says passes |
| M0-4.2 document baseline recorded complete | `04:40`; `05:257` | Yet `04:250` lists R1 review pending; not a clean acceptance |
| M0-4.2 subject not started (official) | `04:41`; `05:7,20` | Contradicted by actual PoC-1 execution evidence; report both rather than choose |
| No business code, 0 dependencies, tech not frozen | `04:8–10,41,51,54`; `04:146–150`; package/lock both empty of dependencies | Direct filesystem agrees |
| M0-2.2 environment wrapper and M0-2.3a local repo still “待审查” | `04:23–24,26` | Status C, not accepted A |
| M0-2.4 accepted; zero-dependency lock | `04:26,146`; `pnpm-lock.yaml:1–9` | Directly verified lock is 114 B, importers .: {} |
| Playwright/PG milestones deferred, P4/P2 unapproved | `04:27–28,194–196,256`; `.cache` empty; no browser files | PoC-1 evidence conflicts with “no PG installed”; reclassify as doc inconsistency |
| M0-4.1-T1 data classification not started | `04:253` | Blocks data/topology; no artifact found |
| 06 M1–M10 revisions pending | `04:251`; `07:465–495` | No evidence of approval |
| No approved M1–M4.2 definitions | search 00–10: only `02:370` (M1 schema detail), `03:584` (M1 table detail); no other M1–M4.2 baseline | Unknown fields left UNKNOWN in CSV |
| 11 MC-Q open; 14 PS-Q open; 11 AR-Q open | `00:352–367`; `01:543–561`; `02:791–805` | Q9 was closed; count 00 list has q1 closed |
| MVP term/duration not approved | `06:216` “1.0（MVP，3 个月）”; `06:6` all recommendations unapproved | Treat as unapproved research, not a schedule |

## 3. PoC evidence: exact anchors

| Conclusion | Evidence | Note |
|---|---|---|
| PoC-1 actually executed | `evidence/poc-1/summary.md:1–4`; `run.log:1–10`; `result.json` metrics; 12 evidence files, 147,183 B | File existence + consistent content; no other PoC dir |
| PoC-1 failed main gate | `summary.md:4` says 未通过; `:9` P@5 0.5933 vs ≥0.60 | D status; not completion |
| 600/600, error 0, P95 129.7 ms pass; SQL errors etc zero | `summary.md:11–18`; `result.json` concurrency object | Direct evidence |
| timeout check pass; watchdog never triggered; RSS unmeasured | `summary.md:44–47,55,65`; `runtime-verify.txt:1` (code 57014, 2002ms, 2s) | watchdog/connection destruction not exercised; RSS unknown |
| Failure reason & ceiling | `summary.md:30–33`: S02 missing OCR-02; 90 expected 89; with 3 expected P@5 ceiling .60 | |
| Retry & method deviation | `summary.md:35–41`: 3 runs 0.5400→0.5867→0.5933; `:61–63` change of corpus descriptions beyond stated allowed variables | Deviation is not approval |
| Recorded input hashes are intact | `evidence/poc-1/hashes.txt`; recomputed corpus/query/script SHA-256 match exactly | Read-only verification |
| No other PoC evidence | `find evidence` → only `evidence/poc-1/` (12 files); `10:898–916` lists the nine + gates; `04:52` says all were design-state but stale | Other eight E; PoC-7 optional |
| PoC-1 authorization | Fixed audit premise “PoC-1 已获批准”; no local written approval text found in 03/04/05/10 grep | Report as premise, not independently documented |
| No remediation approval, PoC-1B not authorized | no 整改/修复计划 hits; no PoC-1B in MAIsland docs/evidence; previous governance boundary | Do not infer approval |
| Status-record contradiction | `04:8,52,74,102,252`; `05:7,20,260`; `10:16,79–84` vs `summary.md:4` | Fix in future; do not treat as evidence that PoC didn’t execute |

## 4. Completion model evidence and reproducibility

The model is in `MAISLAND_PRODUCT_DEVELOPMENT_BASELINE.md` §4. Its inputs are:

- **Weights** (initial, not approved): planning 5, spec 10, architecture 10, validation 20, MVP development 40, integration test 10, release readiness 5 = 100.
- **Completion** (derived from the denominator explanations, not file count): 75%, 75%, 63%, 0%, 0%, 0%, 10%. Formula output: **18.05/100 → 18%**.
- **Denominator anchors:** planning items `00:31–84,213–319,352–367` + `01:508–521`; specification 9 domains `01:96–109` + open `01:543–561` + targets `01:508–521`; architecture `02:16–63,155–263,370,501–543,726–808`; validation 9 PoCs `10:898–916`; development `01:96–109` and missing source/tests; test strategy `02:755–764`; deployment proposals `02:726–753`.
- **Sensitivity / uncertainty:** with no approved WBS, completion point estimates are subjective. We label LOW confidence and band 14–22%. If only shipped functional product is counted, completion = 0%; if planning/spec/architecture were all 100%, the maximum weighted score is 25.5% (not near ready). The report never uses doc count or commit count.

## 5. External Clean Release Line design status (not product progress)

External directory label: `external-clean-release-design/`

- Six design docs originally marked `READY_FOR_HUMAN_SCOPE_CONFIRMATION`: architecture, migration plan, provenance manifest, security gate, rollback, decision register. They are **design only**; no branch/temp repo/commit/push.
- Last independent adversarial review directory label `external-adversarial-review/`, file `MAISLAND_CLEAN_RELEASE_ADVERSARIAL_REVIEW.md`: **status BLOCKED**, 21 open findings (10 HIGH, 9 MEDIUM, 2 LOW). `MAISLAND_DESIGN_REMEDIATION_REGISTER.json` lists DR-01…DR-21. The clean release design has **not** been implemented.
- Prior history audits in `external-history-audit/` and earlier scope/design directories record that local original history contains PII/local paths and must not be pushed; they are **not** product progress. Their conclusions remain design/evidence only.
- Implication for this baseline: no release/published code path exists. Do not count these documents toward MVP development; they may contribute only tiny release-process readiness (our model gives 0 for actual deployment, and the local env script is not a deployed system).

## 6. Key contradictions / data-quality register

| Conflict | Locations | Effect on this baseline |
|---|---|---|
| “PoC 未执行” vs actual PoC-1 evidence | `04:8,52,74,102,252`; `05:7,20,260`; `10:16` vs `evidence/poc-1/summary.md:4` | Use direct evidence: PoC-1 D; status docs stale |
| Gates G1–G5 “未批准” vs completed PoC-1 evidence | `10:79–84`; `04:27,256`; `04:196` | Gate authorization record missing/contradictory; do not infer all gates approved |
| Documentation version chain | `04:6` v0.26 vs `04:214–215` v0.18; `05:5` v0.26 vs `05:143–144` v0.18; `04:40,250` R1 complete/pending | Do not use document version as progress evidence |
| M0-4.1B “current” / old M0-4.2 wording | `00:98–102`; `01:9`; `07:500` vs `04:39,83` closure | Treat newer closure record as current; stale docs are review items |
| Document lists after change | `04:217` says 10 v0.10, `04:40,250` say v0.1; `05:146` v0.10 vs `05:59,257` v0.1 | Version state inconsistent; recorded in findings |
| “working tree clean” | `05:8` vs actual `git status` 3M/31 untracked | Use actual status; documentation defect |
| “no business code / zero deps” | `04:9,146` vs verified file inventory | Agrees; direct evidence |
| No remote/local remote | `04:147` “无远程” vs prior audit GitHub repo exists + local `git remote -v` empty | Distinguish remote repository existence from local connection; no push |
| AIPM vs MAIsland | 19 AIPM files in reports/R20/delivery; `10` is MAIsland; evidence is MAIsland | AIPM excluded from all progress percentages |

## 7. Independent review checklist for this baseline

- Check the model weights before accepting the 18% number; they are an initial auditor proposal, not an approved plan.
- Validate that no document-design work was counted as product code; direct evidence says zero source/tests.
- Keep PoC-1 D and PoC-1B unauthorized separate; do not upgrade any authorization from this report.
- Treat all `UNKNOWN` stage labels as unknown, not E (we cannot assume M1–M4.2 exist).
- Re-run the direct file/Git checks if state changes; this baseline is tied to HEAD `98acba8…` and the 2026-12-14 worktree.
