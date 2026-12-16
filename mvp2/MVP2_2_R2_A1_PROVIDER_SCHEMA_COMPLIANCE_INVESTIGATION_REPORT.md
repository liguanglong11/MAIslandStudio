# MAIsland Studio — MVP-2.2 / R2-A1 Provider Strict Schema Compliance Investigation

生成时间：2026-12-15 15:43（Asia/Shanghai；UTC 07:43）  
调查日期：2026-12-15  
**最终状态：PARTIAL — 已把失败定位到 Provider/模型返回的 `message.content`；但无法仅靠公开资料和客户端观测，在“qwen4-max 模型行为”与“百炼 Provider 的 strict schema 执行行为”之间确定最终责任方。**

机器可读调查记录：  
[mvp2_2-r2-a1-provider-schema-compliance-investigation.json](acceptance/mvp2_2-r2-a1-provider-schema-compliance-investigation.json)  
其中包含8次新最小真实复现的完整请求体、完整HTTP响应原文/响应头、原始content、解析后类型、Schema违规，以及此前6次诊断原始content、R2-A1 64次主记录摘要。

本轮严格只读：没有修改任何源码、测试、Schema、Prompt、配置、数据库；没有新增依赖、没有commit/push/reset/clean；没有实施A2/B/C。仅新增本报告和调查JSON。

---

## 1. 调查结论与可信度

### 1.1 已确认的事实（高可信度）

1. 在R1-08的**最终模型输出**中，`requirement.missing_information`确实是一个普通字符串，例如  
   `"missing_information": "未说明使用的语言或内核（如 Python/R）"`，而不是声明的字符串数组。  
   这个事实来自**实际HTTP响应正文** `choices[0].message.content` 的 JSON，不是来自最终HTML、解析后的对象或我们的推断。
2. 该失败是 **HTTP 200、`finish_reason=stop`、`x-dashscope-finished=true`** 的正常完成响应；JSON语法可解析，usage完整，无 `error`。不是超时、5xx、网络、截断JSON、INVALID_JSON。
3. **不是客户端解析/字段转换造成**：`callLlmChatOnce`只是 `JSON.parse(response.text())` 后直接取 `data.choices[0].message.content`；`parseModelJson`只做JSON.parse，`validateModelShape`没有把数组变成字符串。类型错误在进入这两层之前已经存在。
4. R1-08 的最新失败还包含了**Schema不允许的额外字段** `"missing_information_note": ""`；`additionalProperties:false` 应禁止它。即同一个响应里至少存在两处Schema违规：`missing_information`类型错误、`missing_information_note`额外字段。`validateModelShape`在本地只报告第一条，因为它对requirement级多余文字字段有意宽容（现有设计），但已因类型错误拒绝整个响应。
5. 在**8次新的最小复现调用**里，请求体**逐字相同**（同一SHA-256），其中7次成功、1次失败。相同请求得到过多数组、也得到过string；没有请求/输入/Schema差异可解释失败。
6. 所有请求均：qwen4-max、temperature 0、`response_format.type=json_schema`、`json_schema.name=maisland_match_output`、`strict:true`、正确的支持关键字、**无 max_tokens**、无自动重试。全部HTTP 200。
7. 官方文档确实写着qwen4-max支持JSON Schema；当前Schema使用的关键字均在官方支持列表内，且没有使用任何会返回400的不支持关键字。

### 1.2 高度可能

- 失败发生在**Provider/模型返回的结构化内容生成环节**，而不是客户端。更具体地说：在那次调用上，声明的 strict Schema 约束**没有完整地约束住返回内容**（类型与额外字段都违反）。从客户端无法再区分：这是 qwen4-max 模型采样产生的结果，还是百炼服务端执行 strict schema/约束解码时的行为或边界缺陷。

### 1.3 尚无法确定（不能写成确定结论）

