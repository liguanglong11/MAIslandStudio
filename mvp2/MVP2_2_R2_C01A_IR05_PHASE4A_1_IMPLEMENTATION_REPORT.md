# IR-05 Phase4A-1 Implementation Report

**Status: `PHASE4A_1_IMPLEMENTATION_COMPLETE_PENDING_PHASE4A_2`**

Date: 2026-12-16 (Asia/Shanghai)

This is the Phase4A-1 implementation-stage report only. It does not claim IR-05 closure, OR-01 resolution, Phase4A-2 acceptance, shadow operation or production enablement.

## 1. Baseline and review reference chain

- Remote/audited main baseline: `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fb`.
- Design Freeze-R1: `06dcc25f9021070f3a55071cc60274a8990986d6`; its owning Phase4A-0 baseline: `78769157787c615fa75d574121c1630a62fa812e`.
- Preparation-R3: `282bb4b22341c0b6101163b0fdfc24e977dad6bf`.
- Phase4A-0 baseline report: `78769157787c615fa75d574121c1630a62fa812e` — **this commit contains only the decision documents, not the production source**.
- Audited local source snapshot import: `90d2d6fd1357f624861a254d0b832ab5dc241e08` (parent `787691...`; 197 files, source snapshot only). It exists because a branch based on the document-only audit commit cannot be implemented or tested. It imports the locally audited source; no `.env.local` is present.
- Read-only test database snapshot import: `bf20c32a0b81a5fcb3d1cd0c54d4df32a0856f9e` (parent `90d2d6...`). It adds only `.data/mvp0.sqlite`, whose SHA-256 is the already-audited `b23b8c3c1210c87a17cba53cb5432845b94092207da11df3a40666fbe080beef`; the existing local read-only tests depend on it and it makes the branch reproducible. No `.env.local`, credentials, WAL or mutable temp DB is committed.
- Implementation branch: `review/mvp2-2-r2-c01a-ir05-phase4a-1-implementation`; implementation commit parent is `bf20c32...`. Commit URL and compare URL are supplied in the final delivery message so that this file's own hash can remain stable.
- Migration fixture completion (commit on top of the implementation commit; see final delivery message): adds the seven audited `.data/backups/*.sqlite` read-only pre-migration snapshots (no `-shm`/`-wal`). These are required so the existing migration/merge tests do not skip in a fresh clone; they are test fixtures only and do not alter product behavior.

No change was made to the original working tree; all work was done in the isolated clone. No real model, real/external HTTP endpoint, Shadow, deployment or production enablement was used. The HTTP acceptance test used only an in-process loopback `127.0.0.1:0` listener with a fake provider.

## 2. What was implemented

- **Raw detector** (`ir05-raw-grammar.mjs`, `ir05-raw-signal.mjs`): raw no-reencode signal with the eight frozen undetermined reasons, polarity/spans, uncovered actions, scope coverage, detector failure signal. Span bounds, exact quote slices and grapheme boundaries are checked; any violation is a detector failure, never negative.
- **Hybrid gate** (`ir05-gate.mjs`): all 9 HG rows and 3 DF rows from Design Freeze-R1; server-side hard-state classification; frozen decisions with branding; one-shot dispatcher with raw-U pre-model short circuit / model-needed / detector-failure routes. `gate_invoked` is reported only for decisions where the gate is actually applicable (not for raw-U pre-model clarification).
- **Authoritative evaluator adapter** (`ir05-authoritative-evaluator.mjs`): only this adapter may call `evaluateOperationIntent`; it requires a branded gate-required decision, a valid validated contract, matching original query and evaluator input; returns a branded frozen resolution envelope. This closes the old path where a model `operation_scopes` declaration could itself be evidence authority.
- **Matcher orchestration** (`matcher.mjs`): policy first (default ENFORCE), dispatcher exactly once, raw detector, raw-U pre-model short circuit, server-side hard-state + gate decision, forced IR validation when required, evaluator call, raw-span/scope consistency and scope-bearing evidence grounding. Existing ordinary gate-not-required path remains. Error traces include gate outcome, validation counts, evaluator/evidence counts and candidate counts.
- **Policy and failure response** (`ir05-policy.mjs`, `mvp0/src/app.mjs`, `mvp0/src/server.mjs`): default ENFORCE; only ENFORCE and SAFE_BLOCK are allowed; OFF/LEGACY/unknown is a startup configuration error. SAFE_BLOCK and detector failure use the existing error path with `Ir05SafetyBlockError`, `IR05_SAFE_BLOCK`, HTTP 503 and `RETRYABLE_SAFETY_BLOCK`; no candidate is rendered.
- **Prompt** (`prompt.mjs`): IR obligation is driven by the server-side `operationIntentRequired` flag, never by the model's own `hard_constraints`; the old model-derived conditional text is removed. The qualifying example is retained.
- **Offline diagnostic** (`ir05-diagnostic.mjs`): diagnostic-only report with no authority fields and no evaluator or production import; cannot authorize anything.
- **Regression fixture migration** (tests): existing gate-condition tests were updated to supply valid OperationIntent IR for requests where IR is now mandatory, and stale assertions about the old model-derived gate were updated. No existing test was deleted.

