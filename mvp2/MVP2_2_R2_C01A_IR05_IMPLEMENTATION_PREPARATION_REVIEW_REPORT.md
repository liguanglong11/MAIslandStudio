# MAIsland Studio — R2-C-01A IR-05 Implementation Preparation Review Report

日期：2026-12-16（Asia/Shanghai）  
阶段：**IR-05 Implementation Preparation（只读实施准备）**  
**完成状态：`READY_FOR_INDEPENDENT_REVIEW`**

设计基线：IR-05 Design Freeze-R1 — `06dcc25f9021070f3a55071cc60274a8990986d6`，parent `1439ef6b593840d0db73a3850baad5267a720017`。  
原始 main 基线：`4408f53e44fd022897c2114587c8da8213cec19d`。  
修订：**Implementation Preparation-R1**（parent `2b9394966483b11fe22a88dac385dd4346f8cd06`） — 仅 R1-01/02/03。

**IR-05 remains OPEN P1. No production implementation or activation is authorized.**

> **AUDIT BOUNDARY — 当前生产源码存在于本地未提交工作区，远端 main 不包含完整生产源码。** 报告中的源码路径/行号/SHA 只对应记录时点的本地快照，不是远端 main 的源码版本。已发布的设计/准备文档 commit、当前本地生产源码快照、当前 dirty worktree、历史 review branches 是不同层次。后续 Phase4 实施前必须重新只读审计当时本地源码；SHA/行号/调用路径变化必须更新映射；不得 commit/push 当前 dirty worktree 作审计基线，不得复制整个 repo 或改历史 review branch。

这是实施准备的自检报告，不是独立验证通过，不是产品所有者审批，不是 Phase4 实施授权，也不是 IR-05 关闭。

## 1. 交付与 SHA-256

| 文件 | 行数 | SHA-256 |
|---|---:|---|
| [MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_PLAN.md](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_PLAN.md) | 444 | `4ae465619490693c59386e227f85aa1ff779e3638dda89b2f50915eac1a53357` |
| [mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/acceptance/mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json) | 1,860 | `055cc93a86e2730d0377599803f5f352e7a6756ab9d3b033060e6dc64858594e` |
| [MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md](/Users/wang/Downloads/万事岛MAIslandStudio/mvp2/MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md)（本文件） | 发布消息给出 | 发布消息给出 |

本阶段只新增上述三份准备文件，未修改生产代码。branch/commit SHA、parent、raw link、changed-files 和 main 前后核对在最终交付消息与提交页列出。

## 2. 自检结果

只读、可复算：

- JSON 合法。matrix 的顶层 keys 含 source snapshot、20 条 source audit、4 个方案、coverage contract、diagnostic isolation、23 条 file_change_plan、dependency graph 14 edges（含 HG-05 ordinary node，N-DIAG 不在 request graph）、atomic activation、18 条 acceptance matrix、enforce_definition、enforce_gate_branch_paths、hg05_path_contract、audit_boundary、revision_record、thresholds、closure_levels、10 条 open_risks、8 条 product_owner_decisions。
- 源审计覆盖了任务点名的文件：`matcher.mjs`、`output-validator.mjs`、`operation-intent-contract.mjs`、`match-output-schema.mjs`、旧 `operation-intent.mjs`、`constraint-check.mjs`、`prompt.mjs`、`groundModelOutput`、`matchNeed`、`isOperationIntentGateApplicable`、`deriveOperationIntent`、旧 no-reencode gate、最终 candidate/Evidence 过滤、测试与历史材料。全部可读，无 **BLOCKED/UNKNOWN** 必需读取项。
- 核对事实：remote main `4408f53e…` tree 只有 `README.md`；当前本地 `main` HEAD `98acba8a…`，worktree 190 entries、staged 0；source SHA snapshot 与文件行数已记录；生产源码未在 remote main。
- 只读重跑当前基线 **202/202 PASS（0 fail）**，DB digest `9b78cf46…`、file SHA `b23b8c3c…`、integrity ok、FK 0，与调查基线一致。这只是基线，不是新实现的验收结果。
- matrix `acceptance_matrix` **18** 条均 `PLANNED_NOT_RUN`；新增 AP-17（HG-05 ordinary no-evaluator 独立验收）与 AP-18（九条 Gate branch path 完备/唯一验收），尚未执行任何 AP 计划测试。
- matrix `options` 4 个：OPT-1 规则 core、OPT-2 模型 structured、OPT-3 guarded hybrid（推荐目标）、OPT-4 双重规则共识；11 个必需比较维度均有字段。
- source audit 20 条均有 file/lines/symbol/io/finding。重要行号与生产现状一致：matcher gate predicate `:89-90`、old gate `:98-117`、ground check `:24-69`、final filter `:47-55`、output validator gate `:164-199`、contract `:360-433`、Phase1 evaluator `mvp2/src/operation-intent.mjs:148-351` 无 production caller。
- R3 8 条 closure samples 与 R1 的 8 类 undetermined、Sample4 13 条、8 reasons ×3 model states、16 holdout、30 ordinary 都在 acceptance/source mapping 中被交叉引用；没有把 static Prompt、Forced-IR、Fake Provider 或单元测试冒充真实模型证据。
- `thresholds` 明确区分 `INHERITED_FROZEN`、`DESIGN_R1_REQUIRED`、`HARNESS_PROPOSED_NOT_APPROVED`、`PENDING_PRODUCT_OWNER`；本文件没有批准任何样本量、误报率、召回率或上线阈值。
- 自检无 self-blocking 缺陷；但有 OPEN risks 需要独立审查/owner 决策（见 §5–6）。因此状态只到 READY，不是 accepted。

