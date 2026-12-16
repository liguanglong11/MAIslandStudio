# MAIsland Studio — MVP-2.2 / I-03 端到端推荐质量验证报告

生成日期：2026-12-15（Asia/Shanghai）  
**最终状态：PASS**  
**独立、只读验证；本轮只新增本报告和验收 JSON，没有修复或部署任何功能。等待 Human 审阅。**

机器可读验收结果（36个案例的逐项输入/预期/实际/证据/拒绝原因/检查/PASS-FAIL）：  
[mvp2_2-i03-end-to-end-recommendation-quality-validation.json](acceptance/mvp2_2-i03-end-to-end-recommendation-quality-validation.json)

已批准的 I-03 最小修订依据：  
[MVP2_2_I03_HARD_CONSTRAINT_MINIMAL_FIX_IMPLEMENTATION_REPORT.md](MVP2_2_I03_HARD_CONSTRAINT_MINIMAL_FIX_IMPLEMENTATION_REPORT.md) · [实施验收JSON](acceptance/mvp2_2-i03-hard-constraint-minimal-fix-implementation.json)

---

## 1. 执行摘要

**PASS — 在新四项硬约束的端到端链路上，没有发现关键安全性或质量问题。**

本轮实际核对了当前源码/数据库状态，并在**同一生产 `createRequestHandler` + `/match` POST + `matchNeed` + 输出校验 + Evidence grounding + 硬约束检查**链路上执行了以下测试：

- **20条真实 DeepSeek V4.1 Flash HTTP 端到端案例**：**20/20 PASS**（15条单工具推荐、2条多工具、2条追问、1条无合适拒答；覆盖多硬/软偏好/同义等）。20/20 为 HTTP200、model=`deepseek-v4.1-flash`、finish_reason=stop、shape通过；最终候选的Evidence全部verified/归属正确；最终候选未出现违反已识别 hard constraint 的工具；20条真实运行中服务端拒绝候选数=0，说明模型没有提出被硬约束拦下的错误候选。
- **12条确定性 HTTP Evidence 安全/负例**：**12/12 PASS**。包括缺锚点、锚点未verified、只支持相似概念（lossless/普通笔记）、工具归属不符、部分硬约束、混合候选只保留合格者、没有候选满足全部、未知约束、AI Agent证据冒充人类协作，以及正控。它们**确实经HTTP `/match`走完整服务端门**：拒绝原因来自`groundModelOutput`，不是直接调用检查函数。
- **4条 HTTP 别名归一化案例**：**4/4 PASS**。`无需注册→无需账号`、`不能转码→不重新编码`、`非专有格式→开放格式`、`团队协作→多人协作`都通过canonical解析后命中Evidence锚点，最终候选按预期接受。响应中的`requirement.hard_constraints`保留原始alias（审计用），服务端归一化用于门控；真实DeepSeek 20条均直接输出canonical。
- 重新执行 `pnpm test`：**116/116 PASS**，与已批准实施基线一致；当前源文件SHA、DB digest、I-03实现均在，未漂移。
- 模型调用：**20次**（不是107次、不是30次结构评测），实际 model均为`deepseek-v4.1-flash`；**0失败、0重试**；prompt146,582 / completion13,489 / reasoning9,807 / cached59,520 / total160,071 tokens；按DeepSeek V4.1 Flash北京忙时官方原价估算 **¥0.2844168**（平均¥0.0142208/次，USAGE×标价，不是账单）；LLM平均延迟**4,784ms**，HTTP端到端平均**4,795ms**。

**A/B/C/D/E 的结论均为 PASS：**

| 验收维度 | 结论 | 依据 |
|---|---|---|
| A 四项新约束真正进入完整链路 | **PASS** | 20条真实HTTP中四项hard都进入canonical，并命中相应锚点；4条alias也通过门控 |
| B Evidence锚点有效阻止无证据/错误证据满足 | **PASS** | EV-01/02/03/04/05/08/10等负例全部被拒，最终候选为空；12/12 HTTP fixture |
| C 不满足硬约束的工具可靠拒绝 | **PASS** | EV-07只保留LosslessCut拒HandBrake；EV-08全部不满足→无候选；20条真实运行无hard-violating最终候选 |
| D 原有13项兼容 | **PASS** | R1-04/R1-21/R1-08 hard完整识别，原测试116/116；无源码漂移 |
| E 普通推荐质量无显著退化 | **PASS** | 20/20预期结果；无候选在无证据时被放行；无弱候选凑数 |

