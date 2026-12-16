# MAIsland Studio — R2-C-01A IR-05 Implementation Preparation-R2 Review Report

日期：2026-12-16（Asia/Shanghai）  
阶段：**IR-05 Implementation Preparation-R2（限定范围文档修订，只读）**  
**完成状态：`READY_FOR_INDEPENDENT_REVIEW`**

设计基线：IR-05 Design Freeze-R1 — `06dcc25f9021070f3a55071cc60274a8990986d6`  
本轮 parent：Implementation Preparation-R1 — `0f957de348db60a4a01778047492f515b292348d`  
原始 main 基线：`4408f53e44fd022897c2114587c8da8213cec19d`

**IR-05 remains OPEN P1. No production implementation or activation is authorized. Phase4 is not authorized.**

> **AUDIT BOUNDARY — 当前生产源码存在于本地未提交工作区，远端 main 不包含完整生产源码。** 报告中的源码路径/行号/SHA 只对应记录时点的本地快照，不是远端 main 的源码版本。已发布的设计/准备文档 commit、当前本地生产源码快照、当前 dirty worktree、历史 review branches 是不同层次。后续 Phase4 实施前必须重新只读审计当时本地源码；SHA/行号/调用路径变化必须更新映射；不得 commit/push 当前 dirty worktree 作审计基线，不得复制整个 repo 或改历史 review branch。

本报告是 R2 修订的自检报告，不是独立验证通过，不是产品所有者审批，不是 Phase4 实施授权，也不是 IR-05 关闭。

## 1. 交付与 SHA-256

| 文件 | 行数 | SHA-256 |
|---|---:|---|
| [MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_PLAN.md](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_PLAN.md) | 483 | `2c71b97b69f68d99963a2f713694b0983a363149428ca5d2b238007526ea7d29` |
| [mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/acceptance/mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json) | 2,384 | `35fb3c13406eda42aba46ac34ce39bb6bcd9e056e43fdd95fd49f54260f91e65` |
| [MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md)（本文件） | 发布消息给出 | 发布消息给出 |

本阶段只修改 parent 2b939→R1 后已有的三份 preparation 文档；相对于 R2 parent `0f957…` 是三个 `M` 文件。未修改生产源码、历史 branch、main。branch/commit/tree/URL/changed-files 在最终交付消息与 GitHub 核验中列出。

## 2. R2 实际修订内容

本轮仅解决 **Hybrid Gate Dispatcher / Design Freeze-R1 `gate_invoked` / Raw U pre-model short-circuit** 的语义边界；没有修改 Design Freeze-R1 的 raw signal 枚举、model hard 枚举、HG-01～HG-09 truth table、候选权限或 HG-05 ordinary 路径。

### 2.1 三个概念已分开

- **Hybrid Gate Dispatcher**：server-only 运行时分发器；每个通过输入验证、进入正常 `/match` 处理的请求**恰好一次**经过 Dispatcher。它决定进入哪条运行时路径。Dispatcher 调用不表示 Phase1 evaluator 被调用；不表示 Design Freeze-R1 `gate_invoked=true`；它不产生 candidate authority。
- **Design Freeze-R1 `gate_invoked`**：采用原冻结文件定义原文，未重新解释/改写。原文为：
  > “R1: gate_invoked=true means the server applied the Hybrid Gate safety decision to the request and did not allow ordinary path. It does NOT imply gate_required, evaluator allowed or candidate permission. All raw undetermined rows (HG-07/08/09 and DF-01..03) are gate_invoked=true with candidate NONE.”
  九格原值保留：HG-01 true、HG-02 true、HG-03 true、HG-04 true、**HG-05 false**、**HG-06 false**、HG-07 true、HG-08 true、HG-09 true。HG-05 的 `gate_invoked=false` 不表示绕过 Dispatcher。`gate_invoked` 不是 dispatcher 标志、不是 evaluator 标志、不是 candidate 许可。
- **Raw U pre-model short-circuit**：Dispatcher → Raw Detector `undetermined` → SAFE_BLOCK/clarification 安全路径 → **不再调用模型** → 不调用 Phase1 evaluator → 不进入 Evidence eligibility → 不产生 candidate。此时**不存在 `model_hard_state`**；不得虚构 model state 或把该运行时路径记作 HG-07/08/09。HG-07～09 九格语义保留，用于有实际模型输出的判定与明确标注的纯单元/防御性测试。

**R2 path mapping** 已同步加入 plan §4.6 与 matrix `runtime_path_matrix` 的 11 个场景（HG-01..09 + raw U pre-model + SAFE_BLOCK）。逐行 `gate_invoked` 均读取自 Design Freeze-R1 原矩阵，不是本轮推测。

### 2.2 Dispatcher / gate_invoked / evaluator 统计口径

