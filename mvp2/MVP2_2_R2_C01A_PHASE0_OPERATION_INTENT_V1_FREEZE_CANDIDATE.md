# MAIsland Studio — R2-C-01A-R3 Phase 0 OperationIntent IR V1 规范冻结与 Golden Matrix 候选

日期：2026-12-15（Asia/Shanghai）  
**最终状态：`READY_FOR_PHASE1`**  
**这是 Phase 0 规范与测试基线候选；不代表任何生产代码已实现、通过或启用。**

- 机器可读 Golden Matrix：[mvp2_2-r2-c01a-phase0-operation-intent-v1-golden-matrix.json](acceptance/mvp2_2-r2-c01a-phase0-operation-intent-v1-golden-matrix.json)
- R3 原始规格：[MVP2_2_R2_C01A_R3_OPERATION_INTENT_V1_IMPLEMENTATION_SPEC.md](MVP2_2_R2_C01A_R3_OPERATION_INTENT_V1_IMPLEMENTATION_SPEC.md) / [R3 JSON](acceptance/mvp2_2-r2-c01a-r3-operation-intent-v1-implementation-spec.json)

## 0. 授权、只读基线与输入

本 Phase 0 只做规范冻结与人工 Golden Matrix 准备；没有修改生产源码、Prompt、Schema、Validator、Matcher、Checker、测试文件、SQLite/Evidence/DB 或配置，没有调用真实模型 API，没有读取或触碰 `.env.local`。新建的只有本报告、Golden JSON 及授权发布的 review branch。

实际读取并对照的 R3/R2/R1/首次审查报告及验收 JSON，以及当前源码：`operation-intent.mjs`、`matcher.mjs`、`constraint-check.mjs`、`constraint-definitions.mjs`、`output-validator.mjs`、`match-output-schema.mjs`、`prompt.mjs`、`eval/run.mjs`；实际读过的测试：`r2c01a-operation-semantics`、`r2c01a-r1-operation-intent`、`i03-hard-constraints`、`r2c01-operation-scope`、`match-output-schema`。没有把历史摘要当作代码依据。

