# MAIsland Studio — R2-C-01A IR-05 Design Freeze-R1 Review Report

日期：2026-12-16（Asia/Shanghai）  
阶段：**IR-05 Design Freeze-R1（定向修订，仅设计）**  
**本报告状态：`READY_FOR_INDEPENDENT_REVIEW`**  
Base parent：`1439ef6b593840d0db73a3850baad5267a720017`

**IR-05 remains OPEN P1. Design Freeze-R1 is a review candidate only. No production implementation or activation is authorized.**

本报告是 R1 修订候选的自检说明，不是独立审查通过，不是产品所有者批准，不是生产授权，也不表示 Design Freeze 已正式接受。

## 1. R1 交付与判断

本阶段相对 parent `1439ef6` 只修订三份设计文件；处理两个独立审查重点：

1. **P1-01：** `raw_signal=undetermined` 与 `model_hard_state=positive` 同时出现时，不再允许进入 evaluator/Evidence。R1 区分 8 类 undetermined 原因，所有原因、所有 model hard 状态都 fail-closed，`candidate=NONE`。
2. **Sample 4：** `裁切并把声音调大，不重新编码。` 的未覆盖操作责任分配到 raw detector / IR / deterministic server validation / evaluator / Evidence checker 五层，新增 13 条对抗案例；不得只验证 `cut_trim` 后放行。

R1 没有改动 R3 v1 角色/relations/状态优先级，未改 Phase1 evaluator、Phase2-R1、Prompt、Schema、任何源码、DB 或 Evidence；**未改变 PD-01..PD-07**。R3 8 条 closure samples 仍是继承硬要求。

| 文件 | 行数 | SHA-256 |
|---|---:|---|
| [MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_CANDIDATE.md](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_CANDIDATE.md) | 599 | `f0905f86899947c7d1b11f45cdd122fce3cfb8888be9d802ea17d0c123cc5f85` |
| [mvp2_2-r2-c01a-ir05-design-freeze-matrix.json](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json) | 2,082 | `f8bedbcc5cce5c887779d123b0dc576c1efec4252d7549e4ad175d1b927277ed` |
| [MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_REVIEW_REPORT.md](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_REVIEW_REPORT.md)（本文件） | 本文件自身不列 hash | 交付消息给出 |

本报告写成后，candidate/matrix 未再改动；发布交付消息同时给这三份文件的新 commit SHA、raw URL、changed-files 与 main 核对。

## 2. P1-01 的 R1 修改

### 2.1 原因不是被“压缩”

`raw_signal_contract`（candidate §4.1–4.2A；matrix `undetermined_reason_policy`）增加并强制使用 `undetermined_reason_codes[]`，至少 8 个受控类别：

`SEMANTIC_AMBIGUITY`、`CONDITIONAL_SCOPE_UNRESOLVED`、`NEGATION_SCOPE_UNRESOLVED`、`CONTRADICTION`、`UNSUPPORTED_OPERATION`、`COVERAGE_GAP`、`DETECTOR_FAILURE`、`INSUFFICIENT_CONTEXT`。

每个原因逐项记录：调用 IR evaluator 的模式、其 `resolved` 能否作为解除（均为 NO）、是否须澄清、是否允许 Evidence、candidate 许可、独立解除条件、当前请求是否必须继续 `candidate NONE`。其中只有 `UNSUPPORTED_OPERATION`/`COVERAGE_GAP` 允许 `DIAGNOSTIC_ONLY` 调用；其 `resolved` 也绝不能解除未决、绝不能进 Evidence。

### 2.2 raw signal 的 R1 收紧

R1 将 `signal` 明确为**整体 raw 安全解析信号**，不仅是 no_reencode 极性：

- 只有 no_reencode 积极结论 **且** 不存在的任一 undetermined reason（包括 operation 未覆盖）时，才可 `positive`；
- `negative` 必须是完整覆盖且无任何未决原因，不能由未知 fallback 得到；
- 任何 `undetermined_reason_codes` 非空 ⇒ `signal=undetermined`。

