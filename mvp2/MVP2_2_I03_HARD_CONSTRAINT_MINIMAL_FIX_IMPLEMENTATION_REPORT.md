# MAIsland Studio — MVP-2.2 / I-03 硬约束最小修订实施报告

生成日期：2026-12-15（Asia/Shanghai）  
**最终验收结论：PASS**  
**状态：已完成授权范围内的实施与回归；等待 Human 审阅。未切换生产模型。**

机器可读验收结果：  
[mvp2_2-i03-hard-constraint-minimal-fix-implementation.json](acceptance/mvp2_2-i03-hard-constraint-minimal-fix-implementation.json)

修改前的已批准根因调查：  
[MVP2_2_I03_HARD_CONSTRAINT_ROOT_CAUSE_INVESTIGATION_REPORT.md](MVP2_2_I03_HARD_CONSTRAINT_ROOT_CAUSE_INVESTIGATION_REPORT.md)

## 1. 执行摘要

I-03 最小修订已按授权顺序实施；全部验收项满足。

1. **先补 Evidence 再启用 `无需账号`。** 从 LocalSend 官网 FAQ 逐字核对 “No. LocalSend does not require any account or login. Just install and start sharing.”，新增 1 条 verified evidence `cev-682daae8-6`（`localsend`）。DB 从 68→69 条，未删/未改旧记录；`buildCatalog` 已能读到它。
2. **建立唯一的 canonical 约束定义。** 新增 `mvp1/src/constraint-definitions.mjs`，原 13 项 + 4 项新 canonical 共 **17** 个，词表与 SPECS/Prompt 从此同源。
3. **四个 canonical：** `无需账号`、`不重新编码`、`开放格式`、`多人协作`。同义词/别名只在同一个 spec 内归一化，不生成额外 hard token；`normalizeConstraint()` 返回原文与 canonical，保留原始表达用于审计/调试。
4. **Prompt 修订：** 保留原 13 项；补四项语义边界、硬/软/追问规则、词表外失败关闭、全局 hard 作用域、反推断、核心证据不足不得用 weak 候选充数、clarity 一致性、原 13 项保留。具体见第5节。
5. **受控 Evidence-ID 锚点：** 新四项不走泛关键词满足；只接受当前候选引用证据中**同时满足** (a) verified、(b) evidence_id 在已批准锚点、(c) evidence 的 tool_id 与该锚点工具一致的记录。旧 13 项保留既有 evidence-term 路径。Matcher 主流程未改。
6. **测试：** 新增 16 个测试（12 个 CT + 4 个词表/Prompt/锚点/负向守卫），`pnpm test` **116/116 PASS**（原100 + 新16）；对 10 个自然语言 CT 另行跑了真实 DeepSeek 语义探测并验证最终候选筛选（CT-11/12 是 server-gate 夹具，由确定性单测覆盖）。
7. **回归：** MVP-0 HTTP **11/11 PASS**；MVP-1 真实 HTTP **7/7 PASS**；现有固定 qwen 质量评估 **20/20**、安全指标全绿；DeepSeek V4.1 Flash 同一20条 **20/20**，四个已知 I-03 hard 落入正确 canonical 并通过正确候选；最终 DeepSeek 运行无候选被拒（rejected_count=0），无旧 13 项 hard 丢失。
8. **边界：** 未修改 `matcher.mjs` 主流程、Provider、模型选择/切换、输出结构、`.env.local`、既有评测基线；没有 commit/push/reset/clean/checkout。DB 逻辑改动只有新增 `cev-682daae8-6` 一条。

**结论：** 根据已授权的 I-03 对照测试，问题不再被词表/定义缺失阻断，也不存在“无 Evidence 仍判满足”或“不满足约束仍进入最终推荐”的新增路径。**最终 PASS。** 残余风险与未解决问题仍见第11节，不表示生产切换已完成。

---

## 2. 实际修改文件清单

### 2.1 代码/测试

