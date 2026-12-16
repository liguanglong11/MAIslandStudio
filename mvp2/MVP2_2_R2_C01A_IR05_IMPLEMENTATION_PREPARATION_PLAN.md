# MAIsland Studio — R2-C-01A IR-05 Implementation Preparation Plan

日期：2026-12-16（Asia/Shanghai）  
阶段：**IMPLEMENTATION_PREPARATION**  
完成状态：**READY_FOR_INDEPENDENT_REVIEW**  
设计基线：**IR-05 Design Freeze-R1** — `06dcc25f9021070f3a55071cc60274a8990986d6`  
R1 parent：`1439ef6b593840d0db73a3850baad5267a720017`  
原始 main 基线：`4408f53e44fd022897c2114587c8da8213cec19d`  
修订记录：Implementation Preparation-R1（parent `2b9394966483b11fe22a88dac385dd4346f8cd06`）→ Implementation Preparation-R2（parent `0f957de348db60a4a01778047492f515b292348d`）→ **Implementation Preparation-R3（本文件，parent `ba780b9e6b29be7e86475224fe7d7eab3bf87016`）** — R3 仅补齐 Design Freeze-R1 DF-01～DF-03 Detector Failure 的独立验收合同（AP-28）；不改变九格表或任何 candidate 权限。

**IR-05 remains OPEN P1. This is implementation preparation only; no production implementation or activation is authorized.**

> **AUDIT BOUNDARY — 当前生产源码存在于本地未提交工作区，远端 main 不包含完整生产源码。**
> 本文所有源码路径、行号、SHA-256、函数调用关系既不是远端 main 的源码版本，也不能脱离本记录时点的本地快照使用。必须区分：已发布的不可变设计/准备文档 commit；当前本地生产源码快照；当前本地 dirty worktree；历史 review branches。后续 Phase4 实施前必须重新只读审计**当时**的本地源码；如 SHA、行号或调用路径变化，必须更新实施映射。**不得为了建立审计基线 commit/push 当前 dirty 工作区，不得复制整个仓库或修改历史 review branch 来解决审计问题。**

配套矩阵：[mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json](acceptance/mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json)  
自检报告：[MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md](MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md)

本文件只做技术准备、源码映射、方案比较、依赖与验收规划。**没有修改生产源码、Prompt、Schema、Validator、Matcher、Phase1 evaluator、R3 Golden、Evidence、DB 或 `.env.local`；没有调用真实模型、没有启动 HTTP server、没有启动 Shadow/Phase3–6。** 尚未批准任何样本量、误报率、召回率或上线阈值。

## 1. 执行摘要与建议

**推荐架构：OPT-3 Guarded Hybrid** — 以确定性的规则 + coverage ledger 作为唯一可授权 raw signal 核心；可选的独立 LLM auditor 只能提出“疑似未覆盖”并强制降级为 `undetermined`，不能把任何信号升级为 positive/negative，也不能绕过服务端确定性校验。第一阶段实现范围推荐只做 **OPT-1 确定性核心与全部 gate 接线**；LLM auditor 是后续、需单独设计修订/授权的增强项。 

R1 的硬约束在实施中按以下顺序落实：

1. **Raw detector 先于模型**。`q` 只 trim 一次；`deriveRawNoReencodeSignal(q)` 是 server-only、纯函数，模型输出永不进入 detector。
2. **全部 `raw_signal=undetermined` 在权威路径之前失败闭合**。8 类原因各自保留；不论 model hard positive/missing/conflict，均不调用 Phase1 evaluator、不进 Evidence、candidate NONE。`DETECTOR_FAILURE` 是 retryable safety block。
3. **只有 raw positive 的完全解析状态可进入受保护 evaluator/evidence；这不是唯一候选路径。** `raw positive + model hard missing` 仍 `GATE_REQUIRED_MODEL_OMISSION`，独立于旧 gate。**HG-05（raw negative + model hard missing）是 Design Freeze-R1 Gate truth table 明确允许的独立 ordinary grounding 路径：不调用 Phase1 OperationIntent evaluator，但仍必须走现有正常约束检查、Evidence grounding 与最终 candidate 过滤。ENFORCE 不等于“所有候选必须经过 Phase1 evaluator”。**
4. **R1-02：DIAGNOSTIC_ONLY 首期完全脱离生产请求链路。** `diagnoseOperationIntent` 是独立离线诊断接口，**不由 `/match`、`matchNeed`、`groundModelOutput` 或任何其他生产请求路径调用**；不参与 Gate 决策/Phase1 evaluator 输入，不产生 authoritative resolution、required scopes、Evidence eligibility 或 candidate permission。raw undetermined 时生产路径不调用 Phase1 evaluator、不产生候选。首期不实现在线 LLM auditor；模型不能升级 raw signal。Phase1 evaluator 的唯一生产入口仍是受控 `ir05-authoritative-evaluator` adapter。
5. **Prompt 的 IR 义务由 server 的 `operationIntentRequired` 决定**，不再由模型 `hard_constraints` 决定。否则 raw positive + model hard missing 的请求根本不会收到 operation_intent。
6. **Gate-required（HG-01/HG-02）path 的 Evidence 只看 evaluator 的 `required_scopes` 和 server effective hard constraints**；不是模型 `operation_scopes`。每个 required scope 必须有 same-tool、verified、appliesTo 匹配的 anchor；不得跨 scope 替代。**HG-05 ordinary path 使用其原有正常约束/Evidence 检查，不调用 evaluator，也不得生成 evaluator-derived required_scopes；它仍受普通 hard/evidence/final candidate 过滤约束。**
7. **原子启用 / 安全回滚**：`ENFORCE` 与 `SAFE_BLOCK` 两种运行模式；不得遗漏任何组件后在旧 fail-open 路径继续。`SAFE_BLOCK` 对 `/match` 一律不返回 candidate。旧 gate 不能撤销新的 server gate。
8. **ENFORCE = 每个 accepted normal `/match` request 都先进入 Hybrid Gate Dispatcher 恰好一次；Dispatcher 依据实际状态路由**，每个可判定分支只进入其允许路径。不是“所有候选必须经过 Phase1 evaluator”。HG-05 ordinary grounding 是明确允许的独立路径；HG-01/02 必须 evaluator+per-scope evidence；HG-03/04/06/07/08/09 不允许 candidate。**Raw U pre-model 短路发生在取得 model_hard_state 之前；不在该路径伪造 gate_invoked 或 HG-07~09。**

**三个关键问题的直接回答：**

- **A：如何避免 detector 自己漏掉操作却报 negative/coverage complete？** 设计定义 covered grapheme 的覆盖 ledger：每个非空白、非 Unicode P* 标点的字素必须被唯一分配给批准类别；未覆盖/未分类/未知动作槽 → `COVERAGE_GAP` 或 `UNSUPPORTED_OPERATION` → undetermined，不得 negative；没有 “context” 万能桶。**这不能消除“规则把操作错分为 filler/context”的语义假阴性**：那仍是独立 OPEN 残余，必须由独立 detector 验收、注入测试、盲审/人工复核和产品所有者知情接受处理，不能声称安全闭环。
- **B：diagnostic-only 与 Phase1 evaluator 如何隔离？** 独立诊断分析和冻结 Phase1 evaluator 是两个 API：`diagnoseOperationIntent` 不能导入/调用 evaluator，只可做结构/观察性诊断，输出字段不能包含 `authoritative`/`required_scopes`/`operation_intent_resolution`；Phase1 evaluator 只由一个受控 adapter 在 raw positive、gate required、base clarity clear、IR contract valid 之后调用，返回值必须带不可伪造 capability brand 才可被 `groundModelOutput` 接受。raw undetermined 无任何 evaluator 调用例外。
- **C：生产实施和回滚如何形成完整方案？** 见 §5：明确的文件/函数改动、依赖图、单批启用集合、Prompt+Matcher+Validator+adapter+evidence 同批、`SAFE_BLOCK` 入口阻断、无旧 mode、必须保留安全 guard 的代码回滚。**不需要 DB/Evidence/Schema 迁移**；历史请求不重写。

**本阶段结论：** `READY_FOR_INDEPENDENT_REVIEW`。这不是实施授权，不是 IR-05 closed。

## 2. 真实源码/证据边界与当前架构审计

### 2.1 先区分五种“真相来源”

| 来源 | 本阶段查出的事实 | 对实施的含义 |
|---|---|---|
| remote main `4408f53e…` | tree 只有 `README.md`（无生产源码） | **不能假设 remote main 含完整代码**；不能靠它重建源码基线 |
| 历史 review commits | R3 `7f6f…`、Phase1 `b46d8…`、Phase2 `7d800…`、Phase2-R1 `80a2a…`、调查 `1bff90…`、Design R1 `06dcc…` | 用于已接受的合同/设计引用；不是当前完整可运行源码快照 |
| 当前本地未提交工作区 | `main` HEAD `98acba8a…`；190 worktree entries、staged 0；生产源码是本地 dirty/untracked | 本审计的代码行号/SHA 都以本地实际文件为准；不在本阶段编辑、提交任何生产源码 |
| 已接受设计文档 | Design Freeze-R1 / R3 / Phase1 / Phase2 | 设计约束，不等于生产已实现或已接受风险 |
| 代码功能真实状态 | `evaluateOperationIntent` 目前没有生产 caller；旧 gate 仍走模型 hard 条件；无 raw detector 模块 | 不得把 design 里未来接口写成现有接口，也不得把 evaluator 写成已接入 |

