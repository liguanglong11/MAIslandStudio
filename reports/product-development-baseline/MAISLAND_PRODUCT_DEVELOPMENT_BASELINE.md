
# MAIsland 产品研发总进度基线

> **Document version:** 1.0 (initial inventory baseline, not an approved plan)  
> **Generated at:** 2026-12-14T22:52:38+08:00 (2026-12-14T14:52:38Z)  
> **Local baseline:** `main` @ `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`; local root `43d75e547966a5a8a5c67d21dfdb49d84afdebee`  
> **Mode:** STRICT READ-ONLY  
> **SHA-256 (self-excluding):** `8918b127c3af54bd855e7425fe837d378f7aa4cf587e131fb8bcb60771fc4943`

**Basis of this baseline.** I read the MAIsland documents `00`–`10`, `scripts/env.sh`, `package.json`, `pnpm-lock.yaml`, the local Git history/worktree, the complete `evidence/poc-1/` record, the tracked/untracked file inventory, and the latest external Clean Release Line design + adversarial review. The 19 AIPM files and external AIPM material were **not** counted as MAIsland work; AI-DOS was not counted either. No project/Git/GitHub write was performed.

**Evidence authority order used here:** (1) directly observable local artifacts and hashes; (2) local test/evidence files; (3) reviewed project status records; (4) unapproved proposals/research. When the status record contradicts observable evidence, I report the contradiction and use the evidence for the finding, not silently choose the more favourable account.

## 1. The seven direct answers

1. **Current product stage.** MAIsland is still in **M0 engineering preparation**, at the **M0-4.2 boundary**. The M0-4.1B strategy/architecture baseline is closed (`04:39,83–107`), and the **M0-4.2 documentation baseline (Preflight + R1)** is recorded complete (`04:40`). The **M0-4.2 subject — technical architecture decisions, PoC validation and technology-stack freeze — is officially not started** (`04:41,51`). However, PoC-1 was actually executed and failed its primary gate (`evidence/poc-1/summary.md:4`), so the official “no PoC executed” lines are stale. **No M1/MVP implementation has begun.**

2. **Completed vs merely designed.**
   - **Actually present/engineering-executed:** a four-commit local Git repository; environment wrapper script; `.gitignore`; a zero-dependency package skeleton and lockfile; local PoC-1 experiment files with verified hashes; documents (design artifacts). The environment wrapper and Git initialization are still recorded “completed, pending review” (`04:23–24`), not fully accepted.
   - **Design only (not product implementation):** product vision/scope, architecture, decision framework, domain model, 1.0 feature specifications, test strategy, deployment proposal, nine-PoC execution spec, and Clean Release Line design. These do **not** constitute a runnable or tested product.
   - **Executed but failed:** PoC-1 (`D`). **Unstarted:** all other eight PoCs. **Blocked/waiting:** remote setup/authorization, PostgreSQL/browser environment approvals, technology freeze, data-classification matrix. See `MAISLAND_PHASE_COMPLETION_MATRIX.csv`.

3. **Technical validation executed.** Only **PoC-1** has evidence. It was actually run; 600/600 requests succeeded with 0 errors, P95 129.7 ms, but **P@5_macro = 0.5933 < 0.60 → failed**. It measured SQL timeout (57014 at 2002 ms); watchdog was never triggered, RSS was unmeasured. No evidence exists for the other eight PoC items. Full evidence is in `MAISLAND_POC_EVIDENCE_REGISTER.md`.

4. **Runnable/testable/deliverable product functionality.** **No.** There is no `src/`, `app/`, route, UI, domain service, database schema/migration, product test suite, application dependency, build script or start script. `package.json:12–15` exposes only `env:info` and `env:verify`; the only `.mjs` file is the local PoC experiment script under `evidence/poc-1/`. A GitHub remote repository exists as a prior-audit fact, but this is not a delivered product; the local repo has no remote configured and the clean release design is itself blocked.

