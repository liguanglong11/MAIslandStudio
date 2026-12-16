# MAIsland Studio — MVP-2.2 R2-C-01A 语义一致性调查与最小修复方案

生成日期：2026-12-15（Asia/Shanghai）  
**结论：`READY_FOR_IMPLEMENTATION`**（只完成只读调查和方案设计；**未实施任何修改**；需另行授权实施）

机器可读验收记录：[mvp2_2-r2-c01a-semantic-consistency-investigation.json](acceptance/mvp2_2-r2-c01a-semantic-consistency-investigation.json)。

**基线与只读约束：** 当前 HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`，交付前工作区151条、staged 0。独立只读重跑 `pnpm test`：**134/134 PASS，exit 0，808.19ms**；DB digest 仍为 `9b78cf46…`、文件 sha256 `b23b8c3c…`，tools21、evidence89、linked84、verified89、candidate_events41、pending24、integrity ok、FK0。未调用真实模型API，未改源码、Prompt、Schema、测试、DB、Evidence或`.env.local`，未commit/push/reset/clean/checkout/暂存。只新增本文与验收 JSON。

## 1. 当前真实调用链（从用户原始输入到最终候选）

用户原始输入当前只有 `matchNeed({db,provider,query})` 的 `query` 一份；**没有独立保存/派生操作意图的字段或结构**。

1. **HTTP `/match`**：`mvp0/src/app.mjs` 的 `createRequestHandler` 读取表单 `need`，交给 `matchService.match(need)`；表单当前只有自由文本，没有用户显式选择的操作。
2. **输入规范化**：`mvp1/src/matcher.mjs:10-16` `validateNeed(input)` 检查 3–1500 字并 `trim()` 为 `q`。之后 `q` 仅用于 Prompt 文案；没有传给 `groundModelOutput`、checker。
3. **Prompt 构建**：`mvp1/src/prompt.mjs:59-60` 把**原始** `{ query }` 放进 user JSON，把 catalog 一起给模型。`prompt.mjs:46` 要求模型“只从用户显式请求判断、不得从工具名/证据推断”`operation_scope`，并只允许五值之一；rule7 (`:52`) 要求同一 operation 的 evidence。
4. **模型调用/解析**：provider 返回 content → `parseModelJson` 得到对象。
5. **Shape**：`mvp1/src/match-output-schema.mjs:31` 有可选 `operation_scope` 字符串枚举；`mvp1/src/output-validator.mjs:62-66` 检查（若存在）为 string 且在 `OPERATION_SCOPES`（`cut_trim/remux/merge/other/unknown`）内，trim 并保留。`null`/空串/非法值 → `INVALID_SHAPE`（HTTP层422）；**缺失合法**（为普通请求兼容），不会在此检查原始 query。
6. **grounding**：`mvp1/src/matcher.mjs:23-59` `groundModelOutput(db, modelValue)` 签名只有 DB 和模型 JSON。`matcher.mjs:39-42` 把 `modelValue.requirement.operation_scope` 原样传给 `checkHardConstraints`；**没有传入 `query` 或用户意图字段**。
7. **checker**：`mvp1/src/constraint-check.mjs:48-93`。`operationScoped` 规范（当前只有 no_reencode）：
   - 缺 scope → `operation_scope_missing`；非法 → `invalid_operation_scope`；
   - 在 anchors 中 `some` 一条 `verified`、同 `evidence_id`、同 `tool_id` 且 `appliesTo.includes(operationScope)` → **该单一 scope 支持**；
   - 不支持 → `operation_scope_mismatch`/`no_evidence`；无 scope anchor 回退。
   - 该函数没有 `query` 入参，也只有一个 scope 字符串。
8. **最终候选**：`matcher.mjs:45-56` 对 checker 通过的候选**无条件用全部 `evidenceRows`**：`reason = evidenceRows.map(claim).join('；')`、`evidence = evidenceRows.map(...)`。`matcher.mjs:81-95` 只在 clarity=clear 时让 grounded.accepted 进入 `candidates`。`mvp1/src/views.mjs` 只展示 `hard_constraints` 等，不显示 operation_scope（透明度次要问题）。
9. **评测**：`mvp1/eval/run.mjs:54` 调 `checkHardConstraints(q.hard_constraints, c.evidence || [])`，不传 scope context；当前 `needs.json` 的 fixed cases 没有 `不重新编码` hard（0条），所以现有22条质量指标没有暴露这个问题，但新评测集加入此类条目会被误计 violation。
10. **关键事实：** raw `q` 到过 Prompt，但从未到验证层；实际“操作是否被要求”的权威在模型输出的 `requirement.operation_scope` 单值本身。普通请求和当前所有测试都将模糊文本和模型 scope 同时喂给 fake provider，但没有测试「文本固定、模型 scope 改写」的交叉错配。

## 2. 两个 P1 的具体根因（含 P2）

### P1-01 — 有效但错误的 scope 仍可放行

- **代码根因：** `matcher.mjs:40-42` 用的 `operation_scope` 来自模型；`validateModelShape` 只查枚举/类型（`:62-66`）；`constraint-check` 完全没有 raw query 或用户意图参数。它证明的是「scope ↔ anchor」一致，不是「scope ↔ 用户需求」一致。
- **为什么 Prompt 不是修复：** prompt.mjs:46 已有 “derive only from explicit request” 规则，但属于模型行为提示，不是服务端认证。P1-01 的独立探针把 query 保持为裁切，仅让 fake 模型输出 remux + cev2，`matchNeed` 与真实 `/match` 都 ACCEPTED 并显示 LosslessCut（独立审查 REV-01 已记录）。
- **不能混为一谈：** missing/null/空串/非法/unknown/other 以及「scope=cut_trim 但只引 cev2」都正确 REJECT；当模型给出一个**合法但与用户原话不符**的 scope 时恰相反：系统放行。对后者，checker 正常返回 ok，不能靠现有 `operation_scope_mismatch` 修复。
- **最小修复目标：** 在调用 grounding 前，用**未经模型改写的 `q`** 独立派生必要操作集合，再与 model 声明的集合精确比较；派生/验证必须是服务端逻辑。

### P1-02 — 复合操作被压缩为单一 scope

- **代码根因：** `operation_scope` 是 scalar string（schema:31；validator:62-66）；`checkHardConstraints` 只对一个值做 `some` anchor 检查（constraint-check:70-77）。没有字段承载「裁切和合并两者都受 no_reencode」。Prompt 的“hard_constraints 全局适用”只要求模型行为，不等于验证了每个子操作。
- **独立探针确认：** query「先裁切…再合并，整个过程不重新编码」+ `operation_scope=cut_trim`（旧字段）+ 仅 cev6 → ACCEPTED 并 HTTP200 推荐（REV-02）；只有模型主动选 unknown 才拒绝。E2E-17 的 multi-step 用例 hard=[]，所以不是该场景的覆盖。
- **最小修复目标：** 若继续支持复合操作，必须用集合表示（A）；若暂不支持，用 B 将复合请求明确降为 needs_clarification，拒绝单scope放行。不能把“模型应该不知道”当安全门。

### P2-01 — 错误 Evidence 混入最终候选/reason

- `checkHardConstraints` 的 scope 门是存在量词（至少一条匹配）；`groundModelOutput` 却把**所有** evidenceRows 原样生成最终 `evidence` 和 `reason`（matcher:45-56）。
- 独立探针：cut query + scope cut_trim + cev6 + cev2 → ACCEPT，**最终 evidence 包含 cev2，reason 拼接 cev2 的 remux claim**（REV-03）。实际 DeepSeek R2C01-MERGE 的 accepted candidate 也同时包含 cev7(merge)与 cev6(cut)。
- 修复须在 candidate 构造时过滤非匹配 no_reencode anchor，或更严格拒绝整个候选；只在 checker 里加 bool 检查不够，因为后者允许“有正确证据就行”。

### P2-02 — 测试缺口

`mvp1/tests/r2c01-operation-scope.test.mjs` 17条和 `match-output-schema.test.mjs` 1条新增，`I03/CT` 更新都真实有价值，覆盖“scope 与 evidence 错配”。但没有：
- user 文本↔模型 scope 双向错配；
- compound 完整/缺失任一操作；
- mixed 正确+错误 anchor 在最终输出是否净化；
- null/空串（独立探针正确拒绝但没有仓库守护）；
- remux query+cut evidence 的 `matchNeed`/HTTP 全链路neg；
- qwen4 固定集0条 no_reencode（20/20与该新路径无关）；
- `eval/run.mjs` context 没传。

### P2-03 — 评测器 context

`mvp1/eval/run.mjs:54` 的第三个 argument 缺失。当前只有 `needs.json` 的 no_reencode 0条，所以 20/20 和 hard_violations0 不受影响；把此字段加入评测集后会误报。修复 design 必然需要改此处。

## 3. 方案 A/B/C/D 可行性比较

| 方案 | 解决 P1-01 | 解决 P1-02 | 需要改动 | 主要风险 | 结论 |
|---|---|---|---|---|---|
| **A. `operation_scopes` 受控枚举数组** | 否（仅模型声明，仍须 C） | **是**（能表示集合；但仍须校验所有 scope） | Prompt/schema/validator/checker/matcher/tests；可选保留单值归一化兼容 | 模型可漏次要scope→需 raw gate；schema break | **推荐作为表示层**，与 C1+D 一起 |
| **B. 保留单值，多操作一律拒绝** | 否（仍要 C 判断是否多操作/错 scope） | **是**（拒绝复合），但不支持复合 | 与 C1 相同；schema可不变 | 复合请求被大量澄清；没有各 scope Evidence 能力；未来还要重做数组 | 可作最小安全止损，但不推荐长期 |
| **C. 服务端独立验证 raw query** | **是**（必须） | 部分：只有在 C 能识别复合时才可拒绝/比集合 | 新增小型纯函数 + matcher 调用；无 DB/依赖改动 | 文字同义/否定/条件复杂；纯规则会过澄清；C2 二次模型不稳、C3 新NLP太重 | **C1（受控词表）必做**，但只做查询档位/完整性，不做 Evidence proof |
| **D. 最终 Evidence 最小化** | 否 | 否 | matcher 候选构造少量代码 | 需确定非anchor证据/严格拒绝或过滤的边界 | **推荐，作为第三层**；修 P2-01 |

**不推荐的组合：** A only（仍“自证” scope）、B only（不解决 P1-01 且牺牲复合）、C only（不修复合和混引用）、D only（不修任何 operation 判断）。

## 4. 推荐的最小修复方案：A + C1 + D

**推荐不是新增复杂架构：** 一个约100–160行的纯函数模块，扩展一个可选字段和一个现有函数签名；不增模型调用、不增外部依赖、不改DB/Evidence/Provider。仍使用现有 `matchNeed → output-validator → groundModelOutput → checkHardConstraints`，只是在中间/末端加四层明确职责。

### 4.1 表示与 Schema

- 保留 `OPERATION_SCOPES = ['cut_trim','remux','merge','other','unknown']`；新增 **`requirement.operation_scopes: string[]`**。
- 仅当 `hard_constraints` 含 canonical `不重新编码` 时**要求**它；其它请求可省略（不影响普通请求）。
- 每个元素必须属于同一 enum；推荐 minItems=1、maxItems=5；`unknown` 只能单独表示“不确定”，不得和具体操作混用；`other` 获准但在当前无 anchor，不能通过证据门。
- **向后兼容**：若模型仍发送旧 scalar `operation_scope` 且没有新数组，服务端把 singleton 归一为 `[value]`（是单操作查询的 legacy 读入路径，不是双权威）；若两者同时出现且不一致→INVALID_SHAPE。Prompt 今后只教新数组；不要保留“仅有旧值就能猜成正确”的默认。
- 推荐加 **conditional validator**：hard 含 `不重新编码` 而 `operation_scopes` 缺失/空 → INVALID_SHAPE（422）。`null`、非数组、非法枚举、重复冲突同样拒绝。`unknown` 是合法值，后面进入 clarification 路径，不是 shape 错误。
- **是否需要 Schema 变更？** 是，仅此新增/替代 output requirement 字段；**不需要 DB schema/migration**。

### 4.2 服务端 raw-query 校验（C1）

新纯模块（建议 `mvp1/src/operation-intent.mjs`；不改 evidence checks 的命题）：
```
deriveOperationIntent(rawQuery)
 -> { kind: 'known', scopes: ['cut_trim','merge'], cueHits: [...] }
  | { kind: 'ambiguous', reasonCode: '...' }