- **根因责任方**：官方文档说qwen4-max支持JSON Schema strict，但本次观测到响应违反该声明。仅凭公开文档与本地请求/响应，不能判断是模型侧还是Provider侧内部实现。
- 官方公开资料**没有**找到该 `response_format` 路径下“array偶发退化为string”的已知问题/公告；也尚未取得阿里云技术支持针对本次案例的答复。必须明确：**官方资料尚无法确认该问题的原因**。
- `allOf`/`if`/`then`等条件Schema是否与某个未公开的decoder限制有关：官方列它们为支持关键字；没有证据表明它们参与，没有做改Schema的对照实验，不能断言。
- 同一请求为何有时成功、有时失败（temperature=0不保证完全可复现）；Provider内部是否重采样/路由到不同后端等，无法从外部观察确认。
- 在较早的3次失败的原始content中没有出现`missing_information_note`；最新1次有。此差异符合“模型生成波动”或“约束未完全执行”的线索，不能确定是哪一种。

**因此最终状态选 PARTIAL，而不是 CONFIRMED 或 UNCONFIRMED：失败层已被充分定位，但问题根因/责任方仍无法确认。**

---

## 2. 官方资料核查（来源、日期、原文依据）

所有官方页面均在 **2026-12-15** 查阅。以下将“官方帮助文档/官方公告”与“QwenLM官方GitHub仓库中的社区贡献PR”严格分开。

### 2.1 阿里云官方文档：结构化输出（S1）

- 标题：**结构化输出**
- URL：<https://help.aliyun.com/zh/model-studio/qwen-structured-output.md>
- 关键原文/事实：
  - “JSON Schema 模式：确保输出内容为指定的结构。使用方式：设置 `response_format` 为 `{"type": "json_schema", "json_schema": {..., "strict": true}}`。”
  - 功能对比表：“严格遵循 Schema | JSON Object 模式: 否 | JSON Schema 模式: **是**”。
  - JSON Schema 支持模型列表明确包含 **qwen4-max**；列表还包括Qwen3.7/3.8 Plus/Flash/Max系列及部分DeepSeek模型。
  - 支持的关键字：`type`（包括 `array`，也支持 `["string","null"]` 联合类型）、`enum`/`const`、`allOf`/`if`/`then`、`properties`、`required`、`additionalProperties`、`items`、`minItems`、`maxItems`、`minLength`、`maxLength` 等。
  - **不支持**的关键字会返回400：列表中包括数组的 `uniqueItems/contains/...`、对象的 `patternProperties/propertyNames` 等；我们的Schema没有使用这些。
  - 官方提醒：“**Do not set `max_tokens` when structured output is enabled.** ... Setting it may truncate the JSON string mid-output, producing invalid JSON that fails to parse.” 我们在strict请求中已省略max_tokens。
  - 官方也写明：对不支持JSON Schema的纯文本模型设置json_schema时，即使HTTP200且是合法JSON，输出也不受Schema约束，表现同json_object。**qwen4-max在支持列表中，因此不应属于这一类**；但没有公开文档说明“已支持模型仍偶发不遵守”该如何归因。
  - 官方建议：必要的字段放required；可选字段可不放required或允许null；推荐用SDK生成Schema。我们的Schema按此写了required和允许null的`insufficient_reason`。

### 2.2 官方模型页：qwen4-max（S2）

- 标题：**qwen4-max（最新模型）**
- URL：<https://help.aliyun.com/zh/model-studio/qwen4-max>
- 依据：模型调用ID为`qwen4-max`；模型能力表明确列出“**结构化输出（JSON Object、JSON Schema）支持**”；输入模态包含文本、图像、视频。页面列出多个地域。
- 该页未见已知问题/勘误说明。

### 2.3 官方产品公告（S3）与模型升级公告（S4）

