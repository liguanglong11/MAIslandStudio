# MAIsland Studio — MVP-2.2 R2-C Read-Only Change Review Report

生成日期：2026-12-15（Asia/Shanghai）  
**整体最终状态：READY_FOR_REVIEW**  
**只读调查、技术审查与方案设计；未实施任何 R2-C 修改；未改源码、Evidence、数据库、Prompt、Schema、Matcher、Provider、constraint-definitions/check 或 verified 状态；0 次模型 API 调用。等待 Human 审阅和单独授权。**

机器可读结果：[mvp2_2-r2-c-change-review.json](acceptance/mvp2_2-r2-c-change-review.json)（三问题根因/完整方案/官方核验/测试设计/兼容性/最终八问）。

## 1. 执行摘要与逐项状态

| 问题 | 状态 | 严重度 | 结论（一句话） |
|---|---|---|---:|---|
| **R2-C-01 LosslessCut 不重新编码 anchor** | **READY_FOR_REVIEW** | **P0** | **当前存在实际错误放行**：`cev-cb072760-2` 只证明 remux，但由于 anchor 没有操作范围、checker不接收操作，裁切也会被放行。应保留 canonical 但改为 operation-scoped anchors + operation_scope；只补一条裁切Evidence而不收紧旧anchor不够。 |
| **R2-C-02 VSCode 多人协作** | **READY_FOR_REVIEW** | P1 | VSCode Live Share 有直接人类–人类协作证据，**应纳入但要条件化**：新增 `ev-vscode-03` capability anchor；`ev-vscode-01`(AI agents)继续排除；必须披露需Live Share扩展、登录、版本/平台、维护模式、支持不均。 |
| **R2-C-03 Stirling PDF Local Only/本地** | **READY_FOR_REVIEW** | P1 | **不是仅改Stirling文案即可**：本地constraint没有定义且用无否定语境词面匹配；应明确“本地”的范围并改/补为经审核Evidence anchors，保留现有LocalSend；不要把 Local Only、数据不上传、云/混合混淆为同一个“本地”。 |

- **当前实际DB/测试基线重新核实**：tools21 / evidence86 / tool-linked81 / catalog81 / candidate_events41 / pending24 / verified86 / integrity ok / FK0；DB digest `0fc4ceea…`；`pnpm test` **116/116 PASS**、I03 **16/16 PASS**。与已知最近基线一致，**不是仅依赖历史报告**。
- **当前实际行为已实测**：
  - `checkHardConstraints(['不重新编码'], [cev-cb072760-2])` → **ok:true**，即旧 remux证据对裁切语境也会通过；`cev-cb...1`“losslessly”不被当作锚点（false）；只看现有I03 tests，CT-07/CT-08正是用cev2对“剪掉录屏头尾”断言PASS，**旧测试本身固化了本次P0缺陷**。
  - `checkHardConstraints(['多人协作'], [ev-vscode-03])` → **false/no_evidence**；`ev-vscode-01`（AI agents）仍false；Excalidraw anchor true。新人类证据目前被白名单排除，是false negative。
  - `checkHardConstraints(['本地'], Stirling全部Evidence)` → **false**（当前DB没有该误放行）；但把官方句子 `It isn't available in Local Only mode.` 以**内存副本**加入 `cev-d992d163-8` 后 → **true**。R2-B“不把该句放进Evidence”只是暂时的数据规避，会因未来任何quote出现Local Only而复发。
- **最大风险不是“缺一串文案”，而是 scope 不是机器可验：** `scope`/`promptRule`只给Prompt看；anchor只拿 `evidence_id+tool_id+verified`；`checkHardConstraints`不接用户操作/模式。因此对操作语义问题不能把prompt条款当强制门。
- **不建议大规模重构**：无需新增全局Evidence列、向量库或重写搜索；只需**很小**的anchor applicability + 请求operation_scope（仅no_reencode）及对local的定义/锚点修订；VSCode是一条白名单数据变更。
- **优先级：R2-C-01 先做**（当前实际错误放行，P0）；R2-C-02 次之（低风险正向补齐，可独立）；R2-C-03 最后（需Human先明确“本地”的产品语义）。**R2-C完成后也还不能直接称MVP-2.2最终验收**（见第8节）。

---

## 2. 实际数据库、代码与Git基线（本次重新核验）

