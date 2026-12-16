# MAIsland Studio — MVP-2.2 R2-C-01 独立只读审查报告

生成日期：2026-12-15（Asia/Shanghai）  
**审查结论：`PASS_WITH_RESIDUAL_RISK`** — 核心的 operation-scoped 门在“模型按用户明确请求正确提供 operation_scope”的约定下成立；但服务端不能独立证明模型 scope 与用户原话一致，复合操作也存在可复现的误放行路径。**没有发现 P0 级确定性代码旁路；有 2 个 P1 语义/覆盖残余风险，建议接受 R2-C-01，但不可把它表述为无条件端到端语义保证。**

机器可读结论：[mvp2_2-r2-c01-independent-review.json](acceptance/mvp2_2-r2-c01-independent-review.json)。

**审查范围：** 只读审查。未修改源码、Prompt、Schema、测试或数据库；未新增或修改 Evidence；未读/输出 API Key；未调用任何真实模型 API；未 commit/push/reset/clean/checkout/切分支。只写了两份审查交付物（本报告与验收 JSON）。

## 0. 审查方法、独立性和基线

- 不以实施报告 PASS 为前提：重新读了实施报告、实施验收 JSON、当前 `constraint-definitions.mjs`、`constraint-check.mjs`、Prompt/Schema/Validator/Matcher/`groundModelOutput`、数据库记录、旧/新测试和视图代码；重新跑了测试并用临时 in-process fake provider/HTTP 探针验证替代模型输出。
- **独立重跑（实际当前代码）：** `pnpm test` → **134/134 PASS**（fail 0，exit 0，756.191708ms）；`node --test mvp1/tests/i03-hard-constraints.test.mjs` → **16/16 PASS**（fail 0，exit 0）。日志：`/tmp/maisland-r2c01review-pnpm-test.log`、`/tmp/maisland-r2c01review-i03.log`。
- **当时 Git：** HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`。审查开始前工作区条目 **149**、staged **0**、原有 4 个 tracked 修改（`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json`）保留。加上本次 2 个审查交付物后为 **151**。
- **当时 DB：** tools21，evidence89，tool-linked84，verified89，candidate_events41，pending24，catalog 21 tools/84 evidence；digest `9b78cf46a552df1fb3d79e81571afc13175fbdbe48912cc59e56681359874b56`；文件 sha256 `b23b8c3c1210c87a17cba53cb5432845b94092207da11df3a40666fbe080beef`；`integrity_check=ok`、FK0。独立运行测试/探针后上述 DB digest 仍未变。
- **证据核验：** 重新从 `https://losslesscut.app/docs/features`、`https://losslesscut.app/docs/troubleshooting` 取得 HTTP200；3 条新 Evidence 的 quote 按省略号拆段逐段 token 序列均能在当前官方 HTML 找到（6：4/4；7：3/3；8：2/2）。没有用实施报告的“已核验”字样代替原文检查。
- **模型调用限制：** 本次 **0 次真实模型 API 调用**。6 条 DeepSeek HTTP 回归和 qwen4-max 22 条质量集只能检验保存下来的产物与当前代码一致性；我将 6 条 DeepSeek 输出用当前 `validateModelShape`+`groundModelOutput` 离线重放，6 条结论一致。它们不等同于本次重新发起的模型调用。

## 1. 审查结论

### 1.1 已确认的正确部分

1. `operation_scope` 的机械传递链是完整的：Prompt 要求 → strict schema 枚举 → `validateModelShape` 校验/保留 → `groundModelOutput` 作为第三参数传入 `checkHardConstraints` → 全部候选都过 `checkHardConstraints` 后才进入 accepted → HTTP/HTML 使用同一 `matchNeed`。没有发现生产 matcher 中存在不经过 validator 或 checker 的旁路。
2. 在 scope 正确的前提下，**旧 P0 关闭**：
   - query 裁切 + `operation_scope=cut_trim` + 只引 `cev-cb072760-2`（remux 证据）→ REJECTED；
   - query 裁切 + `operation_scope=cut_trim` + `cev-cb072760-6` → ACCEPTED；
   - remux + `cev-cb072760-2` → ACCEPTED；remux + `cev-cb072760-6` → REJECTED；
   - merge + `cev-cb072760-7` → ACCEPTED。
