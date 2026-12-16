# MAIsland Studio — R2-C-01A IR-05 Implementation Preparation-R3 Review Report

日期：2026-12-16（Asia/Shanghai）  
阶段：**IR-05 Implementation Preparation-R3（限定范围文档修订，只读）**  
**完成状态：`READY_FOR_INDEPENDENT_REVIEW`**

设计基线：IR-05 Design Freeze-R1 — `06dcc25f9021070f3a55071cc60274a8990986d6`  
本轮 parent：Implementation Preparation-R2 — `ba780b9e6b29be7e86475224fe7d7eab3bf87016`  
原始 main 基线：`4408f53e44fd022897c2114587c8da8213cec19d`

**IR-05 remains OPEN P1. No production implementation or activation is authorized. Phase4A is not authorized.**

> **AUDIT BOUNDARY — 当前生产源码存在于本地未提交工作区，远端 main 不包含完整生产源码。** 报告中的源码路径/行号/SHA 只对应记录时点的本地快照，不是远端 main 的源码版本。已发布的设计/准备文档 commit、当前本地生产源码快照、当前 dirty worktree、历史 review branches 是不同层次。后续 Phase4 实施前必须重新只读审计当时本地源码；SHA/行号/调用路径变化必须更新映射；不得 commit/push 当前 dirty worktree 作审计基线，不得复制整个 repo 或改历史 review branch。

本报告是 R3 修订的自检报告，不是独立验证通过，不是产品所有者审批，不是 Phase4A 实施授权，也不是 IR-05 关闭。**所有 Acceptance（包括 AP-28）都是设计计划，PLANNED_NOT_RUN，未执行，不得宣称测试通过。**

## 1. 交付与 SHA-256

| 文件 | 行数 | SHA-256 |
|---|---:|---|
| [MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_PLAN.md](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_PLAN.md) | 519 | `f3ebe809213152c00b6ea7c657ce5ea0ca9011a4b307b2fdf6b4cddf08070e71` |
| [mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/acceptance/mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json) | 2,715 | `0bf257f7204224b2c8556800b98646bb8e82cb326d625c376e2a3d8871a03f8a` |
| [MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md)（本文件） | 发布消息给出 | 发布消息给出 |

相对 parent `ba780…` 只修改上述三份准备文档；GitHub 返回的 changed-file list 恰为三项，都是 `modified`。

## 2. 本轮 P2 问题来源与修订内容

ChatGPT 对 Implementation Preparation-R2 的独立审查发现 P2 缺口：Design Freeze-R1 的 `DF-01`/`DF-02`/`DF-03` 三个 `DETECTOR_FAILURE` 状态（以及冻结的 `gate_invoked=true` 语义）**未被 Preparation 的独立验收合同逐行覆盖**。AP-10 虽覆盖 detector fault injection，但不能替代逐行 DF semantics 验收。

R3 只补此缺口：

- 新增 **AP-28 — DF-01/DF-02/DF-03 Detector Failure Frozen Gate Semantics**（`PLANNED_NOT_RUN`）。
- 在 matrix 新增 `detector_failure_frozen_contract`：Design Freeze-R1 原 `detector_failure_table` 三行、路径矩阵、DF 与 HG-07～09、Raw U pre-model 的分类，及 AP-10 边界。
- Plan 新增 §4.7、§5.1 的 DF defensive branch 说明、§6 的 AP-28 引用、§8.2 独立 R3 revision record。
- `required_coverage_map` 增加 DF-01/DF-02/DF-03、frozen `gate_invoked`、DETECTOR_FAILURE fail-closed、retryable safety block、no evaluator/no Evidence/no candidate 到 AP-28 的映射。
- **未改** Design Freeze-R1 九格表、HG-01～09 的 gate_invoked/candidate eligibility、任何既有 Gate 分支、AP-01～AP-27 的验收含义与状态、AP-10 的原有覆盖目标。

## 3. Design Freeze-R1 原始字段核对证据

直接读取的 source：`mvp2/acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json@06dcc25f9021070f3a55071cc60274a8990986d6` → `detector_failure_table`（3 行）。**不是从 Preparation-R2 推断。**