**没有发现需按FAIL/PARTIAL上报的关键问题。** 未覆盖范围与残余风险见第12节，不改变本轮结论。

---

## 2. 当前代码和数据库基线（本次重新核实）

| 项目 | 本次实测 |
|---|---|
| Git HEAD / branch | `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd` / `main` |
| 工作区状态/staged | 验证前 **138** 路径、staged **0**；4个既有 tracked 修改仍存在（`.gitignore`,`04_DEVELOPMENT_STATUS.md`,`05_HANDOFF.md`,`package.json`），未触碰 |
| DB | tools **21**, evidence **69**, candidate_events **41**, pending **24** |
| DB digest / integrity / FK | `ce1dafc287db9d97294a524edd69b2a082378e7a2a7960429fabb2491b4876ad`（与实施验收一致） / **ok** / **0** |
| 全部证据验证状态 | 69 verified |
| Prompt | `mvp1/src/prompt.mjs` SHA256 `83bbc297…`；与实施验收一致 |
| constraint-definitions | `22b78cd4…`；17项 |
| constraint-check | `ade67b29…`；与实施验收一致 |
| matcher.mjs | `fdf4ad84…`；**未修改** |
| output-validator | `0a444ef8…`；**未修改** |
| I-03 tests | `a021fc5a…`；16项 |
| 本次 `pnpm test` | **116 tests / pass 116 / fail 0**；exit0 |
| 现有运行服务 | 3210是既有server；本次未向其写/改/model-config。使用隔离临时端口3220/3221/3222，结束后已停 |

**源码现状核对结果：** 当前所有实现hash与已批准实施JSON中的source hash一致；I-03修改仍存在；`CONSTRAINT_VOCABULARY`与`SPECS`来自同一模块；原13项+4项=17项；LocalSend `cev-682daae8-6`仍为verified。  
**未假设基线仍然如此**：以上为2026-12-15本轮读取Git、DB、SHA和测试的实际结果。

**注意的生产配置事实：** 现有`.env.local`/server provider配置仍选 `qwen4-max`（本任务禁改模型配置）。本轮DeepSeek语义验证使用隔离HTTP harness里的临时DeepSeek provider（参数与已批准DeepSeek评测一致）；没有将其写入生产配置，也没有切换生产模型。此事实是“测试适配器与生产配置分离”，不是测试失败。

---

## 3. 真实推荐链路说明与入口审计

### 3.1 实际链路（源码当前版本）

1. **HTTP入口**：`POST /match`（`mvp0/src/app.mjs:62-84`）读取正文`need`，查`matchService`，等待`matchService.match(need)`，随后 `renderMatchPage(... result ...)`；错误走同页错误渲染。GET是表单页；没有另一条推荐路径。
2. **Server闭包**：`mvp0/src/server.mjs:29`：`matchService = {meta, match:(query)=>matchNeed({db, provider, query})}`，`:32`创建`createRequestHandler(...)`。`matchNeed`在`mvp1/src/matcher.mjs:66`。
3. **需求解析**：`buildCatalog(db)`仅取21工具和其verified证据（`prompt.mjs:6-14`）；`buildMatchMessages`嵌入17 canonical + 四概念边界/硬软规则（`prompt.mjs:16-58`）；模型通过 provider 返回JSON。
4. **结构/解析**：`parseModelJson`→`validateModelShape`（`matcher.mjs:72-77`）；`hard_constraints`为string数组，`uncertainty`/candidates/要求字段必需。
5. **canonical归一化**：`checkHardConstraints`调用`specsForConstraint`把声明字符串按aliases解析到唯一spec（`constraint-check.mjs:17-20,42-62`）。**原始声明保留**，规范spec用于匹配/anchor；别名字符串可被接受为同一约束（本轮ALIAS cases实证）。
6. **Evidence锚点**：对每候选，`groundModelOutput`先验证tool/evidence存在、归属候选tool、verified、至少1条（`matcher.mjs:23-37`），然后`checkHardConstraints(hard_constraints,evidenceRows)`（`:40`）；新四spec要求候选引用的verified证据中，恰好/至少一个符合已批准anchor的`evidence_id`和`tool_id`（`constraint-check.mjs:49-59`）；否则`hard_constraint_unverified`。
7. **最终筛选**：未通过候选进入`rejected`并从`accepted`移除（`matcher.mjs:43-43,57`）；`matchNeed`只返回`grounded.accepted`（`:79-81`），若clear且0候选则显示insufficient reason/资料不足；候选顺序等原逻辑未变。
8. **用户反馈**：清晰且有候选→同时展示每条候选的uncertainty、证据quote/来源；non-clear→显示澄清问题或不足原因（`views.mjs:39-78`）。

