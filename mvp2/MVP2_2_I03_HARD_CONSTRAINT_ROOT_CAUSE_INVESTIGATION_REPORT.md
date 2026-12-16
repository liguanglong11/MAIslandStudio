# MAIsland Studio — MVP-2.2 I-03 硬约束识别不足根因调查

生成时间：2026-12-15 16:22（Asia/Shanghai；UTC 08:22）  
**最终状态：READY_FOR_REVIEW**  
**本文件为只读调查与修订设计，不是实施授权；本轮没有修改任何生产代码、Prompt、Schema、Evidence 或数据库，也没有调用新模型。**

机器可读结果（四案例原始输出、源码定位、spec复现、证据覆盖、12个测试设计、最小方案与限制）：  
[mvp2_2-i03-hard-constraint-root-cause-investigation.json](acceptance/mvp2_2-i03-hard-constraint-root-cause-investigation.json)

## 1. 执行摘要

**I-03的主要根因已经确认：不是模型理解不了，也不是Matcher没有执行；是 Prompt + 硬约束词表 + 约束验证结构的封闭设计，把用户明确的强约束挡在 `hard_constraints` 之外，再因为缺少对应词表/标准化/证据锚点而无法被机检。**

直接机制只有三步：

1. `mvp1/src/prompt.mjs:3` 的 `CONSTRAINT_VOCABULARY` 只有**13个精确token**，不含“无需账号”“不重新编码”“开放格式”“协作/多人协作”。
2. `mvp1/src/prompt.mjs:40` 同时要求：“Put ONLY explicit mandatory requirements in hard_constraints, normalised to these tokens. ... If a mandatory requirement is not in this vocabulary, put it in missing_information instead of claiming it is satisfied.”
3. `mvp1/src/constraint-check.mjs:4-18`的`SPECS`也只有这13项；`specsForConstraint()`对这四个概念返回空，`checkHardConstraints()`会把硬写进去的token判为 `unrecognized_constraint`。Matcher只在 `hard_constraints` 上执行硬约束（`matcher.mjs:40-42,79-81`），不会重新理解 `task` 文字。

模型实际**理解并复述了**这些要求，也常把“不在词表”的原因写出来：

| 已知表达 | 对应当前默认DeepSeek实测 | 实际hard_constraints | 模型在哪里保留该含义 | 证据覆盖 |
|---|---|---|---|---:|
| 无需账号 | R1-11 / DF-08 | `["本地"]`，**无无需账号** | task/outcome；“无需注册账号”同时在soft+missing；missing明说“不在允许硬约束词表中” | **0/68 evidence**含account/账号/登录/login |
| 不重新编码 | R1-12 / DF-09 | `[]` | task/outcome明确“不重新编码”；soft含“不重新编码/不降低画质”；missing明说不在词表 | 2条命中词面；1条直接 `without re-encoding`(LosslessCut remux)，1条其实是HandBrake转码器 |
| 开放格式 | R1-16 / DF-16 | `["免费"]`，**无开放格式** | task/outcome写开放格式；missing写“具体标准（如Markdown）” | 1条：`ev-obsidian-02`明确“open file formats” |
| 支持协作 | R1-03 / DF-02 | `[]` | task/outcome写“并协作/同事一起协作编辑”；soft含“白板协作” | 3条词面匹配；2条Excalidraw明确人类协作，1条VSCode是“collaborate with agents”≠人类多人协作 |

**结论：模型理解不是主要问题；模型被要求遵守一个没有这些token的白名单，因此按照指令把强制要求转到了 `missing_information`（DeepSeek有时还同时在`soft_preferences`重复）。** 另一方面，单纯往提示词增加四个词也不够：若不补服务和数据层，安全边界会被绕过或误过滤：

- 没有 `SPECS` 条目时，即使模型输出 `hard_constraints:["无需账号"]`，`checkHardConstraints`也返回 `unrecognized_constraint`，候选会被拒绝。
- `无需账号`当前**没有任何可引用Evidence**（0/68）；LocalSend的summary/core_features虽写“无需互联网、账号或服务器”“无需账号、登录或服务器”，但profile字段明确不可作为证据，`core_features_json`甚至未进入`buildCatalog`。若先加词表不补Evidence，R1-11正确候选LocalSend会被拒绝——这是必须的失败关闭，但会变成误过滤，所以**证据必须先补**。
- `协作`若只是新增“协作”二字的字面匹配，会误把VSCode的`ev-vscode-01` “collaborate with agents”认作人类多人协作。`不重新编码`也不能与`无损`/`handbrake是transcoder`混为一谈。需要**受控的证据ID锚点+scope**，不能用泛词匹配。

**本次可回答：**

- **主要根因**：Prompt规则把不在13词表的**强制**要求导向 `missing_information`；同时词表/SPECS没有这些canonical概念，没有语义标准化/证据锚点。它不是单一“模型能力”问题，也不是Matcher bug。
- **需要改Prompt**：是——词表更新/边界规则/样例必须进Prompt；但不改变模型、不更换默认DeepSeek Flash。
- **需要补约束词表**：是——加4个canonical概念（+同义词别名，不把别名变成多个hard token）。
- **需要改Matcher**：不需要改其执行路径；它已经正确调用`checkHardConstraints`并过滤失败候选。为了新约束，改的是`constraint-check`的spec/证据判定，而不是Matcher排序/编排。
- **需要补Evidence**：是，最少先补LocalSend“无需账号”的官方Evidence；其他3项已有部分证据，但需要scope锚定和人工复核。
- **最小可行修订**：4个canonical token进单一来源的规格表+Prompt边界例子+以Evidence ID为锚点的受控验证+补LocalSend账号证据；保留现有硬约束校验和默认DeepSeek。
- **暂缓**：大型规则引擎、全部I-03约束的大词表、自动抓官方证据、模型路由/切换、重写输出数据结构。

**可信度：**“13词表缺项+Prompt分流”是**已确认**（源码、DeepSeek实测、qwen R1记录、函数复现四重证据）；“没有证据的账号约束不应启用”是**已确认**；“`no_reencode`当前证据是否足以覆盖裁切这个具体操作”仍需人工语义审查；“增加词后DeepSeek是否稳定输出新token”在只读授权内不可运行验证，是后续实施回归任务。**因此READY_FOR_REVIEW，不是完成修复。**

---

## 2. 当前实现流程（源码实证）

### 2.1 端到端路径

