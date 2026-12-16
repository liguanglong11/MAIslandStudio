# MAIsland Studio — MVP-2.2 R2-C-01A-R1 Operation Intent Fix Report

生成日期：2026-12-15（Asia/Shanghai）  
**最终状态：PASS**（R2-C-01A 独立审查的两个 P1 已定向修复并验证；等待独立复审）

验收记录：[mvp2_2-r2-c01a-r1-operation-intent-fix.json](acceptance/mvp2_2-r2-c01a-r1-operation-intent-fix.json)。

**依据：** [R2-C-01A 独立审查报告](MVP2_2_R2_C01A_INDEPENDENT_REVIEW_REPORT.md)的 IR-01 / IR-02。  
**授权边界：** 仅修这两个 P1；没有修 IR-03/05/06/07，没有改其他16个canonical、Excalidraw/VSCode/Stirling、Evidence Schema、DB/Evidence、Provider/模型配置/.env.local；未调用真实模型API；未commit/push/reset/clean/checkout/切分支/暂存。只新增R1报告和验收JSON，并修改下文列出的4个代码/测试文件。

**实施前：** HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、branch `main`、工作区159、staged0；DB digest `9b78cf46…`、tools21/evidence89/linked84/verified89/candidate_events41/pending24/catalog84、integrity ok、FK0；全量原有155项通过。

## 1. 两个 P1 的根因

### R2C01A-IR-01：已识别操作 + 未覆盖额外操作被静默忽略

旧 `mvp1/src/operation-intent.mjs` 的 `UNCOVERED_OPERATION_RE` 只是一个固定名词/动作词表。`裁切并添加背景音乐，不重新编码。` 中：
- `cueHits` 能找到 `cut_trim`，所以入口提前得到 known；
- `UNCOVERED_OPERATION_RE` 没有“背景音乐”/phrase；
- 新派生返回 `{"kind":"known","scopes":["cut_trim"]}`；
- 模型声明 `["cut_trim"]` + cev6 后，`matchNeed` 以 `clarity=clear`、candidate LosslessCut、rejected0 接受。

根因不是单条词漏了，而是旧 parser 用“有已知 cue”代替了“所有动作都被覆盖”；仅补“背景音乐”一个词仍不能修复结构问题。

### R2C01A-IR-02：后置否定与常见析取同义词

旧 `hasNegationBeforeCue` 只检查 cue 之前10字符的前缀，`AMBIGUOUS_EXPRESSION_RE` 未含 `都行`/`任选其一` 等。结果：
- `裁切不需要，只更换封装，不重新编码。` → 旧 parser 派生 `cut_trim+remux`；模型同集+cev2/6 → ACCEPTED。
- `裁切、合并都行，不重新编码。` / `裁切和合并任选其一，不重新编码。` → 派生 `cut_trim+merge`；模型同集+cev6/7 → ACCEPTED。

根因：否定关系只在 cue 前缀查找，未按分句做极性归属；备选/选择词未进入歧义判定。

## 2. 采用的最小修复方案与理由

### 2.1 把“有cue命中”改为“完整的操作提及映射”

`deriveOperationIntent` 现在把原始 query 按标点（以及转折连接词但/但是/可是/然而/不过/而是/而要，排除“不但”）分成 clause，然后对每个 cue occurrence（带位置）判断：

- **前置否定**：clause 中 cue 之前的文本匹配 `不需要|不要|不用|不必|无须|无需|没必要|没有必要|不想要|不想|不考虑|禁止|不是|并非|没有|不会...`，或句尾单独的 `不` → 该 scope 被排除。
- **后置否定**：cue 后的同一 clause 开头匹配 `不需要|不用|不必|不要|无需|没必要|不做|就算了|算了|免了|不是必须|可省略...` → 该 scope 被排除。
- **标点后的纯否定 clause**：如 `裁切，不需要，只更换封装`；仅当下一 clause 没有自己的操作 cue 且**整句是纯否定**时，否定前一个 cue。`我只想把…剪掉，不想重新编码，也不要降低画质。` 的“不要降低画质”不是纯操作否定，不会错误排除 cut（R1中已专门覆盖）。
- 明确排除的 scope 从 required set 移除；同一 scope 同时有正/负提及 → `conflicting_polarity` 歧义；没有正操作 → `no_positive_operation` 歧义；没有任何 cue → `no_explicit_operation`。