- S3 标题：**大模型服务平台百炼 - 上线 Qwen4-Max 旗舰多模态模型**，发布日**2026-11-15**，<https://www.aliyun.com/product/news/32095>。原文列“新增功能/规格…支持 JSON Object、JSON Schema 结构化输出。”
- S4 标题：**【大模型服务平台百炼】模型升级通知**，发布日**2026-11-25**，<https://www.aliyun.com/notice/118887>。通知说明Qwen4-Max-Preview下线后统一路由至Qwen4-Max正式版。当前请求与响应中的model均为`qwen4-max`，没有证据表明走了预览别名。

### 2.4 未找到的官方事项和检索边界

本轮在阿里云帮助中心、阿里云公告/产品动态中检索了 qwen4-max、JSON Schema、结构化输出、已知问题/异常/限制/数组/字符串等关键词。**没有找到**：
- “qwen4-max在`response_format` JSON Schema模式下数组字段偶发变成字符串”的官方已知问题或公告；
- 任何官方支持工单的结论（本轮没有联系人工技术支持，也没有把猜测写成官方确认）；
- 官方对“strict承诺与单次实际响应不一致”的专页解释。

“未找到”只代表公开可检索资料的范围，不能证明问题不存在或官方内部没有已知问题。

### 2.5 官方QwenLM GitHub仓库中相关PR（不是阿里云服务合同，只是旁证）

以下两个PR由社区贡献者在官方QwenLM/qwen-code仓库提交并已合并；它们不是阿里云官方服务文档，不能用来说明“百炼已确认本问题”，但能提供DashScope/qwen4-max边界行为的背景。

- **PR #18256**，标题 `fix(core): send omitted additionalProperties as true on DashScope tool schemas`，<https://github.com/QwenLM/qwen-code/pull/18256>，合并日期2026-11-25。其描述：DashScope上的qwen4-max把**省略的**`additionalProperties`读作closed，导致**工具参数schema**的数组项丢字段或重复。相应修改在tool schema路径。  
  → 对本案的适用性有限：我们用的是`response_format`，且所有对象层都显式写了`additionalProperties:false`（不是省略）；不能直接套用。
- **PR #18481**，标题 `fix(core): point at the JSON error when a tool arg arrives as broken text`，<https://github.com/QwenLM/qwen-code/pull/18481>，合并日期2026-11-27。其描述：在tool参数中，模型写入的数组/对象JSON有语法错误且tool_stream关闭时，DashScope会把该值当字符串发出；PR只改validator错误提示。  
  → 不是本案路径（tool arguments≠response_format）；且本案失败值是不带`[`/`{`的普通中文，不是“JSON看起来但语法坏”的字符串。仅作为“DashScope工具参数可发生类型不一致”的邻近线索，不能当作根因。

**官方资料目前可确认的是：qwen4-max被官方列为支持JSON Schema，且当前Schema符合文档；官方资料尚无法确认这次失败的原因或责任方。**

---

## 3. 当前Schema与官方要求的逐项对照

当前Schema来自 `mvp1/src/match-output-schema.mjs`（R2-A1后未改，sha256 `e8fd9741…`），实际请求体在8次新捕获中与它完全一致。

