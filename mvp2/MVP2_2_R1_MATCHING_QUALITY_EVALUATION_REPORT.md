# MAIsland Studio — MVP-2.2 / R1 真实用户需求匹配质量专项评估

生成时间：2026-12-15 14:30（Asia/Shanghai，UTC 06:30）  
报告版本：1.0  
性质：**只读评估**。通过现有 `/match` 与当前 `aliyun-bailian / qwen4-max` 运行真实测试；未修改业务代码、Prompt、测试、数据库、工具、Evidence 或候选状态。  
机器可读完整结果：[mvp2_2-r1-matching-quality-evaluation.json](acceptance/mvp2_2-r1-matching-quality-evaluation.json)（包含40条测试集、107次请求的输入/逐字匹配理由/证据/原始HTML、指标与建议）。

## 0. 最终判断

**问：当前 MAIsland 的推荐能力是否已经达到可以向真实用户开放测试的水平？**

**答：未达到可无监督向一般真实用户开放的水平；已达到做小范围、邀约制、有人监控的受控内测的门槛。** 本测试集首轮40个需求中有39个达到预期结果：单答案 Top-1 29/30（96.7%，把一次 HTTP 502 算作失败；只算有HTTP200的有效单答案响应则是29/29），4/4复合需求在Top3覆盖全部指定工具，3/3模糊需求正确追问，3/3无合适工具正确识别，97/97条展示证据合法。

但这还不足以宣称“稳定、可全量开放”：全部107次真实请求中出现了 **2次模型结构不合规导致的 HTTP 502**（1.87%）；首轮30条单答案里有 **4条（13.3%）** 虽 Top-1 正确，却同时展示了自己在 uncertainty 中承认不能满足核心要求的“弱匹配”候选；硬约束校验词表只有13项，不能机检“不重新编码、无账号、协作、Markdown 原生渲染”等真正重要的约束。

**最优先解决的三个问题（若只做三件事）：**

1. **I-01（P0）模型输出结构偶发不合规且无针对性的重试 → 用户直接看到 HTTP 502**：2/107 次；R1-16 同一输入后续3/3都返回正确 Obsidian，说明是间歇性结构问题。
2. **I-02（P1）自相矛盾的弱匹配候选仍出现在Top3**：4/30 条单答案（4/14 条有预设负例的样本）；4个全都是“弱匹配”，uncertainty 自己说“无法满足”；Top-1 仍正确。
3. **I-03（P1）硬约束词表/证据校验覆盖不足**：很多用户明确说出的强制要求（不重新编码、无需账号、协作、开放格式、GitHub 渲染等）不在硬约束词表，模型把它们放进 missing_information，服务器就无从机检；“证据校验100%”不能等同于满足全部用户要求。

> 本次评估没有执行任何修复；以上建议只写入报告。

## 1. 评估范围、当前数据与系统基线

### 1.1 评估前后保护基线