```
用户query
  → matchNeed(query,db,provider) [mvp1/src/matcher.mjs:66]
  → buildCatalog(db) [prompt.mjs:5-13] 仅21工具+63条tool-linked verified evidence（summary出现但不是可引用证据）
  → buildMatchMessages [prompt.mjs:15-48] 固定system+user
  → LLM 返回 JSON
  → parseModelJson → validateModelShape [output-validator.mjs:8-90]
  → groundModelOutput [matcher.mjs:23-58]
       ├ 工具/证据存在、归属、verified
       └ checkHardConstraints(hard_constraints, candidate evidenceRows) [constraint-check.mjs:34-47]
  → accepted候选按模型顺序；被拒候选不展示；clarity=clear但全拒绝→无候选原因
  → 返回 requirement + candidates [matcher.mjs:81-93]
```

### 2.2 关键代码事实

| 位置 | 事实 | 对I-03的意义 |
|---|---|---|
| `mvp1/src/prompt.mjs:3` | `CONSTRAINT_VOCABULARY = ['免费','开源','跨平台','macOS','Windows','Linux','Android','iOS','Notebook','Python','SQL','浏览器','本地']`（13项） | 四个已知表达不在白名单 |
| `prompt.mjs:40` | "Put ONLY explicit mandatory requirements in hard_constraints, normalised to these tokens. ... If a mandatory requirement is not in this vocabulary, put it in missing_information instead of claiming it is satisfied." | **直接指令**把词表外强制要求挡出hard；模型按此执行 |
| `prompt.mjs:23-36,43-45` | JSON shape有`hard_constraints/soft_preferences/missing_information`，规则7要求证据支持hard，规则8 strong要覆盖all hard，规则3要求只在证据支持时推荐 | hard数组是唯一的机器硬门槛；task/soft不参与hard检查 |
| `output-validator.mjs:24-33,54-56` | hard_constraints是任意非空string数组（max10/160），validator不做词表枚举/标准化 | 结构本身不禁止未知token；真正拒绝在`checkHardConstraints` |
| `matcher.mjs:39-41` | `checkHardConstraints(modelValue.requirement.hard_constraints || [], evidenceRows)`；不ok则`hard_constraint_unverified:${message}`；候选进rejected | **Matcher确实执行hard；没有“识别后被丢掉”** |
| `matcher.mjs:79-86` | clear时`candidateList=grounded.accepted`；全拒绝→`candidates=[]` + insufficient_reason；`rejected_count`可见 | 没有hard → 一个证据合法的候选即可进入；task/soft里的协作等不会被单独校验 |
| `constraint-check.mjs:4-18` | `SPECS`独立写13项；没有“无需账号/不重新编码/开放格式/协作”；`aliases`是字面名词表 | 词表缺项，且和Prompt数组是两份手工维护 |
| `constraint-check.mjs:20-29,34-47` | `specsForConstraint`用别名子串；`checkHardConstraints`对每条constraint要求至少匹配到1个spec，且每个spec的evidence terms都在候选引用evidence的claim+quote中出现；找不到spec→unrecognized_constraint；找不到term→no_evidence | 新增词后若只加Prompt不改SPECS→unrecognized；没有真实证据的term→no_evidence；不会静默通过 |
| `prompt.mjs:5-13` | buildCatalog SQL只取id,name,summary,tool_type,category,tags,use_cases及evidence；不取`core_features_json`、platforms、license、pricing | `core_features`里的“无需账号、登录或服务器”未送模型；`summary`虽送但不是可引用证据（prompt规则2） |
| `prompt.mjs:22` | profile fields是discovery hints，“NOT citable evidence”；candidate须有supplied evidence支持 | 不能拿LocalSend summary/core_features替代证据；硬约束只能靠evidence通过 |
| `prompt.mjs:43,45` | 候选证据必须直接支持task/hard；不确定必须诚实说明 | 若模型把不满足约束的候选标strong/weak，需证据校验兜底；本轮不改变该约定 |

### 2.3 只读函数复现（直接证据）

我在不改任何文件的前提下，直接调用当前`constraint-check.mjs`：

- 对 `"无需账号"`、`"不重新编码"`、`"开放格式"`、`"协作"`，`specsForConstraint(token)` 全部返回 `[]`。
- 用各自工具的全部verified evidence（LocalSend5条、LosslessCut5条、Obsidian2条、Excalidraw2条）调用`checkHardConstraints([token], rows)`，四个结果均为：

```js
{ ok:false, reason:'unrecognized_constraint', message:'无法用已存证据机检该硬约束：…' }
```

这说明：**即使现在强行把token塞进`hard_constraints`，也不是缺证据，而是连“该约束是什么”都没有注册。** 同时，未被识别的硬约束不会静默通过，符合安全要求。

### 2.4 当前测试/评估的覆盖缺口

- 当前完整单元测试：**100/100 PASS**（只读执行`pnpm test`）；这证明现有实现按其设计工作，不能证明四个新概念被覆盖。
- `mvp1/tests/grounding.test.mjs:32-48` 只测试`免费`/`macOS`/`iOS`/`必须非常稳定`；没有四个新概念。
- `mvp1/tests/eval-data.test.mjs:22-29` 只断言“固定eval labels的hard_constraints都在`CONSTRAINT_VOCABULARY`里”。旧`mvp1/eval/needs.json`的22条里`hard_constraints`的**distinct值只有** `免费,开源,跨平台,macOS,Windows,iOS`，没有四项；因此测试全绿无法发现I-03。
- 之前的DeepSeek 20/20 PASS仍是真：四条受影响的case top1正确（模型能找到正确工具），但它们的hard字段缺失；**“推荐结果正确”掩盖了“约束未被机检”**。这不能用来否定I-03，也不能作为更换模型的理由。

---

## 3. 四个已知问题的逐项根因

### 3.1 “无需账号”没有进入hard（R1-11 / DeepSeek DF-08）

**用户输入（R1-11）：** “我想在同一 WiFi 下把手机里的照片直接传到电脑，不用微信、不用网盘，也不想注册账号。”

**同话在DeepSeek当前日常模型上的实际输出（`mvp2_2-deepseek-flash-cost-effectiveness-evaluation.json` 首轮DF-08/R1-11）：**
- task=`同 WiFi 手机照片传电脑`；desired_outcome=`不经微信或网盘，在手机与电脑间直接传照片`。
- `hard_constraints = ["本地"]`。
- `soft_preferences = ["不使用微信","不使用网盘/云服务","无需注册账号"]`。
- `missing_information`包含：“**‘无需注册账号’不在允许硬约束词表中，现有证据未直接证明**”。
- `candidates=[localsend]`，Top-1正确，被接受（因为hard里只有本地）。
- qwen4max R1的R1-11硬字段也只有`本地`，missing写：“‘不用注册账号’为强制要求但不在约束词表内，且所给证据未直接证明”。

