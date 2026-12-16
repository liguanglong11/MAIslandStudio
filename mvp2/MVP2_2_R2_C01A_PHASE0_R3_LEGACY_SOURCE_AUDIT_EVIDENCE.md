# MAIsland Studio — R2-C-01A-R3 Phase 0-R3 Legacy Source Audit Evidence

日期：2026-12-15（Asia/Shanghai）  
范围：本地当前工作区的只读源码审计；关联本轮 [Phase 0-R3 冻结候选报告](MVP2_2_R2_C01A_PHASE0_R3_OPERATION_INTENT_V1_FREEZE_CANDIDATE.md) 与 [R3 Golden Matrix](acceptance/mvp2_2-r2-c01a-phase0-r3-operation-intent-v1-golden-matrix.json)。  
**本文件不是实现证据，不表示新 OperationIntent evaluator 已存在；本轮没有修改源码、测试、DB 或任何生产行为。**

## 0. 证据等级与审计版本

证据标记：**[SRC-D]** 当前本地源码直接显示；**[RUN]** 本轮只读实际调用/测试观察；**[DOC]** 仅有 R1/R2/R3 规格、注释或历史报告声称；**[UNKNOWN]** 当前无法确认。

### 0.1 本地源码版本快照

- 工作区根：`/Users/wang/Downloads/万事岛MAIslandStudio`
- 本地 Git：HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`；本轮开始时 worktree 174 entries，staged 0。
- **本地 HEAD 的 `mvp1/src` 被 Git 跟踪的文件数为 0**：这 6 份源码在当前本地工作区是 untracked 文件，不能用 HEAD blob 回溯其版本；R2 的提交只含报告/JSON，也不含源码。本审计依用户指示以**当前本地真实工作区源码**为对象，未做 checkout/fetch 重写或伪造历史比较。
- R2 报告引用的行号（`constraint-definitions.mjs:18`、`operation-intent.mjs:172-192`、`output-validator.mjs:70-92`）与当前本地文件一致：未发现版本漂移。扩审新增引用的 `matcher.mjs:93-111`、`match-output-schema.mjs:19-44`、`constraint-check.mjs:68-89` 也以本轮当前文件为准。**这不是与远程 main 源码 commit 的比较（远程 main 只有 README；不假设它含完整源码）。**

| 文件（仓库相对路径）| 行数 | 本轮 SHA-256 |
|---|---:|---|
| `mvp1/src/constraint-definitions.mjs` | 77 | `de9a572db6adb0bc75cad9d3463ba83befbecf497cfbaa89fdddcd38740fe7ab` |
| `mvp1/src/operation-intent.mjs` | 246 | `9e356c77f351664bf802c6df00343a75cb7b2e569abf816e53f7a672e37747e8` |
| `mvp1/src/output-validator.mjs` | 132 | `6736ae3d0e7d561e107d0813a3d68aaafc788ba714b0e5841202c9b0f90c30bc` |
| `mvp1/src/match-output-schema.mjs` | 117 | `398e9ebd117b6b1095e5d1fe0d3b2386b6bcc54ba296175fb7f383bff5d174f8` |
| `mvp1/src/matcher.mjs` | 128 | `4a62ca5a9a6844ac5b3efed10f06c99eb231199197c12778fd9f5ea130ca5a6b` |
| `mvp1/src/constraint-check.mjs` | 123 | `643e397b6709c48818a2a5b9bee23a3ab912a6502cdc4175e736cd2f6982969c` |

只读回归：bundled Node v24.22.3 `node --test` 现有全量 **168/168 PASS**，`r2c01a-r1-operation-intent.test.mjs` **13/13 PASS**。这是旧基线保留，不包含也不验证新 evaluator/新输出合同。

## 1. 关键源码事实（逐项）

### A. `OPERATION_SCOPES` 的真实定义 — [SRC-D]

**路径/符号：** `mvp1/src/constraint-definitions.mjs:14-18`，`OPERATION_SCOPES`。

```text
14: // R2-C-01A: the only operation-scope values accepted by requirement.operation_scopes.
15: // The current consumer is the anchored "不重新编码" constraint; other constraints
16: // do not read this field. "unknown" and "other" are explicit fail-closed values:
17: // no current anchor is approved for either of them.
18: export const OPERATION_SCOPES = Object.freeze(['cut_trim', 'remux', 'merge', 'other', 'unknown']);
```

**行为/审计结论：** `unknown` 与 `other` 确实列在这个 5 值运行时数组中，不是只出现在另处类型定义。它通过 `Object.freeze` 定义，并由 validator 引用。**源码直接证明：它们是旧 enum 成员。** 注释 line16-17 的“fail-closed/no current anchor”是语义策略说明，并不表示它们被 enum 拒绝；是否可推荐要看具体 `appliesTo` anchor/投影，不是本行。

### B. `validateOperationScopesValue` 的真实实现 — [SRC-D]/[RUN]

**路径/符号：** `mvp1/src/operation-intent.mjs:171-190`，`export function validateOperationScopesValue(value)`。

```text
172: export function validateOperationScopesValue(value) {
173:   if (!Array.isArray(value) || value.length === 0) {
174:     return { ok: false, message: 'operation_scopes 必须为非空数组' };
...
176:   if (value.length > OPERATION_SCOPES.length) {
...
179:   const trimmed = value.map((scope) => (typeof scope === 'string' ? scope.trim() : scope));
180:   if (trimmed.some((scope) => typeof scope !== 'string' || !OPERATION_SCOPES.includes(scope))) {
...
183:   if (new Set(trimmed).size !== trimmed.length) {
...
186:   if (trimmed.includes('unknown') && trimmed.length > 1) {
187:     return { ok: false, message: 'unknown 必须单独出现，不能与具体操作混用' };
188:   }
189:   return { ok: true, value: OPERATION_SCOPES.filter((scope) => trimmed.includes(scope)) };
190: }
```

**本轮只读 RUN：**
- `["unknown"]` → `ok:true,value:["unknown"]`；
- `["other"]` → `ok:true,value:["other"]`；
- `["other","cut_trim"]` → `ok:true,value:["cut_trim","other"]`；
- `["unknown","cut_trim"]` → `ok:false`（unknown必须单独）；
- `[]` → `ok:false`；`["cut_trim","cut_trim"]` → `ok:false`；
- `["merge","cut_trim"]` → `ok:true,value:["cut_trim","merge"]`（函数用 `OPERATION_SCOPES.filter` 归一成 canonical 顺序）。

**结论：** Type/enum 结果由上面的 `Array.isArray` / `OPERATION_SCOPES.includes` 直接决定：unknown/other 在 legacy array enum 中合法；`unknown` 混入是非法的旧 shape 规则；数组非空/重复另有旧 shape 规则；非 canonical 顺序不是非法，函数返回 canonical 顺序。**这些是旧 validator 的直接源码事实。**

### C. legacy scalar `operation_scope` 的校验 — [SRC-D]/[RUN]

**路径/符号：** `mvp1/src/output-validator.mjs:70-85`，`validateModelShape` 的 `operation_scope` 段（函数定义在 line40）。

```text
70: if (req.operation_scope !== undefined) {
71:   if (typeof req.operation_scope !== 'string' || !OPERATION_SCOPES.includes(req.operation_scope.trim())) {
72:     errors.push(... 'operation_scope 必须为 ... 之一');
73:   } else { 74: legacyScope = req.operation_scope.trim(); }
75: }
77: if (req.operation_scopes !== undefined) {
78:   const checked = validateOperationScopesValue(req.operation_scopes);
79:   if (!checked.ok) errors.push(... checked.message);
80:   else normalizedScopes = checked.value;
81: }
82: if (legacyScope !== undefined) {
83:   if (req.operation_scopes === undefined) normalizedScopes = [legacyScope];
84:   else if (!normalizedScopes || normalizedScopes.length !== 1 || normalizedScopes[0] !== legacyScope) {
85:     errors.push(... 'operation_scope 与 operation_scopes 冲突');
86:   }
87: }
88: if (normalizedScopes) requirement.operation_scopes = normalizedScopes;
```

**行为/结论：** scalar 是 `typeof === 'string'` 后 trim，再用同一个含 `other`/`unknown` 的 `OPERATION_SCOPES` 做 `includes`。所以 **scalar `other` / `unknown` 是旧 enum 合法**（RUN: scalar_other `validateModelShape` 返回 `ok:true`, `operation_scopes:["other"]`）。scalar 空串不走上述 `includes`，会进入既有错误 branch：类型 string 但其值不合法，当前只报“必须为…之一”，**没有新 enum code**。`null` 不是 string，因 `typeof null !== 'string'` 被拒。`operation_scope` 有值而 array 缺失时，line83 会把 legacy scalar 合成为 `normalizedScopes`；二者都有时 line84-85 做**严格一元素相等**校验，否则 `errors.push('冲突')`（不是 R3/R2 target 的 assertion mismatch result）。

### D. legacy array 的类型、枚举、重复、顺序、空数组 — [SRC-D]/[RUN]

**路径/符号：** `output-validator.mjs:77-80` 调用 `validateOperationScopesValue`；`operation-intent.mjs:172-190` 实现（text 见 B）。

**实际行为：**
- 非数组（string、null）、空数组、长度>5：line173/176 拒绝。
- 元素非 string 或不在5值 enum：line180-181 拒绝。
- 重复：line183-185 拒绝。
- `unknown` 与其他混用：line186-188 拒绝；`unknown` 单独允许。
- `other` 可与其它 legacy 值同列：line180 允许，line189 返回包含 other 的数组（RUN `["other","cut_trim"]` → ok）。
- 非canonical顺序：不报错，line189 用 `OPERATION_SCOPES.filter` 按 canonical order 返回（RUN `["merge","cut_trim"]` → `["cut_trim","merge"]`）。**这是 legacy canonical normalization，不是 R2 新输出合同 `reason_code` 的实现。**

### E. scalar 与 array 同时存在时的冲突处理 — [SRC-D]/[RUN]

如上 C line82-86：旧代码要求 scalar 必须是 array 的唯一一元素（严格 `normalizedScopes.length===1 && normalizedScopes[0]===legacyScope`），否则 `errors` → `validateModelShape` 返回 `ok:false`。`matcher.mjs:86-88` 随即 throw `ModelOutputError('INVALID_SHAPE', ...)`。RUN 验证：`{operation_scope:'cut_trim', operation_scopes:['remux']}` → `validateModelShape ok:false`，error `operation_scope 与 operation_scopes 冲突`。

**与 R2/R3 目标差异（明确）：** L03/L12 目标为 `needs_clarification / SCOPE_PROJECTION_MISMATCH`（合法但 projection 不等）。当前旧代码会在 shape 阶段先报 `INVALID_SHAPE`。这是**未实现的 target 差异**，不是目标放宽；已在 `current_code_gap_register.GAP-03` 与 audit gap `AUD-GAP-02` 记入。本轮不修改代码/不修订成旧行为。

### F. legacy 缺失、IR 缺失时的真实路径 — [SRC-D]/[RUN]

- `REQ_KEYS` 在 `output-validator.mjs:23` 定义，但全文件除 line23 外无任何引用（[RUN] `grep -n REQ_KEYS` 只有 line23）；因此它**并没有**在运行时拒绝未知 requirement 字段。line51-53 的注释明确说 requirement-level extra prose fields 被忽略、不应信任。
- `output-validator.mjs:89-93`：`requiresNoReencode` 只看 `hard_constraints` 中的 no_reencode；若为真且 `req.operation_scopes` 与 `req.operation_scope` 都 undefined，就 push error `hard_constraints 含 不重新编码 时必须提供非空 operation_scopes`。所以当前旧路径在没有 legacy fields、同时 hard no_reencode 时失败；它**没有 `operation_intent` 作为新输入**。
- `validateModelShape` 并不要求 `operation_intent`，也不会返回/保留它；`mvp1/src` 中对 `operation_intent` 的 grep 仅有 `operation-intent.mjs:235` 的错码字符串 `operation_intent_${intent.reason}`，没有任何新 IR 字段/对象/状态实现。
- RUN：在 minimal requirement 额外放 `operation_intent:{version:1,mentions:[],relations:[]}`，`validateModelShape` 返回 **ok:true**，但返回 value 的 requirement 中**没有 operation_intent**（被丢弃，不参与后续）。因此目前服务器端“extra field”是忽略，而不是校验新 IR。 
- **当前不存在“operation_intent missing → OPERATION_INTENT_MISSING”的源码路径**；R1/R2 的 `OPERATION_INTENT_MISSING`、`EMPTY_MENTIONS`、`INTENT_SHAPE_INVALID` 等 reason 均为新合同 target，尚无实现。

### G. matcher 的 gate applicability 真实判断 — [SRC-D]

**路径/符号：** `mvp1/src/matcher.mjs:93-111`（`matchNeed`），信号来自 `specsForConstraint(...).key === 'no_reencode'`。

```text
93: if (value.requirement.clarity === 'clear') {
94:   const requiresNoReencode = (value.requirement.hard_constraints || []).some((constraint) =>
95:     specsForConstraint(constraint).some((spec) => spec.key === 'no_reencode'));
96:   if (requiresNoReencode) {
98:     const gate = evaluateOperationIntentGate(q, value.requirement.operation_scopes);
...
106:   } else {
110:     grounded = groundModelOutput(db, value);
111:   }
112: }
```

**事实：** 当前旧 gate 只有在 `clarity==='clear'` 且模型 `hard_constraints` 中经 `specsForConstraint` 解析出 `no_reencode` 时调用。`operation_scopes`（可被 legacy scalar 归一得到）是调用参数；没有 `operation_intent` 参与。没有 no_reencode 时直接 line110 进入 `groundModelOutput`；clarity 非 clear 时不调用 gate/ground。R2/R3 的 GNA 采用这一个现存 applicability 边界作生产触发定义。**不存在独立的新 evaluator**，旧 gate 的调用本身也不能当作新 IR evaluator 已实现。

### H. groundModelOutput / Evidence checker 调用前置 — [SRC-D]

**路径/符号：** `matcher.mjs:24-69`（`groundModelOutput`），`constraint-check.mjs:49-106`（`checkHardConstraints`），`matcher.mjs:113-125`（返回候选）。

- `groundModelOutput` 对每个 candidate：查 tool、必须非空 evidence_ids、逐条查 DB `evidence`；`e.tool_id !== c.tool_id` 拒绝；`verification_status !== 'verified'` 拒绝（`matcher.mjs:31-38`）。之后 `checkHardConstraints(hard_constraints, evidenceRows, {operation_scopes: ...})`（line41-43）。
- `checkHardConstraints` 对带 `appliesTo` 的 anchored spec：必须有非空 known operation_scopes；`validateOperationScopesValue` 必须 ok（line69-74）；**每个 declared scope 必须有自己匹配的 verified same-tool anchor**（line78-89），不能一个 anchor 顶替另一个 scope。
- `matcher.mjs:113-120`：只有 clarity clear 才 `candidateList = grounded.accepted`；非 clear 无候选。`filterEvidenceForOperationScopes` 只对 no_reencode 的 scoped anchors 过滤（line51-55, and `constraint-check.mjs:115-121`）。
- **结论：** 上界链是 clarity→旧硬约束→ground→Evidence；当前没有 `operation_intent_resolution`，也没有新的 authoritative。`groundModelOutput` 自身不检查新 IR/输出合同。

### I. legacy 是否可能绕过新 IR 或被当作独立 authority — [SRC-D + 目标未实现]

- 当前 `output-validator.mjs:83-88`：当 array 缺失，legacy scalar 直接变成 `normalizedScopes`；随后 `requirement.operation_scopes = normalizedScopes`。之后 `matcher.mjs:98` 的旧 gate 与 `matcher.mjs:41-42` 的 `checkHardConstraints` 用的都是这个 `operation_scopes`。**当前旧路径中 legacy scalar/array 确实能够提供 operation_scopes，旧 gate/checker 把它当操作集**。
- 但当前代码**没有任何新 IR**，所以不能“绕过新 IR”来对比；应该说：**R1/R2/R3 新合同要求的“IR为唯一派生来源、legacy 仅 assertion、不得在IR缺失时fallback、不得成为authority”在当前源码尚未实现**。当前旧路径把 operation_scopes（包括 legacy 归一值）作为唯一 scope 输入；这是必须由 Phase4 对齐的 gap，不是已实现 R2/R3 规则。
- 当前全局 grep 无 `operation_intent_resolution`、无 `authoritative` 字段（在 `mvp1/src`）；无独立输出合同。`validateModelShape` 对 requirement 的额外字段也不检查（line51-53；`REQ_KEYS`未用）。因此，当前实现不能作为 R2/R3 `operation_intent_resolution.authoritative`、`reason_code` 的已实现证据。

### J. Provider-side strict JSON Schema — [SRC-D]

**路径/符号：** `mvp1/src/match-output-schema.mjs:14-44`，`MATCH_OUTPUT_JSON_SCHEMA`；`requirement` 在 line19-44 有 `additionalProperties:false`、required/properties；line33-39 定义旧 `operation_scopes`/`operation_scope` enum 为 5 值。

**事实：** 当前 provider-side schema **没有 `operation_intent` property**，且 requirement 是 `additionalProperties:false`（line21），所以符合当前 provider 严格 schema 的模型响应不能包含 `operation_intent`。服务器端 `validateModelShape` 对 requirement 额外字段则忽略（前述）。因此 R5 结构刺激是**服务器端 post-parse 受控 fixture**，不是当前 provider-schema-valid 模型输出，也不能伪称真实模型自然行为。该事实与 R2 的“新增 model IR 尚未实现”一致，不是 R3 规格错误。

## 2. 本轮只读运行证据

执行的只读 Node 探针（bundled v24.22.3，未写 DB、未改文件）：

```json
// validateOperationScopesValue
["unknown"]              {"ok":true,"value":["unknown"]}
["other"]                {"ok":true,"value":["other"]}
["other","cut_trim"]     {"ok":true,"value":["cut_trim","other"]}
["unknown","cut_trim"]   {"ok":false,"message":"unknown 必须单独出现，不能与具体操作混用"}
[]                       {"ok":false,"message":"operation_scopes 必须为非空数组"}
["cut_trim","cut_trim"]  {"ok":false,"message":"operation_scopes 不允许重复项"}
["merge","cut_trim"]     {"ok":true,"value":["cut_trim","merge"]}

// validateModelShape(requirement with ...)
scalar_other              ok=true   operation_scopes=["other"]
scalar_empty              ok=false  operation_scope 必须为 ... 之一
scopes_null               ok=false  operation_scopes 必须为非空数组
scopes_empty              ok=false  operation_scopes 必须为非空数组
scopes_string             ok=false  operation_scopes 必须为非空数组
scalar_array_conflict     ok=false  operation_scope 与 operation_scopes 冲突
extra_operation_intent    ok=true   output requirement has no operation_intent (dropped)
missing_both              ok=true   operation_scopes undefined
```

补充只读观察：`grep -n REQ_KEYS mvp1/src/output-validator.mjs` 仅 line23；`grep -RIn operation_intent mvp1/src` 仅 `operation-intent.mjs:235` 的旧错误码字符串；文件 SHA-256 见 §0.1。这些是 [RUN]，不是模型行为结论。

## 3. L01–L18 逐项源码对应与一致性

|fixture|预期 status / reason（R2/R3 target）|相关真实源码依据|审计结论|
|---|---|---|---|
|L01|needs / SCOPE_PROJECTION_MISMATCH|`OPERATION_SCOPES:18` 含 unknown；`validateOperationScopesValue:180-189` accept unknown alone；old gate `compareOperationScopes` 比较派生 set|**Type+enum合法**（SRC）；projection mismatch 是 target 的 set 比较，不是当前 code 产的新 reason。预期不需改成 enum invalid|
|L02|needs / SCOPE_PROJECTION_MISMATCH|`output-validator:71-74` includes(other)；RUN scalar_other ok；`OPERATION_SCOPES:18` 含 other|同上：old enum legal，非非法 enum；projection mismatch target|
|L03|needs / SCOPE_PROJECTION_MISMATCH|`output-validator:84-85` 当前抛 "冲突"；`matcher:86-88` INVALID_SHAPE|**当前源码不一致**：目前是 INVALID_SHAPE；target needs 未实现，不能声称通过。安全门禁未放宽|
|L04|invalid / LEGACY_FIELD_TYPE_INVALID|`validateOperationScopesValue:173` !Array.isArray → error；`matcher:86-88` INVALID_SHAPE|当前拒绝；新 reason code 未实现。类别一致、code gap|
|L05a|invalid / LEGACY_FIELD_TYPE_INVALID|`validateOperationScopesValue:173` null not array|一致 invalid；新 code 未实现|
|L05b|invalid / LEGACY_FIELD_ENUM_INVALID|`output-validator:71` string but empty not in enum|一致 invalid；当前 error message 而非 enum code|
|L05c|invalid / LEGACY_FIELD_SHAPE_INVALID|`validateOperationScopesValue:173-174` empty array rejected|一致 invalid；新 shape code 未实现|
|L06|invalid / DUPLICATE_SCOPE_PROJECTION|`validateOperationScopesValue:183-184` duplicate reject；`matcher:86-88` INVALID_SHAPE|一致 invalid；新 code 未实现|
|L07|resolved / RESOLVED|`validateOperationScopesValue:189` canonical order by filter；`output-validator:77-80` success|directly consistent：顺序归一；旧 gate/compare 可接受（若无新 IR），target结果一致|
|L08|resolved / RESOLVED (legacy absent)|`output-validator:91-93` 当前 hard no_reencode 时必须给旧 operation_scopes → 缺 field 当前报错；无 operation_intent|**target 依赖尚未实现的新 IR**；当前 code 不能通过该 fixture。不得改旧 code 或伪造实现|
|L09|invalid / OPERATION_INTENT_MISSING|当前无 operation_intent 字段/无该 reason；legacy present 可被旧 shape接受|**未实现 target**：旧 code不会产 OPERATION_INTENT_MISSING；这是 gap not pass|
|L10|resolved / RESOLVED|array cut validated by `validateOperationScopesValue:172-189`; output-validator:77-80|一致（合法enum/shape/canonical）|
|L11|needs / SCOPE_PROJECTION_MISMATCH|old validator accepts array `["remux"]`; `compareOperationScopes:193-198` set compare possible; no new code|target mismatch rationale consistent with set comparison; new reason code absent|
|L12|needs / SCOPE_PROJECTION_MISMATCH|`output-validator:84-85` strict conflict → INVALID_SHAPE now|**当前源码不一致**（同L03）；target needs 未实现|
|L13|resolved / RESOLVED|`output-validator:71-74` scalar cut accepted, line83 normalized|consistent|
|L14|invalid / LEGACY_FIELD_SHAPE_INVALID|`validateOperationScopesValue:186-188` unknown mixed rejected|consistent invalid; new shape code not implemented|
|L15|needs / SCOPE_PROJECTION_MISMATCH|`validateOperationScopesValue:180,189` other+cut accepted+normalized; target set mismatch|type/enum/shape accepted by old validator; target mismatch rationale consistent; new reason code absent|
|L16|invalid / LEGACY_FIELD_ENUM_INVALID|`validateOperationScopesValue:180-181` / scalar includes fails for bogus|consistent invalid; current generic message not new code|

**审计结论：** L01/L02 的预期**不需要改变**：当前源码直接证明 `unknown`/`other` 属于旧 enum 合法值；将任何包含它们的合法 legacy assertion 与**仅由 IR 派生的 supported scope set** 比较必然不等（IR enum 只有三值），故按 R2/R3 target 是 `needs_clarification / SCOPE_PROJECTION_MISMATCH` 而不是 `LEGACY_FIELD_ENUM_INVALID` 或 INVALID。**未发现 L05b/c/L14/L16 的 target 方向与源码相反：源码确实拒绝 empty string/empty array/unknown-mixed/bogus。** 未改任何 fixture 预期以迎合旧实现；仅补充 R3 audit 说明。R2 现有 L01-L18 fixtures 的全部 expected 仍在 R3 JSON（91 deterministic etc）保留。

## 4. 本轮发现的源码/规格不一致登记（实现 gap）

|id|源码事实|R2/R3 target|严重性/处置|
|---|---|---|---|
|AUD-GAP-01|当前旧路径在 hard no_reencode 缺旧 `operation_scopes` 时直接 error（output-validator 91-93）且没有 operation_intent；`REQ_KEYS` 未用|L08 缺 legacy 但有效 IR -> resolved; L09 legacy present but IR missing -> invalid OPERATION_INTENT_MISSING|实现 gap；Phase2/4 要加新 IR contract；不改变 target；不是本轮可实现|
|AUD-GAP-02|scalar/array 矛盾当前 line84-85 先 shape error → matcher INVALID_SHAPE|L03/L12 needs / SCOPE_PROJECTION_MISMATCH|实现 gap；保持 target fail-closed；不能声称已实现|
|AUD-GAP-03|当前 duplicate/empty/empty-string 等统一 `INVALID_SHAPE` message，无 LEGACY_* 三个 reason 实现|L05b ENUM、L05c SHAPE、L06 DUPLICATE、L14 SHAPE 等新 reason|实现 gap；新 reason code需Phase4|
|AUD-GAP-04|当前 `output-validator:83-88` 会把 legacy scalar 归一进 operation_scopes 并被 old gate/matcher 用于 scopes；无 operation_intent|legacy assertion only；不能 authority；IR缺失无 fallback|当前旧行为与 target原则不同；尚未实现 target，不得把当前旧路径当新合同通过证据|
|AUD-GAP-05|provider strict schema `additionalProperties:false`、无 operation_intent；server-side `validateModelShape` 忽略 requirement extra fields（RUN extra_operation_intent ok并丢弃）|R5 structural stimuli 可测试 fields present；但需要一个 post-parse controlled fixture，不是 provider schema-valid 真实响应|测试分类已标明了 **controlled fixture**；不得伪称真实模型行为|
|AUD-GAP-06|`validateModelShape` `REQ_KEYS` 未实际使用；requirement extra fields ignored|R3 model input contract says only version/mentions/relations etc; future validator must enforce|Phase2 implementation差；当前无法证明新 schema已实现|

**直接源码可证明**：A/B/C/D/E/F/G/H/J as cited；**只由 DOC 声称**：新 IR enum=3、新 reason codes、`operation_intent_resolution`、`OPERATION_INTENT_MISSING` 语义、authority 机制；**当前无法确认**：任何新 path 端到端行为、真实模型输出、R5 fields 在真实模型上的出现率、与远程源码 commit 的版本一致性（HEAD不跟踪 source；远程main只有 README）。**未发现 R2 报告引用源码行号的版本漂移**；R2 与新审计 line numbers 当前一致，源码哈希在本文件 §0.1 给出。

## 5. 审计结论与下一步边界

1. `unknown`/`other` 在旧 `OPERATION_SCOPES` 的 direct runtime array 中，且 validator 实际接受（L01/L02）。这是 **[SRC-D]+[RUN]**；不是只从名字推断。
2. 它们仍然只是 legacy enum，不是 IR mention scope；projection mismatch 结论依据新合同（[DOC]），当前没有 IR 实现可直接验证。
3. 当前源码在多个 legacy behavior 上与 R2/R3 target 不一致（AUD-GAP-01..06）；这是明确的实现前置差距，不是能让旧 fixture 通过的理由。**本轮不修改源码、测试或 DB；不降低安全门禁；不改 target 去迎合旧 validator。**
4. R3 规格候选的状态为 `READY_FOR_INDEPENDENT_REVIEW`，不是 READY_FOR_PHASE1；本审计不是实现验收，也不授权 Phase1。
