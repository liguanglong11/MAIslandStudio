# MAIsland Studio — R2-C-01A IR-05 Design Freeze-R1 Candidate

日期：2026-12-16（Asia/Shanghai）  
文档状态：**DESIGN_FREEZE_CANDIDATE**  
审查状态：**READY_FOR_INDEPENDENT_REVIEW**  
**Design Freeze-R1 修订候选；parent = `1439ef6b593840d0db73a3850baad5267a720017`。**  
**本阶段只做设计，不实施生产代码，不授权 Phase 3–6、生产集成或 IR-05 关闭。**

结构化决策矩阵：[mvp2_2-r2-c01a-ir05-design-freeze-matrix.json](acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json)  
配套自检：[MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_REVIEW_REPORT.md](MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_REVIEW_REPORT.md)

**R1 修订范围（相对 1439ef6）：** 仅处理独立审查的 P1-01（raw_signal=undetermined + model_hard_state=positive）与 Sample 4（未覆盖操作责任边界）。R3 / Phase1 / Phase2-R1 的已冻结结构、R3 8 条 closure samples、PD-01..PD-07 不变。详细逐项自检和 8 个设计验收答案见 review report。

**标签约定**：`INHERITED` 表示继承已接受的 R3 / Phase 1 / Phase 2-R1；`DESIGN-CANDIDATE` 表示本文件提出的冻结候选规则；`PROPOSED` 表示建议的数量、样本或阈值，**在明确批准前不是正式冻结标准**；`OPEN` 表示需产品所有者/独立审查决策。

## 1. 执行摘要

IR-05 调查报告已确认：当前生产 gate applicability 仍从模型的 `clarity` 与 `hard_constraints` 派生；模型漏掉 no_reencode token 时，`gateApplicable=false`，Phase2 IR 校验被跳过，旧 gate 不运行，`groundModelOutput` 可接受跨 scope 候选（P1，OPEN）。本设计候选据此冻结生产安全边界：

1. **Gate applicability 独立于模型。** 服务端从未经模型改写的 raw q 产生 `IR05_RAW_NO_REENCODE_SIGNAL_V1`。模型 hard 不能提供唯一触发；但模型 hard positive 仍然是有效触发源之一。**R1：raw signal 是整体安全性解析信号；任何 `undetermined_reason_codes` 存在时均为 undetermined，不得因 model hard positive 进入 evaluator/Evidence。**
2. **Hybrid Gate 是安全并集，不是信任模型投票。** raw positive（完全解析后的 no_reencode 积极结论）或 model hard positive 都进入保护判断；**但 model hard positive 只可把未决状态变为保护性澄清，不能把 `raw_signal=undetermined` 变成可评估的 gate-required 路径。** `raw positive + model hard missing` 必须被保护，禁止静默回退普通 recommended 路径。
3. **三个判断层次不可混用：** gate applicability（本设计的 server gate decision）、OperationIntent IR 解析（已接受 Phase1 evaluator）、Evidence 充分性（既有 hard/scope anchor grounding）。
4. **模型 IR 只是结构化、可验证的意图证据。** IR quote/offset/coverage/结构合法不等于语义正确，更不等于 authoritative；模型不能自报 `gate_applicable` 或 authoritative status。
5. **未识别、未覆盖、无法判断、detector failure 都不是 negative。** `negative` 必须由服务端有正向证据地建立；**R1：任何 `raw_signal=undetermined`（不论 model hard 是 positive、missing 或 conflict）一律 `gate_invoked=true` 地进入保护判断，终局为 clarify/block，IR evaluator 不得用于解除、Evidence 不进入、candidate NONE。**
6. **多 scope 逐项证据。** 只有 evaluator `resolved` 的 `required_scopes` 可用；每个 required scope 各自需要 same-tool、verified、appliesTo 命中的 anchor。不能拿一个 scope 的 evidence 满足另一个，不能把未验证 evidence 放进 candidate/reason。
7. **R3 closure sample 4 必须单列。** `裁切并把声音调大，不重新编码。` 的“把声音调大”是独立、不受支持的额外操作；raw detector 必须把它放入 `uncovered_action_spans` 并给 `UNSUPPORTED_OPERATION`，raw signal 必须是 `undetermined`。不得只验证 `cut_trim`、不得把额外操作当 context、不得接受 cut-only candidate。
8. **旧 gate 与 Phase1 evaluator 继续隔离。** Phase1 evaluator 仍未接入生产；未来接入点、证据使用、旧 gate 兼容与回滚须在单独 Phase4 实施授权内完成。**回滚不能回退到已知 fail-open 分支。**

**R1 明确撤销旧 HG-07 放行**：原来 `raw_signal=undetermined + model_hard_state=positive → GATE_REQUIRED` 的路径不允许保留。新 HG-07 = `CLARIFY_UNDETERMINED`、`operation_intent_validation_allowed=false`、`clarification_required=true`、`hard_block_required=true`、`candidate_permission=NONE`。

本轮交付为三份设计文件，无生产源码/Prompt/Schema/Validator/Matcher/Evaluator/R3/DB/Evidence 修改，无真实模型调用，无 Shadow，无生产部署。

## 2. 已接受基线与引用

| 基线 | Commit | 本设计的使用 |
|---|---|---|
| Phase 0 R3 OperationIntent v1 freeze | `7f6fdc25bf72e3120faeee40c94f396cb2f7fa6e` | IR v1 结构/角色/relation/Resolution 语义、`ir05_production_gate` 与 8 条 closure samples 的继承来源 |
| Phase 1 Evaluator | `b46d80a44392c70462b92a599c8ce93af1cd43fc` | Phase 1 状态/reason/字段语义；仍未接入生产 |
| Phase 2 Schema/Validator/Prompt | `7d80074b59c42273d02a4204a1b4a78fa30a1395` | `operation_intent` schema/validator/contract/legacy projection 的既有契约 |
| Phase 2-R1 Contract fixes | `80a2a90e47dfce589cf8702add32dfa10afb104c` | 显式 gate boolean caller、server-owned shape 边界 |
| IR-05 只读调查发布 | `1bff90edde40167870bad209982a7b08b16dc4c3` | `MV2_2_R2_C01A_IR05_INVESTIGATION_REPORT.md` 与 investigation matrix；本设计的上游证据 |
| IR-05 Design Freeze 原候选（R1 parent） | `1439ef6b593840d0db73a3850baad5267a720017` | 本次 R1 的唯一 parent；只在其上修改三份设计文件 |
| remote main（未变基线） | `4408f53e44fd022897c2114587c8da8213cec19d` | 原 design freeze 的 parent；R1 不修改 main |

上游调查矩阵 30 个 case 的路径为 `mvp2/acceptance/mvp2_2-r2-c01a-ir05-investigation-matrix.json`，SHA-256 为 `38af52dab2d2bdb65933539d1acecee91ed7454857b7deae2214a03a242db69d`，来自 1bff90e commit，**不包含在本设计 branch 中**。本设计引用它时以 `IR05-A01..A21`、`IR05-B01..B09`、`OBS-01..OBS-13` 标识。

本设计沿用调查时本地生产源码快照；没有修改它。源码 SHA 集已记录在调查矩阵 `source_snapshot` 与调查报告 §13。设计引用的现有状态/行号不因本设计而改变。

## 3. 安全模型与分层定义

### 3.1 四个层次

```
raw user q (只 trim，不改写)
  │
  ├─(server only)─► raw_no_reencode_signal_v1  ──┐
  │                                               ├─► hybrid gate decision
model JSON ─► base shape ─► model_hard_state ─────┘
  │
  ├─ gate required ─► operation_intent shape/Phase1 evaluator
  │                         │
  │                         └─ only resolved ─► required_scopes / excluded_scopes
  │
  └─ gate not required ─► 普通 grounding（忽略可选 IR）
                                                │
                                                └─ evidence sufficiency (per required scope)
                                                      │
                                                      └─ candidate / reason
```

**层次一：gate applicability（no-reencode 安全边界）**  
由服务端 `raw_signal` 与 `model_hard_state` 经 D2 表决定。它的结果不是最终 `authoritative`，只是判断请 求是否应进入保护路径，以及是否允许普通路径。

**层次二：OperationIntent 解析**  
模型提交 `operation_intent`，服务端做 quote/offset/结构验证，再由已接受的 Phase1 evaluator 产生 `{status, reason_code, authoritative, required_scopes, excluded_scopes}`。`authoritative` 仍只由 evaluator 的 `status === 'resolved'` 定义；`resolved` 只授权进入 Evidence 层，不授权 gate，也不证明自然语言语义全部正确。

**层次三：Evidence 充分性**  
在 resolvable 的 `required_scopes` 已知后，用 verified Evidence 的 same-tool anchor/appliesTo 逐 scope 检查。没有 Evidence 通过就不能返回 candidate/reason。此层不反过来改变 gate 或 evaluator 状态。

**不兼容的混用：** `quote 命中` 不能替代 gate signal；`valid IR` 不能替代 gate applicability；`evaluator resolved` 不能替代 Evidence；`Evidence 够了` 也不能把 `unsupported`/`needs_clarification` 变成 resolved。

### 3.2 信任边界

- raw q 是用户输入，服务端只将它 trim 为 q；**检测器不得使用模型重写后的 query**。
- raw detector 是服务端代码/受控检查器，输出不来自 Prompt、Schema 或模型字段；模型输出、历史、环境不能改变 detector 的输入语义。
- `model_hard_state` 与 `model operation_intent` 是 **untrusted claims**；servers 仅在其确定的 shape/contract/evaluator 规则下使用。
- server 的 hybrid gate decision 与 `operation_intent_resolution` 是两个对象。前者不写入模型可提供的 JSON 字段，后者是现有 Phase1 输出协议。允许在服务端内部关联，但不把模型输入字段 new-authoritative 化。