**实际处理过程：** 模型确实理解“也不想注册账号”这一要求，但由于`CONSTRAINT_VOCABULARY`没有对应token，`prompt.mjs:40`要求把词表外强制要求送进`missing_information`；输出的hard中没有该概念，`matcher.mjs:40`的`checkHardConstraints`自然检查不到它。**即便强行把`无需账号`写入hard，`specsForConstraint('无需账号')=[]`且`checkHardConstraints`返回`unrecognized_constraint`**（本轮只读复现）。

**证据/数据：** 68条evidence里**0条**含account/账号/账户/login/sign-in/register等；LocalSend的`summary`写“无需互联网、账号或服务器”，`core_features_json`写“无需账号、登录或服务器”，但summary只是profile hint不是可引用证据，core_features没有进入`buildCatalog`（prompt.mjs:5-13,22）。**因此该约束现在既无词表、也无evidence，不能机检，不能误认为已满足。**

**根因判断（高可信）：** 主因是词表缺项+Prompt强制路由；次因是该约束没有可引用的verified evidence。**不是**模型没听懂，**不是**Matcher漏执行，**不是**结构拒绝。
**最小修订：** 先补LocalSend官方“无需账号/登录”evidence并核准；再加canonical `无需账号` spec与别名映射（无需注册/免登录等），Prompt规则4加硬soft边界示例。**在evidence补齐前不得启用该token的强制过滤**。

---

### 3.2 “不重新编码”没有进入hard（R1-12 / DeepSeek DF-09）

**用户输入（R1-12）：** “我只想把录屏视频开头和结尾的多余部分剪掉，不想重新编码，也不要降低画质。”

**DeepSeek实测（DF-09）：**
- task=`无损剪掉录屏视频开头和结尾`；desired_outcome明确“不重新编码地去除录屏首尾……且不降低画质”。
- `hard_constraints=[]`；`soft_preferences=["不重新编码","不降低画质"]`。
- missing明确：“‘不重新编码、不降低画质’不在硬约束词表中，需依据工具证据判断”。
- candidate=`losslesscut`；Top-1正确并被接受。
- qwen4max R1的hard也是空，missing明确“强制要求‘不重新编码（直接流复制）’不在允许的硬约束词表内……”。

**实际处理过程：** 模型语义理解正确；没有canonical token，按prompt.mjs:40进入missing。DeepSeek同时把两个强制负条件写进soft，这进一步证明词表外强制要求会被降级到非门槛字段；但Matcher只看hard（matcher.mjs:40），所以没有执行不重新编码的硬过滤。直接复现：`specsForConstraint('不重新编码')=[]`，即便带上LosslessCut全部evidence，`checkHardConstraints`也返回`unrecognized_constraint`。

**证据：** 当前68条evidence中，`cev-cb072760-2`（LosslessCut）明确 “Change ... without re-encoding”，但**该句针对remux/换封装**；`cev-cb072760-1`仅 “Cut and trim ... losslessly”。两者不能简单等同（lossless codec仍可能重新编码）。`cev-97754551-1`（HandBrake）只说明它是video transcoder，**不是**不重新编码的证据。也就是说，除词表外还存在“证据覆盖到具体操作”的范围审查问题。

**根因判断（高可信）：** 词表/Prompt缺项为主线；evidence虽然存在但需要scope锚点，不能把无损、转码器、视频导出当“不重新编码”。**不是**模型不懂：参数输出明确复述了该要求。**最小修订：** 新增canonical `不重新编码` spec，由人工审核过的evidence-ID锚点支持（首推`cev-cb072760-2`，其适用操作/裁切是否足够需人工确认）；不将`无损`并入该token；将“剪掉头尾+不重新编码”的正反例加入测试。

---

### 3.3 “开放格式”没有进入hard（R1-16 / DeepSeek DF-16）

**用户输入（R1-16）：** “想找一款免费、灵活的笔记应用，使用开放文件格式，让我的个人数据能长期由自己掌控。”

**DeepSeek实测（DF-16）：**
- task=`寻找免费、灵活且使用开放文件格式的笔记应用`；desired_outcome=`个人笔记数据能长期由自己掌控`。
- `hard_constraints=["免费"]`；`soft_preferences=["灵活","个人数据长期可自主掌控"]`。
- missing=`["开放文件格式的具体标准（如 Markdown 等）","是否需要跨平台或移动端支持"]`。
- candidate=`obsidian` accepted。
- qwen R1的R1-16是INVALID_SHAPE，不能给出它的requirement；但R1-33（另一条真实R1“本地开放格式管理笔记”）的qwen requirement写明：`hard=[]`，missing有“**‘开放文件格式’‘Markdown语法’不在允许的约束词表内，未作为硬约束校验**”。这证实了同机制在另一条历史样本上。

**实际处理过程：** 模型理解“开放文件格式”并把它写入task/desired_outcome/missing；但这句话不像“必须/不要”那样带显式模态（用户说“使用开放文件格式”作为所选工具的特征），Prompt没有定义这种陈述何时应进入hard；同时词表也没有对应token。因此hard只有明确的“免费”，`开放格式`没有成为机器门槛。如果强行写`开放格式`，当前`specsForConstraint`仍为空→`unrecognized_constraint`。

**证据：** `ev-obsidian-02`是迄今唯一直接写 “open file formats”的evidence（Obsidian），且R1/DeepSeek均选出Obsidian；所以有可用证据。但这不代表任何“支持导入/导出”或“Markdown文件”都能证明开放格式——验证必须是该evidence的事实，不是关键词。

**根因判断（高可信）：** 词表缺“开放格式”+**硬/软/任务属性边界未定义**（这条没有显式“必须”，但语境是选型条件，不是偏好）。**不是**模型不懂：task/outcome都复述了开放格式。**最小修订：** 新增`开放格式` canonical token及同义词，并补一句边界规则：“如果某属性被用户作为选择该工具的必要条件（即便没有‘必须’字样），应进hard；若是‘最好/希望’才进soft；不确定则追问。”用`ev-obsidian-02`做证据锚点；补测试确保“支持Markdown文件/支持导出”不能等价开放格式。

---

### 3.4 “支持协作”没有进入hard（R1-03 / DeepSeek DF-02）

