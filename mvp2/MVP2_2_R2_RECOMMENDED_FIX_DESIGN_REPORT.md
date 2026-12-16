# MAIsland Studio — MVP-2.2 / R2 推荐质量问题根因调查与最小修复方案设计

生成时间：2026-12-15 15:09（Asia/Shanghai，UTC 07:09）  
报告版本：1.0  
状态：**只读设计研究，未实施任何代码、Prompt、测试、配置或数据库修改**。

机器可读设计文件：[mvp2_2-r2-recommended-fix-design.json](acceptance/mvp2_2-r2-recommended-fix-design.json)

## 0. 实施建议摘要

**先做 R2-A1（JSON Schema strict 输出）；测量后才决定是否加 R2-A2（有限次结构重试）。然后做 R2-B（弱匹配过滤）。R2-C（硬约束语义验证）排在最后，先做影子验证与人工审核过的证据锚点，不要直接扩大关键词表。**

理由：

- **R2-A**解决真实观察到的2/107次格式失败，且 qwen4-max 已有官方 JSON Schema 能力可复用，不需要新依赖；它是结构化、可回归的收益，不动推荐语义。
- **R2-B**只需要把已有的 `fit_level` 用作推荐门槛，R1中4个自认“无法满足核心需求”的weak候选会全部移除；模拟后 Top1/复合/澄清/无合适皆不损失。
- **R2-C**影响最大、需要人工审核的约束—证据映射；若直接扩大关键词容易制造新的假阳性（“LosslessCut”品牌、“Markdown-inspired”、“collaborate with agents”都会误导），所以必须后做。

**暂时不做：** 重写召回/向量检索、增加 reranker、数据库 schema 迁移、用 LLM 做全量二次判定、把 `uncertainty` 当关键字过滤、自动重试 grounding 拒绝、更换模型。R1的39/40和29/30有效结果说明这些大改没有当前证据支持。

## 1. 只读检查与当前系统基线

### 1.1 R2开始时的保护状态

- 代码路径 `/Users/wang/Downloads/万事岛MAIslandStudio`；`main`；HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；Git状态 **122条路径 / staged 0**。
- DB：**tools 21、evidence 68、candidate_events 41、pending 24**；`integrity_check=ok`，`foreign_key_check` 0；全表摘要 `69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`。
- R1交付的107次真实评估没有改动：R1报告 SHA-256 `1aaef6c8…`，R1 JSON SHA-256 `adf68356…`；它们是本轮历史基线，不修改。
- 本轮**没有追加真实 LLM 请求**，只基于 R1 记录的107次原始输出和现有代码/DB做只读分析；没有安装依赖、没有改 `.env.local`。

### 1.2 当前 `/match` 完整流程（由代码核实）

1. **输入**：`POST /match` 的 `need` 字段经 `validateNeed`：trim 后3–1500字符；`mvp0/src/app.mjs:62-82` 捕获并映射错误。
2. **召回（没有独立召回器）**：`buildCatalog(db)`（`mvp1/src/prompt.mjs:5-13`）每次从全部 `tools` 读取**全部21个工具**，并读取 `evidence` 中 `verification_status='verified' AND tool_id IS NOT NULL` 的所有记录，按 tool_id 拼进目录。**没有关键字检索或向量预筛**。每个请求都把21个工具+63条 tool-linked verified evidence 交给模型；68条 evidence 里另5条是已有的 opportunity-level 证据（tool_id NULL），不进入目录。
3. **Prompt**：`buildMatchMessages(query,catalog)` 产生 system+user 两条消息；要求只使用给定工具/证据、最多3个候选、每候选1–4个 evidence_id；先返回 requirement JSON（task/desired_outcome/scenario/hard_constraints/soft_preferences/missing_information/clarity/clarifying_question），再返回 candidates（tool_id/fit_level/evidence_ids/uncertainty）。R5以后 system 里是动态 “Evaluate all `${catalog.length}` tools in the supplied catalog”（当前21，不带旧的14）。
4. **模型调用/参数**：`.env.local` 当前 mode=real，provider=`aliyun-bailian`，model=`qwen4-max`；`temperature=0`，`max_tokens=3000`，timeout=60,000ms，maxAttempts=2，retryDelayMs=1500；请求只设 `response_format:{type:"json_object"}`；无随机种子。这些配置本轮没有改。
5. **JSON 解析**：`parseModelJson`（`mvp1/src/output-validator.mjs:8-15`）允许普通或围栏 JSON，取首个 `{` 到最后一个 `}` 后 JSON.parse；失败是 `ModelOutputError INVALID_JSON`。
6. **Schema 校验**：`validateModelShape`（同文件36-90）严格限定：
   - 顶层允许 `requirement/candidates/insufficient_reason`；top-level和candidate都不允许额外字段（39、73行）；candidate出现 `fit_note` 会失败。
   - clarity ∈ `{clear,needs_clarification,insufficient_info}`；fit_level ∈ `{strong,possible,weak}`；candidate最多3个、每候选1–4个不重复 evidence_id；各类数组最多10项、每项≤160字符。
   - `clarity != clear` 时不得有候选（87行）；`clear` 时task必填；`needs_clarification` 时clarifying_question必填。
   - 失败抛出 `ModelOutputError INVALID_SHAPE`，不继续；成功返回规范化后的value。
7. **服务端证据/硬约束 grounding**：`groundModelOutput`（`mvp1/src/matcher.mjs:23-58`）逐候选检查：tool存在；每个 evidence 存在、属于该tool、verified；至少一条evidence；`checkHardConstraints` 对每条 `hard_constraints` 在候选evidence的claim+quote中按13词语表匹配。失败候选进 `rejected`，`rejected_count`只统计这里；reason=引用claim用“；”连接；uncertainty来自模型。
8. **排序与 fit**：没有服务端数值分数/加权/重排。**最终候选顺序=模型输出顺序**，`candidates[0]`=Top-1。`fit_level`只是模型标签，不用于排序或过滤。
9. **缓存/历史**：`/match`响应 `Cache-Control: no-store`；数据库没有 match history 表；路由不写DB。没有响应缓存。R1原始107次记录只保存在评估交付JSON中。
10. **重试/超时**：`callLlmChat`（`provider.mjs:43-58`）只对 `TIMEOUT/RATE_LIMIT/UPSTREAM/NETWORK` 最多尝试2次，间隔1.5s；不对 `INVALID_JSON/INVALID_SHAPE` 重试。`INVALID_RESPONSE`（外层API坏JSON或没有message.content）也不重试。**注意：所有非429的4xx当前被映射为 `UPSTREAM`，因此也会被重试**（provider.mjs:32-34,52）——认证/参数错误重试无用，需要纠正分类。
11. **错误状态**：`/match` catch里默认 status=502；`mvp0/src/app.mjs:48`虽然有 `INVALID_SHAPE:422` 的 ERROR_STATUS，但该路由没有调用statusForError（72-80），所以R1的 INVALID_SHAPE 以502呈现。

