# MAIsland Studio — R2-C-01A Phase 2-R1
## Schema / Validator / Prompt Contract 定向修订报告

日期：2026-12-16（Asia/Shanghai）  
**最终状态：`READY_FOR_INDEPENDENT_REVIEW`**

本授权只处理 Phase 2 commit `7d80074b59c42273d02a4204a1b4a78fa30a1395` 的独立审查四项：P1-01、P1-02、P2-01、P2-02。不重新设计 OperationIntent IR v1；不启动 Phase 3、真实模型调用、生产 gate 迁移或生产启用。

## 0. 基线与状态

- Phase2 被审 commit：`7d80074b59c42273d02a4204a1b4a78fa30a1395`，parent `b46d80a44392c70462b92a599c8ce93af1cd43fc`（Phase1 accepted）。本轮消费该 immutable 基准，不修改它。
- 本轮开始：branch `main`，HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；worktree **182** entries，staged **0**。
- Phase2 commit tree 里没有 mvp1 production source（Phase1 branch 自身也不含它）。本轮仍以**本地真实工作区源码**为实施对象，不声称远程 parent 是完整生产源码基线。
- 未读取/输出/修改 `.env.local`；未改 DB、Evidence、canonical definitions、R3 规格、Phase1 evaluator/test/Golden。
- 本轮未调用真实模型 API；无新数值阈值；无生产授权。

## 1. 审查项关闭状态

| 审查项 | 状态 | 处理 |
|---|---|---|
| P1-01 Prompt 条件字段矛盾 | **CLOSED in implementation** | 基础 JSON shape 移除 operation_intent；明确双条件规则；加入独立合法 IR 示例；静态测试覆盖 |
| P1-02 gate applicability 未显式传递 | **CLOSED in implementation** | Matcher 计算并显式传 boolean；Validator/contract 无默认；false 时完全忽略可选 IR；模型不能控制 |
| P2-01 quote maxLength=1500 无依据 | **ADDRESSED — RETAINED WITH EVIDENCE** | 找到既有、已接受的 query 长度上限（trim 后 3–1500）及其它证据；不是擅自数字，保留 1500 并新增测试 |
| P2-02 production baseline evidence | **DELIVERED** | 新增 [baseline evidence JSON](acceptance/mvp2_2-r2-c01a-phase2-r1-baseline-evidence.json)；逐文件基线/哈希/diff/影响，含可信边界 |

## 2. P1-01 — Prompt 条件字段

`mvp1/src/prompt.mjs` 的改动：

1. **基础输出 shape 已移除 `operation_intent`**。`Required output is one JSON object exactly in this shape:` 下面的 JSON 示例不再把条件字段表现为必填。示例后明确写明：
   - base shape 故意省略 conditional 的 `requirement.operation_intent`；
   - **IF AND ONLY IF `clarity` 为 `"clear"` 且 `hard_constraints` 包含 `"不重新编码"`** 才添加；
   - 其他请求必须完整 OMIT 该字段，不能输出 null、`{}` 或占位。
2. 独立的 **Conditional IR example**：例子 query 为 `"需要裁切并合并，不重新编码。"`，条件为 `clarity="clear"`、`hard_constraints` 包含“不重新编码”、`operation_scopes=["cut_trim","merge"]`；展示完整的 D03 合法 IR：5 个 mention（含 context 与两个 required）、准确 offsets、all_of relation。
3. Prompt 写清楚 `gate_applicable` 是 server-side caller input，**不是 model field**；不得输出它或让任何模型值声称 applicability。
4. 保留 Phase2 的 mention/relation/quote/offset/coverage/role 约束、server-owned field 禁止、不得为了 schema 虚构 mention、uncertainty guardrails；未改其他旧 Prompt 规则或 canonical constraint 语义。
5. 新静态测试（`r2c01a-phase2-r1-contract-fixes.test.mjs`）验证：
   - 基础 shape block 不含 `operation_intent`；
   - 条件 rule 与两处 omission sentence 一致；
   - 条件示例可 JSON.parse、完整等于 R3 D03 IR，且有完整 six-field mentions/all_of relation；
   - 示例经 test-only evaluator 为 resolved（仅 fixture 自检，不是真实模型验证）；
   - Prompt 仍包含 server-owned field 禁止与不虚构/不强制确定性 guardrail。
   
