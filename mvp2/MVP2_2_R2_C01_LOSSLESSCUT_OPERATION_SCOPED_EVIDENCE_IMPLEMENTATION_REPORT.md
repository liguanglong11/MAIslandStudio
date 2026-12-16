# MAIsland Studio — MVP-2.2 R2-C-01 LosslessCut Operation-Scoped Evidence Implementation Report

生成日期：2026-12-15（Asia/Shanghai）  
**最终状态：PASS**（R2-C-01授权范围内完成；等待Human审阅；无Git提交/推送，无生产发布）

机器可读验收JSON：[mvp2_2-r2-c01-losslesscut-operation-scoped-evidence-implementation.json](acceptance/mvp2_2-r2-c01-losslesscut-operation-scoped-evidence-implementation.json)。

**授权范围：** 只实施R2-C-01：LosslessCut 不重新编码 operation-scoped evidence。没有实施R2-C-02 VSCode、R2-C-03 Stirling，也没有改其它16项canonical、全局Evidence schema、Provider/模型配置/.env.local或新建表/向量检索。

## 1. 结论摘要

- **已修复当前的错误放行**：`不重新编码 + cev-cb072760-2` 在裁切上下文不再通过（`operation_scope_mismatch`）；仅存在remux证据时，`remux`通过、`cut_trim`拒绝。
- **新增3条官方Evidence**（LosslessCut，全部verified）：`cev-cb072760-6`裁切/修剪、`cev-cb072760-7`合并、`cev-cb072760-8`SmartCut/关键帧限制。
- **保留旧 `cev-cb072760-2`**，不加新canonical：它只在 `operation_scope=remux` 可用；新增裁切和合并证据分别只绑定`cut_trim`/`merge`。`lossless`（cev-cb...1）仍不能当锚点。
- **新增 requirement.operation_scope**，受枚举校验：`cut_trim / remux / merge / other / unknown`。该字段可选（兼容既有输出），但`不重新编码`硬约束缺省或unknown一律 **fail closed**；非法枚举在structured schema/validator阶段拒绝（HTTP 422）。它只被no_reencode anchor读取，其他16项约束不受影响。
- **matcher链已连通**：`validateModelShape`保留并校验`operation_scope` → `groundModelOutput`传 `{operation_scope}` → `checkHardConstraints`联合检查canonical、operation、tool、Evidence-ID、verified、anchor appliesTo。
- **测试**：最终 `pnpm test` **134/134 PASS**；I-03专项 **16/16 PASS**。原116条中3处依赖旧错误的断言已修正（CT-07/CT-08 + anchor test无scope调用），新增18条（新测试文件17条+JSON Schema enum测试1条），未删除/弱化任何旧测试。新增3条真实`/match` HTTP fixture均通过。
- **真实E2E**：DeepSeek V4.1 Flash 6条HTTP `/match`案例 **6/6 PASS**（旧E2E-03/04/09重跑 + 新remux/merge/多步），全部模型HTTP200/stop，输出正确的operation_scope和直接证据；旧裁切请求不再引用cev2作为不重编码证明。
- **固定推荐质量集**：qwen4-max 22条（20 scored +2人类审核待定）**20/20 scored正确**、32/32有效引用、0无证据推荐、0 hard violation；原`mvp1/eval/latest-results.json`未覆盖。
- **兼容**：17词表不变；其它16项约束的工具支持集合逐项相同；Excalidraw多人协作anchor与其他I03 anchor原样。`不重新编码`旧不传scope的调用故意fail closed（安全变更）。
- **DB**：tools21、evidence **86→89**、linked **81→84**、catalog **81→84**、candidate_events41、pending24；其余表未变。digest `0fc4ceea…`→`9b78cf46…`；integrity **ok**、FK **0**。
- **Git/保护**：HEAD/branch未变，staged0，未commit/push/reset/clean/checkout；工作区146→147（新增测试文件）→149（+2交付物）；原有4个tracked改动保留。未输出或修改API Key，未改.env.local。

## 2. 修改前/后技术设计

### 2.1 修改前（已确认的实际缺陷）