```
- 输入必须是 `validateNeed` 返回的****原始** `q`（trim后），不能是模型生成的 `requirement.task`/`desired_outcome`，也不能只信 `operation_scope(s)`；
- `NFKC + lowercase` 后按一个**封闭的、与 OPERATION_SCOPES 关联的明确动作词表**匹配：`cut_trim` 的 cut/trim/split/裁剪/剪掉/修剪/截取等，remux 的换封装/换容器/直接流复制/remux 等，merge 的合并/拼接/concat/merge 等。只接受清晰正向的动词短语；英文须词边界。
- 明确连接（`并/同时/再/然后`）多个不同scope → 返回完整集合；范围=**所有受这次 `不重新编码` 约束的操作**，不是所有出现的动词；
- 任何 negation/possible/conditional/析取（例如“不要裁切，只换封装”“裁切或者合并都行”）、没有可识别操作、或任何不能确定完整性的表达 → **`ambiguous` → `needs_clarification`**，不能按模型字段补全；
- **不利用关键词判断 Evidence 充分性**；它只产生“模型声明的操作集合是否完整且与用户话一致”的布尔前提。是否能推荐仍由 later anchor checker决定。
- 该 gate 只在 hard 不重新编码时触发（即当前 R2C-01 适用范围），因此不改变其他规则、不触发旧 `E2E-17`（hard=[]）。

### 4.3 四层门与复合操作策略

1. **L1 shape/validator**：array + enum + conditional-required；null/非法 → 422。
2. **L2 raw operation-intent gate**（`matchNeed` after shape，before `groundModelOutput`）：
   - `kind=ambiguous` 或 derived set 与 model 声明的 set **不完全相等**（多、少、错）→ 把结果转为 `clarity='needs_clarification'`、有具体 `clarifying_question`、`candidates=[]`；**不在这一步调用/归因 checker 的硬约束拒绝**（它既不是“用户需求不明确”时的证据不足，也不是已确认的模型错误scope被当作证据失败）。
   - 用现有 `clarity/clarifying_question` 字段即可，不必新增 UI API；问题明确列出候选 scope，请用户确认整套操作。
3. **L3 checkHardConstraints**（仅 L2 `known` 且 set 相等时）：
   - `checkHardConstraints(constraints,evidenceRows,{operation_scopes:[...]})`；
   - **∀ scope∈operation_scopes**：至少一条 `verified` 且同 tool/evidence id 且 `appliesTo.includes(scope)` 的 anchor；不再只看“some”。
   - 缺某一 scope 的支持 → 现有 `hard_constraint_unverified` 拒该候选（不询问用户；用户需求明确，问题在证据）。缺字段/null/非法不走此层。
4. **L4 final evidence minimization**：
   - 只有当 L3 通过后，才能构造 accepted。对 `no_reencode` 的所有 anchor（cev2/cev6/cev7）按 `appliesTo∩requiredScopes` 允许；**删除** `evidenceRows` 中任何不合规 no_reencode anchor（如 cut 请求的 cev2）。
   - `reason` 与 `evidence` 必须由**过滤后的 rows** 统一生成；不能先 join 全部再决定隐藏。`uncertainty` 也提醒不要refer to removed claim（模型文字也需按此检查/重试；至少不可引用 dropped evidence）。
   - 没有 anchor 的普通/条件说明 evidence（如 cev8 limitation）不受本 filter 删除；本 filter只处理带 `appliesTo` 且不适用的 anchor。非anchor的 general relevance仍是现有 prompt规则，不在本项机器范围。
   - 推荐采用过滤而非整候选拒绝：正确 anchor 仍证明该候选；禁止错误 Evidence 进入可见输出。若产品希望更严，可在同一 L3 改为 “存在任何 off-scope anchor ⇒ reject”，但这需改变该测试期望，必须选择并文档化，不能同时两种。
5. **复合操作**：不把 `operation_scopes` 拆成多次 model 选择；set比较精准。用户明确要求多操作→需全部 scope 各有证据；只识别一个/额外/把 `不重新编码` 仅用于某一步 → needs_clarification，不能默认接受一个。

### 4.4 是否需要服务端原始需求校验？

**是，且必须。** 只对 `operation_scope(s)` 做 enum/自身 anchor 检查（当前实现）不能区分 P1-01 的两类情况。C1 是最小、无模型、可测试的独立校验；不是全 NLP 语义证明。它的**已知限制**是字面词表未覆盖新同义/复杂措辞时只会要求澄清，不会假装通过。这比继续“模型说自己对”安全；上线前需用真实请求采样量化澄清率。

## 5. 10 个必须场景的测试设计

下文“L1”=`validateModelShape`；“L2”=新增 raw operation-intent gate；“L3”=`checkHardConstraints` 的 ∀scope anchor；“L4”=groundModelOutput 的最终 evidence/reason 过滤。全部用 fake provider + 当前只读 DB；HTTP场景走真实 `createRequestHandler`，不调API、不写DB。完整JSON见 `.test_design`。

| # | 输入 / fake 模型 | 预期 | 拦截层 | 问用户? | 进入hard拒绝? |
|---|---|---|---|---|---|
| 1 | 用户明确“裁切不重新编码”；模型 `operation_scopes:["remux"]` + cev2 | 无候选，`needs_clarification`，问题确认裁切 | L2：raw派生 `{cut_trim}` ≠ remux | 是 | 否（这是scope语义不一致，不是欠证据） |
| 2 | 用户明确 remux；模型 `["cut_trim"]` + cev6 | 无候选，clarify | L2 | 是 | 否 |
| 3 | 用户明确“裁切+合并不重新编码”；模型只 `["cut_trim"]` + cev6 | 无候选，clarify，指出缺 merge | L2 raw集合完整性 | 是 | 否 |
| 4 | 同上；模型只 `["merge"]` + cev7 | 无候选，clarify 缺 cut_trim | L2 | 是 | 否 |
| 5 | 同上；模型 `["cut_trim","merge"]` + cev6+cev7 | gate通过→L3每个scope都有anchor→ACCEPTED，仅两条evidence；若缺一条→L3硬拒、无候选 | L2通过，L3 ∀scope | 否 | 缺一条有 |
| 6 | 用户“裁切或者合并都行/不重新编码处理这个视频”等不明确 | 无候选，`needs_clarification`，让用户选 | L2 ambiguous | 是 | 否 |
| 7 | 用户“不重新编码处理这个视频”无具体操作；模型 unknown | 无候选，clarify 问是哪一种操作 | L2 ambiguous/unknown | 是 | 否 |
| 8 | cut query；模型 scope cut_trim；引 cev6+cev2 | 正确+错误混合：L4 删除 cev2及其claim；最终evidence只 cev6、reason只cev6；候选保留 | L3通过后，L4过滤 | 否 | 否（正确证据足够；错误引用净化） |
| 9 | cut query；模型 scope cut_trim；只引 cev6 | ACCEPTED；evidence/reason只cev6（原正确主路径保留） | L2→L3→L4 | 否 | 否 |
| 10 | 缺失 / null / 非法 / 空数组 | 缺失/空/类型/null/非法→L1 shape失败，HTTP422、无候选；`unknown`合法=clarify；other无anchor=L3 fail；duplicate/unknown混合校验边界 | L1；unknown→L2；other→L3 | 缺失/非法不问（模型契约/输出不符）；unknown 问 | 不符合 shape 不进入；other/无anchor 是 L3 |
| 加测 | remux query + cut evidence 的 `matchNeed`+HTTP 负向；重複 scope；eval-runner context | 全链路拒绝 / 正确规范 / 不再误计 | 各层 | — | — |

**测试断言的业务语义（不是只看代码路径）：**
- 1-4 必须断言 HTTP页面无推荐、`clarity=needs_clarification`，并断言**不接受错误 scope**；同时记录这是 L2，而不是把它误称为 L3“证据不足”。
- 5 的 accept 必须验证 **两个 scope 各自**有anchor，不能因 cev6 存在就放过缺 merge 的候选。
- 8 要检查返回对象的 `evidence`（不是只看 checker bool）和 HTML中不得出现被删 cev2 的 claim/quote。
- 10 要断言 422 与无候选；unknown → 200 无候选 + clarification。
- 以上需保留原17条 + CT07/08 + 其他16约束/17词表的不变断言。

## 6. 修改文件清单与预估范围（仅设计，未改）

| 文件 | 类型 / 预估 | 目的 |
|---|---|---|
| `mvp1/src/operation-intent.mjs` | 新，约100–160行 | C1：raw query规则词表、`known`/`ambiguous`、规范集合比较；纯函数无IO |
| `mvp1/src/prompt.mjs` | 改，约20–40行 | 输出shape改/加 `operation_scopes`；必须列全部受no_reencode约束的操作；array语义；旧值不要教 |
| `mvp1/src/match-output-schema.mjs` | 改，约10–20行 | `operation_scopes` 数组/枚举；strict schema |
| `mvp1/src/output-validator.mjs` | 改，约20–40行 | 数组校验；no_reencode条件必填；null/非法；可选legacy单值归一 |
| `mvp1/src/constraint-check.mjs` | 改，约20–40行 | context变 `operation_scopes[]`；∀scope anchor；保留其它spec |
| `mvp1/src/matcher.mjs` | 改，约30–60行 | L2调用、L2失败改clarity/candidates；context传入；L4 evidence筛选及reason改为过滤后 |
| `mvp1/src/views.mjs` | 改（可选），约5行 | 显示操作范围，审计可见（不参与安全） |
| `mvp1/eval/run.mjs` | 改，约5–10行 | 把 result 的operation_scopes作为context传给check,避免future no_reencode误报 |
| `mvp1/tests/i03-hard-constraints.test.mjs` | 改，约5处 | 5处 `operation_scope` fixture改/补array |
| `mvp1/tests/match-output-schema.test.mjs` | 改，约7处 | enum测试改array，null/empty/mixed/unknown |
| `mvp1/tests/r2c01-operation-scope.test.mjs` | 改，约37处/17条 | 原覆盖迁到array；保留正负矩阵 |
| `mvp1/tests/r2c01a-semantic-consistency.test.mjs` | 新，约250–400行/20–30 cases | 10个场景+HTTP/穷举/混合/缺字段；fake provider |
| DB / evidence / migration | **不改** | 无新表/列/证据；anchors和verified不变 |

调整总量估计：核心代码新增/修改约200–350行，测试新增/修改约300–500行；具体行数在实施前可再压到最小，**不引入新依赖/新服务/新模型API调用**。

## 7. 向后兼容性与回归风险

**兼容性**
- 17 canonical、旧13词汇、四个I03 anchor及 no_reencode anchor appliesTo（cev2 remux/cev6 cut/cev7 merge）**全部不变**，也不新增 canonical。
- 无 no_reencode 的普通请求继续不带 scope；`operation_scopes`可选，旧 `operation_scope` 可仅做单值兼容读入，当前已 valid 的 cut/remux/merge 正例继续有效。
- schema field是扩展/替代输出字段，不是DB schema；无迁移/无Provider配置改动、无额外模型调用。
- 旧测试：r2c01等需把fixture从scalar改 array；当前历史 E2E JSON是不变audit record，**不要把历史artifact改写成新结果**，实施后应当新的单独E2E运行。`eval/needs.json`不应改；只改 runner。

**风险与控制**
- C1 词表覆盖不全 → 过度澄清（安全方向）而非假接受；需要predefined fixture/真实样本评估澄清率。不得为了降clarify率而把不确定判为某个valid scope。
- 否定/条件/多步中”不重新编码只适用于一个子步骤“：严格要求 raw cue 集合与 model `.operation_scopes` 精确相等；无法确认就 clarify。后续若产品要支持分步骤约束，另设计，不在本最小改。
- **模型完全漏掉 `不重新编码` hard token**: 本方案只激活在hard存在时，不能修这个上游抽取错误；若把它也做，要另加 raw constraint detector，不在本次目标。必须以残余风险登记，不能宣称已解决。
- 新 `operation_scopes`的响应字段会让旧消费者忽略（非严格 UI），但测试/文档需同步；同时旧 `operation_scope` 的scope回退必须不存在默认值，避免绕过。
- L4 filter改变原本已显示的额外 Evidence/reason；需 snapshot回归与 UI test；不能只改checker bool。
- 新增的 uncertainty/clarify 路径可能影响原来“有候选”的请求；用现有CT/固定质量集无no_reencode部分做回归，再新增no_reencode样例；真实模型回归需另行授权，不在本次调查调用。

## 8. 对 R2-C-01 原有功能的保护

实施后必须保留并逐项验证（不放宽）：
1. 17 canonical词表/旧13词面语义/其他16项支持集合逐项相同；Excalidraw多人协作等anchor不变。
2. 现有 no_reencode anchor三绑定不变：cev2→remux、cev6→cut_trim、cev7→merge；其他 anchor无appliesTo。
3. 单操作 cut/remux/merge 正常通过（array singleton/legacy scalar）；`cut+cev2`、`remux+cev6`、`merge+cev6` 仍拒绝；unverified/wrong-tool、keyword-only、lossless-only仍拒绝。
4. missing/null/空/非法 scope 的fail closed不放松；不能以“新数组”引入旧`operation_scope`默认兜底。
5. 原 tests 134 全过（更新fixture后）；I03 16、schema enum、真实HTTP fixture全部保留；新增 tests 覆盖10场景。
6. no_reencode之外其它约束不读取scope，也不新增隐式默认/keyword证据。
7. 无DB变更：tools21/evidence89等，DB digest与integrity保持；无需Evidence变动或新增数据源。

## 9. 最终结论

**READY_FOR_IMPLEMENTATION** — 根因和最小组合已经明确：
- **A**：把单值升级为 `operation_scopes` 受控枚举数组（解决复合表示）；
- **C1**：服务端用受控原始查询operation-intent gate，显式比对raw query和model集合，模糊/否定/析取/未知一律澄清（解决 P1-01）；
- **D**：最终 candidate 的 evidence/reason 过滤掉不匹配的 no_reencode anchor（解决 P2-01）；
- **B** 仅在严禁schema变更时作为安全止损（拒绝复合），不是推荐终局。

这些可以通过 Prompt/Schema/Validator/Matcher/checker 的现有边界完成，**不需要新数据库、Evidence、Provider、模型调用或新的NLP服务**。R2-C-01 原有功能保护与测试矩阵见上。**本次只读，不实施；等待 Human 审批。**

**剩余明确风险（需Human接受后再实施）：** C1是保守受控词表，不是全自然语言语义证明；未识别措辞→澄清率升高。不解决模型完全漏掉不重新编码hard token，也不解决“步骤特定no_reencode”的复杂条件。模型真实响应需在另行授权的回归中验证。
