# MAIsland Studio — R2-C-01A Phase 2
## OperationIntent IR v1 — Schema, Validator & Prompt Contract Implementation

日期：2026-12-16（Asia/Shanghai）  
**最终状态：`READY_FOR_INDEPENDENT_REVIEW`**  
本轮不启动 Phase 3 Shadow、不调用真实模型、不接生产推荐 gate、不改变 Evidence/候选结果、不批准生产启用。

## 0. 基线、工作区与证据边界

- 本地工作区根：`/Users/wang/Downloads/万事岛MAIslandStudio`
- Phase2 开始：branch `main`，HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，worktree **179** entries，staged **0**。
- 已接受 Phase1 commit：`b46d80a44392c70462b92a599c8ce93af1cd43fc`（parent `4408f53e44fd022897c2114587c8da8213cec19d`）。Phase1 文件未修改：
  - `mvp2/src/operation-intent.mjs` SHA-256 `01bdfa5cd50635b5891c6960e5549aac473b1a650871e5e98df7c49d2bf3062d`
  - `mvp2/tests/operation-intent.test.mjs` SHA-256 `85ff34273833f6d1e225a63124b2e6e0f36f899931ee4c7ca90dc5517db097e2`
  - R3 Golden Matrix SHA-256 `4325adc1140cdb47b1058cabc70b3d848f998a31c334d14c12880533ad5390b7`
- R3 immutable commit：`7f6fdc25bf72e3120faeee40c94f396cb2f7fa6e`；本轮未修改 R3 报告/JSON。
- 实际实施对象是**本地真实工作区源码**（mvp1/src 等在当前本地 HEAD/remote main 中是未跟踪源码；remote main 只有 README）。本报告不声称 remote main 是完整生产基线。
- Phase2 修改前可验证的审计 SHA：
  - `mvp1/src/match-output-schema.mjs` `398e9ebd117b6b1095e5d1fe0d3b2386b6bcc54ba296175fb7f383bff5d174f8`
  - `mvp1/src/output-validator.mjs` `6736ae3d0e7d561e107d0813a3d68aaafc788ba714b0e5841202c9b0f90c30bc`
  - `mvp1/src/matcher.mjs` `4a62ca5a9a6844ac5b3efed10f06c99eb231199197c12778fd9f5ea130ca5a6b`
  - `mvp1/src/prompt.mjs` 修改前没有独立记录；由当前文件精确反移除本轮新增段重建，61 行、SHA-256 `7729617876579c514c6235e7825ac1f8fd45a55606e924c994eb2784363732b6`。这是未提交源码的本地基线重建，不是 remote commit blob。
- 未读取/输出/修改 `.env.local`；未触碰数据库、Evidence、canonical definitions、旧 Phase1 文件。DB/文件 digest 回归检查见第 7 节。

## A. 实施概况

本轮改变的实际生产相关文件是 schema、output-validator、prompt，以及一个极小的 matcher 原始 query 传递适配；新增一个 Phase2 无 evaluator 的结构 validator 模块、一个新测试文件、本报告。

| 文件（仓库相对路径） | Phase2 状态 | 行数 | Phase2 SHA-256 |
|---|---|---:|---|
| `mvp1/src/match-output-schema.mjs` | 修改 | 193 | `bc064aa48e897ede16d7b77e51f99a857e40c972efdd5de1a1eda6e47a0f7a94` |
| `mvp1/src/output-validator.mjs` | 修改 | 195 | `75817a29ed9c8b6d372158846f43d32be99089f03f3b3591268dac473afc7940` |
| `mvp1/src/operation-intent-contract.mjs` | 新增 | 413 | `c42ef037ac63db9f03ec2cc118e138de63f2d713c9a0f699a07c817dcba304c9` |
| `mvp1/src/prompt.mjs` | 修改 | 75 | `b94cb1c002b2f5be51080af788f3a9ced34794ff5523132dcc08139f6dc14310` |
| `mvp1/src/matcher.mjs` | 修改（仅传递 q） | 132 | `9ac91877e7f7c1ebd636ebff787097797458df1986e15d42c4ca3c8f9b8368ce` |
| `mvp1/tests/r2c01a-phase2-operation-intent-contract.test.mjs` | 新增 | 555 | `e79da3dc841341052412cec348feeda7d4509358633ef9e4f1e32295f63086d4` |
| `mvp2/MVP2_2_R2_C01A_PHASE2_SCHEMA_VALIDATOR_PROMPT_IMPLEMENTATION_REPORT.md` | 新增（本文件） | 本报告自身无法含自身 SHA/commit；交付消息列出 | 见交付消息 |