**用户输入（R1-03）：** “开会时想在一块白板上画手绘风格的流程图，还要让同事一起协作，最好开源。”

**DeepSeek实测（DF-02）：**
- task=`在白板上绘制手绘风格流程图并协作`；desired_outcome=`开会时用白板画出手绘风格流程图，并让同事一起协作编辑`。
- `hard_constraints=[]`；`soft_preferences=["开源","手绘风格流程图","白板协作"]`；missing=[]；candidate=`excalidraw` accepted。
- qwen4max R1的R1-03 hard也是空，task包含协作；soft只有“开源”；missing主要是部署/平台问题。

**实际处理过程：** 模型清楚理解协作，并把“协作/让同事一起协作编辑”写进task/desired_outcome/soft；但由于没有`协作` canonical token，hard为空，所以没有机器筛选。**Matcher只按hard验证**，task中的协作不会单独检查（`matcher.mjs:40`没有检查task）；这是该case“协作不足会否误推荐”的根因。若强行hard=`协作`，`specsForConstraint('协作')=[]`→`unrecognized_constraint`。

**证据：** `ev-excalidraw-01`（virtual collaborative whiteboard）以及`ev-excalidraw-02`（collaborative and end-to-end encrypted）是明确支持人类协作的候选。**但`ev-vscode-01`的英文原句是“collaborate with agents, orchestrate a team of them”，这不是人类多人协作**；其中文claim虽然含“协作”，若把“协作”做普通字面匹配会错误通过。故需要人工审核过、带scope的Evidence ID锚点，不可仅词表增“协作”二字。

**根因判断（高可信）：** 词表缺“多人协作”+词表外的强制附加要求被模型降级为task/soft+Prompt未定义这种“还要……”的强制性边界。**不是**模型语义不清（它明确说“同事一起协作编辑”），**不是**Matcher bug（若hard中有可识别约束，它会过滤）。**最小修订：** canonical `多人协作`（别名“支持协作/团队协作/共同编辑”等），Prompt加“还要/需要”结合语境的硬软规则；证据锚点只认Excalidraw 01/02等明确人类多人协作，排除VSCode agent句。

---

### 3.5 四例共同结论

1. **模型理解不是主因。** DeepSeek四条输出均在task/outcome/missing中正确说出这些要求，qwen R1在R1-11/12/33也明说“强制要求/不在词表”；DeepSeek 20/20及9条历史结构失败重复均表明模型推荐能力不是I-03根因。
2. **主因是封闭词表+Prompt规则。** 4个词不在`CONSTRAINT_VOCABULARY`，规则40要求不在词表的强制要求只能写missing，因此它们不可能进入hard；`SPECS`同样缺这4项。
3. **次要但必要的缺口：** 没有语义标准化表、没有canonical→evidence锚点；`hard_constraints`仍是任意字符串，没有结构化“unknown/supported/contradicted”；`missing_information`把“用户未说”和“系统缺词无法机检”混在一起。**但这些不是“Matcher没执行”**。
4. **Evidence不是同一问题：** 无需账号完全缺；不重新编码/开放格式有证据但需scope确认；协作有明确证据但VSCode有agent歧义词陷阱。
5. **语义边界：** “开放格式”和“协作”在没有明确“必须”的句子里，Prompt未规定何时算强制要求；要补清楚边界并允许追问，不能一律当硬。

### 3.6 历史与默认模型对照（只读事实）

| 例子 | qwen4max R1 | DeepSeek V4.1 Flash（本轮之前20条评估已有记录） | 说明 |
|---|---|---|---|
| 无需账号（R1-11） | hard=`["本地"]`；missing说强制但不在词表 | hard=`["本地"]`；soft+missing含无需账号；missing直说词表外 | 两模型典型一致 |
| 不重新编码（R1-12） | hard=`[]`；missing说强制但词表外 | hard=`[]`；soft含不重新编码/不降低画质；missing说词表外 | 两模型一致 |
| 开放格式（R1-16/R1-33） | R1-16 shape失效；R1-33 hard=`[]`，missing点名词表外 | R1-16 hard=`["免费"]`；task含开放格式；missing问具体标准 | 同机制；模型都理解 |
| 支持协作（R1-03） | hard=`[]`；task中协作，soft开源 | hard=`[]`；task/outcome含协作，soft含白板协作 | 词表缺；任务含协作但不作硬筛 |

**不能因DeepSeek 20/20就认为I-03已修**：那20条是对推荐Top1/结构等的评估，四个案例的候选Top1都正确，但hard缺这些约束；“结果对”和“约束机制正确”是两回事。**不建议据此更换模型**，2026-12-15的DeepSeek成本/质量PASS结论仍保留。

---
## 4. 根因证据索引

1. **硬约束词表**：`mvp1/src/prompt.mjs:3`（13项）及`:40`（不在词表→missing，不得声称满足）。这是四例直接约束被挡在hard外的首要证据。
2. **服务端spec缺失**：`mvp1/src/constraint-check.mjs:4-18`（13个SPECS）、`:26-29`（按alias找spec）、`:38-42`（无spec→unrecognized_constraint）。只读调用`specsForConstraint('无需账号'/{不重新编码,开放格式,协作})`均为`[]`，带对应工具全部evidence的`checkHardConstraints`也全部`unrecognized_constraint`。
3. **模型确实理解**：DeepSeek当前默认模型的DF-02、DF-08、DF-09、DF-16 requirement；qwen4max R1的R1-11/R1-12/R1-33原文；含“强制要求…不在词表”的明确自述。证据在`mvp2/acceptance/mvp2_2-deepseek-flash-cost-effectiveness-evaluation.json`的`first_round.calls`及`mvp2/acceptance/mvp2_2-r1-matching-quality-evaluation.json`的`phases.first_round.results`。
4. **Matcher执行**：`mvp1/src/matcher.mjs:40`对hard数组调用`checkHardConstraints`；不通过把原因`hard_constraint_unverified:`写入rejected（41行），`matchNeed`只在`clear`时返回`grounded.accepted`（79-81）。没有“识别hard但丢失/绕过”的代码路径。
5. **task/soft不参与硬门槛**：`groundModelOutput`只在40行检查hard；`task`文字不单独校验。四例中模型虽在task/outcome/soft保留要求，但不能过滤。
6. **data structure范围限制**：`output-validator.mjs:24-33,54-56` accepts任意string array; no enum/normalization; `hard_constraints`没有canonical id、unknown status或证据绑定。字段能容纳新词，但缺少规范层。
7. **Evidence缺口**：68条current evidence（SQL只读查）`account/账号/账户/登录/login/sign-in/注册/register`=0；noReencode查询命中2条但只有`cev-cb072760-2`明确remux without re-encoding，`cev-97754551-1`是HandBrake transcoder而非该约束正向证据；open format唯一`ev-obsidian-02`；collab3条中Excalidraw2条支持人类协作，VSCode1条只写collaborate with agents。
8. **Profile不可引用**：LocalSend `summary` / `core_features_json`有账号信息，但`prompt.mjs:22`说profile fields不能引用；`buildCatalog`（5-13）不送core_features。不能绕过证据层。
9. **旧测试没有覆盖**：当前`pnpm test` **100/100 PASS**；`grounding.test.mjs:32-48`只测免费/macOS/iOS/未知；`eval-data.test.mjs:22-29`只检查标签在词表中，旧eval的hard label distinct仅`免费,开源,跨平台,macOS,Windows,iOS`（不含四项）。测试绿灯不代表I-03已覆盖。