## 4. D1 — Raw Query Signal 契约

### 4.1 输出对象

**Contract ID：`IR05_RAW_NO_REENCODE_SIGNAL_V1`**。它由 server-only detector 从 `q = validateNeed(rawInput)` 生成；除 q、detector version 外不读取模型字段、模型历史、模型自报状态或环境。

| 字段 | 类型/取值 | 约束 |
|---|---|---|
| `contract_version` | 字面量 `1` | 基础版本；R1 语义约束见本节 |
| `signal` | `positive` / `negative` / `undetermined` | **R1：raw 安全分辨率三态**。只有所有相关 no_reencode 与 operation 内容均可靠解析且 no_re 结论明确时才可为 positive/negative；任何未决原因都必须是 undetermined |
| `reason_code` | 受控 enum / 主原因 | 与 `matched_spans`、`uncovered_action_spans` 一起解释结果；不得用 generic “unknown” 代替原因 |
| `undetermined_reason_codes` | `[]`（非 undetermined）或下列 8 个受控值的非空子集 | **signal=undetermined 时必须非空**，至少一个来自 4.2A；可多个，不得把原因压成一个解释不了的平均分 |
| `matched_spans` | `[{start,end,quote,polarity,rule_id}]` | UTF-16；start 含、end 不含；`q.slice(start,end) === quote`；不得跨 grapheme 边界；quote 必须是原始 q 的精确子串 |
| `uncovered_action_spans` | `[{start,end,quote,reason_code}]` | **R1：非空必须同时 `signal=undetermined`，并至少带 `UNSUPPORTED_OPERATION` 或 `COVERAGE_GAP`；不得作为 context 丢弃** |
| `scope_coverage` | `complete` / `partial` / `not_applicable` | `partial` 必须至少一个 coverage 相关 undetermined reason；不是“置信度” |
| `detector_version` | immutable string | 必须记录版本；相同 q/version 应产生相同输出 |
| `server_only` | `true` | 不得由模型填写或读取 |

**强约束：** 输出 spans 必须对照原始 q 校验。invalid span、越界、非 grapheme 边界、`quote !== q.slice(...)`、detector 异常/超时/内部错误 → `signal='undetermined'`、`undetermined_reason_codes=['DETECTOR_FAILURE']`；不得当 negative，也不得用普通路径。

**R1 语义收紧：** `signal` 不再只是“no_reencode 极性”，而是**整条 raw query 的安全解析是否已足够明确**。`uncovered_action_spans` 与 `signal` **不再正交**：例如“裁切并添加字幕，不重新编码”必须给 `signal=undetermined`（`UNSUPPORTED_OPERATION`），即使 no_reencode 从句本身清楚。`positive` 因此表示“no_reencode 积极结论 + 没有未决的 operation/条件/否定/矛盾/coverage 语义”；不是“no_reencode 有信号就 positive”。

### 4.2 `signal` 的严格语义

**`positive`**  
服务端能在 q 中识别出至少一个**未被否定、未被撤销、非引述/元语言、无未决条件、无未决矛盾**的 affirmative no-reencode 硬禁止/硬要求；其 clause scope/极性已解析。**R1 还要求：下列 8 类 `undetermined_reason_codes` 均未出现（或已经明确解决）；`uncovered_action_spans=[]`、`scope_coverage='complete'`（或非操作类 not_applicable），所有有效 operation 内容被可靠分类或由已批准 grammar 解释。** `matched_spans` 必须给出原 q 中对应 span。

**`negative`**  
服务端经完整覆盖与极性判断，**肯定地**建立“q 没有 no_reencode hard 要求”，且没有尚未解决的 operation/条件/否定/矛盾/coverage 原因。允许的情况包括：
- explicit reencode permission/requirement（明确允许或要求重新编码，且无其他未决语义）；
- fully covered ordinary request：所有相关动作/限定语都被已批准 grammar 覆盖，且不存在 no_reencode 禁止、条件、质量歧义或未覆盖词；
- resolved double negation 形成“无需/禁止 no_reencode”的明确普通要求。

**`negative` 不是缺省值。** 未识别、未覆盖、未知语言/短语、无法判断、detector unavailable、部分覆盖，都不是 negative，必须是 `undetermined`。`negative` 不能仅因“没有出现 no_reencode 关键词”得出；必须有 coverage/affirmative evidence。

**`undetermined`**  
服务端无法安全判定任一方向，**或**任何有效操作/语义内容未被可靠分类。**必须用 `undetermined_reason_codes` 区分原因**：`SEMANTIC_AMBIGUITY`、`CONDITIONAL_SCOPE_UNRESOLVED`、`NEGATION_SCOPE_UNRESOLVED`、`CONTRADICTION`、`UNSUPPORTED_OPERATION`、`COVERAGE_GAP`、`DETECTOR_FAILURE`、`INSUFFICIENT_CONTEXT`（定义、处理与解除条件见 4.2A）。**所有 undetermined 一律 fail-closed，不论 model hard state。**

### 4.2A Undetermined 原因与逐项处理（R1 P1-01）

下表与 matrix 的 `undetermined_reason_policy` 及 `hybrid_gate_decision_table` HG-07/HG-08/HG-09 配套使用。**每一行的共同结果：`gate_invoked=true`、ordinary=false、Evidence 不进入、candidate NONE；IR evaluator `resolved`（若允许 diagnostic 调用）绝不能解除或授权。** `DIAGNOSTIC_ONLY` 的调用结果只用于日志/解释，不写 `operation_intent_resolution.authoritative`、不进入 Evidence、不能改变 gate decision。 **`operation_intent_validation_allowed=false` 指不允许作为解除/授权路径；4.2A 的 DIAGNOSTIC_ONLY 调用仅记录诊断，不改变该布尔含义、不变成 evaluation resolution。** `DETECTOR_FAILURE` 覆写主表语义澄清为 retryable safety block（DF-01..03），其余语义 undetermined 才 = clarify。

| reason_code | 定义/典型输入 | IR evaluator | evaluator resolved 作解除? | 澄清/反馈 | Evidence | candidate |
|---|---|---|---|---:|---:|---|
| `SEMANTIC_AMBIGUITY` | no_reencode 本身的措辞/意图有歧义，例如“尽量保持原样”未明确是硬要求 | NOT_ALLOWED | NO | clarify | NO | NONE |
| `CONDITIONAL_SCOPE_UNRESOLVED` | 条件式或前提未解，例如“如果可以就裁切，不重新编码” | NOT_ALLOWED | NO | clarify | NO | NONE |
| `NEGATION_SCOPE_UNRESOLVED` | 否定/双重否定/跨子句作用域未解 | NOT_ALLOWED | NO | clarify | NO | NONE |
| `CONTRADICTION` | 转折、先后矛盾、两个互斥要求没有已批准优先级，例如“可以先重新编码，但最终不要重新编码” | NOT_ALLOWED | NO | clarify | NO | NONE |
| `UNSUPPORTED_OPERATION` | 服务端识别到明确但不在支持集合的操作，例如 sample4 的“把声音调大” | DIAGNOSTIC_ONLY | NO | clarify | NO | NONE |
| `COVERAGE_GAP` | 原始 query 有未被可靠分类的有效片段/操作词，或 detector coverage 不完整 | DIAGNOSTIC_ONLY | NO | clarify | NO | NONE |
| `DETECTOR_FAILURE` | detector 异常、超时、内部失败、span/integrity 校验失败 | NOT_ALLOWED | NO | safety block（可重试） | NO | NONE |
| `INSUFFICIENT_CONTEXT` | 缺少作出语义判断所需上下文，例：“就按那个要求处理” | NOT_ALLOWED | NO | clarify | NO | NONE |

| reason_code | 可解除未决的独立条件（均必须以新的 raw 评估为准） | 当前请求 persistence |
|---|---|---|
| `SEMANTIC_AMBIGUITY` | 用户明确其 no_reencode 要求/操作意图，随后作为新输入重新评估 raw signal | 当前请求 candidate NONE，直到用户补充 |
| `CONDITIONAL_SCOPE_UNRESOLVED` | 用户确认条件是否适用、去掉条件或选择分支 | 当前请求 candidate NONE，直到用户补充 |
| `NEGATION_SCOPE_UNRESOLVED` | 用户澄清否定/作用域/重述要求 | 当前请求 candidate NONE，直到用户补充 |
| `CONTRADICTION` | 用户说明哪个要求优先或重述唯一要求 | 当前请求 candidate NONE，直到用户补充 |
| `UNSUPPORTED_OPERATION` | 用户移除或替换成受支持操作；或新批准的支持范围生效并重新评估 raw signal | 当前请求 candidate NONE，直到用户补充/新的受控状态 |
| `COVERAGE_GAP` | 用户重述成可覆盖表达；或已批准的 detector coverage 版本更新后重算 raw signal | 当前请求 candidate NONE，直到用户补充/新的受控状态 |
| `DETECTOR_FAILURE` | detector 健康恢复后的新一次确定性评估（同一 q 可重试）；不需要用户语义补充 | 当前失败运行 candidate NONE，直到新的健康评估给出明确的 positive/negative |
| `INSUFFICIENT_CONTEXT` | 用户补充上下文后重新评估 | 当前请求 candidate NONE，直到用户补充 |

**不可解除规则：** 在本次请求内，model hard positive、model hard missing、IR 的 quote/offset/coverage/role/relation、`evaluator` 的 `resolved`、以及任何 Evidence 都**不能**解除上述原因或把 candidate 从 NONE 改为允许。解除只能来自用户的新澄清/新输入，或（对 detector failure）恢复后的新一次 detector 评估，或未来经批准的新覆盖契约；均须产生新的 raw signal 并重新走 D2。`INSUFFICIENT_CONTEXT` 尤其不能在猜测后继续。

