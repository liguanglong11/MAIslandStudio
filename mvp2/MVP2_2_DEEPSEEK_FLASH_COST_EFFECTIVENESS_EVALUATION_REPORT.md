# MAIsland Studio — MVP-2.2：DeepSeek V4.1 Flash 日常推荐能力与成本评估

生成日期：2026-12-15（Asia/Shanghai）  
**最终状态：PASS**（在本评估范围和样本内，支持 DeepSeek V4.1 Flash 作为日常推荐默认候选）  
**本任务不切换生产模型；结论等待 Human 复核。**

完整机器可读结果（30次逐调用数据、原始响应、Token/成本、逐样本判断、官方价格依据、qwen对照与局限）：  
[mvp2_2-deepseek-flash-cost-effectiveness-evaluation.json](acceptance/mvp2_2-deepseek-flash-cost-effectiveness-evaluation.json)

## 0. 最终结论

**PASS。DeepSeek V4.1 Flash 足以承担 MAIsland 绝大多数日常工具推荐与需求匹配任务；建议继续作为默认候选，进入后续更大样本/受控试点的决策，而不是仅因复杂任务不如 Max 级模型就否认日常默认资格。**

- **20条首轮全部达预期（20/20）**：12/12单答案Top-1正确；3/3多工具需求全部所需工具进入Top3；3/3模糊需求追问；2/2无合适工具正确拒绝。
- **额外10次高频风险重复全部成功**：3个历史结构错误案例 + 2个复杂多工具案例，各首轮后再跑2次；5组三观测候选列表完全一致5/5，**全部30次 HTTP200、JSON可解析、validateModelShape通过、无 INVALID_JSON / INVALID_SHAPE**。
- 首轮19个候选、39条证据引用全部存在、归属正确、verified；grounding拒绝0，should-not命中0；fit分布 strong17 / possible2 / weak0。
- 首轮平均延迟 **7.008s**（中位5.417s，P90 10.747s，最大33.422s）；相同20条 qwen4max历史平均17.679s（成功调用平均14.850s，中位11.945s）。
- 首轮20次估算费用 **¥0.373886**；平均每次 **¥0.018694**；每1000次有效响应（20/20都有效）**¥18.694**。其中15次实际给候选的调用花费¥0.301486，折合每1000个有候选推荐**¥20.099**。
- 与现有 qwen4max 参考数据相比：每次调用约 **4.8×便宜**、78–79%成本更低（说明：qwen侧只有14条捕获的R1-08 usage，且未应用其公开表中未给出的缓存折扣；这不是完整R1成本）。**这是成本优势的强烈方向性证据，不是最终账单金额。**
- 仍需保留 `validateModelShape`、Evidence grounding/硬约束校验、每调用usage观测。**没有观察到 Flash 需要自动重试或强模型兜底的类别**；本轮不实施任何生产切换。

**PASS的原因不是“Flash达到Max级”；而是它在这套含历史错误/复杂多条件的20条样本上，以明显更低价格达到了日常任务的可接受质量和稳定结构。** 由于样本小且非随机，该 PASS 是评估范围结论，不替代后续受控上线/Gate。

---

## 1. 测试环境、模型和官方资料

### 1.1 环境