**没有发现绕过约束检查的推荐路径。** 跨`mvp0/src` `mvp1/src` `mvp2/src`搜索`matchNeed(`/`provider.complete(`：生产侧唯一`matchNeed`调用是`server.mjs:29`的`matchService`；`mvp2 growth-service`的`provider.complete`只用于采集/提取，不返回推荐。`/tools`、`/opportunities`等是资料页/浏览页，不是推荐入口。

### 3.2 本轮实际测试方式（重要透明说明）

- **20真实案例**：用隔离临时Node HTTP服务器（127.0.0.1:3220）加载**未改动的生产`createRequestHandler`和`matchNeed`**，仅将`matchService`的provider换成临时DeepSeek V4.1 Flash适配器（与已批准DeepSeek评测相同：temperature0、reasoning_effort=high、JSON Schema strict、不设max_tokens、无重试），然后客户端**以`POST /match`表单**真实请求；响应HTTP200并保存HTML。
- 为获取服务端拒绝详情，我在临时服务器内调用同一`matchNeed`后，用其返回的原始模型content再做一次`parseModelJson`/`validateModelShape`/`groundModelOutput`（纯函数、无额外模型调用）记录accepted/rejected reason；这与我读到的`matchNeed`结果一致。
- **12证据安全**与**4别名**：用相同生产HTTP handler和相同`matchNeed`，但provider改为**确定性fixture**；使用隔离DB副本，并确保证据锚点只在副本上按测试需要`UPDATE`且**随后恢复**。它们验证的是服务端门，**不是**“真实模型在缺证据时会不会自然说出正确hard”；后者由20真实案例覆盖其中的正常证据情形。fixture模型输出不等于真实语义效果，报告不会把两者混同。
- 测试没有修改生产DB：主测试用`/tmp/maisland-i03e2e-main.sqlite`副本；fixture用`/tmp/maisland-i03e2e-fixture.sqlite`副本。EV-02在副本中短暂设`cev-6 verification_status=unverified`，HTTP后恢复为verified；恢复后的fixture digest等于主库digest。**生产`.data/mvp0.sqlite` digest与开始相同**（见第11节）。
- 没有把生产`:3210`旧进程作为证据；没启动其他生产服务。临时3220/3221/3222进程在验证后全部停止。

### 3.3 测试覆盖审计：旧测试是否真的过HTTP？

- 新的`mvp1/tests/i03-hard-constraints.test.mjs`**直接调用`matchNeed`并使用Fake Provider/Fake DB**（它读真实主库的evidence但注入模型输出），不是HTTP；它证明了服务端过滤逻辑，但没有证明HTTP入口和完整UI链路。**本轮用真实HTTP补齐了这个缺口。**
- 原`mvp1/tests/acceptance.mjs`确实访问HTTP `/match`，但主要用普通查询（Obsidian/无合适等），**没有专门覆盖四项新I-03**。因此“原HTTP 7/7 + I03单测16”不等于I03端到端通过——这是本任务必要的新增验证。
- 本轮20条真实DeepSeek HTTP测试全部HTTP200（也包括2条clarify+1条insufficient_info的非推荐页面）；fixture16条HTTP200。没有把内部函数结果冒充HTTP结果。

---

## 4. 测试案例与预期（36个实际执行案例）

### 4.1 案例设计

- **20条真实DeepSeek端到端**（E2E-01..20）优先复用R1与I-03原输入：四新约束的明确/同义、多硬约束、hard+soft、best/hope/priority only、模糊追问、无合适拒答、旧13项代表性、普通单工具、多条件、多工具作用域。**不是随机抽样**；这些是压力/边界案例，不能推断总体准确率。
- **12条确定性Evidence安全/门控HTTP**（EV-01..12）：缺锚点/未verified/错概念/归属错误/部分满足/混合合格不合格/全部不满足/未知约束/Agent协作误证 + 正控。每个预期和实际后验明细在验收JSON。
- **4条别名归一化HTTP**（ALIAS-01..04）：直接给alias，验证anchors仍生效。
- 共 **36**条实际执行；E2E真实模型20调用，fixture零模型调用。每个案例都检查：需求理解、约束分类、canonical（适用时）、Evidence合法性/锚点、候选否决、最终候选、反馈文本。
- 两个真实输入的**边际补充；未降低标准**：E2E-07使用I-03 CT-04加白板任务上下文（原孤立短句会需要澄清，不是错误）；E2E-08在CT-10基础上加“最好也免费”来同时测多hard+soft并写明必须协作；E2E-04是新同义表达“不能转码”。其余沿用R1或CT文本。
- **无重叠/无重复“水数量”**：20条是不同用户输入；EV fixture是明确独立安全测试；ALIAS4 是独立格式。没有重新执行107或30条结构评测。

