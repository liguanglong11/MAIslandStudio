# MAIsland Studio — MVP-2.2 / R2-A1 Strict JSON Schema Output Implementation Report

生成时间：2026-12-15 15:35（Asia/Shanghai；UTC 07:35）  
报告版本：1.0  
**最终状态：PARTIAL — R2-A1 实现与回归测试完成，但 qwen4-max 在 strict JSON Schema 请求下仍有少量 INVALID_SHAPE，结构稳定性验收未完全达到。**

机器可读验收记录（含64次逐调用结果、原始HTML、strict请求观测、6次诊断重放及测试/数据库/Git证据）：  
[mvp2_2-r2-a1-strict-json-schema-implementation.json](acceptance/mvp2_2-r2-a1-strict-json-schema-implementation.json)

本轮只授权并实施了 R2-A1。**没有实现 R2-A2（结构错误重试）、R2-B（weak过滤）或 R2-C（硬约束语义验证）**；Prompt、Matcher、Evidence、数据库、模型/Provider配置均未修改。

---

## 0. 结果摘要

### 0.1 实现已完成

- 当前 `aliyun-bailian / qwen4-max` 的 Chat Completions 请求使用官方 JSON Schema strict：`response_format: {type:"json_schema", json_schema:{name:"maisland_match_output", strict:true, schema: MATCH_OUTPUT_JSON_SCHEMA}}`。
- strict 请求**不再发送 `max_tokens`**（当前非 strict 请求仍保留原 `max_tokens`，未换成未经核实的其他参数）。
- `validateModelShape` 完整保留；`parseModelJson → validateModelShape → groundModelOutput` 顺序未变。
- 仅做两项配套错误处理：`ModelOutputError INVALID_SHAPE` 按现有 `ERROR_STATUS` 返回 **422**（原为 default 502）；非429 4xx 由 `UPSTREAM` 改为新的 **`REQUEST_REJECTED`**，因此不再被重试。
- 没有新依赖，没有 schema/数据迁移，没有新增重试调用。

### 0.2 测试结果

| 验证 | 结果 |
|---|---|
| 现有完整单元测试（修改前，基线） | **90/90 PASS** |
| 修改后完整单元测试 | **100/100 PASS**（原90个全部保留且通过；新增10个；0失败） |
| MVP-0 HTTP 验收 | **11/11 PASS** |
| MVP-1 HTTP 验收（真实 qwen4-max，重启新代码后） | **7/7 PASS**，`checked_at=2026-12-15T07:19:37.357Z` |

### 0.3 真实模型结果（64次正式复跑）

- 40条完整 R1 首轮复跑 + 8条代表样本各追加3次重复 = **64次 `/match`**；**63次成功、1次 HTTP 422 INVALID_SHAPE、0次 INVALID_JSON、0次 HTTP 502**。
- 40条首轮：预期结果 **39/40**；单答案 Top-1/Top-3 **29/30**；4复合、3澄清、3无合适全部正确。
- 代表样本重复部分为8条×3=24次，**24/24 全部达预期，3次重复候选列表完全一致8/8条**。具体见第6节。
- 所有64条严格 Schema 请求都实际发送了 `json_schema` / `strict:true` / **无 `max_tokens`**；LLM HTTP 日志正好64条、每条状态200 → **本批无重试**。
- **先前两个结构失败案例已恢复**：R1-16 Obsidian 现在连续 **4/4** 成功；R1-31@SYN1（fit_note） **3/3** 成功。
- **但出现一个新的残存结构错误**：R1-08 JupyterLab，HTTP422，`$.requirement.missing_information: 应为字符串数组`。其原始返回把该字段输出为单一字符串而非数组。随后同输入3次重复均成功，但额外6次诊断重放中又出现3次同类错误。

**因此不是 PASS。** 按照授权“若A1后仍出现结构错误，只记录次数、案例和原因，不得自动加入A2重试”：本轮**没有加任何重试**；记录后停止，等待 Human 复核。

---

## 1. 基线、范围与官方API依据

### 1.1 开始前基线