**审计边界重申：** 下述本地快照的路径/行号/SHA 不是 remote main 源码版本；remote main tree 仅 `README.md`。后续 Phase4 实施前必须重新只读审计当时的本地源码；若 SHA/行号/调用路径变化，必须先更新实施映射；不得 commit/push 当前 dirty worktree 作审计基线，不得复制整个 repo 或改历史 review branch。

本阶段实际读取的关键源码 SHA-256 见 matrix `source_snapshot.source_file_sha256_linecount`。全部请求审计文件可读；无缺失核心文件。`mvp1/src/operation-intent.mjs` 实际存在（246 行）。**没有 BLOCKED/UNKNOWN 的必需读取项**；唯一重要边界是“remote main 不是 production source”，已明确记录而非猜测。

### 2.2 当前调用顺序与责任

```
POST /match (mvp0/src/app.mjs:62-81)
  → matchService.match(need) (mvp0/src/server.mjs:29)
  → validateNeed (mvp1/src/matcher.mjs:11-17)
  → buildMatchMessages(q,catalog) → provider.complete → parseModelJson (matcher:79-84)
  → gateApplicable = isOperationIntentGateApplicable(parsed.requirement) (matcher:89; output-validator:41-47)
  → validateModelShape(parsed,{query:q,gate_applicable}) (matcher:90; output-validator:74-215)
       └─ gate true: field ownership + validateOperationIntentContract(requirement,{query,gate_applicable:true})
            → evaluator_input (mvp1/src/operation-intent-contract.mjs:360-433)
       └─ gate false: optional IR ignored (output-validator:164-199)
  → if clarity=clear and model hard includes no_reencode: (matcher:98-101)
        evaluateOperationIntentGate(q, model requirement.operation_scopes) (matcher:103; old module:232-246)
        → failure: clarity=needs_clarification / candidates [] ; success: groundModelOutput
  → otherwise groundModelOutput (matcher:112-115; :24-69)
       → checkHardConstraints(model hard, evidenceRows, {operation_scopes:model requirement.operation_scopes}) (:41-44)
       → if model hard includes no_reencode: filterEvidenceForOperationScopes(evidenceRows, model operation_scopes) (:51-55)
       → accepted candidate reason/evidence (:56-67)
  → candidateList = grounded.accepted if clarity=clear (matcher:119)
  → {requirement,candidates,insufficient_reason,rejected_count,meta} (matcher:126-131)
```

**关键现状（审计结论，不是计划）：**

- `gateApplicable` 在 `matcher.mjs:89` 由 **模型的 `clarity` + `hard_constraints`** 派生；`isOperationIntentGateApplicable`（`output-validator.mjs:41-47`）没有 raw q 参数。R1 IR-05 的根因仍在此。
- 旧 no_reencode gate 仅当模型 hard list 命中 `no_reencode` 才进入（`matcher.mjs:98-101`）；否则 `matcher.mjs:115` 调 `groundModelOutput`，候选可被接受。即使 Phase2 IR 合法，`gate_applicable=false` 时它也被忽略（`output-validator.mjs:164-199`）。
- `groundModelOutput` 的 `checkHardConstraints` 接收的 `constraints` 与 `operation_scopes` **都来自模型 requirement**（`:41-44`）；过滤也在模型 hard 命中 no_re 后才执行（`:51-55`），并且用模型 `operation_scopes`（`:54`）。没有 server-derived `required_scopes`。
- `validateModelShape` 的 `gate_applicable` 是 caller-supplied boolean（`:168-199`），当前 matcher 给它的值仍是模型派生。它支持 `requireOperationIntent` 但 **matcher 当前未传**；当前旧测试明确断言“missing IR keeps old gate behavior”(`r2c01a-phase2-r1-contract-fixes.test.mjs:181-194`)。
- `validateOperationIntentContract` 只返回 `evaluator_input` / `legacy_projection`（`operation-intent-contract.mjs:360-433`），**不调用 evaluator**；其 `ok:true` 仅代表结构可准入。`validateModelShape` 也只返回 `operation_intent_validation`，不是 resolution。
- `mvp2/src/operation-intent.mjs:148-351` 的 `evaluateOperationIntent` 是纯函数：`gate_applicable=false` 返回 `not_applicable`；`authoritative` 仅在 `status==='resolved'` 为 true（`:71,350`）；状态优先序仍在（coverage gap `:312` → unsupported `:321` → alternative `:323` → conditional `:325` → unresolved `:326` → uncertain `:327` → polarity `:328` → no-required `:329` → relation:339 → projection:347 → resolved:350）。**没有任何 production import/call**；全 src grep 只有定义，matcher import 的是旧 `evaluateOperationIntentGate`。
- `constraint-check.mjs`：`specsForConstraint`（`:18-21`）对简单词命中；对 raw q 直接检索会把 `不是不能重新编码`/`不能不重新编码` 等双重否定命成 no_reencode（调查 OBS-10）。`checkHardConstraints`（`:49-105`）按 `context.operation_scopes` 要求每个 scope 的 verified appliesTo anchor；`filterEvidenceForOperationScopes`（`:115-121`）按 required scopes 过滤 anchor evidence。**不能把 `specsForConstraint(q)` 当 raw detector**。
- `constraint-definitions.mjs:18` 的 `OPERATION_SCOPES` 含 legacy `other`/`unknown`；`mvp2/src/operation-intent.mjs:10` 的 `OPERATION_INTENT_SUPPORTED_SCOPES` 只有 `cut_trim/remux/merge`。新 detector 的 supported 操作必须用 evaluator-supported 三者；`other/unknown` 不是合法 evaluator scope。no_re_encode 的 alias/losslessly 区分/anchors在 `constraint-definitions.mjs:43-52`：**lossless 不是 no_reencode 同义词**。
- `prompt.mjs:59,65` 仍写 `operation_intent IF AND ONLY IF clarity is clear AND hard_constraints contains 不重新编码`；`match-output-schema.mjs:113-118` 里 operation_intent 是 optional 但 schema 无法验证 quote/offset/coverage/语义。**如果 raw-positive/hard-missing gate 需要恢复候选，Prompt 必须由 server 标志控制 IR 请求**。Schema 不需要把 field 改全局 required；不能通过 provider schema 表达条件 gate。
- `mvp0/src/app.mjs:48-49` 的 `ERROR_STATUS` 无 IR05 safety 错误码；新 `SAFE_BLOCK`/detector failure 若要返回专用 HTTP 状态，需要新增映射或返回结构化 clarify。当前 `renderMatchPage` 已可渲染 clarify/no-candidate (`mvp1/src/views.mjs:71-76`)。
- 旧 gate 相关生产调用点只有 `matcher.mjs`（`:6` import、`:89-90` predicate、`:103` evaluate）；`output-validator` 的旧 helper 还有 tests 依赖。`operation-intent-contract`/`match-output-schema` 的 IR v1 结构不得改。

### 2.3 当前已接受测试的“预期会变”的地方

本阶段只读重跑当前全量 **202/202 PASS**。但以下旧测试文本硬编码了 R1 之前的行为，**实施时须作为显式期望变更，而不是静默忽略**：

- `r2c01a-phase2-r1-contract-fixes.test.mjs:157-206` 断言 missing IR 时旧 gate 仍行为不变（`:190`）；`:215-216` 断言 matcher 含旧模型 predicate 与旧 `validateModelShape` 调用。R1 实现后这些预期必须换成“raw positive/gate required + missing IR → no candidate/no ordinary”和新的 server gate接线断言。
- `r2c01a-phase2-r1-contract-fixes.test.mjs:115-155` 的 ordinary gate=false 保留是可以兼容的（raw negative + hard missing 的 HG-05 仍允许）；但应补新测试证明这是 raw 判定而非旧 predicate。
- Phase1 91 Golden/14 property、Phase2/R1 结构契约等冻结 evaluator/contract 的 tests 不得改期望值。
- 新实现初始时不能声称“原 202/202 全不变”；需要在有授权 Phase4 时记录**精确 diff**与替代断言。本阶段未修改任何测试。

## 3. A — Raw Detector 方案比较与推荐

### 3.1 目标与不可越过的安全线

Raw signal 必须由**服务端、独立于模型**产生，它不能成为新的单点。目标不是“建立尽可能聪明的检测器”，而是：

- 没有可见证据时不得给 `negative`；
- 任何未覆盖的有效操作、未知表达、未决 condition/negation/contradiction 等 → `undetermined`；
- 一旦 detector failure，所有 model hard 状态都 fail closed；
- 安全路径的完成不可能靠“model hard positive”补洞；
- **无法从技术上证明覆盖完备**，必须把语义假阴性作为独立 OPEN 残余，并要求产品 owner 知情。

### 3.2 比较（详见 matrix `options` 的完整 11 维度）