**哪些步骤可能漏召回或不稳定**：① 无检索预筛意味着召回完全由LLM是否选对决定；R1没有观察到有效单答案的召回/排序失败；② JSON模式只保“是合法JSON”，不保schema；③ 无schema-error重试；④ `fit_level`与`uncertainty`不参与过滤，weak自相矛盾仍显示；⑤ 硬约束词表太窄且是字面匹配，词表外硬要求被丢进missing_information；⑥ evidence文字层薄、14/21工具≤2条证据且14个旧工具core_features空，导致模型在uncertainty中自认关键细节未证明；⑦ provider尾部延迟/随机和2次网络重试；⑧ `max_tokens`配合结构化输出可能截断（官方文档提醒；但R1失败未被证实是它）。

### 1.3 R1 基线数字（本轮不修改、不重跑）

- 首轮40：39/40达预期；单答案Top1/Top3 29/30；4复合Top3全覆盖4/4；澄清3/3；无合适3/3；evidence 97/97条合法；rejected_count合计0。
- 重复稳定性：15条×追加3次=45次，Top1一致15/15；三次有序列表一致14/15；45/45达预期。
- 同义表达：11条×2变体=22次，21次HTTP200、1次结构失败；有效响应同序11/11；含错误全同序10/11。
- 结构失败：**R1-16**首轮HTTP502（`$.requirement.clarity`不合法且`clarity`非clear仍有候选）；**R1-31@SYN1**HTTP502（candidate出现不允许的`fit_note`）；合计2/107=1.87%。R1-16同输入随后3/3成功。
- 弱匹配噪声：R1-06/07/09/24共4/30单答案（4/14含预设负例的样本）；4个额外候选全部`weak`，uncertainty自己承认不能解决核心；Top1仍正确。

## 2. 三个问题的代码级根因

### 2.1 I-01 — 输出结构偶发违约，现有链路没有JSON Schema，也没有定向重试

**发生点：** `callLlmChatOnce`发送`response_format:{type:"json_object"}`（`mvp1/src/provider.mjs:16-19`）；`matchNeed`在parse后立刻`validateModelShape`（`mvp1/src/matcher.mjs:72-77`）；`ModelOutputError`未在`callLlmChat`的retryable列表（provider:52），也没有在matcher捕获重试。

**R1实例：** R1-16在解析/校验阶段失败（不是工具不存在/没evidence），错误为 `$.requirement.clarity: clarity 必须为 clear / needs_clarification / insufficient_info; $.candidates: clarity 非 clear 时不应返回候选`。R1-31@SYN1错误为 `$.candidates[0].fit_note: 不允许的字段（模型只能选择已有ID，不能自造URL/quote）`。两次的HTTP状态都是502。

**根因归属：** Provider（只启用了JSON Object而非schema约束），Matcher/schema层（严格校验是对的、但无重试），错误处理层（/match统一502，没有INVALID_SHAPE语义；失败时没保存原始输出/finishReason）。**不是** Prompt没有要求JSON（Prompt已明确字段）；**不是** 证据校验漏过（它根本没到grounding）。**未能证实的猜测：** max_tokens=3000截断——R1失败响应没有保存finishReason/content原文，无法判断。官方结构化输出文档建议不要设max_tokens，这只能作为防御性变更，不可写成已证实原因。

### 2.2 I-02 — 明确的 weak 判断没有成为推荐门槛

- `fit_level`只有 `strong/possible/weak`（output-validator:17,76）；Prompt定义：strong只在证据直接覆盖核心任务与全部硬约束时，possible是“useful but partial”，weak是“marginal”（prompt:43-45）。**没有“明确不适合”的独立布尔字段**。
- `uncertainty`是可选自由文本（output-validator:84-85），不能稳定机器判断；不应该用关键词/正则解析。
- `groundModelOutput`只在证据合法时`accepted.push({...,fit_level,uncertainty,...})`（matcher:44-55）；`matchNeed` line81直接 `candidateList = grounded.accepted`，没有按 fit 过滤。
- R1中4个weak候选（R1-06/07/09/24）的uncertainty明确说“不重新编码不能压小”“未证明可做矢量Logo”“未证明笔刷/动画”“证据未支持减小体积”；它们仍然显示在Top3，只是标着“弱匹配”；Top1对。
- 另一个重要反例：R1-25的**Top1 GIMP是 `possible`**，R1-02的LosslessCut、R1-31的HandBrake、R1-32的Stirling PDF也是`possible`且是期望答案。因而**不能简单过滤所有非strong**；`possible`必须保留，只有`weak`是当前最小且安全的门槛。

### 2.3 I-03 — 13词硬约束是词表级、字面级校验，且没有结构化的约束—证据关系

- `CONSTRAINT_VOCABULARY`（prompt:3）只有13项：免费、开源、跨平台、macOS、Windows、Linux、Android、iOS、Notebook、Python、SQL、浏览器、本地。Prompt第4条（prompt:40）明确要求：不在词表的强制要求只能放入`missing_information`，不得声称满足。
- `constraint-check.mjs:4-18` 的`SPECS`另一份13项清单（和prompt重复维护），`specsForConstraint`按别名子串识别；`checkHardConstraints`只在 **候选引用到的** evidence 的 claim+quote 上，把文本小写后找别名/evidence词；无否定、无范围/限定、无极性、无`unknown`区分。
- R1实际模型输出把关键强制要求留在 missing_information：R1-12 hard=[]（不重新编码/不降画质词表外）；R1-23 hard=[]（不重新编码/无损）；R1-11 hard仅["本地"]（“无需账号/不用网盘”词表外）；R1-25 hard=[]（“不是画画”只是soft）；R1-31“无损、不重新编码”和R1-33“开放文件格式/Markdown”同样未进硬约束。
- 证据文本也不能靠字面：当前68条evidence中查 `account/login/账号/登录` 均为 **0条**，但LocalSend的 summary 写“无需账号”；summary不是可引用证据（Prompt规则2）。把 `no_account` 立刻加入词表会使R1-11/22正确的LocalSend变成硬约束无证据、可能被拒绝。
- 字面匹配的具体假阳性：`lossless` 关键词会命中的两条中，`cev-cb072760-4` 是“LosslessCut will always be free…”——只是产品名带Lossless，不是无损证据；`ev-vscode-01` 的“collaborate with agents”是AI agent协作，不是多人协作；`cev-9d247c76-1` 的 “Markdown-inspired” 不是 Markdown 原生渲染。**关键词不能代替语义和范围。**