3. missing scope（不传）、null、空字符串、非法枚举、unknown、other 在独立探针中确实都不放行；null/空字符串/非法字符串走 INVALID_SHAPE→HTTP422，missing/unknown/other 走 checker 的 no_reencode 失败→无候选。
4. anchor 的 tool/verified/Evidence-ID 绑定真实生效：unverified 或 tool_id 不符的 evidence 不能通过；关键词文本/仅 `losslessly` 不能替代 anchor；其他工具不会继承 LosslessCut 的 Evidence。
5. 17 个 canonical 词表、其它 16 项约束的 before/after 支持集合逐项相同；Excalidraw 多人协作 anchor、其它 I03 anchor 未变；没有新增关键词 fallback。

### 1.2 但“PASS”只能有条件成立

**`PASS_WITH_RESIDUAL_RISK`，而不是无条件 PASS。** 核心 gate 只验证“Evidence 是否与模型声称的 scope 一致”，**不验证“模型声称的 scope 是否等于用户自然语言实际请求”**。我用 fake provider 令裁切 query 得到 `operation_scope=remux` + `cev-cb072760-2`，结果被 accepted 并在 `/match` HTTP 页面显示 LosslessCut 推荐。反向（remux query + 模型 output cut_trim + cev6）也相同。这是任务 B 明确区分的“错误识别为另一个有效 scope 后放行”，不是 missing scope 的“正确拒绝”。它需要上游模型误分类才能触发，属于已声明的语义残余风险，不是 checker 在 scope 正确时的确定性旁路。

**另一个更结构性的缺口（P1）**：用户一整个请求同时要求裁切和合并且全过程不重新编码时，当前只有一个 `operation_scope`，没有“多操作必须 unknown/澄清”的 prompt/schema/checker 规则。独立探针 `COMPOUND_CUT_MERGE_SINGLE_SCOPE`（query 明确裁切+合并，模型 `operation_scope=cut_trim`，只引 `cev6`）被 ACCEPTED，HTTP200 并推荐 LosslessCut；同一复合 query 只有模型主动填 `unknown` 才会 REJECTED。实施报告只证明了 unknown 会拒绝，不能证明模型不会把复合操作压成其中一个有效值。

## 2. 实际代码调用链

真实运行时唯一的匹配入口是 `matchNeed()`（`mvp1/src/matcher.mjs`）：

1. **Prompt 生成** — `prompt.mjs:20-60` `buildMatchMessages(query,catalog)`：给模型的 system prompt 在 `hard_constraints` 后列出 `requirement.operation_scope` 五种枚举，并新增 R2-C-01 规则（`prompt.mjs:46`：只在 hard `不重新编码` 时必需；只能从 user explicit request 判断；不得从 tool/evidence 猜；missing/unknown 不满足；非 no_reencode 省略；rule7 line52：cited evidence 必须支持相同 operation_scope）。
2. **模型输出** — 模型须返回 JSON；provider 的 qwen structured schema 在 `match-output-schema.mjs:31` 有 optional `operation_scope` 字符串枚举。
3. **parse/validate** — `matchNeed` `matcher.mjs:74-80` → `parseModelJson` → `validateModelShape`（`output-validator.mjs:1-130`）。若 field 存在则必须是 string 且 `OPERATION_SCOPES.includes(trim())`，否则 errors→`ModelOutputError(INVALID_SHAPE)`（HTTP 层 422）；合法时保留到 `value.requirement.operation_scope`（`output-validator.mjs:62-66`）。`operation_scope` 缺失不在这里报 shape 错（为了别的请求兼容）；对 no_reencode 由 checker fail closed。
4. **grounding** — `matchNeed` `matcher.mjs:81` → `groundModelOutput(db,value)`。
   - 逐 candidate 从 DB 取 `evidence_ids`，检查 unknown evidence、wrong tool、unverified；只有通过基本证据检查的 candidate 才调用 checker `matcher.mjs:40-42`。
   - 第三参数为 `{ operation_scope: modelValue.requirement.operation_scope }`；没有默认、没有覆盖、没有从 task 猜。