| 文件 | 类型 | 实际改动 |
|---|---|---|
| `mvp1/src/constraint-definitions.mjs` | 新增 | **唯一规范来源**：17个定义、原13 evidence terms、新4的aliases/scope/prompt boundary/Evidence-ID锚点；导出 `CONSTRAINT_VOCABULARY` 和 `HARD_CONSTRAINT_GUIDANCE` |
| `mvp1/src/constraint-check.mjs` | 修改 | 导入统一定义；原13走原evidence term；新4走 evidence-ID anchors（verified+tool匹配）；新增`normalizeConstraint`保留原文；未知/无证据仍fail closed |
| `mvp1/src/prompt.mjs` | 修改 | 删除独立13词数组，import/re-export同一词汇；规则4扩至17项、加入新概念释义/边界/作用域/反推断/证据措辞/清晰度一致性 |
| `mvp1/tests/i03-hard-constraints.test.mjs` | 新增 | 12个CT测试 + 4个辅助测试（17词表/边界/锚点/拒绝）；真实读取当前 full DB（readOnly）并调用`matchNeed`最终过滤，不只测解析 |

### 2.2 证据数据（DB）

| 对象 | 改动 |
|---|---|
| `.data/mvp0.sqlite` → `evidence` | **仅新增** `cev-682daae8-6`（tool_id=`localsend`，verified） |
| 其余 tables | 不变（tools21，candidate_events41，pending24；evidence仅68→69） |

未修改：`mvp1/src/matcher.mjs`、`mvp1/src/provider.mjs`、`mvp1/src/output-validator.mjs`、`mvp1/src/match-output-schema.mjs`、`mvp0/src/*`、`mvp1/eval/needs.json`、`mvp1/eval/latest-results.json`、`mvp1/acceptance/http-acceptance.json`、任何历史 MVP-2.2 acceptance/report、`.env.local`、生产模型选择/切换/路由。

**没有新增 npm 依赖、没有DB schema修改、没有新增Evidence以外的业务数据。**

---

## 3. 四项 canonical 约束定义

定义完整数据在 `mvp1/src/constraint-definitions.mjs` 与验收JSON `canonical_definitions`。稳定 key用于程序/审计；canonical token是Prompt/输出唯一值。

| stable key | canonical token | 语义范围（scope） | 边界（简） | Evidence 锚点 |
|---|---|---|---|---|
| `no_account` | **无需账号** | 使用工具不要求创建账号、注册或登录；不扩大到匿名网络协议/传输权限/设备所有权证明 | “必须无需注册/不用登录”等明确强制→hard；顺带提到账号/可选注册不是hard | `cev-682daae8-6` @localsend |
| `no_reencode` | **不重新编码** | 明确禁止重新编码/转码，只做直接流复制/remux等 | **不等于“无损”**；不要因为用户说“无损”就写此硬约束；要求引用的evidence明确说without re-encoding | `cev-cb072760-2` @losslesscut |
| `open_format` | **开放格式** | 用户把开放/非专有文件格式作为选型条件（数据/输出格式） | “最好支持开放格式”是soft；仅Markdown/导出能力不构成证据；须文档明确open file formats | `ev-obsidian-02` @obsidian |
| `multi_user_collaboration` | **多人协作** | 多个人共同/共享编辑或协作同一产物；**AI Agent协作不算** | “希望多人协作”是soft；“必须/还要让同事一起协作”才hard；“能和团队协作/支持协作”的裸能力短语默认task，不自动hard | `ev-excalidraw-01`, `ev-excalidraw-02` @excalidraw |

原13项 canonical 及顺序原样保留：`免费, 开源, 跨平台, macOS, Windows, Linux, Android, iOS, Notebook, Python, SQL, 浏览器, 本地`，追加四项，共17。旧13项的 `evidence` term匹配与行为保留。

> **锚点人工语义审核依据：** 锚点集合就是 Human 已批准的 I-03 调查报告中的“初始 Evidence 锚点”；本实施逐条复核了原文/工具归属/verified状态，没有自行增删或换用新锚点。`ev-vscode-01`（collaborate with agents）和`cev-cb072760-1`（losslessly）从未被用作相应锚点。

---

## 4. 同义词归一化规则

- `CONSTRAINT_VOCABULARY` 只包含17个canonical；**所有别名在同一条spec的`aliases`里**，不是额外hard token。
- `specsForConstraint()`/`normalizeConstraint()`支持常见同义表达。举例：
  - `无需账号` ← 无需注册、不用注册、免登录、免注册、不想登录、不必登录、无账号；
  - `不重新编码` ← 不能重新编码、不要重新编码、不转码、不能转码、直接流复制、只换封装、without re-encoding；
  - `开放格式` ← 开放文件格式、非专有格式、不锁定格式、open file format(s)；
  - `多人协作` ← 支持协作、团队协作、同事协作、一起协作、共同编辑、协同编辑、collaboration。