因此 Sample 4 的“裁切 + 声音调大”整体 `signal=undetermined`（`UNSUPPORTED_OPERATION`），不再被错误地表示成 “positive no_reencode + 另带 uncovered_action_spans”。

### 2.3 九格表重检

`hybrid_gate_decision_table` 仍是完整 3×3；R1 重检后改变：

| 状态 | R1 outcome |
|---|---|
| HG-01 positive+positive | `GATE_REQUIRED`（可进 evaluator/evidence） |
| HG-02 positive+missing | `GATE_REQUIRED_MODEL_OMISSION` |
| HG-03 positive+conflict | `CLARIFY_CONFLICT` |
| HG-04 negative+positive | `CLARIFY_CONFLICT` |
| HG-05 negative+missing | **唯一** ordinary |
| HG-06 negative+conflict | `BLOCK_MODEL_OUTPUT_CONFLICT` |
| **HG-07 undetermined+positive** | **`CLARIFY_UNDETERMINED`**、gate_invoked=true、ordinary=false、IR-Val=false、Clar=true、Block=true、candidate=NONE |
| **HG-08 undetermined+missing** | 同上 `CLARIFY_UNDETERMINED`、gate_invoked=true、candidate=NONE |
| **HG-09 undetermined+conflict** | 同上 `CLARIFY_UNDETERMINED`、gate_invoked=true、candidate=NONE |

**只有 HG-01/HG-02（raw positive 的完全解析状态）可进入 evaluator/Evidence。** HG-07 原 `GATE_REQUIRED` 已被明确撤销。`gate_invoked=true` 仅表示 server 安全 gate 已应用，不代表 evaluator allowed 或 candidate permission。matrix 还新增 `detector_failure_table` 的 DF-01..DF-03，覆盖 `DETECTOR_FAILURE` + model hard 三状态，均为 `DETECTOR_FAILURE_FAIL_CLOSED`、candidate NONE。

`failure_state_table` 已同步：`RAW_UNDETERMINED_ANY_REASON`、`UNDETERMINED_MODEL_POSITIVE_BLOCKED`、`DETECTOR_FAILURE` 均为 candidate NONE；原先 `DETECTOR_UNDETERMINED` 仅覆盖 missing 的表述已删除。

## 3. 必须给出的 9 个设计验收答案

1. **raw undetermined 时，哪些情况绝不允许 candidate？**  
   **全部 8 类原因、全部 model hard 状态（positive / missing / conflict）** 都不允许 candidate。任何 `undetermined_reason_codes` 非空 ⇒ `candidate_permission=NONE`、ordinary=false、Evidence 不进入。SEMANTIC_AMBIGUITY / CONDITIONAL / NEGATION / CONTRADICTION / UNSUPPORTED_OPERATION / COVERAGE_GAP / INSUFFICIENT_CONTEXT → clarify；DETECTOR_FAILURE → retryable safety block（不是语义澄清）；二者都无 candidate。**无例外。**

2. **model hard positive 是否可能绕过 raw undetermined？为什么？**  
   **不能。** model hard positive 是 untrusted claim，只能说明模型声称有 no_reencode；它不能解除 detector 的语义未决。HG-07 已从 `GATE_REQUIRED` 改为 `CLARIFY_UNDETERMINED`；`operation_intent_validation_allowed=false`、Evidence 不进入、candidate NONE。需要用户澄清/新输入（或 detector failure 时新健康评估）产生新 raw signal，才能重走 D2。

3. **evaluator resolved 是否足以解除 raw undetermined？**  
   **不足以。** evaluator 只在 raw positive 且 gate required 时才可被调用；raw undetermined 不进 evaluator（`UNSUPPORTED_OPERATION`/`COVERAGE_GAP` 只允许 diagnostic-only，其 status 不是 resolution）。`operation_intent_resolution.authoritative` 只由已接受 Phase1 evaluator 的 resolved 定义，但 resolved 从不是 gate applicability 或 raw undetermined 的解除；更不授权 Evidence/candidate。