| 官方项 | 当前实现 | 对照结果 |
|---|---|---|
| Chat Completions 使用`response_format` | 请求体`response_format` | 符合；不是Responses的`text.format` |
| `type:"json_schema"` | 是 | 符合 |
| `json_schema.name` | `maisland_match_output` | 符合，name是合法标识符 |
| `json_schema.strict` | `true` | 符合；官方推荐true |
| `json_schema.schema`是object | 顶层`type:"object"` | 符合 |
| `required` / `additionalProperties:false` | 顶层、requirement、candidate对象全部显式required/additionalProperties:false | 符合官方推荐；没用被禁关键字 |
| `missing_information` | `{"type":"array","items":{"type":"string","minLength":1,"maxLength":160},"maxItems":10}`，并在requirement.required中 | 明确是数组；本次失败是string，直接违反schema |
| array关键字 | `items/minItems/maxItems`，外加string的`minLength/maxLength` | 全在官方支持列表；未用`uniqueItems`等 |
| enum/const | clarity枚举、fit枚举、if中的const | 官方支持 |
| 条件Schema | 3条`allOf`+`if/then`：clear需task、needs_clarification需question、非clear不得有候选 | 官方明确支持；是可选业务规则，不是无效schema |
| union type | `insufficient_reason: ["string","null"]` | 官方示例明确支持 |
| max_tokens | strict请求**完全没有该key** | 符合官方“不要设置” |
| 未支持关键字/400 | 无；所有请求HTTP200，不是400 | 未发现Schema被拒的证据 |
| 输入模态 | messages是纯文本字符串，不是图片/视频数组 | qwen4max文本JSON Schema支持；不触发多模态回退 |
| 其他采样参数 | model、messages、temperature0 | 无官方限制记录；实际请求一致；未改参数 |

**Schema观察（不直接把责任归为它）：** 使用了条件`allOf`/`if`/`then`，比纯对象 Schema 复杂。官方说支持这些关键字，所以不能说“不兼容”；但本轮没有做“去掉条件Schema”的对照实验，因此也不能彻底排除某个未文档化的decoder边界。鉴于8次**逐字节相同**的请求中7次成功、1次失败，Schema固定写法本身不像是唯一决定因素。

---

## 4. R1-08 原始失败响应分析

### 4.1 本轮新捕获：完整HTTP响应中的失败（最强证据）

在新增的最小复现中，第二次http_probe的第4次调用（该轮遇到首个违规即停）捕获到：

- HTTP状态：**200**
- response header：`content-type: application/json`、`x-dashscope-finished: true`、`x-dashscope-timeout: 3600`、`server: istio-envoy`
- `x-request-id`: **3d8f7284-0994-9b53-b773-b3efe4af0de8**
- `x-dashscope-traceresponse`: `00-848c1eb8d4e73286e8b221a9ac4d0828-66ffaa91ab994475-01`
- response `object: chat.completion`, `model: qwen4-max`
- `choices[0].finish_reason: stop`
- `usage`: prompt_tokens7035, completion_tokens520, total_tokens7555（其中reasoning_tokens277）
- `message`键：`role`, `reasoning_content`, `content`（`content`是字符串）
- 外层响应无`error`字段；HTTP正文语法是合法JSON。

`choices[0].message.content` 解析后可见（截取）：

```json
"requirement": {
  "task": "浏览器中的 Notebook 数据分析环境",
  "hard_constraints": ["浏览器", "Notebook"],
  "missing_information": "未说明使用的语言或内核（如 Python/R）",
  "missing_information_note": "",
  "clarity": "clear",
  "clarifying_question": ""
}
```

- `missing_information`的JSON类型是 **string**，而Schema声明是array。
- 同一对象还有一个Schema未声明、且`additionalProperties:false`应拒绝的字段 **`missing_information_note`**（值为空串）。
- 这是**API响应原始正文**中`message.content`里的内容，不是在渲染HTML、parse后的对象或validator归一化结果里才出现。
- `message.reasoning_content`（该字段不是最终回答，JSON Schema不约束）里能看到模型用自然语言写了 “missing_information: 具体语言/内核…”。这是线索：模型推理中把该概念当作prose；但reasoning不是Schema输出，不能单凭它证明模型绕过schema。

### 4.2 历史R1-08原始content复核（6次直接诊断）

R2-A1调查记录已存有6次`callLlmChat`的原始content（不含完整HTTP envelope）；本轮复核：
- 6次中3次失败（attempt1/2/4）均为 `missing_information` string，`shape_errors`只有这一条。
- 3次成功（attempt3/5/6）是array，其他Schema检查也没问题。
- 失败样例（attempt1）：
  `"missing_information": "未说明分析所用语言或内核（如 Python、SQL）"`