## 3. I-01 方案设计

### 3.1 选项比较

| 选项 | 机制 | 优势 | 成本/风险 | 建议 |
|---|---|---|---|---|
| A Provider JSON Schema strict | Use qwen4-max Chat Completions response_format {type:json_schema,json_schema:{name,strict:true,schema:...}} with additionalProperties:false, required fields and enums; keep current local validator. | Native provider capability, no extra model call, no new dependency; Would make extra field like fit_note structurally forbidden and clarity enum enforced; Official docs list qwen4-max as supported for JSON Schema (as of 2026-12-15) | Depends on actual configured workspace endpoint accepting the feature; must canary; Schema cannot guarantee evidence truth or semantic quality; Official docs advise not to set max_tokens for structured output; current code sends 3000, must change request behavior | Primary; do first |
| B Bounded shape-specific retry | On a provider response with ModelOutputError INVALID_JSON/INVALID_SHAPE, retry once with exactly the same messages; no semantic repair; hard cap. | Directly addresses intermittent behavior; R1-16 same input later succeeded 3/3; No change to matching/grounding; If no schema support or residual failures, cheap fallback | Cost and latency; needs total call budget to avoid stacking with existing network retries; Does not prevent first-try failure; no guarantee if deterministic bad format; Could be seen as answer shopping if used for grounding rejections (do not do that) | Secondary complement after JSON Schema; only for INVALID_JSON/INVALID_SHAPE; cap 1. Do not retry grounding failures. |
| C Send invalid output back to model for format repair | Replay original query/catalog plus invalid content and error paths, ask model to rewrite only format. | Could avoid redoing reasoning and maybe succeed on malformed syntax | High risk of changing candidate list/evidence/ranking; difficult to prove only formatting changed; Extra large prompt (catalog repeated) and cost; new privacy/traceability concerns; still needs validation | Do not use now; retain only as research option. |
| D Existing JSON Object mode + local validator; SDK parse or new framework | Keep current json_object and rely on validator; optionally use official SDK parse with generated schema. | No new external dependency for existing mode; validator is already tested | Already the state that produced 2/108-ish shape errors; cannot guarantee shape; SDK.parse would add a dependency and require existing custom fetch adapter changes; not minimal; No value vs A which uses provider-native schema | Keep validator as defense-in-depth; don’t treat current JSON Object as sufficient; don’t add SDK dependency now. |

### 3.2 推荐：先 A1（JSON Schema strict）

- 证据：官方 Alibaba Cloud Model Studio “Structured output”页（更新到2026-12-15）说明 JSON Schema 模式会严格遵循 schema；在支持列表列有 **qwen4-max**，可使用 `response_format:{type:"json_schema",json_schema:{name,strict:true,schema}}`。JSON Object模式只保证合法JSON，不保证结构；当前代码只用了json_object。官方链接：<https://www.alibabacloud.com/help/en/model-studio/qwen-structured-output>。
- **最小改变**：在 `mvp1/src/provider.mjs` 构造同一 Chat Completions 请求时，把response_format从json_object改为JSON Schema（schema对象手工定义，不新增依赖）。新增 `mvp1/src/match-output-schema.mjs` 导出schema；保留现有`parseModelJson`+`validateModelShape`作为第二道校验，不删除任何现有断言。
- **Schema要点**：top-level required=[requirement,candidates,insufficient_reason]、additionalProperties=false；requirement和candidate required全字段、additionalProperties=false；clarity/fit_level枚举；`candidates.maxItems=3`；候选每项required4字段、evidence_ids.maxItems=4；数组里的元素类型限制。可以用 `if/then` 表达“clarity非clear→candidates maxItems0”，但不要一次把全部业务规则塞进schema——`uniqueItems`等不是官方支持关键字，重复tool/evidence、数字长度、trim、evidence归属/verified、非空等继续留给本地validator。
- **对官方注意点的处理**：官方文档说启用结构化输出时不要设 `max_tokens`（可能截断JSON）；当前provider总会发送3000。因此schema路径需要**在该请求中省略max_tokens**或明确采用官方推荐做法；这会增加潜在的输出token成本，必须记录usage并按请求预算监控。不能以无证据的“max_tokens截断就是根因”替代这个已知官方建议。
- **兼容**：官方支持列表虽列qwen4-max，但当前自定义Workspace endpoint必须有一次**canary**：先只对新schema发一条正常查询，确认HTTP200、结构、证据/grounding正常；canary不改变现有生产默认；若400/不支持，回退到json_object+validator，进入A2而不硬推。

### 3.3 A2（有边界的结构重试）——只在有需要时启用