| 项目 | 本次实测 |
|---|---|
| 路径/HEAD/branch | `/Users/wang/Downloads/万事岛MAIslandStudio`；`98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；`main` |
| 工作区前/后 | 审查前 **144** 路径、staged0；交付后应 **146**（仅新增本报告+JSON），staged0；已有4个tracked改动原样保留 |
| DB计数 | tools **21**，evidence **86**，tool-linked **81**，opportunity-only **5**，verified **86**，candidate_events **41**，pending **24** |
| catalog（实际buildCatalog） | 21 tools，**81 evidence**；与DB一致 |
| DB digest | **0fc4ceeab9a92cc3e262d49276ca641f9e29c5941edc62f8d780923544ba09a3** |
| `mvp0.sqlite` SHA256 | **4b9f51ccfc907d2566c41fe792d8659d0311d3e15868168b7c5953299c4bc3bb** |
| integrity / FK | **ok / 0** |
| Source hashes | constraint-definitions `22b78cd4…`; constraint-check `ade67b29…`; prompt `83bbc297…`; matcher `fdf4ad84…`; output-validator `0a444ef8…`; match-output-schema `e8fd9741…` |
| 自动化测试（本次重新运行） | `pnpm test` **116/116 PASS，0 fail，exit0**；`node --test mvp1/tests/i03-hard-constraints.test.mjs` **16/16 PASS** |
| 模型API | **0**（没有调用模型；没有读取/输出API Key） |
| 已读资料 | 任务列出的6份必读报告/JSON；当前代码、DB表与上述快照。全部read-only。 |

**17项约束当前支持集（程序实测）**：免费17、开源17、跨平台3、macOS7、Windows8、Linux8、Android1、iOS1、Notebook1、Python1、SQL1、浏览器4、**本地1**、无需账号1、**不重新编码1**、开放格式1、**多人协作1**。当前 `本地`的唯一支持者是 LocalSend `/cev-682daae8-4`（“Works completely offline. Your data never leaves your local network.”）；`不重新编码`唯一支持者 LosslessCut `/cev-cb072760-2`；`多人协作`唯一支持者 Excalidraw `/ev-excalidraw-01/02`。

**本轮只读性**：所有诊断都只用内存对象/只读数据库/既有测试；未改业务DB、未改任何源码或测试、未 git add/commit/push/reset/clean/checkout。新生成的文件仅本报告和验收JSON。

---

## 3. R2-C-01 — LosslessCut「不重新编码」anchor 范围过宽

**问题状态：READY_FOR_REVIEW（P0）。需要改 Evidence锚点适用性；需要小范围代码及数据改动；不需要拆 canonical token。**

### 3.1 根因（代码链路）

1. `constraint-definitions.mjs:36-43`：`no_reencode` 是anchored spec；**唯一anchor** `cev-cb072760-2` / `losslesscut`。`scope`和`promptRule`只是给Prompt看的文本：`scope`甚至写“direct stream copy or remux only”，没有操作维度。
2. `constraint-check.mjs:42-62`：`checkHardConstraints(constraints, evidenceRows)` 的 anchored 分支只检查“候选提供的verified evidence里，是否有一条 evidence_id/tool_id 等于任意anchor”。它**没有 operation 参数，也不读取 requirement.task/query**；它无法区分“remux”和“cut/trim”。
3. `matcher.mjs:23-42`：`groundModelOutput` 只把 `modelValue.requirement.hard_constraints` 和 `candidate.evidence_ids` 的 evidence rows 传给check。源需求虽在`matchNeed`有`query`，但没有传进grounding/gate。
4. `prompt.mjs:41-50`：Prompt确实说“Only select evidence whose claim/quote directly supports the stated task”和“不重新编码不能拿无损/lossless”，但**这是模型行为提示不是服务端认证**；而且第45行已提到“first trim without re-encoding”的多步示例，证明用户会要求在trim上使用该token。
5. 现有测试把错误范围写成预期：`mvp1/tests/i03-hard-constraints.test.mjs:87-104`，CT-07和CT-08直接以 `cev-cb072760-2` 对“剪到录屏头尾”的LosslessCut候选断言PASS。真实I03 E2E E2E-03/E2E-04/E2E-09的候选也引用 `cev-cb072760-1+2`（E2E-17也包含这2条，但其hard为空/多步）；因此**旧PASS不能直接作为修复后的回归目标**。
6. 本次实际 diagnostic：
   - `checkHardConstraints(['不重新编码'], [cev-cb072760-2])` → **ok true**；
   - `['不重新编码'], [cev-cb...1]` → **false/no_evidence**（“lossless”不证明without re-encoding，正确）；
   - `[cev1, cev2]` → true（由于cev2）；
   - 单纯加入一条全新的裁切Evidence（in-memory，如果它的ID不是anchor）→ **false**：R2-C还必须改anchor配置，不是写新证据就自动好。
7. 当前 `tools.losslesscut.summary`仍笼统写“通过直接复制数据流在不重新编码的情况下完成剪切、合并、轨道提取与格式转换”；`core_features`把“无损剪切”和“不重新编码更改封装格式”混在一起。**数据中`cev-cb072760-2`自己的claim其实正确限定为remux**（“可在不重新编码的情况下转换封装格式”）；所以首先是anchor/规范适用范围问题，而不是quote造假。官方features页的直接证据未入DB。

### 3.2 官方证据核验结果（2026-12-15）

- [LosslessCut — Features](https://losslesscut.app/docs/features) HTTP200：**确有直接句**“LosslessCut cuts, merges and edits video and audio files without re-encoding them, so it’s fast and keeps the original quality.”；并称“Lossless cutting of most video and audio formats”“Lossless merge/concatenation of files with identical codec parameters…”“Losslessly remux…”。
- 但同页/ Troubleshooting 明确限定：
  - “Which functions are available depends on the file and its format and codecs.”
  - “Lossless cuts can only start at a keyframe…”（起始点会提前到前一关键帧，不是精确切点）。
  - “Smart cut (experimental)…doesn’t work for all files”；Troubleshooting进一步说 Smart cut “re-encodes only the part from the cutpoint to the next keyframe. It does not work for all files.”；并且“**Frame accurate cuts at any position are not possible without re-encoding.**”
  - 合并需要相同codec参数并做compatibility检查；`FAQs：“The files must have identical codec parameters.”`
  - “Losslessly remux…”是单独的换封装操作。
- **结论：**官方页面直接支持裁切/修剪不重新编码（在格式/codec/关键帧条件下），也支持同codec的lossless merge和remux；Smart cut局部重编码，**不得**被算成纯“不重新编码”。**不同操作语义必须分开scope**；一个全局 boolean 不能准确表达“cut可、remux可、merge有条件、smart/其他不行”。
- 来源页面目前未入DB；本次不改，只建议后续新增证据（旧 `cev-cb...2` quote与verified状态不改）。

### 3.3 方案比较

- **A — 只新增裁切/修剪专用Evidence，仍留在同一 OR 锚点集合**：把官方Features页的直接句录入为新的证据并加入 no_reencode.evidenceIds；不修改canonical、不引入操作上下文。  
  **利**：数据最小、可快速补充裁切/修剪证据；不改canonical和请求schema；可把当前 false negative（裁切无证据）填上  
  **弊/缺口**：旧 cev-cb072760-2 仍然是任意 no_reencode 请求的合法anchor；checker不知道用户请求是裁切还是remux；无法通过“将remux证据用于裁切必须拒绝”的负向测试；新增anchor后还可能把同一宽泛证据用于其他操作，风险扩大
- **B — canonical 不变；操作范围绑定到anchor，加独立operation_scope；保留旧remux证据只供remux**：为anchor条目增加appliesTo（示例：cev-cb...2 → remux；新裁切证据 → cut_trim；合并证据 → merge）；requirement增加受枚举校验的operation_scope；checkHardConstraints只允许同时满足constraint + operation + tool + verified的anchor。  
  **利**：保留17个canonical token和旧词表；旧remux请求可继续用cev2通过；切/修/merge/remux各有适用证据；原风险可被负向测试证明已关闭；无需改Evidence表结构或所有历史evidence；只影响no_reencode边界和相关输出字段；把模型对操作的判断显式化、可审计、可回归  
  **弊/缺口**：需要同时改约束定义、Prompt、JSON Schema/output-validator、matcher/checker和测试；模型仍可能把operation_scope判错；必须用提示/测试约束，且缺省/未知应fail closed；现有CT-07/08及3条真实E2E旧期望必须更新并重新跑模型，不是纯数据修补
- **C — 拆分canonical token（按操作）**：例如将不重新编码拆为“不重新编码-裁切”“不重新编码-换封装”等operation-specific token，让模型选择对应token，anchor按token分配。  
  **利**：继续复用string[] hard_constraints，不需要新增顶层字段；操作范围通过token显式传递，可实现正负测试  
  **弊/缺口**：需要扩大词表；改变既有17 token和“不重新编码”的公共契约/测试/历史E2E；用户仍可能说泛称“不重新编码”而操作不明，需要追问规则；为单一工具引入多个新canonical与别名，维护/回归成本高；与“别轻易扩大约束体系”的指示相悖
- **D1 — 仅改Prompt文案/不改服务端锚点**：提示模型“裁切不能引用remux句”。  
  **利**：不改代码/data，成本最低  
  **弊/缺口**：服务端仍只看anchor ID：错引cev2仍会放行；负向测试仍失败；把安全依赖于LLM遵守，是目前的根因之一
- **D2 — 立即移除或禁用cev-cb...2锚点（临时fail-closed）**：先从no_reencode anchor里删除cev2，待新证据/新字段到位。  
  **利**：立刻阻断当前overbroad accept；不改canonical  
  **弊/缺口**：remux本来有效的请求也全被拒，1个支持工具→0；破坏已批准I03用例/既有流；这只是止血，不能作为完整修复；不应长期维持
- **D3 — 用requirement.task自然语言关键词猜operation**：不新增模型字段，在服务端从task按cut/trim/remux等词映射。  
  **利**：不增schema字段，表面改动小  
  **弊/缺口**：同义词、中文分词、否定/多操作请求都会误判；与当前字面匹配的根因重复；无法给出确定可测试的输入契约；不建议

**推荐 B：**保留 `不重新编码` 这个canonical/别名不动，但给 anchor 增加操作适用性并与结构化 `operation_scope` 交集判定。A（只加裁切Evidence在同一OR列表）不能通过“remux证据用于裁切必须拒绝”，**不能单独作为修复**。C（拆canonical）技术上可行，但17词表/现有输出契约/历史E2E改动太大，不推荐。D1仅prompt不改门、D2删cev2一刀切、D3从task关键词猜操作均不安全或破坏有效remux。B的具体建议：

1. Data：从官方 Features 增加裁切/修剪/合并的直接证据和限制；不修改旧 `cev-cb072760-2` 的 quote/claim/verified。
2. `constraint-definitions`：为 no_reencode anchor 增加 `appliesTo`（示例：`cev-cb...2` → `['remux']`；新裁切证据 → `['cut_trim']`（可含split）；merge证据 → `['merge']`；不要给 `other`/Smart cut）。
3. 请求契约：`requirement` 增加可选、枚举校验的 `operation_scope`（cut_trim/remux/merge/other/unknown，或等价只用于 no_reencode 的受控枚举）。Prompt在用户明确不重新编码时填；判断不清就unknown。
4. `checkHardConstraints` 接收该scope；只接受 **verified + 同tool + anchor evidence ID + appliesTo包含scope**；缺少/unknown scope或没有对应anchor → 对no_reencode fail closed（`hard_constraint_unverified`）。没有scope不能默认过。
5. 更新 Prompt、JSON Schema、output-validator、matcher及**改写 CT-07/08/E2E期待的旧错误**；补负例。不处理 `lossless`→`no_reencode` 的同义关系（仍不自动等同）。
6. 现有 `summary`同“全局不重新编码”措辞随新证据和scope更新；在实现之前不要以R2-C为授权去改文案。

**为什么不拆 canonical：**17词表已经作为已批准契约，出现在Prompt、schema、UI、历史评测与别名归一；为单一工具的4种操作拆token会带来词表/提示/兼容性/maintenance代价，而B用可选字段就能把operation放进契约并保留原token。**是否需要改canonical？不需要改名称/数量/别名；需改其scope说明及anchor适用性。**

### 3.4 兼容性
- 旧 **remux** 请求在模型正确输出 `operation_scope=remux` 后仍用 `cev2` 通过；不要删除旧证据，verification不变。
- 旧无 `operation_scope` 的调用/测试对 `不重新编码` 会 fail closed——这是**有意的安全变化**，不是回归；得先更新调用/测试，并说明发布迁移。
- `CT-07/CT-08`、E2E-03/04/09 的旧PASS依赖错误范围，必须改写预期并重新跑；这不算“删测试”或降低标准。其它14约束/三个其它I03 anchor保持。
- 代价：模型多一个字段；模型可能把操作判错；字段是必需吗？仅对no_reencode要求时用可选enum，可避免全量请求破坏。

### 3.5 测试设计（正+负）
- **LCT-01**（unit+matchNeed）：新 cut/trim official Evidence; operation_scope=cut_trim; candidate LosslessCut cites it. → **accepted**
- **LCT-02**（unit+matchNeed）：remux request; operation_scope=remux; candidate cites only cev-cb072760-2. → **accepted (keeps old remux capability)**
- **LCT-03**（unit+matchNeed）：cut/trim request; operation_scope=cut_trim; candidate cites only cev-cb072760-2. → **rejected: hard_constraint_unverified (no anchor whose appliesTo includes cut_trim)**
- **LCT-04**（unit）：operation_scope=cut_trim; only cev-cb072760-1 “losslessly” or no new evidence. → **rejected; 无损 is not no_reencode**
- **LCT-05**（unit）：operation_scope=other (e.g. add subtitles); candidate cites cev2 or cut evidence. → **rejected; no inheritance**
- **LCT-06**（unit+HTTP fixture）：merge inside identical-codec conditions + new merge evidence; operation_scope=merge. → **accepted with caveat; incompatible codecs still uncertainty not blanket promise**
- **LCT-07**（unit）：operation_scope missing/unknown with hard 不重新编码. → **fail closed; ask clarify if clarity not clear.**
- **LCT-08**（unit）：HandBrake candidate, no_reencode hard; any operation. → **rejected unchanged**
- **LCT-09**（HTTP matchNeed fixture）：payload containing operation_scope new field, candidate cites required evidence; assert JSON through validateModelShape/groundModelOutput. → **HTTP rejects/proceeds consistent; bad enum fails validation; no fake candidate.**
- **LCT-10**（regression）：old 116 tests after fixing CT07/08 expectation; old 13 hard, four I03 constraints, no alias changed. → **all pass with documented updated expectations only, not weakened assertions.**

补充边界：merge若用于不同codec参数，不得承诺；Smart cut必须走“会重编码”/不能算纯no_reencode；切分/修剪/remux各自输出不同的scope期望；没有任何operation context的no_reencode应fail closed而不是靠旧anchor。

---

## 4. R2-C-02 — VSCode Live Share 与「多人协作」硬约束

**问题状态：READY_FOR_REVIEW（P1）。建议条件化纳入（推荐C）。不需要改 canonical；需要小数据/文本证据与测试。**

### 4.1 根因与现状
- `constraint-definitions.mjs:52-59` 的 `multi_user_collaboration.evidenceIds` 当前只有 `ev-excalidraw-01` 和 `ev-excalidraw-02` 两个 Excalidraw anchors。`constraint-check.mjs:49-56` 只做 anchor membership，不做关键词命中。
- R2-B 已把人类 Live Share 证据加到 catalog，但**当时禁止修改 constraint-definitions**，所以 `ev-vscode-03` 不在白名单。实测 `checkHardConstraints(['多人协作'], [ev-vscode-03])` → false；`ev-vscode-01`（agents）→ false；Excalidraw → true。这属于功能正确但支持集滞后的 false negative，**不是代码 bug**；R2-C需要你批准把这一个证据加入。
- 当前定义的文字边界是“multiple people to collaborate or share editing/work on the same artifact；AI-agent collaboration is not human multi-user collaboration”。它没有要求“无需扩展/开箱即用”；Live Share 是通过 Microsoft 官方 VS Code 扩展提供的人类协作能力，满足该定义。

### 4.2 官方核验：人类/Agent 的区分
- DB `ev-vscode-03` (Microsoft Learn, direct): “Live Share enables you to collaboratively edit and debug with others in real time, regardless of the programming languages you're using or app types you're building.” → 与“他人”实时协同，不是AI agent。
- 官方 [Live Share features](https://learn.microsoft.com/en-us/visualstudio/liveshare/overview/features)（2026-12-15 HTTP200）更强：`single collaboration session host and one or more guests`、`co-editing`（可以看其他collaborator的编辑/cursor/selection）、`co-debugging`（sharing debugging session with all guests）。**Human-to-human 成立；不是“因为出现collaboration字样就通过”**。
- 对比：`ev-vscode-01` 的 “collaborate with agents, orchestrate a team of them” 是**AI agents**，不能同类；保持非anchor。`ev-vscode-02` 是开源代码平台，也不是协作证据。
- 使用条件：`ev-vscode-04`（VS Code1.72.0+，Windows7/8.1/10、macOS Sierra10.12+、指定64bit Linux；32bit Linux/ARM不支持）；`ev-vscode-05`（需登录Microsoft个人/工作学校或GitHub）；`ev-vscode-06`（Live Share在Visual Studio 2026弃用/移除；**VS Code扩展仍在维护模式、无新功能计划**）；`ev-vscode-07`（共编支持所有语言/平台，但shared debugging等高级功能支持依语言/平台不均）。
- 重要缺口：**现有DB没有直接quote写“Download and install the Visual Studio Live Share Extension from Marketplace”**；`ev-vscode-04` 只有prereqs句（页面title不是catalog字段）。摘要/现有summary说需扩展、是正确的，但要成为可追溯证据，R2-C实施时应补安装页的这条官方quote（约1条）。
- 评估：**人类–人类：是；人类–AI：否；多个AI Agent：否；默认内置/无需扩展：否；可安装扩展提供：是。**“多个AI Agent”从未通过任何anchor（ev-vscode-01不含anchor，应继续排除）。

### 4.3 方案比较
- **A — 直接把 ev-vscode-03 加入现有 evidenceIds（纯加一条anchor）**：在multi_user_collaboration.evidenceIds增加 {evidenceId:ev-vscode-03,toolId:vscode}; 其他不变。  
  **利**：最小实现、无canonical变更、支持集从1→2；已有证据及评分明确人类；ev-vscode-01 agent仍排除；Excalidraw仍通过，其他工具不获新anchor  
  **弊/缺口**：只解决hard；不会自动把“需安装LiveShare扩展/登录/版本平台/维护状态/共享调试支持不均”强制成条件；使用者可能把它读成VS Code开箱即用；当前scope/promptRule仍只讲人/Agent边界
- **B — 不纳入，继续只支持 Excalidraw**：维持现有anchor集合不变。  
  **利**：零回归风险、零代码/数据变化  
  **弊/缺口**：与 R2-B 新官方人类协作证据矛盾，继续把符合当前定义的工具判false negative；现有canonical scope定义“多人 collaboration can be extended”本身没有要求默认安装
- **C — canonical不变，条件化纳入与适用范围细分**：把ev-vscode-03作为capability anchor；同时更新scope/promptRule与summary/uncertainty强制披露Live Share扩展/登录/平台/版本/维护/支持不均；建议补上官方“安装extension”的直接quote和更具体的host/guests证据；不改canonical、不改别名，不把04/05/06/07错误地当作capability anchor。  
  **利**：反映人类协作事实，保留17词表，改动小；保留agent-only证据不通过；被选作anchor的只是capability相关证据；条件在profile/证据/uncertainty中可读、可human review；补充extension quote可弥补当前DB缺的安装条件  
  **弊/缺口**：当前数据结构不强制“必须已安装extension”或版本条件；仍靠Prompt/模型在uncertainty披露；需要数据/提示/测试小改；VSCode可能因模型现在可提名进入更多候选，需实际模型回归；LiveShare is maintenance mode/VS2026 deprecation需持续监控

**推荐 C（等价于“条件化 A”，不是无条件 A）**：保持 canonical 词表/别名/ definition的 human/agent 边界不变；`multi_user_collaboration.evidenceIds`追加唯一 capability anchor `{evidenceId:'ev-vscode-03',toolId:'vscode'}`。**不要**把 ev-vscode-01（agents）、04（前置条件）、05（登录）、06（维护）、07（支持不均）当作capability anchor；它们可在候选引用中作条件/uncertainty支持。更新 `scope/promptRule`/summary/uncertainty 以明确“通过 Live Share 扩展，需安装/登录/版本平台；维护模式；高级功能支持依语言/平台”；建议补一条安装extension的直接官方quote和 host+guests 的明确quote；`ev-vscode-01.claim`应从泛称“可协作”收窄成AI Agent协作，以免再误导。
- **为何不选B（不纳入）：** 工作台有直接人类证据，继续false negative与研究流程不诚实，也不符合canonical scope。它真的符合current definition。
- **不得声称“无条件支持”：** “支持”是 tool capability via extension；vs Code 不是默认已安装，也不是无登录/无限版本。对用户明确“不能安装扩展/不支持该版本”等无canonical表达的要求，应该进 missing_information/追问，而不是默默宣称满足。
- **兼容性：** 多人协作支持集从1变2（Excalidraw+VSCode）；其它工具没有任何新anchor，仍不通过。CT-04/10/12、EV-10/11、Excalidraw、四I03约束不变。旧I03断言并不禁止添加ev03。真正的模型回归可能看到更多VC候选，是预期变化。
- **数据模型能否表达条件：** 现有evidence文本/summary/uncertainty能披露；**没有 per-extension/per-version/平台条件的字段**，checker也无法在用户没有extension时判定。此条件只能靠Prompt/人工评审，不属于当前hard gate。若将来要强制，就需另立模式/条件token（不建议现在扩词表）。

### 4.4 测试设计
- **VCT-01**（unit）：checkHardConstraints(多人协作,[ev-vscode-03]) after anchor update → **ok true**
- **VCT-02**（unit+fixture）：VSCode candidate cites ev-vscode-01 (agents) only with 多人协作 hard → **rejected no_evidence unchanged**
- **VCT-03**（unit）：VSCode candidate cites ev-vscode-04/05/06/07 but not ev03 → **rejected; conditions evidence cannot substitute capability**
- **VCT-04**（unit）：Excalidraw ev-excalidraw-01/02 → **accepted unchanged; other tools no new anchor**
- **VCT-05**（HTTP matchNeed fixture）：clear 多人协作 request, VSCode candidate cites ev-vscode-03 + ev-vscode-04 etc → **accepted; if only agents evidence rejected; response uncertainty includes LiveShare extension/login condition**
- **VCT-06**（Prompt/静态+model golden）：inspect prompt scope/catalog and candidate uncertainty; guard rails "requires LiveShare extension, sign-in, supported VS Code/OS, maintenance" → **does not claim built-in/out-of-box; no "no extension needed" phrasing**
- **VCT-07**（negative condition (clarify)）：user explicitly forbids installing extensions or demands unsupported version; model may not silently reduce to 多人协作 hard and recommend → **missing_information/clarify or record unsupported; because no canonical version/extension token, this is manual/LLM eval not hard server gate.**
- **VCT-08**（regression）：after anchor update all existing 116 + I03 16 still pass; multi_user support only +vscode; 4 I03 new set otherwise unchanged → **pass; EV10/CT12 remain pass**

必看负例：VSCode只能引ev-vscode-01(agents) → 仍no_evidence；VSCode只引04/05/06/07而没引03 → 不得通过；Excalidraw原anchors原样通过；无extension或无对应平台/版本不得无条件声称（该边界缺canonical，需manual/eval，不可假装hard gate已能强制）。测试不应把ev-vscode-01加入anchor或“出现collaboration一律通过”。

---

## 5. R2-C-03 — Stirling PDF 的 Local Only 语义与「本地」约束

**问题状态：READY_FOR_REVIEW（P1）。需要局部修订constraint定义/anchoring与证据；无需立即新增canonical；不能只改Stirling文案。**

### 5.1 根因

- `constraint-definitions.mjs:27`：`本地`是legacy constraint，只有 aliases `['本地','local']` 与 evidence terms `['本地','local']`；**没有scope/promptRule**。
- `constraint-check.mjs:11-16,42-62`：legacy corpus是候选被引用的每条evidence的 `claim+quote` 字符串（NFKC lowercase）；`phraseIn`只做字面词边界。它不识别否定、不确定、路径/模式，也不读query。所以 “**not** available in Local Only” 里出现local一样命中。
- `prompt.mjs:41-47`：仅列token，没有对 `本地` 的中文含意作任何定义；`HARD_CONSTRAINT_GUIDANCE`只给四个I03新概念。模型对“本地使用/纯本地/数据不上传/Local Only”的语义推断无规范可依。
- `mvp0/src/db.mjs:85-98`：evidence表没有mode/scope字段，只有tool/quote/claim/status等。部署模式只能在文字里，`core_features`（不进入catalog也不参与hard）当前承担条件披露职责。
- **当前DB实际**：`checkHardConstraints(['本地'], Stirling全部evidence)`→**false**；`本地`唯一命中是 LocalSend `cev-682daae8-4`。R2-B `cev-d992d163-8` quote已特意去掉“It isn't available in Local Only mode.”一句；若把它加回，内存测试**立刻得到true**。所以当前是“**潜在**false positive”而非已经存在的Stirling错误通过；数据规避不是修复。Stirling official docs既支持自托管也支持 Desktop Local Only（但有条件），不能简单说它“不支持本地”。

### 5.2 官方资料：必须区分的五类概念

| 概念 | 官方事实（2026-12-15读取） | Stirling 实际 |
|---|---|---|
| 本地安装/自托管 | Desktop app可安装在Windows/macOS/Linux；self-host Docker/K8S/JAR on own server；air-gapped/no-internet可有 | 有；`cev-d992d163-3/12`支持自托管与可无网络 |
| **Local Only（Desktop connection mode）** | “Local Only \| None \| On your computer. Tools that need a server are blocked.”；“If your administrator requires sign-in, Local Only mode is unavailable.” | 有Desktop Local Only；但需要内置引擎支持，不能本地运行的tool会被block；某些转换会先要求signin；它只是Desktop特定连接模式，不等于“Stirling整个产品都本地” |
| local document processing（管理员策略） | “If your administrator enables local document processing, documents stay on the device in every mode.” 不支持的tool/格式隐藏；shared signing unavailable | 管理员可在signed-in modes强制执行；不属于默认 |
| 云端处理 | Stirling Cloud只在本地引擎能跑时在电脑；其余文件送Stirling servers；AI还送AI provider；server tools compress/OCR/convert/watermark send to servers | 有Cloud（与Desktop local部分混合） |
| 混合/回退 | Desktop Stirling Cloud：能本地就本地，否则送Cloud；Self-Hosted：所有tool在server；server不可达时内置引擎能supported的工具在电脑运行；Desktop+自托管/Cloud/离线 | 有hybrid/fallback，不可概括成binary“本地” |

- 因此 **“本地部署”“Local Only模式”“数据不上传”“cloud”“hybrid”不可互换**。Stirling支持自托管不等于“任何请求都不上传”；Desktop Local Only“nothing leaves your computer”是有条件模式；Cloud可本地/云混合；Admin local policy可能覆盖。
- 当前DB包含的官方证据：`cev-d992d163-3` desktop+selfhost Docker；`cev-d992d163-12` selfhost自有基础设施+no internet；`cev-d992d163-8` AI助手在Local Only不可用的句子**被R2-B从quote/claim有意删掉**。**数据库目前并没有足够证据证明全部正面LocalOnly/不同mode**；官方docs外的核验不能冒充DB Evidence（本次不改data）。
- 若用户问“必须本地用/纯本地/数据不上传/Local Only/只能云/混合”，当前系统没有能力精准分辨：应追问/记`missing_information`，而不是自动选`本地`并凭字面过。
- **重要**：官方 `Where your tools run` 的小字有“Every tool runs on your computer. Nothing is uploaded.”，紧接着又说“Tools the built-in engine can't run show a cloud badge. Running one asks you to sign in ...”，还有某些转换asks sign-in first。汇报时必须保留这段条件，不能只说第一句。

### 5.3 方案比较
- **A — 只改Stirling文案，继续用现有legacy词面匹配**：保留R2-B当前做法：Local Only不可用只写在core_features/报告，不进入Evidence；调summary/use_cases措辞。  
  **利**：零代码变更；立即消除当前假的local命中（实测当前Stirling所有evidence对本地返回false）；不把Stirling误标成纯本地，也不会添加新token  
  **弊/缺口**：没有解决词面匹配无视否定/语境、没有定义本地语义的根因；以后任何官方quote出现Local Only等就会被误认为local；Stirling真实自托管能力也无法被本地约束识别；仍要依赖人为避开某些句子，脆弱
- **B — 拆分本地语义为多个canonical（本地部署/纯本地/不上传/Local Only）**：新增多个canonical/别名或把本地拆开，分别表达安装部署、Local Only、数据处理位置、云。  
  **利**：概念最清楚，长期可精准响应用户需求；可单独为云端/混合/本地处理建立规则  
  **弊/缺口**：显著扩大词表/别名与Prompt；“Local Only”是Stirling产品模式名，用作通用约束容易混淆；需要新增多个anchor、模型分类、全部旧E2E重算，兼容风险高；同样存在混合模式（Cloud先本地、失败上云/客户端server fallback）难以用二值表达
- **C — 保持17 canonical；明确本地语义边界，把本地改/补成经审核的anchor清单**：将“本地”定义为“工具可安装在用户自己的设备或基础设施上运行（含桌面安装/自托管）”，并在promptRule中明确它不等同于“纯本地处理/数据不上传/Local Only模式/无网络”；将本地从通用词面（localsend cev4 是目前唯一命中）改为显式的verified evidence-ID anchor（保留LocalSend ev4），只加入能直接证明定义内“本地可用”的官方证据；不把Local Only不可用的否定句作为本地证据；需要数据不上传等强语义时单独追问/新增后续token。  
  **利**：不新增词表，不拆本地token；根除“Local Only否定句误当本地”的字面机制；保留LocalSend旧支持并可按证据新增 Stirling自托管/桌面；语义边界清楚；可复用现有anchored机制，无需改DB schema；可以较小测试集合验证  
  **弊/缺口**：需要定义/词面到anchor的代码改动 + add new Evidence；如果产品定义要求“本地”意味着“数据不出本机”则需重定语义，需Human拍板；任何转anchor的约束都可能丢失现有隐含词面支持，需逐项清单与兼容测试；不能盲改全部13项
- **D — 只通过Prompt追加强制/澄清，不动checkHardConstraints**：增加promptRule让模型识别 Local Only/纯本地/数据不上传时必须追问，不得用本地token。  
  **利**：与C可叠加，成本低，可立即提升语义边界  
  **弊/缺口**：没有服务端硬约束；模型误输出时旧term仍会放行；不解决本地词表定义的缺口；单独不够

**推荐 C：**不新增canonical token（保持17个）；**先把“本地”的产品语义定义清楚**（建议：可在用户自己的设备或自有基础设施上安装/运行，含桌面安装/自托管；不等于“数据绝不出本机”），并在 promptRule/scope 写清它不覆盖 Local Only/纯本地/数据不上传/云/混合。然后把 `本地`从纯legacy词面匹配改为/补为**经审核的verified Evidence-ID anchors**（保留LocalSend cev4旧支持，确保不丢旧支持）；只可按新定义加入官方直接证据，**绝不把否定句“not available in Local Only”作为正向anchor**。对于“数据不上传/纯本地/云/混合”这类系统目前无定义的需求：应通过clarifying_question/missing_information报unknown；如果业务频繁需要，再在后续独立设计新canonical（不要为了Stirling现在硬扩词表）。R2-B已删除该句的临时处理保留作过渡，但要记录为workaround不是最终修复。**不应把Stirling简单标为“不支持本地”。**

**为何A不够**：AI页的官方结论“Local Only不可用”在词面匹配下会造成真实false positive（内存验证已true）；现有数据库只是靠不把原句放Evidence才侥幸没发生。**为何B高风险**：会改17词表/别名/大量E2E，且混合模式本身难用二元/多token表达；超出必要范围。**D仅prompt不够**：服务端旧term仍会产生误判。

### 5.4 兼容性
- 当前 `本地`唯一支持是 LocalSend cev4；转anchored后必须保留这条（否则现有真实E2E-01：hard`无需账号,本地`→LocalSend会坏）。 
- 如果新定义包含self-host，可按新审核的官方证据纳入Stirling；如果human最终把“本地”定义为“数据不出本机”，Stirling 的Desktop LocalOnly（非全部模式）才是相关，自托管/Cloud不能自动算。先定义再改。
- 不新增canonical/别名（推荐C）。若将来新增“数据不上传/纯本地”等token，属于独立产品定义任务，需要新的评估集与兼容评估。
- 现有测试没有local专项，必须新增；E2E-01必须保持。

### 5.5 测试设计
- **LOCT-01**（unit）：after anchor conversion, checkHardConstraints(本地,[LocalSend cev4]) → **ok true (preserve existing).**
- **LOCT-02**（unit+HTTP fixture）：official Stirling selfhost/desktop positive evidence under new anchor; query must local deploy; hard 本地 → **accepted only if definition chosen includes; not automatic from “self-host” string.**
- **LOCT-03**（unit）：hypothetical evidence copy with quote “It isn't available in Local Only mode.” only; hard 本地 → **false; negative/unsupported mode must not satisfy**
- **LOCT-04**（unit/fixture）：hard 本地; candidate cites only Cloud evidence (“sent to Stirling’s servers”) → **reject / false**
- **LOCT-05**（unit）：hard 本地; candidate cites selfhost no-internet evidence only for “数据不上传/纯本地” separate requirement → **must not pass “data not uploaded” unless definition explicitly says; ask clarification/missing info.**
- **LOCT-06**（unit）：hard 本地; candidate Stirling includes both LocalOnly positive and negative sentences; anchor should require positive anchor, not any quote → **pass only if positive anchor and definition; negative irrelevant.**
- **LOCT-07**（HTTP real/model fixture）：queries: self-hosted local deploy, Desktop Local Only, data not uploaded, Cloud, hybrid. → **each should be classified with distinct canonical if available or missing_information; no automatic五合一。**
- **LOCT-08**（regression）：E2E-01 LocalSend hard 本地,无需账号; other 116+16 after changes; 17 vocab and no new token → **pass; support count stays1 or expected new only after approved anchor data.**
- **LOCT-09**（unit）：unverified/wrong tool anchor for 本地; no evidence → **fail closed**

测试需同时验证5种需求（本地安装/自托管；Desktop Local Only；数据不上传/纯本地；Cloud；混合），不能让“本地可用”被误当成“数据不出本机”。无证据/语义不清时fail closed/追问。

---

## 6. 跨项目共同根因与架构判断

| 共同根因 | R2-C-01 | R2-C-02 | R2-C-03 |
|---|---|---|---|
| scope只写在文字里，不在anchor/可机检结构 | ✅ 操作范围 | 条件（extension等）只能文字披露 | ✅ 部署模式/否定语境 |
| canonical把不同概念压成一个词 | `不重新编码`实际是多个操作 | 其实canonical定义okay，只是anchor滞后 | `本地`没有正式定义且含多义 |
| Prompt/词面被当能力证明 | Prompt rule存在，但anchor blind | 新证据已正确，无需扩canonical | 旧term匹配否定句会过 |
| 数据可表达程度 | 可写claim但checker不读；需可选操作字段 | 可在summary/uncertainty写，但不可当hard gate | 无mode列；可改anchor，不一定加全局字段 |
| 需要大重构？ | 否：small operation scope | 否：一个anchor/data | 否：definition+anchors |

### 6.1 是否新建全局 Evidence 适用范围机制？

**建议“小而定向”，不是全局重构：**

- **必要（R2-C-01）**：在 `constraint-definitions` 的 anchor条目上允许可选 `appliesTo`（operation/mode）；在 `requirement` 输出上增加受严格枚举校验的 `operation_scope`（先只为`不重新编码`），由 matcher 传给 `checkHardConstraints`；检查 **scope交集**。缺省/unknown对no_reencode **fail closed**。这是新机制，但范围小、可测。
- **不需要**：新Evidence DB列/新表/向量/重写检索；对全部86条Evidence一律加scope字段；给所有constraints都加条件。没有必要，也没有足够证明架构完全做不到。
- **R2-C-02**：只改anchor/evidence/condition text，无需schema。若以后要强制“无extension则不得推荐”，再设计版本/环境字段；现在仅能做条件披露。
- **R2-C-03**：可按“本地”的产品定义改legacy→anchored（使用已有anchored机制）并加证据；无需新全局字段。若干年后若要把云/混合等做硬约束，另建独立canonical，不在本轮。
- **不推荐**：为三个局部问题重构为规则引擎/大规模语义本体/自动learning;当前简单机制够，只是把最小scope表达补上。

### 6.2 兼容性风险排序

1. **最高**：R2-C-01 方案C（拆`不重新编码`为多个canonical）；R2-C-03方案B（拆`本地`出多个词条）；全局Evidence schema重构或全量重标。
2. **中**：把 `operation_scope` 作为所有模型响应的必填字段；会破现有 strict Schema/qwen、现有fixtures与所有E2E；应为**可选，只对no_reencode要求**。旧CT-07/08/E2E-03/04/09期望必须改，这是“纠正错误期望”不是降低标准。
3. **低**：添加`ev-vscode-03`一条anchor、补充条件文本/新官方证据；Excalidraw不动、agent仍排除。
4. **特别风险**：只移除 `cev2` 锚点会让本来正确的remux推荐也失败（`不重新编码`支持1→0）；不能当最终方案；只能作为临时禁用需单独决定。

### 6.3 实施顺序（须Human批准）

1. **R2-C-01**（P0，active false acceptance）：先由人工批准新官方裁切证据与operation_scope schema，再做scope-checker，更新CT-07/08/E2E期望，回归。
2. **R2-C-02**（独立低风险正向）：anchor+条件文案/测试；可并行但不建议打断01的安全门验证。
3. **R2-C-03**（先定义后改）：需要人类对“本地”的正式定义；再改定义/anchor/证据。

---

## 7. 未解决问题 / 风险 / 不能声称的事

- 本报告是**只读审查**，不是实施；上面出现的所有推荐（新证据、operation_scope字段、anchor修改、Prompt文字）**都未实施**。
- R2-C-01若只“加一条 cut Evidence”而仍留在同一OR anchor列表，**不能解决P0**。必须operation-aware；否则负向测试不会通过。
- **旧测试与旧E2E的PASS不能直接复用**：CT-07/08和E2E-03/04/09的期望依赖被本报告否定的过宽解释。未来改写必须明确记录为纠错，而非删测试/降低标准。
- `operation_scope`其实是模型预测，可能分类错；它缩小了问题但非100%证明、需golden/真实模型评测监控；missing/unknown应fail closed。当前没有运行真实模型去验证这还只是设计。
- “本地”没有正式产品定义—Human必须决定；本报告推荐的定义（own device/infrastructure install，不等于no upload）只是建议，不是既成事实。任何“Stirling不支持本地”的简单说法都是错的；任何“Stirling本地=所有文件不外传”也错。
- 当前DB不包含官方Local Only的positive证据/部署模式字段；本次没有新增；未来证据请分开语义并注意否定句。 
- VSCode Live Share: maintenance mode/no new features; Visual Studio2026 removed; conditions extension/signin/OS/version; advanced features vary by language/platform; 当前DB缺“install extension”直接quote和host+guests的DB证据（已从官方页核验）。不能宣传开箱即用/未来新功能。
- 旧R2-B遗留：Firefox官方 VPN 两页冲突、其他B级缺口仍未解决；不能以R2-C完成宣称全部finish。
- 来源页动态、日期2026-12-15；无长期快照；重复验证需重取官方原文/人工Review。

---

## 8. 最终决策要求：八问直接回答

| # | 问题 | 回答 |
|---|---|---|
| 1 | LosslessCut是否需要调Anchor？如何调？ | **是。**不是简单再加一条Evidence；要把 anchor 的适用操作显式化：`cev-cb072760-2`仅remux；新增官方裁切/修剪证据只支持cut_trim，合并证据按同codec参数支持merge；请求带受控`operation_scope`，checker按scope+tool+verified anchor匹配；operation missing/unknown时fail closed。**canonical名/别名/17词表不动**，但scope定义文本要改。 |
| 2 | VSCode是否应加入多人协作支持集？依据？ | **应加入，但条件化（推荐C）**。Microsoft官方证明host+guests的实时co-edit/co-debug，人类-人类成立；用`ev-vscode-03` capability anchor；`ev-vscode-01` agent继续false；附需Live Share扩展、登录、平台/版本、维护、功能支持不均。**不是“开箱即用/无条件”**，不可以因为关键词collaboration自动通过。 |
| 3 | Stirling本地约束需扩展语义还是局部修订？ | **需要局部改约束定义/锚点，不是仅改Stirling文案，也不需马上新canonical。**先定义“本地=可在用户自有设备/基础设施安装/运行，不等于数据不出本机”；把`本地`从词面匹配改为经审核Evidence-ID anchors，保留LocalSend；LocalOnly/纯本地/数据不上传/云/混合不自动归本地；证据不足追问/拒绝。不要把Stirling标成“不支持本地”。 |
| 4 | 三项能否分开实施？ | **可以。**01是no_reencode scope与checker小扩展；02是一条anchor+条件；03是本地定义/anchors。共享的scope表示可选复用，但不是强依赖；不要捆绑big-bang。 |
| 5 | 哪项最值得先？ | **R2-C-01**：当前真实错误放行、P0；旧CT/E2E还固化了错误PASS。02只是false negative、低风险；03是latent false positive+定义欠账，需先定义。 |
| 6 | 哪些方案兼容性风险大？ | R2-C-01选项C拆canonical；R2-C-03选项B拆本地多token；把operation_scope设为所有请求必填、全局Evidence schema重构/全部86条重标；直接删cev2 anchor会让有效remux失败。 |
| 7 | 是否需要新的Evidence适用范围机制？ | **需要，但必须小范围**：anchor可选`appliesTo`（operation） + requirement受控`operation_scope`（只先no_reencode）；无需改DB evidence表/新建大机制。VSCode无需新字段，Local可先用已有anchored机制并明确产品语义。 |
| 8 | R2-C完成后MVP-2.2就最终验收？ | **不是。**本报告是review；需Human批准 → 实施 → 更新错误期望 → 全套测试/I03/真实模型E2E → 更新acceptance；还有Firefox官方冲突、旧B级缺口等R2-B遗留未关闭。不能凭R2-C完成自动final pass。 |

---

## 9. 本轮只读保护

- HEAD `98acba8a…`/branch `main`未变；审查前后工作区 **144→（仅本轮2个交付）146**；staged **0**；未执行 git add/commit/push/reset/clean/checkout/切换分支/暂存；既有4个tracked改动未动。
- **未改任何源码/测试/DB/Evidence/Prompt/Schema/Matcher/Provider/constraint文件**。DB digest与file SHA前后同；86 evidence、21 tools、41 candidate events、24 pending、integrity ok、FK0；本轮未写任何数据。
- `.env.local`未读/未改；模型API调用0；没有Key输出。
- 新增文件仅：`mvp2/MVP2_2_R2_C_CHANGE_REVIEW_REPORT.md`、`mvp2/acceptance/mvp2_2-r2-c-change-review.json`。
- **最终状态：READY_FOR_REVIEW**（三个问题均READY_FOR_REVIEW；均等待Human审阅+单独授权，未实施）。