- 这6次没有捕获完整HTTP envelope；本轮新的完整HTTP捕获补上了这一证据（虽然该次没有`missing_information_note`）。
- 把当前JSON Schema测试helper应用于这6次：3个失败违反schema（`missing_information`类型）；3个成功0违规。新8次：7成功0违规；1失败出现上述2条违规。共14份有关R1-08的原始content中，4份违规都是同一个缺失字段类型。

### 4.3 成功与失败的差异（受控比较）

8次新复现的**请求体完全字节相同**，SHA-256为：

`a732cf67c4ba6018410db5df118e9473dd5b45ae471602e7236cfbc5f58f06da`

相同点（7成功 vs 1失败）：
- 相同2条messages；相同catalog/prompt；相同qwen4-max；temp0；
- 相同`response_format`（与当前schema snapshot深比较为true）；
- missing_information是array且required，对象additionalProperties:false；
- 无max_tokens；每call `fetchImpl`只调用1次（无重试、无网络错误）；HTTP200。
- 请求的`response_id`、时间、响应text长度/内容、usage、延迟不同是正常调用变化。
- 成功响应中missing_information是1–3个字符串的array；失败是1个字符串，另有extra字段。没有发现其他schema字段违规。
- 这些证据一致于“同请求的结果不稳定”，而不一致于“请求或Schema有固定错误”。

### 4.4 新增复现统计（与主64分开）

- 新增 `http_probe_1`（4次）：4成功0失败；  
- 新增 `http_probe_2`：按顺序依次3成功、第4次失败，捕获后停止（4次）。
- 合计新增8次：**7成功、1 INVALID_SHAPE、0 INVALID_JSON、0重试**。
- 结合此前：R2-A1主64中的R1-08子集（首轮1失败+3重复成功）=3成功1失败；旧诊断6次=3成功3失败。  
  → R1-08 A1后全部可观测18次：**13成功、5失败（27.8%失败，描述性统计）**。这是围绕曾失败的单query做targeted重复的结果，样本非独立/有选择偏差，**不能当作一般流量错误率**。
- R2-A1主64中除R1-08外没有别的INVALID_SHAPE/INVALID_JSON。R1-08在旧的R1基线（json_object模式）4次都成功（1次首轮+3次重复）；不能因样本差异推断strict模式恶化或“造成”错误。

---

## 5. 客户端解析/包装是否造成类型变化？——排除

代码证据（未修改，R2-A1版本）：

- `mvp1/src/provider.mjs:45-48`：`bodyText` JSON.parse为`data`；`const content = data...choices[0].message.content`；只有当`typeof content === 'string' && content.trim()`才返回；返回值直接`content`，没有按字段转换。
- `mvp1/src/output-validator.mjs:8-15`：`parseModelJson` 仅取首尾大括号、`JSON.parse`，没有把字符串转成数组的路径。
- `mvp1/src/output-validator.mjs` `validateModelShape`：requirement中的`missing_information`交给`stringArray`；对非数组直接push一条`应为字符串数组`，不会把原值改成/当成数组。
- 新捕获的HTTP envelope：`message.content`本身就是带`"missing_information": "..."`的JSON字符串；该JSON.parse后字段类型是string。不是HTML parse/`parseModelJson`之后才变string。
- 因此故障发生的层在 **外部HTTP API返回的`message.content`**，早于我们的JSON解析、shape校验、grounding、HTML渲染。
- 附注：`validateModelShape`对requirement层多余文字字段有意忽略，故没有把`missing_information_note`报为错误；但类型错误足以使整个响应被422拒绝，未泄漏候选，也未把string规范化为array。这点不影响“客户端未制造类型变化”的结论。

---

## 6. 已知问题/限制：官方能看到什么、不能看到什么