`mvp1/src/operation-intent-contract.mjs` 的存在是为了把“Phase2 严格结构校验”和“Phase1 最终 resolution”职责分开：**它不调用 `evaluateOperationIntent`**。测试文件才建立 test-only adapter 调用 Phase1 evaluator。

## B. Provider Strict JSON Schema

`mvp1/src/match-output-schema.mjs` 新增导出的 `OPERATION_INTENT_IR_JSON_SCHEMA`，并把它挂在：

`MATCH_OUTPUT_JSON_SCHEMA.properties.requirement.properties.operation_intent`

- `operation_intent` 是 JSON object：`required` 恰为 `version, mentions, relations`，`additionalProperties:false`。
- `version`：`type:integer`、`const:1`。
- `mentions`：array，`minItems:1`、`maxItems:32`；每项 object 闭合六个字段 `id,start,end,quote,role,scope`，全部 required，`additionalProperties:false`。
  - `id`：string enum `m1..m32`（不使用 `pattern`，避免未确认支持的 schema 关键字）。
  - `start,end`：integer；与原 query 绑定的非负、顺序、边界、UTF-16 slice 等由 Validator 校验（JSON Schema 不能表达）。
  - `quote`：非空 string，maxLength 1500。
  - `role`：string enum 六个：`required, excluded, alternative, unsupported, context, uncertain`。
  - `scope`：`type:["string","null"]`，enum 仅 `cut_trim, remux, merge, null`；**不含 legacy 的 other/unknown**。
- `relations`：array，`maxItems:16`；每项闭合 `id,kind,members`，required，`additionalProperties:false`。
  - `id`：string enum `r1..r16`；`kind`：string enum `all_of, sequence, alternative, conditional, unresolved`。
  - `members`：非空 array（`minItems:1`），成员为 mention ID enum `m1..m32`。
  - all_of/sequence 至少 2 个成员：用 relation-level `if/then` 的 `minItems:2` 表达。
- 没有把模型自报的 `status, reason_code, authoritative, required_scopes, excluded_scopes, operation_intent_resolution` 加入 schema；每个新 object 的 `additionalProperties:false` 使这些字段被 provider schema 拒绝。
- 旧 `operation_scope(s)`/`OPERATION_SCOPES` 定义与枚举原样保留；legacy enum 仍含 other/unknown，与 IR supported scope 明确分离。
- `operation_intent` 在 requirement 的 `required` 之外（可选）：冻结的 gate applicability 是 caller/server 的 `clarity=clear && no_reencode hard`，JSON Schema 当前已知支持关键字无 `contains`，不能可靠表达“hard_constraints 数组包含不重新编码”；也不应让模型用自报字段决定 gate。Prompt 明确何时提交，Validator 只有 caller 提供的 query/flag 才校验。
- `buildMatchResponseFormat()` 仍 `json_schema.strict=true`；`MATCH_OUTPUT_SCHEMA_NAME`/调用路径不变。

### Schema 与 Validator 的边界

Schema 能表达/不能表达的分层：

| 约束 | Provider Schema | Output Validator |
|---|---|---|
| object/array 闭合、required、enum、长度/数量上限 | 覆盖（包括 all_of/sequence minItems2） | 补充同样校验（防 provider 未严格生效） |
| mention ID 唯一、relation ID 唯一、成员引用存在、成员重复/跨组 | **不能**（uniqueItems/跨对象引用/contains 不在本轮支持集） | `INTENT_SHAPE_INVALID` / `RELATION_MEMBER_INVALID` / `RELATION_MEMBERSHIP_INVALID` |
| quote===query.slice(start,end)、UTF-16 offset、boundary、overlap | **不能**（schema 无原 query 上下文） | `QUOTE_MISMATCH` / `OFFSET_BOUNDARY_INVALID` / `MENTION_OVERLAP` |
| coverage 只允许 White_Space/P* gap | **不能** | Phase1 evaluator（Validator 不把 gap 判 invalid，而是合法 needs state） |
| role×scope 真值表、relation 角色组合 | **不能** | Validator 的 structural invalid 校验；语义状态由 Phase1 evaluator |
| 模型自报 server 字段 | Schema 以 additionalProperties:false 拒绝 | ownership 校验独立拒绝并标 `SELF_REPORTED_SERVER_FIELD` |
| legacy type/enum/shape、projection | 旧 schema 能表达部分；projection 不能 | Validator 按 R3 三层；projection 给 `legacy_projection` 诊断，最终 needs 由 evaluator |

