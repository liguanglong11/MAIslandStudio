# MAIsland Studio — MVP-2.2 R2-C-01A Independent Review Report

生成日期：2026-12-15（Asia/Shanghai）  
**审查结论：`FAIL`** — 基础 A+C1+D 主路径和原 R2-C-01 功能大体成立，但 C1 的 fail-closed 承诺有两个可复现 P1 缺口：混合未覆盖操作、后置否定/常见析取表达仍会被放行并生成候选。因此**不建议现在进入真实模型回归，也不建议关闭 R2-C-01A**。

机器可读审查记录：[mvp2_2-r2-c01a-independent-review.json](acceptance/mvp2_2-r2-c01a-independent-review.json)。

**审查范围与保护：** 只读独立复审。实际读取实施报告、实施验收、调查/独立审查历史文档及当前源码/测试；没有修改源码、Prompt、Schema、测试、配置或 SQLite；没有调用任何真实模型 API；没有读取/输出 API Key；没有 commit/push/reset/clean/checkout/切分支/暂存。仅新增本报告和审查 JSON。审查前后 DB digest 相同；基线为 HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、branch `main`、157条工作区记录（审查前）、staged 0。审查结束应159条。

## 1. 审查结论

**已证明正确的部分（本地 fixture/代码路径）：**
- R2-C-01A 的 A、C1、D 主流程确实存在：raw `q` → 与声明 scope 集合比较 → 每个 required scope 的 anchor → 过滤最终 evidence/reason。
- 两个原 P1 的典型错配（cut query → 模型 remux；remux query → 模型 cut）现均在 `matchNeed` 后 `needs_clarification`、0 候选；不会再接受。
- 复合 set（`cut_trim+merge`）的完整、缺一项、缺一项证据、额外 scope 等典型情况在本地/mock 路径正确。
- `operation_scopes` 的枚举、非空、去重、unknown 混用、条件必填、legacy scalar 归一化/冲突拒绝、raw gate 均实际存在。 
- 逐 scope checker 是 ∀scope，而不是 ∃scope；最终 evidence/reason 对 no_reencode anchor 的过滤确实生效（cev2 从 cut 候选的最终 evidence/reason 消失）。
- 155/155、I03 16/16、R2C01 17/17、新语义 20/20 均独立重跑通过；16个其他 canonical 支持集和 Excalidraw anchor 未变；历史 E2E-03/04/09 artifact 的只读重放通过。
- DB 未变，Git 未出现写操作。

**为什么仍 FAIL：**
- **R2C01A-IR-01 (P1，阻塞)**：query 中一个已识别操作与一个**词表未覆盖的额外操作**并存时，门只返回已识别 scope。例：`裁切并添加背景音乐，不重新编码。` → 派生 `['cut_trim']`；模型只要相同 scope+cev6，就 `clarity=clear`、候选 LosslessCut、0 rejected。未要求 `背景音乐` 的证据/未澄清，违反批准方案 C1 的“未覆盖操作不得默认映射”。
- **R2C01A-IR-02 (P1，阻塞)**：否定/析取只在特定形态被拦。`裁切不需要，只更换封装，不重新编码。`、`裁切就算了，只换封装，不重新编码。`、`裁切、合并都行，不重新编码。`、`裁切和合并任选其一，不重新编码。` 都派生成已知 scope 集；模型声明同集合并引用两 anchor 后 **ACCEPTED**。批准方案要求“否定/析取→needs_clarification”，未做到。
- 因而可以拒绝“这些都是模型说错不是系统问题”的说法：在这两组探针中，模型给的是与门派生结果一致的输出，**系统自己的 gate 作出了错误判断并放行**；这不是只在 checker 单测里发现的假设。
- 还有 P2 边界/测试/残余风险（详见第5节），不会掩盖上述 P1。

本地fixture通过不等于真实模型行为通过；本次未对 Qwen/DeepSeek 做任何调用。实施报告所述“未知道路的澄清”只在它测试的格式范围内成立，不适用于本报告列出的反例。

## 2. 实际检查的代码路径

