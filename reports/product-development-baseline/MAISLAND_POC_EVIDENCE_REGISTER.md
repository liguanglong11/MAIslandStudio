
# MAIsland PoC Evidence Register

> **Document version:** 1.0 (read-only evidence inventory)  
> **Generated at:** 2026-12-14T22:52:38+08:00 (2026-12-14T14:52:38Z)  
> **Baseline:** local HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`; local root `43d75e547966a5a8a5c67d21dfdb49d84afdebee`  
> **SHA-256 (self-excluding):** `4a789f88cc2616a78653bab03ce282f82cd0a81d6bf9bebab5b264344c54005a`

**Scope:** MAIsland-only evidence. No AIPM/AI-DOS result is used as MAIsland progress. No PoC was executed in this review.

## 1. Bottom line

- **PoC-1 was actually executed and failed its primary gate:** P@5_macro **0.5933 < 0.60** (600/600 requests success; P95 129.7 ms; error_rate 0). It is status **D 已执行，但未通过**, not “未执行”.
- **Eight other specified PoCs have no execution evidence** (all **E 尚未开始**): PoC-2, 2B, 3, 4, 5, 6, 7 (optional) and 8. The evidence directory contains only `evidence/poc-1/`.
- **No follow-up remediation authorization** was found. **PoC-1B was not authorized.** The fixed PoC-1 execution premise must not be extended to PoC-1B.
- Current status documents are stale/contradictory on PoC status: `04:8,52,74,102,252`, `05:7,20,260`, and `10:16` say “not executed”; `10:79–84` still lists gates G1–G5 “未批准” despite the PoC-1 evidence. This is a **documentation-consistency defect**, not a reason to erase the evidence.

## 2. PoC-1 execution record

### 2.1 What was run

`evidence/poc-1/summary.md:1–4` is the execution summary (“PoC-1 执行摘要（中文检索召回）”, conclusion “PoC-1 未通过”). Its supporting files exist (12 files, 147,183 B total): `corpus.json`, `queries.json`, `run.mjs`, `params.json`, `result.json`, `per-query.csv`, `per-request.csv`, `run.log`, `runtime-verify.txt`, `env.txt`, `hashes.txt`, `summary.md`. The log shows initdb → pg start → db creation → corpus/indexes → evaluation → warmup → concurrency → evidence written → pool ended → pg stopped (`run.log:1–10`). File mtimes are 2026-12-13 ~03:10–03:11 +08.

`evidence/poc-1/hashes.txt` records:
- corpus `082d83c727fb3a5a27dbe40c2702314e3f6f66f8cb8a46fe8f764186ab6ff217` — **recomputed and matches**;
- queries `976ba797121adcae0d50b9582779f8c4162b259320b1a13eaa3f0ba5d609f041` — matches;
- script `b2555d520d9534df6acb4f109c811d3d6fa241732119ce1fb2f31b5dd0a9b014` — matches.

Inputs: `queries.json` 30 entries; `corpus.json` 300 entries. `params.json`: TOTAL=600, BATCHES=12, BATCH_SIZE=50, WARMUP=60, K=60, CAND=50, TRGM_T=0.45, STMT_TIMEOUT=2000, WD=2500, SETTLE=1000, seed=20261213; `PORT` is local-only. Environment (brief): Node v24.21.0, pg 8.23.1, pg-protocol 1.16.1, embedded-postgres 18.7.0-beta.19, PostgreSQL 18.7, [local host OS/architecture/memory details removed from sanitized copy] (`summary.md:58–59`).

### 2.2 Test results vs gates

| Check | Gate | Observed | Result |
|---|---:|---:|---|
| **P@5_macro (OR main path)** | **≥ 0.60** | **0.5933** | ❌ **FAIL** |
| R@5_macro | report only | 0.9889 | — reported |
| P95 | < 500 ms | 129.7 ms | ✅ PASS |
| error_rate | ≤ 1% | 0 | ✅ PASS |
| successful requests | 600 / 600 | 600 / 600 | ✅ PASS |
| sql_error / conn_error / timeout | 0 / 0 / 0 | 0 / 0 / 0 | ✅ PASS |
| systematic errors | none | none | ✅ PASS |
| leaked | 0 | 0 | ✅ PASS |
| watchdog trigger | (run it) | 0; **never triggered — not exercised** | **NOT VERIFIED** |
| statement_timeout check | 2 s; SQLSTATE 57014 | 2002 ms, code 57014 | ✅ PASS (`runtime-verify.txt:1`) |
| connection destruction | timeout/leak path | no timeout/leak occurred | **NOT EXERCISED** |
| PostgreSQL RSS | resource observation | unavailable (ps/top prohibited) | **UNKNOWN** |

Evidence: `summary.md:6–18,43–47,58–59`; `result.json` metrics/concurrency; `runtime-verify.txt`.

### 2.3 Failure cause, retry and deviations

- **Failure cause:** only one S02 hit missing: expected OCR-01/02/03 but Top5 lacked **OCR-02**; its description focused on “表格识别” rather than “扫描/纸质/文件”, so PDF/ASR near-matches pushed it out (`summary.md:30–33`). With exactly 3 expected/query, the P@5 ceiling is 0.60, so one missing hit makes the gate fail.
- **Retry record:** 3 runs with scores 0.5400 → 0.5867 → 0.5933; retry limit 2 was consumed (`summary.md:35–41`). Still below 0.60.
- **Disclosed method deviation:** the two retry adjustments were corpus descriptions, not the “index parameters / tokenization details / RRF constants” allowed by the spec (`summary.md:61–63`). This is a process deviation to assess; it is **not** remediation authorization.
- **Other quality caveat:** watchdog was not exercised; RSS was not measured; connection destruction path was not exercised (`summary.md:44–47,55,65`). Do not treat those as passed.

## 3. All nine PoCs — execution status

The nine-PoC list and acceptance scope are in `10_POC_EXECUTION_SPEC.md:898–916`. Only PoC-1 has any local evidence.

| PoC | Scope (short) | Status | Evidence / gate |
|---|---|---|---|
| **1** | 中文搜索召回：Bigram OR + Trigram/RRF；P@5/P95/error | **D — executed, failed** | `summary.md:1–18`; P@5 0.5933 < 0.60 |
| **2** | 模块边界与单库事务 | **E — no execution evidence** | spec `10:683–705`; G1+G2 |
| **2B** | Drizzle vs Prisma 8-table model; both must score independently ≥75 & correctness ≥20/25 | **E — no execution evidence** | spec `10:707–739`; G1+G2 |
| **3** | Provider Gateway routing/degrade/cost | **E — no execution evidence** | spec `10:741–763`; G3/API budget not approved |
| **4** | Attribution idempotency | **E — no execution evidence** | spec `10:765–787`; G1+G2 |
| **5** | Ledger immutability/concurrency/authority | **E — no execution evidence** | spec `10:789–811`; G1+G2 |
| **6** | Deployment latency/recovery | **E — no execution evidence** | spec `10:813–835`; G4 cloud not approved |
| **7** | Collection compliance sandbox — **optional** | **E — no execution evidence** | spec `10:837–859`; G5 |
| **8** | Task reliability (8/8, no partial pass) | **E — no execution evidence** | spec `10:861–897`; G1+G2 |

**Search fact:** `evidence/` contains only `poc-1/`; no other PoC evidence directory exists. No alternative `evidence/poc-*` result file was found. Thus all eight no-evidence rows are **E**, not an accident of naming.

**Gate conflict:** `10_POC_EXECUTION_SPEC.md:79–84` still says G0-b/G1/G2/G3/G4/G5 are “未批准” and `10:16` says all nine unexecuted. This conflicts with the existence of completed PoC-1 evidence. The `04` “P4 未批准” lines (`04:27,196,256`) likewise conflict with an executed PG-based PoC. Record these as status reconciliation items, not as proof of gate approval.

## 4. Authorization boundaries (do not infer)

| Item | Finding | Evidence / limitation |
|---|---|---|
| PoC-1 execution | **Yes — per the fixed audit premise** (“PoC-1 已获批准”) | **No written approval record is retained in the MAIsland repo documents**; no PoC-1 approval text appears in `03`/`04`/`05`/`10`. The premise is not independently sourced here. |
| PoC-1 remediation / re-test | **No evidence of approval** | grep for 整改/修复计划 in `03/04/05/10/evidence` returned none; `04:246–252` lists next steps as not yet approved. Do not rerun or alter the spec on this baseline. |
| **PoC-1B** | **NOT AUTHORIZED** | No `PoC-1B` appears in MAIsland documents/evidence (search: none). The standing authorization boundary says PoC-1 execution approval is not PoC-1B authorization. AIPM governance material is outside this MAIsland inventory and is not used as progress evidence. |
| Other PoCs | **Not captured as authorized/completed** | `10:79–84` gates remain “未批准”; no execution evidence; cannot infer approval from PoC-1. |
| PoC-1 outcome extrapolation | **Not permitted** | One failed PoC cannot justify selecting or rejecting the full technology stack; technology remains unfrozen (`04:41,51,254`). |

## 5. Evidence gaps / follow-up (not executed)

- Retain `evidence/poc-1/` locally; it is not committed (git status shows `?? evidence/`) and must not be copied to public release.
- If remediation is approved, record a new authorization, change log and rerun evidence; do not overwrite the existing failed result.
- Clarify the `04`/`05`/`10` statements about “PoC 未执行” and gate status with a dated correction; this register should not be read as granting an authorization.
- Before more PoC execution, resolve missing written authorization evidence and all relevant gate approvals. PoC-1B needs a separate, explicit approval if ever attempted; it is not an automatic next step.

## 6. What PoC-1 does and does not establish

**Establishes:** for the local 300-document/30-query test fixture and this implementation, the search design produced 600 successful requests, zero errors, P95 129.7 ms, and P@5 0.5933 under the OR main path; timeout path worked at 2 s with SQLSTATE 57014; the failure is attributable to one missing synonym match (OCR-02).
**Does not establish:** that the search requirement passed (it did not); that production scale or all query categories pass; that watchdog/connection-destruction paths are robust; that the technology stack can be frozen; or any PoC-1B authorization.