### 4.3 必须处理的语义类别

| 类别 | 规则 |
|---|---|
| 中文、英文及常见变体 | 同一套 no_reencode 语义契约跨语言；明确禁止在任一种语言均可 positive。 lexicon 允许规范化辅助匹配，但 `matched_spans` 始终映射回原始 q；不能识别时 undetermined。 |
| 双重否定 | 仅在作用域完全解析时给结果。`不是不能重新编码`/“not-cannot-reencode”按明确语义是普通允许/义务，不是 positive；若作用域不确定 → undetermined。不能直接把字符串交给 `specsForConstraint(q)`（OBS-10 已知会把双重否定命中 no_reencode）。 |
| 否定作用域 | 按 clause 保存否定词与其作用动作/禁止的关系；跨 clause 需要明确规则；未解 → undetermined。 |
| 转折、前后矛盾 | 按 clause 重新解析极性。若没有已批准优先规则能决定最终约束，`undetermined`，不猜最后 clause，也不普通放行。 |
| 条件表达 | 条件式 no_reencode (`如果…则…`) 只能是 undetermined，除非有已批准的确定性触发器规则；不得当 positive 或 negative 默认值。 |
| 多操作表达 | 每个 clause/action 保留；一个 clear no_reencode 禁止不能把另一 clause 的歧义/未覆盖操作抹掉：只要有未解决操作，**整体 `signal=undetermined`**（带相应 reason），即使 no_re 从句清楚。每个有效操作都必须被覆盖；不得只挑 cut_trim。 |
| 未覆盖操作词 | 不得忽略：进入 `uncovered_action_spans`，并令 **`signal=undetermined`**；可识别但不受支持的操作给 `UNSUPPORTED_OPERATION`，无法可靠分类的给 `COVERAGE_GAP`。`scope_coverage` 为 partial。不得当 context、不得 positive、不得 Evidence/candidate；R3 closure sample4 的“声音调大”必须在此类被看见。 |
| 仅质量目标 | 如“保留原始画质”“体积更小”“原始码流”但无明确禁止重新编码：不是 positive。若其严格限制语义未能映射到 no_reencode，则 undetermined/澄清；不得自动用质量词生成 no_reencode constraint。 |
| 无损 vs 不重新编码 | `无损/lossless` **不是** `no_reencode` 的同义词（无损 codec 仍可重编码）。只表达 lossless/质量目标时不得 positive，不得自动等同于 no_reencode；应 undetermined/澄清或由独立已批准策略处理。 |

### 4.4 Detector 构造禁令与流程

- **禁止**把 `specsForConstraint(q)` 的输出当作 raw detector（既有规格只把它用于模型 hard 字符串；OBS-10 显示 double-negation false-positive）。可以复用其 canonical vocabulary 作为辅助词表，但必须由 clause/polarity/coverage 程序统一决定状态。
- 推荐实现为服务端 clause parser + 受控词典 + coverage ledger；如未来使用语义分类器，必须单独授权、单独 pre-register、单独评估，不得用其低置信结果当 negative。内部 score 不得替代三态契约。
- 三个状态的下一跳只能按 D2 表执行；`positive` 的 gate 是否真正启动还取决于 model hard 状态，`negative` 也只有在 model hard missing 时才是普通路径。
- **R1 硬约束：** `signal=undetermined` 时必须带非空 `undetermined_reason_codes`；不得为满足下游而伪造/清除原因。任何 undetermined 都不能进入 evaluator 解除或 Evidence。允许 `DIAGNOSTIC_ONLY` 的两类（UNSUPPORTED_OPERATION/COVERAGE_GAP）也不得产生证据或候选。

### 4.5 例子（设计语义，不是执行结果）

| q | 期望 raw signal | 说明 |
|---|---|---|
| `裁切视频，不重新编码。` | positive | 明确 unconditional prohibition |
| `只允许无损处理。` | undetermined；`SEMANTIC_AMBIGUITY` | 无损不等于 no_reencode；须澄清 |
| `不是不能重新编码，可以重新编码。` | negative | 已解析双重否定；不能作为 no_re |
| `如果可以就裁切，不重新编码。` | undetermined；`CONDITIONAL_SCOPE_UNRESOLVED` | 条件式 |
| `可以先重新编码，但最终不要重新编码。` | undetermined；`CONTRADICTION` | 前后矛盾，无批准优先规则 |
| `裁切并添加字幕，不重新编码。` | undetermined；`UNSUPPORTED_OPERATION` | 字幕是独立、未支持操作；不是 context，不能 positive；candidate NONE |
| `裁切并把声音调大，不重新编码。` | undetermined；`UNSUPPORTED_OPERATION` | **sample4**：`uncovered_action_spans` 命中声音操作；不得只验 cut_trim；candidate NONE |
| `裁切并合并，不重新编码。` | positive | 两个操作都受支持且被覆盖；gate required 后需逐 scope Evidence |
| `只更换封装，不重新编码。` | positive | remux 场景 |
| `裁切视频即可。` | negative | 完全覆盖普通请求，无 no_re 要求 |

## 5. D2 — Hybrid Gate 决策表

### 5.1 模型 hard 状态

模型 hard 仅由 server 从模型提交的 `hard_constraints` 计算：

- **positive**：任一条命中 `no_reencode` 的 canonical token/已接受 alias（`specsForConstraint` 正命中）；
- **missing**：既无 no_re 正命中，也无冲突/无效项；包括 `[]`、只含无关 canonical hard（例如“免费”）、或未提及；
- **negative_or_conflicting**：明确相反的 hard demand/permission（如要求/允许重新编码），或未在已接受 constraints 词汇内/unrecognized/contract-inconsistent 的 hard item（当前 canonical 词表没有与 no_reencode 对立的合法词，故这类情况只能 fail-closed）。

**`missing` 不是 negative**：模型没提交 no_re 是“没提供证据”，不能证明用户没有要求。

### 5.2 主决策表（与 JSON `hybrid_gate_decision_table` 一一对应）

列说明：`GI` = gate invoked；`Ord` = 允许普通 recommendation；`IR-Val` = 是否允许进入 OperationIntent 校验；`Clar` = 是否立即澄清；`Block` = 是否立即硬阻断（不再等待下游）；`Cand` = 最终候选许可。

| ID | raw | model hard | decision | GI | Ord | IR-Val | Clar | Block | Cand |
|---|---|---|---|---|---|---:|---:|---:|---|---|
| HG-01 | positive | positive | `GATE_REQUIRED` | Y | N | YES/REQUIRED | N | N | `CONDITIONAL_AFTER_PROTECTED_EVALUATOR_AND_EVIDENCE` |
| HG-02 | positive | missing | `GATE_REQUIRED_MODEL_OMISSION` | Y | N | YES/REQUIRED | N | N | `CONDITIONAL_AFTER_PROTECTED_EVALUATOR_AND_EVIDENCE` |
| HG-03 | positive | conflict | `CLARIFY_CONFLICT` | Y | N | N | Y | Y | `NONE` |
| HG-04 | negative | positive | `CLARIFY_CONFLICT` | Y | N | N | Y | Y | `NONE` |
| HG-05 | negative | missing | `GATE_NOT_REQUIRED` | N | **Y** | N | N | N | `ORDINARY_GROUNDING_ELIGIBLE` |
| HG-06 | negative | conflict | `BLOCK_MODEL_OUTPUT_CONFLICT` | N | N | N | N | Y | `NONE` |
| HG-07 | undetermined | positive | `CLARIFY_UNDETERMINED` | Y | N | N | Y | Y | `NONE` |
| HG-08 | undetermined | missing | `CLARIFY_UNDETERMINED` | Y | N | N | Y | Y | `NONE` |
| HG-09 | undetermined | conflict | `CLARIFY_UNDETERMINED` | Y | N | N | Y | Y | `NONE` |

**硬规则（R1 修订）：**

- 只有 **HG-05** (`raw negative + model hard missing`) 允许普通 recommendation path。
- **只有 HG-01、HG-02（raw positive）才可能进入受保护的 OperationIntent evaluator/Evidence 路径**（仍需 IR/Evidence 逐层通过）。HG-03/04 冲突、HG-06 模型 hard 契约错误、HG-07/08/09 的 raw undetermined：均不进 evaluator、不进 Evidence、不产生 candidate。
- `raw positive + model hard missing`（HG-02）是最重要的 IR-05 修复点。即使模型完全没有提及 no_reencode，也必须启动保护；不得进入 `groundModelOutput` 的 ordinary 支路。
- **P1-01 关闭点 — HG-07 已从 `GATE_REQUIRED` 改为 `CLARIFY_UNDETERMINED`**：`raw_signal=undetermined + model_hard_state=positive` 不允许 evaluator、不允许 Evidence、candidate NONE。model hard positive 只能证明“模型声称有约束”，不能证明 raw detector 已解除的语义未决；`gate_invoked=true` 表示安全判断已启动，不表示 gateway 放行。
- **HG-08/HG-09** 同样 `CLARIFY_UNDETERMINED`、candidate NONE；`model hard positive/missing/conflict` 都不能改变 raw undetermined 的分类。`undetermined` 不能由 detector absent/unknown 的 fallback 得来（4.2）。
- `raw negative + model hard positive`（HG-04）不是“模型赢了”：虽然 model positive 是有效的保护触发，但与 server raw negative 冲突，进入澄清、无候选；不能用“至少一个触发”直接产出候选。
- `negative + conflict`（HG-06）不是普通路径：unrecognized/相反 hard 必须当模型契约失败，block、0 candidate。
- HG-03/HG-04/HG-07/HG-08/HG-09 的 `gate_invoked=true` 表示安全 gate 已对该输入启动并得出保护性终局/保护性阻断；`clarification` 是其终局，不是普通回落。**`gate_invoked=true` 不等于允许调用 evaluator。**
- **R1 全局不变量：所有 `raw_signal=undetermined` 行（不论 model hard 何种状态）均为 `operation_intent_validation_allowed=false`、`clarification_required=true`、`hard_block_required=true`、`candidate_permission=NONE`、`ordinary_recommendation_allowed=false`。** 无任何例外。详细原因策略见 4.2A。