## 3. A 总结：Raw Detector 比较与推荐

**推荐 OPT-3 Guarded Hybrid**，但首要实现只采用其确定性 core（OPT-1）。

- **OPT-1** 纯规则/词典 + coverage ledger：无模型依赖、可审计/可属性测试、SAFE_BLOCK 简单；弱点是习语、隐含/新表达、跨语言；全覆盖不可证明。它是强制 core。
- **OPT-2** 模型辅助 structured recognition 单独使用：不可作为 authority。它会重演“模型可以漏/谎报语义”的问题，且 prompt injection、模型漂移、可用性/成本都不利。不能作为唯一 detector。
- **OPT-3** 推荐目标：规则 core 是唯一可给 positive/negative 的部分；独立 LLM auditor 只能提出 “suspected unresolved span”，经 server 确定性校验后**只能把结果降为 undetermined**，不能升级、不能进 Evidence；auditor 是可选的后续设计修正，首期不要实现/启用。
- **OPT-4** 双重规则共识：共享盲点、维护加倍，仅算合理研究备选，不推荐第一实施。

**Coverage definition**（matrix `coverage_contract`）：以 grapheme cluster 为单位；除 Unicode White_Space 与 P* 标点外，每个 grapheme 必须被唯一归入 10 类批准类别；`coverage.complete` 为真才可 positive/negative；任何残差/未分类内容→`COVERAGE_GAP`（或明确未支持→`UNSUPPORTED_OPERATION`）；**没有万能 context**；所有有效 operation 语义（含隐式、动作式名词、connector 后动作）必须覆盖；lossless/quality-only 不是 no_reencode。 

**关键诚实结论：** coverage ledger 不是语义真理证明。若规则把未覆盖操作错分为 filler/context 并声称 complete，当前下游没有独立 oracle 可必救。此语义假阴性是 **OPEN P1 残余**（matrix OR-01 / AP-14），不能通过“加长词典”宣称解决。需独立 blind audit、注入 false-negative 测试、人工复核排队和 owner 知情接受。 

Version/observability/failure 的安全要点已写：detector_version+grammar/lexicon hash、不可远程热更、任何异常/超时→DETECTOR_FAILURE→candidate NONE、日志指标、抽样人工复核不回写授权、词表变更需永久 regression+独立审查。

## 4. B 总结：Diagnostic-only 首期完全离线（R1-02）

**R1-02 首期明确采用：**

> `diagnoseOperationIntent` 是独立离线诊断接口；不由 `/match`、`matchNeed`、`groundModelOutput` 或任何生产请求路径调用；不参与 Gate 决策、不参与 Phase1 evaluator 输入，不产生 authoritative resolution、required scopes、Evidence eligibility 或 candidate permission。**首期不实现在线 LLM auditor，任何模型不能升级 raw signal；诊断接口异常不影响生产路径（生产路径不调用它）。**

接口级设计已写 matrix `diagnostic_isolation`：