**边界：** 这些是静态 Prompt contract 测试，不冒充真实模型语义验证；本轮没有调用真实模型。

## 3. P1-02 — gate applicability 显式调用方输入

### 3.1 实现

- `mvp1/src/output-validator.mjs` 新增导出
  `isOperationIntentGateApplicable(requirement)`：适用条件与**现有生产 gate** 同一判定：
  `requirement.clarity === 'clear'` 且 `specsForConstraint(requirement.hard_constraints)` 含 `no_reencode`。不读取 `gate_applicable` 模型字段，不读 operation_intent 内容。
- `mvp1/src/matcher.mjs`：
  ```
  const gateApplicable = isOperationIntentGateApplicable(parsed?.requirement);
  const shape = validateModelShape(parsed, { query: q, gate_applicable: gateApplicable });
  ```
  这正是旧 gate 在 norm/ground 前使用的同一 clarity/no_reencode 适用条件；**原文 q** 来自 `validateNeed` 的 trim 后 q，传给 Validator 做 quote/offset/grapheme。没有改旧 gate、grounding、candidate 排序或 Evidence 路径；旧 block 未动。没有调用新 evaluator。
- `validateModelShape(raw, options)`：
  - 如存在 `operation_intent` 或 caller 指定 `requireOperationIntent:true`，必须显式给 boolean `gate_applicable`；缺失 → `OPERATION_INTENT_GATE_APPLICABLE_REQUIRED`，**没有默认 true**。
  - `gate_applicable===true`：做 field ownership 校验，随后按原 query 结构校验；`operation_intent` 合法时加入 normalized requirement；不产生 resolution/authority。
  - `gate_applicable===false`：可选 IR 被忽略，不执行 ownership/contract 校验，不输出到 normalized requirement，也不生成 `operation_intent_validation`。这保持普通请求的旧结果。 
  - `requireOperationIntent:true` 仍是 caller opt-in（gate true 时缺失 IR → `OPERATION_INTENT_MISSING`）。
- `mvp1/src/operation-intent-contract.mjs`：
  - `gate_applicable` 无默认值；非 boolean → `OPERATION_INTENT_GATE_APPLICABLE_REQUIRED`（failure_layer `MISSING_INPUT`）。
  - `gate_applicable=false`：短期 passthrough/忽略结构验证，和 Phase1 NOT_APPLICABLE 语义一致。
  - `gate_applicable=true`：要求 IR/ownership/结构。
  - `gate_applicable` 加入 server-owned forbidden set，模型在 requirement/IR 内自报它会得到 `OPERATION_INTENT_SELF_REPORTED_SERVER_FIELD`。
- **不改旧 gate 对缺失 IR 的既有行为**：Matcher 不把 `requireOperationIntent` 设为 true；当 gate=true 但模型省略 IR，`validateModelShape` 仍走旧路径（旧 operation_scopes 规则不变），不会自动 resolved 或产生 `operation_intent_resolution/authoritative`；直接调用 `validateOperationIntentContract(...,{gate_applicable:true})` 则报告 `OPERATION_INTENT_MISSING`，说明新合同本身的要求。这个冲突被记录而不偷偷替换旧 gate（见 §6）。

### 3.2 新增测试（7 个 R1 tests 中 P1-02 相关部分）