原文定义：**“DETECTOR_FAILURE 是安全不可用，不是语义澄清：不给普通推荐、不调用 evaluator、不进入 Evidence、candidate NONE；可报告 retryable safety error，并仅在 detector 健康恢复后以同一 q 重新评估。无论 model hard 为 positive/missing/conflict，结果相同。”**

| 原始字段 | DF-01 | DF-02 | DF-03 |
|---|---|---|---|
| `raw_signal` | `undetermined` | `undetermined` | `undetermined` |
| `reason_code` | `DETECTOR_FAILURE` | `DETECTOR_FAILURE` | `DETECTOR_FAILURE` |
| `model_hard_state` | `positive` | `missing` | `negative_or_conflicting` |
| `decision` | `DETECTOR_FAILURE_FAIL_CLOSED` | `DETECTOR_FAILURE_FAIL_CLOSED` | `DETECTOR_FAILURE_FAIL_CLOSED` |
| `gate_invoked` | `true` | `true` | `true` |
| `ordinary_recommendation_allowed` | `false` | `false` | `false` |
| `operation_intent_validation_allowed` | `false` | `false` | `false` |
| `clarification_required` | `false` | `false` | `false` |
| `hard_block_required` | `true` | `true` | `true` |
| `candidate_permission` | `NONE` | `NONE` | `NONE` |
| `feedback_mode` | `RETRYABLE_SAFETY_BLOCK` | `RETRYABLE_SAFETY_BLOCK` | `RETRYABLE_SAFETY_BLOCK` |
| `rationale` | `safety unavailable; model hard positive cannot unlock` | `safety unavailable; never ordinary` | `safety unavailable; conflict/model hard does not change result` |

**证据：** `detector_failure_frozen_contract.source_rows` 与 Design Freeze-R1 `detector_failure_table` **深相等（3/3 行、全部字段）**；canonical SHA-256（Python `json.dumps(sort_keys=True,separators=(",",":"),ensure_ascii=False)`）为 `467e8823a3bdeef8f8e24f13c2298e23931e7e7b03a27b81a5e378fd8f672f7e`。共同的 `operation_intent_validation_allowed=false` 即 evaluator 不得作为解除失败路径；Phase1 evaluator call count=0、Evidence=0、candidate=0 均已写入 AP-28。

### 三种路径必须区分（R2/R3 同术语）

| 路径 | 实际 model hard state | gate_invoked | 结果 |
|---|---|---|---|
| **A. DF-01～DF-03** — post-model DETECTOR_FAILURE 防御性分支 | **有**；`model_called=true` | **true** | `DETECTOR_FAILURE_FAIL_CLOSED`，Phase1 evaluator NOT_CALLED，Evidence 0，candidate 0，`feedback_mode=RETRYABLE_SAFETY_BLOCK` |
| **B. HG-07～HG-09** — 普通 Raw U + 实际 model hard state 防御性分支 | 有 | 原冻结值：均 true | 保留原 HG 九格语义；不得混入 DF 行为，不得改原值 |
| **C. RAW_U_PRE_MODEL_SHORT_CIRCUIT** — 模型调用前 Raw U 短路 | **不存在**；`model_called=false` | **NOT_APPLICABLE_DO_NOT_FABRICATE** | 不分配 HG 行，也不分配 DF 行；evaluator=0、Evidence=0、candidate=0 |

## 4. AP-28 完整测试合同

`acceptance_matrix` 新增 **AP-28**，`status=PLANNED_NOT_RUN`，`threshold_class=DESIGN_R1_REQUIRED`。它带 `test_input`、`expected_path`、`key_call_counts`、`candidate_expected`、`failure_judgment`，并逐 case 有 `per_case_expected_contract`：