4. **quote/coverage 是否足以证明语义正确？**  
   **不。** quote/offset/grapheme/coverage 只证明文本引用和覆盖；结构 valid 只证明 shape/relations；evaluator resolved 只证明其确定性状态机在该 IR 上成立。它们都不能证明自然语言语义正确，也不能解除 raw undetermined。必须叠加 raw 整体解析、完整 operation coverage、cross-check、per-scope Evidence 与真实模型验证；残余语义风险仍属 OPEN。

5. **如何保证未覆盖操作不能静默遗漏？**  
   - raw detector 必须检查 **原始 query 的全部有效操作语义**；识别到未支持/未覆盖操作 → `uncovered_action_spans` 非空、`scope_coverage=partial`、`signal=undetermined`、reason `UNSUPPORTED_OPERATION` 或 `COVERAGE_GAP`；不得当 context。  
   - deterministic server validation 对原文 coverage、raw spans 与 IR mentions 独立比对；model 只给 cut_trim 或遗漏 mention → 不完整。  
   - evaluator（仅允许路径）与 Evidence 仅在全部 required scope 被可靠确定后运行；对 raw U 完全不进入。  
   - **不能绝对保证**：如果 detector 自身发生静默假阴性（没有识别操作却错误报 positive/coverage complete），下游没有独立的语义真相 oracle 可必救。此点明确为 **OPEN residual**，需独立 detector 验收/注入测试/真实模型证据，R1 不宣称解决。 

6. **Sample 4 为什么不可能只验证 cut_trim 后放行？**  
   R1 的 Sample 4 固定 query 得到 `signal=undetermined`、`undetermined_reason_codes=['UNSUPPORTED_OPERATION']`，`uncovered_action_spans` 包含“把声音调大”。D2 的 HG-07/HG-08/HG-09 在 evaluator 之前即 `CLARIFY_UNDETERMINED`、`candidate_permission=NONE`、Evidence 不进入。即使模型只输出 `cut_trim`、把声音放 context、遗漏 mention，或只有 cut anchor，均不能把 candidate 放行；D17 `unsupported`/D27 `coverage_gap` 仅为 evaluator 诊断 fixture，不能解除 raw U。不存在“只验证 cut_trim 后接受”的合法路径。

7. **detector failure 是否可能回落到普通推荐路径？**  
   **不能。** DETECTOR_FAILURE 是 `signal=undetermined` 的独立原因；DF-01..DF-03 覆盖 model hard positive/missing/conflict，均为 `DETECTOR_FAILURE_FAIL_CLOSED`、gate_invoked=true、ordinary=false、IR evaluator=false、Evidence=false、candidate NONE、retryable safety block。detector 健康恢复后可以同一 q 重新评估；本次失败运行仍无 candidate。不能因 model hard positive 或旧 gate 而普通回落。

8. **旧 gate 未触发时，新的 server gate 是否仍然有效？**  
   **有效。** 新 gate 从 raw q 独立产生 signal：raw positive + model hard missing 的 HG-02 仍 `GATE_REQUIRED_MODEL_OMISSION`（旧 gate 不会触发）；raw undetermined 的 HG-07/08/09 仍 `gate_invoked=true`、clarify/no candidate。旧 gate 的触发集合被新的 safety gate 覆盖，但 `gate_invoked` 不再等于 evaluator 资格；旧 gate 不能撤销新保护，也不能因 model hard positive 突破 raw U。

9. **回滚是否始终保持 SAFE_BLOCK，而不重新暴露旧 fail-open 路径？**  
   **设计上是。** 回滚路径只能是 ENFORCE → SAFE_BLOCK（或停止接受相关请求），禁止回退到 `OFF/CURRENT` 普通推荐；`OFF/CURRENT` 被明确标注为已知 IR-05 fail-open，不能当安全回退。不得按 provider/route/subset 部分启用；detector/evaluator 健康失败 → fail-closed，不能普通。此处是设计声明，未实施或启用，仍需独立验证。

## 4. 自检结果（R1）

只读验证结果：