5. **checker** — `constraint-check.mjs:48-93`：
   - 对每个 hard constraint 归一 spec；
   - `operationScoped = spec.evidenceIds.some(anchor => Array.isArray(anchor.appliesTo))`；
   - scoped 分支先检查 scope 存在（缺失→`operation_scope_missing`）→枚举（非法→`invalid_operation_scope`）→找 `verified` 且 `evidence_id`/`tool_id` 匹配的 anchor，且 `anchor.appliesTo.includes(operationScope)`；
   - 有同 spec 的已认证 anchor但 scope 不对→`operation_scope_mismatch`，连 anchor 都没有→`no_evidence`；不会回退到无 scope anchor；
   - 其它非 scoped spec 仍走旧 anchored/terms 分支。
6. **最终候选** — `matcher.mjs:45-57` 只把 checker 返回 ok 的 candidate 放入 accepted；`matchNeed` 在 clarity=clear 时只用 `grounded.accepted` 返回 `candidates`；HTTP handler/`views.mjs` 只渲染 `result.candidates`。故正确 scope 下经 checker 的错误候选不会显示。

**注意两个与“完整链”有关的负事实：**
- `matcher.mjs:39-42` 的 scope 是**模型字段原值**，没有与 `query`/`requirement.task` 做第二个独立核对（REV-01）。
- `groundModelOutput` `matcher.mjs:45-56` 在通过门后，把 `evidenceRows` **全部**保留进候选的 `evidence` 和拼接的 `reason`；它不过滤非 matching operation 的额外 citation（REV-03）。

## 3. operation_scope 传递完整性

| 层 | 实际行为 | 结论 |
|---|---|---|
| Prompt | MUST for hard 不重新编码；enum 5 值；不得从 tool/evidence 推断；missing/unknown 不满足；rule7 同 operation evidence | ✅ 对单操作、模型服从说明时完整 |
| JSON Schema | `operation_scope:{type:string,enum:[...OPERATION_SCOPES]}`；optional（保留旧请求）；strict additionalProperties | ✅ 枚举与单一来源一致 |
| Validator | 若存在必须 string 且 trim 后在 enum；合法值 trim 后保留；null→error | ✅ 真正拒绝非法类型/值 |
| groundModelOutput | `{operation_scope: modelValue.requirement.operation_scope}` 原样传入；不 default/不 override | ✅ 传递完整 |
| checkHardConstraints | 使用该 scope；scoped branch 的 missing/invalid/scope mismatch 都不通过；verified+tool+evidence+appliesTo 联合 | ✅ 代码使用真实生效 |
| 最终候选 | accepted 必经 checker；clarity=clear 才能显示；HTTP 用同一 matchNeed | ✅ 无直接旁路 |

**完整性限制：** 该链证明的是“模型声称的scope ↔ Evidence anchor”的一致性，不是“用户原话 ↔ 模型scope”的一致性；因此“完整”不能等同于“语义正确”。scope 的值可选也不自动 fail closed（missing 仍由 checker 拒绝）。相关探针见第4节。

## 4. fail-closed 独立探针结果

方法：`/tmp/maisland-r2c01review-probes.mjs` 用真实只读 DB + fakeProvider（不调用外部模型），通过 `matchNeed` 对 payload → validator → grounding → checker 的全链路；另用 `/tmp/maisland-r2c01review-http-probes.mjs` 建临时 localhost `createRequestHandler` 做 `/match` HTTP 探针。结果原始文件在 `/tmp/maisland-r2c01review-probes.json`、`/tmp/maisland-r2c01review-http-probes.json`，完整内容也嵌入验收 JSON。