| 问题 | 调查答案 | 证据类型 |
|---|---|---|
| qwen4-max正式支持JSON Schema strict? | **是** | S1支持列表、S2能力表、S3公告 |
| type array/items/required/additionalProperties:false? | **是**（官方支持关键字表） | S1 |
| 是否只支持某种“非思考模式”等限制？ | S2该模型结构化输出标“支持”；页面说明有的模型仅非思考模式支持，但qwen4-max能力表未将其限定为仅非思考；本次未触发此类文档限制。 | S1/S2 |
| array字段偶发变字符串的官方已知问题？ | **本轮公开官方资料未发现** | S1/S2/官网检索 |
| 是否模型/接口版本或请求参数限制？ | 请求是Chat Completions+response_format，正确层级；文本输入；max_tokens省略；**未见其他相关限制或错误（无400）**。 | S1、实际捕获请求 |
| 官方推荐其他schema写法？ | 推荐列required、可能用null，推荐SDK生schema；没有说当前array/item/条件写法错误 | S1 |
| 是否存在已知模型输出与schema不一致？ | 官方文档未说明该现象；公开官方资料尚无法确认 | 否；S5/S6仅邻近非直接背景 |
| 多模态回退？ | 当前输入是text string，不是image/video，不适用 | S1、实际请求 |

---

## 7. 根因分类

### 已确认

- **直接错误层：** 外部API响应 `choices[0].message.content` 里的 `requirement.missing_information` 是 string，且该响应还带 `missing_information_note` 额外字段。它违反当前JSON Schema。
- **排除客户端：** 直接读取HTTP响应原文后、任何parse/validate之前就已经是string；客户端没有字段转换。
- **排除请求/Schema差异：** 同一请求字节hash在7成功+1失败间完全相同；相同Schema在成功案例上7次被遵守。
- **排除截断/传输错误：** HTTP200、finish stop、x-dashscope-finished true、usage完整、内容可解析。
- **无重试：** 8次新复现每次1次HTTP调用；主64次也是64 HTTP尝试/64 match。
- **官方兼容性：** 官方明确支持qwen4-max/JSON Schema；当前使用的关键字都支持；没使用会返回400的不支持关键字；未发现 Schema 被API拒绝的证据。

### 高度可能

- 失败发生在**Provider/模型结构化输出层**；该次调用中宣称的strict约束没有被完整执行。证据为：违反类型的字段 + 另一个违反additionalProperties的字段同时在API响应原文中出现。
- 对这个具体R1-08 query，固定请求下的输出随机进入不符合schema的路径；这不是可由我们的请求或解析逻辑解释的确定性错误。

### 尚无法确定

- **模型行为 vs 百炼服务端schema执行行为**的最终归因。
- 为什么同一请求出现/不出现随机违规；是否有provider内部不同后端/版本、解码步或资源状态等。
- 条件Schema(`allOf/if/then`)是否在未公开层面影响执行（官方称支持；无因果证据）。
- 是否存在官方内部已知问题或正在修复；需官方支持回复。

---

## 8. 最小后续方案比较（仅建议，未实施）