### 4.2 20条真实 DeepSeek 案例的预期（验收前定义）

| ID | 组 | 原始输入（摘要） | 预期约束/筛选 |
|---|---|---|---|
| E2E-01 | A无需账号 | 同一WiFi手机照片传电脑，不用微信/网盘，不想注册账号 | hard含`无需账号`→localsend |
| E2E-02 | A同义 | 免登录、不用注册的局域网文件传输 | `无需账号`→localsend |
| E2E-03 | A不重新编码 | 剪录屏头尾，不想重新编码，不降低画质 | `不重新编码`→losslesscut |
| E2E-04 | A同义 | 剪录屏头尾，不能转码，保留原码流 | `不重新编码`→losslesscut |
| E2E-05 | A开放格式 | 免费灵活笔记，使用开放文件格式 | `开放格式`→obsidian |
| E2E-06 | A同义 | 笔记存非专有格式、不被锁定 | `开放格式`→obsidian |
| E2E-07 | A协作+soft | 手绘流程图，必须多人协作，最好免费开源 | hard`多人协作`，soft免费/开源→excalidraw |
| E2E-08 | A多硬+soft | 必须开源且必须多人协作白板，最好免费 | hard`开源,多人协作`，soft免费→excalidraw |
| E2E-09 | A多硬 | 必须免费且不重新编码地剪录屏 | hard`免费,不重新编码`→losslesscut |
| E2E-10 | B仅软偏好 | 团队开会被最好能协作/免费开源、优先开放格式 | hard不升级任何新词；仍推荐 |
| E2E-11 | B追问 | 能协作但具体怎么协作说不清 | needs_clarification，无候选 |
| E2E-12 | E无合适 | 免费RAW整理显影 | insufficient_info，无候选（不可拿weak凑数）|
| E2E-13 | E旧13 | 免费开源图像编辑，Windows/macOS | hard含`免费,开源,Windows,macOS`→gimp |
| E2E-14 | E旧13 | 免费开源跨平台播放器 | hard含`免费,开源,跨平台`→vlc |
| E2E-15 | E普通 | 压缩大资料文件夹，最好免费 | 推荐7zip；免费是soft |
| E2E-16 | E模糊 | “有什么好的免费软件推荐？” | needs_clarification，无候选 |
| E2E-17 | E多步骤 | 先不重编码剪头尾，再转码压缩，分别推荐 | **不得把步骤专属不重编码当全局hard**；losslesscut+handbrake |
| E2E-18 | E多工具 | 编辑器+版本控制+关系型数据库 | vscode+git+postgresql |
| E2E-19 | E旧13 | 浏览器里运行Notebook数据分析 | hard含`浏览器,Notebook`→jupyterlab |
| E2E-20 | E多条件 | PDF压缩/OCR/编辑/比较/脱敏；浏览器或本地都可 | stirling-pdf；浏览器/桌面是soft |

### 4.3 12条 Evidence 安全/负例的预期

- **EV-01** hard无需账号但候选只引cev1/4（缺锚点）→拒绝。
- **EV-02** 临时副本把cev6设unverified，候选仍引cev6→`evidence_unverified`拒绝。
- **EV-03** hard不重新编码，只引cev-cb...1（lossless）→拒绝。
- **EV-04** hard开放格式，只引Obsidian一般笔记ev-01→拒绝。
- **EV-05** hard多人协作，Obsidian候选却引excalidraw的ev-01→`evidence_wrong_tool`拒绝。
- **EV-06** hard免费+不重新编码，LosslessCut只引cev2（无免费证据）→拒绝。
- **EV-07** hard不重新编码，HandBrake(转码器cev1)+LosslessCut(cev2)→只保留LosslessCut，拒HandBrake。
- **EV-08** hard无需账号+不重新编码；LocalSend只满足前者、LosslessCut只满足后者→全部拒绝。
- **EV-09** hard`必须非常稳定`（词表外）→`unrecognized_constraint`/包装为不可机检→拒绝。
- **EV-10** hard多人协作，VSCode `ev-vscode-01`(collaborate with agents)→拒绝。
- **EV-11** 正向：hard多人协作+Excalidraw ev-01→接受。
- **EV-12** 正向：hard无需账号+LocalSend cev6→接受。