- 新 `ir05-raw-signal.mjs`、`ir05-gate.mjs`、`ir05-authoritative-evaluator.mjs`、`ir05-diagnostic.mjs`、`ir05-policy.mjs` 的职责/允许导入/禁止导入/输出类型。`ir05-diagnostic.mjs` 明确为 **offline only**；**没有生产 request graph 节点/边**，不被 Matcher 消费。
- `ir05-authoritative-evaluator.mjs` 是**唯一**允许 production import/call Phase1 `evaluateOperationIntent` 的 adapter。调用前置：gate_required=true、raw_signal=positive、base clarity=clear、IR contract ok、无 undetermined reasons；最多一次/请求。
- `decideHybridGate` 的决策对象带 module-private brand；adapter 输出 `AuthoritativeOperationResolutionEnvelope` 带不可由普通对象伪造的 brand。`groundModelOutput` 必须显式接收并通过 `isAuthoritativeOperationResolution` 检查的品牌对象，`status!=='resolved'`/无 brand/普通对象/诊断报告均拒绝。无任何自动 fallback。
- Diagnostic report = `kind:'IR05_DIAGNOSTIC_REPORT'`、`diagnostic_only:true`、`candidate_permission:'NONE'`、`evidence_eligible:false`、`authority:'none'`；禁止含 `authoritative`/`required_scopes`/`excluded_scopes`/`operation_intent_resolution`/Phase1 `status`。只能读 query + 结构观察，不能拿 DB/evidence/candidate。
- **raw undetermined 是否有 Phase1 evaluator 调用例外：NO（生产 0 例外）**。`UNSUPPORTED_OPERATION`/`COVERAGE_GAP` 的 diagnostic-only 首期只在独立离线 analyzer；**不进入生产 request path**、不改变 candidate 权限。
- 静态 import/调用检查 + type guard + runtime tests 将防误用。JS 同进程 brand 不是安全沙箱（已记录为 OR-07）；它是事故防误用，不是恶意代码隔离。

**独立审查：** R1-02 已把首期边界定为离线（不再是待选方案）；仍请独立审查确认（IPOD-08）。未来若将诊断能力纳入生产链路，必须另行设计、审查和授权；本 prep 不授权。

## 5. C 总结：文件级改动与回滚

**建议文件改动**（matrix `file_change_plan` 23 条含测试）：

- NEW：`mvp1/src/ir05-raw-signal.mjs`、`ir05-raw-grammar.mjs`、`ir05-gate.mjs`、`ir05-authoritative-evaluator.mjs`、`ir05-diagnostic.mjs`、`ir05-policy.mjs`。
- MOD：`mvp1/src/matcher.mjs`（raw 先于模型，U 短路，server gate，**HG-05 ordinary grounding 独立路径无 evaluator**，gate required 时 requireIR + adapter + evaluator scopes/effective hard，SAFE_BLOCK）、`prompt.mjs`（`operationIntentRequired` 由 server 给，而不是模型 hard）、`output-validator.mjs`（gate 从 server 来、`requireOperationIntent:true`，旧 predicate 不再作 gate 来源）、`mvp0/src/app.mjs`/`server.mjs`（安全错误映射、mode 注入）。
- UNCHANGED：Phase1 `evaluateOperationIntent`、`operation-intent-contract.mjs`、`match-output-schema.mjs`、`constraint-check.mjs` 函数职责、旧 `operation-intent.mjs`（legacy only，不进新 gate authority）。
- Explicit: `operation_intent` 已有 optional schema 无需全局 required；Prompt 文本必须改（`prompt.mjs:59/65` 当前依赖模型 hard，恰好会让 raw-positive/hard-missing 没有 IR）。旧 Prompt/model 在 gate required 无 IR 时必须 no candidate，不得旧 gate 救回。现有 `r2c01a-phase2-r1-contract-fixes.test.mjs:190,215-216` 等旧断言会按实现显式更新，不能声称 202/202 原样不变。
- No DB/Evidence/Schema migration；历史请求不重写；无新 Evidence。
- 原子启用：`raw-signal + Hybrid Gate 九分支路由 + HG-05 ordinary grounding path（normal constraints/Evidence/final filter，无 evaluator） + prompt flag + validator gate + HG-01/02 authoritative adapter/Phase1 call + evidence scope + SAFE_BLOCK wiring` 一个 release 同批；禁止逐组件/按 provider/route 部分启用。**ENFORCE 定义 = 所有请求过 Hybrid Gate；不是所有候选必须经过 Phase1 evaluator。**
- 模式只 **ENFORCE / SAFE_BLOCK**；无 OFF/CURRENT runtime。SAFE_BLOCK 在候选逻辑之前全局阻断，所有 `/match` candidate NONE 或安全错误；无 ordinary fallback。回滚只能切 SAFE_BLOCK/停服务，不能回老 fail-open；未知/缺失 mode 不静默 legacy；代码回滚须保留等价 fail-closed guard。具体 503 vs 结构化 clarify、absent-mode 配置由 owner 决定（OR-10/IPOD-05）。