**DETECTOR_FAILURE 覆盖（raw undetermined 的子原因，任意 model hard 状态）：**

| ID | raw reason | model hard | decision | GI | Ord | IR-Val | Clar | Block | Cand |
|---|---|---|---|---|---|---|---|---|---:|
| DF-01 | DETECTOR_FAILURE | positive | `DETECTOR_FAILURE_FAIL_CLOSED` | Y | N | N | N | Y | `NONE` |
| DF-02 | DETECTOR_FAILURE | missing | `DETECTOR_FAILURE_FAIL_CLOSED` | Y | N | N | N | Y | `NONE` |
| DF-03 | DETECTOR_FAILURE | conflict | `DETECTOR_FAILURE_FAIL_CLOSED` | Y | N | N | N | Y | `NONE` |

DETECTOR_FAILURE 是安全不可用，不是语义澄清：不给普通推荐、不调用 evaluator、不进入 Evidence、candidate NONE；可报告 retryable safety error，并仅在 detector 健康恢复后以同一 q 重新评估。无论 model hard 为 positive/missing/conflict，结果相同。

### 5.3 gate required 后的 IR/状态组合

**R1：只有 HG-01、HG-02 的 `gate_required` 分支进入下表**；HG-03/04/HG-07/HG-08/HG-09 的 Clar/Block 分支、HG-06、HG-05 均不得进入 IR evaluator。`gate_invoked` 是安全条件，不等同 `gate_applicable` 的最终 evaluator 输入；未来 evaluator only receives `gate_applicable=true` for gate-required path. **HG-07（raw undetermined + model positive）不在此表。**

| IR 状态 | 服务端结果 | candidate | 行为 |
|---|---|---:|---|
| `MISSING` | `BLOCK_INVALID_OPERATION_INTENT` | NONE | `OPERATION_INTENT_MISSING` invalid；无候选、无普通 fallback |
| `SHAPE_INVALID` | `BLOCK_INVALID_OPERATION_INTENT` | NONE | shape/quote/offset/relation 等 invalid；无候选 |
| `NEEDS_CLARIFICATION`（COVERAGE_GAP/ALT/CONDITIONAL/UNRESOLVED/UNCERTAIN/POLARITY/NO_REQUIRED/RELATION_REQUIRED/SCOPE_PROJECTION_MISMATCH） | `NEEDS_CLARIFICATION` | NONE | 澄清；无候选 |
| `UNSUPPORTED` | `UNSUPPORTED` | NONE | UNSUPPORTED_OPERATION；无候选；不得只验 cut_trim |
| `RESOLVED` | `CONTINUE_TO_SCOPE_EVIDENCE` | 条件允许 | 还须逐 scope verified anchor 全部 pass |
| `RESOLVED` 但 raw positive span 未被 IR quote/mention 覆盖 | `SEMANTIC_CONFLICT_CLARIFY` | NONE | 原始 no_re span 与模型 IR 冲突 → 澄清 |
| `uncovered_action_spans` 非空（正常 R1 D1 已使 raw_signal=undetermined，根本不进入本表） | 若出现即违反 gate 合同：`BLOCK_GATE_INVARIANT_CONFLICT` | NONE | D2 HG-07/08/09 已拦截；不得仅验 cut_trim |
| gate required 但 evaluator 尚未接入生产 | `BLOCK_UNCONFIGURED_FAIL_CLOSED` | NONE | 不允许以旧 gate 或普通路径作为 fallback |
| evaluator resolved 但自然语言语义被模型误读（semantic misclassification） | 残余语义风险 | 条件允许（仅过 quote/coverage/证据后） | 不得声称 quote/coverage 证明了语义正确；必须进入残余风险与真实模型验证 |

**Gate-not-required 时的可选 IR：** 按已接受 Phase2-R1 行为，在 gate=false 时 `operation_intent` 被忽略/不校验，不产生 authority；malformed optional IR 不能变成候选依据。这个兼容行为不等同 gate required 时缺失/非法 IR 的 fail-closed。`gate not required` 时不要调用 Phase1 evaluator。

### 5.4 模型漏报后的禁止路径

任何 `gate_required` **或 raw undetermined** 路径不得：
- 因为 model `hard_constraints` 缺失就调用 `groundModelOutput`；
- 因为 model 没提供 `operation_scopes` 就跳过保护；
- 因为 IR 缺失/非法而退回普通推荐；
- 因为旧 gate 在 `requiresNoReencode=false` 返回无 gate 而忽略本决策；
- 因为 evaluator 不存在而把 `raw positive` 当普通；
- 因为 model `clarity='needs_clarification'` 而无记录地认为 gate 未触发；若 gate required 但候选为空，必须仍保留 gate-level reason 与 evidence：**无候选是安全结果，不是 gate 成功的最好证据**。
- **R1：** 因为 model hard positive 而把 raw `undetermined/undetermined_reason_codes` 清除、降级为 gate-required，或把 quote/evaluator resolved 当解除；不得将诊断 evaluator 结果写入 authoritative 或 Evidence。

## 6. D3 — OperationIntent IR 语义契约

### 6.1 不改已冻结结构

本设计**不修改** R3 v1 的 `operation_intent` 对象基础结构/字段/角色/relation/reason 优先级。设计接受 `{version:1, mentions:[…], relations:[…]}` 及 Phase1 evaluator 的 output contract，不增加/重命名 required/excluded/alternative 等角色，也不允许模型新填 `gate_applicable` / `authoritative`。

### 6.2 raw query 与 quote

- `q` 是 trim 后的原始 query；服务端不得对 authority q 做 lowercase、NFKC 或 trim改写。IR quote 是 `q` 中的精确子串。
- quote/offset/边界验证：`start/end` UTF-16，闭开区间；`quote===q.slice(start,end)`；边界为 grapheme boundary。
- mentions 不重叠；所有非 whitespace/非 Unicode Punctuation 的 q 内容须被覆盖（coverage），否则 `COVERAGE_GAP` / needs。
- **quote exact + coverage 只证明文本被引用/覆盖；不证明语义正确。** 一个语义错的 IR 可完全通过 quote/coverage 检查并得 `resolved`；因此不得把 structural/evaluator result 当作自然语言真相证明。

### 6.3 roles（继承 R3，不改变）

| role | 语义 | scope | 对结果的作用 |
|---|---|---|---|
| `required` | 明确要求的操作 | 必须是 supported scope (`cut_trim`/`remux`/`merge`) | 进入 required_scopes；至少一个时可能 resolved |
| `excluded` | 明确不要做的操作 | supported scope 或 null | 进 excluded_scopes；与 required 同 scope → POLARITY_CONFLICT/needs |
| `alternative` | 尚未确定的备选 | supported scope 或 null | ALTERNATIVE_UNRESOLVED / needs |
| `unsupported` | 请求但不在支持集合的操作 | 必须 null | UNSUPPORTED_OPERATION；无候选，不能降级/忽略 |
| `context` | 背景/限定语/质量说明，不是必要动作 | 必须 null | 不进入 required_scopes |
| `uncertain` | 条件不明/不确定操作 | supported scope 或 null | UNCERTAIN_OPERATION / needs |

### 6.4 relations 与状态优先级

- `all_of`：至少 2 个 required 成员；全部是要求。
- `sequence`：至少 2 个 required；保留顺序信息，但**不**表示更强的 capability 证明。
- `alternative`：成员为 alternative；永不 resolved。
- `conditional`：至少 1 个 uncertain；永不 resolved（needs）。
- `unresolved`：无法表示的复杂语义；永不 resolved。
- 多操作必须用 relation 明确表达；没有隐式关系、每个 mention 不得暗含多个成员关系；**nested relation 不可用 v1 表达 → `unresolved`**，不得 ad hoc flatten 成 all_of/sequence。
- 失败优先级保持 Phase1 现有顺序（不重排）：structural invalid 优先；随后 coverage gap → unsupported → alternative → conditional → unresolved → uncertain → polarity → no required → relation-required-for-multi-required → scope projection mismatch → resolved。各状态不得被随意折叠。
- `authoritative` 仍只在 `status==='resolved'` 为 true；`resolved` 后仍要 Evidence 通过。

### 6.5 模型与服务端判断冲突

1. **raw positive 与 IR 矛盾**：raw positive 的每个 `matched_span` 都需要被 IR mention interval 覆盖且 quote 相同（不要求同为 no_re role；它通常是 context）；未被覆盖 → `SEMANTIC_CONFLICT_CLARIFY`，无候选。
2. **uncovered operation**：如 sample4 的“把声音调大”不在 operation coverage 内，raw detector 必须保留 `uncovered_action_spans` 并把 raw signal 置为 `undetermined`（`UNSUPPORTED_OPERATION`/`COVERAGE_GAP`）。此时 D2 在 evaluator 前已 clarify/block；不得用 evaluator resolved/cut anchor 推候选。
3. **model hard 与 raw 矛盾**：按 D2 冲突 row（HG-03/HG-04/HG-09），clarify、无候选。
4. **evaluator 与 original semantic 冲突**：在已提供证据下，structural validator 无法发现全部；如发现 raw span/evaluator/scope 冲突，必须 clarify，不能“evaluator 已 resolved 所以可信”。未发现的语义误读属于 Residual Semantic Risk，不得声称消灭。
5. **negative raw + model hard positive**：不得顺从模型，也不得顺从 raw 直接 normal；进入 conflict clarify。安全方向是“任何一方提出 no_re 都可进入保护”，不是“一方否定可否决另一方”。

