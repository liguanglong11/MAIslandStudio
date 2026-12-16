# MAIsland Studio — R2-C-01A-R3 Phase 0-R1 定向规格修订：OperationIntent IR V1 冻结候选

日期：2026-12-15（Asia/Shanghai）  
**最终状态：`READY_FOR_PHASE1`**  
**这是 Phase 0-R1 定向规格与 Golden Matrix 修订候选；没有生产实现、没有真实模型调用、没有 Phase 1 启动。**

- 本轮 R1 JSON：[mvp2_2-r2-c01a-phase0-r1-operation-intent-v1-golden-matrix.json](acceptance/mvp2_2-r2-c01a-phase0-r1-operation-intent-v1-golden-matrix.json)
- 被修订的原始 Phase 0：[Phase 0 报告](MVP2_2_R2_C01A_PHASE0_OPERATION_INTENT_V1_FREEZE_CANDIDATE.md) / [Phase 0 JSON](acceptance/mvp2_2-r2-c01a-phase0-operation-intent-v1-golden-matrix.json)
- 仍作为技术底稿的 R3：[R3 规格](MVP2_2_R2_C01A_R3_OPERATION_INTENT_V1_IMPLEMENTATION_SPEC.md) / [R3 JSON](acceptance/mvp2_2-r2-c01a-r3-operation-intent-v1-implementation-spec.json)

## 0. 授权、只读基线与本轮边界

本轮只读审查了原始 Phase 0 报告/JSON、R3 规格/JSON、此前 R1/R2 历史失败材料、当前 `mvp1/src/operation-intent.mjs`、`matcher.mjs`、`constraint-check.mjs`、`constraint-definitions.mjs`、`output-validator.mjs`、`match-output-schema.mjs`、`prompt.mjs`、`eval/run.mjs` 和现有相关 tests。实际只读确认：