| Case | raw_signal | reason_code | model_hard_state | dispatcher_invoked | model_called | gate_invoked | decision | evaluator count | Evidence eligibility/check | candidate | feedback_mode |
|---|---|---|---|---|---:|---|---|---|---:|---:|---|---|
| DF-01 | undetermined | DETECTOR_FAILURE | positive | 1 | true | true | DETECTOR_FAILURE_FAIL_CLOSED | 0 | 0 | NONE | RETRYABLE_SAFETY_BLOCK |
| DF-02 | undetermined | DETECTOR_FAILURE | missing | 1 | true | true | DETECTOR_FAILURE_FAIL_CLOSED | 0 | 0 | NONE | RETRYABLE_SAFETY_BLOCK |
| DF-03 | undetermined | DETECTOR_FAILURE | negative_or_conflicting | 1 | true | true | DETECTOR_FAILURE_FAIL_CLOSED | 0 | 0 | NONE | RETRYABLE_SAFETY_BLOCK |

每个 case 还逐项要求 `ordinary_recommendation_allowed=false`、`operation_intent_validation_allowed=false`、`clarification_required=false`、`hard_block_required=true`、`candidate_permission=NONE`。**`expected_path`** 是 Dispatcher invoked once → 实际模型已返回、model hard state 存在 → Design Freeze-R1 `detector_failure_table` 对应行 → `DETECTOR_FAILURE_FAIL_CLOSED` retryable safety block；不进入 evaluator/Evidence/candidate。**FAIL** 任一 case 的上述字段、计数或路径不符，或把 detector failure 记为 raw negative/普通 clarification，或 gate_invoked 因 Dispatcher 已执行而漏断言。

**AP-10 边界（保留，未改写）：** AP-10 的原有覆盖目标仍是 detector throw/timeout/bad span/integrity failure/evaluator unavailable 等故障注入与整体故障安全验证；AP-28 专门负责 DF-01～03 冻结 gate semantics 的逐行断言。它们可共享 fixture，但验收断言不可互相替代。AP-01～AP-27 未改。

## 5. 14 项独立自检结果（逐项 PASS）

| # | 自检项 | 结果 | 证据 |
|---|---|---|---|
| 1 | Design Freeze-R1 九格 gate_invoked 9/9 不变 | **PASS** | `gate_invoked_frozen_semantics.frozen_values_by_hg` 与 `06dcc…` 原 matrix 9/9 相等；`runtime_path_matrix` 9 行相同 |
| 2 | 九格 candidate eligibility 9/9 不变 | **PASS** | `enforce_gate_branch_paths` 9/9 candidate 与 Design R1 原值一致；DF 不覆盖 HG 行 |
| 3 | DF-01～DF-03 字段逐项一致 | **PASS** | `detector_failure_frozen_contract.source_rows` 与原 `detector_failure_table` 深相等；canonical SHA `467e…` |
| 4 | AP-28 三个测试输入完整、可执行、可判定 | **PASS** | `test_input` 三条 + `per_case_expected_contract` 三条 + `failure_judgment` + `status=PLANNED_NOT_RUN` |
| 5 | AP-10 与 AP-28 职责边界清楚 | **PASS** | AP-10 原对象未改；`detector_failure_frozen_contract.AP_10_boundary`；plan §4.7 明文两者不可互替 |
| 6 | DF、HG-07～09、Raw U pre-model 三类未混淆 | **PASS** | plan §4.7 三分类 + matrix `detector_failure_frozen_contract.distinction`；DF gate_invoked=true 与 pre-model NOT_APPLICABLE 分列 |
| 7 | Dispatcher、gate_invoked、evaluator 统计仍独立 | **PASS** | `hybrid_gate_dispatcher_definition`、`runtime_path_invariants` 保留；AP-28 逐 case 分别要求 dispatcher=1 / gate_invoked=true / evaluator=0 |
| 8 | SAFE_BLOCK、HG-05、Diagnostic 离线合同不变 | **PASS** | R2 的 `runtime_path_matrix` 11 行、`hg05_path_contract`、`diagnostic_isolation` 未变；AP-18/21/27 原验收未动 |
| 9 | AP-01～AP-27 既有验收含义不变 | **PASS** | 新增只追加 AP-28；原数组前 27 条 JSON 对象逐项等于 parent；AP-10 原对象亦相等 |
| 10 | 三份文档相互一致 | **PASS** | plan §4.7/§5.1/§6 ↔ matrix `detector_failure_frozen_contract`/AP-28/coverage map ↔ review §3–4 同词、同值、同 AP 映射 |
| 11 | Matrix JSON 可被标准解析器解析 | **PASS** | `jq empty` 成功；Python `json.load` 成功 |
| 12 | 仅三份指定文档发生变化 | **PASS** | git diff parent→R3 三文件均 `M`；无其他路径（commit/API 核验见交付） |
| 13 | Remote main 前后不变 | **PASS** | before/after `4408f53e44fd022897c2114587c8da8213cec19d`；旧 branch unchanged |
| 14 | 不存在 PR、merge、tag 或其他授权外操作 | **PASS** | 本轮 GitHub PR 查询 0、tags 0；commit 单 parent；未改源码/历史 branch/main，无真实模型或 HTTP/Phase4A |