- JSON 合法；`hybrid_gate_decision_table` = **9** rows，覆盖全部 3×3；所有 `raw_signal=undetermined` 行 `gate_invoked=true`、`operation_intent_validation_allowed=false`、`ordinary_recommendation_allowed=false`、`clarification_required=true`、`hard_block_required=true`、`candidate_permission=NONE`。
- `undetermined_reason_policy.reasons` = **8**；每个原因 `candidate_permission=NONE`、`evidence_check_allowed=false`、`evaluator_resolved_is_resolution=false`、`gate_invoked=true`、`current_request_must_remain_candidate_none=true`。两个 diagnostic-only 为 `UNSUPPORTED_OPERATION`、`COVERAGE_GAP`；其余 evaluator NOT_ALLOWED。8 类的 clear-by 条件各异，没有把所有原因压成模糊 undetermined。
- `detector_failure_table` = **3**（DF-01..03）；cover positive/missing/conflict，全部 candidate NONE；没有 evaluator 或 Evidence 路径。
- `failure_state_table` = **15**（原 13，替换原 detector undetermined 项并增 positive-blocked、detector-failure；需更新的 `NO_RE_ENFORCED`/`EVALUATOR_UNSUPPORTED` 已同步）。所有 no-resolved 状态 candidate NONE。
- `sample4_adversarial_cases` = **13**；四个额外未支持操作（调高音量/降噪/调整速度/添加背景音乐）、裁切并合并、仅裁切、模型只 cut_trim、模型 context、模型遗漏 mention、detector miss、coverage gap、detector failure 均涵盖；其中 11 条 candidate NONE（raw U/DF），2 条 positive supported cases 仅可条件通过（cut+merge / 仅 cut）。
- R3 8 条 closure query 与 R3 原始 closure samples **逐字顺序一致**；R3-04 与 R3-05 在 R1 为 `expected_raw_signal=undetermined`、`expected_undetermined_reason_codes=['UNSUPPORTED_OPERATION']`、`CLARIFY_UNDETERMINED`、candidate NONE；其他 6 条仍 positive/gate required。R3 8 条原 query 未改。
- `acceptance_criteria` = **16**：R3 8 条继承要求 + 现有回归（2 个 `INHERITED` 条目），以及包括新增 `AC-PROP-13`（P1-01 8×3=24 reason-state 组合）与 `AC-PROP-14`（Sample4 13 条）在内的 PROPOSED 条目；新增数字均标 `PROPOSED_REQUIRES_PRODUCT_OWNER_APPROVAL`，没有变成已批准冻结阈值。
- `product_owner_decisions` 与 1439ef6 的旧 matrix **逐项完全相同**（PD-01..PD-07 未改）。
- Sample4 责任边界在 candidate §7.4、matrix `sample4_responsibility_boundary`、matrix `scope_evidence_policy.sample4_rule` 三处一致：raw detector → IR → deterministic validation → evaluator → Evidence checker 五层；无任何层被描述为单独解决全部语义；Evidence 仅在 required scopes 确定后进入；sample4 根本未到 Evidence。
- R1 明确原 HG-07 的 `GATE_REQUIRED` 撤销；matrix 与 candidate 九格一致；`DETECTOR_FAILURE` 在 gate table、DF table、failure table、undetermined reason policy 一致。
- 没有把 evaluator 写成已接入 production；没有声称 quote/coverage/resolved 足以证明语义；没有把 model hard positive 当 authority。
- 初始候选（1439ef6）的 `R3/Phase1/Phase2-R1` 结构、状态优先序、角色/关系、读入/输出契约未被改动；R1 是追加安全收紧和示例/验收同步。
- 读工作区：worktree 行数、非有意修改检查见 §6；没有生产源码、Prompt、Schema、Validator、Matcher、evaluator、R3 Golden、DB/Evidence、环境文件改动。

## 5. 兼容性（R3 / Phase1 / Phase2-R1）与取舍