1. **原始输入**：`mvp0`/HTTP handler → `matchNeed({db,provider,query})` → `validateNeed` **trim** 成 `q`（`mvp1/src/matcher.mjs:10-16`）。
2. **Shape**：`validateModelShape`（`mvp1/src/output-validator.mjs`）：`operation_scopes` 数组验证；`specsForConstraint(hard_constraints)` 判是否含 no_reencode（含别名）→ 条件必填；旧 `operation_scope` 单值可复制归一；同时出现需一致；空/重复/非法/unknown混合/类型错拒绝。
3. **raw gate**：`matchNeed` `matcher.mjs:89-107`：仅 `clarity==='clear'` 且 hard 经 `specsForConstraint` 命中 no_reencode 才调用 `evaluateOperationIntentGate(q, requirement.operation_scopes)`。门只用 `q`，不读 `task/desired_outcome`；若失败把 `clarity=needs_clarification`、`clarifying_question=gate.question`、`candidates=[]`，`rejected_count=model candidates count`。**没有调用groundModelOutput**。
4. **门内部**：`operation-intent.mjs`：`removeNoReencodePhrases` → `cueHits`（cut_trim/remux/merge封闭词表）→ `UNCOVERED_OPERATION_RE` → `AMBIGUOUS_EXPRESSION_RE` → `hasNegationBeforeCue` → known scopes。随后 `compareOperationScopes(required, declared)` 要求集合相等，否则 clarification。
5. **逐 scope 证据**：`groundModelOutput`（`matcher.mjs:24-66`）取 DB evidence（verified/同tool），`checkHardConstraints(...,{operation_scopes})`（`constraint-check.mjs:49-104`）：每个 s 均须有 verified+same tool+same evidence id+`appliesTo.includes(s)` anchor。`missingScopes` 显式返回；不是“some anchor”。
6. **D 过滤**：`filterEvidenceForOperationScopes` (`constraint-check.mjs:115-124`) 在 checker 通过**之后**、accepted 构造前（`matcher.mjs:51-65`）删除 no_reencode anchor 中 `appliesTo` 与 requiredScopes 无交集的 evidence；`reason`、`evidence` 都从 `finalEvidenceRows`生成。`only candidate construction path` 是这里；全库搜索没有第二条 accepted 构造路径（`groundModelOutput` 仅在 matcher 两个 gate-pass 分支调用）。
7. **返回**：`matchNeed` 输出 `requirement`（含 array）、candidates、insufficient_reason、rejected_count、meta；`views.mjs` 继续只显示 hard_constraints（未显示 operation_scopes）。
8. **eval runner**：`mvp1/eval/run.mjs:54` 已将 `r.requirement.operation_scopes || []` 作为第三 context 传给 checker；没有改动 `needs.json`/`latest-results.json`。
9. **Tests**：`r2c01a-operation-semantics.test.mjs` 20条、旧 R2C01 17、I03 16、schema 8、全量155。代码路径核查不以测试文件为替代。

## 3. 独立测试结果

无模型API、无写入；使用实际只读 `.data/mvp0.sqlite` 与 `fakeProvider`/现有 `matchNeed`。命令与结果：
- `source scripts/env.sh && pnpm test` → **155/155 PASS**，fail0，exit0，714.90ms。
- `node --test mvp1/tests/r2c01a-operation-semantics.test.mjs` → **20/20 PASS**，146.37ms。
- `node --test mvp1/tests/i03-hard-constraints.test.mjs` → **16/16 PASS**，76.85ms。
- `node --test mvp1/tests/r2c01-operation-scope.test.mjs` → **17/17 PASS**，205.75ms。
- `node --test mvp1/tests/match-output-schema.test.mjs` → **8/8 PASS**，66.52ms。
- 独立探针原始结果在 `/tmp/maisland-r2c01a-review-probes.json`；并额外运行了硬约束漏发、普通词“或”误判、三组合缺失全部等手工探针。**这些独立探针没有写数据库/模型API**。
- 未调用真实Qwen/DeepSeek；未重新运行真实固定质量集。早期 qwen20/20是改Prompt前的历史 artifact，不能作为改后分数。E2E只能读旧 artifact replay。

