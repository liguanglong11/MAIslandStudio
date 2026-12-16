# MAIsland Studio — R2-C-01A IR-05 Phase4A-0 只读生产源码基线复核

日期：2026-12-16（Asia/Shanghai）  
审计时点：2026-12-16T19:23:13+08:00 起，只读  
状态：**`READY_FOR_PHASE4A_1_AUTHORIZATION`**

- 设计基线：IR-05 Design Freeze-R1 — `06dcc25f9021070f3a55071cc60274a8990986d6`
- 已接受的 Preparation-R3：`282bb4b22341c0b6101163b0fdfc24e977dad6bf`（parent `ba780b9e6b29be7e86475224fe7d7eab3bf87016`）
- 当前 working `main` HEAD：`98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`
- Remote main：`4408f53e44fd022897c2114587c8da8213cec19d`（tree 仅 `README.md`；不包含完整生产源码）
- **IR-05 remains OPEN P1；OR-01 remains OPEN P1；Phase4A-1 未授权。**

> **审计边界**：这是当前本地、未提交 worktree 的只读快照，不是 remote main 的源码版本。下面所有路径、行号、SHA 仅对应本次实际读取的本地内容。本轮未修改、覆盖或删除任何既有文件；未读取/输出 `.env.local` 内容；未运行会写 DB/项目文件的测试；未调用真实模型、未启动 HTTP/Shadow/Phase3–6。

本报告只提出实施建议，不实施。报告的 `READY_FOR_PHASE4A_1_AUTHORIZATION` 只表示源码基线已复核、可以提交实施授权讨论，不代表 Phase4A-1 已获授权。

## 6.1 当前工作区基线

审计开始与结束使用同一只读检查（`git branch --show-current`, `git rev-parse HEAD`, `git status --porcelain=v1 --untracked-files=all`, `git diff --cached --name-only`, `git diff --name-only`, `git ls-files --others --exclude-standard`）：

- **当前分支**：`main`
- **HEAD**：`98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`
- **worktree status entries**：**193**
  - staged：**0**
  - unstaged（tracked modified）：**4**：`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json`
  - untracked：**189**（含三份 R3 preparation 文档）
  - 无冲突/unmerged 条目
- R3 `source_snapshot.worktree_entries_at_start=190` 是在三份 preparation 文档进入 worktree 前记录的；当前 `193 = 190 + 3`，不是新的源码变化。三份 R3 文档的 SHA-256 仍等于 commit `282bb4…` 中的 blob：Plan `f3ebe809…`、Matrix `0bf257f7…`、Review `6b1291f6…`。
- 审计期间状态快照前后相同；**未发现工作区/索引在审计过程中发生变化**。除将本报告作为唯一新增文件单独发布到专用 review branch 外，本轮没有执行 commit/push 对既有文件的修改、reset、clean、checkout、switch、stash、add、restore、rebase 或 merge。报告的发布不改 `main`、不改索引、不改 worktree，也不提交 dirty worktree。

## 6.2 历史源码快照比对

对照来源：`Preparation-R3 matrix.source_snapshot.source_file_sha256_linecount`（所有文件在审计时存在）。下表前两列 SHA-256 逐字来自 R3 记录与当前实际文件；**12/12 的 SHA-256 与行数均一致**。