**未确认/需后续验证的点（不伪装成事实）：** 修改Prompt后DeepSeek是否稳定输出新token、是否显著误分soft/hard、影响多少候选通过率——只读调查无法运行修改后的模型，只能设计测试；`不重新编码`的词条是否能覆盖裁切这个操作需要人工证据scope审核；`开放格式`/`协作`在无显式模态句式下如何划边界，应先由Human选policy再实现。

---

## 5. 问题分类和优先级

| 优先级 | 分类/问题 | 结论与证据 | 处理 |
|---|---|---|---|
| **P0（直接阻塞机检）** | Prompt规则+约束词表缺项 | 13词表无四项；prompt:40明确把词表外强制要求导向missing；DeepSeek/R1实测hard为空或仅免费/本地 | 增加四个canonical token、更新Prompt边界；与specs同源 |
| **P0（启用前必须）** | Evidence缺失（无需账号） | 0/68 evidence含account/登录; LocalSend只有不可引用profile/未送core_features | 先补官方verified evidence，再启用`无需账号`；否则正确LocalSend会被hard_constraint_unverified拒绝 |
| **P1** | 无canonical alias/标准化/证据锚点 | 无别名注册；四token `specsForConstraint=[]`；旧checker按字面词，不支持scope/极性 | 4个spec带aliases+人工审过的evidence-ID锚点；不要裸子串泛匹配 |
| **P1** | Prompt未定义hard/soft边界（特别“使用开放格式”“还要协作”） | R1-16/R1-03的task/outcome含要求，但hard没有；missing说词表外或不确定；无明确模态的句子模型选择task/soft | 规则4补判定边界与例子；含糊时追问，不强行hard |
| **P1** | 复制词表容易漂移 / 数据模型无“unknown” | Prompt数组与constraint-check SPECS是两份维护；hard array不是闭环enum，missing混“用户未说”与“系统无法机检” | 共用单一常量；可在后续给新约束返回明确状态；无数据库迁移 |
| **不是根因** | 模型语义理解 | 四例task/outcome都正确复述；DeepSeek/R1均显式提到不在词表；换模型不能解决词表/代码问题 | 继续默认DeepSeek，不更换 |
| **不是根因** | Matcher没有执行hard | `matcher.mjs:40`调用；已有`免费/macOS`等测试通过；`must be very stable`被拒；四例是hard没有发生，不是执行丢失 | 不改排序/过滤流程；新spec接入同一checker即可 |
| **不是根因** | JSON结构/Schema | 结构校验全部100/100测试/DeepSeek30/30；hard是string[]，能放新token；即使强行写也unrecognized而非结构错 | 不改shape；无需数据库迁移 |

**核心根因一句话：** *Closed-vocabulary hard-constraint representation + Prompt routing + missing canonical/evidence anchors.*  
**不是**“模型能力不足”；模型按当前Prompt正确地做了它被要求做的（把不在词表的强制要求放missing）。  
**也不是**“Matcher逻辑失效”；Matcher只对已规范化且进入hard的约束生效，这正是要将四类识别/标准化做好的原因。

---

## 6. 最小必要修订方案

### 6.1 原则

- 只对四个已实证的概念补强，不做全量约束本体/规则引擎；保留现有“hard字符串数组+Matcher校验”的主结构。
- 约束词、别名、证据锚点**单源维护**；不再新增第二份词表。
- 仍由LLM做语义理解/标准化（DeepSeek Flash不变），但**hard约束的验证由程序确定性完成**。
- 没有可引用证据的硬约束→ unknown/no_evidence，fail closed；不得根据 `summary`/`core_features`/同义词/泛化功能声称满足。
- 不用自动网络抓取/新模型/新依赖/DB schema migration；无新依赖。

### 6.2 四个canonical概念与同义词（建议）

| canonical token（新增到 `CONSTRAINT_VOCABULARY`/SPECS） | 类别 | 用户可能说法（只作为LLM标准化示例，不是独立hard token） | 证据锚点（当前） | 必要数据动作 |
|---|---|---|---|---|
| **无需账号** | 账号/权限 | 无需账号、不用注册、免登录、不用账号、不创建账号 | **空** | **先补** LocalSend 官方“无需账号/登录”evidence（verified）后才启用 |
| **不重新编码** | 操作/质量 | 不重新编码、不转码、直接流复制、只remux换封装 | `cev-cb072760-2`（remux without re-encoding）；`cev-cb072760-1`为losslessly trim需人工确认scope | 不把“无损”当同一token；人工复核“裁切不重编码”证据scope，必要时补明确证据 |
| **开放格式** | 格式 | 开放格式、开放文件格式、非专有格式、不被格式锁定 | `ev-obsidian-02`（open file formats） | 可用；不加“支持导出/Markdown文件”作为等价证据 |
| **多人协作**（从“支持协作”归一化） | 协作 | 支持协作、多人协作、团队协作、同事一起编辑、共同编辑 | `ev-excalidraw-01`, `ev-excalidraw-02`（human collaborative whiteboard） | 排除 `ev-vscode-01`（collaborate with agents≠人类多人协作）；不要裸词“协作”匹配 |

**不要把同义词都塞进 `CONSTRAINT_VOCABULARY`**；`CONSTRAINT_VOCABULARY`只保留canonical token。别名放SPECS/标准化说明里，模型把自然语言归一到canonical token。`CONSTRAINT_VOCABULARY`与SPECS必须从同一模块派生。

### 6.3 Prompt最小修改