### 3.1 独立正向再次确认（全部通过）
- `cut_trim+remux`（`先裁切头尾再更换封装...`）含 cev6+cev2 → ACCEPTED。
- `remux+merge`（`先更换封装再和另一段合并...`）含 cev2+cev7 → ACCEPTED。
- `cut_trim+remux+merge` 含 cev6+cev2+cev7 → ACCEPTED。
- 上述 combo 缺任一 scope/任意一项证据 → needs_clarification 或 candidate reject（独立6个缺失组合均无候选）。
- `operation_scopes`含正确cut + extra remux → needs_clarification。
- 模型改写 task/desired_outcome 不能绕过 raw gate（`TASK_OVERRIDE_BYPASS` 仍 needs_clarification）。
- old scalar `operation_scope=remux` 对 cut query → needs_clarification，不是接受。
- 对 `cut_trim` 请求只引 cev2 → reject；只引 cev6 → accept。 
- `unknown`、`other` 无 anchor；`null`/空/重复/非法/缺字段 shape reject（既有 tests 与独立验证）。
- D anchor过滤：cut query × `[cev2,cev6]` → final evidence只 cev6、reason不含 cev2 claim/quote；序列化不含 cev2 id。
- schema、older tests、16其它canonical、Excalidraw anchor均未变。

## 4. 关键负向与正向案例

| 案例 | 输入（关键字段） | 预期 | 实际 | 判定 |
|---|---|---|---|---|
| 双向错配 | Q_CUT + model scopes [remux] + cev2 | needs_clarification/no candidate | needs_clarification/no candidate | PASS |
| 反向错配 | Q_REMUX + model scopes [cut_trim] + cev6 | 同上 | 同上 | PASS |
| 复合完整 | Q_COMPOUND + [cut_trim,merge]+cev6+cev7 | ACCEPT | ACCEPT | PASS |
| 复合缺一 | Q_COMPOUND + [cut_trim]+cev6 | needs_clarification/no candidate | 同 | PASS |
| 复合缺证据 | 完整 scopes + only cev6 | reject | candidates[] rejected1 | PASS |
| 额外 scope | Q_CUT + [cut_trim,remux]+cev6+cev2 | needs_clarification | 同 | PASS |
| 额外未覆盖操作 | `裁切并添加背景音乐，不重新编码。` + [cut_trim]+cev6 | needs_clarification | **ACCEPTED** | **FAIL R2C01A-IR-01** |
| 后置否定 | `裁切不需要，只更换封装，不重新编码。` + [cut_trim,remux]+cev2+cev6 | needs_clarification | **ACCEPTED** | **FAIL R2C01A-IR-02** |
| 析取同义 | `裁切、合并都行，不重新编码。` + 两 scopes+anchor | needs_clarification | **ACCEPTED** | **FAIL R2C01A-IR-02** |
| 析取同义2 | `裁切和合并任选其一，不重新编码。` + 两 scopes+anchor | needs_clarification | **ACCEPTED** | **FAIL R2C01A-IR-02** |
| 非anchor通用证据 | Q_CUT + cut scopes + [cev1,cev6,cev8] | 只留scope对应? | ACCEPTED，最终保留1/6/8，reason含三条claim | **P2 R2C01A-IR-03** |
| 模型漏hard | Q_CUT + hard=[] + no scopes + cev2 | 不应接受 | **ACCEPTED**| **P2 R2C01A-IR-05 既有级残余** |

## 5. 缺陷分级与证据

**分级口径：** P0=标准/合法输入上可直接造成硬约束错误放行的确定性缺陷；P1=明确、可复现、违反批准方案的重要覆盖缺口，需修复才能接受；P2=边界/测试/完整性或口径问题；P3=一般改进。**P0：未发现**（标准单/复合错配已关闭）；以上两个 P1 是本次 FAIL 的阻断理由。

### R2C01A-IR-01 — P1 — 混合“已识别操作 + 未覆盖额外操作”仍被接受
- **文件/函数：** `mvp1/src/operation-intent.mjs` `UNCOVERED_OPERATION_RE`（38-39）、`deriveOperationIntent`（95-103）。
- **触发：** `裁切并添加背景音乐，不重新编码。`；模型 `operation_scopes:['cut_trim']`，candidate LosslessCut，`evidence_ids:['cev-cb072760-6']`。
- **实际：** `deriveOperationIntent` = `{kind:'known',scopes:['cut_trim']}`；完整 `matchNeed` 返回 `clarity:'clear'`、candidates LosslessCut、rejected_count 0、最终证据只 cev6。没有追问，没有要求“背景音乐”的 Evidence。
- **为何错：** “添加背景音乐”是原始需求中的操作，单词表未覆盖；批准方案要求这种情况不得默认映射到已知操作、必须澄清/安全拒绝。不能因为“切”被识别，就把整个复合需求只按“切”验证。
- **影响：** 用户额外要求的操作未被验证，系统仍可推荐工具（可能错误的推荐/不完整支持）。
- **建议：** 至少把“添加背景音乐”等常用非anchor 动作加入未覆盖检测并加回归。仅扩大词表仍有漏项，需产品决定更原则的 fail-closed：未知动作用户确认或明确不支持。