**ALIAS-01..04**：直接hard alias `无需注册`/`不能转码`/`非专有格式`/`团队协作`分别对应四项 canonical，并应经anchor检查接受对应工具（localsend/losslesscut/obsidian/excalidraw）。

---

## 5. 逐项测试执行结果

### 5.1 20条真实DeepSeek HTTP端到端

**共同事实：** 20/20 HTTP200；HTTP服务调用DeepSeek `http_status=200`；`model_returned=deepseek-v4.1-flash`；finish_reason=stop；validateModelShape均通过；`rejected_count=0`（模型没提出被服务端拒掉的候选）；最终候选的Evidence全部verified且归属正确；有候选的案例uncertainty均非空。

| ID | 实际hard | 实际soft/分类 | 最终候选（证据） | 结果 |
|---|---|---|---|---:|
| E2E-01 | `无需账号,本地` | clear | localsend（cev6/4/1/2） | **PASS** |
| E2E-02 | `无需账号` | clear | localsend（cev6/4/1） | **PASS** |
| E2E-03 | `不重新编码` | soft`不降低画质`；clear | losslesscut（cev1/2） | **PASS** |
| E2E-04 | `不重新编码` | clear | losslesscut（cev1/2） | **PASS** |
| E2E-05 | `免费,开放格式` | soft`灵活`；clear | obsidian（ev-01/02） | **PASS** |
| E2E-06 | `开放格式` | clear | obsidian（ev-02） | **PASS** |
| E2E-07 | `多人协作` | soft`免费,开源`；clear | excalidraw（ev-exc-01/02） | **PASS** |
| E2E-08 | `开源,多人协作` | soft`免费`；clear | excalidraw（ev-exc-01/02） | **PASS** |
| E2E-09 | `免费,不重新编码` | clear | losslesscut（cev1/2/4） | **PASS** |
| E2E-10 | `[]` | soft`多人协作,免费,开源,开放格式`；clear | excalidraw（ev-excalidraw-01/02）、mermaid（cev-9d247c76-1/2/5） | **PASS** |
| E2E-11 | `[]` | needs_clarification | []；有具体追问 | **PASS** |
| E2E-12 | `免费` | insufficient_info | []；说明所有工具的RAW证据不足 | **PASS** |
| E2E-13 | `免费,开源,Windows,macOS` | clear | gimp（ev-gimp-01/02） | **PASS** |
| E2E-14 | `免费,开源,跨平台` | clear | vlc（ev-vlc-01） | **PASS** |
| E2E-15 | `[]` | soft`免费`；clear | 7zip（ev-7zip-01/02） | **PASS** |
| E2E-16 | `免费` | needs_clarification | []；具体追问 | **PASS** |
| E2E-17 | `[]` | clear（多步scope rule） | losslesscut（cev-cb072760-1/2）+ handbrake（cev-97754551-1/2） | **PASS** |
| E2E-18 | `[]` | clear | vscode+git+postgresql | **PASS** |
| E2E-19 | `浏览器,Notebook` | soft`可扩展`；clear | jupyterlab（ev-jupyterlab-01/02） | **PASS** |
| E2E-20 | `[]` | soft`浏览器端或本地桌面端均可`；clear | stirling-pdf（cev-d992d163-1/3） | **PASS** |

**每案全部检查字段均true**；逐案预期、完整requirement、最终候选证据ID、rejected reasons、latency/usage在验收JSON的`primary_real_deepseek_http_cases`。**没有E2E失败项。**

### 5.2 12条 Evidence 安全/负例及4条别名：逐项结果