- 建议处理 `ModelOutputError INVALID_JSON/INVALID_SHAPE`（只在一次成功的provider响应得到无效模型内容之后）最多一次重试，**用完全相同messages重发，不采用错误反馈/修复式再生成**。不给grounding拒绝、用户输入、配置、auth、model refusal重试。
- **错误分类**：可重试 = 上述两类模型结构失败/空content（若finish_reason不是content_filter）；已有临时`TIMEOUT/RATE_LIMIT/UPSTREAM(5xx)/NETWORK`保留原网络重试但必须共享总预算；不可重试 = `MatchInputError`、`NOT_CONFIGURED`、认证/权限/参数类4xx、grounding拒绝（`NO_VERIFIED_EVIDENCE`等）、安全拒绝、重试耗尽。**当前代码把非429 4xx都归类UPSTREAM并重试，这是要一起纠正的类别问题。**
- **不能叠加失控**：当前 `callLlmChat` 的 `maxAttempts=2` 自己就可能2次HTTP调用；如果在matchNeed外层再加“一次重试”而不共享预算，最坏变4次。设计建议：一个请求的总LLM HTTP尝试上限设为≤2（包含原网络重试）；只有尚未用满才允许一次结构重试，超过就失败关闭。若团队希望保留“第一次超时后第二次shape错仍可再试”的最多3次方案，需要Human单独批准并设总时限/费用监控；默认我不推荐在未知成本上放开。
- **成本影响**：R1 107次里2次结构错误=1.87%；最多一次额外调用只在这些失败上发生。若都能挽回，平均调用从1.00→最多1.019次；但每次调用通常十几秒、输入目录很长，成本/时延仍不小，且可能一次就失败。先做A1（不额外调用）；只有A1实测仍有形错时才加A2。
- **原始输出可追溯**：失败时记录尝试序号、错误路径列表、`finishReason`、`usage`、模型/provider、原响应content的hash/受控副本，放到服务端审计日志（不写DB、不回传raw内容给浏览器；含用户query的日志需脱敏/短保留）。保留R1原始107条也不可被覆盖。若需要跨请求持久追踪，另外审批，不属本轮。
- **安全降级**：重试耗尽/不可解析时返回明确“模型本次没有返回可解析结果，请重试”的错误；**候选空而不是伪造**；不把模型原文里的猜测变候选。可把HTTP状态与现有 `ERROR_STATUS.INVALID_SHAPE:422`/`INVALID_JSON:502`对齐（当前/match default 502需统一）；无论状态码如何，用户看到无捏造推荐。

### 3.4 不推荐 C（格式修复式重问）作为本轮主方案

保留原输入/目录，加上无效输出再让模型“只改格式”，可能改变候选、证据、排序；即使校验通过也无法证明没有语义漂移，而且会重发大面积 Prompt，成本更高。若未来必须研究：只允许格式字段修完，保留前后候选/证据/顺序的差异审计，任何语义字段改动则丢弃；本轮不做。用官方SDK的parse会自动生成schema但需新增依赖，不采用；当前手工schema+已有validator已经够。

## 4. I-02 方案设计

### 4.1 选项比较

| 选项 | 机制 | 优点 | 风险 | 建议 |
|---|---|---|---|---|
| A Prompt-only prohibition | Tell model not to emit weak candidates that cannot satisfy core needs. | Cheapest; could improve first-try quality | No enforcement; 4 R1 weak candidates were already honestly labelled weak; Cannot be regression-tested deterministically; leaves server gate absent | Use as wording refinement only, not as sole fix. |
| B Server-side filter: weak not recommendable; strong/possible kept | After groundModelOutput accepted, drop fit_level==="weak" from candidateList; preserve others/order; if empty use existing insufficient reason; report suppressed count. No uncertainty keyword parsing. | Uses existing required structured enum; deterministic, testable, no DB; Keeps possible candidates (R1-02, R1-25 top1, R1-31, R1-32) and removes all 4 R1 weak negatives; Filtering only drops candidates; never invents or rereanks | Trusts model fit labels; a mislabelled weak as strong remains (model knowledge/calibration risk); Could hide useful marginal leads; may reduce candidate count; needs prompt semantics alignment | Primary; implement after R2-A. |
| C Parse uncertainty text for negative phrases | Regex/keyword parse words like 无法/未/不能 to drop. | Could catch contradictions even if fit inconsistent | Brittle to paraphrases/negation/language; unverifiable; banned by design principle; could be gamed | Do not implement. |
| D New structured per-candidate gate field | Add e.g. satisfies_core enum strong-equivalent independent of fit_level. | Potentially clearer semantics | Extra output contract/schema/prompt/test surface; R1 fit_level already gave the exact signal for all 4 cases; larger change than needed now | Defer until model mislabels fit in real eval; not in minimal R2-B. |

### 4.2 推荐：R2-B 服务端 `weak` 过滤，不解析 uncertainty

1. 位置：在 `groundModelOutput` 的 evidence/约束验证之后、`matchNeed` 生成最终candidateList处（`mvp1/src/matcher.mjs:79-86`）。保留grounding原来的rejected逻辑不动。
2. 规则：从 `grounded.accepted` 中移除 `fit_level === "weak"`；`strong`/`possible`按原顺序保留；不从别的地方补足Top3。拟新增诊断字段如 `suppressedWeakCount`（只计量，不改DB）。
3. 只剩weak/全部过滤：返回 `candidates=[]`，`insufficient_reason`至少是“现有证据不足以推荐能完成核心任务的工具；模型只给出弱相关候选。”既有UI的空结果分支会显示“资料不足”；不编造。是否把 `requirement.clarity` 改写成 insufficient_info 可另行决定，先不篡改模型对“需求是否清楚”的判断。
4. Prompt：把规则8的词义收紧——`weak`不是可推荐的候选，只是相关但不足；若不能直接支撑核心任务/硬约束，不要输出该候选（或输出也不会展示）。`possible`（部分满足但有用）与`strong`保持定义。提示词先做，但**服务器过滤是强制门槛**。
5. 明确禁止：不解析 `uncertainty` 的自由文本；不因任何不确定性就过滤`possible`；不为凑3个保留weak；不改排序/分数。

### 4.3 对R1既有结果的离线模拟

- R1首轮45个返回候选中5个 `weak`（R1-06/07/09/18/24）；过滤后40个候选。预设 `should_not_recommend` 命中4→**0**；R1首轮预期结果保持 **39/40**，Top1无损失。
- R1-25的**Top1 GIMP是possible**，过滤只删weak，所以不会被误删；R1-02的LosslessCut、R1-31的HandBrake、R1-32的Stirling PDF等possible也是期望答案。若有人想“只留strong”，会直接误伤这些，所以不建议。
- 4个指定回归案例：R1-06删LosslessCut补位、R1-07删Krita补位、R1-09删GIMP补位、R1-24删LosslessCut补位；四个Top1保持。

## 5. I-03 硬约束识别与验证设计

### 5.1 现状13项的分类

| 分类 | 当前已有 canonical token | 缺口 |
|---|---|---|
| 成本与许可 | 免费、开源 | 无商用/免费额度等 |
| 平台 | macOS、Windows、Linux、Android、iOS、跨平台 | 平台/版本语义较清楚，可继续保留 |
| 功能/技术 | Notebook、Python、SQL | OCR、合并PDF、录屏、批处理等未进入统一词表，通常应留在任务/证据层 |
| 操作/环境 | 浏览器、本地 | 离线、无需安装、批处理等未覆盖 |
| 质量 | 无 | 无损、无损画质 |
| 格式 | 无 | Markdown原生渲染、开放格式 |
| 账号/权限 | 无 | 无需账号、免登录 |
| 协作 | 无 | 多人协作 |