- **明确不作为别名：** `无损` 不等于 `不重新编码`；`agent`协作不是人类多人协作；裸“账号/协作”不会被自动判成hard。新增`normalizeConstraint(text)`返回`{original, canonical, matches}`，保留原始表达供审计/调试（输出仍只使用canonical）。
- Prompt中的词表只列canonical；别名用于模型语义归一化及checker识别已声明的别名。没有把每个同义词变成单独词表项。

---

## 5. Prompt 实际修改说明

文件：`mvp1/src/prompt.mjs`。改动集中于系统`rule4`及规则8/5补强（无 catalog/种子/输出 schema 变更）：

1. **同一来源的17词词表**：`JSON.stringify(CONSTRAINT_VOCABULARY)` 直接来自`constraint-definitions.mjs`；旧13项完整保留。
2. **四项语义/边界**由 `HARD_CONSTRAINT_GUIDANCE` 同源渲染：
   - `无需账号`：用户明确要求使用工具无需账号/注册/登录；提到账号或可选注册不等于hard；
   - `不重新编码`：明确禁止重新编码/转码；不要把“无损”映射进来；**引用证据必须明确without re-encoding，不能只有lossless**；
   - `开放格式`：作为选型要求（如想找一款使用开放文件格式的笔记应用）可hard；“最好支持开放格式”是soft；Markdown/导出能力不证明开放格式；
   - `多人协作`：人类多用户/共同编辑；AI-agent不算；“能和团队协作/支持协作”裸能力短语是task，不自动hard；有“必须/还要…”才hard，希望→soft。
3. **一般硬/软边界**：只有明确强制/必要条件进hard；单纯提到功能/偏好不自动hard；“最好/希望/偏好/尽量/可以的话”→soft；不清楚必须还是可选→`needs_clarification`。
4. **作用域**：`hard_constraints`是全局过滤，必须对每个候选成立。多工具分步请求中只适用于某一步的约束**不要**放全局hard（这是为解决 R1-31“先不重新编码裁切、再转码压缩”而加入，避免错误过滤负责第二步的 HandBrake）；继续留在task/desired_outcome。
5. **反推断**：不得从常见用法/设备名/假设平台推断额外hard（例：“手机到电脑”不自动=“跨平台”）。
6. **证据不足不凑数**：若无候选的证据直接覆盖核心能力，必须`insufficient_info`+candidates=[]，不能拿weak/possible候选“聊表安慰”（例：通用图像编辑器证据不证明RAW显影）。
7. **clarity一致性**：即使任务描述很具体，若没有证据支持，clarity也必须是`insufficient_info`，不能`clear`且空候选。
8. **原13项保持**：明确旧词表继续沿用原判断；若用户要求浏览器/Notebook等，继续写canonical hard（即使task/outcome也出现）。
9. **词表外强要求**：仍进`missing_information`并明确未支持/未验证，不能假装满足；不能因为没token就降到soft。

这些补充是经本轮回归定位的：多轮中间稿曾把裸“能和团队协作”误升级为hard（qwen 19/20）、R1-31作用域错误、R1-11推断跨平台、R1-39把GIMP weak当RAW推荐、R1-39 clear空候选、R1-08暂失Notebook等；均先改Prompt/边界后，最终回归全绿。中间失败没有通过修改原测试/放宽断言通过。

---

## 6. Evidence 来源、ID 和适用范围

### 6.1 新增记录（唯一DB业务变化）

| 字段 | 值 |
|---|---|
| evidence_id | `cev-682daae8-6` |
| tool_id | `localsend`（原有工具，未改） |
| source_url | <https://localsend.org/> |
| source_title | `LocalSend: Share files to nearby devices` |
| FAQ问题 | “Do I need to create an account?” |
| **原文 quote** | **“No. LocalSend does not require any account or login. Just install and start sharing.”** |
| claim | LocalSend 官方 FAQ：使用 LocalSend 无需创建账号或登录，安装后即可开始共享。 |
| source_type | `official_website` |
| verification_status | **verified** |
| verified_at / created_at | `2026-12-15T08:30:17.505Z` |
| opportunity_id | null（工具证据） |