- gate predicate 对 clarity/no_reencode 的 true/false；alias `不能转码`；忽略模型 `gate_applicable`。
- 普通请求省略 IR：旧候选结果不变。
- 普通请求意外返回合法 IR、或坏到 `version:999, mentions:"not-an-array"` 的 IR：matchNeed 结果与 baseline 完全一致（deepEqual）。
- 普通请求 model `requirement.gate_applicable=true` 不能打开 gate。
- 热适用请求 + 合法 IR：通过 validation，normalized requirement 含 IR。
- 热适用请求 + invalid quote：`QUOTE_MISMATCH`，matchNeed 拒绝 `INVALID_SHAPE`。
- 热适用请求 + 缺失 IR：contract 直接返回 missing；`validateModelShape`+matchNeed 保留旧 gate 行为，不产生新 authority。
- 模型在 applicable requirement/IR 自报 `gate_applicable:false` 会被 server-owned 字段拒绝，不能关掉实际 gate。
- `validateNeed` trim 后的 q 作为 quote/offset 来源；模型重写 task 不影响 quote 验证；padded 用户输入会先 trim。
- 静态 source 检查 matcher/output-validator/contract 不调用 `evaluateOperationIntent`；matcher 显式调用 `validateModelShape(parsed,{query:q,gate_applicable:gateApplicable})`；Phase1 evaluator 未进入生产调用链。
- 该独立测试只验证 contract/predicate/matcher 接线，不宣称新 evaluator 已生产启用。

## 4. P2-01 — quote maxLength 核实（保留，有已接受依据）

结论：**保留 `quote.maxLength=1500`，但补充来源注释与测试；不是任意数字，没有新增其他数字限制。**

依据：

- `mvp1/src/matcher.mjs:13-15`：`validateNeed` 先 `input.trim()`，`if (q.length > 1500) throw MatchInputError`；有效 query 上限是 1500 个 UTF-16 code units。
- `mvp1/src/views.mjs:16`：表单 textarea 的 `maxlength="1500"`。
- `mvp2/MVP2_2_R1_MATCHING_QUALITY_EVALUATION_REPORT.md:35`：历史验收说明 `validateNeed()` 要求 trim 后 3–1500 字符。
- 因为合法 mention 的 `quote === q.slice(start,end)`，任何合法 quote 长度天然 ≤1500；这里保留的上限只是已接受输入域，不是新增对合法输出的约束。

Schema 变更：没有改 1500；在 `match-output-schema.mjs` 的 quote 属性前增加来源注释，保留 `minLength:1,maxLength:1500`，R3 的非空要求、exact quote、UTF-16 offset、grapheme、coverage、role 规则未变。

新测试：quote schema 仍 `minLength=1,maxLength=1500`；`validateNeed('字'.repeat(1500))` 接受、`1501` 抛 `BAD_INPUT`；trim 行为验证。若审查不认为该 accepted query ceiling 足够，可在下一轮移除，但本轮有真实接受约束依据而非猜测。

## 5. P2-02 — 生产源码基线证据

新增 [baseline evidence JSON](acceptance/mvp2_2-r2-c01a-phase2-r1-baseline-evidence.json) 是逐文件机器可读证据，含 `baseline_recovery`（方法/锚点/可信边界）、`files[*].phase2_before`、`phase2_version`、`phase2_r1_final`、两条完整 unified diff、增删行数、`unrelated_modifications`、`production_behavior_effect`。

### 5.1 逐文件哈希与行数

| 文件 | Phase2 前基线 | Phase2 `7d800` | Phase2-R1 final | baseline→Phase2 增/删 | Phase2→R1 增/删 |
|---|---:|---:|---:|---:|---:|
| `mvp1/src/match-output-schema.mjs` | 117 / `398e9ebd…` | 193 / `bc064aa4…` | 196 / `c3210d6f…` | 76 / 0 | 3 / 0 |
| `mvp1/src/output-validator.mjs` | 132 / `6736ae3d…` | 195 / `75817a29…` | 222 / `a27ea9c0…` | 67 / 4 | 55 / 28 |
| `mvp1/src/prompt.mjs` | 61 / `77296178…` | 75 / `b94cb1c0…` | 88 / `19365462…` | 14 / 0 | 21 / 8 |
| `mvp1/src/matcher.mjs` | 128 / `4a62ca5a…` | 132 / `9ac91877…` | 133 / `2408c271…` | 5 / 1 | 7 / 6 |
| `mvp1/src/operation-intent-contract.mjs` | **ABSENT**（Phase2 新文件） | 413 / `c42ef037…` | 433 / `90c486b4…` | — | 32 / 12 |