因此，Schema 接受**不等于**语义正确：`ROLE_SCOPE_INVALID`、`QUOTE_MISMATCH`、重复 ID、coverage 等都需要 Validator/Evaluator。测试文件包含 `acceptsSchema===true` 但语义拒绝的边界断言。

## C. Output Validator

### C.1 `validateModelShape` interface adaptation

- `mvp1/src/output-validator.mjs` 的 `validateModelShape(raw, options={})` 新增可选 `options.query`、`options.requireOperationIntent`、`options.gate_applicable`。
- 未传 query 且没有 operation_intent 时，旧 output-validator 的既有行为/旧测试结果保持不变。
- 若 requirement 有 `operation_intent` 或 caller 设 `requireOperationIntent:true`：
  - 无原始 query → 明确错误 code `OPERATION_INTENT_QUERY_REQUIRED`（不会把无法验证的 IR 说成已验证）。
  - 有 query → 调用 Phase2 结构 validator；通过后把合法 `operation_intent` 放进 normalized requirement，并在返回值提供 `operation_intent_validation`（`ok/errors/failure_layer/evaluator_input/legacy_projection`，**没有** `authoritative` 字段）。
- ownership 校验在有无 query 时都运行；模型在 requirement 或 IR 内提交 `status/reason_code/authoritative/required_scopes/excluded_scopes` 或 `operation_intent_resolution` 都会被拒绝。
- 新 Phase2 validator 不调用 Phase1 evaluator；`validateModelShape` 也不产生 `operation_intent_resolution`，不产生候选结果。
- `parseModelJson` 仍负责 JSON 不可解析 → 既有 `ModelOutputError('INVALID_JSON')`；Schema→`validateModelShape` 的错误仍走既有 `INVALID_SHAPE` 路径。新增的 validator 专用诊断 code 有：
  - `OPERATION_INTENT_QUERY_REQUIRED`：缺 caller query。
  - `OPERATION_INTENT_INPUT_INVALID`：requirement 不是对象。
  - `OPERATION_INTENT_SELF_REPORTED_SERVER_FIELD`：模型提交服务端所有权字段。
  - `OPERATION_INTENT_UNKNOWN_FIELD`：IR/mention/relation 包含未允许字段。
  - 其余结构 invalid 复用 R3/Phase1 的 13 个 invalid reason_code；不新增第二套 status/reason 枚举。

### C.2 New structural validator and legacy handling

`mvp1/src/operation-intent-contract.mjs` 的公开接口：

- `validateOperationIntentFieldOwnership(requirement)`：只做字段所有权检查。
- `validateOperationIntentContract(requirement, {query, gate_applicable=true})`：
  - 必填 caller query；`gate_applicable=false` 时和 Phase1 一致直接 passthrough，不结构校验。
  - 输出 `{ok, errors, failure_layer, evaluator_input, legacy_projection}`。
  - **无 Phase1 evaluator 调用**；`ok:true` 只是 “可作为 evaluator 合法输入”，不是 resolved、不是 authority。
  - 结构 invalid reason 的优先级与 R3/Phase1 的结构优先级一致；包括 EMPTY_MENTIONS、INTENT_SHAPE_INVALID、OFFSET_BOUNDARY_INVALID、QUOTE_MISMATCH、MENTION_OVERLAP、ROLE_SCOPE_INVALID、RELATION_MEMBER_INVALID、RELATION_MEMBERSHIP_INVALID、DUPLICATE_SCOPE_PROJECTION、LEGACY_FIELD_TYPE/ENUM/SHAPE_INVALID、OPERATION_INTENT_MISSING。
  - `evaluator_input` 直接是 Phase1 evaluator 的输入形状，含 `query`、`gate_applicable`、可选 `operation_intent`，以及从模型字段 `operation_scope(s)` 映射的 presence-preserving `legacy_operation_scope(s)`。
  - legacy 三层：TYPE → ENUM → SHAPE；重复/空/unknown mixed 等使用 R3 code。**scalar/array 都合法但投影不一致不是 structural invalid**：`ok:true`，`legacy_projection.matches=false`，后续 Phase1 evaluator 才会输出 `needs_clarification/SCOPE_PROJECTION_MISMATCH`。`unknown`/`other` 是 legacy enum 合法，但不可能等于 IR derived set → 同上 projection mismatch。
  - `failure_layer` 在 invalid 使用 R3 L fixtures 使用的 `TYPE/ENUM/SHAPE/IR_MISSING/IR_STRUCTURE` 分类，便于审查；projection 不是 invalid，因此不伪造 failure state。