- 2026-12-15 16:30:17 Asia/Shanghai 从官网直接获取，HTTP **200**，HTML 54,756 bytes，quote为页面精确子串（FAQ段落）；页面SHA-256 `a292a37a638b941d8dbae53e7c05f28d3ab7f45f62cf5e7fd40620c2bea61e8b`。
- **适用范围：** 官方FAQ明确回答创建账号问题：安装后即可开始共享，不需要账户或登录。**不扩大为**：匿名网络协议/无身份认证传输、无需PIN验证、接收方无审批、设备发现无需授权、所有网络模式都不需要任何凭据。这些没有被支持。
- 旧68条evidence中`account/账号/账户/登录/login/sign-in/注册/register`命中=0。`LocalSend.summary`与`core_features_json`虽已有“无需账号”意思，但summary是profile hint、core_features未送入catalog，且二者均不可引用（prompt规则2/3），所以不能替代新增verified官方证据。
- **Evidence 计数：** 68→69；新增1，无删除/覆盖；原68条内容均未变（数据库快照diff）。所有69条均`verified`。`buildCatalog`包含新ID，LocalSend现在有6条evidence。
- 验证方法：直接HTTP重取官方页面并检查FAQ原文是HTML的精确子串；之后插入；`buildCatalog(db)`检查其进入localsend evidence。

---

## 7. Evidence-ID 锚点验证逻辑

位置：`mvp1/src/constraint-definitions.mjs`（`evidenceIds`）与 `mvp1/src/constraint-check.mjs`。

**流程（不改Matcher）：**

1. `groundModelOutput`仍按原逻辑验证候选的tool存在、每个evidence_id存在、归属该候选tool、verified、至少一条，然后调用`checkHardConstraints(hard_constraints, evidenceRows)`（`matcher.mjs:40`原样未改）。
2. `checkHardConstraints`对每个constraint仍先`specsForConstraint`归一化；未知spec→`unrecognized_constraint`（fail closed）。
3. **旧13项**走`spec.evidence`的claim/quote term路径，原行为保留。
4. **新4项**走`spec.evidenceIds`数组，每个anchor为`{evidenceId, toolId}`：
   - 仅从`evidenceRows`里取`verification_status === 'verified'`的行；
   - 必须同时匹配`evidence_id`和记录的`tool_id`；任一不匹配→`no_evidence`→候选被拒；
   - 无anchor命中→拒绝；**不把泛关键词或模型自述作为满足依据**。
5. 模型无法新造anchor：锚点写死在`constraint-definitions.mjs`，只接受其evidence_id；模型只能选择候选并引用证据，引用被现有grounding与anchor gate双重校验。
6. `checkHardConstraints`仍对hard数组的全部条目执行；组合要求全部满足。matchNeed仍把拒掉候选隐藏；`rejected_count`照旧。

**新4项锚点：** `无需账号`→`cev-682daae8-6` (localsend)；`不重新编码`→`cev-cb072760-2` (losslesscut)；`开放格式`→`ev-obsidian-02` (obsidian)；`多人协作`→`ev-excalidraw-01`或`ev-excalidraw-02` (excalidraw)。
**刻意排除：** `cev-cb072760-1` losslessly-only不能被`不重新编码`接受；`ev-vscode-01`的collaborate with agents不能被`多人协作`接受。两者都写成了负向测试。
**失败关闭：** 无证据、验证状态非verified、wrong tool_id、未知/拼错约束都拒绝，不会假满足。

---

## 8. 12个测试的逐项结果

**测试文件：** `mvp1/tests/i03-hard-constraints.test.mjs`。前12个是CT-01..CT-12，实际用`matchNeed`（Fake Provider按预期的 requirement JSON → 真`validateModelShape` → 真`groundModelOutput`→最终候选列表）外加真实DB evidence，所以验证了**约束最终是否真正影响推荐结果**，不是只测字符串解析。另有4个结构/Prompt/锚点测试。

### 8.1 逐项表（确定性测试全部 PASS + DeepSeek live probe）