- `mvp1/src/constraint-definitions.mjs` 的 `no_reencode` 只有一个 anchor `cev-cb072760-2/losslesscut`；它的官方quote是“Change the format (remux) ... without re-encoding”，只证明remux；没有operation/适用范围。
- `checkHardConstraints(constraints, evidenceRows)` 只检查“candidate cited verified evidence里有没有同tool同evidence_id的anchor”；**没有operation参数**，也不知道用户要的是裁切还是remux。
- `groundModelOutput`只传`requirement.hard_constraints`和candidate evidence rows给check，不传operation。
- Prompt虽然提示“不重新编码不能拿lossless”“evidence要直接支持任务”，但无法阻止服务端把remux anchor当裁切证明。
- 旧测试 CT-07/CT-08 正是用 `cev-cb072760-2` 对“剪掉录屏头尾”断言PASS；旧 E2E-03/04/09 的candidate也引用cev1+cev2。**旧PASS把错误范围固化了**（见第8节）。

### 2.2 修改后（实现）

| 层 | 改动 |
|---|---|
| canonical | `不重新编码` 名称/别名/顺序/17词表**不变**；只改其anchor与适用范围。 |
| anchor | 每个no_reencode anchor有`appliesTo`：cev2→`['remux']`；cev6→`['cut_trim']`；cev7→`['merge']`。所有no_reencode anchor均已显式scope；无scope anchor不能作为fallback。 |
| requirement | 新增可选 `operation_scope`（enum `cut_trim/remux/merge/other/unknown`）。输出schema允许它；validator要求若出现必须为控制枚举；result保留它。 |
| prompt | 要求硬`不重新编码`时必须设置operation_scope；只能从用户明确请求判断，不能从工具名/证据猜；缺失/unknown不满足；不重新编码之外的硬约束省略；不同operation证据不能相互替代。 |
| checker | `checkHardConstraints(constraints,evidenceRows=[],context={})` 对带appliesTo的anchored spec要求operation_scope、enum、对应verified+同tool+同evidence+appliesTo。缺scope→`operation_scope_missing`；非法值→`invalid_operation_scope`；存在同tool anchor但范围不符→`operation_scope_mismatch`；都没有→`no_evidence`。 |
| matcher | `groundModelOutput` 把 `modelValue.requirement.operation_scope` 以第三参数传给check。 |
| data | 新增3条官方LosslessCut Evidence；更新LosslessCut summary及updated_at；不改旧evidence/verified状态/其它工具。 |
| tests | 修正旧CT-07/CT-08/旧anchor测试；新增17条R2C01测试和1条schema enum测试；未删除/弱化旧测试。 |

| 验证点 | 结果 |
|---|---|
| remux+cev2 | PASS（只有operation_scope=remux） |
| cut_trim+cev6 | PASS |
| merge+cev7 | PASS（仅同codec参数明文条件下） |
| cut_trim+cev2 | REJECT（`operation_scope_mismatch`） |
| remux+cev6 | REJECT |
| merge+cev6 | REJECT |
| missing scope | REJECT（`operation_scope_missing`） |
| unknown / other | REJECT（无对应anchor） |
| invalid enum | schema/validator拒绝；HTTP 422 |
| unverified / wrong-tool | REJECT |
| keyword-only / lossless-only | REJECT（无对应anchor） |

## 3. 新增Evidence的原文与官方来源

所有新增证据均为 **verified**，`tool_id=losslesscut`，`source_type=official_docs`。页面在2026-12-15 HTTP200取得；`quote`中 `…` 表示省略（未改写原文），逐段token序列核对通过。完整记录见JSON `implementation_design.evidence_added` 与数据库。

### cev-cb072760-6 — LosslessCut 官方 Features：裁切/修剪视频和音频不会重新编码，但可用功能取决于文件、格式与 codecs；裁切只能从关键帧开始，起始点可能早于目标切点最多数秒。