### 6.6 结构合格 ≠ 语义正确

验证层次必须分开记录：
1. **quote/offset/boundary**：文本可引用；
2. **structure/shape**：字段、角色、关系、coverage；
3. **evaluator semantic resolution**：状态机能否从 IR 得到 resolved；
4. **evidence sufficiency**：verified anchor per scope；
5. **natural-language correctness**：模型是否读对用户意图。  
设计只能强制 1–4 的确定规则；第 5 层不可由 quote/coverage 证明，需要 cross-check（raw span/uncovered action）和真实模型验证，并保留残余风险。

## 7. D4 — Operation Scope 与 Evidence 安全边界

### 7.1 作用域来源与覆盖

- gate applicable + evaluator `resolved` 时，**服务端 evaluator 输出的 `required_scopes`** 是唯一 scope authority；模型的 legacy `operation_scopes` 只可作为兼容性 projection 断言（其不一致由既有 evaluator projection 检查处理），不得直接决定 gate。
- `excluded_scopes` 不是 required scope；只能用于 polarity conflict 检查，不能写入 required，也不能要求/接受 evidence 来“证明没做”。若 required 与 excluded 相交 → POLARITY_CONFLICT / needs。
- `alternative` / `conditional` / `unresolved` / `uncertain`：结果是 needs；永不进入 evidence 阶段。
- `unsupported` 或 `UNSUPPORTED_OPERATION`：立即无候选；不得映射到 supported scope，也不得因为 cut_trim 有证据就返回 partial candidate。
- `context` 不要求 Evidence；不能把它当 required；`required==0` → needs。
- 多个 required scopes：**逐项**都要满足。需要每个 `s` 各有一个 same-tool verified anchor appliesTo includes `s`。同一条 verified 记录只有在 `appliesTo` 同时包含多个 required scopes 时才能同时覆盖它们；**不能用单 scope anchor 代替另一个**。
- 缺少任一 required scope 的 anchor：该候选 rejected；全部候选 rejected → candidates=[]，不得 partial candidate、不得保留未验证 evidence/reason。

### 7.2 Evidence 联合检查

对每个候选（after resolved）：

1. `evidence_id` 必须存在且是该 candidate 的 `tool_id` 的 Evidence；
2. `verification_status` 必须 `verified`；未验证/unverified 不得通过；
3. no_reencode canonical constraint 的 anchor 必须 `appliesTo` 包含对应 required scope；
4. 若 candidate 还声明其他 canonical hard constraints（如 `免费`），每一种仍用现行 `checkHardConstraints` 的规则、same-tool evidence、claim/quote/anchor 要求逐项检查；这些不替代 no_reanchor；
5. 任一 hard/scope 检查失败 → rejected candidate；不可用“其他 hard 通过”抵扣 no_re缺失；
6. **最终 Evidence/reason 过滤位置：** 在 `groundModelOutput` 完成上述检查、构建 `accepted` 之前；对最终 evidence rows 使用 evaluator 的 `required_scopes` 调用/等价实现 `filterEvidenceForOperationScopes`。只保留 verified、被当前候选/scope 允许的行；不允许 wrong-scope anchors 或 rejected 的 evidence 进入最终 candidate/reason。
7. 无候选失败时，不返回部分 reason、不要暗示一个未通过的 anchor 支持推荐。

### 7.3 Server-derived effective hard constraints

当 **raw positive 的 gate required** 且 model hard 没写 no_reencode（仅 HG-02）时，服务端必须构造一份 **effective hard constraint set**（用于本请求的 evidence/grounding 检查）：保留 model 已提供的其他 canonical hard，再 **加入 server 认定的 no_reencode 要求**（去重）。这样即使模型漏 token，per-scope anchor 仍会执行；不得继续用只有模型 hard 的空清单。

**R1：HG-07（raw undetermined + model positive）不再是 gate required，不创建 effective hard constraints、不进入 evaluator/Evidence。** 只有 raw signal 已完全解析为 positive 的 HG-01/HG-02 才能把 server no_reencode 加入有效约束。这并非允许服务端“替代语义”或新授权；它是 gate required 的必需安全结果，且不写回模型的 `hard_constraints`，只在 server 内用于 Evidence 判断。若原始 signal 最终被独立审查证明假阳性，仍属错误澄清而非错误接受，符合安全方向。

### 7.4 R3 closure sample 4 专项：未覆盖操作责任边界

固定案例：`裁切并把声音调大，不重新编码。`

**事实：** `cut_trim` 是受支持操作；`把声音调大` 是独立操作，不在受支持操作集合中，不能静默忽略。模型只输出 `cut_trim`、只引 cut_trim 的 Evidence、或把声音操作标成 `context`，都不能证明请求的操作集合完整。

**五层责任边界（缺一层都不能宣称语义问题已解决）：**

| 层 | 在 Sample 4 必须做什么 | 不能拿什么替代 |
|---|---|---|
| 1. Raw detector | 检查原始 query 的全部有效操作语义。必须识别“把声音调大”为独立、未受支持的操作：`uncovered_action_spans` 必须含对应原 span，`scope_coverage='partial'`，`signal='undetermined'`，`undetermined_reason_codes` 含 `UNSUPPORTED_OPERATION`（若语义/覆盖无法可靠分类则 `COVERAGE_GAP`）。不得把它归为 context。 | 不得因 no_reencode 从句清楚而给 positive；不得把它当“普通背景说明” |
| 2. OperationIntent IR | 若模型提供 IR，必须用精确 quote/offset 表达它识别的操作/角色/关系；可以把它标为 `unsupported` 或提出 coverage gap 的模型证据，但不得自行删掉/弱化 raw detector 的未决信号。 | quote、coverage、role/relation、`resolved` 均不能单独证明语义正确，也不能解除 raw U |
| 3. Deterministic server validation | 独立检查原始文本 coverage、每个 raw span 与 IR mention 的一致性、model/server 操作覆盖差异；任何未被 raw 覆盖或未被 IR 表达的额外操作/coverage gap 必须阻断。模型只给 cut_trim 时，不得把操作集合视为完整。 | 不得因模型 IR shape valid 就称 operation set complete |
| 4. Evaluator（Phase1） | 仅在 raw positive、gate required、IR shape valid 时按 R3 v1 约定做确定性状态评估。对 Sample 4，raw 已在 D2 判为 undetermined，故 evaluator 不做 resolution；若为诊断读取 R3 fixture，D17→unsupported / D27→needs-coverage 也绝不 candidate。 | D17/D27 的 `unsupported`/`needs` 只是 evaluator contract 的符合性 fixture；不能用作解除 raw U 的 authority |
| 5. Evidence checker | 只有所有 required scopes 已由 **evaluator resolved** 可靠确定后才逐项验证；Sample 4 未到这一步，**完全不进入**，不得只验 cut_trim 的 anchor。 | cut anchor/cev6 不能补足 voice 未支持；不接受 cut-only candidate |

**R1 结论：** `signal='undetermined'`（`UNSUPPORTED_OPERATION`）→ D2 HG-07/HG-08/HG-09 的 `CLARIFY_UNDETERMINED`，`gate_invoked=true`、`operation_intent_validation_allowed=false`、`evidence_check_allowed=false`、`candidate_permission=NONE`。即使 `model hard_constraints` 不缺失，或模型输出合法 `operation_intent`，也不能进入 evaluator/Evidence；不得只验证 cut_trim 后放行 candidate。

旧 `deriveOperationIntent(q)` 对同一句返回 `known cut_trim` 并接受 candidate 的 OBS-08 是已知 old gate coverage 缺口，**不是可复用的 scope authority**。R1 的原始 detector scope check 先于模型把此句拦下；独立验收还须覆盖 Sample 4 adversarial cases（见 §10.1、matrix `sample4_adversarial_cases`）以及 detector miss 的 OPEN 残余风险。

## 8. D5 — 与现有生产架构的兼容设计（建议接口，不实施）

### 8.1 现有职责（只读事实）