| 维度 | OPT-1 纯确定性规则+coverage ledger | OPT-2 模型辅助 structured recognition（单独使用） | OPT-3 Guarded Hybrid（推荐目标） | OPT-4 双重规则共识 |
|---|---|---|---|---|
| 安全/漏检 | 未知不判 negative；但词典漏词是残余；无第二视线 | 模型漏报/幻觉/注入/不稳定 → **不能当权威**；会使同一信任问题重演 | 规则 core 唯一授权；独立 auditor 仅能制造 U 或疑点，不能升级 | 两套规则可能共享盲点；共识减少分歧但无新召回 |
| 语义覆盖 | 明确句法强；习语/隐式/稀有表达弱 | 表面上最能泛化；不能证明 confident negative | 规则 core 保证可审计；auditor 扩大可疑覆盖但不作授权 | 无真正更广覆盖，复杂度增加 |
| 普通请求 | 误报->澄清成本；需要 ordinary grammar | 不稳定、可能误报或漏报 | auditor 可导致过澄清，需禁用/单独评估；core 有严格覆盖 | 分歧->澄清，维护大 |
| 模型依赖/成本 | 无额外模型 | 额外 model prompt/调用、成本、延迟、隐私/可用性 | 可关闭 auditor；core 无模型依赖；如 auditor 失败必须 U | 无模型 |
| 可测试性 | 确定性，可属性测试；语义召回不可证 | 需要真实模型/盲测，不稳定 | core 可测；auditor 独立评估；仍不证完备 | 确定性可测，但“独立”难证明 |
| 代码改动 | 新 raw/grammar/gate + matcher/prompt/evidence | 新 prompt/schema/API 大改 | OPT-1 + 可选 auditor 模块/服务 | 两套 parser + consensus |
| 兼容 | Prompt 需 server 标志；旧 gate 保持 legacy | 违反 R1 “detector input only q/version” 的约束（如作 raw detector） | 同 OPT-1；auditor 之前需单独 design amendment | 同 OPT-1 |
| 回滚 | SAFE_BLOCK 可 | SAFE_BLOCK 可，但外部模型健康成为运行前提 | SAFE_BLOCK 可；auditor 非必要路径 | 可 |
| 可观测性 | rule id/span 可审计 | 模型 trace 不稳定 | core rules + auditor disagreement 日志 | 两套 rule id 对比 |
| 长期维护 | 词典/语法变更需版本治理 | prompt/model drift、安全审计重 | 2 层治理；最强 defense-in-depth 但复杂度更高 | 双倍维护、收益不确定 |

**不推荐 OPT-2 单独使用**：无论它多强，它仍是模型辅助，可能漏掉自身的 no_re/operation；让模型成为 gate authority 就是回到 IR-05 的根因。**OPT-1 是实现核心，但不把它当作语义完备性的证明**。**OPT-4 作为合理的研究备选，不作为第一实施推荐**：两个规则检测器可能共享词表盲点，维护成本却翻倍。

**推荐 OPT-3，但明确首期范围**：Phase4A 的候选实现范围应只有 **OPT-1 确定性 core + gate/validator/evidence/prompt 接线**；OPT-3 的独立 LLM auditor 是后续可选、需单独设计变更/授权、只能降级。它可能提高“发现可疑未覆盖/歧义”的覆盖率，但不改变 R1 核心 contract（raw detector input q only）。

### 3.3 Coverage 的正式定义

可见 matrix `coverage_contract`。核心定义：

- **单位：** Unicode grapheme cluster（span 边界必须有效）；offset 为原 q 的 UTF-16。
- **允许的 gap：** 只有 `Unicode White_Space` 与 General_Category P* 标点可以未被覆盖（沿用 Phase1 evaluator `hasCoverageGap` 的 surface 规则）；其他每个 grapheme 必须被**正好一个**批准分类 span 覆盖。
- **分类（至少）：** `NO_REENCODE_HARD_REQUIREMENT`、`SUPPORTED_OPERATION`、`OPERATION_EXCLUDED_OR_NEGATED`、`OPERATION_UNSUPPORTED`、`OPERATION_CONDITIONAL_OR_UNCERTAIN`、`QUALITY_OR_PREFERENCE_TARGET`、`GRADIENT_POLARITY_OR_CONDITION_MARKER`、`APPROVED_GRAMMAR_FILLER`、`QUOTED_OR_METALINGUISTIC`、`UNCLASSIFIED_RESIDUAL`。
- `coverage.complete = true` 当且仅当：所有上述 graphemes 被分配；无 `UNCLASSIFIED_RESIDUAL`；无重叠/歧义分配；所有 span 有效且 rule_id 已登记。
- **`scope_coverage='complete'` 附加要求：** 所有有效 operation 语义都被分类——supported、excluded、unsupported、conditional、动作式名词（如“降噪”“调色”）、connector 槽位后的未见词、隐含执行行为；未知动作词→`COVERAGE_GAP` 或 `UNSUPPORTED_OPERATION`，不能当 context/filler。
- **没有万能 context：** `APPROVED_GRAMMAR_FILLER` 只接受批准的句法模板；任何不在批准 grammar 中的内容不得被标为 filler 后忽略。
- **完整性不代表语义正确：** 若规则把“把声音调大”错误地归入 filler 且声称 complete，ledger 看上去合法但语义误分——这是 §3.6 的 OPEN 残余。

### 3.4 未覆盖操作、隐式操作、lossless 等

- **未覆盖/未支持操作：** 识别明确 `UNSUPPORTED_OPERATION`（例如声音处理、降噪、加速、添加字幕/背景音乐——不入 supported scope 的 set）；不能识别为 supported；不能映射为 cut_trim 的 context。必须有 `uncovered_action_spans` 原 q 位置。
- **隐式/动作式名词：** `把…调大`、`降噪`、`调速`、`配乐` 等要按动作 ontology 与 object/verb-construction 检查；未覆盖的 action-like noun也→U。不能只找 `裁切/合并/换封装` 三个 keyword。
- **连接/动作槽：** `并/然后/再/同时` 后的动作必须被完整分类；若只有 connector 后的文字而无 supported/unsupported 分类→COVERAGE_GAP。
- **否定与 scope：** 双重否定、否定范围、contrast/转折、条件式均必须保存 clause/spans。若组合不能解析→reason specific（见 R1 8类）而非普通 negative；不得把 whole q 的 substring 交给 `specsForConstraint`。
- **quality-only / 质量目标：** “保留原始画质/体积更小/原始码流” alone不是 no_reencode 硬禁令；若严格程度/含义未定→`SEMANTIC_AMBIGUITY`，不得自动 positive/negative 普通。
- **lossless vs no_reencode：** `无损/lossless` 不是 no_reencode；无损 codec 可重编码；quality/lossless-only→`SEMANTIC_AMBIGUITY`；绝不能作为 no_re 证据。
- **supported scopes：** 用 `OPERATION_INTENT_SUPPORTED_SCOPES` `cut_trim/remux/merge`；不要用含 `other/unknown` 的 legacy `OPERATION_SCOPES` 作为 evaluator 的 supported 词表。

### 3.5 Coverage、未知与语义假阴性的诚实边界

“完整 coverage”是 **批准的语法/词表下的结构化覆盖**，不是语义真理。以下仍是 OPEN：

- 新别名、隐喻、口语、长句、中英混合、跨语言否定/条件、implicit use，可能被规则错分为 filler/context；检测器可能仍报 positive/complete。
- 无法通过“把词典拉长”证明召回完备。词典越长，维护和误判面也越大。
- 必需的补充防线（不代替独立风险接受）：
  1. **独立 blind audit**：选样、独立人工/第二检测器标注，专门找 missed operations 和 missed no_re，记录分母；不拿已训练词表自证。
  2. **fault injection**：人工注入 false-negative（detector 返回 positive/complete 但真实任务有 unsupported op）应被视为 detector acceptance failure / OPEN residual，不得假装下游会兜住；测试必须明确记录“无法被 structural validator 知道”。
  3. **adversarial / holdout 集**：16 holdout、13 Sample4 等 proposed；不能当作统计保证。
  4. **运营观测**：`COVERAGE_GAP`/`UNKNOWN` 分布、错分报告、人工复核队列；检测到 missed operation 必须永久加入 regression 且阻断相关版本。
- **必须由产品 owner 知情接受残余**；在接入前没有“完全解决语义假阴性”的陈述。

### 3.6 版本管理、可观测性、人工复核、失败策略

**Version/lexicon 治理**
- `detector_version` 由代码版本 + `grammar revision` + `lexicon hash` 组成，写入每次 signal 日志；字段 readonly。
- 新词/新 grammar 只能经审批进入：起初 default 为 U；加入 supported 词/grammar 才能改状态；改变既有 U→positive/negative 需新增永久 test 样例、全量 replay、独立 review。
- 新 supported operation 是 R3/evaluator 合同改动，不属于本 plan；lexicon 不能自行创造 supported scope。
- 不允许 runtime 从 DB/远程配置热加载词表；配置只是代码 revision；旧版本可重放。
- 版本发布必须跑 R3 golden、所有旧矩阵、property、fault tests、full regression，并记录 known false-negative audit。