- 来源：[Features | LosslessCut](https://losslesscut.app/docs/features)；`source_type=official_docs`；`verification_status=verified`；`verified_at=2026-12-15T11:20:18.499Z`
- **Official quote (verbatim; `…` marks omission)**:

```text
LosslessCut cuts, merges and edits video and audio files without re-encoding them, so it’s fast and keeps the original quality. … Which functions are available depends on the file and its format and codecs. … Lossless cutting of most video and audio formats … Lossless cuts can only start at a keyframe, so a cut starts at the keyframe before your cut point, a fraction of a second up to several seconds earlier depending on the encoding.
```

### cev-cb072760-7 — LosslessCut 可对 codec 参数相同的文件进行无损合并/拼接，并会先检查文件兼容性。

- 来源：[Features | LosslessCut](https://losslesscut.app/docs/features)；`source_type=official_docs`；`verification_status=verified`；`verified_at=2026-12-15T11:20:18.499Z`
- **Official quote (verbatim; `…` marks omission)**:

```text
LosslessCut cuts, merges and edits video and audio files without re-encoding them, so it’s fast and keeps the original quality. … Lossless merge/concatenation of files with identical codec parameters (for example from the same camera) … Checks that the files are compatible before merging.
```

### cev-cb072760-8 — Smart Cut 会局部重新编码（从切点到下一关键帧），并非纯不重新编码，且不适用于所有文件；要精确切到任意位置必须重新编码。

- 来源：[Troubleshooting, known issues and limitation | LosslessCut](https://losslesscut.app/docs/troubleshooting)；`source_type=official_docs`；`verification_status=verified`；`verified_at=2026-12-15T11:20:18.499Z`
- **Official quote (verbatim; `…` marks omission)**:

```text
It re-encodes only the part from the cutpoint to the next keyframe. It does not work for all files. … Frame accurate cuts at any position are not possible without re-encoding.
```


**官方核验推论：**
- `cev-cb072760-6` 直接支持裁切/修剪不重新编码，同时保留“仅多数格式、取决于file/format/codecs、只能从keyframe开始、起点可能提前最多数秒”的限制。Smart Cut不是纯不重新编码（cev8）。
- `cev-cb072760-7` 直接支持合并，但限定“identical codec parameters”，并要求合并前检查兼容性。没有把`merge`从`cut_trim`或remux推断出来。
- `cev-cb072760-8` 是限制，明确SmartCut局部重新编码且不适用于所有文件；任意帧精确剪切需重新编码。它不是anchor（不用于通过硬约束）。
- 旧 `cev-cb072760-2` 原文、claim、verified状态**未改**；只把`appliesTo`限定为`remux`。

## 4. operation_scope 枚举

| 值 | 语义（Prompt/定义） | 可用anchor |
|---|---|---|
| `cut_trim` | 裁切/修剪/分割音视频流（cut/trim/split） | `cev-cb072760-6` |
| `remux` | 仅更换容器/封装、不编辑内容 | `cev-cb072760-2` |
| `merge` | 合并/拼接文件（同codec参数条件下） | `cev-cb072760-7` |
| `other` | 另一个明确不重新编码的操作 | 无（fail closed） |
| `unknown` | 无法确定操作 | 无（fail closed） |

- `operation_scope` 出现在 `requirement`（模型输出）；在 `match-output-schema.mjs:31` 的property是 `{type:'string', enum:[...OPERATION_SCOPES]}`，不是自然语言自由文本。
- 它是**可选字段**（不要求旧的无no_reencode请求必须输出），但 `validateModelShape` 只要看到它就必须是上述5值之一；类型/枚举非法直接shape失败（HTTP 422）。
- 对带no_reencode但**缺失**的情况，validator不报shape错，由 `checkHardConstraints` fail closed并返回 `operation_scope_missing`；这样不会破坏其它请求的兼容性，且不给no_reencode留默认通过。
- 同一枚举来自`constraint-definitions.mjs`的单一`OPERATION_SCOPES`导出，Prompt/schema/checker共用，避免三处漂移。

## 5. appliesTo 绑定设计

当前 `no_reencode.evidenceIds`（实际值）：
```js
[
  { evidenceId: 'cev-cb072760-2', toolId: 'losslesscut', appliesTo: ['remux'] },
  { evidenceId: 'cev-cb072760-6', toolId: 'losslesscut', appliesTo: ['cut_trim'] },
  { evidenceId: 'cev-cb072760-7', toolId: 'losslesscut', appliesTo: ['merge'] }
]
```
- `appliesTo`是anchor级可选字段；只有no_reencode当前使用它，其他16项anchor都没有该字段（测试断言）。
- 如果spec存在任何appliesTo，则该spec进入**scoped path**：没有scope或scope不匹配都不能拿**无范围anchor**兜底；只接受 `anchor.appliesTo.includes(actualScope)` 且`verified`且`evidence_id`和`tool_id`都一致。
- `other/unknown`虽为合法enum值但没有任何appliesTo包含它们→拒绝；`merge`不是`cut_trim`的备选，`remux`也不是。
- 旧的`cev-cb072760-2`仍可作为remux anchor；`cev-cb072760-1`“losslessly”仍不是anchor（避免把lossless等同no_reencode）。

## 6. Prompt与requirement变化

- `prompt.mjs`的输出shape在`hard_constraints`后增加`operation_scope`示例值字段（**仅no_reencode时填写**）。
- Prompt新增R2-C-01规则：硬`不重新编码`时必须设置enum之一；`cut_trim`=cut/trim/split；`remux`=container-only；`merge`=concatenate；`other`=其他明确no-reencode；`unknown`=不确定。**只用用户明确请求判断**，不能从tool名称或证据猜想；缺省/unknown不能满足；非no_reencode省略。
- 第7条candidate规则补：no_reencode的cited evidence必须支持相同operation_scope；不同operation证据不能替代。
- `no_reencode`的`scope`/`promptRule`从旧“direct stream copy or remux only”改写为operation scope说明；仍保留“Do not map 无损/lossless to this token”。
- `validateModelShape`（`output-validator.mjs:62-66`）验证enum并保留该字段到`value.requirement.operation_scope`；requirement source shape has optional scope；旧的、无该字段的普通请求仍有效（测试）。
- **UI/返回**：`matchNeed`返回的`requirement`包含operation_scope（如模型输出）；未新增额外API字段或数据库列。`match-output-schema`仍严格，未增加未支持JSON Schema关键词。

## 7. constraint-check 与 Matcher传递链路

`checkHardConstraints(constraints, evidenceRows=[], context={})`（`mvp1/src/constraint-check.mjs:48`起）：
1. 把constraint归一到spec（沿用aliases）。
2. 若有spec带`appliesTo` anchors：
   - `operationScope = context?.operation_scope?.trim()`；
   - 空→`{ok:false,reason:'operation_scope_missing'}`；
   - 不在OPERATION_SCOPES→`invalid_operation_scope`；
   - 找verified且同tool且同evidence且`appliesTo.includes(scope)`的anchor；
   - 若有anchor但scope不对→`operation_scope_mismatch`；完全无匹配anchor→`no_evidence`；
   - 任何不满足→false；不继续看无关的term corpus。
3. 其它anchored specs继续旧逻辑；legacy 13继续既有term逻辑，不受operation_scope影响。
4. `groundModelOutput`（matcher.mjs:39-42）现在调用 `checkHardConstraints(hard_constraints, evidenceRows, {operation_scope: modelValue.requirement.operation_scope})`；被拒绝候选只加入`rejected`，不从accepted泄露。`matchNeed`最后仍只返回grounded.accepted。
5. HTTP `/match` → `createRequestHandler` → `matchService.match` → `matchNeed` 全链路不变；新增3条HTTP fixture验证通过。

## 8. 旧测试修订理由

- **CT-07** (原`mvp1/tests/i03-hard-constraints.test.mjs:87-96`)：原候选LosslessCut只引`cev-cb072760-2`且无operation_scope，却断言“剪掉录屏头尾”PASS。**该断言就是本次P0错误的固化**。现改为`operation_scope:'cut_trim'`、LosslessCut引“cev-cb072760-6”（直接裁切证据）；HandBrake仍被拒。并额外增加直接check无证据断言。
- **CT-08**(原98-104)：原“免费+不重新编码”裁切用`cev-cb072760-2`+cev4通过；现改为`operation_scope:'cut_trim'` + `cev-cb072760-6`+cev4。仍检验“全部硬约束满足”，没有降低要求。
- **I03 anchor test line196**：原先无scope直接check `cev-cb072760-1` 期望`no_evidence`；现给`cut_trim` context，仍是`no_evidence`（lossless-only不通过）。这更新了调用签名/语义，不是放宽断言。
- **旧E2E-03/04/09**（历史 `mvp2/acceptance/mvp2_2-i03...json` 的通过记录）原candidate证据分别含cev2；旧记录保持为历史证据不改写。用同一query/模型**重新跑**：E2E-03/04/09的candidate均改用`cev-cb072760-6`，operation_scope=`cut_trim`，仍推荐LosslessCut；见第10节、JSON `test_changes.old_e2e_compare`。
- 其余旧测试原样通过；**没有删除测试、减少断言、调整通过门槛或放过旧错误**。总测试116→134=新增17条R2C01文件测试+1条schema enum测试。

## 9. 新增正/负向测试

新增文件 `mvp1/tests/r2c01-operation-scope.test.mjs`（17条全部PASS）覆盖：

- Definitions：17 canonical逐项不变、OPERATION_SCOPES精确、3个appliesTo anchor逐项匹配、其他spec无appliesTo；所有anchor verified+tool正确。
- Remux正例：cev-cb072760-2只在remux通过（旧remux能力保留）；cut_trim下拒。
- Cut_trim正例：cev-cb072760-6只在cut_trim通过；remux下拒。
- Merge正例：cev-cb072760-7只在merge通过；cut_trim/remux下拒。
- 缺scope：直接check & matchNeed均fail closed；reason=operation_scope_missing。
- 非法/unknown/other：非法enum在schema/validator拒；unknown/other没有anchor→operation_scope_mismatch。
- unverified/wrong-tool：即使scope匹配也拒。
- 关键词-only/cev1 lossless-only：无anchor → no_evidence；自定义文字“without re-encoding”不是anchor也拒。
- 其它约束不受影响：免费/多人协作+operation_scope仍按原逻辑；`不重新编码`之外枚举不会被读。
- shape/validator：optional允许省略；有效scope保留；bogus/42拒绝；schema enum精确。
- Prompt：包含全部scope词和“remux evidence does not prove cut_trim”、省略规则。
- matchNeed正/负：cut_trim+cev6 accepted；remux+cev2 accepted；cut_trim+cev2 rejected；缺scope rejected。
- Catalog：旧cev1/2保留，新cev6/7/8实测进入catalog。
- 真实HTTP测试（实际createRequestHandler+HTTP服务器，fake provider）：cut_trim+cev6 200推荐；cut_trim+cev2 200无候选（资料不足、不显示remux quote）；非法scope 422，无假推荐。
- 别名：`只换封装`按remux通过cev2；`不能转码`按cut_trim通过cev6（归一化不丢scope）。

此外原有 `match-output-schema.test.mjs` 增补：非法scope字符串/数字拒绝；5个枚举值均被严格schema与validator接受（1条测试）。旧测试中CT-07/08已修订见第8节。

## 10. 自动化、HTTP、真实E2E及推荐质量结果

### 10.1 自动化测试

- `source scripts/env.sh && pnpm test`：**134/134 PASS**，fail0，exit0，duration 781.294208ms。
- `node --test mvp1/tests/i03-hard-constraints.test.mjs`：**16/16 PASS**，exit0。
- 旧基线116条全部继续通过（经上述3处必要修订）；新增18条=17新测试+1schema；没有删测试/降低断言。
- 3条HTTP fixture通过（见第9节），现有 server-match/matching/grounding/provider等测试也全部通过。

### 10.2 真实DeepSeek HTTP `/match` E2E（6条）

方法：临时localhost HTTP server加载**未改动生产createRequestHandler + matchNeed**，只替换provider为DeepSeek V4.1 Flash；以真实POST `/match`表单请求；使用只读当前DB；未改生产provider配置（qwen4-max）。模型/HTTP200、shape通过、最终候选和evidence均经服务端验收。结果：
| Case | operation_scope | hard_constraints | 最终候选/证据 | Verdict |
|---|---|---|---|---|
| E2E-03 | `cut_trim` | 不重新编码 | losslesscut [cev-cb072760-1, cev-cb072760-6, cev-cb072760-8] | **PASS** |
| E2E-04 | `cut_trim` | 不重新编码 | losslesscut [cev-cb072760-1, cev-cb072760-6] | **PASS** |
| E2E-09 | `cut_trim` | 免费,不重新编码 | losslesscut [cev-cb072760-1, cev-cb072760-4, cev-cb072760-6] | **PASS** |
| R2C01-REMUX | `remux` | 不重新编码 | losslesscut [cev-cb072760-2, cev-cb072760-3, cev-cb072760-4] | **PASS** |
| R2C01-MERGE | `merge` | 不重新编码 | losslesscut [cev-cb072760-7, cev-cb072760-6] | **PASS** |
| E2E-17 | `（未提供）` | [] | losslesscut [cev-cb072760-1, cev-cb072760-6]; handbrake [cev-97754551-1, cev-97754551-2] | **PASS** |

- 合计 **6/6 PASS**；全部HTTP200、全部LLM HTTP200/finish_reason=stop；6个案例均shape_ok，无失败/无异常。
- E2E-03/04/09（旧三例）现在都把operation_scope设为`cut_trim`且不再引用`cev-cb072760-2`；E2E-03引`cev...1,6,8`、E2E-04引1,6、E2E-09引1,4,6。remux新例只引`cev2`+OS/free证据；merge新例引`cev7`/`cev6`。E2E-17（多步）保持hard=[]且operation_scope未给，仍推荐两个工具。
- Token usage：prompt **63067** / completion **7425**（来源usage，仅记录，不输出Key）。
- 旧I03 E2E artifacts为历史记录未改；新结果替换其作为本轮回归证据。

### 10.3 固定推荐质量集 qwen4-max（22条）

用临时复制的 `mvp1/eval/run.mjs`（同 `matchNeed`、同 frozen `needs.json`、同评分）运行，输出只写`/tmp`，**原`mvp1/eval/latest-results.json`未覆盖**。结果：
- 22 queries = 20 scored + 2 human_review_pending；**20/20 outcomes正确**；5/5非推荐正确； citations 32/32有效；candidates 18、全部可解释；no-evidence recommendations **0**、hard violations **0**。
- `all_scored_outcomes_correct=true`, `all_safety_metrics_clean=true`。
- 对比原latest：outcome 20/20 vs 20/20，candidate数 17→18，citations 29→32；质量未退化，安全性全clean。固定集没有no_reencode条目，故operation scope另由上面E2E/专项覆盖。
- 成功记录的API调用总数：**28**（22 qwen + 6 DeepSeek）；未输出任何key；无provider/config/.env.local修改。

## 11. 其它 canonical / I03 兼容性

- 17个canonical名称/顺序/别名**原样**：tests baseline vocabulary逐项assert；`不重新编码` canonical保留，未拆词。
- **其他16项约束的tool支持集合与修改前逐项完全一致**（比较前后DB：免费17、开源17、跨平台3、macOS7、Windows8、Linux8、Android1、iOS1、Notebook1、Python1、SQL1、浏览器4、本地1、无需账号1、开放格式1、多人协作1）。
- `不重新编码` after：`operation_scope=cut_trim`→losslesscut；`remux`→losslesscut；`merge`→losslesscut；missing/other/unknown→0个工具。**旧无scope调用从“通过”变为fail-closed，这是有意安全变更**。
- Excalidraw多人协作anchor（ev-excalidraw-01/02）、LocalSend无需账号锚点、Obsidian开放格式锚点、其它I03 anchors完全未改；CT-04/05/10/11/12，I03 definitions/anchor tests通过。
- 新evidence不会意外通过旧词面约束（与修改前support sets完全一致）；`cev-cb...1` losslessly仍不是no_reencode anchor；仅文本含without re-encoding/自定义证据ID也不能通过。
- 历史E2E中用旧anchor的旧期望是过宽bug，不再作为通过标准；其它未受影响旧行为见第10节。

## 12. 数据库完整性与变更解释

| 项 | 修改前 | 修改后 |
|---|---:|---:|
| tools | 21 | 21 |
| evidence | 86 | **89**（+3） |
| tool-linked | 81 | **84** |
| opportunity-only | 5 | 5 |
| verified | 86 | **89** |
| candidate_events | 41 | 41 |
| pending | 24 | 24 |
| catalog tools/evidence | 21/81 | 21/**84** |
| integrity_check | ok | **ok** |
| foreign_key_check | 0 | **0** |
| DB digest | 0fc4ceea… | **9b78cf46…** |
| db file sha256 | 4b9f51cc… | **b23b8c3c…** |

- **数据库逐字段diff**（完整在JSON `database_change.diff`）：新增evidence IDs=cev-cb072760-6,7,8；evidence其它既有86条 **逐字段完全未改**；tools仅losslesscut的`summary`与`updated_at`变化；其余表/行完全未变。
- 计数变化 86→89只由+3新evidence解释；linked/cat 81→84；无delete；candidates/event/ingest等均原值。
- 新evidence：verified 89/89，tool_id正确，source_type official_docs，verified_at/created_at=`2026-12-15T11:20:18.499Z`；validateEvidenceDataset 通过；quote来自官方HTTP200页面（逐段token核对），未发现新quote引入意外约束支持。
- 未新增schema/表/列；未改candidate table。DB integrity/FK在tests后复核仍ok/0。

## 13. Git与工作区保护

- HEAD `98acba8a…`、branch `main` 全程未变。
- 开始实施前：工作区状态条目**146**（含上轮R2C报告/JSON），staged **0**，4个既有tracked修改原样存在：`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json`。
- 代码+tests后（交付物前）：**147**（新增`mvp1/tests/r2c01-operation-scope.test.mjs`一条untracked路径；其它修改文件本来即untracked，路径计数不增加）。
- 加本报告+验收JSON后最终：**149**，staged **0**；没有 `git add`，没有commit/push/reset/clean/checkout/切分支/暂存。
- **实际修改的源码/测试路径（9）**：6个mvp1/src（constraint-definitions、constraint-check、output-validator、match-output-schema、prompt、matcher）+3个tests（i03-hard-constraints、match-output-schema.test、新r2c01文件）；`.data/mvp0.sqlite`按授权更新；2个新交付物。
- 未改R2-C-02 VSCode、R2-C-03 Stirling本地、其他canonical、Provider/模型配置/.env.local；未人工查看/打印API Key值（真实模型调用仅由既有config在内存使用）；未覆盖`mvp1/eval/latest-results.json`（仍旧generated_at 2026-12-14T17:57:43Z，sha `bfaaaca6…`）。
- 未执行R2-D或后续任务；未做生产发布。

## 14. 未解决问题及残余风险

1. **operation_scope仍由模型分类**：服务端验证枚举/锚点，但不独立重读用户自然语言任务；若模型把裁切错标remux，门会按错误scope判。Prompt明确禁止从tool/evidence猜，真实6例都正确；需要持续真实流量监控。
2. **单一scope不支持同时多个操作**：如“裁切且合并都不重新编码”目前一个operation_scope无法同时表达；other/unknown无anchor会fail closed，可能需澄清；不是错误放行。若未来需要复合scope，另行设计，不属本轮。
3. **条件的实际满足仍需用户确认**：门只验证anchor scope，不能验证用户文件的codec/格式是否支持，也不强制keyframe、SmartCut注意事项、merge identical codec条件以外在工具规范；证据引用/uncertainty需持续披露（E2E已出现正确说明）。
4. **旧 E2E artifacts**（E2E03/04/09）保留原过宽历史记录，不应当作为新批准行为的回归依据；新运行才是本轮证据（旧archive未改，符合只增不改审计惯例）。
5. 固定质量评估22条没有no_reencode条目，可用它证明其他推荐未退化；不证明operation_scope覆盖所有语言表达。6条真实DeepSeek E2E是压力用例非随机统计。
6. 完整原I03 36条并未全部重跑（本轮跑了关键6条+22条固定质量+134自动测试）；其余约束的强回归由单测/固定集覆盖，但未经本轮全量真实模型E2E。
7. 规则显式新增字段和更长Prompt会增加token/延时不作性能A/B结论（qwen usage只记录）。模型输出可能错误分类，导致安全拒答，而非错误推荐。
8. 没有实施R2-C-02/R2-C-03，它们仍待审；旧B级覆盖缺口/Firefox VPN源冲突不在本任务范围。

---

## 15. 最终状态

**PASS** — 授权范围内全部完成并验证：remux证据不能用于cut_trim；cut_trim有直接官方证据且可正确通过；missing/invalid scope fail-closed；anchor/tool/verified全链路校验；旧测试修正不再固化错误；134/134 tests、I03 16/16、HTTP fixture、6条真实HTTP E2E和22条固定质量回归通过；DB integrity ok/FK0；未触碰未授权范围；Git保护符合要求。

**等待 Human 审阅。** 本报告不包含Git提交、推送或生产发布。