## 3. Changed files and SHA-256 (implementation diff, before this report is added)

| `mvp0/src/app.mjs` | M | 196 | `4cd8ee5d72c995a5e570b04eeb51e8d29fa6cbbbd5c88774abbb874bf9173957` |
| `mvp0/src/server.mjs` | M | 49 | `6dd80ce5d3be43bda881fa60e407f3a6150f556cfee198b2e26519263f8cbcae` |
| `mvp1/src/matcher.mjs` | M | 528 | `cc5eb0d436467cda3c080ab6bb0a2ed8c5652b28ee261f7798ffe82a9b25dd2a` |
| `mvp1/src/output-validator.mjs` | M | 221 | `715c01e405aaca231e5e71d764962a7b8ebae926364b92fd2461e498210bf7e6` |
| `mvp1/src/prompt.mjs` | M | 89 | `02ba6cc67b33b95cced4b633ac3cd8781eca93f01a496c532e7158272542b55c` |
| `mvp1/tests/helpers.mjs` | M | 97 | `787babc5ade02a7e4ea8fba63eeed10023b946824304807a8305a7d5fcf5e4d2` |
| `mvp1/tests/i03-hard-constraints.test.mjs` | M | 212 | `330991e4b546c189867d6090447712257867e1b53a56e51285730abbe158695c` |
| `mvp1/tests/r2c01-operation-scope.test.mjs` | M | 218 | `5dc40797603c746a1cf37f1da333fef62023cb3cd01359fe269bf897db52797b` |
| `mvp1/tests/r2c01a-operation-semantics.test.mjs` | M | 341 | `8edbdf978c580a6dcdd2dbc72b963945944cd5b4915c08f88dba7b5c848c78ad` |
| `mvp1/tests/r2c01a-phase2-r1-contract-fixes.test.mjs` | M | 281 | `ee8dd950e3b18c652a7729e933d44f9bc5ae0351aff2877802478fb49b81d538` |
| `mvp1/tests/r2c01a-r1-operation-intent.test.mjs` | M | 193 | `980a2acaf086ca44794762531f2db300c6e22bd2819ca275816a0b2c93dfbb42` |
| `mvp1/src/ir05-authoritative-evaluator.mjs` | A | 48 | `1d8d317de01f955e0f62b8ab361e622a09d1bf99e3625107ea9c92551fad2d71` |
| `mvp1/src/ir05-diagnostic.mjs` | A | 46 | `273e4f7c9f003460789cca27a59459cfe794f316dd6bb4f193a1a8d07e362800` |
| `mvp1/src/ir05-gate.mjs` | A | 273 | `41367f908fee371f13ce111140e2d49d54635be35c4dfc64fcca87f4f066c6d8` |
| `mvp1/src/ir05-policy.mjs` | A | 52 | `1bd01a990ba6976f25c39fdf49a6faa72c126e766be57eb8fe196a69aedc88b2` |
| `mvp1/src/ir05-raw-grammar.mjs` | A | 95 | `25d5e51d5aaeaffa7336e933f5f5353d933ce00e5f6b0541c1e52c84c12233cb` |
| `mvp1/src/ir05-raw-signal.mjs` | A | 268 | `32d014445069b1a7c087a34c0ff5addb7e0b7606b9a3115d84a03da021ef349a` |
| `mvp1/tests/ir05-diagnostic-isolation.test.mjs` | A | 46 | `63650c76eba5221e24e38fb87ae4a562d9e42b90b5e875d90a0e2857e0680fec` |
| `mvp1/tests/ir05-evidence-scope.test.mjs` | A | 71 | `07d88581aff9c493a12bebc50d6c91700020a3e15e4f102958a0f0fcacbeaca5` |
| `mvp1/tests/ir05-fault-rollback.test.mjs` | A | 206 | `aca4b07f60b92e54818d75c2a33613e478f88f585bb5939e4af9a0cbfaa8310b` |
| `mvp1/tests/ir05-gate-matrix.test.mjs` | A | 103 | `4c980b4b6c075f4104cafe3a0a50a0b7bb34efdccbfe12452d9f95a210358555` |
| `mvp1/tests/ir05-http-e2e.test.mjs` | A | 78 | `4f4cb79552c3b28ab50a6b9c2b587c9275bd90d96903927dec97a665e76c3e04` |
| `mvp1/tests/ir05-raw-signal.test.mjs` | A | 107 | `a316efda05599aed0b4c16c910f62b5c6357702012889b100bf3b11503c176d5` |