**可观测性（建议）**
- Per request: detector_version、signal、reason_code(s)、matched span categories/rule_ids、coverage_complete、latency_ms、failure、gate decision、evaluator_called?、evidence_entered?、candidate_count。
- Metrics: signal/reason distribution、coverage gap rate、detector failure rate、ordinary gate-trigger rate、clarification-to-candidate ratio、evaluator call count、evidence rejection reasons。
- Alert: detector exception/timeout；U spike；positive/coverage-complete paired with confirmed missed operation；SAFE_BLOCK mode.
- Privacy：避免普通日志直接存完整 raw q/真实用户内容；用 length/hash/pseudonymized excerpt；span audit store restricted。无 DB 迁移；日志格式需要后续 telemetry design。
- 人工复核：只在授权的抽样/审计流程中；人工决定可增加未来词表，不可回写/授权当前 candidate。发现 false negative 必须加入 blocking regression；记录样本/分层/分母。

**失败安全**
- detector 异常、超时、输出 span 无效 → `signal=undetermined` / `DETECTOR_FAILURE` / `DETECTOR_FAILURE_FAIL_CLOSED`，candidate NONE，不调用 evaluator/Evidence，可 retryable safety block。
- 任何 validation exception、no evidence reader 等 → fail closed；绝不 ordinary。
- 普通请求 false positive 的体验成本：不明词/严格覆盖率可能造成更多 clarify；必须量测／产品 owner 决策阈值；不能用“无法识别”冒充 negative。

## 4. B — Diagnostic-only 与 Phase1 Evaluator 权限隔离（接口级）

### 4.1 R1-02 首期定义：Diagnostic 完全离线

R1 表将 `UNSUPPORTED_OPERATION`/`COVERAGE_GAP` 标为 `DIAGNOSTIC_ONLY`，同时又说 raw undetermined 不进入 evaluator。**R1-02 首期明确采用：**

> **生产请求路径对任何 `raw_signal=undetermined`、gate not required、conflict、detector failure 都绝不调用 Phase1 `evaluateOperationIntent`。`DIAGNOSTIC_ONLY` 指独立离线 `diagnoseOperationIntent` analyzer：它不由 `/match`、`matchNeed`、`groundModelOutput` 或任何其他生产请求路径调用；不参与 Gate 决策、不参与 Phase1 evaluator 输入，不产生 authoritative resolution、required scopes、Evidence eligibility 或 candidate permission；其 report 不得被 Matcher 消费。**

**首期不实现在线 LLM auditor；任何模型都不能提升 raw signal。** 诊断接口异常/超时不得影响生产路径的安全判断（因为生产路径没有该调用）。未来若要把诊断能力引入生产链路，必须另行设计、审查和授权。此为 R1-02 首期固定边界（matrix `diagnostic_isolation`）；独立审查仍可提出异议。gate/candidate 结果不变（raw U→clarify/block，candidate NONE）。

### 4.2 模块权限表

| 模块 | 能调用/输入 | 禁止 | 输出类型/字段 |
|---|---|---|---|
| `mvp1/src/ir05-raw-signal.mjs`（NEW） | 仅 `q` + detector version/内部语法；无 DB/evidence/模型 | 模型输出、evaluator、证据、candidate | `RawNoReencodeSignal`：signal/reason(s)/spans/coverage/version |
| `mvp1/src/ir05-gate.mjs`（NEW） | rawSignal + `classifyModelHardState(hard_constraints)` | evaluator、evidence | `HybridGateDecision`（decision/gate_required/ordinary/IR_allowed/clarification/hard_block/candidate_permission） |
| `mvp1/src/ir05-authoritative-evaluator.mjs`（NEW） | gateDecision（brand）、validated contract result、query | 不可由 diagnostic 调用；不接受普通 model 输入直接作为 gate | **唯一** production 调用 Phase1 evaluator 的 adapter；返回 branded `AuthoritativeOperationResolutionEnvelope` |
| `mvp2/src/operation-intent.mjs`（FROZEN） | evaluator input per accepted contract | 不得修改 | `{version,status,reason_code,authoritative,required_scopes,excluded_scopes}` |
| `mvp1/src/ir05-diagnostic.mjs`（NEW） | query、可选结构 IR/legacy；可调用 structure validator 仅作观察 | **不可 import/调用** `evaluateOperationIntent`；无 DB/Evidence/candidate；不接收不透明 candidate | `IR05_DIAGNOSTIC_REPORT`：`diagnostic_only:true`,`candidate_permission:'NONE'`,`evidence_eligible:false`,`authority:'none'`；无 `authoritative/required_scopes/operation_intent_resolution/status` |
| `mvp1/src/output-validator.mjs` | server gate flag + query + model json | 不得直接调用 evaluator | shape result + optional `operation_intent_validation` (evaluator_input, not resolution) |
| `mvp1/src/matcher.mjs` | raw signal/gate/contract/adapter/evidence | 不直接 import Phase1 evaluator；不使用旧 model gate 作为权限 | final MatchResult; only after adapter/evidence; SAFE_BLOCK early |
| `groundModelOutput` | server-owned required scopes + authoritative envelope | 不能只接受 plain resolution object 或 diagnostic report | accepted only if brand+status=resolved; else candidate NONE |

`mvp1/src/operation-intent-contract.mjs` 和 `match-output-schema.mjs` 不直接调用 evaluator；`mvp1/src/operation-intent.mjs` 旧 gate 只 legacy，不加入新调用。 

### 4.3 允许调用 Phase1 evaluator 的状态

**唯一允许的 Phase1 evaluator 生产路径（adapter 条件）：**

1. `rawSignal.signal === 'positive'`（完全解析、无 undetermined reasons）；
2. `decideHybridGate` → `gate_required === true`（HG-01 或 HG-02 等 raw positive 情形）； 
3. `validateModelShape`（以 server gate 为 gate flag）返回 base shape ok，且 `base requirement.clarity === 'clear'`（不是 gate 的 authority，只是 candidate eligibility 的原有要求）；
4. `validateOperationIntentContract(... gate_applicable:true)` 返回 `ok:true` 且 `evaluator_input` 存在；
5. 调用 `evaluateAuthorizedOperationIntent({gateDecision, query, contractResult})`，返回 wrapper；**恰至多 1次/请求**；
6. 只有 `status==='resolved'` 且 brand 验证通过才交给 `groundModelOutput`，证据还必须通过。

**不得调用：**

- 所有 `raw_signal='undetermined'`（8类、所有 model hard 状态）——0次；
- detector failure——0次；
- gate not required——0次；
- raw positive + model conflict（clarify）——0次；
- raw negative + model positive（conflict）——0次；
- IR shape invalid/missing——0次；
- `UNSUPPORTED_OPERATION`/`COVERAGE_GAP` 的 R1 diagnostic 语义——首期只允许独立离线 `diagnoseOperationIntent`（非生产请求路径），不调用 Phase1 evaluator；不产生权威 resolution；
- `clarity!==clear`——不产生 candidate，不调用 evaluator；`gate_invoked` 只在有真实 HG 行时按其冻结值记录，不能用它作为 runtime log/dispatcher alias。
  
**“raw undetermined 是否存在任何 evaluator 调用例外？”答案：生产请求路径：没有。**

### 4.4 Capability / type isolation 具体接口

建议接口名（本阶段不实现）：

- `deriveRawNoReencodeSignal(query) → RawNoReencodeSignal`
- `classifyModelHardState(hardConstraints) → 'positive'|'missing'|'negative_or_conflicting'`
- `decideHybridGate(rawSignal, modelHardState) → HybridGateDecision`
- `evaluateAuthorizedOperationIntent({gateDecision, contractResult, query}) → AuthoritativeOperationResolutionEnvelope`
- `isAuthoritativeOperationResolution(envelope) → boolean`
- `diagnoseOperationIntent({query, operationIntent?, legacy?}) → IR05_DIAGNOSTIC_REPORT`

**Brand/capability 设计（非加密边界）：**
- `ir05-gate.mjs` 用 module-private WeakSet/Symbol 标记由 `decideHybridGate` 产生的 gate decision；adapter 验证 gate brand，拒绝普通对象伪造。
- 只有 adapter 可把 Phase1 evaluator output 包成 `AuthoritativeOperationResolutionEnvelope`；envelope 含 module-private brand 与 frozen `resolution`。`isAuthoritativeOperationResolution` 只返回真对 brand 通过者。
- `groundModelOutput` 要求显式传入 envelope，不能从 `modelValue.requirement`、ordinary string、diagnostic report 推断；`status!=='resolved'`/无 brand → 拒绝，不进入 Evidence。
- `DiagnosticReport` 不含 Phase1 字段名（`status`/`authoritative`/`required_scopes`/`excluded_scopes`/`operation_intent_resolution`），并用 `kind:'IR05_DIAGNOSTIC_REPORT'` 标记；type guard 拒绝。即便误传入 evidence，应 fail closed。
- `ir05-diagnostic.mjs` 与 `ir05-raw-signal.mjs` 不得 import evaluator；`matcher` 不直接 import evaluator。**静态测试**检查这些 import/调用（grep/AST）+ runtime type tests + 记录 tests 的 call count。
- 这是同进程 JavaScript 的**事故防误用**，不是针对恶意进程代码的 security boundary；真正约束来自 module split、import audits、code review。不得过度声称 type 系统是安全沙箱。
- `operation_intent_resolution` 的已接受六字段 contract 不变；不把 diagnostic `would_be_status` 写进去。若将来需要 `would_be_status` 只能放 diagnostic report 并明确非 authority。

### 4.5 首期诊断完全脱离生产请求链路（R1-02）