- 该实现**不复用旧 output-validator 的旧 scalar/array “冲突即 INVALID_SHAPE” 规则作为新规则**；R3 契约路径由本模块按目标语义处理。旧 `validateModelShape` 的旧逻辑保留给旧 gate/旧测试，因此当同一模型输出走旧 `validateModelShape` 时 scalar-array 冲突仍可能因旧规则被拒绝；这是 Phase4 集成迁移差距，不扩大本轮修复。

### C.3 原始 query 的传递（精确行为）

- 现有 `validateNeed` 先 `input.trim()` 一次，返回的 `q` 是 Phase1 约定使用的 raw trimmed query；`buildMatchMessages(q, catalog)` 的 `USER_QUERY_JSON` 也是这个 q。
- Phase2 的 **唯一 matcher 改动**：`validateModelShape(parsed)` → `validateModelShape(parsed, { query: q })`。这仅是 validator 输入参数传递，没有 gate 路由/候选/证据/authority 变更。
- Validator/evaluator 不再次 trim、lowercase 或 NFKC；`quote===q.slice(start,end)`、UTF-16、grapheme、coverage 都用同一 q。
- 未证明真实模型输出语义（本轮未调用模型）；文本/Prompt 只是合同指示。

## D. Prompt contract

`mvp1/src/prompt.mjs` 的 system prompt 保持原有旧 JSON 形状与 old operation_scopes 指引，同时加入 Phase2 IR 说明。新增内容包含：

- requirement 示例增加 `operation_intent`；只在 `clarity=clear` 且 hard_constraints 含“不重新编码”时提交；其他情况省略。
- 必须精确六字段 mention（id,start,end,quote,role,scope）；id m1..m32 唯一；最多 32 mention；offset 是**原始 USER_QUERY_JSON.query** 的 UTF-16 code-unit；start inclusive / end exclusive；quote 必须等于 `query.slice(start,end)`；不 trim/改写/大小写/规范化；两端 extended grapheme boundary；不重叠；相同 quote 可出现在不同 offset。
- coverage：每个非空白、非标点项必须有 mention；只有 Unicode White_Space 或 General_Category P* 可留 gap；不能忽略可能承载操作的内容，不能用虚构 mention 填 schema；无法识别精确原文就澄清。
- supported IR scope 仅 `cut_trim/remux/merge`；`other/unknown` 仅 legacy 绝不可出现在 IR scope。完整 role×scope truth table；unsupported 必须 null，context 必须 null，excluded/alternative/uncertain 可 null 或 supported。
- relations：id r1..r16 唯一，kind 五值；成员必须现有 mention、不重复、每 mention 至多一组、不嵌套/不能引用组；all_of/sequence 至少2 required；sequence 仅顺序 metadata；alternative 需 alternative 成员；conditional 至少一个 uncertain；unresolved 承载无法表达/嵌套。alternative/conditional/unresolved 永不转 all_of。
- 多个 required mention 必须显式覆盖所有 required mention（all_of 或 sequence），不得隐式推断 all_of；关系不明用 unresolved。
- 不明时表达 uncertain，不猜；不要把 alternative/conditional/unresolved 转 required；不得为迎合候选/工具/证据补 mention 或“买确定性”。
- **不得输出** server-only `status/reason_code/authoritative/required_scopes/excluded_scopes/operation_intent_resolution`；不得把 confidence/self-score 当 authority。
- legacy operation_scopes 仍按旧指令必须提供，但明确声明它是 legacy assertion、不是 authority，不能覆盖 IR；不一致时服务端报 SCOPE_PROJECTION_MISMATCH。没有第二条 authority。

静态测试只验证 Prompt 合同字符串存在性及否定 guardrail，不冒充真实模型语义验证；真实模型验证未执行（Phase6）。

## E. Phase1 接口与生产隔离