This table is the implementation-level diff against `bf20c32...` (23 files: 5 modified production files, 6 new production files, 6 modified test files, 6 new test files). The source snapshot import (`90d2d6...`), the test DB import (`bf20c32...`) and the follow-up migration fixture completion commit are separate baseline-enabling commits and are not counted as implementation edits.

## 4. Tests

Command (Node 24 — system Node 20 lacks `node:sqlite`):

```bash
cd /tmp/maisland-ir05-phase4a1.mLLius
NODE=/Users/wang/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
"$NODE" --test mvp0/tests/*.test.mjs mvp1/tests/*.test.mjs mvp2/tests/*.test.mjs
```

Final result: **tests 233 / pass 233 / fail 0 / cancelled 0 / skipped 0 / todo 0** (duration 1785.03375 ms).
The pre-implementation suite was **202/202 pass**.

Failure history: after the first core replacement, 37 of the existing 202 tests failed because they encoded the old model-derived gate or supplied no OperationIntent for now-mandatory paths. Those fixtures/assertions were updated (not skipped/deleted); intermediate and final runs were re-executed after every change. Final run has zero failures. New test files: `ir05-raw-signal`, `ir05-gate-matrix`, `ir05-diagnostic-isolation`, `ir05-http-e2e`, `ir05-evidence-scope`, `ir05-fault-rollback` (31 new test cases total). A first fresh-clone check after the implementation commit produced 224 pass / 0 fail / 9 skipped because three `.data/backups` pre-migration files used by existing tests were not yet in the snapshot; the follow-up commit adds all seven audited `.sqlite` backups and the fresh clone then returns 233 pass / 0 fail / 0 skipped.

## 5. HG-01..09 coverage

The implementation table is derived from Design Freeze-R1 and a test asserts deep equality with the frozen rows. `decideHybridGate` is exercised for every row; the 24 combinations of seven undetermined reasons × three hard states are asserted fail-closed.