- `diagnoseOperationIntent` 是**独立离线诊断接口**，不是 `/match`、`matchNeed`、`groundModelOutput`、`ir05-gate` 或 `ir05-authoritative-evaluator` 的依赖。**生产请求调用图中没有 `ir05-diagnostic` 节点/边。**
- 它不得参与 Gate 决策、不得进入 Phase1 evaluator 输入；不得产生 authoritative resolution、required scopes、Evidence eligibility 或 candidate permission；diagnostic report 只能作为离线分析产物，Matcher 不消费它。
- 首期**不实现在线 LLM auditor**；任何模型（main hard 或 auditor）不能升级 raw signal。raw undetermined 时生产路径不调用 Phase1 evaluator、不进 Evidence、不产生 candidate。
- Phase1 `evaluateOperationIntent` 的唯一 production 调用入口仍是受控 `ir05-authoritative-evaluator` adapter；adapter 只处理 raw positive + gate required 且满足 Design Freeze-R1 条件的请求。raw undetermined 没有任何 evaluator 调用例外。
- 诊断接口自身的异常/超时/失败不得影响生产路径安全判断（因为请求路径不调用它）；离线分析产物不得被 `groundModelOutput` 当作 envelope 或 evidence。静态 import-graph 测试 + type guard + call-count tests 必须覆盖此边界。
- 将来若要把诊断能力引入生产链路，必须另行设计、独立审查和授权；本计划不授权。

### 4.6 R2 — Hybrid Gate Dispatcher、冻结 `gate_invoked`、Raw U pre-model 短路

这三个概念严格分开，R2 不改变 Design Freeze-R1 的任何 Gate truth table 行或 candidate 权限：

1. **Hybrid Gate Dispatcher** 是 server-only **运行时分发器**。每个通过输入验证、进入正常 `/match` 处理的请求，**恰好一次**进入 Dispatcher；它决定请求进入哪条运行时路径（raw U 预检短路、实际 model hard 的九格路线、SAFE_BLOCK、fail-closed 等）。**Dispatcher 调用 ≠ Phase1 evaluator 调用，也 ≠ Design Freeze-R1 `gate_invoked=true`。** Dispatcher 本身不得产生 candidate authority；它只路由到冻结设计允许的后续路径。
2. **Design Freeze-R1 的 `gate_invoked`** 是冻结九格表中的既有分支状态字段。原文定义（来自 `mvp2/acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json@06dcc25f…` 的 `gate_invoked_definition`）：
   > “R1: gate_invoked=true means the server applied the Hybrid Gate safety decision to the request and did not allow ordinary path. It does NOT imply gate_required, evaluator allowed or candidate permission. All raw undetermined rows (HG-07/08/09 and DF-01..03) are gate_invoked=true with candidate NONE.”
   本文严格沿用该原文语义，不重新解释；**不得**把 `gate_invoked` 当作 Dispatcher 是否执行、Phase1 evaluator 是否执行或 candidate 许可。原冻结值为：HG-01 true、HG-02 true、HG-03 true、HG-04 true、**HG-05 false**、**HG-06 false**、HG-07 true、HG-08 true、HG-09 true。**HG-05 的 `gate_invoked=false` 不表示跳过 Dispatcher**；所有九格值原样保留。
3. **Raw U pre-model short-circuit** 是运行时的**提前短路路径**，不属于九个 HG 行：请求进入 Dispatcher → server Raw Detector 得到 undetermined → Dispatcher 进入 SAFE_BLOCK/clarification 对应的安全处理路径 → **不再调用模型** → 不调用 Phase1 evaluator → 不进入 Evidence eligibility → 不产生 candidate。此时**尚不存在 `model_hard_state`**；不得虚构模型 hard 状态来伪装成已完成的九格判定；不得记作 HG-07/08/09 的真实模型结果。HG-07~09 的九格语义保留，供**有实际 model output 的判定及纯单元测试/防御性测试**使用；防御性测试必须明示其为 test-only 输入，不能冒充生产模型判定。

**R2 路径映射（与 matrix `runtime_path_matrix` 一一对应；HG `gate_invoked` 逐行从 Design Freeze-R1 读取，非本轮推测）：**

| 场景 | Dispatcher | 调用模型 | model hard 状态 | Design Freeze gate_invoked | Phase1 evaluator | Candidate |
|---|---|---|---|---|---|---|
| HG-01 | 是，恰好 1 次 | 是 | 有（positive） | true | 按冻结受保护路径 | 全部条件满足才允许 |
| HG-02 | 是 | 是 | 有（missing） | true | 按冻结受保护路径 | 全部条件满足才允许 |
| HG-03 | 是 | 是 | 有（conflict） | true | NOT_CALLED | NONE |
| HG-04 | 是 | 是 | 有（positive） | true | NOT_CALLED | NONE |
| HG-05 | 是 | 是 | 有（missing） | **false** | **NOT_CALLED**；仍执行 normal hard constraints/verified Evidence/final candidate filter | 普通 grounding 全部检查通过才允许 |
| HG-06 | 是 | 是 | 有（conflict） | **false** | NOT_CALLED | NONE |
| HG-07 | 是 | 是 | 有（positive） | true | NOT_CALLED | NONE |
| HG-08 | 是 | 是 | 有（missing） | true | NOT_CALLED | NONE |
| HG-09 | 是 | 是 | 有（conflict） | true | NOT_CALLED | NONE |
| Raw U pre-model short-circuit | 是 | **否** | **不存在** | **不适用，不得伪造 HG 值** | NOT_CALLED | NONE |
| SAFE_BLOCK | 是 | 按安全策略决定 | 可能不存在 | **不适用，不得伪造 HG 值** | NOT_CALLED | NONE |

**独立性统计口径：** `dispatcher_invoked`（每正常请求恰好 1，所有分支）、`gate_invoked`（仅从实际九格行复制；off-grid 无值）、`phase1_evaluator_called`（仅冻结合格保护路径）、`evidence_checked`、`candidate_count` 均为独立字段，不得互相推导或合并。Raw U 预检短路不得出现在 HG-07~09 的真实生产计数中。

### 4.7 R3 — DF-01～DF-03 Detector Failure 冻结 gate semantics（独立验收合同）

**问题来源：** ChatGPT 对 Implementation Preparation-R2 的独立审查发现 P2 缺口——Design Freeze-R1 的 DF-01/DF-02/DF-03 三种 `DETECTOR_FAILURE` 状态（及其冻结 `gate_invoked=true`）未被 Preparation 的独立验收合同逐行覆盖。R3 只补这一缺口，**不是新设计、不修改任何冻结值**。

**冻结来源（必须按原件）：** `mvp2/acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json@06dcc25f9021070f3a55071cc60274a8990986d6` 的 `detector_failure_table`（3 行）。原文定义：**“DETECTOR_FAILURE 是安全不可用，不是语义澄清：不给普通推荐、不调用 evaluator、不进入 Evidence、candidate NONE；可报告 retryable safety error，并仅在 detector 健康恢复后以同一 q 重新评估。无论 model hard 为 positive/missing/conflict，结果相同。”**

DF-01～DF-03 是**独立于 HG-01～HG-09 的冻结防御性状态**（不是九个 HG 行）。三者共同字段（完整逐行值见 matrix `detector_failure_frozen_contract.source_rows`）：`raw_signal=undetermined`、`reason_code=DETECTOR_FAILURE`、`decision=DETECTOR_FAILURE_FAIL_CLOSED`、`gate_invoked=true`、`ordinary_recommendation_allowed=false`、`operation_intent_validation_allowed=false`、`clarification_required=false`、`hard_block_required=true`、`candidate_permission=NONE`、`feedback_mode=RETRYABLE_SAFETY_BLOCK`。仅 `model_hard_state` 不同：

| Case | model_hard_state | gate_invoked | decision | evaluator | Evidence | candidate |
|---|---|---|---|---:|---|---|
| DF-01 | positive | true | DETECTOR_FAILURE_FAIL_CLOSED | NOT_CALLED | 不进入 | NONE |
| DF-02 | missing | true | DETECTOR_FAILURE_FAIL_CLOSED | NOT_CALLED | 不进入 | NONE |
| DF-03 | negative_or_conflicting | true | DETECTOR_FAILURE_FAIL_CLOSED | NOT_CALLED | 不进入 | NONE |

**三种路径的分类（R2/R3 同术语）：**

- **A — DF-01～DF-03（post-model Detector Failure 防御性分支）**：有真实 model output，`model_called=true`，有 `model_hard_state`；走 Design Freeze-R1 `detector_failure_table` 对应行；`gate_invoked=true`；`DETECTOR_FAILURE_FAIL_CLOSED`；不调用 Phase1 evaluator、不进入 Evidence、不产生 candidate；`feedback_mode=RETRYABLE_SAFETY_BLOCK`，**不是普通用户澄清**。
- **B — HG-07～HG-09（普通 Raw U + 实际 model hard state 的防御性分支）**：保持原 HG 九格语义和原 gate_invoked 值（均 true）；不能把 DF 行为混入 HG，也不能用 DF 行替换 HG 行。
- **C — RAW_U_PRE_MODEL_SHORT_CIRCUIT**：Dispatcher exactly once，`model_called=false`，**不存在 model_hard_state**；不分配 HG 行也不分配 DF 行；`gate_invoked=NOT_APPLICABLE_DO_NOT_FABRICATE`，evaluator=0、Evidence=0、candidate=0；不得把它计入 DF-01～03 或 HG-07～09。R2 的此路径与 SAFE_BLOCK 语义原样保留。