**原则：** 不是把所有功能名词变成硬约束；只有“跨工具可验证的二元要求”才进规范表。每个新增项需指定分类、用户说法、缺省模态（必需/可选/未知）、证据要求/范围、无证据处理、是否追问。

### 5.2 六个重点约束的规范化与证据规则

#### 无损处理 (`lossless_processing`) — 质量约束
- **用户说法**：无损；不降低画质；无损剪辑/处理。
- **模态**：必须示例“必须无损/只能无损/不能降画质”；可选示例“最好无损/尽量不降画质”；不明确时问：“你要求无损处理，还是只是尽量保持画质？”。
- **标准化**：模型只能从注册表枚举 id 中选；同时保留原始短语。服务端验证id在注册表，否则归入未识别硬要求——不得猜。
- **证据要求**：exact quality + relevant operation in verified evidence (e.g. Cut and trim video and audio losslessly); not just tool name LosslessCut。
- **当前可核对依据**：cev-cb072760-1 (LosslessCut)。
- **无证据时**：If required and no specific evidence: status unknown; do not treat satisfied.
- **特别警示**：Searching literal “lossless” also matches the product name LosslessCut in cev-cb072760-4, which is not proof.

#### 不重新编码 (`no_reencode`) — 操作/质量约束
- **用户说法**：不重新编码；不转码；直接流复制；只换封装 remux 不改码流。
- **模态**：必须示例“必须不重新编码”；可选示例“最好不转码”；不明确时问：“需要保留原码流不重编码，还是可以接受重新编码？”。
- **标准化**：模型只能从注册表枚举 id 中选；同时保留原始短语。服务端验证id在注册表，否则归入未识别硬要求——不得猜。
- **证据要求**：explicit no re-encode for the operation; claim/quote must cover the requested operation (cut/remux); not equal lossless。
- **当前可核对依据**：cev-cb072760-2 (LosslessCut remux without re-encoding)。
- **无证据时**：unknown not satisfied; no keyword-only inference.

#### 无需账号 (`no_account`) — 账号及权限约束
- **用户说法**：无需账号；免登录；不用注册；无账号使用。
- **模态**：必须示例“不能要账号/必须免登录”；可选示例“最好不用注册”；不明确时问：“是否可以不创建账号直接使用？”。
- **标准化**：模型只能从注册表枚举 id 中选；同时保留原始短语。服务端验证id在注册表，否则归入未识别硬要求——不得猜。
- **证据要求**：explicit no account/login/registration needed for the tool action; not implied by free/open-source/summary。
- **当前可核对依据**：**当前无证据**。
- **当前缺口**：0/68 evidence mention account/login/账号/登录. LocalSend summary says no account but summary is a non-citable profile field (prompt rule 2).
- **无证据时**：Before adding this to active vocabulary, add official evidence; otherwise required no_account marks LocalSend unknown and would reject the R1-11/22 answer that is actually correct.

#### 多人协作 (`multi_user_collaboration`) — 协作约束
- **用户说法**：多人协作；和同事一起编辑；团队共享白板；实时共同编辑。
- **模态**：必须示例“必须多人协作”；可选示例“最好支持协作”；不明确时问：“你指多人同时编辑，还是只需分享链接/文件？”。
- **标准化**：模型只能从注册表枚举 id 中选；同时保留原始短语。服务端验证id在注册表，否则归入未识别硬要求——不得猜。
- **证据要求**：explicit human multi-user/shared collaboration for the activity。
- **当前可核对依据**：ev-excalidraw-01；ev-excalidraw-02。
- **无证据时**：Do not use “collaborate with agents” in ev-vscode-01 as evidence for human collaboration; mark unknown for VSCode.
- **特别警示**：Keyword collaborat in vscode is insufficient; scope/qualifier is essential.

#### Markdown 原生渲染 (`markdown_native_render`) — 格式约束
- **用户说法**：Markdown 原生渲染；Markdown 代码块自动显示；GitHub 文档里直接显示。
- **模态**：必须示例“必须能在 GitHub Markdown 原生渲染”；可选示例“最好在 Markdown 里能看到”；不明确时问：“你想在哪个 Markdown 平台渲染？”。
- **标准化**：模型只能从注册表枚举 id 中选；同时保留原始短语。服务端验证id在注册表，否则归入未识别硬要求——不得猜。
- **证据要求**：explicit native rendering in the requested Markdown context; qualifiers must match (GitHub Markdown vs any Markdown)。
- **当前可核对依据**：cev-9d247c76-4 (Mermaid renders directly in Markdown on GitHub)。
- **无证据时**：“Markdown-inspired syntax” (cev-9d247c76-1) or supporting Markdown files is NOT proof; scope limited to GitHub per evidence.
- **特别警示**：Do not generalize to Obsidian/arbitrary Markdown.

#### 开放文件格式 (`open_format`) — 格式约束
- **用户说法**：开放格式；文件不被锁定；数据可长期拥有；可迁移的开放文件格式。
- **模态**：必须示例“必须使用开放文件格式”；可选示例“最好不是封闭专有格式”；不明确时问：“你要求开放文件格式，还是只要有导出功能？”。
- **标准化**：模型只能从注册表枚举 id 中选；同时保留原始短语。服务端验证id在注册表，否则归入未识别硬要求——不得猜。
- **证据要求**：explicit “open file formats” / data ownership; not merely import/export。
- **当前可核对依据**：ev-obsidian-02。
- **无证据时**：No exact evidence => unknown; import/export is not enough.

### 5.3 模态/验证结果的数据结构（不写数据库）