全量 SHA-256（报告使用前缀在上表，完整值在 evidence JSON；最终文件完整值）：

- schema `c3210d6fce353045487a13561937b10be0444a2ceca872805c0670c340635092`
- output-validator `a27ea9c038946c81a31036bd51f611dbb44d2c016073bda902eba4ca6aa1a046`
- prompt `19365462ccd5e2c2f98482af154d0ff07b0537e7181c4660aeba382b35ddfd9a`
- matcher `2408c271503c9e2430cf01dd6cefd66327ca0994b8b7162a0ec48859292db9d6`
- contract `90c486b45813f5e1eb1e54bde0c9e4babd1a1d12568e94001007fbff6f59310f`
- Phase2 old focused test（R1 更新）`58ce1027d0126ec871484c5a0ca7a22d53802ffbb8f06477b7c3fa3534c0504f`

### 5.2 baseline 如何恢复、可信边界

- Phase2 前这些 mvp1 文件是未跟踪的本地源码，本地 Git 没有对应 blob/commit；remote parent 只有 Phase1 review 内容，**不包含**它们。没有伪造历史 commit，也没有把报告自述当外部证据。
- 恢复方法：从 immutable Phase2 commit `7d800` 取完整 post-Phase2 文件，**精确反向移除 Phase2 的已知编辑**（schema：Phase1 import、IR schema block、operation_intent property/comment；output-validator：contract import、ownership/Phase2 block、extra return metadata、REQ_KEYS change、JSDoc/signature 改动；prompt：import、example block、新增段落；matcher：Phase2 comment 与调用改动），逐份得到 pre-Phase2 文本，并验证哈希：
  - schema/output-validator/matcher 的重建 SHA 分别与 **R3 audit 文件** `mvp2/MVP2_2_R2_C01A_PHASE0_R3_LEGACY_SOURCE_AUDIT_EVIDENCE.md` 第 23/22/24 行一致（该 audit 文件在 commit `7f6fdc25…`；文件 SHA `674e935b…`）。
  - prompt 重建 SHA 与**Phase2 前已存在的本地** R1 acceptance JSON `mvp2/acceptance/mvp2_2-r2-c01a-r1-operation-intent-fix.json` 第 99 行 `sha256_after:77296178…` 一致（该 JSON 文件 SHA `c356e100…`）。该 JSON 不在任何本地 review branch commit 中，**没有 independent remote anchor**；因此在 fresh remote checkout alone 下，prompt baseline text 不能独立重放，本报告明确标为 **`BASELINE_NOT_INDEPENDENTLY_REPRODUCIBLE`**（本地重建仍 hash-match；不猜测）。
- baseline evidence JSON 的 `files[*].phase2_before.state` 对四文件为 `RECONSTRUCTED_PRE_PHASE2_FROM_7d800_DIFF`；其 `hash_matches_pre_phase2_record:true`；`operation-intent-contract` 为 `ABSENT_BEFORE_PHASE2_NEW_FILE`（新文件，无 pre-image）。 
- 可验证 diff：evidence JSON 每文件有 `phase2_before_to_phase2.unified_diff`（从重建 preimage 到 commit `7d800`）和 `phase2_to_phase2_r1.unified_diff`（`7d800` 到最终 working file），均 `a/<path> b/<path>` 标签；`git diff --no-index --numstat` 对应上表增删；reviewer 可用 commit `7d800` 文件反向应用第一条或从基线正向应用验证。
- 基线可信边界：重建依赖“Phase2 commit 与后续反推明确列出了其全部编辑”这一事实，并与既有哈希锚一致；没有原始 immutable blob 可供完全独立重放。除上述 prompt anchor 限制外不伪造证据；若要求从上游独立获取 baseline commit，本工作区不存在该 Git 对象。

### 5.3 是否无关修改 / 实际生产影响