**AP-28 — DF-01/DF-02/DF-03 Detector Failure Frozen Gate Semantics**（`status=PLANNED_NOT_RUN`，完整字段在 matrix）：为三个 case 分别给出独立 `test_input`（raw signal/reason/model hard state），逐 case 断言 `dispatcher_invoked=1`、`model_called=true`、`gate_invoked=true`、`DETECTOR_FAILURE_FAIL_CLOSED`、Phase1 evaluator call count=0、`operation_intent_validation_allowed=false`、Evidence eligibility/check count=0、candidate count=0、ordinary recommendation forbidden、`feedback_mode=RETRYABLE_SAFETY_BLOCK` 且 non-ordinary clarification；任一行任一字段或计数偏差即该 case FAIL。**Phase4A 必须实现并测试这三个状态**；不得把 detector failure 映射为 raw negative；不得因 model hard positive 而解除 detector failure；不得把 detector failure 当成普通用户澄清。

**AP-10 边界（保留不改）：** AP-10 继续负责 detector throw/timeout/bad span/integrity failure/evaluator unavailable 等故障注入与整体故障安全验证；AP-28 专门负责 DF-01～03 冻结 gate semantics 的逐行断言。二者可用相同 fixture，但断言不可互相替代。AP-01～AP-27 的既有目标和状态不变。

## 5. C — 文件级改动、实施顺序、原子启用与回滚

### 5.1 目标处理流程（future）

```
0. 启动时读取/注入 IR05 策略：只允许 ENFORCE|SAFE_BLOCK；未知/缺失不落入旧 path。
1. q=validateNeed(query); then **Hybrid Gate Dispatcher invoked exactly once** (dispatcher_invoked=1).
   if mode=SAFE_BLOCK → Dispatcher routes to global SAFE_BLOCK path (model call per safety policy; no HG row/gate_invoked; evaluator/Evidence/candidate NONE)
2. rawSignal=deriveRawNoReencodeSignal(q)          // before model; pure
3. Dispatcher checks rawSignal: if rawSignal.signal==='undetermined':
      routes to pre-model safety path: terminal clarify per 4.2A / DETECTOR_FAILURE_FAIL_CLOSED
      **model_called=false; model_hard_state absent; no HG-07/08/09 row; gate_invoked NOT_APPLICABLE**
      no Phase1 evaluator; no Evidence eligibility; candidate NONE
4. requireIR = rawSignal.signal==='positive'
   messages=buildMatchMessages(q,catalog,{operationIntentRequired:requireIR})
5. provider.complete → parseModelJson
6. only after actual model output exists: validate base shape + classifyModelHardState + decideHybridGate(rawSignal, modelHard)
     Dispatcher now routes using the frozen Design Freeze-R1 nine-grid row; gate_invoked is copied from that row (no invention)
     - raw negative+missing only ordinary path
     - conflict/clarify => terminal, no candidate
7. switch on gateDecision.decision (Design Freeze-R1 truth table is the sole authority):
   HG-01 / HG-02 (gate required):
       validateModelShape(parsed,{query:q,gate_applicable:true,requireOperationIntent:true})
       → IR missing/invalid/needs/unsupported ⇒ terminal, candidate NONE
       → contract.evaluator_input → evaluateAuthorizedOperationIntent (adapter) → resolved?
       → requiredScopes = resolution.required_scopes
       → effectiveHard = model validated hard ∪ server no_reencode (gate required)
       → groundModelOutput(db, base value, {requiredScopes, effectiveHard, envelope})
   HG-05 (GATE_NOT_REQUIRED: raw negative + model hard missing):
       validate base gate=false; existing ordinary grounding path:
       checkHardConstraints(model declared hard) + verified evidence + final candidate/reason filter
       → NO Phase1 OperationIntent evaluator, NO evaluator-derived required scopes
       → ordinary candidate allowed only if normal checks pass; all fail ⇒ candidate NONE
   HG-03 / HG-04: clarify conflict — no evaluator, no Evidence, candidate NONE
   HG-06: model-output conflict block — no evaluator, no candidate
   HG-07 / HG-08 / HG-09: clarify/safety block — no evaluator, no Evidence, candidate NONE
   defensive post-model DETECTOR_FAILURE with actual model output/model_hard_state: use Design Freeze-R1 detector_failure_table
     DF-01..DF-03 → DETECTOR_FAILURE_FAIL_CLOSED retryable safety block, no evaluator/Evidence/candidate
     (this is not HG-07~09 and not the pre-model Raw U short-circuit)
   SAFE_BLOCK: global block before this switch — all candidate NONE
   unknown/unhandled decision: fail closed — no candidate
8. final evidence: gate-required uses evaluator requiredScopes; HG-05 uses its existing normal
   hard-constraint/Evidence/final filter; no partial candidate.
```

Notes:
- Raw positive but base `clarity !== clear` should produce clarify/no candidate and must not call evaluator; clarity is existing candidate-eligibility input, not gate authority. Record only the frozen nine-grid `gate_invoked` value when an actual HG row exists; do not use it as a runtime alias for clarity or dispatcher execution.
- `raw positive` includes supported op complete; `HG-03` conflict etc earlier terminates.
- R2 explicitly fixes the runtime path: if detector is `undetermined`, it MUST short-circuit **before** the provider call. At that point model_hard_state is absent; there is no HG-07~09 real model judgment and no `gate_invoked` value. HG-07~09 remain table rows for actual model hard state (production actual-output or test-only defensive cases). No alternative "do not short-circuit" path is allowed in the first implementation.
- R3 separate defensive branch: DF-01~03 apply only when an **actual model output/model_hard_state exists** after the model returned and a DETECTOR_FAILURE state is found; use the frozen Design Freeze-R1 `detector_failure_table`, not HG-07~09. `gate_invoked=true`, `DETECTOR_FAILURE_FAIL_CLOSED`, evaluator=0, Evidence=0, candidate=0, `feedback_mode=RETRYABLE_SAFETY_BLOCK`. It cannot be reached from the R2 pre-model Raw U short-circuit and must not be used to justify calling a model from that path. **Phase4A must implement and test all three DF states.**

### 5.2 文件级改动清单（建议）

完整 machine list in matrix `file_change_plan`; 关键：

| 文件 | 标记 | 改动/原因 |
|---|---|---|
| `mvp1/src/ir05-raw-signal.mjs` + `ir05-raw-grammar.mjs` | NEW | rule core、8 reasons、coverage ledger、span/version；唯一 allowed raw signal producer. |
| `mvp1/src/ir05-gate.mjs` | NEW | `classifyModelHardState`, `decideHybridGate`; R1 3×3 table, DF table. |
| `mvp1/src/ir05-authoritative-evaluator.mjs` | NEW | 唯一 Phase1 evaluator adapter; gate precondition + capability brand. |
| `mvp1/src/ir05-diagnostic.mjs` | NEW (offline only) | 首期独立离线诊断 analyzer；无 evaluator import、无 authority 字段；**不进入生产请求图，不得被 Matcher 消费**。 |
| `mvp1/src/ir05-policy.mjs` | NEW | `ENFORCE`/`SAFE_BLOCK`; 无 old fallback；config validation/exception. |
| `mvp1/src/matcher.mjs` | MODIFIED | raw-before-prompt, U short-circuit, server gate, require IR, adapter call, evaluator scopes/effective hard, suppress candidate, SAFE_BLOCK. Replace old gate decision, not just add. |
| `mvp1/src/prompt.mjs` | MODIFIED | add `operationIntentRequired` server arg; replace lines 59/65 model-hard rule; otherwise preserve IR contract wording/examples. |
| `mvp1/src/output-validator.mjs` | MODIFIED | deprecate model predicate from gate path; gate flag from server; `requireOperationIntent:true` for gate required. No evaluator call. |
| `mvp0/src/app.mjs` | MODIFIED | map new fail-closed error codes (e.g. IR05_SAFE_BLOCK/DETECTOR_FAILURE) to safe HTTP status; no candidate in error page. |
| `mvp0/src/server.mjs` | MODIFIED | construct/inject immutable policy mode; pass to matchNeed; no implicit legacy mode. |
| `mvp1/src/operation-intent-contract.mjs`, `mvp1/src/operation-intent.mjs`, `constraint-check.mjs`, `match-output-schema.mjs`, `mvp2/src/operation-intent.mjs` | UNCHANGED | frozen/semantics unchanged; old gate remains legacy; schema remains optional; evidence helpers reused with evaluator scopes. |

**No DB/Evidence/Schema migration**：raw signal/gate/normalised resolutions are runtime server objects. No new Evidence, no DB writes, no historical request rewrite. Provider schema has operation_intent optional; prompt flag change only. Any telemetry logging requires separate privacy review but no DB migration.

### 5.3 实施依赖图与顺序