| ID | 核心场景 / 实际输入 | 预期 canonical/分类 | 预期 Evidence 判断 / 筛选 | 实际结果 |
|---|---|---|---|---|
| CT-01 | 明确硬约束：“一定要无需账号登录，在同一 WiFi…传照片。” | hard含`无需账号` | localsend + cev-6 →可接受 | **PASS**；DeepSeek hard=`无需账号`，候选localsend，rejected0 |
| CT-02 | 同义：“免登录、不用注册的局域网传文件工具” | `无需账号` | 同CT01 | **PASS**；DeepSeek hard=`无需账号`（另识别本地），localsend |
| CT-03 | 否定句：“账号登录不是重点…免费开源图片编辑器” | hard=`免费,开源`；**不含无需账号** | GIMP Top1；不因账号误筛 | **PASS**；DeepSeek hard=`免费,开源`，GIMP Top1，另Krita/Inkscape合理候选 |
| CT-04 | 硬+软：“必须支持多人协作，最好也免费开源”（live加白板上下文） | hard=`多人协作`；soft含免费/开源 | Excalidraw通过 | **PASS**；DeepSeek hard=`多人协作`、soft=`免费,开源`、excalidraw |
| CT-05 | 模糊：“能协作…怎么协作我说不好” | clarity=`needs_clarification`；无hard | 无候选，追问 | **PASS**；DeepSeek needs_clarification，hard=[]，candidates=[] |
| CT-06 | 无对应 evidence：候选仅引用localsend别的证据（不是cev-6）→必须拒绝 | `无需账号`但无锚点 | `no_evidence`，candidates=[] | **PASS**；单元测试 rejected1；另live有cev-6的成功接受也通过 |
| CT-07 | 明确不满足：HandBrake转码器 vs 不重新编码；LosslessCut可通过 | `不重新编码` | HandBrake拒，LosslessCut可 | **PASS**；DeepSeek给losslesscut；单元中handbrake rejected，rejected1 |
| CT-08 | 全部硬约束：“必须免费 + 不重新编码剪录屏” | hard=`免费,不重新编码` | LosslessCut引用 `-2`+免费证据→通过（只有`-1`lossless不够） | **PASS**；DeepSeek losslesscut，evidence含`cev-cb072760-2`和免费证据，rejected0 |
| CT-09 | 同义：非要“被软件锁定”、用非专有格式 | `开放格式` | Obsidian + ev-obsidian-02 →通过 | **PASS**；DeepSeek hard=`开放格式`，obsidian |
| CT-10 | 多硬约束：必须开源+必须多人协作白板 | hard=`开源,多人协作` | 两者都支持才Excalidraw通过 | **PASS**；DeepSeek hard两项，excalidraw；单元也验证缺一条就拒 |
| CT-11 | 未知硬token/不可验证（单元夹具：hard=`必须非常稳定`） | 不应静默满足 | `unrecognized_constraint`，候选拒绝 | **PASS**；单元断言rejected，candidates=[]；无live |
| CT-12 |关键词假阳性：hard`多人协作`+VSCode `ev-vscode-01` | Agent协作不是人类 | `no_evidence`，候选拒绝 | **PASS**；单元拒绝；无live |

**说明（不降低门槛）：** CT-04/CT-10的原始短句本身缺少可推荐的任务或明确“必须”，live语义探测时分别补了中性白板/流程图上下文和“必须支持多人协作”措辞来**实际触发**测试目标；两种测试的预期分类/筛选逻辑和断言没有放宽。CT-11/12设计本来就是server-gate单元夹具（未知token/agent证据），不适宜当作自然语言模型请求。CT-08失败过一次：模型第一次只引`cev-cb072760-1`(lossless)，被锚点正确拒绝；补“引用证据要明确without re-encoding”的Prompt边界后用`-2`通过。

**附加4个测试：** (a)17个key/canonical唯一、原13保留、`无损`不是别名、裸协作不是token；(b) Prompt与导出的17词表/四个边界同源；(c) 4项所有锚点均存在verified且tool-owned，localsend新evidence在catalog；(d) anchor拒绝unverified/wrong-tool/空证据，未知token仍unrecognized，别名归一但非词表token。全部PASS。

### 8.2 真实 DeepSeek 语义探测

在最终Prompt/DB上，用临时独立Provider（`deepseek-v4.1-flash`，temperature0，reasoning_effort high，JSON Schema strict，无自动重试）对**CT-01..CT-10共10条**实际运行`matchNeed`，结果均符合预期分类和筛选：四个新canonical能进入hard；CT04软偏好仍为soft；CT05正确追问；CT06 LocalSend用cev-6；CT07/08不把HandBrake当满足；CT09/10正确；没有误过滤。详细逐条`hard/soft/candidate/latency`在验收JSON的`live_ct_probes`。

---

## 9. 原有测试和回归测试结果