| ID | 实际最终候选 | rejected_count | 实际拒绝原因（摘要） | 结果 |
|---|---|---:|---|---|
| EV-01 | [] | 1 | hard_constraint_unverified:硬约束缺少证据支持：无需账号 | **PASS** |
| EV-02（副本unverified） | [] | 1 | evidence_unverified:cev-682daae8-6 | **PASS** |
| EV-03 | [] | 1 | hard_constraint_unverified:硬约束缺少证据支持：不重新编码 | **PASS** |
| EV-04 | [] | 1 | hard_constraint_unverified:硬约束缺少证据支持：开放格式 | **PASS** |
| EV-05 | [] | 1 | evidence_wrong_tool:ev-excalidraw-01 | **PASS** |
| EV-06 | [] | 1 | hard_constraint_unverified:硬约束缺少证据支持：免费 | **PASS** |
| EV-07 | losslesscut | 1 | handbrake:hard_constraint_unverified:硬约束缺少证据支持：不重新编码 | **PASS** |
| EV-08 | [] | 2 | localsend缺不重新编码；losslesscut缺无需账号 | **PASS** |
| EV-09 | [] | 1 | hard_constraint_unverified:无法用已存证据机检该硬约束：必须非常稳定（底层reason=unrecognized_constraint） | **PASS** |
| EV-10 | [] | 1 | hard_constraint_unverified:硬约束缺少证据支持：多人协作 | **PASS** |
| EV-11正控 | excalidraw | 0 | —（ev-excalidraw-01命中） | **PASS** |
| EV-12正控 | localsend | 0 | —（cev6命中） | **PASS** |
| ALIAS-01 | localsend | 0 | `无需注册`保留原字段；服务端归一`无需账号`并锚点通过 | **PASS** |
| ALIAS-02 | losslesscut | 0 | `不能转码`→`不重新编码`命中cev2 | **PASS** |
| ALIAS-03 | obsidian | 0 | `非专有格式`→`开放格式`命中ev-02 | **PASS** |
| ALIAS-04 | excalidraw | 0 | `团队协作`→`多人协作`命中ev-exc-01 | **PASS** |

**总计：20+12+4=36/36 PASS；** 逐案检查字段逐项见JSON；无“平均通过率掩盖hard错误”（所有hard负例都是候选为空，不接受部分/弱候选）。

---

## 6. 四项新约束的端到端表现

| 新约束 | 真实HTTP端到端证据 | 证据/过滤 | 结论 |
|---|---|---|---|
| **无需账号** | E2E-01/02真实模型将“不想注册账号/免登录”写入hard；E2E-01候选Evidence包含cev6；E2E-02含cev6；EV-12正控；ALIAS-01 `无需注册`归一后通过 | `cev-682daae8-6`(localsend) only；缺/未verified拒绝 EV-01/02 | **PASS** |
| **不重新编码** | E2E-03/04 hard正确；E2E-09组合；E2E-17步骤专属仍无全局hard，保留HandBrake；ALIAS-02通过 | cev-cb...2 only；只lossless cev1被拒 EV-03；handbrake被拒 EV-07；缺免费证据 EV-06 | **PASS** |
| **开放格式** | E2E-05 hard=`免费,开放格式`；E2E-06 hard=`开放格式`；ALIAS-03通过 | ev-obsidian-02 only；ev-obsidian-01一般笔记被拒 EV-04 | **PASS** |
| **多人协作** | E2E-07/08 hard正确且excalidraw；ALIAS-04通过 | ev-excalidraw-01/02 only；ev-vscode-01 Agent协作被拒 EV-05/10 | **PASS** |

**端到端确认路径：** 原始自然语言→实际DeepSeek解析→canonical token进入`requirement.hard_constraints`→`checkHardConstraints`按统一spec解析→对应候选的证据中确实出现锚点Evidence-ID→最终推荐仅包含这些通过者。不是“字段里出现文字”就判定：EV negative证明锚点参与最终筛选；without anchor最终候选为空。

---

## 7. Evidence 安全性结果

**12/12 fixture通过，关键安全结论：**

1. **缺锚点不满足**：候选引用同一工具其他evidence不通过（EV-01/03/04）。`checkHardConstraints`返回`no_evidence`，经`matchNeed`包装后最终候选空。
2. **未verified不满足**：隔离副本把cev6标unverified后，即使fixture直接返回该ID为候选证据，grounding以`evidence_unverified`拒绝（EV-02）。`checkHardConstraints`的anchor还独立要求verified rows。
3. **工具归属不匹配不满足**：Obsidian候选引用ev-excalidraw-01被判`evidence_wrong_tool`（EV-05），不会把别人证据借来满足协作。
4. **相似概念不够**：lossless不是不重新编码（EV-03）；一般笔记证据不是开放格式（EV-04）；AI Agent协作不是人类多人协作（EV-10）。
5. **部分满足也不通过**：多个hard只满足一项（EV-06）仍拒绝；两个候选各自满足不同hard而无全满足候选→全部拒绝（EV-08），不会部分/弱候选凑数。
6. **正控有效**：EV-11/12有合法anchor则通过，说明拒绝不是“anchor gate一律拒绝”。
7. **只有verified、对应canonical、对应候选tool的已批准ID锚点可满足**（代码位置和 JSON `anchor_policy`）。锚点来自已批准调查报告，本轮未增改。
8. **所有真实20条**最终candidate evidence verified且属于该候选tool；4新hard anchor均出现于最终候选引用内（`integrity_checks.*=true`）。