所有 evidence `unrelated_modifications:false`；R1 的编辑仅限四项授权：

- schema：仅 quote 来源注释（不改 1500、不新增数值限制；schema 行为 Phase2 既有）。
- output-validator：显式 gate 输入/忽略 false 的逻辑；无 evaluator/gate/grounding 调用。
- operation-intent-contract：gate boolean 必填、false passthrough、模型 gate 字段拒绝；仍不调用 Phase1 evaluator。
- prompt：仅修基础示例、条件规则/示例和 `gate_applicable` 禁止；旧规则/canonical 未改。
- matcher：计算并传 gateApplicable 与 query；旧 gate 条件/grounding/候选逻辑未变。

## 6. 测试（实际执行）

使用 bundled Node v24.22.3（系统 Node20 无 node:sqlite，不能跑旧 suite）：

| 命令 | 实际结果 |
|---|---|
| `node --test mvp1/tests/r2c01a-phase2-r1-contract-fixes.test.mjs` | **7/7 PASS**, 0 fail, 0 skipped |
| `node --test mvp1/tests/r2c01a-phase2-operation-intent-contract.test.mjs` | **12/12 PASS**, 0 fail, 0 skipped |
| `node --test mvp2/tests/operation-intent.test.mjs` | **15/15 PASS**（含 91 Golden + 14 Phase1 property） |
| `node --test mvp1/tests/r2c01a-r1-operation-intent.test.mjs` | **13/13 PASS** |
| `node --test mvp0/tests/*.test.mjs mvp1/tests/*.test.mjs mvp2/tests/*.test.mjs` | **202/202 PASS**, 0 fail, 0 skipped |
| `pnpm test`（bundled Node PATH；本轮直接运行） | **202/202 PASS**, 0 fail, 0 skipped |
| `pnpm test`（PNPM_HOME/XDG 指向 /tmp 的隔离方案） | **202/202 PASS**, 0 fail, 0 skipped |

- 202 = 原 168 + Phase1 15 + Phase2 12 + Phase2-R1 7（新）。Phase1 Golden 91/91 与 14 性质测试包含在 Phase1 15 中。
- 此前 Phase1/Phase2 原始 sandbox 失败记录保留：直接 `pnpm test` 曾报 `ERR_PNPM_PRIVATE_INSTALL_CREATE`（无法创建 `/Users/wang/Library/pnpm/package-manager-store/...`，未运行测试）。本轮在同一 bundled Node PATH 下直接 pnpm 也成功 202/202，且 /tmp 隔离方案同样通过；未修改 pnpm 配置。此前 `/tmp/maisland-phase2-pnpm-direct.out` 的失败日志仍在（历史记录，不冒充本轮结果）。
- 未改任何旧断言来得到 PASS；Phase2 test 更新仅为显式 `gate_applicable:true` 适配新必填接口，并新增 gate-required/true 条件。 
- 未执行真实模型/GNA/Phase6；本轮的 prompt 测试仍只是静态 contract 检查。

## 7. 差异、残余风险与未解决