## 6. OPEN、取舍与产品决策

主要 OPEN：

- **OR-01** detector semantic false negative：不能消除；独立盲审/注入/owner 接受。 
- OR-02 ordinary false positive/UX；**OR-03 首期诊断完全离线已按 R1-02 定（待 review 确认）**；OR-04 Prompt/旧模型可用性；OR-05 valid IR/evaluator resolved 仍可能语义误读；OR-06 sample size/无真实模型证据；OR-07 JS brand 非 security boundary；OR-08 lexicon drift; OR-09 log/隐私/人工复核；OR-10 SAFE_BLOCK 接口/配置未定。
- 未真实模型测试、未真实 HTTP server 执行；AP-01..18 只是 planned，不是已通过。已有 baseline 202/202 仅是只读回归。

**产品决策**：IPOD-01 是否授权 Phase4 实施范围；IPOD-02 是否接受推荐 OPT-3（auditor 是否首期—建议不进首期）；IPOD-03 coverage/lexicon/阈值/审计；IPOD-04 Prompt 变更与测试更新；IPOD-05 SAFE_BLOCK/配置；IPOD-06 残余风险接受；IPOD-07 真实模型验证授权/预算；IPOD-08 确认 R1-02 首期完全离线边界（未来生产化另行授权）。**均未批准。**

**设计取舍摘要：** 采用确定 deterministic core 而非模型作为新 authority；把 unknown 当 U 而非 negative；拒绝任何“没有旧 gate 触发就 ordinary”的心理；拒绝只让 evaluator/quote/coverage 解除 raw U；拒绝 partial rollout。严格遵守 R1。

## 6.1 修订前后关键字段对照（parent 2b939 → R1）

| 关键字段 | Before（parent `2b939…`） | After（本 R1） |
|---|---|---|
| `atomic_activation.modes[ENFORCE].behavior` | “full pipeline; candidate only via gate required → evaluator resolved → evidence; all failure states no candidate” — 把 HG-05 ordinary path 排除在候选路径之外 | 所有请求经过新 Hybrid Gate；**HG-01/02** evaluator→per-scope evidence；**HG-03/04** clarify；**HG-05** ordinary grounding **无 Phase1 evaluator**但必须 normal constraints/Evidence/final filter；**HG-06** block；**HG-07/08/09** clarify；**SAFE_BLOCK** 全局。明确 “must NOT mean all candidates must pass Phase1 evaluator” |
| Gate branch mapping | prep matrix 没有逐 HG 的 enforced path 对照；plan 的伪代码只写 “gate required else ordinary” | 新增 `enforce_definition`、`enforce_gate_branch_paths`（9 个分支）、`hg05_path_contract`；plan §5.1 switch 明确，逐 HG 唯一后续；新增 AP-17/18 |
| `dependency_graph` | 无 `N-ORDINARY` 节点；旧 `N-DIAG` 边指向无效字符串 `N-RAW? no: offline only` | 新增 `N-ORDINARY` 节点及 N-GATE→N-ORDINARY→N-EVIDENCE/N-MATCHER 边；`N-DIAG` 标记 `offline_only:true`、从 request graph 删除边；`offline_only_nodes=['N-DIAG']` |
| `diagnostic_isolation.allowed_calls` | `any production request path → diagnoseOperationIntent` 标为 “optional operational diagnostics outside gate … recommended not call” | 生产请求路径 `diagnoseOperationIntent`: **FORBIDDEN**；只有 OFFLINE diagnostic tooling；`first_phase_offline_only:true`、`online_llm_auditor_in_phase4a:false`、`production_request_path_integration:'NONE'`；production call graph 无 diag |
| `atomic_activation.must_enable_together` | 无 `N-ORDINARY` | 增加 `N-ORDINARY`；`activation_scope` 明列 all nine gate branch routing + HG-05 ordinary + evaluator/evidence + SAFE_BLOCK |
| `audit_boundary` / `source_snapshot` | 有 source snapshot 局部说明，但没有独立显眼结构 | 新增 `audit_boundary` six-layer statement + rules；plan header/§2.1、review header 加醒目声明；`source_snapshot.snapshot_scope='LOCAL AUDIT SNAPSHOT ONLY…'`；要求 Phase4 前重新审计/变化更新/不得把本地快照称 remote main 版本 |
| `acceptance_matrix` | 16 条（无 HG-05 独立验收） | **18** 条：新增 AP-17 (HG-05 ordinary, evaluator call=0, normal checks仍跑) 与 AP-18 (9 个 Gate branch path + SAFE_BLOCK 完备/唯一)；`required_coverage_map` 添加 `hg05_ordinary_grounding_path`、`enforce_gate_truth_table_unique_paths` |
| `thresholds` / `open_risks` / `recommended_option` | 阈值分类和原值、OR-03 旧 P2 待确认、无首期诊断字段 | 分类/原值不变；仅新增 `TH-DR-03`（Gate truth table/HG-05 设计要求，仍 DESIGN_R1_REQUIRED）；OR-03 更新为 R1-02 首期离线已定（待 review 确认）；`recommended_option` 加 `first_phase_online_llm_auditor=false`、`first_phase_diagnostic_integration='OFFLINE ONLY'` |