| 文件 | R3 记录 SHA-256 | 当前 SHA-256 | 是否一致 | 影响 |
|---|---|---|---|---|
| `mvp0/src/app.mjs` | `c6ad1a043638f9e689e4fb445decc7c1b2902b56ac3f6d89117e55753102dcde` | `c6ad1a043638f9e689e4fb445decc7c1b2902b56ac3f6d89117e55753102dcde` | 一致 | 无；195/195 行一致 |
| `mvp0/src/server.mjs` | `b9e1386b339e2eb1f2f8978e2d1395e1ed2a400d21b8f5e20593cb95aa2e9b05` | `b9e1386b339e2eb1f2f8978e2d1395e1ed2a400d21b8f5e20593cb95aa2e9b05` | 一致 | 无；45/45 行一致 |
| `mvp1/src/matcher.mjs` | `2408c271503c9e2430cf01dd6cefd66327ca0994b8b7162a0ec48859292db9d6` | `2408c271503c9e2430cf01dd6cefd66327ca0994b8b7162a0ec48859292db9d6` | 一致 | 无；133/133 行一致 |
| `mvp1/src/output-validator.mjs` | `a27ea9c038946c81a31036bd51f611dbb44d2c016073bda902eba4ca6aa1a046` | `a27ea9c038946c81a31036bd51f611dbb44d2c016073bda902eba4ca6aa1a046` | 一致 | 无；222/222 行一致 |
| `mvp1/src/operation-intent-contract.mjs` | `90c486b45813f5e1eb1e54bde0c9e4babd1a1d12568e94001007fbff6f59310f` | `90c486b45813f5e1eb1e54bde0c9e4babd1a1d12568e94001007fbff6f59310f` | 一致 | 无；433/433 行一致 |
| `mvp1/src/match-output-schema.mjs` | `c3210d6fce353045487a13561937b10be0444a2ceca872805c0670c340635092` | `c3210d6fce353045487a13561937b10be0444a2ceca872805c0670c340635092` | 一致 | 无；196/196 行一致 |
| `mvp1/src/operation-intent.mjs` | `9e356c77f351664bf802c6df00343a75cb7b2e569abf816e53f7a672e37747e8` | `9e356c77f351664bf802c6df00343a75cb7b2e569abf816e53f7a672e37747e8` | 一致 | 无；246/246 行一致 |
| `mvp1/src/constraint-check.mjs` | `643e397b6709c48818a2a5b9bee23a3ab912a6502cdc4175e736cd2f6982969c` | `643e397b6709c48818a2a5b9bee23a3ab912a6502cdc4175e736cd2f6982969c` | 一致 | 无；123/123 行一致 |
| `mvp1/src/constraint-definitions.mjs` | `de9a572db6adb0bc75cad9d3463ba83befbecf497cfbaa89fdddcd38740fe7ab` | `de9a572db6adb0bc75cad9d3463ba83befbecf497cfbaa89fdddcd38740fe7ab` | 一致 | 无；77/77 行一致 |
| `mvp1/src/prompt.mjs` | `19365462ccd5e2c2f98482af154d0ff07b0537e7181c4660aeba382b35ddfd9a` | `19365462ccd5e2c2f98482af154d0ff07b0537e7181c4660aeba382b35ddfd9a` | 一致 | 无；88/88 行一致 |
| `mvp1/src/provider.mjs` | `2995699abca9354a03d4c1734898440d7ed07b3cf2e5759170fd265252bae8ed` | `2995699abca9354a03d4c1734898440d7ed07b3cf2e5759170fd265252bae8ed` | 一致 | 无；101/101 行一致 |
| `mvp2/src/operation-intent.mjs` | `01bdfa5cd50635b5891c6960e5549aac473b1a650871e5e98df7c49d2bf3062d` | `01bdfa5cd50635b5891c6960e5549aac473b1a650871e5e98df7c49d2bf3062d` | 一致 | 无；351/351 行一致 |

**结果：源文件 12/12 存在，SHA-256 12/12 相同，行数 12/12 相同；没有源码漂移。** 因为文件字节完全一致，R3 Plan 中记录的函数名、行号和参数不存在因源码变化而失效的证据；R3 的 20 条 `current_source_audit` 行也未见行号/符号失配（其中 SA-17 的 import 措辞注意见 §6.3）。补查的 `mvp1/src/views.mjs` 与 `mvp1/tests/r2c01a-phase2-r1-contract-fixes.test.mjs` 不在 `source_snapshot.source_file_sha256_linecount` 的 12 个有 SHA 的文件里；二者存在，相关 anchor 行仍可复核（views 71–76；旧测试 157–217），但没有 R3 源快照 SHA 可声称相等。  
Remote main 仍是 `4408f53e…`，tree 仍只有 `README.md`，不得当生产源码基线。

## 6.3 当前实际生产调用图

### 真实存在的路径（当前代码）