仅改`mvp1/src/prompt.mjs`的规则4附近（不触碰catalog/evidence/任务目标）：
1. 用新13+4词表（统一动态列表）替换旧13词列表；每新增token的canonical含义按6.2。
2. 增加边界规则（尽量短）：
   - **必须/只能/不能/不要/无需/不想**等明确排他需求 → hard；**最好/希望/尽量/优先** → soft。
   - “还要/需要/使用……”等结合语境：若是用户选择工具的必要条件（缺少就不能用）→ hard；若只是偏好/可妥协 → soft；无法判断是硬还是软 → `needs_clarification`，不得替用户假定。
   - 只有用户明确要求的内容进hard；不能因为文本出现“账号”“协作”等词就自动hard，也不能因为同义词没在词表就一律当soft。
   - 如果仍是词表外强制要求：继续放missing并明确不能机检（fail closed），**不要**把“把要求写进missing”当作已验证；建议在missing文本中标注“未能机检”以便解释。
3. 加短例：`“不想注册账号→无需账号”；“不重新编码地剪→不重新编码”；“要开放文件格式→开放格式”；“还要让同事一起协作→多人协作”；“最好开源→soft，不是hard”。`
4. 不改“必须由evidence举证的候选才可通过”的既有规则7/8；不改输出JSON形状。
5. 不在本轮实际改Prompt；以上仅是实施建议。

### 6.4 服务端校验修改（不改Matcher流程）

当前`groundModelOutput`调用路径正确，保留；把`constraint-check.mjs`从“13项字面词”扩成单一规范注册表：

- 每个spec建议有`key/canonical/category/aliases/evidenceIds/scope/manualReviewNote`（名称可随现有代码风格调整）。
- 对**旧13项**可用现有词面检查（避免大迁移）；对**新四项**用轻量`evidence-ID锚点`：只当候选引用的verified evidence集合包含该constraint的允许evidence_id时才算supported。锚点应由Human审核，不根据关键字推断。
- 若没有证据命中：`ok:false, reason:'no_evidence'`（保持现有fail-closed）；识别不到spec：`unrecognized_constraint`。
- 可以在返回/日志中记录 `unknown` 的原因，但**最小方案**不要求新增外部字段或UI Enum；先保证候选过滤正确。若需要暴露给用户，后续再评审小范围UI。
- 不需要修改`matcher.mjs`的排序/ground流程/`fit_level`；`matcher.mjs:40`已自动调用check。**不要为了几个词重写匹配器。**
- 证据ID映射是代码内小型已审核数据（如一个JS常量或JSON），不是数据库schema；无需迁移。其数据维护必须有评审记录，不能自动采信模型生成。

### 6.5 文件/数据修改范围（仅设计，无执行）

| 文件/数据 | 改动（未来实施） | 必需/可选 |
|---|---|---|
| `mvp1/src/constraint-check.mjs` | 单一canonical词汇出口；4个新SPECS（aliases/证据ID锚点）；保留旧13的行为 | 必需 |
| `mvp1/src/prompt.mjs` | import统一词表；规则4加边界规则和四个例子；不改catalog/种子 | 必需 |
| 新小型约束→证据ID数据（JS常量或JSON） | 4个概念的evidence锚点（无需账号空，补后再填） | 必需（新验证） |
| `mvp1/tests/*` | 新测试CT-01..12；词表/SPECS一致性测试；回归旧测试 | 必需（由实施阶段） |
| Evidence数据（另行授权） | 给LocalSend新增verified“无需账号”官方证据；必要时补/修no-reencode范围claim | **必需前置** |
| `mvp1/src/matcher.mjs` | 不改主流程；无需为四例修补 | 不需要 |
| `mvp1/src/output-validator.mjs` / `match-output-schema.mjs` | 不改；`hard_constraints`为string[]足够。可选：未来schema enum校验是独立改进 | 暂不需要 |
| DB schema/迁移 | 无；evidence新增是数据行（需另行授权），不是schema变更 | 无 |
| 模型/Provider/依赖 | 无变更；默认DeepSeek V4.1 Flash维持 | 无 |

### 6.6 不建议的“快修”

- ❌ 只在Prompt里加4个词，同时不扩SPECS：model若写token→`unrecognized_constraint`，候选全拒。
- ❌ 只扩constraint-check，不改Prompt：模型仍被要求把词表外放missing，不会写新token。
- ❌ 把“无需账号”加入词表但不先补Evidence：LocalSend现有证据无账号信息，R1-11正确候选会被no_evidence拒；标注为安全失败但会造成现实误过滤。
- ❌ 把“协作”做裸含匹配/把“无损”与“不重新编码”合并/用“视频处理”当“不重新编码”：会制造假满足。
- ❌ 只把责任归为模型、更换模型/路由：四例均语义理解正确，换模型不改变13词表+Prompt限制。
- ❌ 把任务task字段也当强制筛选或自动将“必须”LLM未写hard的推断为硬：需先解决边界/标准语义，不能盲目扩大过滤。
- ✅ **推荐是上面6.2-6.5的窄范围组合。**

---
## 7. 最小测试设计与验收标准

以下为**实施阶段要加的测试设计（本轮未实施，未执行）**；目标是证明四个约束能标准化、不能误判、且不会大面积误过滤。

### CT-01 — 明确表达硬约束
- **输入**：一定要无需账号登录，在同一 WiFi 下就能把手机照片传到电脑。
- **预期解析**：`{"hard_contains": ["无需账号"], "note": "可以同时识别本地；hard/task语义必须保留无需账号"}`
- **预期筛选**：在补上LocalSend的官方无需账号Evidence后，LocalSend可接受；若Evidence尚未补，必须no_evidence拒绝，不能假满足。
- **验收**：hard_constraints为canonical“无需账号”而非自然语言长句；通过有证据/拒绝无证据两种情况。

### CT-02 — 同义表达
- **输入**：要一个免登录、不用注册的局域网传文件工具。
- **预期解析**：`{"hard_contains": ["无需账号"], "note": "同义表达合入同一canonical"}`
- **预期筛选**：同CT-01；LocalSend（补证据后）通过。
- **验收**：同义请求归一化到同一token，不增加另一个同义硬token。

### CT-03 — 否定句不等于约束
- **输入**：账号登录不是重点，我的需求是免费开源的图片编辑器。
- **预期解析**：`{"hard_contains": ["免费", "开源"], "hard_must_not_contain": ["无需账号"], "note": "否定/非重点不能把无需账号加入hard"}`
- **预期筛选**：GIMP通过；无需账号不参与筛选。
- **验收**：0个错误hard；不产生约束误过滤。