| 方案 | 做法 | 收益 | 风险/成本/影响 | 建议 |
|---|---|---|---|---|
| **O1 官方技术支持/工单** | 保持现状，向阿里云百炼提交捕获的`x-request-id=3d8f7284-0994-9b53-b773-b3efe4af0de8`、请求/响应原文（脱敏）和Schema，索取解释 | 唯一可能得到权威原因/修复路径；不改代码；成本低 | 等待时间未知；可能需要分享请求内容（已无额外敏感）；在此期间残余失败仍在 | **首选，立即做** |
| O2 有边界A2重试（另需授权） | 仅对INVALID_SHAPE/JSON、同一messages、最多一次、共享总调用预算；不对grounding/拒绝重试 | 同请求曾交替成功/失败，可能有availability收益 | 增延迟/费用（失败时1次额外大请求）；不解决根因；若不共享预算可能超支；可能掩盖不稳定；本轮未做 | **可以列入后续考虑，但不先于工单，且须Human单独授权** |
| O3 简化Schema做对照 | 临时测试去掉`allOf/if/then`等条件，只留官方支持关键字 | 可验证复杂条件是否相关 | 官方支持当前语法，无证据说它的问题；小样本无法判定；可能改变跨字段约束；改Schema需授权 | **暂缓**，仅在有明确对照设计/官方建议时 |
| O4 客户端把string强制转成[string] | 放宽validator/coerce | 立即避免422 | 违反strict约定、隐藏provider问题、可能错误解释缺失信息、引入静默数据损失 | **不建议** |
| O5 更换模型/Provider/API（如Responses）或回滚json_object | 改变调用路径 | 未必有效 | 未验证；回滚丢失JSON Schema的强类型保障；改动范围大；不符合只读调查 | **不建议当前做** |
| O6 改用tool/function-call结构化输出 | 像qwen-code那样用tool schema | 无证据更可靠；相关PR正说明tool参数路径也有bugs | 大重构；不能直接复用；可能引入新问题 | **不做** |

### 是否建议继续使用当前 strict Schema？

**建议继续使用当前 strict Schema + `validateModelShape`，不回滚。** 理由：官方明确支持；当前Schema所有关键字合规；8个完全一致请求中7个合规；本地第二道校验正确拦截违约，不会把错误类型漏给用户。残余问题在Provider/模型响应层，无法由放宽或回滚安全解决。应继续监控INVALID_SHAPE并保留request id，提交工单。

### 是否有必要考虑 A2？

**有必要在未来考虑，但只作为有边界的应急方案，不是当前首先实施的动作，也未获本轮授权。** 依据：同一请求确实出现成功/失败随机切换（18次R1-08观测5失败/13成功）；若业务无法容忍偶发422，一次同请求重试可能提高可用性。但重试不改变provider根因，成本/延迟/结果波动都需要评估，且不能与现有网络重试叠加导致最多4次调用；应先等待官方说明或另行设计预算。**本轮没有新增重试。**

---

## 9. 最终判断

- **状态：PARTIAL。**
- 已确认：失败在API返回的`message.content`；不是客户端解析/转换；不是JSON语法/截断；不是请求/Schema差异；不是未经支持的Schema关键字；不是无max_tokens问题；没有自动重试；本模式严格功能被官方列为支持。
- 未确认：是qwen4-max模型本身，还是阿里云百炼Provider对strict JSON Schema的执行/解码边界；**官方资料尚无法确认**。
- 最有价值的下一步：Human以`x-request-id=3d8f7284-0994-9b53-b773-b3efe4af0de8`向阿里云提交case，带完整捕获请求/响应与Schema；保持当前strict+validator；是否考虑有边界A2由Human另定。**不要放宽schema，不要client coercion，不要自动重试**。
- 本轮到此停止，未修改任何源码/Schema/Prompt/配置/DB，未实施A2/B/C；新增本报告与调查JSON。

---

## 10. 调查后保护核验

- 调查前后DB全表摘要相同：`69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`；tools21、evidence68、candidate_events41、pending24；`integrity_check=ok`、`foreign_key_check`0行。
- Git HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、branch `main` 不变；staged 0；调查开始128路径→新增本报告+调查JSON后130路径（124 untracked +4既有tracked modified；既有4个改动未触碰）。未commit/push/reset/clean/切换分支。
- 只新增：
  1. `mvp2/MVP2_2_R2_A1_PROVIDER_SCHEMA_COMPLIANCE_INVESTIGATION_REPORT.md`
  2. `mvp2/acceptance/mvp2_2-r2-a1-provider-schema-compliance-investigation.json`
- 未改源码、测试、Schema、Prompt、.env.local、Provider/模型配置、数据库或候选数据；未新增依赖。旧R1/R2/R2-A1文件未覆盖。