| HG | raw | model hard | decision | gate_invoked | evaluator allowed | candidate_permission |
|---|---|---|---|---|---|---:|
| HG-01 | positive | positive | GATE_REQUIRED | true | true | CONDITIONAL_AFTER_PROTECTED_EVALUATOR_AND_EVIDENCE |
| HG-02 | positive | missing/omission | GATE_REQUIRED_MODEL_OMISSION | true | true | CONDITIONAL_AFTER_PROTECTED_EVALUATOR_AND_EVIDENCE |
| HG-03 | positive | negative_or_conflicting | CLARIFY_CONFLICT | true | false | NONE |
| HG-04 | negative | positive | CLARIFY_CONFLICT | true | false | NONE |
| HG-05 | negative | missing | GATE_NOT_REQUIRED | false | false | ORDINARY_GROUNDING_ELIGIBLE |
| HG-06 | negative | negative_or_conflicting | BLOCK_MODEL_OUTPUT_CONFLICT | false | false | NONE |
| HG-07 | undetermined | positive | CLARIFY_UNDETERMINED | true | false | NONE |
| HG-08 | undetermined | missing | CLARIFY_UNDETERMINED | true | false | NONE |
| HG-09 | undetermined | negative_or_conflicting | CLARIFY_UNDETERMINED | true | false | NONE |

> Decision-name correction (FIX-02): HG-03 and HG-04 are **CLARIFY_CONFLICT** (`USER_CLARIFICATION`, clarification required). HG-06 is **BLOCK_MODEL_OUTPUT_CONFLICT** (`HARD_BLOCK`, clarification not required) and its frozen `gate_invoked` is `false`. The frozen gate table was not changed.

Coverage: `ir05-gate-matrix.test.mjs` (exact table, all-row reachability, 24 U combinations, classifier, branding/immutability, Dispatcher), `ir05-evidence-scope.test.mjs` (HG-01/02 evaluator+evidence and HG-05 ordinary path), `ir05-fault-rollback.test.mjs` (raw-U pre-model and safety block). Sample4 adversarial 1-12 matches raw signal plus gate disposition; S4-R1-13 is covered via the injected detector-failure path.

## 6. DF-01..03 coverage (independent path)

Injected detector failure returns the DETECTOR_FAILURE_FAIL_CLOSED branch for all three model hard states. `matchNeed` calls the model exactly once (`model_called=true`), has dispatcher count 1, evaluator count 0, evidence_checked=false, candidate_count=0, feedback `RETRYABLE_SAFETY_BLOCK`, clarification false, hard_block true, candidate permission NONE, gate_invoked true. The outcome is `Ir05SafetyBlockError` / `IR05_SAFE_BLOCK` (HTTP 503 in the HTTP test) — not a clarification and not a recommendation.

## 7. AP-01..28 mapping (local implementation coverage, not Phase4A-2 acceptance)