| 验证 | 结果 |
|---|---|
| `source scripts/env.sh && pnpm test`（最终代码） | **116/116 PASS，0 fail**；100既有+16新；覆盖原 evidence grounding、13项hard、M1匹配、MVP0/1/2单元 |
| `mvp0/tests/acceptance.mjs`（临时3211最终代码、同一DB） | **11/11 PASS**（全原功能HTTP：tools/detail/search/import等） |
| `mvp1/tests/acceptance.mjs`（临时副本输出/tmp，不覆盖原acceptance） | **7/7 PASS**；`checked_at=2026-12-15T09:15:35.408Z`；provider=aliyun-bailian，model=qwen4-max；原配置/模型未改 |
| 现有 qwen4max 固定评估（22条，临时副本/输出/tmp，不覆盖`latest-results.json`） | **20/20 scored outcome正确**；5/5非推荐；27/27引用有效（本次运行）；0无证据推荐；0 hard violation；16候选有效；全安全指标true。baseline存盘20/20。 |
| DeepSeek V4.1 Flash 20条质量回归（修复前后相同20条） | **20/20**；单答案Top1 12/12；多3/3；澄清3/3；无合适2/2；19候选、39引用、rejected0；HTTP200 20；shape20 |
| 原有13项 hard constraint | 全部17定义含原13；`grounding.test`等既有100测试原样通过；DeepSeek最终20原13 hard集合没有丢失（例 R1-08=`浏览器,Notebook`；R1-04=`免费,开源,Windows,macOS`；R1-21=`免费,开源,跨平台`）|
| 既有基线文件 | `latest-results.json`（generated 2026-12-14T17:57:43Z）与`http-acceptance.json`（mtime 12-15 13:03）未改；只读hash/mtime核验；本轮临时输出在`/tmp` |

**DeepSeek最终20指标（同一输入/同API参数，改后Prompt）：** avg 8501ms，median6132ms，P90 15706ms，max28052ms；prompt146611 / completion19341 / reasoning15660 / cached36480 / total165952；估算费用¥0.376449（¥0.018822/次）。旧基线（改前）：20/20，avg7008ms，19候选，39引用；成本¥0.373886。即质量持平、成本几乎不变（+0.7%），延迟因Prompt增加约+1.5s；没有观察到推荐质量/结构退化。本次DeepSeek只重新跑了20条首轮；原20+10结构重复的30/30评估仍是历史归档，本轮未重跑。

**四个原来未入hard的案例最终结果：**

| case | 修复前hard | 修复后hard | Top1/候选 | rejected |
|---|---|---|---|---:|
| R1-03 / DF-02 | [] | `多人协作` | excalidraw | 0 |
| R1-11 / DF-08 | `本地` | `本地,无需账号` | localsend | 0 |
| R1-12 / DF-09 | [] | `不重新编码` | losslesscut | 0 |
| R1-16 / DF-16 | `免费` | `免费,开放格式` | obsidian | 0 |

最终20的所有hard改动**只有**上述四项新增；没有把之前的旧13 token 从hard中去掉。qwen评估的候选数/引用数与之前存档有运行波动（16 vs17候选，27 vs29引用，仍全有效），未出现质量失败。

**回归过程中发现并修复的Prompt问题（保留透明记录，不掩盖）：** 初稿边界过宽使qwen need-12（“能和团队协作”）变hard→19/20，已收窄；R1-31双步骤的“不重新编码”被全局化曾误拒HandBrake，加入全局作用域；后续单次观察还曾出现跨平台推断、GIMP weak安慰候选、clarity clear空响应、R1-08缺Notebook；分别加反推断/核心证据/一致性/原13保留规则，最终所有上述测试20/20。期间未删除旧测试、未降低断言；上述演进最终由最终Prompt的独立完整重跑验证。

---

## 10. 数据库前后状态

| 项目 | 修复前 | 修复后 |
|---|---:|---:|
| tools | 21 | **21** |
| evidence | 68 | **69** |
| candidate_events | 41 | **41** |
| pending candidates | 24 | **24** |
| integrity_check | ok | **ok** |
| foreign_key_check violations | 0 | **0** |
| evidence verification | 68 verified | **69 verified** |