- 工作区 `/Users/wang/Downloads/万事岛MAIslandStudio`；`main`；HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`。
- Git状态：**124条路径**（120 untracked + 4 pre-existing tracked modified）；staged 0。既有4个 tracked modified 是 `.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json`，不是本轮改动。
- DB：tools 21 / evidence 68 / candidate_events 41 / pending 24；`integrity_check=ok`、`foreign_key_check` 0；全表摘要 `69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`。
- 已阅读并遵循 R2 报告与设计 JSON。R1 原始107次数据与报告 hash 未修改。
- 修改前完整单元测试：**90/90 PASS**（已保存为回归基线）。

### 1.2 官方 API 参数核验

查阅 Alibaba Cloud Model Studio “Structured output”官方文档（页面最后更新：2026-12-15）：<https://www.alibabacloud.com/help/en/model-studio/qwen-structured-output>。

文档核实的事实（本轮以该文档为准）：

1. Chat Completions 的 JSON Schema 模式使用 `response_format:{"type":"json_schema","json_schema":{"name":...,"strict":true,"schema":...}}`。
2. 该页 JSON Schema 支持模型列表包含 **qwen4-max**；JSON Object 仅保证是合法 JSON，JSON Schema 声明严格遵循结构。
3. 文档列出支持的 `type`、`enum`、`const`、`required`、`additionalProperties`、`items`、`maxItems`、`maxLength`、`if/then` 等关键字；`uniqueItems` 等会返回400，因此没有在 schema 中使用。
4. 文档明确写：“**Do not set `max_tokens` when structured output is enabled.** This parameter caps the number of output tokens and defaults to the model's maximum. Setting it may truncate the JSON string mid-output, producing invalid JSON that fails to parse.”
5. JSON Schema 模式不需要 Prompt 含 JSON 关键字；现有未修改的 Prompt 仍包含 JSON。
6. 多模态输入（图像/视频/音频等）会自动回退 json_object；本路径的 messages 是**纯文本 string content**，不是多模态输入，因此不适用回退条款。

### 1.3 实际发送的请求

真实64次请求经本地 fetch 观测器确认：64/64 均为

- `model: qwen4-max`
- `messages`: 原 `buildMatchMessages` 的2条消息，未改 Prompt
- `temperature: 0`
- `response_format.type: json_schema`
- `response_format.json_schema.name: maisland_match_output`
- `response_format.json_schema.strict: true`
- `response_format.json_schema.schema.additionalProperties: false`
- `has_max_tokens: false`（字段被完全省略）
- `provider HTTP 200: 64/64`

（观测器不保存密钥/auth头；只保存模型、格式参数、query、响应状态等，见验收JSON。）

---

## 2. 代码修改清单与具体内容

本轮触及的商业代码只有 **3 个文件**（2处修改+1个新增schema模块），另有3个测试文件（1新增+2修改）。报告和验收JSON为新增交付。

| 文件 | 类型 | 具体修改 |
|---|---|---|
| `mvp1/src/match-output-schema.mjs` | **新增** | 导出 `MATCH_OUTPUT_SCHEMA_NAME='maisland_match_output'`、`MATCH_OUTPUT_JSON_SCHEMA`、`buildMatchResponseFormat()`。纯 JSON Schema 常量/构造函数，无新依赖。 |
| `mvp1/src/provider.mjs` | 修改 | `callLlmChatOnce`只当 `config.provider === 'aliyun-bailian' && config.model === 'qwen4-max'` 时使用 `buildMatchResponseFormat()`；该路径省略 `max_tokens`。其他 model/provider 保持 `json_object` 且保留原 `max_tokens`。非429 4xx改为 `REQUEST_REJECTED`（非重试）；429/5xx/网络/超时行为不变。 |
| `mvp0/src/app.mjs` | 修改 | `/match` catch 增加一行：`ModelOutputError` 且有现有 `ERROR_STATUS[error.code]` 时使用它 → `INVALID_SHAPE:422`、`INVALID_JSON:502`。其他业务错误分支/message 不变。 |
| `mvp1/tests/match-output-schema.test.mjs` | **新增** | 6个测试：JSON Schema结构通过/多余字段/缺失字段/类型枚举条件、文档支持词约束、validateModelShape 第二层。 |
| `mvp1/tests/provider.test.mjs` | 修改 | 补充 strict 请求体验证（json_schema strict、无max_tokens、其他model/provider不变）、非429 4xx不重试、5xx/网络仍重试。共新增2个测试。 |
| `mvp1/tests/server-match.test.mjs` | 修改 | 新增 INVALID_SHAPE→422 且无假推荐、INVALID_JSON保持502 两个HTTP测试。 |

**未修改**：`mvp1/src/prompt.mjs`、`mvp1/src/matcher.mjs`、`mvp1/src/output-validator.mjs`、`mvp1/src/constraint-check.mjs`、`mvp1/src/config.mjs`、工具/证据数据、数据库、`.env.local`、Provider/模型配置、任何R1/R2报告。`package.json`/lockfile无新增依赖。

### 2.1 JSON Schema实际约束（摘要）

- 顶层：type object、`additionalProperties:false`、required=`[requirement,candidates,insufficient_reason]`。
- `requirement`：所有8个Prompt字段 required；自身及嵌套对象 `additionalProperties:false`；`clarity`保留枚举；三个string数组有 `items:string,minLength1,maxLength160,maxItems10`。
- `candidates`：数组maxItems3；item required=`[tool_id,fit_level,evidence_ids,uncertainty]`、additionalProperties false；`fit_level`枚举保留；`evidence_ids` items字符串、minItems1、maxItems4。
- `insufficient_reason`: `["string","null"]`。
- `allOf`条件：clear时task非空；needs_clarification时clarifying_question非空；非clear时candidates maxItems0（与现有validator规则一致）。
- 这与原Prompt的“exactly this shape/no extra fields”一致。注意：原 `validateModelShape` 允许若干字段省略（例如非clear时candidates可省略），新Schema按Prompt要求它们必须存在或为空数组——所有真实成功响应及所有原有测试 fixture 都符合；未放宽任何已有校验。
- schema不把 `tool_id`/`evidence_id` 枚举写死，不查询DB；工具/证据存在性、归属、verified、硬约束仍由 `groundModelOutput` 校验。

### 2.2 严格作用范围

仅精确匹配 `provider=aliyun-bailian` 且 `model=qwen4-max` 的real请求使用strict。其他 model 或 provider 继续原 `response_format.json_object` + `max_tokens` + 原 retry 分类；有单元测试显式覆盖。Mock provider 原样未动。

### 2.3 max_tokens 与其他参数

- 当前配置 `max_tokens=3000` 原由 `callLlmChatOnce` 对所有 real 请求固定发送。
- strict请求中删除**整个** `max_tokens` key，不使用 `max_completion_tokens` 或其他替代参数。
- 非strict请求仍发送原 `config.maxTokens`。
- 其余参数只保留 `model, messages, temperature, response_format`；文档未列出与本文本请求不兼容的temperature/其他已发送参数。没有调整 max_tokens 以外采样参数。

### 2.4 validateModelShape 完整保留

`mvp1/src/output-validator.mjs` **未修改**。`matchNeed` 仍对 `parseModelJson` 的结果执行 `validateModelShape`，错误处理仍是返回 `ModelOutputError`；strict Schema 仅为第一道约束。失败样例由 `validateModelShape` 捕获并返回422，未通过放宽规则“修绿”。

---

## 3. 错误分类与 HTTP 状态映射

### 3.1 /match INVALID_SHAPE → 422

- 修改前：`mvp0/src/app.mjs:75` 默认 `status=502`，没有使用现有 `ERROR_STATUS['INVALID_SHAPE']=422`。所以 R1 的两个 INVALID_SHAPE 都显示 HTTP502。
- 修改后：`mvp0/src/app.mjs:79` 在 `ModelOutputError` 且有 `ERROR_STATUS[error.code]` 时取码；因此 `INVALID_SHAPE=422`，`INVALID_JSON=502`。未改变其他错误分支或信息。
- 验证：单测两个状态；真实 R1-08 失败实际收到 **HTTP422**，页面显示“无法完成匹配”，无候选/推荐理由（fail closed）。

### 3.2 Provider 非429 4xx 不再重试

- 修改前：`provider.mjs:34` 把非429、非5xx错误全部归 `UPSTREAM`，而 `UPSTREAM` 在 retryable 列表，导致400/401/403等被重试。
- 修改后：**400–499 且非429** → `LlmError('REQUEST_REJECTED', 'LLM API 返回错误（HTTP $status）', status)`，此代码不在retryable列表，调用次数1。
- 仍为重试：429→`RATE_LIMIT`；>=500→`UPSTREAM`；超时→`TIMEOUT`；网络→`NETWORK`。
- **没有新增 schema-error 重试（A2）**：`INVALID_JSON/INVALID_SHAPE`仍不在retryable列表；本轮64次实际 LLM HTTP尝试正好64条、全部200，可见没有额外调用。
- 可能的兼容性影响：新增错误码 `REQUEST_REJECTED` 未在 `ERROR_STATUS` 表中；`/match` 默认状态仍为502并显示其message，未改变用户可见语义。本轮没有修改该映射表，避免扩大范围。

---

## 4. 单元测试与回归测试

### 4.1 单元测试（完整）

- 修改前：`source scripts/env.sh && pnpm test` → **tests 90 / pass 90 / fail 0**。
- 修改后：同样命令 → **tests 100 / pass 100 / fail 0**。按测试名（去掉耗时）比较：原90个测试名称全部仍存在；净新增10个。
- 新测试覆盖：
  - 合法JSON/符合JSON Schema的合法输出被接受；
  - 顶层、requirement、candidate层多余字段被拒绝（包括拟合R1的 `fit_note`）；
  - 缺少 required（clarity/task/evidence_ids/uncertainty/insufficient_reason）被拒绝；
  - 类型错误 / clarity与fit枚举错误 / 数组上限 / 非clear带候选 / clear空task 被拒绝；
  - 仅使用官方JSON Schema支持的 keywords；
  - `validateModelShape` 仍是 `matchNeed` 中的第二道校验（新增 `fit_note` 样例应报 INVALID_SHAPE）；
  - qwen4-max strict请求含 json_schema strict、正确 schema/name、无max_tokens；其他model/provider保持 json_object + max_tokens；
  - HTTP 400/401/403/404 → `REQUEST_REJECTED`，**不重试（fetch调用次数1）**；
  - HTTP5xx/网络错误 → 已存在的一次重试仍可成功；HTTP429已有重试测试仍通过；
  - `INVALID_SHAPE`→422；`INVALID_JSON`→502。
- 说明：项目未安装外部 JSON Schema 库，本轮也没有安装依赖。新增单元测试在测试文件内使用一个**仅支持本schema所用关键字的微型检查器**，并对 structure/keywords 做断言；真实 provider 端 strict 行为另由第6节真实调用观测。没有把测试helper加入生产解析路径。

### 4.2 HTTP 回归

- **MVP-0：11/11 PASS**（project-startup、data-structure、seed-data、tool-list、search、filter、detail、related-opportunity、data-import、data-validation、runtime-acceptance）。运行在重启后的3210服务器/真实DB副本路径（同原DB只读）上进行。
- **MVP-1：7/7 PASS**，provider=`aliyun-bailian`、model=`qwen4-max`、`checked_at=2026-12-15T07:19:37.357Z`：
  1. MVP-0 pages still work
  2. health counts match current database
  3. GET /match is a real UI and says real LLM
  4. real natural-language need returns Obsidian with evidence
  5. recommended source URL reachable
  6. evidence ids on page exist and are verified
  7. need outside library refused as insufficient
- 运行 MVP-1验收时，脚本会覆盖 `mvp1/acceptance/http-acceptance.json`。**已先备份，运行后按原字节恢复该历史文件**（sha256 之前/之后均为 `7b608a52…`）；本次新的7/7结果完整保存在新验收JSON的 `test_results.mvp1_http_acceptance`。
- 重启前旧3210进程停止；新3210进程以R2-A1代码运行并完成上述验收。3211是只用于低层观测的临时同代码服务器，验收结束后已关闭。

---

## 5. 真实 qwen4-max 验收设计

主测试不使用旧结果作为“成功”，而是2026-12-15 15:21:18Z 至 15:25:37Z 通过新代码实际调用：

- **40条完整R1首轮测试**（相同 query、相同模型/参数），保存全部HTTP状态/HTML/耗时。
- **8条代表样本×3轮**，每条使用首轮相同的原文输入（无改写、无提示修改）：R1-01、R1-08、R1-11、R1-19、R1-24、R1-31、R1-16、R1-31@SYN1。
  - 包含此前失败的 Obsidian R1-16；
  - 包含此前 fit_note 的 R1-31同义表达；
  - 包含 LocalSend、Stirling PDF；
  - 包含正常直接/相似/复合需求与JupyterLab案例。
- 64次 `/match` 并发3，通过 `POST /match`；保存每次原始HTML与所有模型HTTP尝试（`llm_http_attempt_observation`）。
- 没有改变query；所有请求的输入从 R1 冻结数据复制。
- 真实结果写入 [验收JSON](acceptance/mvp2_2-r2-a1-strict-json-schema-implementation.json) 的 `real_model_test.per_call_records`（每条含 query/http_status/latency/clarity/returned_tool_ids/evidence_ids/`validate_model_shape_ok`/`invalid_*`/`raw_html`）。

---

## 6. 真实模型结果

### 6.1 统计总览

| 指标 | A1 40条复跑（新） | R1 原首轮（旧） |
|---|---:|---:|
| HTTP200 / 40 | 39 | 39 |
| 预期结果成功 | **39/40** | 39/40 |
| 单答案 Top-1 / Top-3 | **29/30 / 29/30** | 29/30 / 29/30 |
| 复合需求 Top3全覆盖 | **4/4** | 4/4 |
| 澄清正确 | **3/3** | 3/3 |
| 无合适工具正确 | **3/3** | 3/3 |
| INVALID_SHAPE | **1（R1-08, HTTP422）** | 1（R1-16, HTTP502） |
| INVALID_JSON | **0** | 0（首轮） |
| 证据引用合法/verified | **101/101** | 97/97 |
| rejected_count合计 | **0** | 0 |
| fit分布 | strong33 / possible7 / weak5 | strong35 / possible5 / weak5 |
| 预设 should_not 命中 | 3（R1-06/07/24） | 4（R1-06/07/09/24） |

- 40条成功数、Top1、复合/澄清/无合适与R1持平；但**失败案例换了位置**：R1-16变成功，R1-08变失败。所以不能用“相同正确数”宣称结构稳定性已解决。
- 40条候选中101条evidence引用逐条核对DB：全部存在、归属该候选tool且verified；无拒绝候选。所有应答的最终候选仍来自证据校验。
- 101 vs 97 是候选列表变化所致（部分列表增加/删除），不是证据规则放松。R2-B并未执行，仍有3条weak/预设负例保留；这是本轮不授权B的预期，不作为A1回归失败。

### 6.2 之前两个结构失败案例：已恢复

- **R1-16（Obsidian）**：旧R1首轮HTTP502（clarity结构错误）。A1后：40条复跑中的1次 + 3次重复 = **4/4 成功**，均返回 `obsidian`。
- **R1-31@SYN1（fit_note同义表达）**：旧R1中HTTP502，错误是额外字段`fit_note`。A1后：3次重复 **3/3 成功**，返回 `losslesscut → handbrake`；未发生额外字段。
- 8条代表各3次重复：**24/24 HTTP200且达预期**；3次候选列表完全相同8/8、Top1相同8/8。R1-08在首轮失败后，接下来3次均成功返回 `jupyterlab`。
- 这些都支持“严格Schema请求已生效于真实调用”，但**不能抵消下面1次残存结构错误**。

### 6.3 残存结构错误（A1后仍有）

**案例 R1-08**，输入：

> 想找一个在浏览器里编写、运行 Notebook 做数据分析的环境，最好可扩展。

- 正式64次主运行的 full40第1次：**HTTP422**，延迟14333ms。
- 错误：`模型输出不符合 JSON 结构：$.requirement.missing_information: 应为字符串数组`
- 同输入随后3次重复均成功，返回 `jupyterlab`。
- 为检查失败原因，对同一 query 用相同 `getLlmConfig()` 的 qwen4-max、相同 `buildMatchMessages` 消息，**直接调用 `callLlmChat` 6次**（**不经 `/match`，不计入主64；不加任何schema重试**）：
  - 3次 `validateModelShape`通过；3次失败；
  - 3次失败完全相同：JSON能parse（HTTP provider响应成功、`finish_reason=stop`），但 `requirement.missing_information` 被模型输出为一个**字符串**（如 `"未说明分析所用语言或内核（如 Python、SQL）"`），而不是Schema要求的字符串数组；
  - 用与单测相同的JSON Schema子集检查这6份原始content：3份不满足Schema，3份满足；与 validateModelShape一致。
  - 延迟ms：10535、7047、6741、8483、12825、8864。
- R1-08 合计：主首轮1次失败 +3次重复成功 +6次诊断3失败3成功 = **4失败/10次**（不能外推为总体错误率；只说明该case在strict下不稳定）。
- **原因判断边界**：错误不在本地 `validateModelShape`（它正确拒绝，返回422，没有冒充成功）；也不在请求构造（64/64实测 strict json_schema、schema包含array类型、no max_tokens、HTTP200 from provider）。证据只支持：“本次 qwen4-max JSON Schema strict 请求下，provider仍返回了一个违反声明类型的JSON对象”；内部为什么没有严格约束该字段（服务端bug、JSON Schema功能未完全生效或模型偶发违约）**需官方确认**，本轮不能下定论。
- **没有自动加入A2重试**；没有回退到旧validator放宽通过、没有伪造候选。故障按 fail-closed 返回422。若用户/系统重试是人工操作；自动重试属于未授权A2。

### 6.4 重试观测

- 64次 `/match` 对应 **64条**捕获到的 `/chat/completions` HTTP尝试，查询字符串逐一核对与64个请求的query分布完全一致；每条状态200、ok=true。
- 因此本批64次 `/match` **没有发生任何LLM重试**（也无429/5xx/timeout/network），`retry_observed=false`。
- 异常只在provider返回HTTP200后的本地shape验证层出现（1次），并**没有**触发新的schema重试。
- 6次诊断重放是另行直接调用，未持久化逐个HTTP尝试计数；不计入“本批64次重试观测”的分母。

---

## 7. 最终状态：PARTIAL

**完成的部分：**

- R2-A1 的 strict JSON Schema 输出路径已实现，只作用于当前qwen4-max。
- max_tokens按官方文档在strict请求中省略，其他路径未动。
- validateModelShape完整保留并实际仍拦截结构错误。
- INVALID_SHAPE→422、4xx非重试两项必要配套已修复。
- 完整单元测试100/100、MVP0 11/11、MVP1 7/7。
- 旧两个结构失败案例（R1-16、R1-31@SYN1）反复通过。

**未达到的部分：**

- 同一40条复跑仍有 **1/40 INVALID_SHAPE**（R1-08）；正式64次中1次；该case的诊断6次又出现3次。 **不能把A1称为“消除了结构错误”**。
- 因此不接受全量稳定性验收，也不进入A2/B/C。等待 Human 复核应如何向 Provider 确认或另行决定是否授权A2。

**建议的下一步（仅建议，不执行）：**

1. 把 R1-08 的原始违反schema样例（`missing_information` string）反馈给阿里云百炼支持/核对该workspace/model的JSON Schema严格性行为；确认是否服务端未完全执行或模型/网关限制。
2. 在本次结果完整保留的前提下，由 Human 决定是否另外授权 R2-A2 的有限重试；本轮未实现。
3. A2/B/C 都不在本轮授权范围；不要因为A1代码已合入就自动继续。

---

## 8. 数据与 Git 保护核验（完成后）

- 数据库前后全表摘要相同：`69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`。
- 前后 counts一致：**tools21 / evidence68 / candidate_events41 / pending24**；`integrity_check=ok`；`foreign_key_check` 0行。
- 没有修改 SQLite schema、tools/evidence/candidates、.env.local、Prompt、Matcher、工具采集或审批逻辑。
- HEAD仍为 `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；分支 `main`；staged 0；未 commit/push/reset/clean/切换分支。
- 工作区路径 **124→128**（untracked 120→124；preexisting tracked modified仍4个）。新 untracked files 4个：2个代码/测试 +2个R2-A1报告/验收JSON；4个既有 untracked 文件被修改：`provider.mjs`、`app.mjs`、`provider.test.mjs`、`server-match.test.mjs`。不可用 `git diff` 看它们，因为工作区基线中这些文件已是 untracked 状态；改动清单由本轮实际编辑与hash记录保证。
- 既有 R1/R2 交付、报告 hash未变；没有覆盖历史报告。**唯一被临时写入的既有文件**是 `mvp1/acceptance/http-acceptance.json`（验收脚本会写）；运行后已按原字节恢复，sha256 `7b608a52…` 前后一致。
- 完整证据（Git状态数、hash、逐调用HTML、fetch观测）见验收JSON。