```text
POST /match  (mvp0/src/app.mjs:62-83)
  readBody / parseNeed  (app.mjs:30-44,65-66)
  → matchService.match(need)  (app.mjs:70)
  → mvp0/src/server.mjs:29: (query) => matchNeed({db, provider, query})
  → matchNeed  (mvp1/src/matcher.mjs:78-133)
      q = validateNeed(query)                         :79 → :11-17（:13 trim；长度 3..1500）
      catalog = buildCatalog(db)                      :80 → prompt.mjs:23-31
      messages = buildMatchMessages(q, catalog)       :82 → prompt.mjs:33-88
      response = await provider.complete(...)         :83 → provider.mjs:95-100/:51-66
      parsed = parseModelJson(response.content)       :84 → output-validator.mjs:17-24
      gateApplicable = isOperationIntentGateApplicable(parsed.requirement) :89
            → output-validator.mjs:41-47（模型 clarity + hard 是否含 no_reencode）
      shape = validateModelShape(parsed,{query:q,gate_applicable:gateApplicable}) :90
            → output-validator.mjs:74-215
            → if gate_applicable true 且有 operation_intent：validateOperationIntentContract :188
                 → operation-intent-contract.mjs:360-433 → evaluator_input（不是 evaluator 结果）
      if clarity==='clear' (:98) 且模型 hard 含 no_reencode (:99-100):
          gate = evaluateOperationIntentGate(q, value.requirement.operation_scopes) :103
                 → 旧 mvp1/src/operation-intent.mjs:232-246（regular-expression 旧 gate）
          gate 失败 → needs_clarification，无 candidate :104-110
          gate 通过 → groundModelOutput(db, value) :112
      else → groundModelOutput(db, value) :115
      candidates = clarity==='clear' ? grounded.accepted : [] :118-119
      return {requirement,candidates,insufficient_reason,rejected_count,meta} :126-132
      → renderMatchPage / 视图 (mvp1/src/views.mjs:71-76; mvp0/src/app.mjs:71)

groundModelOutput (mvp1/src/matcher.mjs:24-70)
  getToolById(c.tool_id) :28 → 未知 tool 拒绝 :29
  evidence IDs：缺/未知/异 tool/非 verified 均拒绝 :31-38
  checkHardConstraints(model hard, evidenceRows, {operation_scopes: model requirement}) :41-44
      → mvp1/src/constraint-check.mjs:49-105
        verifiedRows :64；每 scope 的 same-tool + appliesTo + verified anchor :78-89
  filterEvidenceForOperationScopes :51-55 → constraint-check.mjs:115-121
      只在模型 hard 含 no_reencode 时进行；使用模型 operation_scopes
  accepted candidate :56-67；rejected :46
```

### 当前代码中不存在（只是 R3 计划的双向模块）

在 `mvp0/src`、`mvp1/src`、`mvp2/src` 对 `ir05`、`raw_signal`、`rawSignal`、`gate_invoked`、`dispatcher_invoked`、`SAFE_BLOCK`、`evaluateAuthorizedOperationIntent`、`diagnoseOperationIntent` 的搜索均无命中；`mvp1/src/ir05*.mjs` 与 `*raw*signal*` 也不存在。以下全部是**建议新增/未实现**，不能当作真实代码：

- Raw Detector / raw grammar：没有 `ir05-raw-signal.mjs` / `ir05-raw-grammar.mjs`，没有三态 `signal` enum，也没有 8 类 `undetermined` reason enum 实现。
- Hybrid Gate / Dispatcher：没有 `ir05-gate.mjs`，没有 `gate_invoked`、`dispatcher_invoked`，没有九格 Hybrid Gate 分支，没有 DF-01..03；`matchNeed` 的返回值没有 gate/raw 决策字段。
- 受保护 adapter：没有 `ir05-authoritative-evaluator.mjs`；没有 production 调用 `evaluateOperationIntent`（该函数当前只在 tests 中调用）。
- 离线诊断：没有 `ir05-diagnostic.mjs`；无生产调用。
- 策略/SAFE_BLOCK：没有 `ir05-policy.mjs`、没有 `ENFORCE` mode、没有 `IR05_SAFE_BLOCK` error code；`mvp0/src/app.mjs:46-48` 的 ERROR_STATUS 没有 IR05 项；`server.mjs:29` 不向 `matchNeed` 传策略；`mvp1/src/config.mjs:29-47` 只有 LLM 配置，没有 IR05 mode。