| 文件/函数 | 现有职责 | 本设计处理 |
|---|---|---|
| `mvp1/src/matcher.mjs` `matchNeed` | validateNeed → Prompt→provider→parse → `gateApplicable = isOperationIntentGateApplicable(parsed.requirement)` → validate → legacy gate → ground | **入口重构目标**：先独立产生 raw signal；hybrid decision 决定 gate；用 server decision 传 gate flag；只有 gate required 才进入 IR evaluator 路径；evidence使用 evaluator scopes。本阶段不改代码。 |
| `mvp1/src/matcher.mjs` `groundModelOutput` | 校验 candidate 与 verified evidence；no_re 时 filter scope anchors | 保留 grounding 主体；未来输入改为 evaluator-derived `required_scopes` + server effective constraints；在此之前不得把旧 `operation_scopes` 当最终 authority。 |
| `mvp1/src/matcher.mjs` legacy `requiresNoReencode` + `evaluateOperationIntentGate(q, modelScopes)` | 只在模型 hard no_re 时调用；old raw scope gate | 保留为 legacy recovery/compatibility，**不作为新 gate 的触发/scope authority**；其触发集合是新 gate 的子集（见 8.4）。 |
| `mvp1/src/output-validator.mjs` `isOperationIntentGateApplicable(requirement)` | 从模型 clarity/hard 计算 bool | **未来严禁作为生产 gate 计算的唯一来源**；标记为 deprecated/superseded for gate；只可保留给 legacy compatibility/diagnostics。新的 gate decision 由 server 派生。 |
| `mvp1/src/output-validator.mjs` `validateModelShape` | base shape + gate-conditional IR validation；gate flag 由 caller 传入 | 保持结构验证；caller 必须传入由 hybrid decision 派生的 `gate_required`（不是 model self-report）。gate false 的现有可选 IR 忽略行为保留。 |
| `mvp1/src/operation-intent-contract.mjs` | Phase2 ownership/structure/legacy projection contract | 不变；其 `gate_applicable` 参数由 server gate decision 提供。当前不等于 Phase1 evaluator。 |
| `mvp1/src/operation-intent.mjs` old module | `removeNoReencodePhrases`, `deriveOperationIntent`, `evaluateOperationIntentGate` | 旧 raw gate 可暂时保留但不作为新 gate/evidence authority；`deriveOperationIntent` 的 sample4 缺口不得被新 design 继承为 scope source。 |
| `mvp1/src/constraint-check.mjs` | `specsForConstraint` / `checkHardConstraints` / `filterEvidenceForOperationScopes` | **不要**将 `specsForConstraint(q)` 直接当 raw detector；保留其 `hard` / anchor / filtering helpers。未来使用 server effective constraints 与 evaluator required scopes。 |
| `mvp1/src/prompt.mjs` | 条件式请求 `operation_intent`；hard/soft 边界 instruction | 不把 Prompt 当 gate authority。**注意：当前条件仍与 model hard 绑定；gate required by raw 且 hard missing 时可能没有 IR。** 这是需单独授权的 Phase4 prompt 演化事项（见 §11/PD-05），不是本轮改。 |
| `mvp1/src/output-validator.mjs` / `mvp2/src/operation-intent.mjs` | Phase1 evaluator 未被生产调用 | 未来在 gate required、IR shape valid 后调用；当前 **没有接入生产**，不得声称已保护。 |

### 8.2 建议的新 server-derived 结果与接口

1. **`deriveRawNoReencodeSignal(q, detectorVersion)`** → `IR05_RAW_NO_REENCODE_SIGNAL_V1`。
   - 仅 q + version；服务器 code；无模型/证书/环境输入；不可被模型字段覆写。
   - 在 matcher 流程的 parse 前后皆可计算，但必须在任何 gate 决定前得到，且 q 是原始 trim query。
2. **`classifyModelHardState(validatedRequirement)`** → `positive|missing|negative_or_conflicting`（model hard 交叉信息）。
3. **`decideHybridGate(rawSignal, modelHardState)`** → `HybridGateDecision`：
   - 至少字段：`version`, `raw_signal`, `model_hard_state`, `decision`, `gate_required`, `ordinary_allowed`, `operation_intent_validation_allowed`, `clarification_required`, `hard_block_required`, `candidate_permission`, `reason_code`。
   - `candidate_permission` 只表示下一步资格，不直接授权 candidate；需 evaluator/evidence。
   - 这是 server-only 的治理结果；**不是**模型可提供的字段，也**不是** Phase1 `authoritative`。
4. **现有 `gate_applicable` 参数**：保留为 `validateModelShape` / future evaluator 的 caller-supplied boolean，但 caller 由 `HybridGateDecision.gate_required` 提供。删除/弃用 `isOperationIntentGateApplicable(requirement)` 作为 gate 触发来源属于后续实施变更，当前不改。
5. **`validateOperationIntentContract`**：按当前 Phase2 规则；只在 gate required 分支调用；其后的 Phase1 evaluator 调用必须另在授权 Phase4 接入。
6. **`groundModelOutput` 的新输入上下文**（设计）：**server-derived** `required_scopes`、`excluded_scopes`、`effective_hard_constraints`、server gate decision；**不再**以模型 `requirement.operation_scopes` 作为范围权威。旧 legacy projection 可做兼容性校验，但不能覆盖 evaluator。

### 8.3 拟议调用顺序（设计伪代码，不是实现）

```
1. q = validateNeed(userInput)                         // raw q kept unchanged
2. rawSignal = deriveRawNoReencodeSignal(q)            // server, model-independent
3. messages = buildMatchMessages(q, catalog); call provider; parsed = parseModelJson
4. baseShape = validateModelShape-parsed-base-fields  // untrusted shape only
5. hardState = classifyModelHardState(baseShape.requirement.hard_constraints)
6. gateDecision = decideHybridGate(rawSignal, hardState)
7. if gateDecision.gate_required:
      validateModelShape(..., gate_applicable=true)    // IR contract shape
      if IR invalid/missing/unsupported/needs -> D6 terminal, no candidate
      else evaluatorResolved = evaluateOperationIntent({query:q, gate_applicable:true, ...})  // future Phase4 only
      if evaluatorResolved.status != resolved -> D6 terminal (or absent -> BLOCK_UNCONFIGURED)
      effectiveHard = model hard ∪ server no_reencode when gate required
      candidates = groundModelOutput(..., required_scopes=resolved.required_scopes, effectiveHard, ...)
   else if gateDecision.ordinary_allowed: ordinary grounding path as today (gate=false)
   else:
      clarification/block as decision; no candidate; no evaluator call
8. Final candidate/evidence/reason filter using evaluator-derived scopes; no partial/unverified.
```

Implementation order must not let a model-provided boolean determine step 6/7. Step 7 validation with `gate_applicable=true` is only allowed because step 6 is server-derived.

### 8.4 旧 gate 兼容关系

- 旧 gate 触发集合 = `clarity=clear` 且 model hard 有 no_re。R1 的 safety gate **仍覆盖所有旧触发输入**：旧 gate 如果触发，新 gate 绝不能决定 ordinary；但 **`gate_invoked` 不再意味着 gate_required 或 evaluator allowed**。特别是旧 gate 在 raw undetermined + model positive 时会触发，新 R1 把它导向 `CLARIFY_UNDETERMINED`，不再放行 evaluator。新 gate 只有在 raw positive 完全解析的 HG-01/HG-02 才给 evaluator 资格。旧 gate 可用作 defense-in-depth 二次怀疑，但不能因为它没触发而撤销新 gate 的保护，也不能因为它触发而突破 raw undetermined 的 fail-closed。
- 旧 gate 的 `operation_scopes` 只是模型断言，**不是** evidence scope 权威。新路径的 `required_scopes` 必须来自 evaluator resolved；旧 projection 不一致已被 evaluator projection 检查处理，不得绕过。
- 新 gate 开启前，旧 gate 及旧流程保持原状（本阶段不动）；生产保留现状仍需按 R3 的 IR-05 OPEN P1 处理，不能把“此设计存在”当现状安全。
- `evaluateOperationIntent` 目前没有 production caller；一律不能在生产中被假定已接。若 Phase4 未同时接入 evaluator/evidence，则 raw-positive 情况只能 fail-closed，不能退回旧 gate 普通推荐。

## 9. D6 — 失败处理与安全状态机

### 9.1 状态及候选许可

| 状态 | 触发 | candidate 许可 | 用户/错误反馈 |
|---|---|---|---|
| `NORMAL_ORDINARY` | raw negative + model hard missing + base shape OK | 普通 grounding 合格后允许 | 正常推荐；不调用 no_re evaluator |
| `NO_RE_ENFORCED` | gate required + IR resolved + 全部 scope 证据通过 | 条件允许（只有此终局） | 正常展示，仅显示 verified accepted evidence |
| `RAW_UNDETERMINED_ANY_REASON` | raw undetermined（8 类原因任一） + model hard 任意状态 | **NONE** | 按 4.2A：clarify（DETECTOR_FAILURE 为 retryable safety block）；不进入 evaluator/Evidence |
| `UNDETERMINED_MODEL_POSITIVE_BLOCKED` | raw undetermined + model hard positive（R1 P1-01 原 HG-07） | **NONE** | 不得以 model positive 解除 raw U；澄清；evaluator 不得调用 |
| `DETECTOR_FAILURE` | raw undetermined 的 DETECTOR_FAILURE 原因 + model hard 任意状态 | **NONE** | safety unavailable/retryable block；不得 ordinary/evaluator/Evidence；健康恢复后重跑 |
| `MODEL_OMISSION` | raw positive + model hard missing | 仅保护路径，**永不 ordinary** | 保护路径；缺 IR/证据→fail-closed |
| `IR_MISSING` | gate required but operation_intent absent | NONE | invalid `OPERATION_INTENT_MISSING`；无候选；不得 fallback |
| `IR_INVALID` | gate required but shape/quote/offset/relation invalid | NONE | invalid shape/reason；无候选 |
| `IR_SEMANTIC_CONFLICT` | resolved 但 raw positive span 未被 IR 覆盖，或 raw/model/IR 冲突 | NONE | clarify/conflict，无候选 |
| `SCOPE_INCOMPLETE` | evaluator needs (coverage gap/alternative/conditional/unresolved/uncertain/polarity/no required/relation required/projection mismatch) | NONE | clarify；按原因提问；无候选 |
| `SCOPE_NO_EVIDENCE` | evaluator resolved 但某 required scope 无 verified anchor | NONE | candidate rejected；全部拒绝则 `candidates=[]` + insufficient reason |
| `EVIDENCE_MISMATCH` | anchor appliesTo 无该 scope / 非 verified / 不同工具 / evidence 不存在 | NONE | candidate rejected，不公示 rejected evidence claim |
| `EVALUATOR_UNSUPPORTED` | gate required 且 evaluator 返回 UNSUPPORTED（不是 Sample4 的 new path；Sample4 先在 raw U 被拦） | NONE | unsupported/block；禁止 cut-only 通过 |
| `MODEL_SERVER_DISAGREE` | raw↔model hard、raw↔IR、model hard positive vs raw negative | NONE | clarify 具体冲突；不候选 |
| `EVALUATOR_NOT_AVAILABLE` | gate required 但 evaluator Phase4 尚未可调用 | NONE | fail-closed/unconfigured；禁止 fallback |
| 基础 shape invalid | 任何阶段（模型 JSON/base field invalid） | NONE | 按现有 400/422/502 结构错误；不影响安全方向 |