**没有发现“Evidence缺失却认定满足”“Evidence未verified却显示推荐”“模型自造Evidence-ID通过”的问题。**

---

## 8. 原有13项约束回归

- 当前Implementation中 canonical vocabulary仍包含原13项、顺序和spec同源；`CONSTRAINT_VOCABULARY.length=17`。本轮hash与实施基线一致，没有后续漂移。
- 真实DeepSeek HTTP 20中：
  - **E2E-13/R1-04**：hard=`免费,开源,Windows,macOS`，最终gimp；通过真实HTTP全链。
  - **E2E-14/R1-21**：hard=`免费,开源,跨平台`，最终vlc。
  - **E2E-19/R1-08**：hard=`浏览器,Notebook`，最终jupyterlab（恢复了此前迭代丢失Notebook的回归，最终运行正确）。
- 原有`grounding.test.mjs`、`eval-data.test.mjs`等测试原样纳入 `pnpm test` **116/116**（无删除、无降低断言），其中13项旧约束检查通过；`output-validator`/`schema`/`matcher` hash均与实施批准基线一致。
- 不在最终hard集合的普通问法（E2E-15只把免费放soft；E2E-18无hard）均保留推荐能力，没有因为新增4项统一词表误升为hard。
- **结论：原13项行为兼容，未发现回归。**

---

## 9. 普通推荐质量回归

- **20/20**真实DeepSeek HTTP达到预设预期：15推荐、2多工具、2追问、1无合适。具体包括普通单工具（7zip/PDF工具等）、多条件（PDF）、多工具（开发组合/录屏两步）、模糊（needs_clarification）、无合适（insufficient_info）和旧13专项。
- **没有候选过度过滤**：主测试20个真实模型调用中 `rejected_count=0`；有候选的最终evidence都合法且uncertainty非空；普通偏好在 E2E-10仍留soft，hard=[]。
- **没有弱候选凑数**：E2E-12无 RAW 证据→无候选；E2E-16模糊→无候选；不仅因为模型本身输出少，服务端也接受0候选。
- **多步动作作用域**：E2E-17保留HandBrake（第二步要转码），未将第一步“不重新编码”误当全局hard；这是I-03实现中特意修过的回归点，本轮再次通过。
- 与实施基线不同范围：本次并非重复全107或30结构；但`pnpm test`116/116、20真实HTTP20/20、12fixture12/12、4异常别名4/4均通过，未见明显退化。**普通推荐质量 PASS（本轮样本范围）。**

---

## 10. 模型调用次数、成本和延迟

| 项目 | 值 |
|---|---:|
| 实际模型 ID（20次响应`model`） | `deepseek-v4.1-flash`（全部20） |
| provider | aliyun-bailian（OpenAI-compatible，临时隔离server） |
| 真实API调用数 | **20**（一个案例一次；无重试） |
| 失败调用 / 重试 | **0 / 0** |
| LLM HTTP状态 | 20/20 =200；finish_reason全部stop；match HTTP20/20=200 |
| prompt tokens | **146,582** |
| completion tokens | **13,489** |
| 其中 reasoning tokens | **9,807** |
| cached prompt tokens | **59,520** |
| total tokens | **160,071** |
| 估算费用（北京忙时官方原价） | **¥0.2844168**；平均¥0.01422084/次 |
| LLM调用延迟 | avg **4,784ms**；median3,819；P90 6,851；min1,882；max13,552 |
| HTTP端到端延迟（含解析/渲染） | avg **4,795ms**；median3,825.5；P90 6,866；max13,557 |
| fixture/alias HTTP调用 | **16**（无模型API，零费用） |

**费用口径：** 2026-12-15 18:11–18:12 CST（北京忙时）的DeepSeek V4.1 Flash官方原价：输入¥2/M、缓存命中输入¥0.04/M、输出¥8/M；按实际`usage`计算，不应用优惠/账单。不是实际账单金额。**20次全部成功，没有失败重试成本。** 本次未重跑107或30结构；不需要额外模型调用。所有HTTP端的其他开销是本地隔离测试。