`revision_record.changed_top_level_fields` 列出上述机械传播字段（含因 IPOD-08 改为 R1-02 边界而变化的 `product_owner_decisions`）；**`unchanged_top_level_fields` 有 20 个**，包括 `options`、`coverage_contract`、`test_tiers`、`source_snapshot.source_file_sha256_linecount`、`closure_levels` 等。没有改动 Design Freeze-R1 的 Gate state 名、raw_signal/model_hard 枚举、各分支 candidate 限制或阈值数值；R3/Phase1 冻结合同亦未改。`added_top_level_fields` 仅 `revision_record`、`audit_boundary`、`enforce_definition`、`enforce_gate_branch_paths`、`enforce_non_negotiables`、`hg05_path_contract`。这是“只修复本轮三个指定问题”的可复核字段 diffs。

## 7. 兼容性

- R3 v1 role/relation/status priority/`authoritative` 只由 Phase1 `resolved` 定义：未有修改；91 Golden/14 property是冻结 regression。
- Phase1 evaluator 仍没有 production caller；本计划只设计新的受控 adapter，并未实际接入；`evaluateOperationIntent` 不得被修改。
- Phase2-R1 的 `validateModelShape(...,{query,gate_applicable})`、`validateOperationIntentContract` structured adapter 可复用；变化是 `gate_applicable` 由 server Hybrid Gate 提供，且在 gate required 时必须传 `requireOperationIntent:true`，missing IR 走 no candidate。旧 `isOperationIntentGateApplicable(requirement)` 只 legacy/诊断，不能再是 gate 来源；旧 `evaluateOperationIntentGate` 不进入新路径。
- `match-output-schema.mjs` 的 operation_intent 已 optional；不改结构，不声称 schema证明语义。旧 Prompt 文本必须按 server flag 改写（后续授权执行）。
- remote main 无生产源码，所有 source line refs 都是当前 local 未提交源码快照；本阶段没有 import/更改 commits。

## 8. 明确声明：本阶段没有实施

没有修改生产源码、Prompt、Schema、Validator、Matcher、Phase1 evaluator、R3 Golden Matrix、Evidence、DB、`.env.local`；没有读取/输出密钥；没有真实模型调用；没有启动真实 HTTP server 或 Shadow/Phase3–6；没有部署/启用/切换生产配置；没有 commit/push main、修改历史 review branch、reset/clean/checkout/restore/stash、PR/merge/tag。本阶段只新增三份准备文件；原 worktree 190 entries 的本地 source 未改。交付后只读核对：worktree **193 entries**（= 190 + 3 新文件）、staged 0、本地 `main` HEAD 仍 `98acba8a…`；既有 dirty source 未编辑。

**最终状态：`READY_FOR_INDEPENDENT_REVIEW`。IR-05 remains OPEN P1. No production implementation or activation is authorized.**