5. **Distance to MVP.** The candidate MVP is the 1.0 discover-type scope in `01:96–109` (note: the term “MVP” appears in unapproved research at `06:216`, not in an approved MVP charter). No MVP feature is implemented. Before MVP: close M0-4.2 validation/stack freeze → define data/API/UI-level design → implement the 1.0 capability domains → integration/E2E/data-quality tests → staging/production deployment and compliance gates. See `MAISLAND_MVP_REMAINING_WORK.md`. **No schedule can be estimated from the current evidence**: no approved WBS, team capacity/velocity or legal/cloud dates exist.

6. **Overall R&D completion.** **≈18%** by the initial weighted model in §4 (18.05/100; plausible band 14–22; confidence **low**). This includes the planning/specification/architecture design work. **MVP feature implementation is 0%.** This is an initial estimator, **not** an approved plan or a historical measurement.

7. **Next stage and dependencies.** Immediate dependencies are: resolve the status/wiki contradictions; confirm required PoC gates and run the outstanding PoCs; complete and approve the technology-stack decision (D-150); resolve the measurable MVP acceptance criteria/product questions; complete data classification; and fund/authorize the environment and cloud dependencies. The critical path is shown in the MVP plan.

## 2. Formal state snapshot and stage classification

**Git snapshot (read-only):** branch `main`, HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`, **4 commits**, local root `43d75e547966a5a8a5c67d21dfdb49d84afdebee`, HEAD tree `52d057a51cf25c8d3d52576ef3d238f38f646c57`. Worktree: **3 tracked modified** (`.gitignore`, `04`, `05`), **31 untracked paths**, 0 staged. The 4 commits in order: `43d75e5` → `35738aa` → `a77b82c` → `98acba8`. HEAD tracks 14 files (`.gitignore`, 00–09, `package.json`, `pnpm-lock.yaml`, `scripts/env.sh`); the worktree additionally has the untracked `10` and PoC evidence.

**Status vocabulary (mandatory):**
- **A** 已完成且有验收证据
- **B** 已完成设计，但尚未实现
- **C** 已实现，但尚未验收
- **D** 已执行，但未通过
- **E** 尚未开始
- **F** 被阻塞或等待授权
- **UNKNOWN** 证据不足/阶段未定义 (used only where the formal definition is missing)

**Important qualification:** `04_DEVELOPMENT_STATUS.md:8,52,74,102,252` and `05_HANDOFF.md:7,20,260` still say “PoC 未执行”. That is contradicted by `evidence/poc-1/summary.md:1–4` and `result.json`; the status documents were written before/without reconciling the result. `10_POC_EXECUTION_SPEC.md:16` says all nine “未执行（截至本文 v0.1）”, while its current version is v0.10 (line 5) and line 79–84 still lists G1–G5 unapproved. These are **status inconsistencies to fix**, not evidence that PoC-1 did not occur.

### M0 stage state (summary from the empirical record; full detail in the CSV)

| Stage | State | Evidence / qualification |
|---|---|---|
| M0-1 environment survey | **A** (acceptance record only; source report was in conversation, not retained) | `04:20` |
| M0-2 engineering plan | **B** (plan exists; no separately retained acceptance artifact) | `04:21` |
| M0-2.1 decision record | **A** | `04:22`; 03/04/05 present |
| M0-2.2 workspace environment wrapper | **C** (implementation exists, pending review) | `04:23`; `scripts/env.sh:1–170`; package/lock; no app dependencies |
| M0-2.3a local Git initialization/first commit | **C** (pending review) | `04:24`; 4 commits present |
| M0-2.3b remote access/first push | **F** | `04:25`; `git remote -v` empty; no push |
| M0-2.4 dependency install/reproducibility | **A** | `04:26,146`; zero-dependency lock |
| M0-2.5 PG/`pg_trgm` | **F** (deferred; P4 not approved; PoC-1 used PG but milestone not closed) | `04:27,196,256`; conflict noted |
| M0-2.6 Playwright | **F** (P2 unapproved; no browser files) | `04:28`; `.cache` empty |
| M0-2.7 one-click acceptance; M0-2.8 acceptance report | **E** | `04:29–30` |
| M0-3 product & architecture design | **B** (design pending second review; no implementation) | `04:31`; 00/01/02 exist |
| M0-4.1 technology research/comparison | **A** (research complete, conditional pass; not a stack freeze) | `04:32`; 06/07/08 |
| M0-4.1B double-route review and baseline closure | **A** (Phase 1–3.1 passed then closed) | `04:33–39,83–107` |
| M0-4.2 Preflight + R1 documentation baseline | **B** (document record says completed, but `04:250` still lists R1 review pending; review closure not evidenced) | `04:40,250`; `10:1–20` |
| **M0-4.2 PoC-1** | **D — executed and failed** | `evidence/poc-1/summary.md:4`; see PoC register |
| **M0-4.2 PoC-2, 2B, 3, 4, 5, 6, 7, 8** | **E** (no execution artifact; PoC-7 optional) | `10:683–897`; only `evidence/poc-1/` exists |
| M0-4.2 technical decisions / stack freeze (`D-150`) | **F** | `04:8,41,51,54,254`; stack not frozen |
| M0-4.1-T1 data classification matrix | **E** | `04:253` |
| 06 review M1–M10 | **F** | `04:251`, `07:465–495` |

### What does “M0–M4.2” mean in the repository?

**Only M0 is formally defined.** `00:96–102` defines the M0-4.1 / M0-4.1B / M0-4.2 sequence; `04:20–41` enumerates M0 sub-milestones. **M1 appears only as an incidental reference** (“SQL, indexes and field-level design done in M1”: `02:370`; D-208 “M1 细化表结构”: `03:584`). **No approved definition, scope, entry/exit criteria or deliverable baseline exists for M1, M2, M3, M4 or M4.2** in the MAIsland files. I therefore mark them **UNKNOWN** in the matrix and do not fabricate milestone percentages for them. The seven-dimension model in §4 is the auditor's initial substitute, not an historical WBS.

## 3. What actually exists (verified inventory)

| Area | Evidence from filesystem / Git | Conclusion |
|---|---|---|
| Docs/design | 00–10: product, architecture, decisions, status, research, archive, PoC spec (plus intentional reference to 06–09 history-only) | Design baseline exists; not product |
| Application code | No `src/`, `app/`, pages, routes, domain services, components; no `.ts/.tsx/.js/.jsx` except `evidence/poc-1/run.mjs` | **No runnable product** |
| Dependencies | `package.json:12–15` scripts only env helpers; no `dependencies`/`devDependencies`; `pnpm-lock.yaml:1–9` has empty `importers` | **0 app dependencies** |
| Database | No migrations/schema folder, no database instance for product; `.data` is empty | **No product DB** |
| Tests | No tests/e2e/spec files; `02:755–764` is a proposed test strategy only; the only test-like script is PoC-1 local evidence | **0 product tests** |
| Run/build entry | No build/start script; no HTTP server; package exposes only `env:info`, `env:verify` | **No app run/test/deliverable path** |
| Local env | `scripts/env.sh` 10,172 B; `.gitignore`; package manifest; zero-dep lock | Some local engineering preparedness; not deployment |
| Git | 4 commits, local only; 14 tracked files at HEAD; dirty 04/05 and untracked 10/evidence | History exists. GitHub remote per prior audit; local remote unset |
| PoC | exactly `evidence/poc-1/` (12 files, 147,183 B) present; 30 queries, 300 corpus docs | PoC-1 executed; no other PoC evidence |
| Clean Release design | Six design docs (READY_FOR_HUMAN_SCOPE_CONFIRMATION), then adversarial review (BLOCKED, 21 findings, 10 HIGH) | Not implemented; no branch/temp repo/push; release path blocked |

## 4. Initial progress model (explicitly a new, unapproved estimator)

**This is a model I am introducing now, not a historically approved WBS or schedule.** It is a *program-to-MVP* weighted index, not a count of files or commits. Weights reflect the effort/importance of reaching a usable 1.0 product after the present M0 boundary:

| Dimension | Weight | Completion | Weighted contribution | Denominator (what 100% means) | Completed / missing and evidence |
|---|---:|---:|---:|---|---|
| 产品规划完成度 | 5% | **75%** | 3.75 | 4 planning packages: vision/brand/position; roadmap & engine model; business/trust model; measurable goals & decision closure | Vision/strategy/business documented (`00:31–84,213–319`); success targets (01:508–521) and 11 MC-Q still open (`00:356–367`) → last package not complete. Uncertain `±10pp` |
| 产品需求与规格完成度 | 10% | **75%** | 7.50 | 12 = 9 1.0 capability domains + numeric acceptance targets + resolved product-question set + approved MVP/DoD | 9 capability domains specified (`01:96–109`); 14 PS-Q open after Q9 (`01:543–561`), targets “待确认” (`01:508–521`), no formal DoD → 9/12. Uncertain `±10pp` |
| 技术架构完成度 | 10% | **63%** | 6.30 | 8 architecture packets: principles/layers; module map; data model; capability/security; AI architecture; testing; deployment/ops; frozen stack/detailed schema | 5 packets at proposal level (`02:16–63,155–263,501–543,726–808`); stack unfrozen (`02:6–9`; `04:41`), detailed schema/API deferred (`02:370`), 11 AR-Q open (`02:795–805`) → ~5/8. Uncertain `±10pp` |
| 核心技术验证完成度 | 20% | **0% passed** (1/9 attempted = 11.1% coverage, not completion) | 0 | The 9 PoC outcomes defined in `10:898–916`, with main gates required to pass | **0 pass**: PoC-1 D (P@5 0.5933<0.60); 8 no execution evidence. See `MAISLAND_POC_EVIDENCE_REGISTER.md`. Uncertainty low |
| MVP 功能开发完成度 | 40% | **0%** | 0 | 9 capability domains in the 1.0 scope (`01:96–109`); MVP/M1–M4 scope not formally approved | 0 implemented: no source/routes/services/migrations/product dependencies/tests. Evidence: file inventory, `package.json:12–15`, `04:9` |
| 集成测试完成度 | 10% | **0%** | 0 | 5 test layers in `02:755–764` (unit, integration, E2E, data quality, recommendation regression) plus integrated acceptance | No tests/e2e files; only proposed strategy; PoC-1 script is not a product integration test. Uncertainty low |
| 部署与发布准备完成度 | 5% | **10%** | 0.50 | 10 readiness areas: local reproducible env, dependency lock, CI/build, staging, prod/ICP/hosting, observability, backup, provenance/security gate, deployment runbook, go-live acceptance | Only local env/lock present; no CI, staging, production, monitoring, backups, cloud/ICP, clean release execution; no product deploy artifact. Uncertainty `±5pp` |
| **合计** | **100%** | **≈18.05 / 100 → 18%** | **18.05** | — | **Initial estimator; confidence LOW; plausible band 14–22%** |

- **Formula:** `Σ (dimension weight × completion) / 100 = (5×.75)+(10×.75)+(10×.63)+(20×0)+(40×0)+(10×0)+(5×.10) = 18.05`.
- **Why this weighting:** MVP feature implementation carries 40 because it is the product; validation 20 because all architecture choices remain gated; planning/spec/architecture total only 25; tests 10; release 5. If MVP code/acceptance were weighted lower, the "paper progress" percentage would rise artificially—this model deliberately does not.
- **Uncertainty / credibility:** **LOW confidence**. There is no approved WBS, no baseline of team capacity, no final MVP scope, and status records conflict with the PoC evidence. Varying the three design dimensions by ±10pp shifts the total by only ±2.5pp; the bigger uncertainty is whether the unvalidated MVP scope itself is final. **The 18% is a program-coverage estimate, not a schedule, not a measure of shipped features.** If only already-runnable product functionality is considered, that number is **0%**.
- **No document/commit count was used.** Weighting is by the effort to reach the 1.0 outcome, with credits only for the specific evidence/acceptance described.

## 5. True completion vs absence

**Completed/usable evidence (A-level work at the program level):** local repository baseline; M0-4.1 research; M0-4.1B closure; M0-2.4 zero-dependency reproducibility; the reviewed design documents. `M0-2.2`/`M0-2.3a` are implemented but still pending review (C). **PoC-1 is D, not completion.** The Clean Release Line has a design but is **BLOCKED** by the latest independent adversarial review (21 open findings: 10 HIGH/9 MEDIUM/2 LOW), and no branch/temp repo/commit/push exists.

**Not completed:** all 9 core validation pass states; all MVP functionality; all application tests; all deployment/monitoring/production prerequisites; all required technology decisions; MVP acceptance target/DoD; M1–M4.2 definition; remote integration/clean release. 

**No product exists to test**; “testable” is limited to the local environment wrapper and one PoC experiment. In particular, `06:216`'s “1.0 (MVP, 3 months)” is a research recommendation, not an approved schedule or delivery. Do not report a date until a plan is approved.

## 6. Most important three blockers

1. **Core technical validation / stack freeze is not done.** PoC-1 failed the main P@5 gate; eight other PoC items have no execution evidence; gates G1–G5 remain “未批准” (`10:79–84`); technology stack/vendor not frozen (`04:41,51`). This blocks M0-4.2 closure and any defensible M1 technical design/implementation.
2. **No executable product baseline and no approved MVP acceptance standard.** Source, app dependencies, migrations, tests, build/start path are absent; 1.0 scope is documented but 14 product questions remain open and success targets are “待确认” (`01:508–521,543–561`). This blocks meaningful feature development and test planning.
3. **Compliance/operations prerequisites and data-classification gates are open.** M0-4.1-T1 data classification has not started (`04:253`), production deployment is marked unavailable (`04:185`) and cloud/vendor/account/budget approvals are pending (`04:197–199`; `02:795–805`). Without data residency decisions and production resources, the deployment target and data model cannot be frozen. (Separately, the GitHub clean-release path is **BLOCKED**; this blocks safe publication, not yet product functionality.)

## 7. Readiness conclusions

| Conclusion | Result |
|---|---|
| Current product stage | **M0 engineering preparation; M0-4.2 documentation baseline only; M0-4.2 subject not officially started but PoC-1 executed** |
| Overall R&D completion | **≈18% (initial model, LOW confidence, plausible 14–22%)**; **MVP feature implementation = 0%** |
| Truly completed | local repo and env wrapper; zero-dependency lock; research/design baselines; PoC-1 attempt with failed gate evidence |
| Not complete | all MVP code; all app tests; core validation; stack freeze; 8 PoCs; deploy/compliance; M1–M4.2 definition |
| Next phases | M0-4.2 validation/stack freeze → M1 detailed design → M2 implementation → M3 integration/E2E acceptance → M4 staging/production/launch (proposed because M1–M4.2 have no repository definition) |
| Most important blockers | (1) PoC/stack validation; (2) no executable product baseline + no approved MVP DoD; (3) data classification/production/compliance prerequisites |

**Confidence summary:** the existence/absence facts are **high confidence** (filesystem/Git/evidence verified); the few percentages for planning/specification/architecture are **low-confidence estimates**, not approved schedule measurements. All unknowns remain `UNKNOWN` in the matrix and are not guessed.