- `N-DISPATCHER` → every accepted normal /match once → `ir05-raw-signal` preflight; raw U → pre-model safety terminal (no model); non-U → model → `ir05-gate`; 
- `ir05-raw-signal` → `ir05-gate` ← `classifyModelHardState`; 
- `rawSignal` → Prompt flag → model response; 
- `gate` → **HG-01/HG-02** → `validateModelShape` → `validateOperationIntentContract` → **authoritative adapter** → Phase1 evaluator → branded envelope → requiredScopes/effectiveHard → `groundModelOutput` with Evidence; 
- `gate` → **HG-05** → ordinary grounding path → existing normal hard-constraint check/Evidence/final candidate filter; **no Phase1 evaluator**; 
- `gate` → HG-03/04/06/07/08/09 → terminal clarify/block; no candidate; 
- `ir05-policy` → MatchNeed guard / error mapping; 
- `ir05-diagnostic` is **not on the request graph** (offline only; no production import/call).
- Implementation order (future authorization): (1) tests/raw grammar core; (2) gate/policy; (3) diagnostic isolation; (4) authoritative adapter + validator; (5) matcher/prompt/evidence integration; (6) HTTP error mapping/server; (7) acceptance/independent review. **Implementation order is not activation order**; all are one atomic release/activation set.

**原子启用边界：** 单个 release 必须同时启用 **Hybrid Gate Dispatcher（每正常请求恰好一次）**、raw-signal、Hybrid Gate 的九分支路由、raw U pre-model short-circuit、HG-05 ordinary grounding path（normal constraints/Evidence/final filter，无 evaluator）、Prompt flag、validator gate、HG-01/02 的 authoritative adapter/Phase1 call、evaluator-derived evidence scope、SAFE_BLOCK wiring；并记录独立统计 `dispatcher_invoked`/`gate_invoked`/`phase1_evaluator_called`。禁止：只启用 raw detector 保留旧 gate；只换 Prompt 不换 gate；只换 gate 不接 evaluator/HG-05 ordinary grounding；按 provider/route/subset 试点导致一部分仍 fail-open。诊断模块是离线，不在这个 activation set，也**不得进入 production request path**。禁止“先 shadow 再看”。本 prep 不授权这些动作。

### 5.4 Prompt / Schema 与旧模型兼容

- **Prompt change required**：当前 `prompt.mjs:59/65` 的 IR 义务受模型 hard 控制，恰好让 raw positive/hard missing 的模型不输出 IR。拟改为 `buildMatchMessages(query,catalog,{operationIntentRequired})`：server raw positive → must emit operation_intent (when clarity clear); raw negative → not required/omit. This is server signal, not model field. `gate_applicable` stays server-only.
- **Schema**：`match-output-schema.mjs` `operation_intent` optional; no structural change needed. It cannot encode server conditional and cannot validate quote/coverage; do not change it to promise semantic authority. If a schema or prompt revision is needed, it must be in same Phase4 batch. 
- **Old models/prompt compatibility:** old prompt may output no IR in raw-positive/hard-missing → with new gate must no-candidate (likely invalid/clarify, never ground ordinary). Old gate cannot rescue. Existing baseline tests asserting old missing-IR behavior are expected to change; don't pretend fully backward output-compatible. Evaluate old-model support only through same new gate; no compatibility fallback.

### 5.5 Modes, SAFE_BLOCK and rollback

**Design Freeze-R1 Gate truth table — 唯一分支路径（R1-01）：**

| Gate | raw/model hard | 唯一允许的 downstream path | Phase1 evaluator | candidate |
|---|---|---|---|---|
| HG-01 / HG-02 | positive / positive or missing | gate required → validate IR → adapter → evaluator → per-scope evidence | YES | only after resolved + all required scope Evidence pass |
| HG-03 / HG-04 | conflict/inconsistent | clarify；no candidate | NO | NONE |
| HG-05 | negative / missing | ordinary grounding: normal constraints + verified Evidence + final candidate filter | **NO** | ordinary candidate only if normal checks pass |
| HG-06 | negative / conflict | model-output conflict block | NO | NONE |
| HG-07 / HG-08 / HG-09 | undetermined / any model hard | clarify/safety block | NO | NONE |
| SAFE_BLOCK | global, any request | all candidate paths blocked | NO | NONE |

**ENFORCE definition (R1-01 + R2-01):** 每个 accepted normal `/match` request 进入 **Hybrid Gate Dispatcher** 恰好一次；Dispatcher 先做 raw preflight：raw U → pre-model safety path（不调用模型，不存在 model hard 状态，不适用 gate_invoked，不产生 HG 行）；否则在 actual model_hard_state 存在后按上表 frozen branch 路由。**ENFORCE 不是“所有候选必须经过 Phase1 evaluator”。** HG-05 ordinary grounding 是明确允许的独立路径，**不调用 Phase1 OperationIntent evaluator**，但仍必须经过现有 normal constraint check、Evidence grounding 和 final candidate 过滤；只有这些检查通过才可有 candidate。`dispatcher_invoked`（always 1）、`gate_invoked`（仅从实际 HG 行复制）、`phase1_evaluator_called` 是三个独立统计字段。

- **SAFE_BLOCK**：global request guard, before any candidate logic; `/match` returns no candidate/structured safety block (proposed new error code `IR05_SAFE_BLOCK` → 503 or a 200 clarify object; **choice pending owner**). No provider/evaluator/evidence call; no `groundModelOutput`; no ordinary fallback. This is rollback-safe; process remains available for non-matching routes.
- **NO `OFF/CURRENT/LEGACY` runtime mode** after implementation. Old baseline is known IR-05 fail-open; per accepted design it may not be a rollback switch. If code reversion is needed, it must still include equivalent fail-closed guard or stop serving.
- **Startup config**: mode explicitly injected; unknown/absent → fail startup or SAFE_BLOCK, never silent legacy. Mode is immutable per process; config change requires controlled restart. (Owner to decide exact default; no hidden fallback.)
- **Rollback sequence**: detect trigger → switch mode to SAFE_BLOCK (global config, controlled restart) → confirm all `/match` no candidates/no evaluator/evidence calls → do not set OFF/admit old route → root cause/fix → independent revalidation → owner-approved return to ENFORCE. Test `ENFORCE→SAFE_BLOCK→ENFORCE`; verify same process never chooses old gate.
- **Health failures**: detector exception/timeout → U/DETECTOR_FAILURE per request. Internal policy/mode errors → SAFE_BLOCK or startup fail. No catch-and-continue ordinary. 
- **Partial rollback**: forbidden; no per-file/per-route differences; the whole match safety unit shares one mode. `SAFE_BLOCK` is global. Code rollback cannot restore old behavior.

### 5.6 Observability / manual audit / data

No DB migration. Per-request structured event log (detector version/signal/reason/coverage) required before ENFORCE; must include **separate** `dispatcher_invoked` (=1 for every accepted normal /match), actual HG row id if/only if a real model_hard_state exists, frozen `gate_invoked` copied from that row (null/NOT_APPLICABLE for off-grid), `phase1_evaluator_called`, `evidence_checked`, `candidate_count`. Do not derive gate_invoked from dispatcher_invoked or vice versa; phase1_evaluator_called is its own counter; raw U pre-model events are not HG-07~09. Content minimized/pseudonymized; sampling review needs privacy authorization; reviewer cannot authorize an individual candidate. Failure/alert thresholds owner decision.

## 6. 独立验收计划

完整矩阵在 `acceptance_matrix`（AP-01..28）和 `required_coverage_map`，**全部 PLANNED_NOT_RUN**。R2 新增 AP-19..AP-27，逐项带 `test_input`/`expected_path`/`key_call_counts`/`candidate_expected`/`failure_judgment`。**R3 新增 AP-28：DF-01/DF-02/DF-03 Detector Failure Frozen Gate Semantics，status=`PLANNED_NOT_RUN`，每个 case 单独断言；AP-01～AP-27 和 AP-10 的目标不变。**测试层级（用户要求分开）：

1. **unit** — raw signal taxonomy, gate decision table, capability guards, evidence helper.
2. **property** — invariants (U reasons, coverage, span exactness, determinism, immutability/no model input).
3. **R3 Golden Matrix** — frozen 91 deterministic + 14 property, unchanged; evaluator/roles/status precedence.
4. **Forced-IR** — hand-authored IR per gate required; invalid/missing cases; no evaluator for raw U.
5. **Fake Provider** — full `matchNeed` deterministic scenario matrix incl. all 8 closure, A/B cases, Sample4, reason×hard.
6. **真实模型语义** — separate authorization only; natural model omissions/soft downgrade/U/positive; no forced hard/IR; attempts counted; no substitute.
7. **真实 HTTP `/match` E2E** — actual `createRequestHandler`+HTTP listener, not just direct matchNeed; fake provider for deterministic tier; real model separate.
8. **Evidence scope validation** — multi-scope per-scope anchors, cross-scope wrong, unverified/wrong tool, partial.
9. **Fault injection** — detector timeout/crash/invalid span, evaluator unavailable, model/prompt mismatch, injection false negative.
10. **Rollback & SAFE_BLOCK** — ENFORCE→SAFE_BLOCK→ENFORCE, all candidate none; old gate cannot bypass; configuration behavior.