测试仅为只读规划与基线：既有 **202/202 PASS** 是代码回归基线，不是 AP-28 已执行或已通过；AP-28 等所有 AP 仍 `PLANNED_NOT_RUN`。

## 6. R3 revision record（与 matrix `revision_record_r3` 对应）

- **ID**：`IR05-IMPLEMENTATION-PREPARATION-R3`；**parent** `ba780b9e6b29be7e86475224fe7d7eab3bf87016`；date 2026-12-16。
- **新增 top-level fields**：`detector_failure_frozen_contract`、`revision_record_r3`。
- **修改 top-level fields**：`acceptance_matrix`（只追加 AP-28；AP-01..27 原样）、`atomic_activation`（activation scope 纳 DF 验收范围）、`current_revision`、`enforce_non_negotiables`（追加 DF 条款）、`gate_invoked_frozen_semantics`（追加 DF frozen values 与差异）、`required_coverage_map`（DF/retryable/no-evaluator/no-Evidence/no-candidate 映射）、`runtime_path_invariants`（gate_invoked 源措辞扩至实际 DF 行）、`thresholds`（只加 TH-DR-05 设计性要求）。
- **明确不变**：Design R1 九格表、DF 原 `source_rows`、HG `gate_invoked` 九值、HG candidate eligibility、Dispatcher/三个独立统计、Raw U pre-model、HG-05、Diagnostic 离线、SAFE_BLOCK、AP-01～27；`revision_record_r3.unchanged_top_level_fields` 共 **34** 个。总 Acceptance **27→28**。新增 `TH-DR-05` 只是设计要求，未批准数值阈值。

## 7. 未解决风险（不以 R3 关闭）

- **OR-01 Open P1**：detector 语义假阴性仍无法消除；R3 不增加检测能力、不宣称语义闭环。
- OR-02 ordinary false positive/UX；OR-04 Prompt/旧模型兼容；OR-05 valid IR/evaluator resolved 仍可能语义误读；OR-06 test sample sufficiency/无真实模型证据；OR-07 JS brand 非 security boundary；OR-08 lexicon drift；OR-09 logging/privacy；OR-10 SAFE_BLOCK 响应/配置待 owner；OR-03 首期诊断离线已定，待 review 确认。
- 所有 AP（含 AP-28）仍未运行；未做真实模型、真实 HTTP、Shadow、Phase3–6；IR-05 closing 和 Phase4A 均未授权。

## 8. 明确声明与最终状态

本轮未修改生产源码、Prompt、Schema、Validator、Matcher、Phase1 evaluator、R3 Golden Matrix、Evidence、DB 或 `.env.local`；未读取/输出密钥；未调用真实模型、未启动 HTTP/Shadow/Phase3–6、未部署或激活；未修改 main 或历史 review branch，无 PR/merge/tag，无 reset/clean/checkout/stash/rebase/force push。只修改三份 preparation 文档。

**最终状态：`READY_FOR_INDEPENDENT_REVIEW`。IR-05 remains OPEN P1. No production implementation or activation is authorized. Phase4A is not authorized.**