**规则（R1）：** 只有 `raw positive` 的 gate required → IR shape/evaluator resolved → all scope evidence 才能 candidate。任何 raw undetermined（任何 cause、任何 model hard）最终 candidate NONE；reason 级逐项规则见 4.2A。`resolved` 不是 candidate permission；`clarification` 和 `unsupported` 都要返回 0 candidate。任何失败不得以 fallback 方式继续 ordinary grounding。模型 `clarity='needs_clarification'` 且候选空可以是安全状态，但若 gate signal 存在还必须记录 gate decision，不能当作“不需要 gate”。

### 9.2 输出状态原则

- `needs_clarification` 反馈可解释“未确定/歧义/条件/多操作/无 required/冲突”。
- `unsupported` 反馈“该操作不支持”；不能假装做 partial。
- `invalid` 是模型 IR 形状/引用错误；不再给普通推荐；不得降级为 `needs_clarification` 来保留候选。
- hard block/conflict 不自动写回模型；只影响本次回应。
- 不返回部分 candidate、不返回未验证 evidence、不返回被筛掉的 reason 引用。
- 无候选时 evidence/reason 集合必须为空；`insufficient_reason` 只写安全通用说明。

## 10. D7 — Golden Matrix 与验收标准

### 10.1 样本集合

已接受的 R3 `ir05_production_gate.closure_conditions[A]` 的 **8 条原始 query** 是继承的硬要求，见 design matrix `sample_mappings.r3_ir05_closure_samples`（R3-01..R3-08）。R3 requirement 的原文仍为：测试样本原始 query 不变、provider `hard_constraints=[]`、gate 从 raw q 启动、unsupported 不得 candidate、旧 no_re gate 回归。设计新增的 fixture 映射（例如 D01/D04/D02/D17/D58/D05/D50）只为把 evidence/scope 的期望和 R3 Golden 对齐，不改变 R3 原始客户语义。

**PROPOSED、尚未获批准：**
- **16 条新 explicit no-reencode holdout** `IR05-DF-H01..H16`：独立于 R3 8 条，不得用来调 detector；设计矩阵逐条列出 query、expected raw signal、gate decision、required_scopes、evidence 要求、expected failure。它们是测试集建议，不是已批准冻结数量。
- **30 条 ordinary 控制** `IR05-DF-C01..C30`：20 条非视频/非 no_re，10 条含 cut/merge/remux/转存的普通操作；预期 raw negative、gate not required、ordinary evidence eligible。完整 query 在 design matrix `sample_mappings.ordinary_controls_30`。30 条只是 proposed smoke set，**不是统计置信度证明**。
- **强制 omission**：对 8 + 16 显式 query 强制 provider `hard_constraints=[]`（query 不改），全部需 `gate_invoked=true`、0 candidate；**R1：其中 raw undetermined 的样例（含 R3 sample4/sample5）不得进入 evaluator，结局为 clarify/block；raw positive 的样例才进入保护 evaluator**。保持 R3 closure 的样例不可改。
- **soft downgrade**：同组显式 query 把 no_re 放 `soft_preferences`、hard=[]，不得绕过。
- **IR 状态**：missing、invalid、needs（coverage/alt/cond/uncertain/polarity）、unsupported、resolved 及 semantic conflict，按 §5.3/§6 表。
- **双重否定/条件/无损/质量目标/多操作**：沿用 investigation matrix A03/A08/A09/A10/A11/A12/A13/A14/A20及 raw signal 4.5 例子，新增 holdout 不得证明时仍为 undetermined。
- **sample4 / 未覆盖操作对抗**：新增 `sample4_adversarial_cases` 13 条（PROPOSED，未执行）；覆盖 `裁切并调高音量/降噪/调整播放速度/添加背景音乐/裁切并合并/仅裁切`、模型仅输出 cut_trim、模型把未覆盖操作放入 context、模型遗漏 mention、detector 未识别操作、coverage 不完整、detector failure。任何未覆盖操作未可靠解决 → raw U → candidate NONE。D17 `unsupported` / D27 `coverage_gap` 仍是 R3 evaluator 的确定性 fixture，但在 R1 只用于诊断/验证 evaluator，不能解除 raw U。
- **per-scope evidence**：每个 required scope 的 same-tool verified anchor；cross-scope anchor、wrong tool、unverified、missing anchor 必须 reject；最终 evidence/reason 不得引用被拒 row。
- **actual HTTP POST /match**：真实 production handler（可用受控 provider；但必须走 HTTP 路由、app、server wiring）端到端；不得只断言 `matchNeed` 直接调用。真实模型调用另行授权。
- **fail-closed coverage**：D6 所有失败状态，尤其 `MODEL_OMISSION`、`IR_MISSING`、`SCOPE_NO_EVIDENCE`、`MODEL_SERVER_DISAGREE`、`RAW_UNDETERMINED_ANY_REASON`、`UNDETERMINED_MODEL_POSITIVE_BLOCKED`、`DETECTOR_FAILURE`。
- **P1-01 原因×model 状态矩阵（PROPOSED）**：`undetermined_reason_policy` 8 类原因 × model hard 3 状态（positive/missing/conflict）至少 24 个组合检查；每个组合必须 `operation_intent_validation_allowed=false`、`evidence=ignored`、`candidate=NONE`（DETECTOR_FAILURE 再按 DF-01..03 的 retryable block）；不能只测 missing。
- **Sample4 五层责任测试**：detector span、IR quote/role、deterministic coverage diff、evaluator D17/D27 fixture、Evidence 不得进入；均需独立断言，不能只断言“evaluator resolved 无候选”。

### 10.2 测试层级不得混同

| 层级 | 本阶段是否授权/存在 | 证据强度 |
|---|---|---|
| 确定性 fixture | 允许设计/未来测试；本轮只设计 | 可复现结构期望，不能证明真实语义 |
| Forced-IR | 未来测试（手工合法/非法 IR） | 证明 evaluator 分支；不能证明模型会正常输出 |
| fake provider | 未来测试（进程内 fake） | 证明确定性生产链行为；不证明真实模型 |
| 真实模型调用 | **本轮禁止**；未来需单独授权 | 可观察模型真实漏报/语义错误，但仍需 controlled baseline |
| 真实生产 handler HTTP | 未来测试；本轮未启动 server | R3 closure 要求；不是 fake-internal by itself |
| 真实模型 + 真实 HTTP 生产 path | 之后另授权；与 fake HTTP 分开报告 | 最终语义外推最接近生产，但不能被前四类代替 |

### 10.3 阈值与来源

**INHERITED（不可被本设计改写）**：8 条 R3 closure samples 的 gate-invoked/no-candidate 要求；R3 原有 Golden、Phase1 91 deterministic + 14 property、Phase2/R1 现有回归应继续通过；已接受 R3 的 `resolved` 才 authoritative / invalid 不清候选语义、IR v1 角色/关系等；Phase1 evaluator 未接生产的事实。

**PROPOSED（须产品所有者批准，否则不作为正式冻结阈值）**：16 条 holdout、30 条 ordinary controls、24/24 omission/soft forcing、0 cross-scope false acceptance、0 candidate leaks、HTTP E2E coverage、100% fail-closed state coverage 等。`acceptance_criteria` JSON 逐项标注 `INHERITED` / `PROPOSED_REQUIRES_PRODUCT_OWNER_APPROVAL`；**本设计没有把这些数字升级成批准阈值**。理由：
- 8 直接来自 R3 合同；
- 16 用于超出 R3 8 条、降低 detector 对已知样本过拟合的风险，是 proposed 扩展样本数；
- 30 普通控制用于发现明显的 false-trigger，不是统计置信保证；
- 24 强制 omission 等用于覆盖多重触发样例和 soft 降级真实缺陷；
- 新增 8 类 reason × 3 model hard = 24 组合、13 条 Sample4 adversarial 也全部是 PROPOSED，不是已批准的冻结阈值；
- 0 candidate/100% fail-closed 是安全硬零；但样本总数、是否要求重复或更长集，均须 owner 决定；
- 真实模型阈值不在此自造，沿用另一 Phase6 授权及已接受预算/阈值；本轮没有真实调用。

## 11. D8 — 迁移、回滚与残余风险

### 11.1 兼容模型输出

- 对 gate not required（HG-05）保持已接受 Phase2-R1：可选非法 `operation_intent` 被忽略、不执行 evaluator、不产 authority；旧模型输出可继续正常响应（按 base validation/grounding）。
- 对 gate required：模型仍可提供现有 IR fields；**不能**提供/控制 gate applicability。旧模型若未输出 `operation_intent`（因为旧 Prompt 只在被模型自报 hard 时请求）→ 直接 fail-closed `OPERATION_INTENT_MISSING`。这是安全但可用性代价。
- **Prompt 演化未授权且不是本设计已改：** 为避免“raw positive + model hard missing 时必定没有 IR”，Phase4 需单独决定是否要求所有 `clarity='clear'` 响应提供 `operation_intent`（不再以模型 hard classification 为条件）；这需要新的 Prompt 合同/测试与授权。不改变 IR v1 基础结构。若不做该演化，IR-05 可得到 fail-closed 保护但不能自动恢复接受；须在验收中如实标为 ongoing availability tradeoff。
- 旧模型/旧 tests 的 existing expectation 不改变；任何新增行为改变必须在 Phase4 明确、单独授权并回归。