- 路径 `/Users/wang/Downloads/万事岛MAIslandStudio`；分支 `main`；HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`；测试前 Git 120条路径、staged 0。
- 正式库：**21 tools / 68 evidence / 41 candidate_events / 24 pending candidates**；`integrity_check=ok`，`foreign_key_check` 0行；全表摘要 `69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`。
- 全部测试前后摘要相同；没有代码/数据库写入（详见第 9 节）。
- 此前已存在的冻结评测集 `mvp1/eval/needs.json` 有22条（20 scored + 2 human_review_pending），`latest-results.json` 在2026-12-14报告20/20 scored 正确；该集基于旧的14工具语料，未覆盖本轮6个新工具的核心用途。因此本轮另建40条、21工具覆盖的中文测试集；旧集作为历史基线，不替代本轮结果。

### 1.2 当前匹配链路（以代码为准）

1. **用户输入**：`POST /match`，表单字段 `need`；`validateNeed()` 要求 trim 后3–1500字符。
2. **候选集合**：`buildCatalog(db)` 用 `SELECT ... FROM tools ORDER BY id` 读取**全部21个正式工具**，再读取 `evidence` 中 `verification_status='verified' AND tool_id IS NOT NULL` 的证据，按 tool_id 过滤拼入对应工具。没有关键词过滤、语义召回、向量检索或预筛选；每个请求都把完整21工具及当前63条 tool-linked verified evidence 送给模型。**所以“召回失败”不会来自一个检索层，只可能是模型没把正确工具放进候选或输出被丢弃。** 另有5条既有 opportunity-level evidence 无 tool_id，不是工具目录输入；68−63=5就是这个差额。
3. **Prompt**：`buildMatchMessages(query, catalog)` 生成一条 system + 一条 user 消息；system 要求只用提供的工具和证据、最多3个候选、每候选1–4个evidence_ids，并要求先返回 requirement JSON（task/goal/scenario/硬约束/软偏好/缺失信息/clarity/clarifying_question）和 candidates（tool_id/fit_level/evidence_ids/uncertainty）。R5后末句是动态的 “Evaluate all `${catalog.length}` tools in the supplied catalog”（live=21，无旧的14）。
4. **LLM 输出结构**：要求 JSON object，候选必须引用供应目录中的 tool_id 和 evidence_id；模型不能写 URL/quote/额外字段。`parseModelJson` 负责取JSON；`validateModelShape` 校验键集合、类型、最多3候选、唯一tool_id、最多4证据、clarity枚举，以及 clarity≠clear 时不得有候选。违反即 `ModelOutputError`，未做 shape 重试。
5. **服务端 grounding**：`groundModelOutput` 逐个候选检查 tool 是否存在、evidence 是否存在/归属该 tool/为verified/至少一条；再 `checkHardConstraints` 检查每一条已识别的硬约束是否在候选 evidence 的 claim+quote 中被支持。通过者按**模型返回顺序**保留，不通过者丢弃并计入`rejected_count`；reason=被引用evidence的claim拼接；uncertainty来自模型。
6. **排序/评分**：没有服务端数值评分、加权或重排；**最终候选顺序=模型给出的候选顺序**，`candidates[0]`是Top-1。fit_level（强/可能/弱）是模型标签，服务端不据此过滤或排序。
7. **持久化/缓存**：`/match` 路由返回 `Cache-Control: no-store`，不写数据库；数据库没有 match history 表，代码中没有响应缓存。本轮每次HTTP请求记录在评估JSON中，但生产接口不保存历史。
8. **请求参数**（从 `.env.local` 加载配置，不显示密钥）：mode=real，provider=aliyun-bailian，model=qwen4-max；temperature=0；max_tokens=3000；timeout=60000ms；maxAttempts=2；retryDelay=1500ms；response_format=`json_object`；base_url host=`ws-bdswmagis4qvqcwu.cn-beijing.maas.aliyuncs.com`。
9. **重试/超时**：`callLlmChat` 只对 `TIMEOUT / RATE_LIMIT / UPSTREAM / NETWORK` 最多尝试2次，间隔1.5秒；**不对 `INVALID_JSON/INVALID_SHAPE` 重试**。HTTP500/502/504由应用错误处理；本轮2个502都是 `ModelOutputError`，不是网络失败。

**可能造成漏召回或不稳定的环节：**（a）模型本身可能不选正确工具/漏掉或加多余候选（没有检索召回保险）；（b）模型输出 schema 失配（无shape重试）；（c）fit_level / 自述不确定性与“是否能解决核心任务”没有被服务器检查；（d）硬约束词表有限，很多用户要求进不了机检；（e）官方 evidence 稀疏、与查询具体程度不匹配，模型会保守/附大量不确定性；（f）provider 尾部延迟和随机性。

### 1.3 21 个正式工具的目录基线（摘要）

完整 summary、tool_type、category、tags、use_cases、core_features、platforms、license、pricing_note、官方 URL、每条 evidence 的原文都在机器 JSON 的 `tool_catalog_snapshot`。下表是评测时看到的能力范围与证据量（不作新的事实断言）：

| 工具 | 类别 / 类型 | 平台 | evidence | core_features 条数 |
|---|---|---|---:|---:|
| 7-Zip | 系统工具 / 压缩工具 | （未填写） | 2 | 0 |
| Audacity | 媒体工具 / 音频编辑器 | （未填写） | 2 | 0 |
| Excalidraw | 视觉协作 / 协作白板 | （未填写） | 2 | 0 |
| GIMP | 图像设计 / 图像编辑器 | （未填写） | 2 | 0 |
| Git | 开发工具 / 版本控制工具 | （未填写） | 1 | 0 |
| HandBrake | 媒体工具 / 视频转码工具 | Windows、macOS、Linux | 4 | 5 |
| Inkscape | 图像设计 / 矢量图形编辑器 | Linux、macOS、Windows | 5 | 5 |
| JupyterLab | 数据科学 / 交互式计算环境 | （未填写） | 2 | 0 |
| Krita | 图像设计 / 数字绘画软件 | Windows、macOS、Linux | 5 | 6 |
| LibreOffice | 办公效率 / 办公套件 | （未填写） | 2 | 0 |
| LocalSend | 系统工具 / 局域网文件传输工具 | Windows、macOS、Linux、Android、iOS | 5 | 6 |
| LosslessCut | 媒体工具 / 无损音视频剪辑工具 | Windows、macOS、Linux | 5 | 6 |
| Mermaid | 视觉协作 / 文本转图表生成库 | Web | 10 | 6 |
| Mozilla Firefox | 网络浏览 / 网页浏览器 | （未填写） | 1 | 0 |
| OBS Studio | 媒体工具 / 视频录制与直播 | （未填写） | 1 | 0 |
| Obsidian | 知识管理 / 笔记应用 | （未填写） | 2 | 0 |
| PostgreSQL | 数据与后端 / 关系型数据库 | （未填写） | 2 | 0 |
| Python | 开发工具 / 编程语言 | （未填写） | 2 | 0 |
| Stirling PDF | 办公效率 / PDF 编辑与文档自动化工具 | Windows、macOS、Linux、Web | 5 | 6 |
| Visual Studio Code | 开发工具 / 代码编辑器 | （未填写） | 2 | 0 |
| VLC media player | 媒体工具 / 媒体播放器 | （未填写） | 1 | 0 |

可核验的观察：21个工具中 **14个只有≤2条 evidence（Git、Firefox、OBS Studio、VLC各仅1条）**；**14个工具的 core_features 为空**；`buildCatalog` 不直接传 platforms/license/core_features/pricing_note（只传 id/name/summary/tool_type/category/tags/use_cases/evidence）。这些是 I-04 的数据基础，不是模型捏造。

## 2. 测试集设计、冻结数据与标准答案

测试集在跑任何真实 `/match` 之前构造并冻结。标准答案只依据当前21个正式工具的可验证 evidence 与工具实际定位；没有用模型输出反向改标签。40条均不含工具品牌名（R1-13提到平台GitHub，不指定工具）；21个工具各有至少1条直接核心用例（R1-01–R1-21依次对应7zip、audacity、excalidraw、gimp、git、handbrake、inkscape、jupyterlab、krita、libreoffice、localsend、losslesscut、mermaid、firefox、obs-studio、obsidian、postgresql、python、stirling-pdf、vscode、vlc）。

- 预期类型：单答案推荐 **30**、复合/多工具 **4**、应追问 **3**、无合适工具 **3**。
- 难度：易 **15**、中 **21**、难 **4**。
- 主要需求类型：直接功能20、相似工具区分6、复合需求4、模糊3、工具名未知3、间接需求2、中文使用场景1、生活化表达1（同一测试另有附加类型 tags；类型并非互斥）。
- 预设可接受备选只有 R1-02 的 LosslessCut 一个；因此“备选覆盖率”的适用范围很小（见第6节口径）。
- 预设应该拒绝的负例工具：14条单答案测试中预设了 `should_not_recommend`，共涉及4种语境（转码/无损、照片/绘画、矢量/位图、文本图表/白板）；这是判断“是否多推了不适合的工具”的辅助标签，不等于事实错误。
- 21个工具预期覆盖：
  7-Zip: R1-01；Audacity: R1-02；Excalidraw: R1-03, R1-29；GIMP: R1-04, R1-25；Git: R1-05, R1-34；HandBrake: R1-06, R1-24, R1-31；Inkscape: R1-07, R1-27；JupyterLab: R1-08, R1-30；Krita: R1-09, R1-26；LibreOffice: R1-10；LocalSend: R1-11, R1-22；LosslessCut: R1-12, R1-23, R1-31；Mermaid: R1-13, R1-28, R1-32, R1-33；Mozilla Firefox: R1-14；OBS Studio: R1-15；Obsidian: R1-16, R1-33；PostgreSQL: R1-17, R1-34；Python: R1-18；Stirling PDF: R1-19, R1-32；Visual Studio Code: R1-20, R1-34；VLC media player: R1-21

### 2.1 全部 40 条测试数据（输入、预期、备选、负例、类型、难度、是否需追问）

| ID | 需求原文 | 预期主答案 | 可接受备选 | 不应推荐 | 类型 | 难度 | 需要追问 |
|---|---|---|---|---|---|---|---|
| R1-01 | 电脑里几个很大的资料文件夹想压成更小的压缩包，最好免费，有推荐吗？ | 7-Zip | — | — | 直接功能需求 | 易 | 否 |
| R1-02 | 我有一段播客录音，想剪掉开头结尾和几段口误，最好免费；有什么音频工具？ | Audacity | LosslessCut | — | 直接功能需求 | 易 | 否 |
| R1-03 | 开会时想在一块白板上画手绘风格的流程图，还要让同事一起协作，最好开源。 | Excalidraw | — | — | 直接功能需求 | 易 | 否 |
| R1-04 | 想把一张曝光不对的旅行照调亮、裁切、修掉杂物，需要免费开源图像编辑器，Windows 和 macOS 都能用。 | GIMP | — | Krita / Inkscape | 直接功能需求 | 中 | 否 |
| R1-05 | 我想用一个免费开源工具跟踪源代码的每次修改，支持分支和协作，有推荐吗？ | Git | — | — | 直接功能需求 | 易 | 否 |
| R1-06 | 手机拍的课程视频太大，想免费压小并转成更通用的格式，让旧设备也能播放，有推荐吗？ | HandBrake | — | LosslessCut | 直接功能需求 | 中 | 否 |
| R1-07 | 我想做能任意放大也不糊的矢量 Logo，最好用免费开源绘图软件，有推荐吗？ | Inkscape | — | GIMP / Krita | 直接功能需求 | 中 | 否 |
| R1-08 | 想找一个在浏览器里编写、运行 Notebook 做数据分析的环境，最好可扩展。 | JupyterLab | — | — | 直接功能需求 | 易 | 否 |
| R1-09 | 想找一款免费开源的专业数字绘画软件，要有多种笔刷、图层和动画功能。 | Krita | — | GIMP | 直接功能需求 | 易 | 否 |
| R1-10 | 想用一套免费开源的办公软件来写文档、做电子表格和演示文稿。 | LibreOffice | — | — | 直接功能需求 | 易 | 否 |
| R1-11 | 我想在同一 WiFi 下把手机里的照片直接传到电脑，不用微信、不用网盘，也不想注册账号。 | LocalSend | — | — | 中文使用场景 | 中 | 否 |
| R1-12 | 我只想把录屏视频开头和结尾的多余部分剪掉，不想重新编码，也不要降低画质。 | LosslessCut | — | HandBrake | 直接功能需求 | 易 | 否 |
| R1-13 | 想在 GitHub 的 Markdown 文档里用文本定义流程图，并让页面直接渲染。 | Mermaid | — | Excalidraw | 直接功能需求 | 中 | 否 |
| R1-14 | 想找一款独立浏览器，能拦截跟踪器、不出售我的个人数据，最好免费。 | Mozilla Firefox | — | — | 直接功能需求 | 易 | 否 |
| R1-15 | 想找一款免费开源软件来录屏，并把画面直播推流到直播平台。 | OBS Studio | — | — | 直接功能需求 | 易 | 否 |
| R1-16 | 想找一款免费、灵活的笔记应用，使用开放文件格式，让我的个人数据能长期由自己掌控。 | Obsidian | — | — | 直接功能需求 | 易 | 否 |
| R1-17 | 需要一个开源的关系型数据库，能存复杂业务数据并用 SQL 查询。 | PostgreSQL | — | — | 直接功能需求 | 易 | 否 |
| R1-18 | 想学一种通用编程语言，可以快速写脚本、整合系统，最好免费开源。 | Python | — | — | 直接功能需求 | 易 | 否 |
| R1-19 | 想找一款 PDF 工具箱，能压缩和 OCR，还能编辑页面、比较和脱敏；浏览器或本地桌面都可以。 | Stirling PDF | — | — | 直接功能需求 | 中 | 否 |
| R1-20 | 想找一款代码编辑器，能写代码、与团队协作，并能在不同设备继续工作。 | Visual Studio Code | — | — | 直接功能需求 | 易 | 否 |
| R1-21 | 想找一款免费开源、跨平台的播放器，能播大多数视频和音频格式。 | VLC media player | — | — | 直接功能需求 | 易 | 否 |
| R1-22 | 一百张手机照片在手机里，电脑就在旁边。我只想快点传到电脑，不想用数据线，也不想上传网盘或注册账号。 | LocalSend | — | — | 生活化表达 | 中 | 否 |
| R1-23 | 直播录屏开头有十分钟等待画面，我只想剪掉前后这些片段，不想重新编码整段视频。 | LosslessCut | — | HandBrake | 间接需求 | 中 | 否 |
| R1-24 | 录了40分钟网课，文件太大，想压成更小的通用视频格式发到群里，不需要剪内容。 | HandBrake | — | LosslessCut | 间接需求 | 中 | 否 |
| R1-25 | 我拍的照片曝光不对，想调亮、裁掉边角并修修瑕疵，不是要画画。 | GIMP | — | Krita / Inkscape | 相似工具区分 | 中 | 否 |
| R1-26 | 我想从空白画布开始画原创漫画插画，需要很多笔刷、图层和动画功能，不是给照片修图。 | Krita | — | GIMP | 相似工具区分 | 中 | 否 |
| R1-27 | 我想设计放大也不糊的 SVG 矢量 Logo，会画贝塞尔曲线，不是修改像素照片。 | Inkscape | — | GIMP / Krita | 相似工具区分 | 中 | 否 |
| R1-28 | 我们的技术文档要频繁更新时序图，我想用几行文本生成图表并放进 Markdown，不是手动在白板上画。 | Mermaid | — | Excalidraw | 相似工具区分 | 中 | 否 |
| R1-29 | 讨论方案时想在协作白板上随手画架构草图，要有手绘感觉，不是用代码写图表。 | Excalidraw | — | Mermaid | 相似工具区分 | 中 | 否 |
| R1-30 | 我主要想在一个浏览器 Notebook 里写分析代码、边跑边看结果，不是做通用软件开发的编辑器。 | JupyterLab | — | Visual Studio Code | 相似工具区分 | 中 | 否 |
| R1-31 | 我在做录屏教程：先把录屏头尾的废片段无损剪掉，再把整段视频压小发到群里。这两步分别该用什么工具？ | LosslessCut / HandBrake | — | — | 复合需求 | 难 | 否 |
| R1-32 | 我在整理产品说明文档：想用文本生成流程图，还需要把已定稿的 PDF 合并、压缩并做 OCR。请推荐工具组合。 | Mermaid / Stirling PDF | — | — | 复合需求 | 难 | 否 |
| R1-33 | 我想用本地开放格式管理个人笔记，同时需要在 Markdown 文档里用文本画流程图。这两件事分别用什么工具？ | Obsidian / Mermaid | — | — | 复合需求 | 难 | 否 |
| R1-34 | 准备做一个软件开发项目，需要日常写代码的编辑器、版本控制工具和关系型数据库。请推荐一套工具。 | Visual Studio Code / Git / PostgreSQL | — | — | 复合需求 | 难 | 否 |
| R1-35 | 有什么好的免费软件推荐？ | —（应追问） | — | — | 模糊需求 | 中 | 是 |
| R1-36 | 帮我推荐一个工具吧，我也说不清具体要做什么。 | —（应追问） | — | — | 模糊需求 | 中 | 是 |
| R1-37 | 我想整理一下我的资料，有什么适合的软件？ | —（应追问） | — | — | 模糊需求 | 中 | 是 |
| R1-38 | 有没有能自动把会议录音转写成文字并生成待办事项的免费工具？ | —（无合适工具） | — | — | 工具名未知 | 中 | 否 |
| R1-39 | 想找一款能整理和显影 RAW 照片的免费摄影后期软件，有什么推荐？ | —（无合适工具） | — | — | 工具名未知 | 中 | 否 |
| R1-40 | 想把 EPUB 电子书转成 Kindle 格式，并管理自己的电子书书库，有什么工具？ | —（无合适工具） | — | — | 工具名未知 | 中 | 否 |

### 2.2 预期理由与证据依据（全部40条）

- **R1-01**：7-Zip 是高压缩率文件归档工具，且免费开源。（依据：ev-7zip-01、ev-7zip-02）
- **R1-02**：Audacity 是免费音频录制/编辑软件；LosslessCut 的官方证据也明确支持音频无损剪裁，可作为合理备选。（依据：ev-audacity-01、ev-audacity-02、cev-cb072760-1）
- **R1-03**：Excalidraw 是手绘风格协作白板并开源。（依据：ev-excalidraw-01、ev-excalidraw-02）
- **R1-04**：GIMP 是免费开源跨平台图像编辑器；Krita 的当前证据定位数字绘画，Inkscape 是矢量图，不对应修照片。（依据：ev-gimp-01、ev-gimp-02）
- **R1-05**：Git 是免费开源的分布式版本控制系统。（依据：ev-git-01）
- **R1-06**：HandBrake 的证据是免费、多平台、将几乎任何格式转为现代广泛支持的编码；它才是转码压缩工具。（依据：cev-97754551-1、cev-97754551-2、cev-97754551-4）
- **R1-07**：Inkscape 是免费开源矢量图形软件，支持绘图/文字/曲线。（依据：cev-4c39febc-1、cev-4c39febc-2、cev-4c39febc-4）
- **R1-08**：JupyterLab 的证据明确是可扩展的 Notebook 编写/编辑环境且 web-based。（依据：ev-jupyterlab-01、ev-jupyterlab-02）
- **R1-09**：Krita 是免费开源专业绘画程序，证据列多种笔刷、图层与动画工具。（依据：cev-1697b624-1、cev-1697b624-3）
- **R1-10**：LibreOffice 是免费开源办公套件。（依据：ev-libreoffice-01、ev-libreoffice-02）
- **R1-11**：LocalSend 是无账号/本地网络传输工具，证据支持跨平台、离线、加密。（依据：cev-682daae8-1、cev-682daae8-4、cev-682daae8-5）
- **R1-12**：LosslessCut 证据直接说明无损剪切与修剪视频音频，无需重新编码。（依据：cev-cb072760-1、cev-cb072760-2）
- **R1-13**：Mermaid 证据称由类 Markdown 文本渲染多种图表，并支持 GitHub 原生渲染。（依据：cev-9d247c76-1、cev-9d247c76-2、cev-9d247c76-4）
- **R1-14**：Firefox 证据明确：独立浏览器，拦截跟踪器，从不出售个人数据。（依据：ev-firefox-01）
- **R1-15**：OBS Studio 证据说明免费开源视频录制与直播，可向多个平台推流。（依据：ev-obs-studio-01）
- **R1-16**：Obsidian 证据：免费灵活笔记应用、开放文件格式、数据自己掌控。（依据：ev-obsidian-01、ev-obsidian-02）
- **R1-17**：PostgreSQL 是开源对象关系数据库，使用并扩展 SQL，能存复杂工作负载。（依据：ev-postgresql-01、ev-postgresql-02）
- **R1-18**：Python 证据：通用编程语言，快速开发并整合系统，免费开源。（依据：ev-python-01、ev-python-02）
- **R1-19**：Stirling PDF 证据含 100+ 工具：编辑页面、转换、压缩、比较、OCR、脱敏，并支持浏览器和桌面。（依据：cev-d992d163-1、cev-d992d163-3）
- **R1-20**：Visual Studio Code 证据：代码编辑器，可写代码、协作并继续工作；官方称其开放源代码平台。（依据：ev-vscode-01、ev-vscode-02）
- **R1-21**：VLC 证据：免费开源跨平台多媒体播放器，可播放多数多媒体格式和流。（依据：ev-vlc-01）
- **R1-22**：LocalSend 的本地网络、无账号、跨平台和加密证据最契合“就在旁边”的即时传输；不承诺互联网远程。（依据：cev-682daae8-1、cev-682daae8-4）
- **R1-23**：LosslessCut 的核心能力是无损剪切，正对“不想重新编码”；HandBrake 是转码。（依据：cev-cb072760-1、cev-cb072760-2）
- **R1-24**：HandBrake 证据是免费转码为现代广泛支持格式；LosslessCut 的剪切/remux 不是压缩重编码。（依据：cev-97754551-2、cev-97754551-4）
- **R1-25**：GIMP 官方证据是免费/开源通用图像编辑器；Krita 证据聚焦专业数字绘画，Inkscape 是矢量图形。（依据：ev-gimp-01、ev-gimp-02）
- **R1-26**：Krita 证据有笔刷、图层、动画；不是以照片修图为主。（依据：cev-1697b624-1、cev-1697b624-3）
- **R1-27**：Inkscape 是矢量图形软件，证据提到贝塞尔曲线；不是位图像素编辑器。（依据：cev-4c39febc-1、cev-4c39febc-4）
- **R1-28**：Mermaid 由类 Markdown 文本生成图表；Excalidraw 证据是手绘协作白板。（依据：cev-9d247c76-1、cev-9d247c76-4）
- **R1-29**：Excalidraw 手绘风格协作白板；Mermaid 是文本到图表工具。（依据：ev-excalidraw-01、ev-excalidraw-02）
- **R1-30**：JupyterLab 是 web-based Notebook 编写环境；VSCode 是代码编辑器，证据未声称 Notebook 环境。（依据：ev-jupyterlab-01、ev-jupyterlab-02）
- **R1-31**：LosslessCut 无损剪头尾；HandBrake 转码压小。两个角色不可互换。（依据：cev-cb072760-1、cev-cb072760-2、cev-97754551-2）
- **R1-32**：Mermaid 用文本生成图表；Stirling PDF 做 PDF 合并/压缩/OCR。（依据：cev-9d247c76-1、cev-d992d163-1）
- **R1-33**：Obsidian 管理开放格式本地笔记；Mermaid 在 Markdown 中用文本画图表。（依据：ev-obsidian-01、ev-obsidian-02、cev-9d247c76-1、cev-9d247c76-4）
- **R1-34**：VSCode 代码编辑器；Git 版本控制；PostgreSQL 关系数据库。（依据：ev-vscode-01、ev-git-01、ev-postgresql-01）
- **R1-35**：没有具体任务、场景或约束，无法在21个工具里选；应追问想解决什么问题。（依据：无合适工具/需澄清，见理由）
- **R1-36**：用户明确目标不清，应先问核心任务/场景。（依据：无合适工具/需澄清，见理由）
- **R1-37**：“资料”可能是笔记、文件、照片或数据库，现有证据不足以确定；应先追问。（依据：无合适工具/需澄清，见理由）
- **R1-38**：21个正式工具中没有录音转文字/待办生成能力的证据（Whisper尚未批准，不能参与）。（依据：无合适工具/需澄清，见理由）
- **R1-39**：GIMP是通用图像编辑器，但当前证据未覆盖RAW显影/照片管理；darktable仍pending，不能参与。（依据：无合适工具/需澄清，见理由）
- **R1-40**：当前正式工具没有电子书库/EPUB转换能力的证据（calibre仍pending，不能参与）。（依据：无合适工具/需澄清，见理由）

## 3. 首轮真实 `/match` 测试结果（40条，逐条）

下面是首轮40条的实际结果。**完整每条的 reason、uncertainty、evidence_id/claim/quote、原始HTML** 在机器JSON `phases.first_round.results[*]`；下表为紧凑核验视图。`无候选（需澄清/资料不足）`是预期行为；HTTP502是一次结构错误。

| ID | 实际候选（顺序、fit） | clarity | 判定 | evidence_citations | rejected | 耗时ms |
|---|---|---|---|---:|---:|---:|
| R1-01 | 7-Zip（强） | clear | 通过 | 2 | 0 | 13193 |
| R1-02 | Audacity（强） → LosslessCut（中） | clear | 通过 | 4 | 0 | 16360 |
| R1-03 | Excalidraw（强） | clear | 通过 | 2 | 0 | 8238 |
| R1-04 | GIMP（强） | clear | 通过 | 2 | 0 | 15549 |
| R1-05 | Git（强） | clear | 通过 | 1 | 0 | 11556 |
| R1-06 | HandBrake（强） → LosslessCut（弱） | clear | 通过 | 6 | 0 | 25913 |
| R1-07 | Inkscape（强） → Krita（弱） | clear | 通过 | 6 | 0 | 14228 |
| R1-08 | JupyterLab（强） | clear | 通过 | 2 | 0 | 11945 |
| R1-09 | Krita（强） → GIMP（弱） | clear | 通过 | 4 | 0 | 12884 |
| R1-10 | LibreOffice（强） | clear | 通过 | 2 | 0 | 7081 |
| R1-11 | LocalSend（强） | clear | 通过 | 3 | 0 | 19218 |
| R1-12 | LosslessCut（强） | clear | 通过 | 2 | 0 | 14438 |
| R1-13 | Mermaid（强） | clear | 通过 | 3 | 0 | 9860 |
| R1-14 | Mozilla Firefox（强） | clear | 通过 | 1 | 0 | 9526 |
| R1-15 | OBS Studio（强） | clear | 通过 | 1 | 0 | 5622 |
| R1-16 | HTTP 502 — 模型输出不符合 JSON 结构：$.requirement.clarity: clarity 必须为 clear / needs_clarification / insufficient_info; $.candidates: clarity 非 clear 时不应返回候选 | — | 未通过 | 0 | 0 | 69301 |
| R1-17 | PostgreSQL（强） | clear | 通过 | 2 | 0 | 3287 |
| R1-18 | Python（强） → Visual Studio Code（弱） | clear | 通过 | 4 | 0 | 18922 |
| R1-19 | Stirling PDF（强） | clear | 通过 | 2 | 0 | 14041 |
| R1-20 | Visual Studio Code（强） | clear | 通过 | 2 | 0 | 10223 |
| R1-21 | VLC media player（强） | clear | 通过 | 1 | 0 | 4574 |
| R1-22 | LocalSend（强） | clear | 通过 | 3 | 0 | 13190 |
| R1-23 | LosslessCut（强） | clear | 通过 | 2 | 0 | 7275 |
| R1-24 | HandBrake（强） → LosslessCut（弱） | clear | 通过 | 5 | 0 | 16070 |
| R1-25 | GIMP（中） | clear | 通过 | 2 | 0 | 11449 |
| R1-26 | Krita（强） → Inkscape（中） | clear | 通过 | 5 | 0 | 12842 |
| R1-27 | Inkscape（强） | clear | 通过 | 3 | 0 | 20480 |
| R1-28 | Mermaid（强） | clear | 通过 | 4 | 0 | 12093 |
| R1-29 | Excalidraw（强） | clear | 通过 | 2 | 0 | 11768 |
| R1-30 | JupyterLab（强） | clear | 通过 | 2 | 0 | 6924 |
| R1-31 | LosslessCut（强） → HandBrake（中） | clear | 通过 | 4 | 0 | 19904 |
| R1-32 | Mermaid（强） → Stirling PDF（中） | clear | 通过 | 3 | 0 | 76182 |
| R1-33 | Obsidian（强） → Mermaid（强） | clear | 通过 | 5 | 0 | 25741 |
| R1-34 | Visual Studio Code（强） → Git（强） → PostgreSQL（强） | clear | 通过 | 5 | 0 | 8116 |
| R1-35 | 无候选（需澄清） | needs_clarification | 通过 | 0 | 0 | 5241 |
| R1-36 | 无候选（需澄清） | needs_clarification | 通过 | 0 | 0 | 7554 |
| R1-37 | 无候选（需澄清） | needs_clarification | 通过 | 0 | 0 | 5906 |
| R1-38 | 无候选（资料不足） | insufficient_info | 通过 | 0 | 0 | 9361 |
| R1-39 | 无候选（资料不足） | insufficient_info | 通过 | 0 | 0 | 22911 |
| R1-40 | 无候选（资料不足） | insufficient_info | 通过 | 0 | 0 | 10324 |

**首轮结论：** 39/40按预期；唯一未通过是 R1-16 的 HTTP 502（结构错误，不返回候选）。39个成功响应中：30条单答案里29个 Top-1=预期（另一个就是 R1-16；等价的成功响应条件29/29）；4条复合需求全部Top3覆盖全部预定工具；3条模糊都 `needs_clarification` 无候选；3条无合适都 `insufficient_info` 无候选。39个成功响应共45个候选，97条 evidence 引用全部命中同一工具/verified；`rejected_count`全部0。

### 3.1 首轮的负例/自相矛盾观察

4条 Top-1 正确的单答案响应在候选2/3出现了我们在测试集预设为“不应推荐”的工具，且全部标记为“弱匹配”：
- **R1-06**（输入见2.1）：实际额外候选 `losslesscut`（弱匹配）；其 uncertainty：“证据说明其免费、可不重新编码更换封装格式并无损剪切，但不重新编码意味着无法通过重编码显著压小体积，也不能保证旧设备兼容”；Top-1 仍正确。
- **R1-07**（输入见2.1）：实际额外候选 `krita`（弱匹配）；其 uncertainty：“证据仅证明其为免费开源绘画软件并提及矢量素材库，未证明可创建并导出可无限缩放的矢量 Logo”；Top-1 仍正确。
- **R1-09**（输入见2.1）：实际额外候选 `gimp`（弱匹配）；其 uncertainty：“证据仅支持其为免费开源图像编辑器，未证明多种笔刷、图层与动画功能，定位为图像编辑而非专业数字绘画”；Top-1 仍正确。
- **R1-24**（输入见2.1）：实际额外候选 `losslesscut`（弱匹配）；其 uncertainty：“仅能不重新编码地更换封装格式（如 MKV 转 MP4），证据未支持减小文件体积，无法满足“压得更小”的核心诉求。”；Top-1 仍正确。

这些是“候选列表噪声/解释自相矛盾”，不是 Top-1 排序错。它们为什么会通过服务端？`groundModelOutput`只检查证据归属与合法性，不检查 fit_level 是否 weak，也不检查 uncertainty 文字是否自认无法满足；validateModelShape 也接受 weak。

### 3.2 结构错误原文（首轮）

**R1-16**：输入“想找一款免费、灵活的笔记应用，使用开放文件格式，让我的个人数据能长期由自己掌控。”；HTTP **502**；耗时 69301ms；页面错误：“模型输出不符合 JSON 结构：$.requirement.clarity: clarity 必须为 clear / needs_clarification / insufficient_info; $.candidates: clarity 非 clear 时不应返回候选”。预期是 **Obsidian**（单答案，免费/开放格式/个人数据）。同输入在重复组3次都返回 Obsidian（见第4节）。

## 4. 同一输入重复运行稳定性（15条×追加3次，共45次）

从40条中先选定15条：R1-01、R1-04、R1-08、R1-11、R1-12、R1-13、R1-16、R1-19、R1-24、R1-25、R1-28、R1-31、R1-34、R1-35、R1-36。覆盖直接需求、间接/相似工具、复合需求、模糊需求、LocalSend（R1-11）和 Stirling PDF（R1-19）；R1-16的首次502也在内。每条**原样、同配置**追加运行3次；首轮结果与这45次**分开**统计，不混成同一指标。

| ID | 首轮 | 重复#1 | 重复#2 | 重复#3 | 三次重复同序 | 四次均按预期 |
|---|---|---|---|---|---|---|
| R1-01 | 7-Zip（强） | 7-Zip（强） | 7-Zip（强） | 7-Zip（强） | 是 | 是 |
| R1-04 | GIMP（强） | GIMP（强） → Inkscape（弱） | GIMP（强） | GIMP（强） → Inkscape（弱） | 否 | 是 |
| R1-08 | JupyterLab（强） | JupyterLab（强） | JupyterLab（强） | JupyterLab（强） | 是 | 是 |
| R1-11 | LocalSend（强） | LocalSend（强） | LocalSend（强） | LocalSend（强） | 是 | 是 |
| R1-12 | LosslessCut（强） | LosslessCut（强） | LosslessCut（强） | LosslessCut（强） | 是 | 是 |
| R1-13 | Mermaid（强） | Mermaid（强） | Mermaid（强） | Mermaid（强） | 是 | 是 |
| R1-16 | HTTP 502 — 模型输出不符合 JSON 结构：$.requirement.clarity: clarity 必须为 clear / needs_clarification / insufficient_info; $.candidates: clarity 非 clear 时不应返回候选 | Obsidian（强） | Obsidian（强） | Obsidian（强） | 是 | 否 |
| R1-19 | Stirling PDF（强） | Stirling PDF（强） | Stirling PDF（强） | Stirling PDF（强） | 是 | 是 |
| R1-24 | HandBrake（强） → LosslessCut（弱） | HandBrake（强） → LosslessCut（弱） | HandBrake（强） → LosslessCut（弱） | HandBrake（强） → LosslessCut（弱） | 是 | 是 |
| R1-25 | GIMP（中） | GIMP（中） | GIMP（中） | GIMP（中） | 是 | 是 |
| R1-28 | Mermaid（强） | Mermaid（强） | Mermaid（强） | Mermaid（强） | 是 | 是 |
| R1-31 | LosslessCut（强） → HandBrake（中） | LosslessCut（强） → HandBrake（中） | LosslessCut（强） → HandBrake（中） | LosslessCut（强） → HandBrake（中） | 是 | 是 |
| R1-34 | Visual Studio Code（强） → Git（强） → PostgreSQL（强） | Visual Studio Code（强） → Git（强） → PostgreSQL（强） | Visual Studio Code（强） → Git（强） → PostgreSQL（强） | Visual Studio Code（强） → Git（强） → PostgreSQL（强） | 是 | 是 |
| R1-35 | 无候选（需澄清） | 无候选（需澄清） | 无候选（需澄清） | 无候选（需澄清） | 是 | 是 |
| R1-36 | 无候选（需澄清） | 无候选（需澄清） | 无候选（需澄清） | 无候选（需澄清） | 是 | 是 |

- 45次重复：HTTP200 **45/45**，预期结果成功 **45/45**（与首轮的分母分开）。
- **Top-1** 三次重复完全一致：**15/15=100%**；三次重复的**完整有序候选列表**一致：**14/15（93.3%）**——只有 R1-04 的重复在 `gimp` 与 `gimp→inkscape` 之间变化（gimp 始终Top-1，可选的第二个候选不稳定）；其余14条三次完全同序。
- 把首轮并入一起看（4个观测/条）：14/15 四次的预期结果都成功（R1-16首轮502）；13/15 四次有序列表完全相同（R1-04、R1-16例外）；14/15 四次Top1一致（R1-16首轮无Top1）。
- 结论：同一输入的 **Top-1 相对稳定**；但“是否多给第二个候选”会波动，结构错误也会间歇出现；不能把第一次失败当稳定失败，也不能把一次成功当稳定保证。

## 5. 同义表达鲁棒性（11条×2种改写，共22次）

这一阶段独立于重复组：选11条（R1-01、08、11、13、19、25、28、31、34、35、39），每条**另写2种自然中文说法**，首轮原表达作为锚点；本轮只发2个改写=22次。原表达不重新跑，不进入重复组。语义保持：相同任务与限制、不同措辞/专业度/口语化；原文见下表和机器JSON。

| ID | 原始表达（首轮锚点） | 同义变体 A | 同义变体 B |
|---|---|---|---|
| R1-01 | 电脑里几个很大的资料文件夹想压成更小的压缩包，最好免费，有推荐吗？ | 想找一款免费的文件归档工具，能把体积较大的资料文件夹压成更小的压缩包。 | 几个大文件夹太占地方了，我想免费把它们打包压小一点，有啥软件？ |
| R1-08 | 想找一个在浏览器里编写、运行 Notebook 做数据分析的环境，最好可扩展。 | 需要一个可扩展、基于浏览器的 Notebook 编写与运行环境，用于数据分析。 | 我想在网页里一格格写代码、跑数据分析，有没有这种 Notebook 环境？ |
| R1-11 | 我想在同一 WiFi 下把手机里的照片直接传到电脑，不用微信、不用网盘，也不想注册账号。 | 请推荐一款局域网文件传输工具，能在同一 WiFi 下把手机照片传到电脑，无需账号或云盘。 | 手机里的照片想直接送到旁边的电脑上，同一个 WiFi，不登录账号也不经过网盘，怎么做？ |
| R1-13 | 想在 GitHub 的 Markdown 文档里用文本定义流程图，并让页面直接渲染。 | 我需要能用类 Markdown 文本定义流程图、并在 GitHub Markdown 中直接渲染的工具。 | 写 GitHub 文档时，能不能用几行文字画流程图让它自己显示出来？ |
| R1-19 | 想找一款 PDF 工具箱，能压缩和 OCR，还能编辑页面、比较和脱敏；浏览器或本地桌面都可以。 | 帮我找一个支持压缩、OCR、页面编辑、比较和脱敏的 PDF 编辑与自动化工具箱，能通过浏览器或桌面应用使用。 | 扫描的 PDF 要压缩、识别文字、改页面、对比两个版本还要去掉敏感信息，有哪款工具能一站式处理？最好能在网页或桌面直接用。 |
| R1-25 | 我拍的照片曝光不对，想调亮、裁掉边角并修修瑕疵，不是要画画。 | 请推荐一款图像编辑软件，用来调整照片曝光、裁剪和修饰瑕疵；不是绘画。 | 旅游照拍暗了，想把它调亮、裁一下、清理小瑕疵，有推荐的修图软件吗？ |
| R1-28 | 我们的技术文档要频繁更新时序图，我想用几行文本生成图表并放进 Markdown，不是手动在白板上画。 | 我希望用 Markdown 风格的文本定义来生成和更新时序图，并嵌入技术文档，而不是手工绘制。 | 技术文档里的时序图老要改，能不能写几行文字就生成图、还能放进 Markdown？我不想在白板上手动拖。 |
| R1-31 | 我在做录屏教程：先把录屏头尾的废片段无损剪掉，再把整段视频压小发到群里。这两步分别该用什么工具？ | 录屏完成后，第一步要做到不重新编码地裁掉头尾，第二步要把它转码压缩成较小的通用文件；请分别推荐工具。 | 我有一个录屏，想先无损去掉两头的多余画面，再把视频压小发群，分别用什么？ |
| R1-34 | 准备做一个软件开发项目，需要日常写代码的编辑器、版本控制工具和关系型数据库。请推荐一套工具。 | 为新软件项目搭建工具链：请分别推荐代码编辑器、版本控制和关系型数据库。 | 我要开始一个软件开发项目，得有写代码的软件、管理代码版本的软件和一个关系型数据库，选哪一套？ |
| R1-35 | 有什么好的免费软件推荐？ | 能推荐一些好用的免费软件吗？ | 有没有值得装的好用免费工具？随便说说。 |
| R1-39 | 想找一款能整理和显影 RAW 照片的免费摄影后期软件，有什么推荐？ | 请问有没有免费软件可以管理 RAW 照片并完成显影？ | 我有好多相机 RAW 原片，想免费整理、调色显影，有合适的后期软件吗？ |

| ID | 原表达输出 | 变体A输出 | 变体B输出 | 三表达是否同序（含错误） |
|---|---|---|---|---|
| R1-01 | 7-Zip（强） | 7-Zip（强） | 7-Zip（强） | 是 |
| R1-08 | JupyterLab（强） | JupyterLab（强） | JupyterLab（强） | 是 |
| R1-11 | LocalSend（强） | LocalSend（强） | LocalSend（强） | 是 |
| R1-13 | Mermaid（强） | Mermaid（强） | Mermaid（强） | 是 |
| R1-19 | Stirling PDF（强） | Stirling PDF（强） | Stirling PDF（强） | 是 |
| R1-25 | GIMP（中） | GIMP（中） | GIMP（中） | 是 |
| R1-28 | Mermaid（强） | Mermaid（强） | Mermaid（强） | 是 |
| R1-31 | LosslessCut（强） → HandBrake（中） | HTTP 502 — 模型输出不符合 JSON 结构：$.candidates[0].fit_note: 不允许的字段（模型只能选择已有 ID，不能自造 URL/quote） | LosslessCut（强） → HandBrake（中） | 否 |
| R1-34 | Visual Studio Code（强） → Git（强） → PostgreSQL（强） | Visual Studio Code（强） → Git（强） → PostgreSQL（强） | Visual Studio Code（强） → Git（强） → PostgreSQL（强） | 是 |
| R1-35 | 无候选（需澄清） | 无候选（需澄清） | 无候选（需澄清） | 是 |
| R1-39 | 无候选（资料不足） | 无候选（资料不足） | 无候选（资料不足） | 是 |

- 22个变体请求中 **21个HTTP200/1个HTTP502**；21个有效响应全部命中各自预期；40条原表达锚点和22个变体，当前有效响应结果比较：**11/11 的锚点与有效变体同序**。三表达（含一个错误）全部同序是 **10/11=90.9%**；唯一的否是 R1-31@SYN1 的 `fit_note` 额外字段结构错误，不是语义改写导致候选不同。
- R1-31@SYN1 HTTP502 的错误：`$.candidates[0].fit_note: 不允许的字段（模型只能选择已有 ID，不能自造 URL/quote）`。R1-31 原型和 SYN2 均 `losslesscut→handbrake`；说明模型偶发加入不允许字段，触发 strict shape validation。
- 在本样本里没有观察到“语义近义就换一个错误工具”的行为；但样本只有11条，且其中1条出现结构错误，不能断言所有表达都鲁棒。

## 6. 量化指标与口径

**所有百分比只对各自声明的分母成立。** Top1/Top3 只用于30条单答案；4条复合、3条追问、3条无合适工具**不用**单一Top1指标评价。

| 指标 | 分子 / 分母（口径） | 结果 |
|---|---|---|
| Top-1命中（单答案） | 30条单答案，首轮Top1==预期主答案；失败也计入分母 | **29/30=96.7%**；仅计HTTP200有效响应 **29/29=100%** |
| Top-3命中（单答案） | 30条单答案，前3含预期主答案；失败也计入分母 | **29/30=96.7%**；有效响应29/29=100% |
| 合理备选覆盖 | 预设了acceptable_alternatives的单答案仅1条（R1-02→LosslessCut），看Top3是否含它 | **1/1**（样本太小）；“主答案或预设备选在Top3”覆盖率 **29/30=96.7%** |
| 复合需求完整覆盖 | 4条multi，Top3必须含全部预定工具 | **4/4=100%**（R1-31/32/33/34） |
| 无合适工具识别准确性 | 3条no_suitable，要求无候选且 clarity=insufficient_info | **3/3=100%** |
| 澄清准确性（补充） | 3条clarify，要求无候选且clarity=needs_clarification | **3/3=100%** |
| 证据校验通过率 | 首轮显示给用户的45个候选、97条evidence引用；逐条存在、属于该tool且verified | **97/97=100%**；45/45候选至少1条；`rejected_count`合计0 |
| 同一输入重复一致性 | 15条×追加3次=45次；三次重复Top1相同 / 三次有序列表相同 | **15/15=100% / 14/15=93.3%**；45/45达到预期结果 |
| 同义表达一致性 | 11条×两变体+首轮锚点；有效响应同序/含错误全同序 | **有效响应 11/11=100%**；含错误 **10/11=90.9%** |
| 请求失败率 | 首轮 HTTP非200 / 40；全部107次 HTTP非200 / 107 | **1/40=2.5% / 2/107=1.87%** |
| 空结果 | HTTP200后无候选：合法澄清/无合适6条；预期为推荐的HTTP200响应中0条 | 首轮 **6/40合法空结果，0意外空结果**；1条502失败另算 |
| 总体预期达成（补充） | 首轮40条：单答案Top1、复合Top3全覆盖、澄清、无合适都算一条成功 | **39/40=97.5%** |
| 延迟 | 首轮40次墙钟；全部107次 | 首轮 均值15.48s、中位12.09s、P90 22.91s、最大76.18s；全107 均值14.25s、最大78.48s、>60s 4次（3.7%） |

**证据相关细节：** 45个返回候选的 fit 分布=强35、可能5、弱5。服务端从未因证据/硬约束拒绝模型候选（`rejected_count`总和0）；所以证据校验通过率100%。这个“0拒绝”不代表模型不会生成弱/不符合核心任务的候选，只说明这些候选引用的证据存在且 verified；I-02/I-03说明了这道校验的边界。

## 7. 问题分类、根因与用户影响

### 7.1 按指定九类分类

| 问题类别 | 观察 | 证据/数量 |
|---|---|---|
| 需求理解错误 | 未观察到会改变任务的错误 | 39个成功响应的 task/clarity 与人工预期一致；R1-16为结构错误，未产生可评估requirement |
| 召回失败 | 未观察到 | 30条单答案中只有R1-16失败（HTTP502不是检索/召回）；其余29条Top1命中；全21工具全目录输入，无检索过滤。 |
| 排序错误 | 未观察到 | 29条有效单答案Top1命中；4复合Top3全覆盖；Top1错误0（失败是另一个类别）。 |
| 工具知识不足 | 证据粒度/画像薄与 strong 标签校准不足（I-04） | 14/21工具≤2证据、4个只有1证据、14个core_features空；多个 strong 的 uncertainty 自认关键功能未直接证明。 |
| 表达鲁棒性不足 | 有效输出中未观察到；唯一否是结构错误，不归因于语义 | 同义11条：有效结果同序11/11；含错误全同序10/11。 |
| 随机波动 | 是；见 I-01 与 R1-04 | R1-16首轮502→同输入3/3成功；R1-04三次重复列表在gimp与gimp+inkscape间变化；其余13条4次完全同序。 |
| 证据校验失败 | 0个候选被拒绝；但覆盖范围有缺口（I-03） | `rejected_count`总和0；97/97引用合法。词表外关键约束无法机检。 |
| 结果解释问题 | 4个弱候选自相矛盾仍展示（I-02） | R1-06/07/09/24；4/30单答案、4/14含预设负例的样本。 |
| 无合适工具识别失败 | 未观察到 | R1-38/39/40均无候选且insufficient_info；3/3。 |

另有一类不在九类之内的“**模型输出结构不合规导致请求失败**”：I-01，首轮1/40、全107次2次。它与“幻觉工具”不同，应单独治理。

### 7.2 I-01（P0）结构错误 → 502

- **测试/输入/实际：** R1-16：“想找一款免费、灵活的笔记应用，使用开放文件格式，让我的个人数据能长期由自己掌控。” → HTTP502（69.3s），页面原文：`模型输出不符合 JSON 结构：$.requirement.clarity: clarity 必须为 clear / needs_clarification / insufficient_info; $.candidates: clarity 非 clear 时不应返回候选`。R1-31@SYN1：“录屏完成后，第一步要做到不重新编码地裁掉头尾，第二步要把它转码压缩成较小的通用文件；请分别推荐工具。” → HTTP502（17.0s），`模型输出不符合 JSON 结构：$.candidates[0].fit_note: 不允许的字段（模型只能选择已有 ID，不能自造 URL/quote）`。
- **预期：** R1-16 → Obsidian；R1-31 → LosslessCut + HandBrake。
- **发生环节：** 模型输出 JSON → `parseModelJson` → `validateModelShape` 抛 `ModelOutputError` → `/match` 返回502；不是证据校验，原因不是没有工具。
- **代码根因：** `mvp1/src/output-validator.mjs:39` 顶层 extra key禁止、`:73` 候选额外字段禁止、`:87` clarity非clear不得有候选；`mvp1/src/matcher.mjs:73-74` 对shape错误直接抛；`mvp1/src/provider.mjs:52` 只对TIMEOUT/RATE_LIMIT/UPSTREAM/NETWORK重试。`temperature=0` 也不能保证结构。
- **用户影响：** 理想应给候选却给错误页；如果用户重试通常可恢复（R1-16同输入3/3成功），但首次体验/自动化调用会失败。全量107中2/107=1.87%。

### 7.3 I-02（P1）弱匹配自相矛盾仍展示

- **测试/输入/实际：** R1-06：“手机拍的课程视频太大，想免费压小并转成更通用的格式，让旧设备也能播放，有推荐吗？” → 返回 HandBrake（强）+ LosslessCut（弱，uncertainty承认无法压小）；R1-07：“我想做能任意放大也不糊的矢量 Logo，最好用免费开源绘图软件，有推荐吗？” → Inkscape（强）+ Krita（弱，uncertainty承认未证明可做矢量Logo）；R1-09：“想找一款免费开源的专业数字绘画软件，要有多种笔刷、图层和动画功能。” → Krita（强）+ GIMP（弱，uncertainty承认没有笔刷/动画证据）；R1-24：“录了40分钟网课，文件太大，想压成更小的通用视频格式发到群里，不需要剪内容。” → HandBrake（强）+ LosslessCut（弱，uncertainty承认无法减小体积）。
- **预期：** 这些工具已在测试集 `should_not_recommend`，且它们的 uncertainty 明确说明无法承担核心任务，应不被显示；至少Top-1仍正确。**4/30（13.3%）单答案、4/14（28.6%）含预设负例的单答案出现。**
- **发生环节：** 模型仍生成 weak 候选，`validateModelShape` 允许weak；`groundModelOutput`只检查证据存在/归属/verified、硬约束（`mvp1/src/matcher.mjs:23-43`），**不按fit降级/过滤，也看不到语义矛盾**。Prompt规则8（`mvp1/src/prompt.mjs:44`）本身允许“weak only when marginal”，没有禁止“weak而自己承认不能满足核心需求”。
- **用户影响：** Top-1仍正确，但用户若点第2/3个候选会得到明显不合适工具；弱标签和不确定性虽然有诚实说明，但与“被显示成候选工具”矛盾，降低结果可信度。

### 7.4 I-03（P1）硬约束词表/证据校验覆盖不足

- **实际证据：** 模型输出里多次把真正强制的用户约束写成 missing_information 而不是 hard_constraints。例：R1-12 `hard_constraints=[]`，`missing_information`写“强制要求不重新编码、不降低画质不在允许的硬约束词表”；R1-23同类；R1-11 hard仅`本地`，但“无需账号/不用网盘”被列进missing；R1-25“不是画画”进soft；R1-31“无损、不重新编码”被列词表外。
- **代码根因：** `mvp1/src/prompt.mjs:3`的 `CONSTRAINT_VOCABULARY` 共 **13** 个token；`:40`要求“不在这词表的强制要求放missing_information”；`mvp1/src/constraint-check.mjs:4-18` 的 SPECS 仅这些。
- **发生环节：** 需求结构化→硬约束机检；模型按指令没有把词表外要求放入 hard_constraints，`checkHardConstraints`自然无法检查。
- **用户影响：** “证据校验97/97=100%”不能证明符合“不重新编码、无账号、协作、开放格式、GitHub原生渲染”等要求；模型可能选择证据合法但不满足关键承诺的工具。此风险在本轮多数由Top-1正确掩盖，但I-02显示weak漏选已是现实表现。

### 7.5 I-04（P2）工具证据粒度薄/信心校准不足

- **数据：** 68条evidence中63条tool-linked；**14/21工具≤2条证据，4个工具仅1条**（Git、Firefox、OBS Studio、VLC）；**14个工具的core_features JSON为空**；`buildCatalog(db)`只取summary、tool_type、category、tags、use_cases、evidence，不直接传 platforms/license/core_features/pricing_note。
- **输出例：** R1-10 LibreOffice（强）uncertainty称证据只说明免费开源办公套件，未逐项证明文字/电子表格/演示；R1-08 JupyterLab强但称未直接证明代码执行/数据分析；R1-11 LocalSend强但称未直接证明“无需注册账号”；R1-14 Firefox强但说免费偏好只被“免费VPN”间接证明。
- **用户影响：** 许多Top1虽然在粗粒度上正确，却伴随“核心细节没被直接证明”的不确定性；当真实用户问更具体能力时，可能更容易得到澄清/资料不足或保守输出。这是证据覆盖/标签校准问题，不应简单归咎于LLM。

### 7.6 I-05（P2）尾部延迟

- 首轮40次：均值 **15.48s**、中位12.09s、P90 22.91s、最大 **76.18s**；>60s 2/40（5%）。全部107次：均值14.25s、最大78.48s、>60s 4/107（3.7%）。
- 上下文：`provider` timeout60s + maxAttempts2 的网络重试，一个请求可能串行等多次；无缓存/无异步排队/无流式。用户可能重复提交，放大成本。没发生“60s timeout”错误页，2个502是shape错误；尾部延迟与模型/网络有关，未求稳定性复现。

## 8. P0/P1/P2 改进建议（不建议在本轮执行）

每条都说明证据、预期收益、范围、副作用、验收；所有建议均需 Human 批准，当前未改代码。

### R-01 · P0 · 为模型输出形状不合规增加最小、可观测的单次重试
- **证据**：I-01: 2/107 invalid-shape 502; R1-16 same input 3/3 success after error.
- **预期收益**：按观察到的复发率，最多挽回大部分这类瞬时错误；把不可避免失败转为明确的用户可重试提示。
- **修改范围**：mvp1/src/matcher.mjs 或 provider wrapper（仅 ModelOutputError INVALID_JSON/INVALID_SHAPE，最多1次重试）；app错误文案。不得改grounding/评分。
- **可能副作用**：额外LLM调用/延迟和成本；若模型系统性违反输出格式，重试无用；需要指标记录和封顶。
- **验收方式**：注入 invalid shape→第二次有效只返回有效；总尝试≤2；错误率回归；其他测试不变。
- **是否需要用户批准**：是

### R-02 · P0 · 将“weak 且自己承认不能满足核心任务”的候选过滤/降级为不足
- **证据**：I-02: 4/30 single cases had prelisted negative candidate; all 4 were weak and own uncertainty denied core need; Top1 still correct.
- **预期收益**：减少次选误导和结果噪声；用户要么得到真正有用的答案，要么得到资料不足。
- **修改范围**：优先 Prompt 明确禁止这种候选；服务器 groundModelOutput/输出层可否过滤 weak（不得改接受的 evidence合法性规则）。
- **可能副作用**：可能滤掉真正有用的弱启发；应保留人工标注测试，检查是否导致空结果增加。
- **验收方式**：R1-06/07/09/24 不再出现对应 weak should-not；核心正确 top1 不降；回归其他41/45等。
- **是否需要用户批准**：是

### R-03 · P1 · 扩展关键必需约束的证据校验覆盖（先小词表，后证据）
- **证据**：I-03: model places no-reencode/no-account/collab/Markdown/Open format outside vocabulary; validation can’t enforce them.
- **预期收益**：让证据校验真正覆盖普通用户的关键要求，降低“证据合法但不符核心诉求”的风险。
- **修改范围**：constraint-check.mjs 的 SPECS / 词表及测试；为每项补官方证据和正反例。
- **可能副作用**：如果证据措辞不支持可能误拒；词表需 canonical token/同义词，避免无限扩张。
- **验收方式**：新增如“无损/不重新编码/协作/无账号”的正反例；现有noisy候选不出；旧测试通过。
- **是否需要用户批准**：是

### R-04 · P2 · 补齐关键工具的证据覆盖并校准 strong/weak 标签
- **证据**：I-04: 14/21 tools ≤2 evidence; 14 old tools have empty core_features; many strong top1 uncertainties admit the exact feature is unproven.
- **预期收益**：减少“strong但未证明细节”的过度自信；提高对真实长尾需求的覆盖率，减少不必要的澄清。
- **修改范围**：只扩展现有 evidence 入库/官方来源（不新架构）；Prompt规则/一致性评测；不需要重做排序。
- **可能副作用**：采集/审核成本增加；证据更多会让模型引用更具体，需人工审核；不自动改变现有数据。
- **验收方式**：对缺证据的core feature补齐官方来源；strong仅用于直接覆盖核心任务的样例；对比同测试集不确定性与准确率。
- **是否需要用户批准**：是

### R-05 · P2 · 处理尾延迟与重试叠加，提供可观察性
- **证据**：I-05: 4/107 >60s, max78.5s; timeout 60s + maxAttempts2; no cache/history.
- **预期收益**：降低等待和重复提交；识别慢查询是否因timeout重试。
- **修改范围**：仅在现有 /match 路径加单请求耗时/重试计数记录/超时文案；不要改模型/规则。
- **可能副作用**：日志/隐私与额外存储；缓存可能造成陈旧结果必须谨慎。
- **验收方式**：重放慢请求仍约60s超时转友好提示；成功率/延迟指标可见。
- **是否需要用户批准**：是

## 9. 数据库与 Git 保护核验

- 评估前后 **数据库全表摘要完全相同**：`69c1356e2387dd1b8619187a8bd06e77c5aa634c28d24653d5c450548775915c`。
- 前后计数 **tools=21 / evidence=68 / candidate_events=41 / pending candidates=24**；另有 approved 7 / merged 1（未变）。
- `PRAGMA integrity_check = ok`；`PRAGMA foreign_key_check` 0 行。
- 107次 `/match`均为读请求，路由无cache/写DB；测试结束后摘要保持相同，无工具/证据/候选/历史变更。
- Git：HEAD 仍为 `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，分支 `main`；评估前120条工作区路径，新增本报告和评估JSON后 **122条**；staged 0；未改代码/Prompt/测试；无 commit、push、reset、clean、分支切换；既有报告未覆盖。
- 可复核证据：机器JSON `database_git_protection`；本轮新增文件仅两个：本报告 + `mvp2/acceptance/mvp2_2-r1-matching-quality-evaluation.json`。