| AP | Implementation / local verification | Status |
|---|---|---|
| AP-01 Raw detector taxonomy | raw-signal tests: eight reasons, contract fields, all frozen sample families | COVERED_LOCAL |
| AP-02 Raw detector properties | span exactness, grapheme bounds, determinism, no negative-from-U invariant tests | COVERED_LOCAL |
| AP-03 R3 golden evaluator | existing frozen 91-case evaluator tests still pass | COVERED_LOCAL |
| AP-04 Forced IR | gate-required validation/missing-IR fail closed; old gate-condition tests migrated | COVERED_LOCAL |
| AP-05 Fake-provider full matchNeed | existing + new gate/evidence/HTTP fake-provider flows | COVERED_LOCAL |
| AP-06 Investigation A01-A21/B01-B09 | 30-case raw classification matrix test (see §4) | COVERED_LOCAL_RAW; full model matrix not replayed |
| AP-07 Sample4 adversarial 1-13 | raw + gate 1-12, injected DF for S4-R1-13 | COVERED_LOCAL |
| AP-08 Evidence/scope | required scope per evidence, wrong-scope refusal, no leak, envelope check | COVERED_LOCAL |
| AP-09 HTTP flow | local createRequestHandler loopback HTTP tests | COVERED_LOCAL |
| AP-10 Fault injection | throw → DF; SAFE_BLOCK; error mapping and counters | COVERED_LOCAL |
| AP-11 Prompt/schema | Phase2-R1 prompt assertions updated to server-side operationIntentRequired | COVERED_LOCAL |
| AP-12 SAFE_BLOCK | default ENFORCE, allowed SAFE_BLOCK, invalid modes rejected, 503, no model | COVERED_LOCAL |
| AP-13 Real-model semantic | intentionally not executed; no real model or credentials | NOT_RUN_FORBIDDEN |
| AP-14 Detector false-negative proof | cannot be proven; OR-01 remains OPEN P1 | NOT_PROVEN / OR-01 |
| AP-15 Diagnostic isolation | no authority fields, no production import, no evaluator call | COVERED_LOCAL |
| AP-16 Baseline regression | full 233/233 suite pass; old tests updated only where gate semantics changed | COVERED_LOCAL |
| AP-17 HG-05 ordinary path | dispatcher=1, gate_invoked=false, evaluator=0, evidence still checked | COVERED_LOCAL |
| AP-18 Gate truth table | exactly 9 HG + 3 DF frozen rows; exhaustive 24 U states | COVERED_LOCAL |
| AP-19 Dispatcher | once-only guard, route independence, one invocation per matchNeed | COVERED_LOCAL |
| AP-20 Statistics/independence | trace fields asserted: gate/model/evaluator/evidence/candidate counters | COVERED_LOCAL |
| AP-21 HG-05 not eligible for IR gate | HG-05 case asserts evaluator not called; gate field false | COVERED_LOCAL |
| AP-22 HG-01/02 forced IR and evaluator | new evidence-scope flow + frozen gate rows | COVERED_LOCAL |
| AP-23 HG-03/04/06/07/08/09 no candidate | frozen row/candidate permission assertions; U short circuit | COVERED_LOCAL |
| AP-24 Raw-U pre-model | provider counter 0, no evaluator/evidence, gate_invoked null | COVERED_LOCAL |
| AP-25 Raw-U is not a gate row | gate_decision CLARIFY_UNDETERMINED, no gate_invoked, explanation only | COVERED_LOCAL |
| AP-26 HG-07..09 defensive | full 24-combination fail-closed gate tests | COVERED_LOCAL |
| AP-27 SAFE_BLOCK/false pass prevention | safe-block policy + HTTP 503 + normal evidence gating tests | COVERED_LOCAL |
| AP-28 DF independent fail-closed | DF-01..03 injected throw tests; model called once, then retryable block | COVERED_LOCAL |

"No real model" is an explicit constraint, so AP-13 is not a pass and no claim of semantic completeness is made. This report does not modify the frozen Design/Preparation/acceptance matrix and does not reclassify any acceptance entry as independently passed.

## 8. OR status changes and residuals

- **IR-05 remains OPEN P1.** No closure.
- **OR-01 remains OPEN P1.** Raw detector completeness/false-negative risk is not closed; no claim of proof. Other OR items were not changed, closed or re-scored by this implementation.
- `PHASE4A_1_IMPLEMENTATION_COMPLETE_PENDING_PHASE4A_2` is the terminal local status. Phase4A-2 review, independent audit, real-model evidence, shadow and production enablement remain pending.
- No new unresolved P1/P2 was declared as accepted; the existing residual/routing checks remain Phase4A-2 work. In particular the legacy lexical parser is used only as a non-authoritative cross-check hint for supported operation scopes; the raw detector, frozen gate table and branded evaluator adapter remain the authority chain.
- No production-ready / activation claim is made.


## 9. Phase4A-1 minimal correction (FIX-01 / FIX-02)