- **用户模态（requirement level）**：`required` = 必须/只能……，只能在hard_constraints；`optional` = 最好/尽量……，放soft_preferences；`unknown` = 措辞不清或无法判定是否硬性，服务端发澄清问题，而不是自行假设。保留原字段名，不改DB。
- **证据判定（evidence verdict）**：`supported` / `contradicted` / `unknown_no_evidence` / `not_applicable`。required+supported才可显示为满足；required+contradicted或unknown不得标成“满足”，应过滤或明确说未核实。可选约束可保留为软偏好、不影响筛选。
- **建议运行结果**：候选级 `constraint_checks:[{id,status,evidence_ids,scope}]`（只在本次响应中）；当前`hard_constraints`改为注册表ID（或保留token+映射）。若新增模型输出字段，要同步 `validateModelShape`（严格字段集）和测试。不做数据库字段/迁移。
- **多约束组合**：所有required必须全部supported（当前 `checkHardConstraints` 的“循环全部约束”语义要保留）；一条unknown/contradicted就过滤；optional不阻塞。
- **自检**：没有证据/证据范围不够时 `unknown`，绝不把“支持视频”当“不重编码”，“开源”当“无账号”，“Markdown文件”当“原生渲染”，“collaborate with agents”当“多人协作”。

### 5.4 证据映射与“不是关键词”

- 建议新增代码侧、版本化的约束—证据注册表：每个 `constraint_id` → `[{tool_id,evidence_ids,scope,polarity}]`。每条都必须对应已存在且verified的evidence_id；由人工审核 scope/限定语；服务端只在候选引用的evidence上查这个注册表，不再用 `includes` 子串判断。
- 例：no_reencode→LosslessCut `cev-cb072760-2`（remux）; lossless→`cev-cb072760-1`（无损剪切）; multi_user_collaboration→Excalidraw `ev-excalidraw-01/02`; markdown_native_render→Mermaid `cev-9d247c76-4`，**scope只到GitHub Markdown**; open_format→Obsidian `ev-obsidian-02`; no_account→**当前无**，先标记unknown，不启用强制过滤。
- 不把 `cev-cb072760-4` 当无损证据（其文本是“LosslessCut will always be free…”品牌名）；不把 `ev-vscode-01` 的 collaborate with agents 当多人协作；不把 “Markdown-inspired” 当原生渲染。
- 如果不新增数据文件，至少将这些人工审核的映射放在一个独立注册表模块，由 `checkHardConstraints`读取；不能凭模型自述通过。
- 对于数据缺失：先记录 `unknown`，不要据此声称满足。之后要补充官方证据/审核才可开启；**补证据属于数据修改，需另一次明确授权，本轮没有做也不能自动做。**

## 6. 三个问题的关系与是否统一数据结构

- **I-01 → I-02/I-03**：I-02的过滤与I-03的约束结果都依赖shape/parse成功。若I-01不解决，新字段/更严格schema可能更容易500/502；A必须在B/C前落地并测量。
- **I-02 → I-03**：两者可以合流成一个“候选是否可推荐”的后置门槛：先grounding证据校验（不变），再fit_level过滤（B），再required约束验证（C）。不需要把代码重构成大系统：I-02先独立提高正确性；I-03作为第二步加在同一个位置。
- **统一结构**：运行时字段/结构可以共享（候选含fit_level与constraint_checks），但**不要为了统一外观修改现有数据库**。A是provider/请求层；B是一个filter函数；C是约束spec+证据map。三层可各自回滚。
- **不建议**把三件事合成一个big-bang：A可单独上/回滚；B无额外LLM调用、可单测；C数据成本和误差最高。分阶段可保持每步可验收。

## 7. 实施顺序与工作包

### 7.1 顺序与门槛

1. **R2-A1**：qwen4-max JSON Schema strict + 现有本地validator作为后备 + provider请求参数/错误分类修正。通过canary+单元测试后，做R1 40条同集复跑；无结构失败、无准确率下降才进入下一步。
2. **R2-A2**：只有A1实测仍存在 INVALID_JSON/SHAPE 才开启有限形状重试；共享总调用预算；否则不做。
3. **R2-B**：用`fit_level`做post-grounding过滤；离线R1回放+单测+服务端HTTP测试；可以在A1之后、A2之前；B不依赖额外LLM调用。
4. **R2-C0**：加入约束注册表/证据锚点/约束检查，但先shadow（只记录判定、不过滤），特别是 no_account 尚无证据时不得启用强制。
5. **R2-C1**：按每个spec的证据覆盖率开通required过滤；开放unknown展示；重复R1及补充测试，确认无假阴性。

**建议执行顺序：** A1 → B →（如A1测量需要）A2 → C0 → C1。也可A1→A2→B→C；但不能B/C先于A，更不能一次全改。

### 7.2 修改文件/范围与迁移（只是设计清单，未改）

| 工作包 | 修改文件（预计） | DB/schema迁移 | 新增依赖 | 测试 | 回滚 |
|---|---|---|---|---|---|
| R2-A | mvp1/src/provider.mjs、mvp1/src/matcher.mjs、mvp0/src/app.mjs、mvp1/src/match-output-schema.mjs | 否 | 否 | mvp1/tests/provider.test.mjs、mvp1/tests/output-validator.test.mjs、mvp1/tests/matching.test.mjs、mvp1/tests/server-match.test.mjs、new mvp1/tests/schema-retry.test.mjs | 回退该包的文件/开关；无DB数据回滚 |
| R2-B | mvp1/src/matcher.mjs、mvp1/src/prompt.mjs、mvp1/tests/low-fit-filter.test.mjs、maybe small R1 golden-candidate fixture | 否 | 否 | low-fit-filter.test.mjs、matching.test.mjs、server-match.test.mjs | 回退该包的文件/开关；无DB数据回滚 |
| R2-C | mvp1/src/constraint-check.mjs、mvp1/src/prompt.mjs、mvp1/src/matcher.mjs、mvp1/src/output-validator.mjs、mvp0/src/app.mjs (only if showing reason/status)、mvp1/src/constraint-specs.mjs、mvp1/data/constraint-evidence.json、mvp1/tests/constraint-semantics.test.mjs、mvp1/tests/fixtures/constraint-cases.json | 否 | 否 | grounding.test.mjs、eval-data.test.mjs、matching.test.mjs、server-match.test.mjs (display) | 回退该包的文件/开关；无DB数据回滚 |

**不涉及数据库 schema、不新增 npm 依赖、不需要数据迁移。** R2-C新增的是版本化代码注册表/映射文件（不是数据库列），在Human授权实现时按代码评审管理；`no_account`证据补全若需要改DB，是另一次数据授权，不是本设计可自动做的事。

## 8. 测试与验收设计

以下测试是**下轮实现时要加**，本轮没有编写或修改测试。全部要保留现有90个测试与R5后108/108基线。

### I-01 结构稳定性