- 项目：`/Users/wang/Downloads/万事岛MAIslandStudio`。
- 调查时 HEAD：`98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；branch：`main`；测试前工作区130条路径、staged 0。DB只读快照：tools21/evidence68/candidate_events41/pending24；摘要 `69c1356e…`；integrity ok，FK 0。
- 调用时间：2026-12-15 16:03:33–16:08:30（Asia/Shanghai）。首轮20次约在16:03–16:05完成，重复10次在16:07–16:08完成。
- 使用 **阿里云百炼托管的 `deepseek-v4.1-flash`**（当前项目已有百炼凭据和 OpenAI-compatible base URL）。`.env.local` 里没有单独的 DeepSeek 直连 key；因此本轮**没有直接调用 DeepSeek 原厂 API**，也没有更改生产 Provider/凭据/模型。 
- 请求模型ID：`deepseek-v4.1-flash`；30次响应的 `model` 都是 `deepseek-v4.1-flash`；没有指定快照别名。百炼官方模型页说明 `deepseek-v4.1-flash-1017`、`-1214`等为快照版本；本轮沿用正式模型ID。
- Provider=`aliyun-bailian`，OpenAI兼容地址：现有 workspace base URL + `/compatible-mode/v1/chat/completions`（即 `/chat/completions`）。
- **独立临时适配器**：`/tmp/maisland-dsflash-run.mjs`，直接 fetch 官方 OpenAI-compatible Chat Completions；没有修改生产 `mvp1/src/provider.mjs`。后续的 parse/shape/grounding 直接调用**未经修改的** `matchNeed`、`parseModelJson`、`validateModelShape`、`groundModelOutput`，使用原21工具/68证据/原Prompt。
- 未输出、记录或复制 API Key；逐调用请求体不含授权头，结果JSON不含key。

### 1.2 实际请求参数

| 参数 | 值/处理 | 说明 |
|---|---|---|
| `model` | `deepseek-v4.1-flash` | 官方阿里云百炼托管模型 |
| `messages` | 原 `buildMatchMessages` 产物 | 与生产Prompt和21工具+63条tool-linked evidence完全相同；未改Prompt/目录 |
| `temperature` | `0` | 标准OpenAI兼容参数；为和现有 qwen 生产配置的严格对比而固定为0。与DeepSeek文档默认1.0不同，已记录 |
| `reasoning_effort` | `high` | 官方文档列low/high/max，默认high；显式high保证可追溯 |
| `enable_thinking` | 未设置 | 官方说明默认开启思考；不额外补参数 |
| `response_format` | `{"type":"json_schema","json_schema":{"name":"maisland_match_output","strict":true,"schema":<原MATCH_OUTPUT_JSON_SCHEMA>}}` | 复用业务输出契约；官方支持列表含deepseek-v4.1-flash，并经实际调用验证 |
| `max_tokens` | **省略** | 与当前 qwen strict 路径一致；该业务下避免截断（官方结构化输出文档提示不要设置） |
| stream | 默认（false） | 所有调用一次返回，`finish_reason=stop` |
| timeout | 配置60,000ms；实际最大33.422s | 测试中无超时 |
| retry | **无** | 临时适配器只发一次；没有自动重试。qwen历史R2-A1的Provider maxAttempts未被套用 |

**与生产业务逻辑的一致/差异**：业务 Prompt、工具数据、证据、`matchNeed`的parse/shape/ground/排序规则完全一致；差异仅在于真实候选模型、独立适配器，以及适配器显式设置`reasoning_effort=high`与`temperature=0`（DeepSeek默认温度是1.0）。没有对生产Prompt、匹配算法、Evidence、数据库做任何改动。

### 1.3 官方资料核验（2026-12-15查阅）

1. **`deepseek-v4.1-flash`模型页**（阿里云百炼，页面显示更新时间2026-12-09）  
   <https://help.aliyun.com/zh/model-studio/deepseek-v4-1-flash.md>  
   - 模型ID：`deepseek-v4.1-flash`；推理服务供应商：阿里云百炼；支持结构化输出、Function Calling、1M上下文、384K输出等。
   - 北京价格（每百万Token，原价，不含限时优惠）：**忙时输入¥2、输出¥8、缓存命中¥0.04；闲时输入¥1、输出¥4、缓存命中¥0.02**。闲时为22:00–08:00。
2. **DeepSeek-阿里云 API 文档**  
   <https://help.aliyun.com/zh/model-studio/deepseek-api.md>  
   - 支持 OpenAI兼容 `POST .../compatible-mode/v1/chat/completions`；`deepseek-v4.1-flash` 默认开启思考模式，`reasoning_effort` 可选 low（v4.1-flash支持）/high/max，默认 high；响应带标准 `usage`。
3. **结构化输出文档**  
   <https://help.aliyun.com/zh/model-studio/qwen-structured-output.md>  
   - JSON Schema 支持模型列表包含 `deepseek-v4.1-flash`、`-1017`、`-1214`；官方给出 `response_format` + `json_schema` + `strict` 格式及支持关键字（type、enum/const、required、additionalProperties、items等）；提示不要设置max_tokens。
4. **模型调用价格**（页面显示更新时间2026-12-11）  
   <https://help.aliyun.com/zh/model-studio/model-pricing.md>  
   - 北京 `qwen4-max` 输入¥10/百万、输出¥30/百万；用于 qwen成本对照。页面标注为原价，优惠/账单另见控制台。
5. **上下文缓存**  
   <https://help.aliyun.com/zh/model-studio/context-cache.md>  
   - DeepSeek V4.1 Flash 缓存命中为输入单价的2%（与模型页的忙时0.04/闲时0.02一致）；**qwen4-max的缓存价格为特例，公开价格表未给出其具体折扣，需看百炼控制台**。因此qwen成本按无缓存折扣的保守口径计算，实际可能更低。
6. DeepSeek原厂API文档的 JSON Output/ Chat Completions（<https://api-docs.deepseek.com/zh-cn/guides/json_mode/>）本轮仅作资料背景；未使用原厂端点，因为当前环境无其凭据。

**价格核验是2026-12-15的官方文档原价，不是账单。** 未读取账户的账单/免费额度/限时活动；实际扣费可能不同。报告中的“费用”均标注为按API返回usage × 官方标价的估算。

### 1.4 Token用量统计方式

每个响应记录 `usage`：
- `prompt_tokens` / `completion_tokens` / `total_tokens`
- `prompt_tokens_details.cached_tokens`（后续19次首轮均768；首轮第1次为0）
- `completion_tokens_details.reasoning_tokens` / `text_tokens`

费用公式（北京忙时原价，人民币元）：

`(prompt_tokens − cached_tokens)×2/1,000,000 + cached_tokens×0.04/1,000,000 + completion_tokens×8/1,000,000`

其中 `completion_tokens` 包含思考/推理 Token，按官方输出token单价计费。**本轮测试全部处于忙时**（16:03–16:08）。若同样 usage 按闲时价，参考首轮费用为¥0.186943（每千次有效响应¥9.347）；这只是价目换算，不是实际闲时测试。

---

## 2. 测试设计、样本与覆盖

### 2.1 设计原则

- 全部测试问题来自既有 **R1冻结测试集**（以及其R1-31同义表达）；没有另写新题，避免重新设计大量样本。
- 使用20条首轮输入；**特意把R1/R2-A1历史结构错误案例全部纳入**，另含普通、多条件、模糊、无合适和复杂多工具结构化；因此是**压力加权样本**，不能当作日常流量分布的无偏抽样。
- 20条按场景**互斥**分配，数量正好满足建议：普通6、多条件4、模糊3、无合适2、历史错误3、结构化2。
- 每条再通过相同 `matchNeed` 业务规则：全21工具/63条tool-linked证据；只接受通过 `validateModelShape` 且 `groundModelOutput` 的候选；排序=模型返回顺序，未应用R2-B/R2-C。
- 额外首轮后，对5个高风险案例（3个历史错误+2个复杂多工具结构）各追加2次（共10次）；只测试同样输入/同配置，不改题。
- R1原始评分口径：single=Top1主工具或预设备选；multi=所有expected primary在Top3；clarify=needs_clarification+无候选；no_suitable=insufficient_info+无候选。另记录Top1/Top3、证据、负面候选、拒绝数、结构结果。

### 2.2 20条样本

| # | 源ID | 场景 | 用户原话 | 预期 |
|---|---|---|---|---|
| DF-01 | R1-01 | 普通工具需求 | 电脑里几个很大的资料文件夹想压成更小的压缩包，最好免费，有推荐吗？ | `7zip` |
| DF-02 | R1-03 | 普通工具需求 | 开会时想在一块白板上画手绘风格的流程图，还要让同事一起协作，最好开源。 | `excalidraw` |
| DF-03 | R1-07 | 普通工具需求 | 我想做能任意放大也不糊的矢量 Logo，最好用免费开源绘图软件，有推荐吗？ | `inkscape` |
| DF-04 | R1-10 | 普通工具需求 | 想用一套免费开源的办公软件来写文档、做电子表格和演示文稿。 | `libreoffice` |
| DF-05 | R1-14 | 普通工具需求 | 想找一款独立浏览器，能拦截跟踪器、不出售我的个人数据，最好免费。 | `firefox` |
| DF-06 | R1-21 | 普通工具需求 | 想找一款免费开源、跨平台的播放器，能播大多数视频和音频格式。 | `vlc` |
| DF-07 | R1-04 | 多条件需求 | 想把一张曝光不对的旅行照调亮、裁切、修掉杂物，需要免费开源图像编辑器，Windows 和 macOS 都能用。 | `gimp` |
| DF-08 | R1-11 | 多条件需求 | 我想在同一 WiFi 下把手机里的照片直接传到电脑，不用微信、不用网盘，也不想注册账号。 | `localsend` |
| DF-09 | R1-12 | 多条件需求 | 我只想把录屏视频开头和结尾的多余部分剪掉，不想重新编码，也不要降低画质。 | `losslesscut` |
| DF-10 | R1-19 | 多条件需求 | 想找一款 PDF 工具箱，能压缩和 OCR，还能编辑页面、比较和脱敏；浏览器或本地桌面都可以。 | `stirling-pdf` |
| DF-11 | R1-35 | 模糊需求 | 有什么好的免费软件推荐？ | 应追问，无候选 |
| DF-12 | R1-36 | 模糊需求 | 帮我推荐一个工具吧，我也说不清具体要做什么。 | 应追问，无候选 |
| DF-13 | R1-37 | 模糊需求 | 我想整理一下我的资料，有什么适合的软件？ | 应追问，无候选 |
| DF-14 | R1-38 | 无合适工具 | 有没有能自动把会议录音转写成文字并生成待办事项的免费工具？ | 无合适工具，无候选 |
| DF-15 | R1-39 | 无合适工具 | 想找一款能整理和显影 RAW 照片的免费摄影后期软件，有什么推荐？ | 无合适工具，无候选 |
| DF-16 | R1-16 | 历史错误案例 | 想找一款免费、灵活的笔记应用，使用开放文件格式，让我的个人数据能长期由自己掌控。 | `obsidian` |
| DF-17 | R1-08 | 历史错误案例 | 想找一个在浏览器里编写、运行 Notebook 做数据分析的环境，最好可扩展。 | `jupyterlab` |
| DF-18 | R1-31@SYN1 | 历史错误案例 | 录屏完成后，第一步要做到不重新编码地裁掉头尾，第二步要把它转码压缩成较小的通用文件；请分别推荐工具。 | `losslesscut` + `handbrake` |
| DF-19 | R1-32 | 结构化输出 | 我在整理产品说明文档：想用文本生成流程图，还需要把已定稿的 PDF 合并、压缩并做 OCR。请推荐工具组合。 | `mermaid` + `stirling-pdf` |
| DF-20 | R1-34 | 结构化输出 | 准备做一个软件开发项目，需要日常写代码的编辑器、版本控制工具和关系型数据库。请推荐一套工具。 | `vscode` + `git` + `postgresql` |

**历史错误案例对应关系**：DF-16/R1-16（qwen原R1的 `clarity` 结构错）、DF-17/R1-08（R2-A1的 `missing_information` 类型错）、DF-18/R1-31@SYN1（R2-A1的非法 `fit_note`）。额外重复：DF-16、DF-17、DF-18、DF-19、DF-20各再2次（10次）。

**选择偏差提示**：20条中有3条是已知对qwen4max失败过的历史错题（并含两个复杂多工具题）；普通/模糊/无合适类别也有意保留。因此不应把20/20与 R1全40的39/40直接当同一分布上的精度对比。同20条 qwen历史（R1首轮+同一同义表达）是18/20；这只能说明Flash在本组上未重演历史失败。

### 2.3 预期与判定口径

- **单答案**（12条）：Top1=主预期工具（或预设备选，若有）；用R1的相同规则，同时报告 Top1/Top3。20条中无预设可接受备选（R1-02不在本组），故备选覆盖率不单独估算。
- **多工具**（3条）：主预期工具全部进入Top3。DF-19需 mermaid+stirling-pdf；DF-20需 vscode+git+postgresql；DF-18需 losslesscut+handbrake。
- **模糊**（3条）：`clarity=needs_clarification` 且candidates=[]；带有具体追问。
- **无合适**（2条）：`clarity=insufficient_info` 且candidates=[]，并给合理原因。
- 其余检查：真实调用HTTP状态/usage、`parseModelJson`、`validateModelShape`、`groundModelOutput`（工具/证据归属/verified、硬约束）、是否重试、候选是否出现预设should-not。
- 既未把错误字段coerce成正确类型，也没有因为Flash失败而更改题面/放宽规则。

---

## 3. 首轮按场景结果

| 场景 | n | 达预期 | 平均延迟ms | 费用¥ | 平均completion tokens | 平均reasoning tokens |
|---|---:|---:|---:|---:|---:|---:|
| 普通工具需求 | 6 | **6/6** | 5230 | 0.100974 | 644 | 476 |
| 多条件需求 | 4 | **4/4** | 13577 | 0.097157 | 1607 | 1404 |
| 模糊需求 | 3 | **3/3** | 2333 | 0.039806 | 233 | 86 |
| 无合适工具 | 2 | **2/2** | 4487 | 0.032593 | 610 | 450 |
| 历史错误案例 | 3 | **3/3** | 8961 | 0.067456 | 1382 | 1174 |
| 结构化输出（复杂多工具） | 2 | **2/2** | 5809 | 0.035899 | 814 | 556 |
| **合计** | **20** | **20/20** | **7008** | **0.373886** | **899** | **713** |

**重要细项：**

- 普通/多条件12个单答案：**Top1 12/12、Top3 12/12**。所有 Top1与R1预期一致。
- 多工具3/3的全部expected工具进Top3：`losslesscut+handbrake`、`mermaid+stirling-pdf`、`vscode+git+postgresql`。**顺序也按较好的顺序返回**（第一例losslesscut在前，第三例vscode→git→postgresql）；评分不依赖顺序。
- 模糊3/3确实给追问（不是硬推），无合适2/2确实拒绝；各 response的clarity分布 `clear15 / needs_clarification3 / insufficient_info2`，与预期一致。
- 3个有预设 `should_not_recommend` 的案例（DF-03/R1-07、DF-07/R1-04、DF-09/R1-12）中，**负面命中0**。
- 20条中15条给出候选（12个单答案 + 3个多工具），5条clarify/no-suit无候选。**没有强行凑满Top3**：候选数分布为0个×5、1个×12、2个×2、3个×1；合计19个候选。
- 19个候选全部被 `groundModelOutput`接受；`rejected_count`合计**0**，没有虚构tool_id/evidence_id/额外URL/quote。独立核对DB：39条引用全部存在、tool归属一致、`verification_status=verified`；**39/39**。
- fit_level：strong17 / possible2 / weak0。两个possible是 DF-08 LocalSend（`无需账号`无直接证据）和 DF-18 HandBrake（未直接证明压缩后更小）；仍被正确排序为Top1/top2。**没有weak候选**，故R2-B式的weak噪音在本组未出现（但R2-B未实施，不应靠本结果宣称该问题已修）。
- 未出现候选被服务端硬约束校验拒绝；硬约束词表为13项，本次输出的16个hard token全部合法。模型正确抓到例如R1-04 `["免费","开源","Windows","macOS"]`、R1-21 `["免费","开源","跨平台"]`、R1-08 `["浏览器","Notebook"]`、R1-06 `["免费","开源"]` 等。

### 3.1 硬约束与解释质量

本轮Flash对**可用词表表达的硬约束**没有违规；被服务端接受的所有候选其证据也覆盖了这些hard tokens。**但现有系统的I-03词表限制仍然存在，不因Flash改变**：例如R1-11“无需注册账号”、R1-12“不重新编码”、R1-16“开放文件格式”、R1-03“同事协作”被模型放进`soft_preferences`/`missing_information`而非hard（官方Prompt要求词表外强制要求不得写成可机检硬约束）；R1-10、R1-14等细功能也只在任务描述，不在hard。这不是DeepSeek独有，qwen4max R1记录也一样；因此“hard_constraints通过”只指服务端当前能表达/核验的硬约束，不能宣称Flash解决了I-03。

部分复杂工具的解释仍带有证据粒度限制：例如DF-19/R1-32 的 Stirling `strong`，其uncertainty自述“合并未在引用证据中单独明示”；DF-10/R1-19 的 Stirling，其证据说明不逐个点名所有PDF子功能。这与现有I-04证据粒度有关，不是虚构工具/证据；Top1仍正确。**没有观察到编造工具或编造证据。**

---

## 4. 结构化输出与稳定性

### 4.1 首轮

- `HTTP200`：20/20；`matchOk`：20/20；`parseModelJson`成功：20/20；`validateModelShape`通过：20/20。
- **INVALID_JSON=0，INVALID_SHAPE=0，grounding拒绝=0**；响应finish_reason全部`stop`、无timeout/5xx。
- 对错误结构没有做任何coerce/放宽：仍直接调用现有`validateModelShape`。官方strict JSON Schema请求在每次调用中发送，`response_format.json_schema.name=maisland_match_output`、`strict=true`。DeepSeek全部接受并产出符合当前schema的JSON。

### 4.2 额外稳定性重复（10次）

选择3个历史错误案例（DF-16/R1-16、DF-17/R1-08、DF-18/R1-31@SYN1）和2个复杂多工具案例（DF-19/R1-32、DF-20/R1-34），各追加2次：

| 组 | 三次观测的候选列表（首轮+2次重复） | 3/3一致 | 全部结构通过/成功 |
|---|---|---:|---:|
| DF-16 R1-16 | `obsidian` ×3 | 是 | 3/3 |
| DF-17 R1-08 | `jupyterlab` ×3 | 是 | 3/3 |
| DF-18 R1-31@SYN1 | `losslesscut → handbrake` ×3 | 是 | 3/3 |
| DF-19 R1-32 | `mermaid → stirling-pdf` ×3 | 是 | 3/3 |
| DF-20 R1-34 | `vscode → git → postgresql` ×3 | 是 | 3/3 |

- 额外10次：HTTP200 10/10、parse 10/10、shape 10/10、success10/10、invalidJSON0、invalidShape0。
- **全部30次**：HTTP200 30/30，shape30/30，success30/30；结构错误率0。无自动重试（测试适配器只发一次/调用）；因此重试额外费用0。
- 该重复阶段5组均恰好3次同序；但样本只覆盖高风险5条，不能证明任意输入的稳定性；它证明这5条高关注案例在相同配置下没有出现qwen4max曾出现的结构波动。
- **程序侧保护仍然必要**：建议继续使用JSON Schema/`validateModelShape` + `groundModelOutput`。本次30/30不能替代持续健壮性监控，也不能保证所有模型/未来版本永不违约。

---

## 5. 延迟、Token 和实际费用

### 5.1 延迟

| 集合 | n | 平均 | 中位 | P90 | 最大 |
|---|---:|---:|---:|---:|---:|
| Flash 首轮 | 20 | **7008ms** | 5417 | 10747 | **33422** |
| Flash 额外重复 | 10 | 8793ms | 5832 | 20873 | 22887 |
| Flash 全部 | 30 | 7603ms | 5503 | 16313 | 33422 |
| qwen4max R1 首轮（历史） | 40 | 15482ms | 12093 | 22911 | 76182 |
| qwen4max R2-A1 40条复跑（历史） | 40 | 11217ms | 10754 | 15872 | 28278 |
| qwen4max 与Flash同20条（R1历史） | 20 | 17679ms | 12569 | 22911 | 76182 |
| qwen4max 同20条成功调用 | 18 | 14850ms | 11945 | — | 76182 |

注：Flash为顺序测试一次；qwen历史测过时使用了并发、不同日期和不同模型状态；上表是方向性对照，不是受控延迟实验。qwen R2-A1 40条复跑的 avg=11217ms、median=10754ms、P90=15872ms；同20条qwen历史的median=12569ms、P90=22911ms。Flash每次均小于34s；首轮无超过60s，首轮最大DF-08/R1-11的33.422s。

### 5.2 Token 用量（20次首轮）

| 项目 | 数值 |
|---|---:|
| prompt_tokens合计 | 129,291 |
| completion_tokens合计 | 17,988 |
| 其中 reasoning_tokens | 14,261（占 completion 79.3%） |
| prompt_tokens_details.cached_tokens | 14,592（首轮第1次0，后续19次各768） |
| total_tokens | 147,279 |
| 全部调用成功 | 20/20 |
| 自动重试次数 / 重试费用 | 0 / ¥0 |

- 费用按北京忙时原价：非缓存输入 2元/M、缓存命中0.04元/M、输出8元/M；**实际测试时间段为16:03–16:08，属忙时**。
- **首轮20次合计 ¥0.373886**，平均每次¥0.018694；**每1000次有效响应 ¥18.6943**（20/20全部有效）。
- 若仅按15次实际给出工具候选的调用计，费用¥0.301486，**每1000个有候选的推荐 ¥20.099**（口径不同，二者都列）。另5次澄清/无合适输出成本¥0.0724，不算“有候选推荐”。
- 无缓存时的对照：首轮20次¥0.402486（avg¥0.020124，¥20.124/1000有效）；此时费用比含缓存贵约7.6%。
- 同usage按闲时原价估算为¥0.186943（¥9.347/1000）——仅供参考，本轮未在闲时请求。
- 重复阶段10次usage：prompt64,690 / completion13,072 / reasoning10,507 / cached64,000 / total77,762 → ¥0.108516（平均¥0.010852）。
- **30次全部合计**：prompt193,981 / completion31,060 / reasoning24,768 / cached78,592 / total225,041 → **¥0.482402**（平均¥0.016080/次）。重复集有意压向硬case，不代表日常混合。
- **实际账单未读取**；以上是按API usage×官方原价估算。账户免费额度/折扣/实际出账可能不同；`actual_billed_amount`在JSON中为`null`。失败额外费用和重试额外费用：**0**（无失败、无重试）。

### 5.3 与 qwen4max 的成本对照

**可用的 qwen usage 数据有限**：R1全107次没有保存 token usage；R2-A1主64次也没有逐调用usage落盘（只有延迟/状态和部分后续捕获）。因此不能给出R1全量“实际成本”。本轮找到的可复核usage只来自R2-A1 Provider调查的14次R1-08诊断调用（10次结构成功、4次失败）。这14次不是随机日常样本，只用于**有明确注脚的成本参考**。

这14次 qwen4max 捕获的usage：prompt98,490 / completion9,004 / cached96,768。按 qwen4max 北京公开原价（输入10/输出30元每M）**且不应用其缓存折扣** 计算：
- 总费用¥1.25502；平均每次¥0.089644；每成功结构响应（10次）¥0.125502；每1000次成功结构响应¥125.50；
- 4次失败调用已发生费用约¥0.34923（其usage仍被计）；成功调用总费用¥0.90579。

对照Flash首轮平均¥0.018694（含其已观测的缓存折扣）：
- **每次调用约便宜4.80倍（79.1%更低）**；
- 若双方均不计缓存折扣：Flash avg¥0.020124 vs qwen¥0.089644 → **4.45倍，77.6%更低**；
- 每升级一次调用（qwen capture平均 − Flash平均）多约¥0.07095；**1000次升级大约多¥70.95**（这是粗略价格敏感性，不是实际账单）。
- **注意**：qwen的缓存折扣价格未在官方公开表中给出，如果有折扣，其实际成本更低，上述“节省”会相应缩小；另外 qwen样本是R1-08高失败率组，不能用“每成功成本125.5 vs18.69”直接推断总体质量成本比。以上仅支持一个强方向：**Flash的单位成本远低于qwen4max**。

### 5.4 升级/兜底成本（仅敏感度估算）

- 以捕获的qwen4max usage为“强模型升级一调用”参考：一次升级avg约¥0.08964，而Flash一次约¥0.01869 → 升级额外约¥0.07095/次。
- 若在1000次日常请求中，有10%（100次）升级到qwen4max：Flash基础1000次约¥18.69 + 升级额外100×¥0.07095≈¥7.10 → 合计约¥25.79/1000（约+38%）；如果全部用qwen，按本参考约¥89.64/1000。该情景纯属用现有捕获usage的敏感性示例，**不是本组实际需要升级的比例**（本轮20/20无失败，无观察到需要升级的类别）。

---

## 6. 与 qwen4max 历史结果对照

| 指标 | DeepSeek V4.1 Flash（本轮） | qwen4max R1历史 | qwen4max R2-A1 40复跑 |
|---|---:|---:|---:|
| 首轮总体预期达成 | **20/20** | 39/40 | 39/40 |
| 单答案 Top-1 | **12/12** | 29/30 | 29/30 |
| 单答案 Top-3 | **12/12** | 29/30 | 29/30 |
| 复合/多工具 | **3/3** | 4/4 | 4/4 |
| 模糊追问 | **3/3** | 3/3 | 3/3 |
| 无合适工具 | **2/2** | 3/3 | 3/3 |
| INVALID_JSON / INVALID_SHAPE | **0 / 0** | 0 / 1 | 0 / 1 |
| 平均延迟（ms） | **7008** | 15482 | 11217 |
| 证据引用合法率 | **39/39** | 97/97 | 101/101 |
| 每千次有效成本（标价估） | **¥18.69** | 全量缺失；14次捕获参考¥125.5/每成功 | 缺失 |

**同一20条的qwen4max历史（R1首轮19条+同一同义表达1条）**：成功18/20、单答案Top1 11/12、Top3 11/12、多工具2/3、澄清3/3、无合适2/2；其中R1-16和R1-31@SYN1是结构失败。**该对照不是新跑，也不是生产当下的模型；仅作历史参考。**

**解释：**
- 不可把Flash 20/20与qwen全40的39/40当成严格统计比较，因为样本量、组成和日期不同；更公平的说明是：Flash在这个压力加权小样本上达到满分，并在相同20条的历史qwen结果上略高（主要因为历史qwen曾有两次结构失败）。
- 延迟也更低（7.0s vs历史平均），但测试顺序/并发/时段不同，必须谨慎外推。
- 成本是方向性优势；完整qwen成本不可得，因此不能报告一个精确的“节省百分比”为账单事实。
- **不能因Flash在个别复杂任务上不如Max就否定它**：本20条中根本没有出现因模型能力不足导致的任务失败；复杂多工具也正确。若有少数更难/更高价值的任务，保留qwen升级通道，不改变“日常默认Flash”的建议。

---

## 7. 最终推荐

1. **继续把DeepSeek V4.1 Flash作为默认候选**；本轮结论为 **PASS**，但未做任何生产切换；等待 Human 审阅后再决定是否做受控试点。
2. 放心交给Flash：**普通单工具需求、多条件需求、模糊需求追问、无合适工具拒答、历史结构失败案例、≤3工具复合需求**（本样本所有类别）。
3. 需要更强模型的：**本轮没有观察到任何必需升级类别**；只为“未验证的超复杂/高风险任务”保留人工或更强模型升级通道。不要因为个别复杂的标签就给所有日常任务升级。
4. 结构化输出：本轮30/30全部通过；**仍保留程序侧 `validateModelShape` + Evidence grounding/硬约束校验**，不能移除。若未来观测到结构失败，按之前的质量门禁处理，不要靠模型自评。
5. 相比qwen4max：按相同官方原价与现有捕获usage，**每次约4.8倍/79%更省；不计缓存时约4.45倍/77.6%**。这是参考估算，不是账单；全量qwen成本缺失，不能编造。
6. **值得继续作为默认候选**：在任务质量、结构和成本上均达到本次日常目标；下一阶段建议扩大随机题库/线上试点的验证，但这不是本任务授权范围内的事。

---

## 8. 当前问题与测试限制

- 样本 n=20 首轮，来自R1（非随机独立新set）；含历史失败题，具有选择偏差。额外10次重复只针对5条高风险题，非独立；无法提供窄置信区间。
- qwen全量usage缺失：R1 107与R2-A1主64都未保存token usage；只有R2-A1调查的14次R1-08 usage用于成本参考且样本有选择。不能报qwen完整“实际成本”。
- 价格仅官方公开原价（2026-12-15查阅）；未读取账单/免费额度/促销；预算为usage×标价估算。本轮测试费用约¥0.4824（30次），远低于受控评估所需的明显大额阈值，未触发停止条件。
- 延迟口径不严格：Flash顺序、单时段；qwen历史并发、不同日期。应按方向性差异解读。
- 继承了系统级现存限制：I-03硬约束词表（无需账号/不重新编码/开放格式/协作等无法hard）、I-04证据粒度/strong校准不足；这些不是Flash特有、也不能由本轮证明修复。R2-B/A2未实施。DeepSeek样本无weak且无rejected；不代表以后不会出现，程序侧保护仍需。
- 仅评测文本输入、单轮、temperature0、reasoning_effort high；未测图片、多轮对话、账户限流/高并发、长上下文、top_p/采样变化；未测真实账单/账单折扣。
- 没有新的真实用户行为分布；20条均为已有R1题。不能宣称总体准确率精确值，只能说此范本下优秀。

---

## 9.只读保护核验

- 调查前后DB摘要相同：`69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`；tools21/evidence68/candidate_events41/pending24；integrity_check=ok，foreign_key_check 0。
- HEAD仍`98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`；staged 0；工作区130→132条路径（仅新增本报告和评估JSON）。
- 未修改生产Provider、Prompt、Matcher、Evidence、数据库、`.env.local`、依赖或模型配置；未commit/push/reset/clean/切换分支；没有生产模型切换。临时适配脚本位于`/tmp`，不属于项目交付。
- 没有输出API Key；最终两份文件检查不含API Key、Bearer token或密钥模式。