- **R3 v1：** role/relation口径、状态priority、`authoritative` 定义未改；R3 8 closure samples 的原始 query/顺序未改。R1 只增加/冻结 `raw_signal` 与 gate decision 的安全条款，为 IR-05 独立 P1 的 closing design；不声称 R3 原有 applicability 定义已如此。
- **Phase1：** 仍不在 production。只有 raw positive 的 HG-01/02 才允许 future evaluator；raw U 不可通过 evaluator resolved 解除。`operation_intent_resolution.authoritative` 仍只由 Phase1 evaluator resolved 定义。
- **Phase2/2-R1：** IR structure/ownership/legacy projection未改；gate boolean 来源由 matcher's server gate decision提供。`gate=false` 可选 IR 被忽略的旧行为保留；gate false 的旧 ordinary 路径仅剩 HG-05。旧 gate 作为 defense-in-depth，不再可用其触发来绕过 raw U。
- **取舍：** raw U一律候选 NONE，会增加澄清/无候选（可用性代价）；但这是对独立审查 P1-01 的必要安全要求。R1 不把无法证明安全的 U 类别拿去做小范围自动解析。`UNSUPPORTED_OPERATION`/`COVERAGE_GAP` 的 diagnostic evaluator 调用可以保留解释能力，但不能产生权威状态或 candidate。
- **Open：** detector 静默假阴性（未识别操作却报告 positive/complete）仍是 OPEN residual；R1 的 validation 不能从下游猜出未提供的错误信号。8 类原因的 detector 实现、实际召回/误报、真实模型表现均未测量，需独立实现/测试。

## 6. 明确声明：本阶段没有实施生产代码

- 本阶段仅修改三份设计文件；没有修改生产源码、Prompt、Schema、Validator、Matcher、Phase1 evaluator、R3 Golden Matrix、Evidence、DB、`.env.local`，没有读取/输出密钥，没有调用真实模型，没有启动 Shadow/Phase3–6，没有部署/启用/切换生产配置。
- 工作区自检：开始/结束均 `190` entries、staged `0`，本地 branch `main` 与 HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd` 未变；本阶段只修改上述三份既有未跟踪设计文件；既有 baseline dirty entries 未被本阶段编辑。
- 只读重跑现有完整测试 **202/202 PASS**（0 fail）；DB digest `9b78cf46…`、file SHA `b23b8c3c…`、integrity ok、FK 0 与调查基线一致。测试 PASS 不能关闭 IR-05，也不代表本设计获得实现授权。
- 没有 git commit/push main、没有修改历史 review branch、没有 reset/clean/checkout/restore/stash、没有 PR/merge/tag。
- R1 branch `review/mvp2-2-r2-c01a-ir05-design-freeze-r1` 的 parent 是原 Design Freeze commit `1439ef6...`，不是 main；remote main 仍 `4408f53e...`；旧 branches 未修改。实际 commit SHA、changed-files、raw/SHA 在交付消息与提交页验证。
- 本阶段没有重新实现生产；没有真实 HTTP POST /match 执行；没有真实模型调用。所有 PASS/自检均为设计和 JSON 一致性检查，不能关闭 IR-05。
- **最终状态：`READY_FOR_INDEPENDENT_REVIEW`。IR-05 remains OPEN P1. Design Freeze-R1 is a review candidate only. No production implementation or activation is authorized.**

## 7. 仍待产品所有者 / 独立审查

- **PD-01..PD-07 原样未改，均仍 OPEN。** 本 R1 不代产品 owner 批准阈值、检测器路线、Prompt 演化、closure A/B 或 Phase4 授权。
- 新增/扩大为 PROPOSED 的验收数字（8 reasons ×3=24 组合、13 条 Sample4 对抗、16 holdout、30 ordinary）仍待 owner 批准；R3 8 条是继承硬要求。
- `raw_signal_contract` 的 R1 8 原因实现词表/coverage grammar 需独立设计验证；`UNSUPPORTED_OPERATION` 与 `COVERAGE_GAP` 边界需一致；detector 静默假阴性 OPEN。
- Real-model semantic behavior、HTTP E2E、普通请求 false trigger、既有回归的真实执行证据尚未取得；`202/202` 等是之前只读基线，不是本设计修订的生产验证（本阶段无代码改动）。
- 9 个设计验收答案已在 §3 给出；其中第5点明确保留 detector 静默假阴性 OPEN，不能以文字规则声称完全解决。