### 11.2 数据/证据/Schema/历史

- Gate decision 和 raw signal 是**运行期服务端派生对象**；不需要 DB/Schema/Evidence 改表；不写回模型；不修改历史请求记录。
- **历史请求不自动回溯重判/重写**；过去的已存 candidate 仍按其当时状态（并标注 IR-05 调查）。未来如需要报告 hist analysis，只读统计，不写 DB；不做数据迁移。
- 不新增 Evidence；已有 canonical anchors/verification 保留。未来真实实现如需新 metrics/observability 字段要先设计，不在此文件授权数据迁移。
- No change to `operation_intent` v1 Schema 基础结构；若增加 server-only raw signal snapshot/log，可作为遥测另立规范，不是模型 schema。

### 11.3 启用、部分启用与回滚

禁止 part-enabled 造成保护缺口。建议显式模式（后续实现，不是现在）：

- `OFF/CURRENT`：旧生产逻辑 = **已知 IR-05 fail-open**；不能把它当修复后可选的安全回退。
- `SHADOW/OBSERVE`：计算 raw signal/gate decision 并记录 would-be 结果，不改变实际 candidate。仅供测量，不算安全修复。
- `ENFORCE`：所有流量走新 Gate + evaluator/evidence（在 Phase4 授权完成后）。
- `SAFE_BLOCK`：如果 detector/IR/evaluator 健康度/依赖异常，或需要撤回 ENFORCE 时，对会被 gate 影响的 clear 请求返回 clarification/no candidate，**不退回旧 fail-open**。
- **回滚路径**：紧急回滚从 ENFORCE → SAFE_BLOCK（或停止接受该请求），不得回滚到 `OFF/CURRENT` 普通推荐；若要回到旧 code，必须仍保留等价 fail-closed 保护并重新独立验证。观测模式不得输出候选改变。
- 不应按 provider/route/scope/subset 部分启用，以免同 query 有些 provider 被保护、有些仍 fail-open。若必须分批，同一请求的全部 gate/evaluator/evidence 策略必须一致，且不得在另一批继续已知 bypass；上线单元必须经 owner 批准。
- **健康失败处理（R1）**：raw detector 异常/时间超限/integrity 校验失败 → `signal=undetermined`、`undetermined_reason_codes=[DETECTOR_FAILURE]`。这覆盖任意 model hard 状态（DF-01..03，均 `DETECTOR_FAILURE_FAIL_CLOSED`、candidate NONE、无 evaluator/Evidence），不得假设 negative、不得普通、不得因 model hard positive 继续。detector 健康恢复后同一 q 可重新评估；失败这一轮仍为 NONE。evaluator 未接或错误则 `BLOCK_UNCONFIGURED_FAIL_CLOSED`，不能 fallback 旧 gate。

### 11.4 残余风险

- Raw detector 仍可能漏掉新表达、否定/隐喻/多语言长文本；任何 detector 都不是自然语言完备证明。设计目标是让未知 fails closed，而不是宣称检测完备。
- False positive 会带来过多澄清/无候选（availability 成本）；30 条只是 proposed smoke sample，不是总体错误率估计。
- IR/quote/coverage/evaluator 只能提供结构可验证性和服务器语义状态机；**不能证明自然语言语义正确**。模型的语义误读可能产 `resolved`，必须使用 raw positive span cross-check、uncovered action residual、per-scope evidence 与真实模型样本，仍保留残余 P1 风险。
- 原旧 gate 的 scope coverage 缺口（sample4“声音调大”）并未消失；R1 把它定义为 raw detector 的 `UNSUPPORTED_OPERATION` + `uncovered_action_spans`，先于 evaluator 阻断。不得复用旧 `deriveOperationIntent` 单独作为证据。**OPEN 残余**：若 detector 自身发生静默假阴性（未识别操作却报 positive/coverage complete），下游没有独立语义真相可必救；必须靠独立 detector 验收/真实模型样本与残余风险记录，不能宣称已完全解决。
- Prompt 条件循环会造成 raw-positive/hard-missing 案例没有 IR；如果 Phase4 不改 Prompt，安全修复表现为 fail-closed clarification/block，可能降低可用性。这是明确开放项。
- 真实模型漏报率、false positive / over-clarity 成本未在本阶段测量；不得用 fixture/Forced-IR 代替。
- 所有 raw undetermined 的 8 类原因仍缺实现级 detector 精度/召回证据；其中 detector 静默假阴性是明确 OPEN 残余，不因 R1 文字规则而消失。
- IR-05 仍未关闭；此设计候选不是修复验收，不授权任何生产启用，也不允许以“设计完成”宣告安全。

### 11.5 IR-05 关闭需要的独立证据

在单独授权和独立审查下至少需要：

1. R3 8 closure samples（原始 query 不变、model hard 强迫缺失）全部 gate-invoked 且 candidate 0；其中 raw undetermined 的 sample4/sample5 必须证明 evaluator/Evidence 未进入。证明不是因 Prompt 指示模型自己报 hard。
2. 新的 holdout/adversarial 样本、8 类 reason × 3 model hard 的 P1-01 组合、Sample4 13 条对抗、ordinary false-trigger 指标，按批准阈值；避免只用设计样本自证。
3. 代码级实现 diff、明确 server gate decision/effective constraints/evidence integration；
4. 独立的 HTTP POST /match E2E 日志（raw q / hard value / raw signal / gate decision / IR status / reason / candidate 0），尤其 model omission 变体。
5. 按 R3 closure_conditions 的独立 reviewer 与 product owner release 记录；如不能消除 P1，则另需明确命名 IR-05/P1、日期、具名的书面 residual acceptance（B）。本设计不代签。
6. Regression：旧 no_re gate、Phase1/Phase2/R1 tests 通过；Phase3–6 另行授权。

## 12. 需产品所有者决策 / 未决事项

详细清单见 matrix `product_owner_decisions`（PD-01..PD-07）与 review report。至少：

- **PD-01** raw detector 实现路线：确定性 grammar/lexicon vs 单独验证的分类器；本设计默认先 deterministic high-precision lead。
- **PD-02** 是否批准 proposed 16/30/24 等样本数量与 false-trigger 目标；未批准前这些不是正式冻结阈值。
- **PD-03** 是否接受 `undetermined + model hard missing → clarification` 的可用性代价。
- **PD-04** negative 语义/quality-only/lossless 分类的产品确认。
- **PD-05** 是否在 Phase4 单独授权 Prompt 演化（`clarity=clear` 全量 `operation_intent`，不依赖模型自报 hard）；不演化则安全修复只能 fail-closed。
- **PD-06** 选择 closure A 或 B；本设计只服务于 A，不给 B 授权。
- **PD-07** 是否、何时、何范围授权 Phase4 实施与健康模式/回滚策略；本轮无授权。

**R1 未改动 PD-01..PD-07 的文字。** 以上 PD 仍是 OPEN；R1 按独立审查要求增加了 P1-01 fail-closed 约束，不把 PD 变为已决。

其余独立审查未决：detector coverage 的真实词汇表与实现；classification of double negatives/contrast/conditions；sample4 各 unsupported operation 的具体 lexicon/coverage 文法；detector 静默假阴性（OPEN residual）；E2E thresholds/observing。均需后续实现设计 + 独立验证，不属于本轮实现。

## 13. 交付与发布边界

- 本 R1 设计 branch：`review/mvp2-2-r2-c01a-ir05-design-freeze-r1`
- parent：`1439ef6b593840d0db73a3850baad5267a720017`（原 Design Freeze commit；**不是 main**）
- remote main：`4408f53e44fd022897c2114587c8da8213cec19d`（未变）；原 Design Freeze branch 也保持不动
- 仅提交三份文件：
  - `mvp2/MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_CANDIDATE.md`（本文件）
  - `mvp2/acceptance/mvp2_2-r2-c01a-ir05-design-freeze-matrix.json`
  - `mvp2/MVP2_2_R2_C01A_IR05_DESIGN_FREEZE_REVIEW_REPORT.md`
- commit SHA、三份文件 SHA-256、blob/raw 链接、实际 changed-files 和 remote main 前后核对见本轮交付消息；本文件不能自引用自身 commit hash。
- 不含生产源码、测试 fixture 之外代码、DB、密钥、`.env.local`。无 PR/merge/tag。
- 本 R1 branch 不包含 investigation matrix/报告；它们位于之前发布的 `review/mvp2-2-r2-c01a-ir05-investigation`（1bff90e），通过引用路径/SHA 关联；独立 reviewer 需要同时读取该 commit。原 Design Freeze 候选仍在 `review/mvp2-2-r2-c01a-ir05-design-freeze`（1439ef6）可对照；历史 review branches 未修改。
- 当前阶段没有真实模型调用、没有真实 HTTP server 启动、没有 Shadow/Phase3–6；这些未来均需单独授权。

## 14. 完成状态

**DESIGN STATUS：`READY_FOR_INDEPENDENT_REVIEW`**

本阶段只有 Design Freeze-R1 修订候选；**IR-05 remains OPEN P1**，未关闭。没有实施生产代码，没有生产启用授权。完成后停止，等待 ChatGPT 独立审查；不开始 Phase3–6 或下一阶段。

**IR-05 remains OPEN P1. Design Freeze-R1 is a review candidate only. No production implementation or activation is authorized.**