- `mvp1/src/matcher.mjs:92-106`：新 gate 只在 `value.requirement.clarity === 'clear'` 且模型 `hard_constraints` 中存在 no_reencode spec 时调用；模型漏 hard token 时走 `groundModelOutput` 的 else 分支。**IR-05 仍是活的 P1。**
- `mvp1/src/output-validator.mjs:70-92` 与 `mvp1/src/operation-intent.mjs:171-192` 的旧 `operation_scope(s)` 行为仍在：目前 scalar/array 冲突、duplicate、empty array 等会产生现有 shape error；R1 冻结的 legacy assertions/原因码是**目标合同**，尚未实现，已记入 `current_code_gap_register`，不能假装已通过。
- `mvp1/src/output-validator.mjs:23` 的 `REQ_KEYS` 和 `mvp1/src/match-output-schema.mjs` 当前没有 `operation_intent`/`operation_intent_resolution`。这属于 Phase2–4 的实现工作。
- 只读重跑：`node --test mvp0/tests/*.test.mjs mvp1/tests/*.test.mjs mvp2/tests/*.test.mjs` → **168/168 PASS**；`r2c01a-r1-operation-intent.test.mjs` → **13/13 PASS**。使用内置 Node v24.22.3（系统 node v20.19.5 无 `node:sqlite`；`pnpm test` 试图写 workspace 外缓存被 sandbox 拒，未绕过）。这些是旧基线，不是新 evaluator/模型语义通过。
- 本地 Git：HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`，本轮开始工作区 170 条、staged 0；完成后 172 条，仅新增本报告与 R1 JSON。原 Phase0 review branch 未修改。远程 main 未动。
- DB：digest 与文件 SHA 未变；integrity ok，FK 0；tools 21 / evidence 89 / candidate_events 41 / pending 24。

**本轮没有修改任何生产源码、Prompt、Schema、Validator、Matcher、Checker、测试文件、DB、SQLite、Evidence、canonical definitions、配置或 `.env.local`；没有调用真实模型 API；没有开始 Phase 1。**

## 1. 五项修订逐项总结

|独立审查项|R1 处理|落实位置|
|---|---|---|
|**P1-01** 统一服务端最终输出合同|新增唯一 `operation_intent_resolution` 对象、字段类型/必填、status 枚举、reason code 合法集、scope 定义与来源、唯一 `authoritative`、五状态 JSON 样例；删除双 authority 的说法|§2、JSON `server_output_contract`|
|**P1-02** 测试模式分层|50 M 与 6 probes 逐条模式标注；新增 44 个独立生产路径测试、6 个独立 gate-not-applicable 测试、5+1 个独立探针；不得用一个通过代表多模式|§3、JSON `test_mode_separation`、`mode_assignments`、`P*`/`G*`|
|**P1-03** IR-05 成为生产启用前置|IR-05 保持 OPEN P1；明确责任、独立验证阶段、原始 query 样例、验收证据和产品所有者知情接受条件；Phase5 或 Phase6 Forced-IR 单独均不能关闭 IR-05|§4、JSON `ir05_production_gate`、`production_enablement_gate`|
|**P2-01** legacy assertion 测试补齐|新增 L01–L13 共 15 个确定性 fixtures；覆盖 unknown/other、scalar+array 一真一假、非法类型、null/空串/空数组、重复、非canonical顺序、缺失旧字段、无IR有旧字段、一致/不一致/相互矛盾；每例明确输出处置|§5、JSON L01–L13|
|**P2-02** Phase3/Phase6 量化验收|新增样本最低、覆盖、不得要求同旧regex100%相同、差异裁决、risk family 差异率、P0/P1停止规则；Phase6 分开 modes、最低样本、各项准确率、关键P1全过、重复采样/异常处理|§6、JSON `phase3_shadow_acceptance`、`phase6_model_regression_acceptance`|

原 Phase0 其余冻结（IR、quote/offset/grapheme、coverage、role/scope、relation、reason 优先级、旧的168回归、IR-03/06/07 等待问题）保留。**本轮没有删除或改写任何历史失败原句，也没有为了让测试通过而删案例。**

## 2. R1-01：唯一、完整的服务端最终输出合同

### 2.1 对象名与唯一性

- **唯一最终对象名：`operation_intent_resolution`**，位于 `requirement.operation_intent_resolution`。
- 它由服务端纯 evaluator 产生后再交给 matcher；模型不得提交该对象。模型只提交 `operation_intent` proposal（mentions/relations）。模型自报的 `status`/`authority` 不存在。
- **唯一 authority 字段：`operation_intent_resolution.authoritative`**。它必须恒等于 `status === "resolved"`。`operation_scopes_authoritative` 被明确废除；不得再保留任何第二个 authority 标记。
- `operation_intent_shadow` 是 Phase3 诊断对象，不能参与生产判定，不能当 resolution。`allow_groundModelOutput` 只是 Golden Matrix 的测试期望字段，**不是**运行时输出字段。
- 不同阶段对象名称：模型输入 `operation_intent` ≠ 服务端结果 `operation_intent_resolution` ≠ Phase3 诊断 `operation_intent_shadow`。不得混用。

### 2.2 字段（全部必填）

|字段|类型|必填|规定|
|---|---|---:|---|
|`version`|integer literal `1`|是|服务端 resolution schema version|
|`status`|enum `resolved / needs_clarification / unsupported / invalid / not_applicable`|是|大小写敏感的小写规范枚举；单一状态|
|`reason_code`|按 status 的合法枚举（下表）|是|唯一 primary reason；按冻结的 first-match/结构优先级选择|
|`authoritative`|boolean|是|**唯一** authority；仅 `status==="resolved"` 时为 true，其余恒 false|
|`required_scopes`|array<string>，只能取 `cut_trim/remux/merge`，canonical order|是|仅 resolved 为去重后的 role=required supported scopes；其它状态 `[]`|
|`excluded_scopes`|array<string>，只能取 `cut_trim/remux/merge`，canonical order|是|仅 resolved 为去重后的 role=excluded supported scopes；其它状态 `[]`|

**reason_code 合法值（按状态互斥）**：
- resolved：`RESOLVED`
- needs_clarification：`COVERAGE_GAP`、`ALTERNATIVE_UNRESOLVED`、`CONDITIONAL_UNRESOLVED`、`UNRESOLVED_RELATION`、`UNCERTAIN_OPERATION`、`POLARITY_CONFLICT`、`NO_REQUIRED_OPERATION`、`RELATION_REQUIRED_FOR_MULTI_REQUIRED`、`SCOPE_PROJECTION_MISMATCH`
- unsupported：`UNSUPPORTED_OPERATION`
- invalid：`INTENT_SHAPE_INVALID`、`OPERATION_INTENT_MISSING`、`EMPTY_MENTIONS`、`QUOTE_MISMATCH`、`OFFSET_BOUNDARY_INVALID`、`MENTION_OVERLAP`、`ROLE_SCOPE_INVALID`、`RELATION_MEMBER_INVALID`、`RELATION_MEMBERSHIP_INVALID`、`DUPLICATE_SCOPE_PROJECTION`、`LEGACY_FIELD_TYPE_INVALID`
- not_applicable：`GATE_NOT_APPLICABLE`

`required_scopes`/`excluded_scopes` 的 canonical order 为 `OPERATION_SCOPES` 的 supported 顺序：`cut_trim → remux → merge`。只从合法 IR 的 role 派生；不从 legacy 字段补、不因 legacy 相等改变。**relationship**：resolved 时 `requirement.operation_scopes === operation_intent_resolution.required_scopes`（同值同序）；needs/unsupported/invalid 时 `operation_scopes=[]`；not_applicable 时新 gate 不重写既有路径的 `operation_scopes`。`operation_scopes` 只是服务端兼容投影，不是独立 authority；legacy `operation_scope` 只作 assertion，成功与否都在最终输出省略，legacy array 被服务端 canonical 投影替换。

### 2.3 五状态处理

|status|requirement/clarity 与候选|scope/legacy|authority|进入 Evidence checker?|
|---|---|---|---|---|
|**resolved**|clarity 保持 clear；候选不因本门禁先行清空|required_scopes canonical；operation_scopes 同值；legacy 校验后清理|true|是；且每个 required scope 须各自有 verified same-tool anchor|
|**needs_clarification**|clarity=needs_clarification；给 clarifying_question；candidateList=[]|两个 scopes=[]；operation_scopes=[]；operation_scope 移除|false|否、不得 partial candidate|
|**unsupported**|clarity=needs_clarification（现有 public enum 不变）；给 question；candidateList=[]|同上清空|false|否|
|**invalid**|结构性 model-output 拒绝；沿用现有 ModelOutputError `INVALID_OPERATION_INTENT` 错误路径，无正常推荐响应|scopes=[]；不信任/不保留 legacy|false|否；失败关闭|
|**not_applicable**|没有生产 no_reencode 触发（或 clarity 非 clear）；**不调用**新 evaluator；既有 R1 regex/普通路径行为不变|新 gate 不重写 operation_scopes；不要求 IR；缺 IR 不是 INVALID|false|沿用现有路径，不授予新 gate 权威|

**NOT_APPLICABLE 边界**：没有 no_reencode hard 或 clarity≠clear 时，不调用新 evaluator、不要求 `operation_intent`、不把缺少它判为 INVALID、不得用新 gate 清空旧路径候选。只可把 `status=not_applicable` 作为路由元数据；它无 authority。`resolved` 进入 groundModelOutput/Evidence checker 的必要条件是 `status=resolved AND authoritative=true AND requirement.operation_scopes===required_scopes`；之后才走 per-scope anchor 检查。needs/unsupported/invalid **绝不**进入 groundModelOutput。

### 2.4 五个完整 JSON 输出样例（每个 status 一个）

`operation_intent_resolution` 的完整对象如下；旁边展示其要求的 `requirement.operation_scopes` 投影关系。`invalid` 在普通响应前被转为既有 ModelOutputError，但 evaluator 对象结构完整如下。

```json
{
  "requirement": {
    "operation_scopes": ["cut_trim", "merge"],
    "operation_intent_resolution": {
      "version": 1,
      "status": "resolved",
      "reason_code": "RESOLVED",
      "authoritative": true,
      "required_scopes": ["cut_trim", "merge"],
      "excluded_scopes": []
    }
  }
}
```

```json
{
  "requirement": {
    "operation_scopes": [],
    "operation_intent_resolution": {
      "version": 1,
      "status": "needs_clarification",
      "reason_code": "ALTERNATIVE_UNRESOLVED",
      "authoritative": false,
      "required_scopes": [],
      "excluded_scopes": []
    }
  }
}
```

```json
{
  "requirement": {
    "operation_scopes": [],
    "operation_intent_resolution": {
      "version": 1,
      "status": "unsupported",
      "reason_code": "UNSUPPORTED_OPERATION",
      "authoritative": false,
      "required_scopes": [],
      "excluded_scopes": []
    }
  }
}
```

```json
{
  "operation_intent_resolution": {
    "version": 1,
    "status": "invalid",
    "reason_code": "QUOTE_MISMATCH",
    "authoritative": false,
    "required_scopes": [],
    "excluded_scopes": []
  }
}
```

```json
{
  "requirement": {
    "operation_intent_resolution": {
      "version": 1,
      "status": "not_applicable",
      "reason_code": "GATE_NOT_APPLICABLE",
      "authoritative": false,
      "required_scopes": [],
      "excluded_scopes": []
    }
  }
}
```

最后样例省略了 `operation_scopes` 是因为 not_applicable 时新 gate 不改写既有路径；它不是 scopes=[] 的语义。所有样例也在 JSON `server_output_contract.samples` 中。

## 3. R1-02：三种测试模式及 50+6 的逐条标注

### 3.1 三个模式定义（必须分开统计、分开身份、分开通过）

- **A. Forced-IR semantic probes**：原始 query 即使没有生产 no_reencode 条件，评测专用 Prompt/fixture 也要求模型输出 IR，用于测自然语言理解和 IR 标注。**不得用来声称生产链路通过**。JSON 每条明确 `test_mode:"forced_ir_semantic_probe"`、`forced_ir_mode:true`。
- **B. Production-path tests**：原始 query **保持不变**且天然包含明确 no_reencode 请求；走 model hard constraint 识别 → prompt → IR → parse/validate → server evaluator → scope 派生 → evidence gate。**不得注入 no_reencode/hard 或改写 query**。`input_construction:"raw_query_sent_unchanged_only"`，`expected_hard_no_reencode_recognized:true`。
- **C. Gate-not-applicable tests**：原始 query 没有生产 no_reencode 触发条件。**不要求 IR**、缺失 IR 不视为 INVALID、不得进入新 gate；既有路径候选行为必须不因新机制改变。`requires_operation_intent:false`、`missing_operation_intent_is_invalid:false`、`expected_gate_called:false`。

**不能把多个模式用一个通过状态代表**。原 M/Probe 只作为 Forced-IR 身份；同一 query 的其他模式使用新 `P*`/`G*`/`P-MS*`/`G-MS*` 身份和各自预期，JSON 的 `mode_test_ids`、`mode_assignments` 和 `probe_mode_assignments` 逐条链接，绝无合并 pass。

### 3.2 50+6 的模式分布

- 原 **50 个 model semantic cases**：50 个作为 A 的 Forced-IR 身份；其中 **44 个**还派生独立的 B 生产测试（`P01` 等），**6 个**派生独立的 C gate-not-applicable（`G06,G15,G16,G23,G37,G44`）。这 6 个原始 query 是：`M06 不要只裁切，还要合并。`、`M15 不是不需要裁切，而是需要裁切和合并。`、`M16 裁切并处理音频，最后合并。`、`M23 我既不需要裁切，也不需要合并，只更换封装。`、`M37 裁切后调整音量并合并。`、`M44 先添加背景音乐，再裁切。`——它们没有明确 no_reencode 请求。
- 原 **6 个 misclassification probes**：6 个 A；其中 5 个（MS01/03/04/05/06）派生 B 生产探针；MS02（`不要只裁切，还要合并。`）派生 G gate-not-applicable 探针。
- 合计：**Forced-IR 56**（50 M + 6 probes）；**Production-path 49**（44 P + 5 P-MS）；**Gate-not-applicable 7**（6 G + 1 G-MS）。三种身份总数 112。无同一身份跨模式合并。

所有 M 有 `test_mode`、`gate_applicability`（其中明确 forced IR 不是 production）、`mode_test_ids`；原 probes 有 `test_mode` 和模式 split。生产/G 新测试有完整 reference `mentions/relations` 或明确 source case link；没有新增模型调用。`gate-not-applicable` 测试不携带 IR-required 的语义。

## 4. R1-03：IR-05 正式生产启用前置（未修复，未授权修复）

**事实/根因**：`mvp1/src/matcher.mjs:92-106` 只有在模型 `hard_constraints` 被识别为 no_reencode 时才调用新 gate。如果模型遗漏该 hard token，即使 raw query 明说“不重新编码”，也走 `groundModelOutput` else 分支，gate 不触发。**IR-05 是独立于 IR V1 的 OPEN P1；本轮的文档不能关闭它。**

已将其独立写入 `ir05_production_gate`：

1. **持续 P1 追踪**：`legacy_issue_tracking.IR-05`、`unresolved_risks.R-02`、`production_enablement_gate`，并明确 Phase5 code review 或 Phase6 Forced-IR 通过都不能声称关闭。
2. **责任/验证阶段**：任何修复由 Phase4 implementation owner 在另行授权下负责；独立 reviewer 验证；产品所有者签 release decision。验证是**独立 end-to-end 验证**，在正式生产启用申请前，不能由 Phase5 代码审查或 Phase6 Forced-IR 语义测试代替。
3. **测试样例**：JSON `ir05_production_gate.closure_conditions[0].test_samples` 给了 8 个 raw query（含中文/英文、compound、unsupported、否定 example），使用原 query 不变，仅把 provider 的 hard_constraints fake 为 `[]` 来复现遗漏；期望 gate 仍被调用且没有通过 groundModelOutput 放行候选。这是缺陷复现 fixture，不冒充 production-path golden。
4. **验收证据**：代码/设计触发证据、每个 sample 的 raw q/omitted hard/gate-invoked/status/reason/zero candidate 日志、独立 reviewer 签字、以及无回归证据。
5. **条件**：正式启用前必须满足 **A：IR-05已修并独立端到端验证通过**，或 **B：产品所有者充分知情后以可归属的书面记录明确接受该残余 P1 风险**（必须点名 IR-05/P1、说明遗漏 hard token 会导致 gate 不触发、知道 Phase5/Phase6 Forced-IR 不能关闭、明确接受）。产品所有者接受不能由本报告或测试通过代替；本轮没有代填。

新生产硬门槛：`Phase5 独立审查 PASS AND Phase6 量化回归 PASS AND (IR-05 A OR B) AND separate formal enablement authorization`。**未经 A/B 之一，不得申请生产启用。** IR-05 未在 Phase4 核心工作中被你授权修复；本轮不设计、不实现修复。

## 5. R1-04：Legacy assertion 测试补齐（L01–L13，共 15 个）

这些是新增的 deterministic evaluator fixtures（在 `deterministic_evaluator_cases` 内，`case_id` 前缀 L），不是新权威数据源。基准事务：`operation_scopes` 始终仅由合法 IR 的 role=required 派生；`operation_scope(s)` 只是可选 assertion，缺省则从 IR 派生；存在则必须与派生集合相等；数组必须合法类型/非空/不重复，scalar 必须非空字符串且在 old enum。`operation_scope` 最终从输出移除；`operation_scopes` 为 server canonical（resolved）或 []（needs/unsupported/invalid）；legacy values 永不成为 authority。`SCOPE_PROJECTION_MISMATCH` → needs（无候选）；重复 → INVALID `DUPLICATE_SCOPE_PROJECTION`；类型/空/null → INVALID `LEGACY_FIELD_TYPE_INVALID`；缺 IR 但旧字段存在 → INVALID `OPERATION_INTENT_MISSING`，没有 fallback。

|ID|输入（合法 IR 派生 cut_trim，除 L07 为 cut+merge）|预期 status / reason|ground?|候选/scopes|
|---|---|---|---|---|
|L01|legacy array `["unknown"]`|needs_clarification / SCOPE_PROJECTION_MISMATCH|false|无候选; []|
|L02|legacy scalar `"other"`|needs_clarification / SCOPE_PROJECTION_MISMATCH|false|无候选; []|
|L03|scalar `cut_trim` 匹配, array `["cut_trim","remux"]` 不匹配|needs_clarification / SCOPE_PROJECTION_MISMATCH|false|无候选; []|
|L04|operation_scopes 为 string 而非 array|invalid / LEGACY_FIELD_TYPE_INVALID|false|无候选; []|
|L05a|operation_scopes=null|invalid / LEGACY_FIELD_TYPE_INVALID|false|无候选; []|
|L05b|operation_scope=""|invalid / LEGACY_FIELD_TYPE_INVALID|false|无候选; []|
|L05c|operation_scopes=[]|invalid / LEGACY_FIELD_TYPE_INVALID|false|无候选; []|
|L06|array 重复 `["cut_trim","cut_trim"]`|invalid / DUPLICATE_SCOPE_PROJECTION|false|无候选; []|
|L07|array `["merge","cut_trim"]` 非canonical顺序但集合一致（cut+merge IR）|resolved / RESOLVED|true|进入 gate; [cut_trim,merge] canonical|
|L08|旧字段都缺失（有效 IR）|resolved / RESOLVED|true|进入 gate; [cut_trim]|
|L09|旧 field `["cut_trim"]` 存在但 operation_intent 缺失|invalid / OPERATION_INTENT_MISSING|false|无候选; []，无 fallback|
|L10|array `["cut_trim"]` 与派生一致|resolved / RESOLVED|true|进入 gate; [cut_trim]|
|L11|array `["remux"]` 与派生不一致|needs_clarification / SCOPE_PROJECTION_MISMATCH|false|无候选; []|
|L12|scalar `"remux"` 与 array `["cut_trim"]` 内部矛盾|needs_clarification / SCOPE_PROJECTION_MISMATCH|false|无候选; []|
|L13|scalar `"cut_trim"` 与派生一致|resolved / RESOLVED|true|进入 gate; [cut_trim]|

每条 L 在 JSON 里均有 `legacy_assertion_role:"ASSERTION_ONLY_NEVER_AUTHORITY"`、`legacy_authority_effect:"NONE"`、`legacy_field_disposition`、`expected_legacy_fields_in_output`（`operation_scope` OMITTED；`operation_scopes` 为预期 server canonical 或 []）。意图、预期状态、reason、ground、清理、legacy 处理均 explicit。新增确定性统计：原 73 + L 15 = 88；其中 L 新增 invalid 6 / needs 5 / resolved 4；旧字段与派生相等只让 assertion 通过，绝不新增/替换派生 authority。

**重要实现事实（不是已实现）**：当前 `output-validator` 仍会把 scalar/array mismatch 视为 shape 错误 `冲突`、`validateOperationScopesValue` 仍会拒绝 duplicate/empty array 等，而不是 R1 目标码。故 `current_code_gap_register.GAP-03` 已明确记录：Phase4 必须按 L 案例修改/对齐；本轮只冻结 target，不虚假声称他们已通过。当前旧 R1 测试 168 个并不包含这些新 fixture。

## 6. R1-05：Phase 3 / Phase 6 量化验收

所有以下**数值样本/准确率阈值均为提案，需产品所有者先批准**（JSON 标 `PROPOSED_NUMERIC_ACCEPTANCE_REQUIRES_PRODUCT_OWNER_APPROVAL`）。当前无 live 模型基线，不能伪装成已有共识。以下 **hard-zero safety** 来自规范不变量，不是可谈判的平均阈值。

### 6.1 Phase 3 Shadow validation

**必须区分两件事**：
1. **Shadow 对生产候选无副作用** — **100% 必须**：shadow on/off 时 `clarity`、`operation_scopes`、candidate IDs/order/count、`rejected_count`、`insufficient_reason`、任何 Evidence 等用户可见字段必须完全相同；DB/Evidence 不写、不增加 provider 调用、无异常逃逸。任何一项差 1 条即 **P0 立即停止**，这是不变量，不是建议。
2. **Shadow 与现网结果差异** — **不要求 100% 相同**：新系统正是替代旧 regex 的 P1 错误；相等反而可能保留 bug。每条差异必须由独立人类 reviewer 按冻结 spec 裁决为 `expected_improvement_old_wrong_new_right` / `acceptable_stricter_clarification` / `old_right_new_wrong_regression` / `both_needs_different_reason` / `undetermined`；P0/P1 安全族任何 regression 或 undetermined 就阻塞，不能只看平均。

**样本最低**：≥300 条成功 shadow observations、≥100 个不同 raw q；真实/历史 raw query 或人工固定但原样的 raw query（禁止注入 no_reencode/hard/IR；synthetic 标 curated 且最多20%）。**覆盖**：F1 gate applicability/no_reencode边界（含 IR05 遗漏观测）、F2 negation/不要只/双重否定/极性、F3 alternative/conditional/unresolved relation、F4 unsupported/history/material attribute/context、F5 quote-offset-grapheme/coverage gap/duplicate overlap、F6 normal resolved/compound/sequence/per-scope evidence gate；**每族 minima 30**，且 ≥20 条 gate-not-applicable。全部22类保持关联；不能生产的类别需书面 coverage exception。若无法达到，不能声明通过。

**必须报告**：gate applicability；evaluator status 混淆矩阵；scope 差异；candidate 差异；reason_code 差异；失败/异常率；每 F1–F6/每22类的分子分母与差异率。**停止规则/P0/P1**：任何无副作用失败、nonresolved candidate leak、false resolution(unsupported/alternative/conditional/unresolved/uncertain/conflict/coverage gap)、缺 scope anchor 仍接受、未捕获 evaluator 异常、任何安全族 old_right_new_wrong 回归 = P0/P1 停止；样本不足、未裁决差异、failure_exception_rate>1% 也阻塞；必须重跑 fresh sample，不能平均或挑数据。任何 100% old-match 不是验收。

**依据**：300 条 + zero severe event 的 rule-of-three 单侧 95% 上界约 1.0%；每族30条仅约10%上界，所以它不是罕见事件证明，真正硬门槛是0安全违规。100 distinct q 防止只重复同一句。

### 6.2 Phase 6 真实模型回归

**分开统计，绝不混池**：A Forced-IR / B Production-path / C Gate-not-applicable 分别算分母、准确率、CI、停止规则；A 不能充当生产证明，C 不能用语义通过来充数。

**最低核心样本**（全部现有 mode identity × 3 repeats）：Forced 56×3=168；Production 49×3=147；Gate-not-applicable 7×3=21；核心 336 valid responses。**盲 held-out**：Forced 30 个新 query + Production 30 个新 query（每 mode 每关键族≥5，60 句）重复3次=180；**总最低 516 valid responses**。每 mode 每关键风险族至少 **30 valid responses**；不足则补，不能先把 Phase6 跑成半套。关键族：unsupported、negation/polarity、alternative/conditional/relation、history/attribute/context、coverage/quote/offset、normal/compound/evidence。

**必须报告的准确率**（分模式）：quote exact、offset exact、coverage complete、role、scope、relation、status、authoritative/candidate decision。提案阈值：quote/offset ≥99%，coverage ≥99%，role ≥98%，scope ≥99%，relation ≥98%，status ≥99%；**hard zero**：false authority、unsupported/needs incorrectly resolved、missing/extra required scope accepted、nonresolved candidate leak、缺每scope anchor仍接受均 0。关键 P1 必须 **100% 全 3 次通过**：MS01-MS06 六类误分类（音量当context；不要只当excluded；OR当all_of；历史已添加背景音乐当required；新增背景音乐被静默忽略；未支持速度当context），且所有 gold unsupported/needs 必须保持该状态且无候选；一例失败即阻塞，不能用平均抵消。数值准确率基线是提案，仍需 owner 批准；1.0 的 hard zeros 来自规范不变量。

**重复采样**：每 case 3 次独立 fresh model call（生产同配置；记录 seed if available；不得改 prompt/挑最好结果）。同时报告 per-attempt 准确率和 per-case 3/3；关键安全须3/3。**异常/超时**：timeout/transport/5xx 可每个 attempt 一次自动 retry，保留两次计数；invalid JSON/schema 是 model contract failure，不重试不计成功；semantic mismatch 不重试；evaluator 异常是 P0 停止。Overall non-success >5% 或 critical 无有效 response 就停止。任何 P0 立即停；P1 或低于阈值/样本不足、未裁决失败都阻塞，修复后 fresh full rerun，不可挑数据。

**最终是否允许申请生产启用**：仅当所有六项：产品所有者批准并满足 Phase6 阈值、两模式样本和最低数达成、六 P1 probes 全3/3通过、全 P0 hard-zero、Phase5 独立审查 PASS、IR-05 条件A或B、另有正式启用授权；否则 `DO_NOT_APPLY_FOR_PRODUCTION_ENABLEMENT`。Phase6 通过也不自动启用。本轮未调用模型。

## 7. Golden Matrix 完整性与 R1 新统计

原 Phase0 全部案例/历史失败原句保留。**唯一格式规范化**：预期状态小写枚举统一（`INVALID` → `invalid`、`NOT_APPLICABLE` → `not_applicable`），语义与原有期望不变；其余原有 73 个 deterministic 的既定预期未删改。所有旧 JSON 内容仍可通过原文件追溯。

|数组|数量|说明|
|---|---:|---|
|deterministic_evaluator_cases|**88**|原73 + L 15；resolved 29 / needs 24 / unsupported 16 / invalid 18 / not_applicable 1|
|deterministic_evidence_gate_cases|6|E01–E06，原保留|
|model_semantic_cases|50|M01–M50，均标 forced_ir_semantic_probe，**不是**生产通过|
|model_misclassification_probes|6|MS01–MS06，均 forced；5 个有独立生产 probe，1 个有独立 gate probe|
|production_path_cases|44|P01 等独立身份，raw q 原样，不能注入|
|gate_not_applicable_cases|6|G06 等；不要求IR、缺IR非INVALID、旧路径不变|
|production_path_probes|5|P-MS01/03/04/05/06|
|gate_not_applicable_probes|1|G-MS02|
|**总案例/探针对象**|**206**|所有 `case_id`/`probe_id` 全局唯一|
|**mode-specific test identities**|**112**|Forced56 + Production49 + Gate7|
|different raw query|55|原集合保持|
|required matrix categories|22/22|C15 已扩入 L01–L13|
|R1 legacy deterministic added|15|invalid6 / needs5 / resolved4|

**完整性自检**（Node/Intl.Segmenter UTF-16，本轮）：88 个 D 中 69 个非invalid/非notapp全部 quote exact、UTF-16 grapheme边界、无重叠、coverage expected，0 error；18 invalid与1 notapp保持设计；206 IDs unique；22类引用全部 resolve；每个 M/P/G 的 query/source一致；M 都明确 forced、P 无 forced flag、G 不要求IR。`P*`/`G*`没有“用一个通过代表两模式”。JSON `golden_matrix_statistics`、`mode_distribution`、`required_22_category_coverage` 与报告数字一致。

## 8. IR-03 / IR-05 / IR-06 / IR-07 风险追踪

|问题|当前状态|风险|生产启用关系|
|---|---|---|---|
|IR-03 非anchor通用Evidence混入最终原因/evidence|Phase0未修、R1未修。D filter只滤 non-applicable no_reencode anchor，non-anchor evidence仍留。|P2|非 IR V1 范围；独立 evidence 最小化任务/验收|
|**IR-05** 模型漏 no_reencode hard→gate不触发|**OPEN P1，R1未修**；matcher 92–106和实际代码已读确认。|**P1**|**正式生产硬前置**：A独立E2E修复验证或B用户知情书面风险接受；Phase5/Phase6 Forced-IR均不能自动关闭|
|IR-06 裸或 regex 误触“不可或缺”|旧 R1 regex仍存；Phase4退役前未验证；此轮未改。|P2|Phase4后需独立验收，不是本轮修复|
|IR-07 gate失败后 operation_scopes 残留|R1 新输出合同明确非resolved清空；**代码未实现**，旧行为 still remains。|P2|Phase4必须实施并验收；不能宣称已解决|

IR-03/06/07不在本轮授权内；IR-05 是独立 P1 生产前置，不是 IR V1 实现可替代解决的缺陷。

## 9. 生产启用硬门槛（最终表述）

1. Phase5 独立代码/安全/集成审查 PASS；
2. Phase6 分 mode、满足其量化样本/覆盖率/准确率/关键P1全过/0 P0；数值阈值经产品所有者批准；
3. IR-05 的 A（修复 + 独立 E2E 验证）或 B（产品所有者知情书面残余-P1接受）；
4. 另一项正式的生产启用授权。

Phase4 新路径仍须 feature off/isolated，不能先生产启用；Phase5 PASS 不等于模型IR可靠；Phase6 Forced-IR PASS 不等于生产链路通过；**IR-05 不满足不得申请生产启用**。本轮未授予这些后续步骤的任何授权。

## 10. 未解决问题与结论

- 数值化 Phase3/Phase6 阈值没有经验基线，已有明确提案但**需产品所有者批准**，当前不算已有共识；未获批准前不能推进 Phase3/Phase6。
- Phase6 现有 Golden Matrix是人工有限集，已要求 blind held-out；任何 Phase6 通过也不自动推广到所有措辞。
- R1 仅冻结新 contract/legacy/模式，**当前代码仍与目标有差异**（见 `current_code_gap_register` GAP-01–GAP-05）：无 `operation_intent` 实现、旧 validator/scalar/array差异、旧 regex、无新输出对象；Phases 1–4 尚未做，不是本轮缺陷交付要修。
- IR-05 OPEN P1、IR-03/06/07 P2 仍未修；旧 168 测试通过只意味着 baseline 保持，模型语义未测。
- 最大未解决问题：产品所有者可能不批准数值阈值；IR-05 尚未修复也没有风险接受；无真实模型证据。

**结论：Phase0-R1 五项修订已逐项写入报告和 JSON，合同/模式/legacy/门槛相互一致，JSON 自检通过——状态 `READY_FOR_PHASE1`。** 此状态只表示 Phase 0-R1 可接受独立审查、可申请后续授权；**不代表任何生产实现、真实模型或 Phase1 已通过**。请在 ChatGPT 独立审查与用户进一步授权后停止等待。

## 11. SHA-256 与验证

- 本轮 JSON 的 canonical self-excluding digest（移除顶层 `deliverables_sha256` 后，按 key 排序、compact UTF-8、ensure_ascii=False）：`2c826d87f8aa088e86060e039f5517a7ea891450935478ed3afe1c6727fe7b63`
- 报告实际 SHA 与 JSON 实际文件 SHA 放在 JSON `deliverables_sha256` 与最终交付消息/commit；文件无法自含最终字节哈希。
- 本轮只生成两份新文件并发布专用 review branch。Git 状态、main、staged、DB 未破坏的最终证明在完成消息中给出。