### R2C01A-IR-02 — P1 — 后置否定、常见析取同义词未被门识别
- **文件/函数：** `hasNegationBeforeCue`（79-85）只检查 cue 前置10字符；`AMBIGUOUS_EXPRESSION_RE`（40-41）未覆盖 `都行`/`任选其一`；`deriveOperationIntent` 95-103。
- **触发与实测：**
  - `裁切不需要，只更换封装，不重新编码。` → derived `['cut_trim','remux']`，模型同集 + cev2/cev6 → **ACCEPTED**；
  - `裁切就算了，只换封装，不重新编码。` / `裁切这件事不要做，只换封装，不重新编码。` → 同样 derived 两scope（未经过完整accept测试，沿同路径）；
  - `裁切、合并都行，不重新编码。` / `裁切和合并任选其一，不重新编码。` → derived `['cut_trim','merge']`，模型同集+cev6/cev7 → **ACCEPTED**。
- **为何错：** 批准方案C要求否定/析取必须 needs_clarification。当前只识别前置否定和“或者/还是/要么/如果”等固定词，没有识别后置否定及常见析取说法。 
- **影响：** gate会把被拒绝的或不必须是必需的操作加入 required set；在本探针里模型和 gate共同误判后给出候选。即便本案候选确实也支持真实对象（remux），也违反 fail-closed 语义门，可导致展示无关的 cut 证据/错误需求总结。
- **建议：** 以分句为前提做 polarity 检测，对后置否定和常见析取/选择词保守澄清；为上述句例加端到端 tests。

### R2C01A-IR-03 — P2 — D只过滤不适用 anchor，非anchor通用 Evidence/Reason 仍保留
- **文件/函数：** `constraint-check.mjs:115` `filterEvidenceForOperationScopes`，`matcher.mjs:51-65`。
- **触发：** Q_CUT + scopes `['cut_trim']` + evidence `[cev-cb072760-1, cev-cb072760-6, cev-cb072760-8]`。
- **实际：** ACCEPT；最终 evidence=以上3条，reason拼接 cev1/cut/cev8 三claim。cev1（“核心能力无损剪切...”通用）、cev8（SmartCut限制）不是 no_reencode anchor，gate没有用它们满足scope；但用户要求的“最终仅保留当前 operation_scopes 对应的适用Evidence”按字面未完整满足。
- **影响：** 如果产品要求 evidence列表仅含覆盖 required scope 的 anchor，则结果仍过宽；一般相关性 currently 由prompt/模型承担，不是server保证。无直接错误anchor证明；本项是D语义/展示缺口。 
- **建议：** 明确D的限制是否只针对不适用 anchor；若严格，过滤所有非anchor rows（保留其他硬约束所需证据）并测试。至少加测试记录本边界。

### R2C01A-IR-04 — P2 — 测试未覆盖上述失败及多组合/非anchor边界
- **文件/测试：** `mvp1/tests/r2c01a-operation-semantics.test.mjs` A1-A20。
- 目前 **155/155全绿**，但：
  - 没有后置否定（裁切不需要/就算了/这件事不要做）；
  - 没有 `都行`/`任选其一` 等析取同义；只有 `或者`；
  - 没有“识别到一种 + 未覆盖动作”的组合（背景音乐）； 
  - 没有 cut+remux、remux+merge、三scope组合的回归（独立探针证明实现可过，但仓库无测试保护）； 
  - 没有“单个有效scope之外额外加scope”的单独test（只有错scope的重叠情形）；
  - 没有 nonanchor通用证据最终reason 的断言。
- **影响：** 绿灯夸大覆盖；后续回归可能漏掉这些语义边界。**建议**全部补测。