- Correction branch: `review/mvp2-2-r2-c01a-ir05-phase4a-1-minimal-fix`; baseline: `d4fd176711e39d3cc4aeb03f0e52364097c1d913`.
- **FIX-01:** In `mvp1/src/matcher.mjs`, after the Raw Detector has produced `DETECTOR_FAILURE`, errors from the remaining model stage (`buildMatchMessages`, `provider.complete`, `parseModelJson`, base `validateModelShape`, hard-state classification, gate decision) are caught. If and only if `isDetectorFailureSignal(rawSignal)` is true, the original error is wrapped as the existing `Ir05SafetyBlockError` (`IR05_SAFE_BLOCK`, `RETRYABLE_SAFETY_BLOCK`) with the same retryable safety message. The trace keeps `gate_decision='DETECTOR_FAILURE_FAIL_CLOSED'`, `gate_invoked=true`, `gate_required=false`, `clarification_required=false`, `hard_block_required=true`, `candidate_permission='NONE'`, `phase1_evaluator_called=0`, `operation_intent_validation_called=0`, `evidence_checked=false`, `candidate_count=0`; `model_hard_state` is null because it could not be read. Internal diagnostics remain on the error (`cause` and `ir05.internal_failure` with stage/name/code), while the outward message remains the generic detector-failure message. Ordinary non-DF provider/parser/shape errors still propagate unchanged. No gate table or payload semantics changed.
- **FIX-02:** The HG coverage table now reports **CLARIFY_CONFLICT** for HG-03 and HG-04 (the frozen implementation behavior), and **BLOCK_MODEL_OUTPUT_CONFLICT** remains only where the frozen table actually uses it (HG-06). The adjacent report transcription error `HG-06.gate_invoked=true` was corrected to the actual frozen `false`; no gate behavior was changed.
- **New FIX-01 tests** (all in `mvp1/tests/ir05-fault-rollback.test.mjs`): DF + `provider.complete` throw; DF + invalid JSON; DF + invalid model shape; plus a scope guard proving an ordinary non-DF provider error is not converted to `IR05_SAFE_BLOCK`.
- **Targeted result:** 9 related test files, 78 tests, 78 pass, 0 fail, 0 skipped. Full historical suite was not rerun for this minimal correction.


## 10. Phase4A-2 F-01 minimal security fix

- Baseline: `2547719653fbbe2e09660e48de2c8f8633bacbef`; branch: `review/mvp2-2-r2-c01a-ir05-f01-minimal-fix`.
- **Root cause (F-01):** after a raw-positive gate decision, `mvp1/src/matcher.mjs` compared expected and evaluator-required scopes only when `expectedRawScopes.length` was non-zero. For `不重新编码。`, `帮我处理一下，不重新编码。` and `保留原始画质，不要重新编码。`, the server expected scope set was empty; a model-authored IR could mark the original `不重新编码` text as `required cut_trim` and obtain `resolved` + a verified cut anchor candidate. This contradicted the investigation's expected clarification for empty-scope raw-positive requests.
- **Fix:** in the gate-required branch, before OperationIntent contract/evaluator validation, compute `expectedRawScopes`; when `rawSignal.signal === 'positive'` and it is empty, set `final_state='NEEDS_CLARIFICATION'` and return via the existing `makeClarificationResult` with the existing `NO_REQUIRED_OPERATION` clarification text. This happens before evaluator, evidence grounding and candidate generation, sets `phase1_evaluator_called=0`, and is not a Detector failure. For non-empty expected scope sets, the latter comparison is now unconditional `sameScopeSet(expectedRawScopes, resolution.required_scopes)` (the previous `.length` short-circuit is removed).
- **Tests:** new `mvp1/tests/ir05-f01-empty-scope.test.mjs` (205 lines, 9 tests) covers `不重新编码。`; A14 `帮我处理一下，不重新编码。`; A02 `保留原始画质，不要重新编码。`; HG-01 hard `['不重新编码']`; forged remux/merge scopes; legal cut/remux/merge/multi-scope paths; add/remove/replace scope attacks; HG-05 ordinary negative path; and real local `POST /match` HTTP integration (HTTP 200 clarification HTML, zero candidates, no `losslesscut`).
- **Result:** new test file 9/9 pass; 10 related files total 87/87 pass, 0 fail, 0 skipped. Full historical suite was not rerun. Before the fix the same forged-scope fixture produced one `losslesscut` candidate (`required_scopes=['cut_trim']`, evidence `cev-cb072760-6`); after the fix it returns clarification with zero candidates and no evaluator call.
- **Unchanged:** HG-01..09 frozen table/semantics untouched; OR-01 remains OPEN P1; silent false negatives from finite lexical coverage, paraphrase, implicit scope, complex negation and multi-operation composition are not solved or claimed closed. The `mvp1/tests/ir05-f01-empty-scope.test.mjs` file SHA-256 is `89fe70e2e2d0c5dacae9df6fda9c397d84d31555c98a0eedb8cd88803ce37e0a`.