1. **旧 gate 缺失 IR 行为保留**：matcher 不设 `requireOperationIntent`；gate=true 且 IR 缺失时不报新 IR 错误、沿用旧 operation_scopes gate；直接 contract 调用才报告 `OPERATION_INTENT_MISSING`。这是按授权“不得改变旧 gate 缺失 IR 既有行为”的明确处理；Phase4 迁移前新契约在 missing IR 上没有生产强制力。若审查期望不同，需要新授权改变旧 gate。
2. **gate 适用性的输入**：与旧 gate 相同，使用 `requirement.clarity === 'clear'` 和经 `specsForConstraint` 解码的 `hard_constraints` no_re (这些是 server 校验的 requirement 字段；不是 model `gate_applicable`、不是 IR 内容)。原始 q (`validateNeed` trim 后) 用于 quote/offset。没有用原始 q 的新关键词规则去另造 applicability，以免偏离旧 gate。
3. **新 evaluator 仍未进入生产**：matcher 仅把 query/gate 传给 Phase2 structural validator；不调用 Phase1 `evaluateOperationIntent`。evaluator 只在测试 adapter 中调用。仍无 `operation_intent_resolution` 生产输出，无新 authority。
4. **P1-02 not-applicable**：可选 IR（包括 malformed）被完全忽略，与旧路径结果一致；这满足“不适用时不得把额外 IR 当作需新契约校验的生产输入”。代价是 gate=false 时不会报告 IR 质量问题（旧行为保留）。
5. **P2-01**：保留 1500 的依据是 accepted `validateNeed`/views 上限，不是 R3 的显式数字条款；已如实记录。没有换数字/新增其它限制。
6. **P2-02 prompt baseline 的独立 remote anchor 不存在**（本地 R1 acceptance JSON only），已标 `BASELINE_NOT_INDEPENDENTLY_REPRODUCIBLE`；其它三份 baseline SHA anchors 在 committed R3 audit。`operation-intent-contract` 在 Phase2 前不存在。
7. **Base branch 不完整**：本轮新 commit 仍从 Phase2 commit 7d800 增量；该分支只有 Phase1/Phase2/Phase2-R1 作者文件，不含 mvp1 production dependency closure/test helpers。克隆后 standalone Phase2-R1 test 仍缺 `mvp1/src/constraint-definitions.mjs` 等依赖；本地完整工作区全量通过不能冒称 branch-only 可复现。
8. **IR-05 P1 仍 OPEN、IR-03/06/07 未解决**；Phase3 Shadow、Phase6 真实模型/GNA、生产 Matcher gate、Evidence operation scope、部署/启用均未做；本轮无新数值阈值或风险接受。
9. 本轮没有修改 Phase1 evaluator、R3 Golden、canonical definition、DB、Evidence、`.env.local` 或模型选择配置。

## 8. GitHub 发布信息

- Review branch：`review/mvp2-2-r2-c01a-phase2-r1-contract-fixes`
- Parent：`7d80074b59c42273d02a4204a1b4a78fa30a1395`（Phase2 被审 commit；其 parent `b46d80a4…`）
- Remote main before/after：`4408f53e44fd022897c2114587c8da8213cec19d`（未变）
- 旧 review branches 不变：Phase0 `fce27b42…`、R1 `f4ea0218…`、R2 `b6ab3e37…`、R3 `7f6fdc25…`、Phase1 `b46d80a4…`、Phase2 `7d80074b…`
- 本报告自身位于 commit 中，无法自包含自身 SHA/该 commit 的 SHA；immutable commit SHA、commit 页面和 blob/raw links 以本轮交付消息为准（GitHub 由该 commit 引入）。新建 commit，不覆盖 Phase2 commit；不创建 PR、不 merge、不打 tag。

**本次相对 Phase2 commit 的文件（完整清单）：**

- 修改：`mvp1/src/match-output-schema.mjs`、`mvp1/src/output-validator.mjs`、`mvp1/src/operation-intent-contract.mjs`、`mvp1/src/prompt.mjs`、`mvp1/src/matcher.mjs`、`mvp1/tests/r2c01a-phase2-operation-intent-contract.test.mjs`
- 新增：`mvp1/tests/r2c01a-phase2-r1-contract-fixes.test.mjs`、`mvp2/acceptance/mvp2_2-r2-c01a-phase2-r1-baseline-evidence.json`、`mvp2/MVP2_2_R2_C01A_PHASE2_R1_CONTRACT_FIXES_REPORT.md`
- 本报告 + evidence JSON 的最终文件 SHA 与具体增删统计在下一次交付消息列出；evidence JSON 内已列 5 份 source 的完整 hashes/diff。

## 9. 最终状态

**`READY_FOR_INDEPENDENT_REVIEW`**

四项定向修订已完成、测试通过、基线证据（含其可信边界）已交付、GitHub review branch 发布后等待 ChatGPT 独立审查。不得据此启动 Phase3、生产 gate 迁移、真实模型调用或生产启用。