**当前实际行为仍是 IR-05 前的路径**：provider 在 `matcher.mjs:83` 先被调用（没有 raw detector preflight），gate applicability 来自模型 requirement（`:89`），只有模型 hard 包含 no_reencode 才运行旧 gate（`:99-103`），否则直接 `groundModelOutput`（`:115`）。这是 baseline 的已知 fail-open 根因，不是 R3 之后的新路径。本轮没有发现新的生产调用路径或绕过路径；也没有任何 IR-05 新实现可绕过。

**独立性注意（非功能缺陷，但影响静态测试措辞）：** `evaluateOperationIntent` 函数没有 production caller（src 中只有定义；其余命中是 tests）；但 `mvp2/src/operation-intent.mjs` 的常量被 `mvp1/src/operation-intent-contract.mjs:9-12`、`mvp1/src/prompt.mjs:4`、`mvp1/src/match-output-schema.mjs:5` 导入。故“没有 production import/call”若指 module import 则不准确，应理解为没有 production **函数调用**。静态测试应断言 `evaluateOperationIntent(` 调用及新 adapter 唯一调用边界，不能简单断言 module path 从未被 import。

## 6.4 实施文件映射（建议，未实施）

| 实施模块 | 当前实际文件/函数（行号） | 当前现状 | 拟修改内容（Phase4A-1 建议） | 依赖 | 风险 |
|---|---|---|---|---|---|
| Raw Detector / grammar | 无新文件；旧 `mvp1/src/operation-intent.mjs:41-55,138-169` 仅旧 regex 解析 | 无 raw signal、无 8 reason、无 coverage ledger | 新建 `ir05-raw-signal.mjs` / `ir05-raw-grammar.mjs`，先于模型运行，输入仅 `q` | q；Unicode/Intl.Segmenter；`OPERATION_INTENT_SUPPORTED_SCOPES` | OR-01 语义假阴性不可消除；“简单关键词”不能当证明 |
| Hybrid Gate | 无 `ir05-gate.mjs`；旧 `operation-intent.mjs:232-246` | 当前旧 gate 只在模型 hard 含 no_re 后运行（matcher:103） | 新建 frozen Decision（HG-01..09/DF-01..03）并由 Dispatcher 路由；记录独立统计 | raw signal + actual model hard state | 不得用模型-derived predicate 作 gate authority |
| Authoritative adapter | 无 adapter；`mvp2/src/operation-intent.mjs:148-351` 存在但无 production 函数调用 | 未 wired，只有 tests 调用 | 新建 `ir05-authoritative-evaluator.mjs`，唯一 production evaluator 入口；brand envelope | frozen contract + evaluator | 不能把 `evaluator_input` 当 resolution |
| Diagnostic | 无 `ir05-diagnostic.mjs` | 不存在 | 新建 offline-only；不得进 request graph | contract structural | static import/call isolation 误报风险 |
| Policy / SAFE_BLOCK | 无 policy/mode/错误码；`app.mjs:46-48`, `server.mjs:29`, `config.mjs:29-47` | 无 ENFORCE/SAFE_BLOCK、无 global guard | 新建 policy；server 注入 explicit mode；app 映射 fail-closed 错误 | server/config | OR-10 response/config 未定 |
| Matcher | `matchNeed:78-133`；gateApplicable:89-90；old gate:103；provider:83 | provider before all gate；raw 先无；old model-derived gate | 把 raw preflight/Dispatcher 放在 prompt 前；U 短路；做 HG/DF 路由；仅 authorized adapter；使用 evaluator requiredScopes/effectiveHard；SAFE_BLOCK guard；移除 old gate authority | 上述 new modules | 改错会造成阻塞或旧 fail-open；不能只新增不替换 |
| Prompt | `buildMatchMessages(query,catalog):33`，IR condition `:59,65` | IR 受 model clarity/hard 条件控制 | 支持 server-provided `operationIntentRequired`；raw positive 时请求/强制 IR；raw U 时不请求 | matcher | 旧模型/旧 prompt 兼容性；测试预期需更新 |
| Output validator | `validateModelShape:74-215`，`isOperationIntentGateApplicable:41-47` | gate_applicable 来自模型 predicate；matcher 没传 `requireOperationIntent` (:90) | 获取 server gate flag；gate-required 时 `requireOperationIntent:true`；保留 structural-only | matcher/new gate | 旧测试编码旧行为，需显式改动 |
| HTTP app / error mapping | `app.mjs:62-83` POST `/match`，ERROR_STATUS:46-48 | 无 IR05 error codes；未知错误 500 | 映射 SAFE_BLOCK/DF fail-closed 等错误到安全状态，error path 不带 candidate | policy/matcher | 缺映射导致 500 非约定响应 |
| Server/config wiring | `server.mjs:29,32`；`config.mjs:29-47` | matchService 只传 db/provider/query；无 mode 注入 | 显式注入 IR05 policy/mode（no implicit legacy） | `ir05-policy` | 缺 mode 的 boot 处理需 owner 选；OR10 |
| Contract / legacy / evidence helpers | `operation-intent-contract.mjs:360-433`; `operation-intent.mjs` legacy; `constraint-check.mjs:49-121`; `match-output-schema.mjs:113-118` | contract structural only；legacy gate 仍被 matcher:103 使用；per-scope anchor 检查已存在；schema IR optional | contract/helper 不重写；新调用者必须用 evaluator scopes/effective hard；移除旧 gate authority；schema 保持 optional | evaluator + contract | 若把 legacy regex 误当 raw detector，会重演 model/覆盖假象 |
| Phase1 evaluator | `mvp2/src/operation-intent.mjs:148-351` | frozen pure function；无 production 函数调用；常量有 module import | 不改 | — | 只能由 adapter 调用；不要用 module constant import 断言误杀 |
| Test files | `mvp1/tests/r2c01a-phase2-r1-contract-fixes.test.mjs:157-217` | 明确断言旧 missing-IR/model-predicate 行为（`190,215-216`） | Phase4A-1 依 AP-16 更新旧预期并新增 R3/R2 tests | new modules | 旧 202/202 不可当成新 gate 已通过 |