- 只读重跑：`pnpm test` **168/168 PASS**，R1 项 **13/13 PASS**。这仅是旧基线未破的保留证据，不是新 evaluator 或模型语义的通过证明。
- 本地 Git：HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`，工作区 168 条，staged 0。远程 main `4408f53e44fd022897c2114587c8da8213cec19d` 与本地历史不同；发布以其为父的新 review branch，绝不动 main。
- DB：digest `9b78cf46a552df1fb3d79e81571afc13175fbdbe48912cc59e56681359874b56`；file SHA `b23b8c3c1210c87a17cba53cb5432845b94092207da11df3a40666fbe080beef`；tools21/evidence89/linked84/verified89/candidate_events41/pending24/catalog84；integrity ok、FK0（检查前后不变）。

## 1. 规范修订与 Phase 0 冻结决定

R3 的技术方向（同一现有模型调用的一轮 `operation_intent` + 服务端确定性验证；模型不自报最终状态；Evidence checker/D过滤不变）保留。Phase 0 将其中的冲突全部冻结成下列明确规则，并写入 JSON `conflict_resolutions`：

**CR-01 — mention ID 唯一格式。**  
不再同时允许“正则格式”和“任意唯一短字符串”。冻结为：`^m[1-9][0-9]*$`，数字部分 1..32，组内唯一，允许缺号（不要求连续），不允许 `m0`、`m01`、重复 id。关系 id 为 `^r[1-9][0-9]*$` 数字 1..16，唯一。关系 `members` 只引用 mention id。

**CR-02 — operation_scopes 的集合比较、重复项、canonical 顺序。**  
服务端 canonical 集合**只从** role=required、且 scope 为 `cut_trim|remux|merge` 的 mention 派生，去重并按 `OPERATION_SCOPES` 枚举顺序输出：`[cut_trim, remux, merge]` 的相对次序固定。比较 legacy `operation_scopes` 时**按集合忽略顺序**，但输入数组含 duplicate 是结构错误 `DUPLICATE_SCOPE_PROJECTION`（不是集合语义、也不是可被吸收）。`unknown` 单独出现或 `other` 的值均不是证明，按派生集合不等处理为 `SCOPE_PROJECTION_MISMATCH`。`operation_scopes` 在非 resolved 时统一 `[]`。

**CR-03 — 旧单值 / 数组兼容核对。**  
在新 IR 路径（no_reencode hard、clarity=clear）中，`operation_scope` 与 `operation_scopes` 都只是可选 legacy assertions；scalar 归一成一个集合，数组作为集合。若有该字段，必须与 server 从 IR 派生的集合完全相等（两者都出现也都要相等）；否则 `SCOPE_PROJECTION_MISMATCH → needs_clarification`、无候选。旧字段缺失时允许，由 IR 派生；缺失 IR 时没有旧字段 fallback（INVALID）。任何旧字段不得增加 scope、替代 IR、或成为 authority。`resolved` 后服务端改写 `requirement.operation_scopes` 为 canonical；`operation_intent_resolution`/`operation_scopes_authoritative` 供下游判断；非 resolved 清空 scopes、移除 scalar、authoritative=false。

**CR-04 — 标点/连接词语义。**  
Coverage 可忽略的 gap 只有 Unicode White_Space 和 General_Category `P*` 标点。`/`、`、`、`，`等属于此类 gap，但它们可能有语义作用（选项、分隔、分组）；**coverage 只证明物理字符被分类，不证明语义，不是标点安全证明**。`或`/`和`/`并`/`再`/`也`/`如果`等是 letters，不属于允许 gap，必须有 mention 覆盖。任何标点/连接词的语义解读仍由模型语义 golden 评测；错误 role/relation 可由其证据要求本身要求 `unresolved`/alternative/uncertain，不能用 coverage 充当安全保证。

**CR-05 — 不再有“未分组 required 默认为 all_of”。**  
R3 的“多个未分组 required 默认 AND”被撤销：这样可以避免把 `裁切、合并` 等无关系 list 自动当全部必需。冻结规则是：
- 恰好 1 个 role=required mention → 可以无 relation group；
- 多于 1 个 required mention → 每一个 required mention 必须被显式 `all_of` 或 `sequence` group 覆盖（一个 mention 最多一组，组间 disjoint）；若不全覆盖 → `needs_clarification`、`RELATION_REQUIRED_FOR_MULTI_REQUIRED`。
- 没有组不等于 AND，也不等于 OR。

**CR-06 — 嵌套/混合关系 fail-closed。**  
每个 mention 最多属于一个 relation group；group 的 member 只能是 mention id，不能再嵌 group。`all_of` 与 `alternative` 可以同句出现，但只能是互不相交的局部 group；若真实关系是嵌套（例如 OR 内有 AND、all_of 内有 alternative、外层条件），V1 必须使用 `kind=unresolved`（或 role=uncertain），状态一律 needs_clarification；不得压平或猜测。`sequence` 只记录顺序，不证明工具能执行有序多步骤。`alternative` 与 `conditional` 总需要澄清。

## 2. 冻结的模型输出合同（IR v1）

`requirement.operation_intent` 在 clarity=clear 且 hard 解析为 no_reencode 时必需；普通请求不触发。模型字段：

|字段|冻结约束|
|---|---|
|`version`|literal 1|
|`mentions`|数组 1..32；每个 `{id,start,end,quote,role,scope}`|
|`mentions[].id`|唯一 `^m[1-9][0-9]*$`，数字1..32|
|`start`,`end`|整数 UTF-16 code-unit，`start` inclusive / `end` exclusive；相对 trim 后的原始 q|
|`quote`|必须精确 `q.slice(start,end)`；不 trim/不 lowercase/不 NFKC|
|`role`|required/excluded/alternative/unsupported/context/uncertain|
|`scope`|`cut_trim|remux|merge|null`；按 §3 真值表；other/unknown 不接受为 mention scope|
|`relations`|数组 0..16；每个 `{id,kind,members}`；kind=all_of/sequence/alternative/conditional/unresolved|
|模型 `resolution_status`|**不存在**。模型不得提交自报状态/置信度；服务端唯一计算|
|服务端结果|`operation_intent_resolution {status,reason_code,required_scopes,excluded_scopes,authoritative}`；`operation_scopes` canonical；非resolved清空|

模型只负责语义与引文候选；服务端负责结构、offset/quote、coverage、role合法性、relation合法性、状态计算、scope派生、候选抑制。**模型不能决定是否推荐。**

## 3. Role × scope 冻结真值表

| role | 允许 scope | 进入 required? | 状态影响/说明 |
|---|---|---:|---|
| required | cut_trim / remux / merge | 是 | 所有其它条件满足才 resolved；scope null/other/unknown→ROLE_SCOPE_INVALID；多个 required 必须有显式 relation group |
| excluded | supported enum 或 null | 否 | 与同 scope required 冲突→POLARITY_CONFLICT；否则不阻塞；scope:null 表示排除不支持/未映射操作，仍 role=excluded（不是unsupported） |
| alternative | supported enum 或 null | 否 | 总是 needs_clarification/ALTERNATIVE_UNRESOLVED；绝不转 required/all_of |
| unsupported | 必须 null | 否 | 总是 unsupported，无候选；专指明确要求执行的不支持操作；仅提及→context；明确排除→excluded/null |
| context | 必须 null | 否 | 素材属性、历史、质量约束、hard文本、连接词等非操作；可包含看似动词 quotes，语义误标另为模型风险；不会进入required |
| uncertain | supported enum 或 null | 否 | 总是 needs_clarification/UNCERTAIN_OPERATION；绝不进 required |
| invalid pair | 其他/unknown/缺失/不兼容 | — | INVALID/ROLE_SCOPE_INVALID，无候选；没有 wildcard |

## 4. Relation、Offset、Coverage 的冻结算法

### 4.1 Relation
- 局部 group，非全局 relation；每 mention 至多一组，组不得嵌套；members 仅 mention id。
- `all_of`: 至少2个 role=required 成员；全部进入 required。
- `sequence`: 至少2个 role=required 成员；members 顺序是用户顺序；required 全算；该顺序只是 metadata，**不是执行能力证据，也不改变 scope checker 的 ∀ anchor 证明范围**。
- `alternative`: 成员全 role=alternative，**总是 needs**，不能变 all_of；`conditional`: 至少一个 uncertain，**总是 needs**；`unresolved`: 关系不能表达，**总是 needs**。
- 多于1个 required mentions 且未全部被显式 all_of/sequence group 覆盖 → needs `RELATION_REQUIRED_FOR_MULTI_REQUIRED`（不隐式 AND）。
- 可并列多个互不相交 group；嵌套/混合不能表达→unresolved；不丢失语义。

### 4.2 Quote/offset
- 权威字符串：`q=validateNeed(input).trim()` 的原始 JS string。**UTF-16 code-unit offsets**，start<end，含头不含尾。
- 端点须在 extended grapheme boundary（`Intl.Segmenter(undefined,{granularity:'grapheme'})` 对 q 的边界），禁止拆 surrogate、combining sequence、ZWJ emoji cluster。
- 每个 mention 必满足 `q.slice(start,end)===quote`。**禁用 indexOf 身份**；重复文本须用各自 offset。不同 offset 的同 quote 合法；同一 offset 重复（同/异 role）→ INVALID `MENTION_OVERLAP`。
- 所有 mention 区间必须 pairwise disjoint（可相邻）；重叠、包含、相等→INVALID `MENTION_OVERLAP`；不能用重叠 quote 同时表示 context/required。
- 示例：`裁切并把声音调大，不重新编码。` UTF-16 位置为 裁切0-2、并2-3、把声音调大3-8、，8-9、不重新编码9-14、。14-15；`q="裁切🎬并合并"` 中 🎬 是 2 个 code unit（2..4，不是 2..3）；`e\u0301X` grapheme boundaries 0,2,3，end=1非法。

### 4.3 Coverage
1. 全部 offset/quote/边界验证通过；2. 排序并拒绝任何 overlap；3. 标记所有 mention span code unit；4. 对未覆盖 gap 逐 code point：**仅** Unicode White_Space / `P*` 可忽略，其余（letters/digits/combining/symbol S*/emoji/连接词或不完整字符串）→ `COVERAGE_GAP`→needs。
5. **不做任何 normalization 用于授权**：不得对 q 用 NFKC/lowercase/trim/正则删 hard text。`不重新编码` 等 hard-constraint 文字必须由 mention 覆盖（通常 context）；旧 `removeNoReencodePhrases` 不得用于 coverage。规范化副本只能作非权威诊断。
6. 覆盖不完整绝不 resolved；但 coverage 完整**不证明**语义、role、scope、relation 正确。标点 gap 也不是语义安全保证。

## 5. 服务端唯一状态计算（first-match）

|优先级|条件|结果/原因|
|---|---|---|
|0|clarity≠clear 或 hard 不含 no_reencode|GATE_NOT_APPLICABLE：旧路径，无IR gate|
|1|IR缺失/结构错（version/type/enum/ID/relation引用/重叠/offset/quote/grapheme）|**INVALID**（结构拒绝，非正常resolution_status）；无候选；各自结构 reason|
|2|coverage gap|needs_clarification / COVERAGE_GAP|
|3|任一 role=unsupported|unsupported / UNSUPPORTED_OPERATION|
|4|任一 role=alternative（或 kind=alternative）|needs_clarification / ALTERNATIVE_UNRESOLVED|
|5|conditional relation/条件型 uncertain|needs_clarification / CONDITIONAL_UNRESOLVED|
|6|relation kind=unresolved|needs_clarification / UNRESOLVED_RELATION|
|7|任一 role=uncertain|needs_clarification / UNCERTAIN_OPERATION|
|8|required∩excluded同scope冲突|needs_clarification / POLARITY_CONFLICT|
|9|required为空|needs_clarification / NO_REQUIRED_OPERATION|
|10|required mention数>1但未全被显式all_of/sequence group覆盖|needs_clarification / RELATION_REQUIRED_FOR_MULTI_REQUIRED|
|11|旧operation_scope(s)出现但不等于派生集合|needs_clarification / SCOPE_PROJECTION_MISMATCH|
|12|以上全过|**resolved**：canonical operation_scopes=ORDER(unique required)；才可调用 groundModelOutput|
|13|resolved后的证据门禁|每 required scope须独立同tool verified anchor；缺/未verified/错tool→该候选reject，无部分推荐；全部失败→无候选|

结构 INVALID 包含：QUOTE_MISMATCH、OFFSET_BOUNDARY_INVALID、MENTION_OVERLAP、ROLE_SCOPE_INVALID、RELATION_MEMBER_INVALID、RELATION_MEMBERSHIP_INVALID、EMPTY_MENTIONS、OPERATION_INTENT_MISSING、DUPLICATE_SCOPE_PROJECTION。非 resolved 一定要 `candidateList=[]`、`operation_scopes=[]`、移除旧scalar、`operation_scopes_authoritative=false`；只有 resolved 才进入 groundModelOutput，且没有别的 candidate path。旧 model 自报 status 永不参与放行。

## 6. 原 R3 规格与最终候选的差异

1. 明确 `mentions[].id` 正则、数字范围、唯一性，删掉“arbitrary short string”。
2. 明确 canonical order/去重/legacy数组 set 比较与 duplicate 结构错误。
3. 明确 scalar+array 的核对规则、可缺省、无法fallback。
4. 明确 `P*`/空白 gap 不等于语义安全，连接词不能忽略。
5. **撤销 R3 的 implicit all_of**：多 required必须显式 relation group，缺失→needs；R3 原文“root required mentions 隐式 all_of”被 CR-05 覆盖。
6. 明确 local relation group 互斥/无嵌套；unresolved/conditional/alternative 必须 fail-closed；多 relation group可共存（不压平）。
7. 状态优先级序列、reasons、INVALID 和 GATE_NOT_APPLICABLE 分离。
8. 明确非 resolved 清理；model status 不在合同。
9. 新增73个确定性、6个evidence gate、50个模型语义参考、6个误分类 probes；系统不变量从概念扩成可断言条目。
10. Phase4不再是直接切流：新路径虽实现但保持关闭/隔离；Phase5独立审查、Phase6另授权真实模型均过后才另申请正式启用。

## 7. Golden Matrix：结构与统计

**JSON 中完整案例数据**：所有 case 具备 `case_id`、`query`、`mentions[{id,start,end,quote,role,scope}]`、`relations`、`expected_resolution_status`、`expected_reason_code`、`expected_operation_scopes`、`allow_groundModelOutput`、`expected_candidate_behavior`、`purpose`、`risk_class`。人工标注所有语义；预期的来源是此规格/本报告，不是现有 regex 或待实现 evaluator。start/end 只是把人工选定的 exact quote 转为 q 的 UTF-16 下标。

|层|数量|范围|
|---|---:|---|
|deterministic evaluator cases|**73**|含25 resolved、19 needs_clarification、16 unsupported、12 INVALID、1 NOT_APPLICABLE|
|deterministic evidence-gate cases|**6**|E01-E06：每scope各自anchor/缺anchor/未verified/错tool/其他scope不能代替/无证据|
|model semantic reference cases|**50**|M01-M50；对应来自 D 的语义正确 reference IR，尚未执行模型|
|model semantic error probes|**6**|MS01-MS06；直接对应 R1/R2 已暴露的误分类|
|总案例对象|**129**|unique query 55；数据文件 245KB+|
|required 22 categories|**22/22**|每类有 deterministic/evidence/semantic 或 probe 链接，见 JSON `required_22_category_coverage`|

确定性状态统计：`resolved 25` / `needs_clarification 19` / `unsupported 16` / `INVALID 12` / `NOT_APPLICABLE 1`。由于撤回 implicit all_of，**多 required + 无 relation group** 是一个独立 needs案例（D42）；不是 resolved。
Reason codes included: RESOLVED, COVERAGE_GAP, UNSUPPORTED_OPERATION, ALTERNATIVE_UNRESOLVED, CONDITIONAL_UNRESOLVED, UNRESOLVED_RELATION, UNCERTAIN_OPERATION, POLARITY_CONFLICT, NO_REQUIRED_OPERATION, RELATION_REQUIRED_FOR_MULTI_REQUIRED, SCOPE_PROJECTION_MISMATCH, DUPLICATE_SCOPE_PROJECTION, OPERATION_INTENT_MISSING, EMPTY_MENTIONS, ROLE_SCOPE_INVALID, QUOTE_MISMATCH, OFFSET_BOUNDARY_INVALID, MENTION_OVERLAP, RELATION_MEMBER_INVALID, RELATION_MEMBERSHIP_INVALID, GATE_NOT_APPLICABLE.

### 7.1 22类覆盖（JSON 有完整 ID 映射）
1 单操作；2 明确复合；3 否定；4 “不要只”；5 双重否定；6 OR 备选；7 条件；8 顺序；9 未支持操作；10 已有素材属性；11 历史状态；12 操作与属性混合；13 多操作中部分不确定；14 口语/省略/标点；15 模型声明与 query 不一致；16 每个 scope 独立 Evidence（E01-E06）；17 无 no_reencode 普通请求（D52）；18 模型错误分类（MS01-MS06）；19 quote 重复/重叠/偏移错（D28-D32等）；20 coverage 归一化边界（D27/D47/D48/D56等）；21 unsupported+excluded（D44）；22 多层关系（D45/D53/D54/D55/D42）。

**已覆盖原 R1/R2 的失败原句**（不是只测新句子）：`裁切并添加背景音乐`、`裁切并添加字幕`、`裁切并调整音量`、`裁切不需要，只更换封装`、`裁切、合并都行`、`裁切和合并任选其一`、`裁切或者合并都可以`、`裁切并把声音调大`、`裁切并改变播放速度`、`裁切并处理音频，最后合并`、`不要只裁切，还要合并`、`可以裁切，也可以合并`、`不要降低画质地裁切`、`没有字幕的视频裁切掉开头`、`裁切一个已经添加字幕的视频`、`不是不需要裁切，而是需要裁切和合并`、`不要旋转画面，只裁切`、`我既不需要裁切，也不需要合并，只更换封装`、`不要裁切，只需要合并`、`需要裁切并合并` 等，均进入 deterministic 参考和/或 model semantic reference。

### 7.2 两类测试严格分离

- **A. Deterministic evaluator Golden Tests**（`deterministic_evaluator_cases`）：输入是人工标注的 IR 数据（不是自然语句推理）；代码只需计算 offsets/quote/coverage、role/relation合法性、状态、operation_scopes、reason_codes、候选抑制和清理。**只验证确定性代码行为，不验证模型是否理解自然语言。** `D52` 是 NOT_APPLICABLE 路由；`D28` 等为结构 INVALID；`E01-E06` 是后置 evidence gate 的确定性用例，E03的 unverified 是仅内存 fixture override（DB 仍89 verified，无数据改动）。
- **B. Model Semantic Golden Tests**（`model_semantic_cases` M01-M50）：输入自然语言 query，未来真实模型输出 IR 与人工 reference IR比较，必须单独测 quote、coverage、role、scope、relation、resolution；本阶段 `evaluation_status = PREPARED_NOT_EXECUTED_NO_MODEL_API`。`model_misclassification_probes` MS01-MS06 覆盖：音量调整被标context；不要只被标excluded；OR被标all_of；历史背景音乐素材被标required；新增背景音乐被静默忽略；明确未支持操作被标context。**即使确定性层全绿，也不能声称模型语义通过；本次未调用任何真实模型。**

## 8. 系统不变量（冻结，JSON `system_invariants`）

INV-01 quote 精确等于 raw q 的 slice；INV-02 offsets 唯一/合法/整数 UTF-16/grapheme；INV-03 coverage 不完整不得 resolved；INV-04 excluded/context 不进入 required；INV-05 alternative/conditional/unresolved 不得自动 all_of；INV-06 unsupported 不得忽略后推荐；INV-07 required scopes 只由 server 从合法 IR 派生；INV-08 每个 required scope 各自 verified anchor；INV-09 任一 gate 失败不得部分推荐；INV-10 非 resolved 清空 operation_scopes、authoritative=false；INV-11 旧字段不得绕过新 IR；INV-12 sequence 不代表自动执行多步骤能力。补充：INV-13 model status 不是权威；INV-14 重复/重叠 span 是 invalid 而不同 offset 同 quote 合法；INV-15 punctuation gaps 不是语义保证；INV-16 无 no_reencode 的旧普通推荐不变；INV-17 覆盖/语义分离；INV-18 多 required 要显式 relation（无隐式 all_of）；INV-19 冲突 required/excluded 不 resolved、context/unsupported 不作 required。详见 JSON。

## 9. IR-03 / IR-05 / IR-06 / IR-07 追踪

|问题|当前状态与根因|风险|属于R3 V1?|后续/独立验收|
|---|---|---|---|---|
|IR-03 非anchor通用Evidence混入最终reason/evidence|D filter只处理 non-applicable no_reencode anchor；non-anchor evidence仍留。Phase0未改。|P2|否|独立evidence最小化任务；独立证据集合测试|
|IR-05 模型漏hard no_reencode导致gate不触发|matchNeed以模型 hard token检查为前提；R3沿用，Phase0未改。|**P1**|否|独立raw-hard/触发任务；显式 adversarial test；不能宣称IR解决|
|IR-06 裸或 regex 误触“不可或缺”|R1 regex仍存；Phase0未实施Phase4移除regex，不能验证|P2|否|Phase4退役旧regex后测试，不是Phase0修复|
|IR-07 gate失败后模型operation_scopes残留|旧gate只改clarity不改scopes；Phase0只冻结了“非resolved清空/authority=false”规范，未实施|P2|否|随Phase4必须实现并独立验收；否则独立hotfix|

**没有宣称这些由R3/Phase0解决。** 四项保留风险，IR-05建议高优先P1独立任务。

## 10. Phase 0–6 门槛与生产启用

- **Phase0（本阶段）**：规范与Golden Matrix冻结；状态 `READY_FOR_PHASE1`。仍需 ChatGPT 独立 review；不代表产品通过。
- **Phase1**：只新增 pure evaluator 及 tests。依赖 Phase0 签收。通过标准：73 deterministic、offset/coverage/role/relation/state/scope、旧168不破；生产行为不变。失败停；回滚仅删新模块/tests。
- **Phase2**：Schema、Validator、Prompt contract（同一次模型调用）。依赖Phase1；不改matcher/checker/DB。通过才可进Phase3。
- **Phase3**：shadow；只记录/诊断，绝不改变候选；依赖Phase2+授权。通过必须候选差异=0、有开关。
- **Phase4**：Matcher/Checker接入、server派生scopes、cleanup；**新路径保持关闭/隔离，不流入正常生产**。依赖Phase1–3；旧168语义回归、22类、E01-E06、gate fail no candidate全部过；失败回滚到旧gate，无数据迁移。
- **Phase5**：独立代码、安全、集成审查。依赖Phase4产物；无生产改动；通过/不通过。
- **Phase6**：**另行授权**真实模型回归；依赖Phase5通过；不得因0–5完成自动启动。
- **生产启用硬门槛**：只有 **Phase5独立审查通过 AND Phase6另行授权真实模型回归通过**，才允许申请正式启用新生产路径；届时另有明确启用授权。Phase5通过不等于模型能稳定生成IR，Phase6不能自动开始。Phase4不得先在生产启用。

## 11. 本阶段测试结果与 SHA 校验

- JSON 解析：`jq empty` PASS；全文件 **129** 案例对象：D=73/E=6/M=50，6 probes；案例 ID 全局唯一；22/22 必需类别有链接；必须字段齐全。
- 数据自检（Node，使用实际 UTF-16/Intl.Segmenter）：**60 个非INVALID非NOT_APPLICABLE D案例全部** quote精确、端点grapheme边界、无重叠、完整coverage（或按预期COVERAGE_GAP有gap）；4个COVERAGE_GAP案例的gap符合预期；12个INVALID案例（含quote/offset/overlap等其他结构拒绝）保持为结构拒绝。`D56` 的 emoji 修正为真 UTF-16 4..5/5..7，而非 code-point index。
- 没有运行任何新 evaluator（它尚未实现）；没有真实模型调用。旧测试168/168与R1 13/13只表示基线保留。
- **SHA-256**：完整字节哈希在两个文件的交付消息/发布 commit 中复核。JSON 的 `deliverables_sha256` 记录 report 的实际 SHA-256 及 JSON 的 canonical self-excluding digest（移除顶层 deliverables_sha256 后按 key 排序、紧凑 UTF-8 的 SHA-256 = `52b37cd1794d9f95ff06ef680454d421a268510b623dfa1e8384f65accdb4d67`）。文件无法自含其最终字节 SHA-256；JSON 最终实际文件 SHA-256 也在完成消息给出。
- 无 DB/Evidence/Provider/.env.local 改动；无真实模型 API。

## 12. 结论与未解决风险

**`READY_FOR_PHASE1`**：V1 规范冲突已冻结；Golden Matrix 完整人工可复核、JSON 可读可执行；明确 deterministic 与 model semantic 两层分离；Phase1–6依赖和生产硬门槛明确。**Phase0完成不代表任何生产代码实现通过。**

未解决风险：模型语义 classification 仍有 P1 风险（结构/覆盖通过也可能错，需Phase5/6）；IR-05 漏 hard token仍P1；旧代码的 P1 未修；Intl grapheme/版本、严格抵消过度澄清、Phase0人工标签需独立review；IR-03/06/07仍P2；Phase0数据集人工预期可能需纠正。不得用本文件的“READY_FOR_PHASE1”宣称最终生产通过或启动 Phase1；等待 ChatGPT 独立审查与用户后续授权。