| 测试ID | 用例 | 预期 |
|---|---|---|
| A-T01 | normal valid JSON | shape ok; 1 provider call; no fallback |
| A-T02 | candidate extra field fit_note | INVALID_SHAPE; no recommendation; with retry -> success if next valid; 2 calls total |
| A-T03 | missing required field requirement.clarity | INVALID_SHAPE; no fallback recommendation |
| A-T04 | malformed JSON / fenced JSON | malformed -> INVALID_JSON; retry once allowed; no parsing of arbitrary text into facts |
| A-T05 | model refusal or empty output | empty content becomes typed error; refusal not retried into jailbreak; no candidates, no fabricated guess |
| A-T06 | retry succeeds: invalid shape/invalid JSON then valid | returns valid grounded result; exactly 2 model calls; original invalid output hash logged; usage totals available |
| A-T07 | retry exhausted (2 malformed responses) | typed report error, no candidates, no fallback guesses; call count <=2 |
| A-T08 | request shape and parameters | captured body uses response_format json_schema strict + additionalProperties false; no max_tokens in schema path; model unchanged |
| A-T09 | non-retryable input/config/auth/grounding rejections | 0 retry; no answer shopping on NO_VERIFIED_EVIDENCE/grounding; auth/schema 400 is non-retry (fix current UPSTREAM classification) |
| A-T10 | legacy local validator remains defence | unknown evidence / extra URL / quote injection / wrong evidence still rejected exactly as before |

### I-02 弱匹配过滤

| 测试ID | 用例 | 预期 |
|---|---|---|
| B-T01 | 明确满足核心需求 strong | kept; top1 unchanged |
| B-T02 | 部分满足但存在不确定性 possible | kept (e.g. R1-02 alt, R1-25 top1, R1-31 HandBrake, R1-32 Stirling); uncertainty shown |
| B-T03 | 明确不满足核心需求 weak only | not returned; candidates=[]; insufficient_reason nonempty, no fake fill |
| B-T04 | Top1 correct but Top2/3 weak (R1-06/07/09/24) | only strong/possible retained; top1 remains; negative candidate never rendered; suppressed count recorded |
| B-T05 | all candidates weak after filter | empty candidate list and explanatory insufficient_reason; no forced top3 |
| B-T06 | R1 first-round offline replay | 45→40 candidates; should_not hits4→0; outcomes39/40 preserved; no top1 loss; possible preserved |
| B-T07 | do not parse uncertainty text | test fixture has uncertainty string with negative words but fit_level is strong/possible; candidate kept (or at least no keyword-based logic asserted). Filters only structured fit |
| B-T08 | no weak filter on hard constraint or evidence layer | existing grounding rules unchanged; evidence/validation metrics stay clean |

### I-03 硬约束语义验证

| 测试ID | 用例 | 预期 |
|---|---|---|
| C-T01 | 7 categories and six sample specs have classification coverage | each category includes >=1 spec/example; six focus constraints represented |
| C-T02 | synonyms: 无损/不可逆? 免账号, 不转码, 多人协作, GitHub 原生渲染, 开放格式 | recognized canonical id; no false id; modality preserved; ambiguous -> ask |
| C-T03 | negation and modality | “不要求无损/最好支持” is optional; “必须免登录” required; ambiguous wording asks rather than assumes |
| C-T04 | combined constraints | all required must be supported; one missing/unknown → candidate filtered; optional doesn’t block |
| C-T05 | official evidence supports constraint | supported with exact evidence id/scope; e.g. LosslessCut ev-...2 no_reencode, Excalidraw collaboration, Mermaid GitHub Markdown, Obsidian open_format |
| C-T06 | no evidence for constraint | unknown, not satisfied; do not accept candidate as meeting must |
| C-T07 | evidence contradicts constraint | contradicted; reject; test fixture claims “需要登录” vs no_account |
| C-T08 | keyword false positives | “LosslessCut” brand, “Markdown-inspired”, “collaborate with agents”, “视频导出”, “开源” alone never satisfy no-reencode/markdown/collab/no-account |
| C-T09 | scope mismatch: GitHub native vs arbitrary Markdown | GitHub scope supported; general Markdown returns unknown/partial, not satisfied |
| C-T10 | current evidence gap for no_account | 0/68 evidence mentions account/login; LocalSend summary claim not citable; no_account returns unknown, never supported |
| C-T11 | no database migration; registry evidence ids all exist and verified | registry validated against DB in read-only tests; no schema changes |
| C-T12 | R1 107 baseline regression/shadows | original R1 JSON untouched; after activation no gold top1 loss attributable to new constraint unknown; otherwise stay shadow mode |

### 验收标准

**R2_A**：
- All I01 test cases pass
- On same R1 40 set after implementation: 0 invalid-shape HTTP502; predicted/observed outcome >=39/40; no drop in single Top1/3, multi4/4, clarify3/3, no_suit3/3
- No evidence/grounding rule change: evidence citations 97/97 still valid if same responses
- Per-request model calls stay within agreed cap (recommended ≤2 total; schema path alone adds no call)
**R2_B**：
- All I02 tests pass; offline replay 45→40 candidates, should_not4→0, outcomes unchanged; no top1 loss
- No uncertainty text keyword filtering in code/test; possible candidates retained
- When all candidates weak, empty list + explanatory reason, not filled to3
**R2_C**：
- All I03 tests; no false accept from keywords/negation; unknown surfaces explicitly
- Six focus specs and 7 categories documented; evidence map ids validated against evidence
- Before activating no_account: add its official evidence (requires separate authorization) and re-check R1 gold
**global**：
- No DB migration; existing evidence/vocab semantics not silently changed; R1 107 artifacts hash unchanged; read-only baseline not altered

**历史和不可修改数据：** R1 107次原始记录及R1报告保持原hash；本轮新增的仅是上述R2报告/JSON。R2的回归以“同一40条输入、同一模型，配置不变”为对比；不得修改输入、Prompt（除了计划中的词义修正被单独版本化）、模型、参数来追求更好分数。

## 9. 成本、风险与回滚

### R2-A no extra call
- JSON Schema is one request; no added call; however schema tokens and max_tokens omitted may change output token cost; must log usage. Provider 4xx must be non-retry (current code makes all non-429 4xx UPSTREAM retryable).
- 回滚：Revert provider/matcher/app changes; fallback json_object+validator.