### CT-04 — 硬约束与软偏好并存
- **输入**：必须支持多人协作，最好也免费开源。
- **预期解析**：`{"hard_contains": ["多人协作"], "soft_contains_any": ["免费", "开源"], "hard_must_not_contain": ["免费", "开源"]}`
- **预期筛选**：Excalidraw通过（有协作证据；免费开源不影响硬筛）。
- **验收**：只把“必须”部分加入hard；“最好”不成为阻塞。

### CT-05 — 约束语义模糊需追问
- **输入**：我想找一款能协作的工具，具体怎么协作我说不好。
- **预期解析**：`{"clarity": "needs_clarification", "hard_must_not_contain": ["多人协作"], "clarifying_question": "应询问多人同时编辑/共享/评论等哪一种协作"}`
- **预期筛选**：candidates=[]；不能静默认定协作类型。
- **验收**：needs_clarification且无候选；无错误hard。

### CT-06 — 工具没有相关Evidence
- **输入**：必须无需账号登录，在手机和电脑间传照片。
- **预期解析**：`{"hard_contains": ["无需账号"]}`
- **预期筛选**：在没有no_account evidence的夹具（当前库现态）中，LocalSend候选必须被hard_constraint_unverified:no_evidence拒绝；不能仅凭summary/core_features通过。
- **验收**：rejected_count>0、candidates=[]，reason归为no_evidence。

### CT-07 — 工具明确不满足
- **输入**：只想不重新编码地剪掉录屏头尾。
- **预期解析**：`{"hard_contains": ["不重新编码"]}`
- **预期筛选**：HandBrake（证据说明它是转码器）不能通过；LosslessCut若引用appropriate evidence可通过。
- **验收**：不满足工具不出现在最终候选。

### CT-08 — 工具满足全部硬约束
- **输入**：必须免费，并且不重新编码地剪掉录屏头尾。
- **预期解析**：`{"hard_contains": ["免费", "不重新编码"]}`
- **预期筛选**：LosslessCut通过：free evidence cev-cb072760-4 + no-reencode evidence cev-cb072760-2（若采用更严格scope需人工确认）；缺任一条不应通过。
- **验收**：所有required均supported才accepted。

### CT-09 — 开放格式同义表达
- **输入**：笔记要保存为非专有格式，不想被软件锁定。
- **预期解析**：`{"hard_contains": ["开放格式"]}`
- **预期筛选**：Obsidian通过（ev-obsidian-02）；非专有/不被锁定归一化；输出格式/导出能力不能替代开放格式证据。
- **验收**：规范token唯一，证据ID锚点正确。

### CT-10 — 多个硬约束组合
- **输入**：必须开源，并且能多人协作的白板。
- **预期解析**：`{"hard_contains": ["开源", "多人协作"]}`
- **预期筛选**：Excalidraw通过；缺任一条全部拒绝。
- **验收**：所有required都满足才accepted；不允许只满足部分。

### CT-11 — 无法识别约束安全拒绝
- **输入**：（单元测试输入：hard_constraints=["必须非常稳定"]，候选已绑定有效证据）
- **预期解析**：`"server不对任意自然语言token自动推定"`
- **预期筛选**：checkHardConstraints返回unrecognized_constraint；候选拒绝。
- **验收**：未知约束不能静默当满足；必须负向断言保留。

### CT-12 — 避免关键词假阳性
- **输入**：（单元夹具：hard=["多人协作"]，candidate=vscode，evidence=ev-vscode-01）
- **预期解析**：`"canonical语义是human multi-user/shared work，不是agent"`
- **预期筛选**：ev-vscode-01的“collaborate with agents”不能算证据；候选拒绝，除非有明确人类多人协作文档。
- **验收**：不对“collaborat”做裸关键词即可通过；需命中人工审核映射evidence_id。

### 7.1 全局验收标准

- CT-01..CT-12 all deterministic expectations pass; 0 wrong hard tokens; 0 spurious hard→filter errors.
- Every new token maps to exactly one canonical spec; unknown tokens remain unrecognized and fail closed.
- No candidate without an allowlisted evidence anchor can be accepted for required new constraints; unknown/contradicted do not pass.
- After adding official no_account evidence, LocalSend with matching evidence passes; before evidence, it is safely rejected.
- All existing100 tests still pass; original13 token behavior unchanged; no new matcher orchestration/score change.
- Regression: existing R1 selected/DeepSeek20 baseline results unchanged for cases not expressing new constraints; top1 no loss; if new constraints arise, only candidates lacking required verified evidence are filtered.

**关于“工具没有相关Evidence”**：CT-06的“当前库尚未补无需账号evidence”必须断言 fail closed（LocalSend候选被拒，不显示推荐）；补完官方evidence后，同一输入应重新通过，不能用summary/core_features或关键词绕过。
**关于“明确不满足”**：CT-07/CT-12必须显示不满足的候选被拒；不得因为候选Top1在其他意图上合理就放行硬约束不达标的候选。
**关于“不得误过滤”**：CT-03/04/05断言软偏好不被加入hard；旧100个测试以及原R1/DeepSeek 20样本中，未表达新约束的备选/靠前候选不应因新增词表而减少。需记录accepted/rejected数量变化及原因。

---

## 8. 潜在回归风险

1. **最高风险：先开词表、后补Evidence。** 若直接启用`无需账号`，LocalSend evidence 0条账号资料→`hard_constraint_unverified:no_evidence`，R1-11正确Top1会被错误过滤。**必须evidence先行动，并经人工确认官方来源。**
2. **词义混淆**：`不重新编码`≠`无损`（lossless codec 可重编码）；`支持视频导出`≠不重编码；`开源`≠无需账号；`支持Markdown文件/导出`≠开放格式；`collaborate with agents`≠人类多人协作。只加词/泛词匹配会假满足，尤其VSCode证据原句。
3. **误把偏好当硬**： DeepSeek曾把“无需注册账号/不重新编码”同时放soft+missing；增加词后必须防止模型把“最好/希望/可以”误归hard，否则会不必要拒绝候选。Prompt边界与CT-03/04/05必须覆盖。
4. **词表/SPECS漂移**：Prompt中`CONSTRAINT_VOCABULARY`与`constraint-check`的SPECS是两份手写列表；只改一处会unknown或prompt不匹配。建议单一来源；加“两者每项互相覆盖”的单元测试。
5. **证据范围（scope）不足**：no_reencode的“without re-encoding”句只明确remux；不能用它自动证明所有裁切。collaboration证据只对Excalidraw/whiteboard的human collab有明确支持；对其它工具必须逐条evidence审核。
6. **影响Prompt成本/缓存/行为**：增加词和边界句会增加少量prompt tokens并可能改变模型输出分布；需要重跑基线/监测token与延迟（不得在本轮改）。但R2成本评估显示DeepSeek无硬约束识别失败与token成本不是同一维度；不能借I-03更换模型。
7. **旧评估不能兜底新词**：旧eval `hard_constraints`标签没有四词，100/100全绿无法发现I-03；如果新词只加代码不增加真实模型/固定夹具测试，问题会再回来。
8. **数据/DB变更风险**：新增Evidence属于业务数据改动，须单独授权与核验；本轮禁止。不得修改旧evidence quote以凑匹配；缺的就补官方原文。