**依赖检查：** `package.json` 无 dependencies；当前 src 未发现外部包 import（Node builtins + 本地模块）；`Intl.Segmenter`/`Uint8Array` 等为 Node >=24 内建。未发现 R3 后新增依赖/兼容性变化。未来新增是本地文件，无 package migration；但新增模块目前全缺失。`package.json` 本身是既存 unstaged 修改，不是本轮造成。

## 6.5 R3 验收矩阵适用性（AP-01～AP-28，逐项）

判断总则：**28 项设计目标仍适用；没有需要改变冻结含义的 fixture。** 但新门禁、检测器和策略代码目前全部未实现；所有 AP 仍 `PLANNED_NOT_RUN`，本轮没有执行这些测试。**没有新的「已通过」证据。**

| AP | 适用性 | fixture / dependency 复核结果、新缺口 |
|---|---|---|
| AP-01 | 适用 | 需要新 raw-signal tests + 8 reasons；当前源码无 `raw_signal`/reason enum。新依赖 N-RAW；当前无法执行 |
| AP-02 | 适用 | 需 property corpus 覆盖边界、quote、grapheme；无 detector 可测 |
| AP-03 | 适用 | frozen Phase1 evaluator hash 一致；91+14 仍有效，不需 fixture 变更 |
| AP-04 | 适用 | `validateModelShape` 支持 `requireOperationIntent` (:167,179) 但 matcher:90 没传；新 gate 接线后需用强制 IR fixtures |
| AP-05 | 适用 | fake-provider 整个 matchNeed 的 gate expectations 仍适用；必须换掉当前 model-derived gate；不改冻结期望 |
| AP-06 | 适用 | 30-case expected 继续适用；需确认 expected 对齐 R1；无 source dependency changes |
| AP-07 | 适用 | Sample4 include detector failure；与 AP-28 的 DF 独立 assertion 对齐，可复用 fixture，不可互替 |
| AP-08 | 适用 | per-scope anchor 代码存在且 hash 未变 (:78-89)；新 gate 后传入 evaluator requiredScopes/effectiveHard，非模型 scopes |
| AP-09 | 适用 | real HTTP handler exists; no IR05 error mapping (:46-48); 需新增 integration fixtures |
| AP-10 | 适用 | 仍有 fault injection overall；无新 detector。保留；与 AP-28 边界不同 |
| AP-11 | 适用 | prompt:59,65 仍 old conditional; needs change; 旧模型/兼容测试仍正确目标 |
| AP-12 | 适用 | no policy/ENFORCE/SAFE_BLOCK; mode wiring absent; 需新增；OR10 response/config 未定 |
| AP-13 | 适用 | real model 仍未执行；本轮只读，不改 thresholds; no new source dependency |
| AP-14 | 适用 | OR01 still open；旧 regex gate 不是 detector；无独立语义 oracle |
| AP-15 | 适用 | current no production `evaluateOperationIntent(` call; but constant module imports exist. Static test should target call/function import; new diagnostic absent |
| AP-16 | 适用 | baseline regression still important；旧 expectations `r2c01a-phase2-r1...:190,215-216` 仍存在，必须明确更新，不可声称 202 不变 |
| AP-17 | 适用 | HG-05 ordinary path still design; current only old path via model hard; no new gate/adapter |
| AP-18 | 适用 | full gate truth table still design; new gate absent |
| AP-19 | 适用 | no Dispatcher, no `dispatcher_invoked`; new test needed |
| AP-20 | 适用 | no `gate_invoked`/`dispatcher_invoked` counters at all; new telemetry/acceptance needed |
| AP-21 | 适用 | HG-05 would currently be old model-hard path only; no new evaluator=0 assertion code |
| AP-22 | 适用 | no new adapter; evaluator not production-called; existing `evaluator_input` is not resolution |
| AP-23 | 适用 | no HG table implementation; no noncandidate branch tests |
| AP-24 | 适用 | current provider call at matcher:83 precedes any detector; pre-model short-circuit absent |
| AP-25 | 适用 | no gate row/field/observability model exists; must add |
| AP-26 | 适用 | no IR05 test terms found; HG-07..09 defensive tests still to be written |
| AP-27 | 适用 | no SAFE_BLOCK policy/mode/error; test only planned |
| AP-28 | 适用 | no detector; no `DETECTOR_FAILURE`/DF code or tests; needs 3 independent fixtures and 3/3 assertion |