`dispatcher_invoked`（每个 accepted normal `/match` 恰好 1）、`gate_invoked`（仅从实际九格行复制，off-grid 为 NOT_APPLICABLE/不得伪造）、`phase1_evaluator_called`、`evidence_checked`、`candidate_count` 是独立字段/计数；不得互相推导。Raw U pre-model 不得出现在 HG-07～09 的真实生产计数中。Plan §5.6、matrix `runtime_path_invariants` 与 AP-19/20/24/25 已同步。

## 3. R2 新增 Acceptance 项目与口径

`acceptance_matrix` **18→27** 条；新增 AP-19～AP-27 全部 `PLANNED_NOT_RUN`，每项带 `test_input`、`expected_path`、`key_call_counts`、`candidate_expected`、`failure_judgment`（见 matrix）：

| ID | 新增验收目标 |
|---|---|
| AP-19 | Dispatcher 对每个 accepted normal `/match` 恰好 1 次；无 bypass；Dispatcher 不生成 candidate |
| AP-20 | dispatcher_invoked / gate_invoked / evaluator 统计字段独立；九个 gate_invoked 原冻结值原样；off-grid 不得伪造 |
| AP-21 | HG-05 经过 Dispatcher 但 evaluator=0；normal hard constraints、verified Evidence、final candidate filter 仍执行（通过/失败 evidence fixture） |
| AP-22 | HG-01/HG-02 按冻结路径调用 evaluator；缺 resolved/required-scope Evidence 无 candidate |
| AP-23 | HG-03/04/06/07/08/09 无 candidate；gate_invoked 原值不变；evaluator 0 |
| AP-24 | Raw U pre-model 不调用模型；model_hard_state_present=false；evaluator/Evidence=0；candidate NONE |
| AP-25 | Raw U pre-model 不得被统计为 HG-07～09 真实模型判定；gate row=null；gate_invoked=NOT_APPLICABLE（不伪造） |
| AP-26 | HG-07/08/09 防御性测试仍存在，使用明确 test-only model state 输入；不冒充生产 pre-model 判定 |
| AP-27 | SAFE_BLOCK 对所有请求无 candidate、无 evaluator/Evidence；模型调用按安全策略；不得伪造 gate_invoked/HG 行 |

`required_coverage_map` 新添 `dispatcher_exactly_once_every_normal_request`、`dispatcher_gate_invoked_evaluator_statistics_independent`、`hg05_ordinary_routed_no_evaluator_normal_checks`、`hg01_hg02_protected_evaluator_path`、`noncandidate_hg03_04_06_07_08_09`、`raw_u_pre_model_short_circuit_no_model`、`raw_u_pre_model_not_hg07_09_and_no_gate_invoked`、`hg07_09_defensive_tests_still_exist`、`safe_block_all_candidate_none`。`thresholds` 仅加 `TH-DR-04`（设计要求），没有批准任何新样本量/召回率/误报率/上线阈值。

## 4. 14 项独立自检结果（逐项 PASS）

| # | 自检项 | 结果 | 证据 |
|---|---|---|---|
| 1 | Design Freeze-R1 九格表没有任何变化 | **PASS** | 未修改 Design R1 文件；`enforce_gate_branch_paths` 9 行与 Design R1 `hybrid_gate_decision_table` 的 raw/model state/decision/candidate/evaluator eligibility 9/9 一致 |
| 2 | HG-01～HG-09 candidate eligibility 未变 | **PASS** | 9/9 `candidate_permission` 与原 Design R1 相等；AP-23/19-27 保留原值；HG-05 仍 `ORDINARY_GROUNDING_ELIGIBLE` |
| 3 | gate_invoked 冻结语义未变 | **PASS** | Plan §4.6 直接引用原 `gate_invoked_definition` 原文；matrix `gate_invoked_frozen_semantics.original_definition_verbatim` 是原文；九值 `[T,T,T,T,F,F,T,T,T]` 与 Design R1 一致 |
| 4 | Dispatcher 与 gate_invoked 明确区分 | **PASS** | `hybrid_gate_dispatcher_definition` 说明独立；`runtime_path_matrix` 中且 Dispatcher 全 true、HG-05/06 gate_invoked false；`dispatcher_invoked` 与 gate_invoked 分列；AP-20 |
| 5 | Dispatcher 与 evaluator 调用明确区分 | **PASS** | plan §4.6/§5.1、matrix `runtime_path_invariants`；HG-05 dispatcher true 但 evaluator NOT_CALLED；AP-21/22；字段分离 |
| 6 | Raw U pre-model short-circuit 路径完整且无虚构 model state | **PASS** | plan §4.6/§5.1 显式 7 步路径；`runtime_path_matrix` Raw U 行：model_called=false、model_hard_state_present=false、gate_invoked NOT_APPLICABLE、evaluator 0、candidate NONE；AP-24/25 |
| 7 | HG-07～HG-09 仍有独立防御性测试 | **PASS** | `runtime_path_matrix` 保留三行；AP-26 要求 explicit test fixtures（positive/missing/conflict）且 test-only；gate_invoked 仍 true |
| 8 | HG-05 保持普通 grounding 路径 | **PASS** | `hg05_path_contract` `gate_required=false`, evaluator NOT_CALLED, candidate ORDINARY_GROUNDING_ELIGIBLE; AP-21; plan §5.1 switch 分支 |
| 9 | SAFE_BLOCK 全局无候选 | **PASS** | `enforce_definition`、`atomic_activation`、`runtime_path_matrix` SAFE row、AP-27；Dispatched exactly once 仍成立；model call policy-defined, no candidate |
| 10 | Diagnostic 仍完全离线 | **PASS** | `diagnostic_isolation.first_phase_offline_only=true`；`dependency_graph` 不含 N-DIAG edge；`offline_only_nodes=['N-DIAG']`；AP-15 unchanged；R2 未改该边界 |
| 11 | 三份文档路径定义和验收项目一致 | **PASS** | plan §4.6 表格 ↔ matrix `runtime_path_matrix` 11 rows ↔ review §2；AP-19..27 ↔ `required_coverage_map` 全部引用有效 |
| 12 | 只修改指定三份文档 | **PASS** | R2 diff vs parent 0f957：三文件均 `M`；no other path; no production source |
| 13 | Remote main 未变化 | **PASS** | before/after `4408f53e...`; old branches unchanged; final verification in delivery |
| 14 | 未进行任何生产实现或授权外操作 | **PASS** | 仅文档编辑；未改 Prompt/Schema/Validator/Matcher/evaluator/R3/DB/Evidence；无真实模型/HTTP/Shadow/Phase3–6；无 PR/merge/tag |