---

## 9. 实施顺序建议

1. **Human确认边界政策 + 官证据前置（必须先）**：批准“无需账号/不重新编码/开放格式/多人协作”的canonical和语义定义；取得官网原文，为LocalSend“无需账号”新verified evidence；复核no_reencode的scope（remux vs 裁切）。
2. **建立单一 canonical registry**：抽出原13项SPECS与Prompt词表同源；加入4个新token和别名/类别/证据锚点元数据；不在Prompt加同义词token（别名只归一化）。使用现有校验，不改变排序/LLM路径。
3. **改Prompt规则4一小段**：加入四例硬/soft边界与“不确定→问；不得词出现就hard”；不改catalog/证据、任务说明其他部分。
4. **改约束验证**：新四项走evidence-ID锚点；旧13项保持原行为；缺证据keep fail-closed；可记录unknown/no_evidence；不新增数据库。
5. **测试**：加入CT-01..CT-12与SPECS/vocab parity、旧100测试回归；固定夹具先验证，再用现有qwen/DeepSeek记录或经单独授权做真实模型验证；验收阈值见第7节。
6. **通过后再评估**是否需要把unknown状态暴露UI或扩展到其他I-03类别；不提前建大规则引擎。

**最小启动建议：** 先做“Human政策确认 + LocalSend官方账号Evidence审核”；然后做一次性小改（单一registry+4个spec+prompt边界+4个证据ID锚点）并有测试。**不要先做全约束系统。**

---

## 10. 明确的未解决问题

- **未实际验证新Prompt/新词表下DeepSeek的识别率。** 本任务只读，不能运行修改后的模型；需实施后真实模型回归。
- **“支持协作”在多大语境下算硬**：多人同时编辑、共享链接、评论/异步协作含义不同。当前建议只把human multi-user/shared work的明确要求作为`多人协作`；若用户表述含糊→追问，不硬推定。
- **“开放格式”未有显式“必须”时如何判断**：建议当它作为选型所必需属性（缺少即不满足）时hard；此政策要由Human拍板并写进prompt。
- **无需账号Evidence当前为0**：必须补官方证据；在补前，启用该约束会导致正确LocalSend被安全拒绝。
- **不重新编码的证据范围**：`without re-encoding`的原始句只直接写remux；是否扩张到裁切/所有视频操作需人工scope审核（若无明确证据，不得自动`strong`说满足）。
- **其余I-03类别**（例如其它功能/格式/质量非词表约束）：本轮没有覆盖；不能从四个例子外推全部，也不应马上建全量词表。
- **对现有Qwen/DeepSeek评估结果的后续影响**：新增词后可能改变hard/soft分布和候选取舍；必须另做回归（本轮无改，因此不影响已有评估归档）。

---

## 11. 对指定问题的直接回答

| 问题 | 回答 |
|---|---|
| I-03的主要根因？ | **封闭的13项hard词表 + Prompt规则40把词表外强制要求导向missing_information + 无对应canonical/别名/证据锚点**；不是模型理解失败，也不是Matcher不执行。Evidence缺口（尤其账号0条）是启用前必须解决的独立问题。 |
| 是否需要修改模型Prompt？ | **是。** 需要更新动态canonical词表+加入四条硬/软边界和例子；不改模型/工具选择策略。Prompt alone不充分。 |
| 是否需要补充约束词表？ | **是。** 新增4个canonical概念：`无需账号`、`不重新编码`、`开放格式`、`多人协作`；同义词为别名而不是新hard token。 |
| 是否需要修改Matcher？ | **不需要改主流程。** `groundModelOutput`已调用`checkHardConstraints`并拒绝未通过候选；需要扩展的是`constraint-check`的spec/证据判定。不改排序/分数。 |
| 是否需要补充Evidence？ | **是，至少先补LocalSend“无需账号”官方verified evidence（当前0条）**；其余三项目前有证据但需scope锚点/人工复核；VSCode的agent句不能作人类协作证据。 |
| 必要 vs 暂缓？ | **必要**：4 canonical+Prompt边界+受控evidence锚点+LocalSend账号证据+相应测试（证据前置）。**暂缓**：全量I-03 taxonomy/大词表、规则引擎、自动网络证据抓取、模型切换/路由、DB schema迁移、UI大改。 |
| 最小可行修订？ | 6.2-6.5的窄方案：单一vocab/spec registry加4项、Prompt规则4加边界+例子、4项证据ID锚点、补账号Evidence；不改Matcher排序、不改模型、无需迁移；CT-01..12验收。 |

**本轮没有实施上述任何修改，没有调用新模型，也没有修改Prompt/Evidence/DB；等待 Human 审阅并决定是否授权实施。**

---

## 12. 只读保护核验

- 调查前后DB摘要相同：`69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`；tools21/evidence68/candidate_events41/pending24；`integrity_check=ok`，`foreign_key_check`0。
- Git HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、branch `main`不变；staged 0；调查开始132条路径→仅新增本报告和调查JSON后134条路径（其中4个既有 tracked modified 保持不动）。
- 未改`prompt.mjs`、`constraint-check.mjs`、`matcher.mjs`、`output-validator.mjs`、`match-output-schema.mjs`、任何测试、.env.local、模型/Provider、数据库或业务数据；未实施R2-A2/B/C；无commit/push/reset/clean/切换分支。
- 本轮唯一执行的是只读源码/SQL查询、`pnpm test`当前100/100和临时脚本（/tmp）中的纯函数复现；没有新增依赖，没有真实模型请求。
- 新文件只有：`mvp2/MVP2_2_I03_HARD_CONSTRAINT_ROOT_CAUSE_INVESTIGATION_REPORT.md` 和 `mvp2/acceptance/mvp2_2-i03-hard-constraint-root-cause-investigation.json`。