- Phase1 evaluator 的导出、六字段输出合同、91 Golden/14 property 测试原样未改（文件 SHA 未变）；本轮没有修改其版本/状态。
- test-only adapter（本测试文件的 `contractFromGolden`）：
  1. 构造 `requirement.operation_intent` 和 legacy 输入（D38/D39 输入序列化歧义沿用 Phase1 已记录的 category `IR missing`/operation_intent_present 语义，不按 case_id/expected 分支）；
  2. 调 `validateOperationIntentContract` 得 `evaluator_input`；
  3. 调 Phase1 `evaluateOperationIntent(evaluator_input)`，逐字段对比冻结 Golden resolution。
- 91/91 对照均一致（29 resolved /25 needs /16 unsupported /20 invalid /1 not_applicable）；各 invalid code 与 L failure layer 一致。
- `mvp1/src/operation-intent-contract.mjs` 不含 `evaluateOperationIntent` 调用，`matcher.mjs` 不 import Phase1 evaluator；测试用静态断言验证这些隔离。
- Phase1 evaluator 只由测试 import 调用；没有进入生产候选/gate、groundModelOutput、checker、Evidence、DB、Prompt authority。
- 本轮未新增第二 authority 字段，也没有把 `gate_applicable` 放进模型 schema/prompt；它仍是 validator/evaluator caller 参数。

## F. 测试（实际执行）

bundled Node v24.22.3（系统 Node v20 无 `node:sqlite`，不能跑旧测试）：

| 命令 | 实际结果 |
|---|---|
| `node --test mvp1/tests/r2c01a-phase2-operation-intent-contract.test.mjs` | **12/12 PASS**, 0 fail, 0 skipped（含 91 Golden adapter 一条测试） |
| `node --test mvp2/tests/operation-intent.test.mjs` | **15/15 PASS**, 0 fail, 0 skipped（Phase1 91 Golden + 14 property） |
| `node --test mvp1/tests/r2c01a-r1-operation-intent.test.mjs` | **13/13 PASS**, 0 fail, 0 skipped |
| `node --test mvp0/tests/*.test.mjs mvp1/tests/*.test.mjs mvp2/tests/*.test.mjs` | **195/195 PASS**, 0 fail, 0 skipped |
| `pnpm test`（隔离 PNPM_HOME/XDG 到 /tmp + bundled Node PATH） | **195/195 PASS**, 0 fail, 0 skipped |

- 195 = 原 168 + Phase1 15 + Phase2 12。
- 直接 `pnpm test` 首先失败为 sandbox 写 `/Users/wang/Library/pnpm/package-manager-store/...`：`ERR_PNPM_PRIVATE_INSTALL_CREATE: Operation not permitted`（未执行测试，见 `/tmp/maisland-phase2-pnpm-direct.out`）。按 Phase1 同法把 `PNPM_HOME`/XDG 缓存目录放 `/tmp` 后全量通过；未改 pnpm 配置。
- 未修改任何旧测试预期。新测试中所有预期来自 R3 Golden；无 skip/todo 隐藏失败。
- Phase2 focused 覆盖：4 real schema groups、91 Golden adapter、quote/offset/grapheme/overlap/coverage、role-scope/relation/authority/legacy/projection、malformed JSON、Schema-vs-Validator boundary、query/IR missing、`validateModelShape` 接口、Prompt guardrail。
- 规范化/边界：四类 `acceptsSchema` 与 Validator 差异测试（schema 接受 role required+null/quote mismatch/duplicate ID 但 validator 拒绝；coverage gap valid→needs）。 
- 无真实模型 API 调用；未运行 GNA 真实模型/结构刺激/Phase6 评测。

## G. 差异、限制与风险