因此：
- 否定后置、前置、重复否定均可解析（`裁切不需要，只更换封装` → 只要求 remux；模型若声明 cut_trim+remux 反而 mismatch → clarification）。
- `不要裁切，只需要合并` → merge；`我既不需要裁切，也不需要合并，只更换封装` → remux。

### 2.2 未覆盖操作：动作覆盖模式，而不是只加单个词

把旧单一 `UNCOVERED_OPERATION_RE` 换成两个受控 pattern：
- `UNCOVERED_ACTION_RE`：明确动作词（调色、转码、压缩、导出、截屏、配音、旋转等）；
- `UNCOVERED_VERB_OBJECT_RE`：**通用动作动词 + 媒体对象** 的组合，如 `(添加|加上|加入|调整|调节|去除|替换|裁剪|提取|导出|转换|压缩|... ) … (字幕|水印|背景音乐|音量|音轨|特效|滤镜|转场|画中画|贴纸|画面|码率|帧率...)`，并支持反向语序。
- 这样 `裁切并添加背景音乐、裁切并添加字幕、裁切并调整音量` 都走 `uncovered_operation → needs_clarification`；`裁切视频`、`只更换封装`、`裁切并合并` 不触发。
- 为避免把描述性文字当操作，去掉了旧的裸名词宽匹配（例如只有“字幕”而没有任何动作不一定代表操作）；测试 `带字幕的录屏视频，把开头裁掉…`、`有背景音乐的录屏视频，请剪掉头尾…`、`画质保持不变` 仍正常得到 cut_trim。
- 这不是“只往词表加一个背景音乐”：任何常见“动作动词+媒体对象”都会覆盖（R1-01/R1-03验证）；但仍是有限受控词汇，不能声称覆盖所有自然语言。

### 2.3 析取与选择

`AMBIGUOUS_EXPRESSION_RE` 增加 `都行|都可以|均可|皆可|任选|随便|随意|无所谓` 等。遇到 `裁切、合并都行`、`裁切和合并任选其一`、`裁切或者合并都可以` 等，`deriveOperationIntent` 返回 ambiguous → `needs_clarification`；不会把两个备选当全部必需。原有 `或者/还是/要么/二选一` 保留。 

### 2.4 Prompt 对齐

`mvp1/src/prompt.mjs` 的 R2-C-01A rule 增加：
- 明确排除的操作不写入；
- 用户提出备选（或者/都行/任选其一）不得全当必需，改 `["unknown"]` 并澄清；
- 用户请求词表外操作不得静默省略，改 `["unknown"]` 并澄清。
这让模型输出的契约与 server raw gate 一致；validator/schema/matcher/checker/D 过滤没有改动。

### 2.5 为什么是最小修复

仅修改 `operation-intent` 的纯解析逻辑和一处 Prompt 文案；`operation_scopes` 的 schema/validator、`matchNeed` 的 gate 调用点、`checkHardConstraints` 的 ∀scope anchor、D 的 evidence/reason 过滤都保持原样。没有新字段、新服务、新依赖、DB 迁移、Evidence 改动或 API 调用。

## 3. 修改文件清单

| 文件 | 类型 | 内容 |
|---|---|---|
| `mvp1/src/operation-intent.mjs` | 改 | clause/位置级否定归属、纯否定跨句规则、扩展析取词、未覆盖动作的通用动宾覆盖；保留原 derived known 返回契约 |
| `mvp1/src/prompt.mjs` | 改 | 追加“排除/备选/未支持操作→unknown+澄清”的 Prompt 指令 |
| `mvp1/tests/r2c01a-operation-semantics.test.mjs` | 改 | A2 更新：显式否定 `不是裁切，只换封装` 按 R1 规则成为确定 remux，不再归类 ambiguous；旧20条总数不变，其他断言不改 |
| `mvp1/tests/r2c01a-r1-operation-intent.test.mjs` | 新 | 13组 R1 回归（下节清单） |
| `mvp2/MVP2_2_R2_C01A_R1_OPERATION_INTENT_FIX_REPORT.md` | 新 | 本报告 |
| `mvp2/acceptance/mvp2_2-r2-c01a-r1-operation-intent-fix.json` | 新 | 验收 JSON |