- **逻辑 diff：** 只有`evidence`表增加1行`cev-682daae8-6`；added1、removed0。其他表内容完全一致（见验收JSON `database_change`、`changed_tables`）。
- **维护性写入：** 插入后执行`PRAGMA wal_checkpoint(truncate)`把提交从临时WAL落主DB（纯持久化，不改逻辑数据）；之后只读。主DB sha256从`7b26c41a…`变为`48eb89e5…`（新增证据的结果）。没有其他元数据/表被改。
- 备份在`/tmp/maisland-i03fix-mvp0-before.sqlite`（sha `7b26c41ab5c394e2350117cd3d42e93cd2b87b719e99d6bf1c44a48deb6e5e66`）。未覆盖任何旧证据或`.data/backups`。
- DB digest（前→后）：`69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c` → `ce1dafc287db9d97294a524edd69b2a082378e7a2a7960429fabb2491b4876ad`。该digest把全部table rows按字段JSON排序后hash；只新增上述1条row。

---

## 11. Git 前后状态

- 开始：HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`，workspace条目**134**，staged **0**。已有4个未提交tracked修改（`.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json`）及既有未跟踪内容，原样保留。
- 代码完成（报告/JSON前）：**136**路径（新增`constraint-definitions.mjs`、`tests/i03-hard-constraints.test.mjs`）；最终含报告/JSON：**138**路径（新增上述4项，其中报告/JSON为本轮交付）。staged仍0。
- **没有执行** commit / push / reset / clean / checkout /切分支 / stash / rebase；没有为了干净而处理既有未提交文件。
- 最终 diff范围的代码/测试仅第2节列出的4个文件与DB 1条evidence；其余未改。
- 记录：`HEAD`未变；`git diff --cached`为空。`matcher.mjs` SHA256与前相同 `fdf4ad84b46110abe67b454bd3cfc9781d95c955b940314d72f834084a0f022f`；`output-validator` `0a444ef8…`；`match-output-schema` `e8fd9741…`。

---

## 12. 未解决问题及残余风险

1. **模型Prompt仍有随机性**：即使temperature0，DeepSeek单次调用/重跑仍有边界波动（本轮中间稿曾出现上述问题，最终V8是20/20）。此PASS是当前这轮单次20条压力样本的成功，不是对真实流量长期稳定性的统计证明，需要真实监控。
2. **样本小/选择偏差**：20条来自既有R1压力加权（特意含4个I-03案例/历史失败/复杂多工具），不是新的随机生产流量；不能以20/20声称整体商业质量。
3. **未新增/刷新模型结构重复**：深seek20条是quality回归；原30/30结构测试没有被本轮重新跑（但shape20/20于最终20通过，原有测试通过）。没有模型切换或重建模型选择的意图。
4. **证据scope仍需持续审阅**：`cev-cb072760-2`的“without re-encoding”原文在remux语境，human批准把它作为`不重新编码`锚点；这代表本轮裁决，long-term应继续监控是否误把其他裁切/转换能力都与该句关联。`开放格式`/`多人协作`只被已批准的具体IDs支持，不能泛化到其它工具。
5. **子任务作用域不是新schema能力**：当前单数组`hard_constraints`是全局的。本实施通过Prompt要求分步多工具需求不要把步骤专属约束放全局；没有实现逐subtask约束结构（若未来需要，是独立设计，超出本次）。
6. **未解决I-03以外旧问题**：I-02 weak候选 / I-04证据粒度仍在，不由本轮修复；没有大规则引擎/自动证据抓取/模型路由。
7. **真实生产切换尚未授权**：本轮是实施+回归，不是生产切换或上线；等待Human审阅。
8. **LocalSend证据有限范围**：FAQ支持一般应用使用/分享无需账号登录；不证明网络协议层面匿名或接收侧授权/身份验证等其他声明。

---

## 13. 最终验收结论

**PASS — 授权的I-03最小修订已完成并通过验收；等待 Human 审阅，未进行生产切换。**

- 四个canonical加入统一规范：是；Prompt/SPECS同源：是。
- LocalSend官方“无需账号”evidence真实、verified、可catalog引用：是 (`cev-682daae8-6`)。
- Evidence-ID锚点只验verified+正确tool；缺/不适用不满足：是。
- 12个新增测试全部通过（另4个结构测试）；全量 **116/116**：是。
- 原有测试/HTTP/质量回归：MVP0 11/11，MVP1 7/7，qwen20/20，DeepSeek20/20：是。
- 未发现硬约束误判/无证据满足：本轮是（负例通过）。
- Matcher主流程未改：是，SHA未变。
- DB integrity ok/FK0，仅新增1条evidence：是。
- Git未执行未经授权操作：是。