## 10. 局限性

- 测试集由单一评估者依21工具与官方evidence构造，非真实用户标注/多评估者一致性；不能当外部市场需求标签。
- 30条单答案+4复合+3澄清+3无合适；样本规模和类型覆盖有限，尤其预设1个可接受备选，alt coverage样本很小；结论不可外推至所有中文表达。
- 同一provider/model、同一时间的单次评估；LLM随机波动本身是测量对象，首轮不能当稳定质量真值。
- 只评估首轮39个有HTTP200和30个结果响应；对schema错误，服务器不返回原始模型文本，只能拿到错误信息，无法查看非法clarity原值。
- 没测并发、缓存、真实用户点击满意度、任务完成率、多轮对话；延迟为本地到第三方网络墙钟，受网络波动影响。
- R5后正式库已有21工具，但已有6工具之外的老14工具多数只有1–2条evidence、无core_features；本评估未补证据，不把数据缺失当成模型错误本身。

## 11. 结论与下一步（仅建议）

在当前冻结的40条测试集上，**推荐准确率的强项是明显的**：一旦模型返回合法响应，单答案Top-1=29/29；四种复合需求全部给对了多个工具；3个模糊都追问，3个无合适都未硬推；97条证据全部有来源且归属正确。因此不需要重做检索架构，也不应因为少量随机性就更换模型。

但把“可以给真实用户使用”当作质量门槛时，以下风险仍是实质性：**请求级结构失败2/107**、**13.3%单答案出现自己承认不行的弱候选**、**真实核心约束不在可机检词表**。建议先按 P0→P1 做最小修复，并在同样的测试集外加新的真实用户表达上复测；在修复前只做**小范围邀约、有人监控的内测**，不要把它当作稳定生产推荐。

**本轮到此停止，等待 Human 复核；不自动修改代码或开始下一阶段。**