**未改**：`constraint-definitions.mjs`、`match-output-schema.mjs`、`output-validator.mjs`、`constraint-check.mjs`、`matcher.mjs`、`eval/run.mjs`、DB/Evidence/anchor、其他 canonical。已用前轮验收快照哈希核对，R1代码改动只落在 `operation-intent`、`prompt` 与该测试文件；新加1个测试文件。

## 4. 新增/修改的测试清单

新增 `mvp1/tests/r2c01a-r1-operation-intent.test.mjs`（**13 group / 13 test blocks，全部通过**）：
1. R1-01 已知操作+未覆盖操作（背景音乐、字幕、音量）→ ambiguous/needs_clarification/no candidates。
2. R1-02 `裁切视频`、`只更换封装`、`裁切并合并` 三个明确正例仍 clear 并正确推荐。
3. R1-03 普通描述 `带字幕的录屏…`、`有背景音乐…`、`画质保持不变` 不触发额外操作，仍 clear。
4. R1-04 后置否定：`裁切不需要，只更换封装` 派生 remux；正确与错误声明的分流；还有 `裁切，不需要，…` 标点分隔。
5. R1-05 前缀/重复否定：`不要裁切，只需要合并`→merge；`我既不需要裁切，也不需要合并，只更换封装`→remux；`裁切就算了…`→remux。
6. R1-06 `都行`/`任选其一`/`或者…都可以` 三种析取 → ambiguous/no candidates（不再当两个必需scope）。
7. R1-07 否定 + 析取混合 → ambiguous。
8. R1-08 `需要裁切并合并` 必须完整两项；缺一 → clarify。
9. R1-09：cut_trim+merge、cut_trim+remux、remux+merge、三scope组合的正例通过。
10. R1-10 每种组合缺任意scope或任意证据 → 无候选/拒绝。
11. R1-11 正确set上额外 scope → clarify。
12. R1-12 模型改写 task/desired_outcome 仍不能绕过 raw query gate。
13. R1-13 unknown/other 非证明；needs_clarification 不得出候选；wrong evidence不通过。
另：原 R2C01A A2 的否定断言从“所有否定都算 ambiguous”修正为“纯显式否定可解析”，对应 R1 批准要求中的“明确排除=从 required scopes 去除”而不是一律含糊；其原有歧义/条件/未覆盖/无操作覆盖仍在，并由新增 R1-01/04/05/06/07 补齐。
旧17条R2C01、I03 16条、schema 8条、原R2C01A 20条全部保持并继续通过；没有删除测试或放宽断言（A2只是按新规格更新了预期）。

## 5. 正向、负向、歧义测试结果

最终已执行（全部 exit0）：

| 命令/范围 | 结果 |
|---|---:|
| `source scripts/env.sh && pnpm test`（全量） | **168/168 PASS**, fail0, 960.36ms |
| `node --test mvp1/tests/r2c01a-r1-operation-intent.test.mjs` | **13/13 PASS**, 108.58ms |
| `node --test mvp1/tests/r2c01a-operation-semantics.test.mjs` | **20/20 PASS**, 169.59ms |
| `node --test mvp1/tests/i03-hard-constraints.test.mjs` | **16/16 PASS**, 87.89ms |
| `node --test mvp1/tests/r2c01-operation-scope.test.mjs` | **17/17 PASS**, 147.72ms |
| `node --test mvp1/tests/match-output-schema.test.mjs` | **8/8 PASS**, 73.69ms |