Required coverage mapping in matrix covers all user listed cases: R3 8 (`AP-03/05/09`), investigation 30 (`AP-06`), R1 Sample4 13 (`AP-07`), model omission/soft/raw positive/hard missing/U+positive (`AP-05`, `AP-06`), detector false negative (`AP-14`), timeout/crash (`AP-10`), unsupported op (`AP-07/08`), multi-scope/cross-scope/partial (`AP-08`), Prompt/Schema combs (`AP-11`), old gate not triggered (`AP-05/11`), rollback SAFE_BLOCK (`AP-12`). **R1-01新增 `AP-17`（HG-05 ordinary path 独立测试：evaluator call=0，但 normal constraints/Evidence/final filter 照常）和 `AP-18`（HG-01..09 + SAFE_BLOCK 完整 branch-path truth table）。R2 新增：AP-19 Dispatcher exactly-once；AP-20 dispatcher/gate_invoked/evaluator 统计独立且 gate_invoked 保持原冻结值；AP-21 HG-05 evaluator=0但普通检查仍跑；AP-22 HG-01/02 evaluator path；AP-23 HG-03/04/06/07/08/09 无候选；AP-24 raw U pre-model 无模型；AP-25 raw U 不伪作 HG-07~09/gate_invoked；AP-26 HG-07~09 防御性测试仍存在；AP-27 SAFE_BLOCK 全局无候选。R3 新增 AP-28（DF-01..03 frozen semantics）；`required_coverage_map` 同步新增 `DF-01..03`、detector_failure_gate_invoked_frozen_semantics、detector_failure_fail_closed、retryable_safety_block、detector_failure_no_evaluator_no_evidence_no_candidate。**

**阈值来源 (must not conflate):**
- `INHERITED_FROZEN`: R3 8 closure (exact), R3 91 Golden +14 property, baseline 202/202 pass at investigation snapshot (known expected updates later).
- `DESIGN_R1_REQUIRED`: R1 8 reasons fail closed, Sample4 13 dispositions, no candidate rules.
- `HARNESS_PROPOSED_NOT_APPROVED`: 16 holdout, 30 ordinary, 24 reason×hard combinations, 13 Sample4, etc from R1; 0/30 ordinary false trigger.
- `PENDING_PRODUCT_OWNER`: real-model sample sizes/repeats, false positive/negative acceptance thresholds, rollout criteria. **No sample size/rate/threshold is approved by this plan.** No actual real model call in this stage. `AP-13` is blocked until separate authorization.

No test is claimed executed in this preparation; current 202/202 is baseline only; cannot close IR-05.

## 7. IR-05 关闭条件（3层必须分开）

1. **Implementation complete** — authorized diff exactly within plan, source snapshot/diff, unit/property/R3/ForcedIR/FakeProvider/Evidence/fault/SAFE_BLOCK tests executed, no unexplained regression, expected changes to old Phase2-R1 tests documented, open risks listed. **Does not equal independent verification or acceptance.**
2. **Independent verification passed** — independent reviewer on immutable implementation commit; actual required tiers; real production handler HTTP; evidence and fault/rollback; R3 8 closure; logs contain raw signal/reason/gate/evaluator called/evidence/candidate; source/import isolation verified; no required failure. **Does not equal product owner risk acceptance or activation.**
3. **Product-owner risk acceptance** — dated/name written owner record naming IR-05/P1 and remaining residual (semantic detector false negative; semantic misread etc), accepted conditions and scope; cannot be inferred from test pass/static prompt/Forced-IR/unit tests. **No production implementation/activation authorized in this prep.**

**IR-05 remains OPEN P1. Design Freeze-R1, static Prompt, Forced-IR or unit tests alone never close.** Only after all three + separate formal activation per accepted governance (Phase5/Phase6 etc) could closure/enablement be considered.

## 8. OPEN 风险与所需产品所有者决策

OPEN risk highlights (full `open_risks` in matrix):
- **OR-01/AP-14 detector semantic false negative**：不能消除；独立 blind audit/owner residual. 
- OR-02 ordinary false positive/UX; OR-03 R1-02 **首期诊断完全离线已定**（等待独立 review 确认；不再存在生产调用歧义）; OR-04 prompt old-model compatibility/availability; OR-05 valid IR/evaluator still semantic misread; OR-06 sample sufficiency/no real model evidence; OR-07 JS capability brand not security boundary; OR-08 lexicon drift; OR-09 privacy logs/human review; OR-10 SAFE_BLOCK response/config pending.
- No guarantee from added dictionary; no claim safety loop closed.

Product owner decisions (matrix `product_owner_decisions` IPOD-01..08):
- authorize/decline Phase4 implementation file scope; accept recommendation / OPT-3 auditor in or out (recommend first implementation deterministic core only); 
- approve detector coverage/unknown rules and lexicon version/review policy; 
- approve proposed acceptance sample sizes/false-trigger thresholds; 
- approve Prompt server-flag change/updated old tests; 
- choose SAFE_BLOCK error/HTTP and absent-mode boot policy; 
- residual IR-05 risk acceptance after independent verification; 
- authorize real-model tests/budget; 
- independent review confirm P2 diagnostic interpretation.
All are **OPEN**; no answer approved in this prep.

### 8.1 R2 revision record（独立；与 matrix `revision_record_r2` 一致）

- **R2 修订 ID**：`IR05-IMPLEMENTATION-PREPARATION-R2`；parent `0f957de348db60a4a01778047492f515b292348d`；date 2026-12-16。
- **本轮新增 top-level fields**：`hybrid_gate_dispatcher_definition`、`gate_invoked_frozen_semantics`、`runtime_path_matrix`（11 scenarios）、`runtime_path_invariants`、`revision_record_r2`、`current_revision`。
- **本轮修改 top-level fields**（仅机械传播）：`acceptance_matrix`（AP-19..27 新增；AP-01..18 未变）、`atomic_activation`（Dispatcher + pre-model path）、`dependency_graph`（N-DISPATCHER 节点/边）、`enforce_definition` / `enforce_gate_branch_paths` / `enforce_non_negotiables`（Dispatcher/gate_invoked 等分离并加入 frozen gate_invoked）、`required_coverage_map`（R2 keys）、`thresholds`（TH-DR-04，仅设计要求）。
- **明确不变**：Design Freeze-R1 的 9-grid truth table、raw signal/model hard 枚举、所有 HG candidate eligibility、HG gate_invoked 9 个原值（`[true,true,true,true,false,false,true,true,true]`）、R1-01/R1-02 的已定原则、R3/Phase1 冻结合同、source snapshot hashes；`revision_record_r2.unchanged_top_level_fields` 共 28 个。
- **新增 Acceptance**：AP-19..AP-27，逐项含 `test_input` / `expected_path` / `key_call_counts` / `candidate_expected` / `failure_judgment`；`required_coverage_map` 已添加对 Dispatcher/gate_invoked/Raw U/defensive/HG-05/SAFE_BLOCK 的 R2 键。总验收条目 18→27，新增统计口径为 PROPOSED（未获阈值批准）。

### 8.2 R3 revision record（独立；与 matrix `revision_record_r3` 一致）

- **R3 修订 ID**：`IR05-IMPLEMENTATION-PREPARATION-R3`；parent `ba780b9e6b29be7e86475224fe7d7eab3bf87016`；date 2026-12-16；问题来源：R2 独立审查发现 DF-01..03 独立验收合同 P2 缺口。
- **新增 top-level fields**：`detector_failure_frozen_contract`、`revision_record_r3`（总验收项 27→28）。
- **修改 top-level fields**：`acceptance_matrix`（仅新增 AP-28；AP-01..27 不变）、`atomic_activation`（activation scope 加 DF 验收范围）、`current_revision`、`enforce_non_negotiables`（追 DF 条款）、`gate_invoked_frozen_semantics`（加 DF 的 frozen values 及区别）、`required_coverage_map`（DF/retryable/no-evaluator/no-Evidence/no-candidate 映射）、`runtime_path_invariants`（gate_invoked 来源措辞现含实际 DF 行）、`thresholds`（仅 TH-DR-05，设计要求）。
- **明确不变**：Design Freeze-R1 九格表/DF `source_rows` 原值、HG 原 gate_invoked 九值、HG candidate eligibility、AP-01～AP-27 既有验收含义和状态、AP-10 故障注入目标、R1/R2 的 Dispatcher/Raw U pre-model/HG-05/Diagnostic/SAFE_BLOCK 合同。`revision_record_r3.unchanged_top_level_fields` 共 34 个。
- **DF 来源校验**：`detector_failure_frozen_contract.source_rows` 与 Design Freeze-R1 `detector_failure_table` 深相等；canonical SHA-256 `467e8823…`；三行共同 gate_invoked=true。

## 9. 发布与最终状态

- new branch: `review/mvp2-2-r2-c01a-ir05-implementation-preparation-r3`
- parent: `ba780b9e6b29be7e86475224fe7d7eab3bf87016` (Implementation Preparation-R2)
- only three preparation files modified relative parent (M, not new files):
  - `mvp2/MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_PLAN.md`
  - `mvp2/acceptance/mvp2_2-r2-c01a-ir05-implementation-preparation-matrix.json`
  - `mvp2/MVP2_2_R2_C01A_IR05_IMPLEMENTATION_PREPARATION_REVIEW_REPORT.md`
- raw URLs, per file line counts/SHA-256, immutable commit SHA, changed-files, main before/after in delivery message.
- historical review branches not modified; remote main remains `4408f53e…`; no PR/merge/tag; no production source in branch.

**Final status: `READY_FOR_INDEPENDENT_REVIEW`.**  
**IR-05 remains OPEN P1. No production implementation or activation is authorized.**