全局 new-gap 摘要：

1. **没有任何 IR05 新模块/test 文件**；source grep for `ir05`/`raw_signal`/`gate_invoked`/`SAFE_BLOCK` in production and tests returns zero hits.
2. `matcher.mjs` 仍是 provider-first、model-derived gate、旧 regex gate；这是要替换的 baseline，不是 new gate pass。
3. `app.mjs:48 ERROR_STATUS` 没有 IR05 错误；new safe-block/DF response path 未接。
4. `prompt.mjs:59,65` 旧条件仍在；`buildMatchMessages` 无 server `operationIntentRequired` 参数。
5. no direct evaluator calls in production: good for adapter plan, but three production source files import evaluator-module constants — static tests need precision.
6. old tests explicitly assert missing-IR old behavior; AP-16 change expectation remains.

## 6.6 OR-01～OR-10 风险更新

（未关闭任何 OPEN 风险；本轮未改 matrix/open risks.）

| Risk | 状态/本轮复核 | 当前源码证据与建议 | Phase4A-1 条件？ |
|---|---|---|---|
| OR-01 | **OPEN_RESIDUAL P1**，仍存在 | 无 raw detector；`mvp1/src/operation-intent.mjs:41-55,138-169,232-246` 是 regex 旧 gate，只输出 known/ambiguous；`matcher.mjs:89-103` 还依赖模型输出。无独立语义 oracle；R3 的 freeze 依赖 blind audit。**不得用关键词扫描做正确性证明**；保持 fail-closed，不在文档宣称闭环 | 不阻塞源码基线/实施讨论；**阻塞 IR-05 关闭/上线语义宣称**；需独立验证/owner 残余接受 |
| OR-02 | OPEN P1 | false positive/ordinary UX 无真实数据；无新 source evidence | 否；需后续测量与 owner 阈值 |
| OR-03 | `RESOLVED_IN_R1_02_FIRST_PHASE_OFFLINE_ONLY_PENDING_REVIEW_CONFIRMATION` | 仍完全离线；当前无 diagnostic 模块/无调用，未变 | 否；待 review 确认 |
| OR-04 | OPEN P1 | `prompt.mjs:59,65` 旧条件仍在；`buildMatchMessages:33` 无 server flag。必须随 Phase4A-1 改 | 否，但若不同时改 prompt 就无法达到 gate-required 语义；属于实施必做 |
| OR-05 | OPEN P1 | evaluator contract 仍是 structural, valid IR 不能证明语义；无新证据 | 否；残余风险，不得宣称解决 |
| OR-06 | OPEN P1 | 无真实模型/新 HTTP/样本数据；本轮不跑测试；thresholds 未批 | 否；不能批准任何数值阈值 |
| OR-07 | OPEN P2 | 无 brand/adapter 实现；同进程 JS 非 security boundary。新增 adapter 必须做 import/call audit + type tests | 否；实施验收要覆盖 |
| OR-08 | OPEN P2 | 无 raw detector 词表；新 grammar 需版本化、drift 处理 | 否 |
| OR-09 | OPEN P2 | 无新 telemetry/log；raw q 隐私和人工抽样审批仍待定 | 否 |
| OR-10 | OPEN P2 | `app.mjs:48` 无 SAFE_BLOCK error，`server.mjs:29` 无 mode，`config.mjs` 无 IR05 config；**无 fail-closed guard 可执行** | 在实现/验收 SAFE_BLOCK 前需要 owner 决定 response/config/boot 默认；不是 source baseline 阻塞 |