包括实际 `createRequestHandler→matchNeed` 的既有 HTTP fixture；新R1多数是 `matchNeed` 全链、不是孤立 helper。全量从上一轮155增加到168=+13，全部原有测试保留。 

**关键正向结果：** `裁切视频`/`只更换封装`/`裁切并合并` 分别派生相应 scope 并按既有 anchor 推荐；四种组合（cut+merge/cut+remux/remux+merge/triple）都有完整 evidence 时接受、缺scope或evidence拒绝。
**关键负向结果：** 背景音乐/字幕/音量混合需求→needs_clarification、无候选；后置/重复否定只排除被否定scope；三种析取及否定+析取→needs_clarification；额外scope或模型task改写→不接受；旧scalar/no_reencode语义守卫/逐scope anchor/D过滤均未退化。
**歧义 vs 明确排除：** `裁切、合并都行` → ambiguous（不选全部）；`裁切不需要，只更换封装` → deterministic remux（不是 ambiguous，也绝不含 cut）；`需要裁切并合并` → 两项齐全才通过。

## 6. 数据库与 Git 基线核验

- **DB:** 实施前后 digest `9b78cf46a552df1fb3d79e81571afc13175fbdbe48912cc59e56681359874b56`；file sha `b23b8c3c1210c87a17cba53cb5432845b94092207da11df3a40666fbe080beef`；tools21/evidence89/linked84/verified89/candidate_events41/pending24/catalog84；integrity ok、FK0。全量测试和探针后未改。
- **Git:** HEAD `98acba8a…`、branch `main`；实施前159条工作区、staged0；代码/测试后160；加报告/验收JSON后162；staged0；无commit/push/reset/clean/checkout/切分支/暂存；原4个tracked修改未动（`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json`）。未改 .env.local（mtime仍是Dec 15 01:52:05/439B）；未覆盖 `mvp1/eval/latest-results.json`；未读取/输出API Key。
- 未启动后续 R2-C-02/R2-C-03，也没有执行 IR-03/05/06/07 修复。

## 7. 剩余风险 / 未覆盖

1. **仍是封闭词表/规则解析，不是通用NLP。** 新增的动宾泛化覆盖常见未支持操作，但更多同义/复杂表达仍未列举；可能继续存在漏检或过度澄清。未做真实用户语料采样。 
2. **IR-03/05/06/07 均未修（授权外）**：非anchor通用Evidence仍留在最终 reason/evidence；模型完全漏掉 hard `不重新编码` 时 gate 不运行；裸 `或` 仍会误伤“不可或缺”；gate失败后 requirement.operation_scopes 的未通过值仍残留。本轮没有改动这些行为。
3. **未调用真实模型**：新 Prompt/parser只在 fake provider 与本地 fixture 中验证。真实 qwen4-max / DeepSeek 的服从率、遗漏/误解率未测；旧E2E/质量 artifact不是新Prompt回归。 
4. **多操作顺序/依赖不检查**：`cut→merge` 与 `merge→cut` 仍是同一无序集合；本轮不设计顺序语义。
5. **词表扩展可能影响旧自然表达**：已测试 `不要降低画质`、`带字幕`、`背景音乐` 描述性文本不误伤，但不能覆盖所有措辞。
6. **测试覆盖仍以确定性 fixture 为主**：无 randomized/fuzz 或真实模型测试。 
7. **建议下一步：** 进入独立复审；复审通过后再决定是否进行小规模真实模型回归。不要将本轮 PASS 当成完整真实模型验收。

## 8. 结论与建议

**PASS（R2-C-01A-R1授权范围）。** 两个独立审查P1均已修复并有端到端回归：
- `裁切并添加背景音乐等` → needs_clarification/no candidate；
- `裁切不需要只换封装` → required remux；`都行/任选其一` → needs_clarification；明确复合 → 必须完整匹配。
- 旧测试全通过、新增13组通过；其他16 canonical/Excalidraw/I03没变；DB/Git保护符合要求。

**建议进入独立复审**（本轮授权到此停止，未自行开始外部复审/真实模型回归/后续R2-C任务）。