### 4.1 正确拒绝的情况（fail closed）

| 输入 | 观察 | 结论 |
|---|---|---|
| cut query + scope `cut_trim` + 仅 cev2 | REJECTED | 旧 P0 修复路径 |
| remux query + scope `remux` + 仅 cev6 | REJECTED | 反向也不跨用 |
| cut query + 无 scope + cev6 | REJECTED；HTTP200 无候选 | 缺 scope |
| scope null | validator INVALID_SHAPE；HTTP422 | null |
| scope `''` | validator INVALID_SHAPE；HTTP422 | 空串 |
| scope `transcode` | validator INVALID_SHAPE；HTTP422 | 非法枚举 |
| scope `unknown`（with 任何 anchor） | REJECTED | unknown |
| scope `other` | REJECTED | other |
| unverified / wrong-tool evidence | REJECTED | 归属/verified 校验 |
| keyword-only / losslessly-only | REJECTED | 无 term fallback |
| 复合 query + scope unknown | REJECTED | 模型主动标 unknown 时安全 |

### 4.2 **错误放行**（必须和 4.1 分开）

| 独立探针 | 实际 | 评估 |
|---|---|---|
| 用户说裁切，模型 output scope `remux` + cev2（`MISMATCH_CUT_QUERY_MODEL_REMUX`） | **ACCEPTED LosslessCut**；HTTP200 显示推荐 | 模型误分类时，remux evidence 被用于裁切请求；系统看不到用户原话的语义 |
| 用户说 remux，模型 output scope `cut_trim` + cev6（`MISMATCH_REMUX_QUERY_MODEL_CUT`） | **ACCEPTED**；HTTP200 显示推荐 | 同上反向 |
| 用户要求“裁切并合并，全过程不重新编码”，模型 scope `cut_trim` + cev6（`COMPOUND_CUT_MERGE_SINGLE_SCOPE`） | **ACCEPTED**；HTTP200 推荐 | merge 部分的 no_reencode 未被证明；单枚举表示不足 |
| cut + scope cut_trim + evidence `[cev2,cev6]`（`MIXED_GOOD_CUT_PLUS_REMUX_EVIDENCE`） | **ACCEPTED**，且两 Evidence 都在最终候选/页面 | 不是 false positive（有 cev6），但“最终只能使用 match 证据”未实现 |
| hard=`只换封装`(remux alias) + scope `cut_trim` + cev6 | **ACCEPTED** | alias 的操作语义与 scope 矛盾也不拒绝 |
| merge query + scope cut_trim + cev6 | **ACCEPTED** | 模型把合并错标为裁切 |

**结论：** 缺失/非法/unknown/结构上错误的 scope 的 fail-closed 成立；**“有效但错误”的 scope 不能 fail closed**；复合操作可将其中一个操作当 scope 并放行。不能把这两类混为一谈。

## 5. Evidence 与 anchor 绑定审查

### 5.1 官方原文重新核验