### R2-A retry cost cap
- R1 observed 2/107 invalid-shape failures (1.87%); one retry could add ≤1 extra high-cost call only on failures. Never stack uncontrolled: cap total model attempts per match at2 incl existing network retries; no retry on grounding failures, user input/config/auth/refusal.
- 回滚：Disable shape retry via code flag; keep schema/validator.

### R2-B cost
- No extra LLM calls; may reduce candidate count/coverage; possible candidates include correct top1 R1-25; do not filter possible.
- 回滚：Revert matcher filter; no data/DB reversal.

### R2-C effort
- Needs carefully reviewed evidence-to-constraint map and evidence additions (especially no_account). A wrong map can reject good tools or accept wrong ones.
- 回滚：Run C0 shadow only, disable new specs and restore old checker; no DB migration.

- 目前没有为本次设计执行任何开销性LLM调用；成本估算依据R1 107次统计（首轮平均15.48s）和调用次数，不是新实测。
- A的schema token可能增加输入成本、max_tokens省略可能提高最大输出费用；必须monitor `usage`（provider成功响应含usage，但失败时当前未保留）。
- C的证据人工审核是主要成本；失败时回退到旧13项，绝不反向改证据。

## 10. 明确不做的方案与原因

- New retrieval/embedding reranker: R1 has no recall or ranking miss among valid responses; adding it would add complexity without evidence.
- Large unified refactor or DB schema migration: not needed for the three causes and violates preference for no migration.
- Adding dozens of natural-language keywords and substring matching: false positives shown.
- Lowering strict validation / silently parsing malformed JSON into guesses: violates current safety contract.
- Automatic retry for grounding rejections or model safety refusals: answer shopping/ policy risk.
- Second LLM judge for every constraint: extra cost/latency/unreliable; not minimal.
- Replacing provider/model: R1 valid-response quality strong; no evidence of model replacement benefit.

## 11. 最终建议（等待 Human 复核与单独实施授权）

1. **先做** R2-A1（JSON Schema strict + 保留本地validator；请求参数/错误分类的小修），并把 semantic preservation 当作明确验收：无推荐准确率回退，0结构错误。
2. **然后**做 R2-B（只过滤weak，保留possible/strong；4个R1指定案例必须消失，Top1保持）。
3. **A1若实测仍有结构错误**，才做R2-A2；必须共享总调用预算，不重试grounding/安全拒绝。
4. **最后**做R2-C，先影子验证和人工审核过的证据锚点，no_account在证据补全前不能启用。

**本轮没有执行以上任何修改，也没有开始下一阶段；请 Human 复核本方案并另行授权实施。**

## 12. 只读保护核验（结束）

- 数据库摘要/计数与开始相同：`69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`；tools=21, evidence=68, candidate_events=41, pending=24；`integrity_check=ok`、`foreign_key_check`0。
- HEAD仍为`98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，main；工作区路径 **122→124**，仅新增R2报告和设计JSON；staged 0；无代码/Prompt/测试/数据库改动；无commit/push/reset/clean/切换分支；R1的107原始评估文件hash未变。
- 本轮新增文件只有：`mvp2/MVP2_2_R2_RECOMMENDED_FIX_DESIGN_REPORT.md`、`mvp2/acceptance/mvp2_2-r2-recommended-fix-design.json`。

## 13. 可复用的现有成熟能力（明确清单）

- **qwen4-max 原生 JSON Schema 结构化输出**（官方文档，本轮只读核实支持）替代自建解析/修复框架；**不新增 SDK 或依赖**。
- **现有 `parseModelJson` + `validateModelShape`**继续作为第二道验证，保留未知工具/伪造 quote/额外字段的严格拒绝，不削弱安全边界。
- **现有 `groundModelOutput` 的 evidence 存在性/归属/verified 校验**保持原样，不用重新发明一套证据校验。
- **现有 `fit_level` enum（strong/possible/weak）**作为 I-02 的唯一定量 fit 信号，**不新增第二套布尔字段**；R1的4个指定弱匹配案例可直接作为离线回归 fixture。
- **现有 `callLlmChat` 的透明错误分类/有限重试骨架**可扩展为 schema 重试和总调用预算，不需要新后台队列。
- **现有 `hard_constraints` → `checkHardConstraints` 的入口**保留；“如何识别/怎么验证”换成约束 spec 注册表+已审 evidence ID 锚点即可，不必做大重构。
- **现有已核验的68条 evidence**及Evidence原始quote体系；`constraint-evidence`映射只引用已存在、已verified的evidence_id，不创造新事实。
- **现有测试设施**：`freshDb()`/fakeProvider/`matchNeed`/`groundModelOutput`和 R1的107次冻结记录，可直接用于每次回归；不修改R1交付。

**明确不需要的成熟能力：** 向量检索、reranker、SDK parse依赖、LLM second judge、数据库迁移/搜索索引。当前证据未显示这些是这三个问题的瓶颈；引入它们会扩大范围，而不是最小修复。

## 14. P0 / P1 / P2 优先级对照

| 优先级 | 问题/工作包 | 建议的最小动作 | 为什么在此优先级 |
|---|---|---|---|
| **P0** | I-01 / R2-A1（必要时A2） | 先用 qwen4-max JSON Schema strict，保留本地validator；只有仍有结构失败再用有限重试 | 合法需求直接得到502，属于可用性失效；A不需新依赖且可回归，应该先解决 |
| **P1** | I-02 / R2-B | grounding后只过滤weak，保留possible/strong；空结果如实显示 | 4/30 Top1正确的响应仍展示自认不满足的候选，会误导选择；改动小、可离线回放验证 |
| **P1** | I-03 / R2-C0→C1 | 约束分类+少量spec+人工审过的evidence锚点；先shadow，再按证据是否齐备开启 | 许多关键要求无法被机检；直接扩词会导致误伤/假阳性，需数据与审核，故在A/B后 |
| **P2** | I-04 证据粒度/strong校准 | 为14个证据≤2条的工具补核心官方证据并校准prompt强标签 | 当前top1仍正确，属于覆盖与信心校准风险，不是马上阻断 |
| **P2** | I-05 尾延迟/账单可观测 | 记录attempt/usage/总预算，延迟>60s有明确提示 | 4/107>60s，但非推荐正确性问题；依赖A的重试预算设计 |

**最终建议不是一次做完四件。** 只获批一项时先做 R2-A1；获批两项加 R2-B；R2-C 必须单独审核约束—证据映射，且 `no_account` 现有 evidence 不足，未补证据前不得强制过滤。