### R2C01A-IR-05 — P2 — 模型漏掉 hard `不重新编码` 时整个门不运行（既有残余，未修）
- **文件/函数：** `matcher.mjs:94-105` only runs gate if `hard_constraints` already contains no_reencode; validator likewise only conditional then. 
- **触发：** 原始query `不重新编码地剪掉录屏头尾。`；fake model `hard_constraints:[]`，无operation_scopes，candidate LosslessCut引用cev2。
- **实际：** `clarity:'clear'`、candidate LosslessCut、evidence cev2、rejected 0。门根本没触发。
- **评估：** 这是原实施报告承认的模型抽取残余，不是本次新回归；但它使得“raw query semantic consistency”并不能在模型漏hard时工作。**在声称端到端证明前必须披露**，也建议后续独立 raw hard detection/真实模型监测。 
- **是否阻断：** 本次列为残余，不以此单独定FAIL；但修复后应在真实模型回归观察。

### R2C01A-IR-06 — P3 — 单独的“或”规则误伤普通词
- `AMBIGUOUS_EXPRESSION_RE` has bare `或`; `这是不可或缺的录屏，请裁切，不重新编码。` 被归为 `ambiguous_expression`，而非正常cut。此方向是安全（多澄清）不是错误放行；会降低可用性。建议词界/短语匹配并加测试。
### R2C01A-IR-07 — P3 — 门失败后返回的 requirement.operation_scopes 仍是未通过核对的模型值
- `matcher.mjs:101-104` sets clarity clarif but leaves requirement.operation_scopes as model declared. Candidate=[] so不会推荐；但API/审计消费者可能把该值当成已确认操作。建议门失败时不要把它作为权威值展示（加 status/清零），并在报告中说明。

## 6. 未覆盖事项与真实模型建议
- 未调用 Qwen/DeepSeek；20条新增和155条全测都使用 fake provider。新Prompt下的实际遵从率、尤其是在复合/歧义上的表现**未验证**。
- 旧E2E-03/04/09只是从保存的DeepSeek artifact转换旧单值为数组后离线重放（通过），不是新Prompt真实响应。
- 旧qwen fixed artifact是改Prompt前成绩；未重跑。不能当成回归度量。
- 未做穷举同义表达/否定/条件/长短句的召回率测评；`C1`本质是保守词表，漏检风险已由IR-01/02证明，不仅理论上。
- 未检查多操作**顺序/依赖**语义：`cut→merge`与`merge→cut`只按集合，不按顺序。无相关测试。若产品要求顺序，需另设计。
- 未验证真实执行/性能；这是只读设计 gate。 
- 未观察到“wrong anchor 满足另一个 legacy constraint”的现有数据情形：我对3个no_reencode anchor单独用legacy词面检查，都未支持任何legacy canonical；但D过滤发生在checker之后，错误anchor仍在checker的evidenceRows/corpus中，这是一条潜在维护风险（目前没有false acceptance证据）。

## 7. 数据库与 Git 基线
- **DB:** tools21、evidence89、linked84、verified89、candidate_events41、pending24、catalog84；digest `9b78cf46a552df1fb3d79e81571afc13175fbdbe48912cc59e56681359874b56`；file SHA `b23b8c3c1210c87a17cba53cb5432845b94092207da11df3a40666fbe080beef`；integrity ok、FK0。运行155测试和探针后未变。 
- **Git:** 审查前 HEAD `98acba8a…`、branch `main`、status **157**、staged **0**；只新增2个review文件后应为 **159**；未 commit/push/reset/clean/checkout/切分支/暂存；原有4个tracked修改 `.gitignore`/`04_DEVELOPMENT_STATUS.md`/`05_HANDOFF.md`/`package.json` 原样保留；没有源码/测试/DB改动由审核产生。
- 本次没有API key读取/输出、没有`.env.local`修改；未启动R2-C-02/03。

## 8. 建议

- **是否建议进入真实模型回归：暂不建议**。先修 R2C01A-IR-01 与 IR-02，并补对应测试（IR-04），再做独立重审；之后可另获授权跑小规模真实 Qwen/DeepSeek 新Prompt回归。现在跑真实模型无法弥补 raw gate 的可复现逻辑缺口。
- **是否建议关闭 R2-C-01A：否。** 本地测试绿且多数目标已正确，但两个P1反例表明批准方案C1的 fail-closed 要求尚未达到；应在修复/复审后再关闭。
- 不在此报告实施修复。建议范围限制：修正 raw-query gate 的未覆盖动作保持与否定/析取识别（至少列出的案例），补测试；重新审视D是否要排除非anchor evidence；保留上述已证实正确的 A+D 核心和兼容路径。

---
**最终审查状态：`FAIL`。** 基础修复有效，但不能接受为已完成；等待 Human 决策。 