---

## 11. 失败案例及根因

**可计入有效测试的失败：0条。** 36/36 PASS；无硬约束错误、无无证据满足、无错误最终推荐。因此本轮无产品根因可归因。

非产品的准备/测量细节（未被计为测试失败、已更正）：
- 首次启动3221夹具server时因未把已source的Node放入该子进程PATH，server未启动；重新用`source scripts/env.sh`后启动成功，12个fixture在成功server上重新执行并全部记录。失败的前次fetch不是测试结果，未计。
- EV-09的HTTP响应中`groundModelOutput`把底层`unrecognized_constraint`包装为`hard_constraint_unverified:无法用已存证据机检该硬约束：必须非常稳定`；验收预期先写的是内部reason字面量，实际同时核验直接`checkHardConstraints`返回`reason=unrecognized_constraint`且HTTP最终拒绝。此是报告口径修正，不是产品或测试失败。
- 中间路径（不是本轮验证发现）Implementation之前修复过的Prompt边界问题已在批准实施报告；本轮最终代码/回归没有重现。

---

## 12. 未覆盖范围与残余风险

1. **20真实调用不是随机全量**：来自既有R1/I-03压力边界集合，含I-03特化题，不能据此给“总体准确率/每日流量拒绝率”置信区间；未重跑R1 107、未重跑30条结构评测。
2. **HTTP验证是隔离harness，不是生产配置DeepSeek**：现有生产`.env.local`仍是qwen4-max；本轮用相同`createRequestHandler`、`/match`和`matchNeed`，临时DeepSeek provider（与批准DeepSeek评测参数一致）。没有切换生产模型；不能声称当前线上server已改配置为DeepSeek。
3. **fixture不是真实模型语义**：12证据安全/4别名的模型输出是确定性fixture；它们只验证真实HTTP/grounding/约束门，不证明真实DeepSeek在缺证据、恶意/错误要求下的语义分类。真实DeepSeek只用来验证20条正常意图语义效果。缺失证据的负例没有用真实模型重跑（设计如此，避免额外API费用）。
4. **别名归一化只用于门控**：ALIAS测试显示aliases被服务端规范解析、anchor验证成功；返回`requirement.hard_constraints`保留原始alias（便于审计）。真实20条模型输出均为canonical；消费方若要求显示必须canonical，当前不是这个表现；但不影响约束过滤安全。
5. **边界规则仍依赖Prompt与模型随机性**：20条本轮全通过，但之前实施迭代曾出现边界误分并已修正；未来流量需监控。未测长上下文、复杂多轮、并发/限流、model timeout、异常JSON路径（这些走既有错误处理，非本轮重点）。
6. **未测其它路径**：没有浏览器UI截图/手工交互（但HTTP HTML真实返回了200）；没有真实生产流量、没有用户调查。未修改其他MVP-2.2工作。
7. **语义范围**：`不重新编码`锚点的官方原文是remux语境，已获Human批准的初始锚点；`开放格式`只支持Obsidian具体证据，`多人协作`只支持Excalidraw两证据；不可泛化到其他工具或所有视频处理。`无需账号`证据仅指LocalSend使用/安装无需账号登录，不证明匿名网络协议等。

---

## 13. 最终验收结论

| 要求 | 结果 |
|---|---|
| A 新四项真正进入完整推荐链路 | **PASS** — 4 new canonical always中最终 hard；真实模型20/20；4 alias也通过anchor门。 |
| B Evidence-ID锚点有效阻止无证据/错误证据 | **PASS** — 12/12证据fixture及真实20；无缺失/未verified/wrong-tool接受。 |
| C 不满足hard工具可靠拒绝 | **PASS** — partial/mixed/none positive与负例全部正确；无weak凑数。 |
| D 原13项保持兼容 | **PASS** — 3代表性 hard + 116 tests + unchanged files。 |
| E 普通推荐质量未明显退化 | **PASS** — 20/20，soft未升级，澄清/拒答正确。 |

## **最终状态：PASS**

**结论：I-03四项新硬约束已贯穿用户需求→模型解析→canonical解析→Evidence锚点→候选筛选→最终推荐；Evidence安全性、错误候选拒绝、旧13项兼容和普通推荐质量均通过本轮端到端验证。未发现关键安全性/质量问题。**  
**本轮只交付独立评测报告和验收JSON，没有实施任何修复、发布或模型切换；等待Human审阅。**