**新风险：** 本轮无新的 P1/P2 源风险；无新依赖。仅两个不改变结论的精确度备注：R3 matrix 的 “no production import” 应按“无 production `evaluateOperationIntent` 函数调用”读（常量 import 存在），以及 R3 `worktree_entries_at_start=190` 是加入三份准备文档之前的旧计数，当前 193（=190+3），不是 source drift。  
**源码基线是否需修订：** 无 source-triggered required plan revision；R3 12 文件 exact equality、映射仍成立。建议 Phase4A-1 开工前把上述两处注释措辞在报告中澄清（非门禁）。

## 6.7 最终结论

# `READY_FOR_PHASE4A_1_AUTHORIZATION`

**结论依据：** 12/12 R3 source SHA-256 与行数均一致；工作区状态在审计前后不变；无 missing source；无新依赖/新 bypass 观察到。R3 的 stage/文件映射仍然准确：所有新的 IR-05 模块仍是待实现，不是已存在代码。因此可以提交 **Phase4A-1 实施授权讨论**，但不代表已获授权，不得开始编码。

授权前建议保留 5 条限制（不是本轮修改，而是建议的 Phase4A-1 边界）：

1. 不得修改 frozen Design Freeze-R1 九格/DF 表、候选权限、Phase1 evaluator、R3 contracts；不得改 `mvp2/src/operation-intent.mjs`。
2. 实施必须明确移除 old model-derived `gateApplicable`/旧 `evaluateOperationIntentGate` 作为 production authority（当前 `matcher:89-103`），否则 9 格 gate 无法成立。
3. 不得只验证 keyword/旧 regex；OR-01 仍 OPEN P1，不能宣称 detector 语义正确或 IR-05 关闭。
4. AP-01～AP-28 全部仍 PLANNED_NOT_RUN；不将本次只读 202 基线或任何历史测试当新 gate 通过证据。
5. 未解决 owner decision（尤其 OR-10 的 SAFE_BLOCK response/config/boot 默认）必须在实施/验收前解决，不能以 silent legacy fallback 填补。

**IR-05 remains OPEN P1. OR-01 remains OPEN P1. Phase4A-1 is not authorized. No production source was changed; no real model call, HTTP service, Shadow, Phase3–6 or production activation was performed.**