- `cev-cb072760-6`（[Features](https://losslesscut.app/docs/features)）：4/4 quote 段 found。官方明确 “cuts ... without re-encoding”、格式/codec 条件、lossless cut 只能从 keyframe 开始并可能早数秒。claim 没有超出原文。
- `cev-cb072760-7`（同一 Features）：3/3 found。官方明确 “identical codec parameters”、合并前检查兼容性。claim 准确。
- `cev-cb072760-8`（[Troubleshooting](https://losslesscut.app/docs/troubleshooting)）：2/2 found。Smart Cut 会局部重新编码（切点到下一 keyframe）、不适用于所有文件、任意帧精确剪切需重新编码。quote 以 “It...” 开始，省略句子的先行词，但上下文是 Smart Cut section；claim 未扩大。可视为 P3 文案小瑕疵，不影响正确性。
- 三条均 `tool_id=losslesscut`、`verification_status=verified`、`source_type=official_docs`、`verified_at=2026-12-15T11:20:18.499Z`；无重复 quote，旧 evidence 未改。来源是官方站，非二手。

### 5.2 anchor 实际绑定

`CONSTRAINT_DEFINITIONS` 中 no_reencode 当前 anchors：
- `cev-cb072760-2` → `['remux']`
- `cev-cb072760-6` → `['cut_trim']`
- `cev-cb072760-7` → `['merge']`

独立查 DB：三条均存在、verified、tool_id=losslesscut；其余 `no_account`、`open_format`、`multi_user_collaboration` anchor没有 appliesTo 且仍存在/verified。`toolId` 不一致、unverified、keyword-only 探针均拒绝。**不存在其他工具继承 losslesscut evidence 的情况。**

**门是存在量词**：`constraint-check.mjs:68-77` 只要求 cited `evidenceRows` 中存在至少一条匹配 anchor；它不要求整个 `evidenceRows` 集合都匹配、也不把不匹配的 citation 从 accepted 的 `evidence`/`reason` 去掉。因此 `MIXED...` 探针和已存 DeepSeek `R2C01-MERGE` 输出（candidate 同时引 `cev7` 与 `cev6`）都被接受。-> REV-03。

## 6. 其他 16 项 canonical 兼容性

- 17 个 canonical 与顺序逐项相同：`免费,开源,跨平台,macOS,Windows,Linux,Android,iOS,Notebook,Python,SQL,浏览器,本地,无需账号,不重新编码,开放格式,多人协作`。
- 用当前的相同 checker 对 `/tmp/maisland-r2c01-mvp0-before.sqlite`（实现前）与当前 DB 比较：**除不重新编码外 16 项的 tool 支持集合逐项完全一致**；无差异（独立脚本 `/tmp/maisland-r2c01review-compat.json`）。
- 逐项 support set 与上一轮一致：免费17、开源17、跨平台3、macOS7、Windows8、Linux8、Android1、iOS1、Notebook1、Python1、SQL1、浏览器4、本地1、无需账号1、开放格式1、多人协作1。
- Excalidraw 多人协作 anchors 仍为 `ev-excalidraw-01/02`；其他 I03 anchor 未变。`open_format`、`no_account` anchor 亦未改。
- 新 `no_reencode` 支持集：scope cut_trim/remux/merge 各只允许 losslesscut；other/unknown/missing 均0；即 **未把 no_reencode 扩大到其他工具**。
- 未发现新术语 fallback/新模糊匹配。遗留 `legacy 13` 仍 term-based（原设计），但 support sets 相同；这不是本轮新增宽松。
- 旧调用不带 scope 的 no_reencode 现在 fail closed（有意兼容性变化）；其余约束调用无变化。

## 7. 测试质量及缺失用例

### 7.1 已核实（不是只信报告）

- 新文件 `mvp1/tests/r2c01-operation-scope.test.mjs` **17** 条测试，全部出现并 PASS；另有 schema enum **1** 条；总数 **134**（上一轮基线116）。`I03` 16/16 PASS。
- **CT-07/CT-08** 的修订是业务语义修订：使用真实 query “剪掉录屏头尾”，scope=cut_trim、cut evidence cev6；HandBrake/错证拒绝。不是只测空函数。
- 新增 tests 实际覆盖：anchor definitions/verified；remux/cut/merge 正例；cut+remux、remux+cut、cut+merge 负例；missing/invalid/unknown/other；unverified/wrong-tool；keyword-only；other constraint unaffected；schema enum; Prompt wording; matchNeed; catalog；3条真实 `/match` HTTP fixture。有效/有业务价值。
- **3 HTTP fixture 实测：** cut_trim+cev6 200且显示候选；cut_trim+cev2 200无候选、不显示 remux quote；非法scope 422。路径确经实际 `createRequestHandler → matchNeed`，不是 checker-only。
- **DeepSeek 6/6 现有 artifact：** 未重新调用；对保存的 6 个输出用当前 validator+groundModelOutput 离线重放，6 个 accepted candidate 与记录一致。artifact 中 E2E-03/04/09 会正确选择 cut_trim/cev6；E2E-17 是两步任务但 hard=[]（因此它不是复合 no_reencode 的证明）。
- **qwen4-max 22条：** 仅读取已有 artifact（20 scored 20正确，32/32引用，0 violation）；**`needs.json` 里 hard_constraints 含“不重新编码”的条目数为0**，所以这不是对新增 operation_scope 路径的验证。

### 7.2 明确缺失的用例（我没有修改测试）

1. **用户表达 cut ↔ 模型 output remux**（尤其 candidate cev2）的 matchNeed+HTTP 拒绝测试；反向 remux↔cut_trim 也一样。现有测试只覆盖“scope 与 evidence 不一致”，没有“scope 与用户原话不一致”。
2. **复合/多操作**（裁切+合并/多个操作只识一个）测试；现有 `E2E-17` 不是这个，因为它 hard=[]。独立探针显示当前会 ACCEPTED（有 cut evidence）。
3. **多原语 scope 覆盖完整约束**的测试缺失。
4. **null 与空字符串** `operation_scope` 的仓库测试缺失（独立探针证明实际 INVALID_SHAPE/422，但未守护）。
5. **混合 citation**：正确 anchor + 另一 operation 的 anchor 的 accepted 测试缺失；当前实际 ACCEPTED，因此不仅缺测试，也是行为问题（REV-03）。
6. **remux request + cut evidence** 仅在 `checkHardConstraints` 直接测试，无 `matchNeed`/HTTP 负向；虽然同一 checker，端到端未覆盖。
7. 无 qwen4-max 上任何 no_reencode/scope 的实际模型记录；`mvp1/eval/run.mjs:54` 仍不传 context，未来添加固定 no_reencode 条目会误算 hard violation（非生产安全路径）。
8. 没有对 `operation_scope` 在 HTML 页面显示/审计可见性的测试（P3）。

**评价：** 测试数量/主要正常路径/结构错误 fail-closed 是真实且可复现；但支撑“任意模型输出都能被正确处理”的证据不足，尤其本任务特别要求的语义错配和复合操作没有覆盖。

## 8. 数据库和 Git 保护检查

- 独立审查开始：HEAD/branch 如上，149 路径、staged0。**只新增两个 review 文件**，最终151路径/staged0。没有修改或暂存源/测试/DB/Evidence/Prompt（对比本次审查前后的工作区路径增量与源码哈希；测试与探针只读）。
- DB：tools21、evidence89、linked84、verified89、candidate_events41、pending24、catalog tools21/evidence84；`integrity_check=ok`、FK0。DB digest `9b78cf46…` 和 file sha `b23b8c3c…` 在运行 134 项测试及独立探针后未变。独立查 3 条新 evidence 的 source/tool/verified 与旧86条不变；此前实现前 snapshot 的 diff 解释成立（evidence+3，tools只 losslesscut summary/updated_at，其他表不变）。
- 本次 0 次 API 调用、0 次数据库写入、未读/输出 API Key、未改 .env.local；无 commit/push/reset/clean/checkout/切分支。审查仍等待 Human。

## 9. 发现的问题、严重程度

**P0：未发现**（在正确 `operation_scope` 与匹配 anchor 的约定内，未发现确定性错误放行）。

| ID | 严重度 | 问题 | 影响与建议 |
|---|---|---|---|
| REV-01 | **P1** | 模型给出的**有效但错误** operation_scope 不会与用户自然语言请求交叉核验；cut query+scope remux+cev2、remux query+scope cut+cev6 均在 matchNeed 和 HTTP 上 ACCEPTED。alias `只换封装` 配 scope cut_trim 的 cev6 也 ACCEPTED。 | 任务 B 的“错误识别有效scope后放行”不是 fail closed。这是已承认的模型依赖残余；若要求端到端语义保证，应处理/监控。添加错配双向 tests；考虑对矛盾scope澄清/拒答。 |
| REV-02 | **P1** | 复合/多操作全局限定只有一个 scope；query“裁切+合并都不重编码”+scope cut_trim+cev6 ACCEPTED（merge未验证）；只有模型主动 unknown 才拒绝。 | 复合请求的 hard constraint 可被只证明一个operation；Prompt/schema 没有多操作规则。建议“多操作→unknown/澄清”或扩展结构；补 tests。 |
| REV-03 | P2 | 门要求“至少一条匹配anchor”，不要求“全部引用都匹配”：正确+错operation Evidence 一起引用 ACCEPTED，`evidence`/`reason` 返回两者。 | 不独立造成仅错误证据通过，但违反“最终候选只能使用匹配operation Evidence”的审查点，可能误导展示。建议过滤/reject 混合证据。 |
| REV-04 | P2 | 关键边界 tests 缺失：null/空串、用户表达↔模型scope双向错配、复合操作、混合 citation、remux matchNeed negative（仅 checker）。 | 134绿不足以证明语义必需场景。先加 tests（不要现在改）。 |
| REV-05 | P2 | qwen4-max 固定集 0个 no_reencode，20/20不覆盖新行为；eval runner line54 无 operation_scope context。 | 仅DeepSeek 6条真实验证；生产provider未知。后续加小规模固定/回归，并修 eval 调用。 |
| REV-06 | P3 | 产品 HTML requirement面板不显示 operation_scope（matchNeed返回对象里有）。 | 审计可见性弱；可加“操作范围”展示。非安全绕过。 |

**关于“是否阻断接受”：** 这些没有构成“在正确模型 scope 下的 P0 代码旁路”；R2C01 的批准设计本来就把 scope 当模型结构化输出。**因此建议接受为 `PASS_WITH_RESIDUAL_RISK`，不是 FAIL。** 但如果验收标准另外要求“对任意模型误判都必须自动拒绝”，则 REV-01/02 使该条件不成立，需要继续开发——报告中不应宣称已实现该强保证。

## 10. 是否建议接受 R2-C-01

**建议：接受，结论 `PASS_WITH_RESIDUAL_RISK`。** 接受的是“操作范围受控的 Evidence anchor + 模型提供的 operation_scope + missing/invalid fail-closed”这一已批准契约的实现；不是因为实施报告写 PASS。核心修复对原缺陷有效，完整回归、DB/Git保护、其他16约束兼容均经独立核验。

接受后的明确限制：不能对外宣称“系统已独立理解用户操作并保证模型不会误分类”，也不能宣称“复合多操作请求的 no_reencode 已完整覆盖”。建议作为后续独立工作（不是本轮授权范围）处理 REV-01/02/03 及补测试；在此之前保留不确定性与人工复核。

## 11. 后续需要解决的残余风险

1. 模型 scope 误分类或 alias 与 scope 矛盾时，当前门会让 remux Evidence 用于 cut_trim 请求（REV-01）。
2. 复合/多操作请求可被单 scope 压缩并只证明其中一个操作（REV-02）。
3. 最终返回候选可夹带错 operation 的额外 Evidence/reason（REV-03）。
4. null/空scope 等已实现安全但无仓库 test；语义/复合/混合tests缺失（REV-04）。
5. 生产 qwen4-max 的 no_reencode 路径没有当前模型记录；eval runner 不传 context（REV-05）。
6. UI不显示 scope，审计可见性弱（REV-06）。
7. 语义风险是 probabilistic：模型、Prompt、方言、否定、多操作表达都可能改变 scope；只完成单操作英文/中文样例与6条已有DeepSeek artifact，不代表长期稳定。
8. 本次没有重跑完整旧 I03 36条真实模型E2E；仅独立重跑134项自动测试/16项I03并离线重放6条已存 DeepSeek 输出。证据来源可追溯到已保存 artifact，但原始外部API调用本身不能由审核证明。

---

**最终审查状态：`PASS_WITH_RESIDUAL_RISK`。建议接受 R2-C-01，等待 Human 决定；只审查，未修复。**