1. **Remote main 不完整**：remote main `4408f53…` 只有 README；Phase1 branch `b46d…` 只有 README+Phase1 evaluator/tests/Golden，不含 mvp1 production source、mvp0 dependencies、test helpers。因此 Phase2 review branch 不能在 clone 后单独运行完整 Phase2-focused/回归测试；从该 commit `git archive` 后尝试 focused test 得到 `ERR_MODULE_NOT_FOUND`（缺 `mvp1/src/constraint-definitions.mjs`）。本地全量只在完整本地工作区执行；没有把 remote main 说成完整生产基线，也没有复制整个仓库。分支是跨 `b46d…` 的增量：新增本 Phase2 文件；未纳入不必要的源码依赖。
2. **生产 Matcher gate 未切**：`matcher.mjs` 只新增 `validateModelShape(...,{query:q})` 参数；仍使用旧 `evaluateOperationIntentGate` 和旧 `requirement.operation_scopes` 做 gate，未调用 Phase1 evaluator/新 `operation_intent_resolution`，未改变候选/Evidence。Phase1 IR 不授权生产。
3. **旧/新 legacy 语义差异仍在**：旧 `validateModelShape` 对 scalar-array 冲突按旧规则 `INVALID_SHAPE` 拒绝；Phase2 `validateOperationIntentContract` 的新规则是合法 contract→evaluator `needs_clarification/SCOPE_PROJECTION_MISMATCH`。旧 no_re hard 且无旧 operation_scopes 仍报旧 MISSING；`validateModelShape` 对新 IR 的验证不替代 Phase4 的 gate migration。测试保留了这两个事实，未改旧实现。需要 Phase4 单独授权迁移。
4. **Validator 不决定语义**：coverage gap、alternative/conditional/unresolved、uncertain、polarity、NO_REQUIRED、multi-required relation 需要、projection mismatch 都是 Phase1 evaluator 状态；Phase2 错构层只拒绝 structural invalid，`ok:true` 不代表 resolved，更不代表可授权。测试端才调用 evaluator。
5. **Schema keyword 限制**：不使用 `pattern` 而用 id enum；不使用 `uniqueItems`/`contains`/cross-reference；offset bounds 无法绑定 query length；role×scope/relation membership 只能 Validator；`operation_intent` 仍可选而非 schema 必填。没有假称 schema 覆盖所有语义。
6. **Input serialization ambiguity**：D38 与 D39 的 frozen mentions/relations 完全相同；测试 adapter 依 R3 人类标注 category(`IR missing`) / L09 operation_intent_present:false 决定是否省略 wrapper；D52 `gate_applicability.unit_route==='not_applicable'` 映射为 caller `gate_applicable:false`。沿用 Phase1 已披露，未改 Golden。
7. **Prompt 不是真实模型验证**：静态 token/guardrail 测试只验证合同文字；本轮没有真实模型调用/准确率验证。
8. **IR-05 P1**：未修复、未关闭；未做 `gate_applicable` 自动触发判定，未生产启用；Phase2 通过不能关闭 IR-05。IR-03/06/07 保持开放；GNA 结构刺激、Phase3 Shadow、Phase6 评测未执行；无新数值阈值/生产风险接受。
9. **Field ownership**：模型提交 server-owned 字段时，validator 报新诊断 code `OPERATION_INTENT_SELF_REPORTED_SERVER_FIELD`；这是 Validator 错误码层，不是对 Phase1 25 reason_code 的修改。`operation_intent_resolution` 也不允许在 requirement 内提交。R3 未逐一列出的未知字段由 Phase2 strict schema 的 additionalProperties:false 与 Validator 的 `OPERATION_INTENT_UNKNOWN_FIELD` 拒绝。

## H. GitHub 发布信息

- Review branch：`review/mvp2-2-r2-c01a-phase2-schema-validator-prompt`
- Parent commit：`b46d80a44392c70462b92a599c8ce93af1cd43fc`（Phase1 accepted）；remote main before/after：`4408f53e44fd022897c2114587c8da8213cec19d`
- Branch incremental diff（相对 parent）：本报告 A 表中的 7 个路径（5 个 Phase2 source 修改/新增 + 1 个测试 + 本报告）。
- 本地发布前状态：branch `main`、HEAD 仍 `98acba8a…`；worktree 由开始 179 变为 **182**（新增 contract 模块、Phase2 测试、本报告）；staged **0**；无意外修改。`git diff` relative Phase1 commit 是 7 个 add；这是因为 Phase1 review branch 本身未包含 mvp1 production source，不是用 `git reset/checkout` 改写了本地基线。
- **本文件自身在 commit 内，不能自包含自身 SHA 或该 commit 的 SHA（密码学循环）；最终 commit SHA、全部 blob/raw links 与每个文件 SHA 以本轮交付消息和 GitHub branch 的 immutable commit 为准。** Parent 及前序 Phase1 文件 hash 见 §0。
- 不创建 PR、不 merge、不打 tag；不修改 main/旧 review branches；不包含 DB/密钥/.env.local。

## I. 最终状态

**`READY_FOR_INDEPENDENT_REVIEW`**

等待 ChatGPT 直接读取 GitHub raw 文件独立审查；Phase2 通过前不启动 Phase3。Phase2 不代表生产启用，不代表 IR-05 已关闭，也不代表真实模型/GNA 验收通过。