## 5. R2 revision record（与 matrix `revision_record_r2` 对应）

- `revision_id`：`IR05-IMPLEMENTATION-PREPARATION-R2`；`parent_commit`：`0f957de3…`；date 2026-12-16。
- **新增 top-level fields**：`current_revision`、`hybrid_gate_dispatcher_definition`、`gate_invoked_frozen_semantics`、`runtime_path_matrix`、`runtime_path_invariants`、`revision_record_r2`。
- **修改 top-level fields**（仅机械传播）：`acceptance_matrix`（AP-19..27 新增，AP-01..18 未动）、`atomic_activation`（Dispatcher + raw U pre-model path）、`dependency_graph`（N-DISPATCHER 节点/边）、`enforce_definition` / `enforce_gate_branch_paths` / `enforce_non_negotiables`（Dispatcher/gate_invoked 分离、冻结 gate_invoked 字段）、`required_coverage_map`（R2 keys）、`thresholds`（TH-DR-04 仅设计要求）。
- **明确不变**：Design Freeze-R1 九格 truth table、raw signal/model hard 枚举、所有 candidate eligibility、`gate_invoked` 九值、R1-01/R1-02 原则、R3/Phase1 冻结合同、source snapshot hashes、`revision_record` (R1) 的既有记录。`revision_record_r2.unchanged_top_level_fields` 有 28 个。
- 变化与不变字段由 parent→R1 JSON diff 记录；Gate 表与 design 原矩阵的 9/9 比较由只读脚本验证。

## 6. 未解决风险与边界（未因 R2 而关闭）

- **OR-01 detector 语义假阴性**：仍 OPEN P1 残余；R2 仅厘清 Dispatcher/gate_invoked，不增加检测能力、不声称语义闭环。仍需独立 blind audit、注入测试、人工复核和 owner 知情接受。
- OR-02 ordinary false-positive/UX；OR-04 Prompt/旧模型可用性；OR-05 valid IR/evaluator resolved 仍可能语义误读；OR-06 样本数量/无真实模型证据；OR-07 JS brand 非 security boundary；OR-08 lexicon drift；OR-09 logs/privacy；OR-10 SAFE_BLOCK 响应/配置待 owner。
- R2 未运行真实模型、真实 HTTP server、Shadow 或 Phase3–6；所有 AP 仍 `PLANNED_NOT_RUN`。当前只读重跑 202/202 是既有基线，不是新实现证据。
- 设计/准备 commit 与本地生产快照的审计边界声明未变：当前生产源码只在本地 dirty worktree；remote main 只有 README；Phase4 前必须重新审计。不得把来源/行号/SHA称为 remote main 版本。

## 7. 明确声明与最终状态

本轮没有修改生产源码、Prompt、Schema、Validator、Matcher、Phase1 evaluator、R3 Golden Matrix、Evidence、DB、`.env.local`；没有读取/输出密钥；没有真实模型 API、没有真实 HTTP/Shadow 实验、没有启动 Phase3–6、没有部署/激活；没有修改 main 或历史 review branch，无 PR/merge/tag，无 reset/clean/checkout/rebase/force push。只修改三份 preparation 文档。

**最终状态：`READY_FOR_INDEPENDENT_REVIEW`。IR-05 remains OPEN P1. No production implementation or activation is authorized. Phase4 is not authorized.**
