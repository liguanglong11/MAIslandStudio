# MAIsland Studio — MVP-2.1 / R2 首批 8 个大众工具最终核验与批量审批包

生成时间：2026-12-15 13:35（Asia/Shanghai）  
报告版本：1.0  
性质：**只读核验后的审批建议**，不是批准、拒绝、合并操作。实际审核仍由 Human 决定。

配套机器可读文件：[mvp2_1-first-batch-approval-proposal.json](acceptance/mvp2_1-first-batch-approval-proposal.json)。本轮没有写入候选、正式工具、evidence、审核历史或数据库结构；只新增本报告与该 JSON。

**本轮读取的基线：** Git HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、`main`、工作区 112 条路径、staged 0；数据库 15 tools / 5 opportunities / 5 relations / **39 evidence** / 32 candidates（**30 pending_review、1 approved、1 merged**）/ 155 candidate_evidence / 35 candidate_events。

## 第一部分：审批摘要

### 1. 先给结论

| 建议 | 数量 | 候选 |
|---|---:|---|
| **READY** — 建议批准入库 | **6** | LocalSend、Stirling PDF、LosslessCut、HandBrake、Inkscape、Krita |
| **CONDITIONAL** — 补指定资料后再考虑批准 | **2** | calibre、Upscayl |
| **HOLD** — 暂缓 | **0** | — |
| **REJECT_RECOMMENDATION** — 不建议收录 | **0** | — |

**最终建议批准的 6 个：** LocalSend（`cand-682daae8`）、Stirling PDF（`cand-d992d163`）、LosslessCut（`cand-cb072760`）、HandBrake（`cand-97754551`）、Inkscape（`cand-4c39febc`）、Krita（`cand-1697b624`）。

> “READY”指产品身份、价值、证据和授权/门槛已经足够支持批准。**6 个 READY 里仍有已经能确定、但尚未写进 proposed_json 的字段**（例如缺失的 license 或 repo_url，见第四部分）；这些是**批准前的数据补正**，不是新的调研结论。本任务没有授权改数据库，也没有执行补写。请 Human 先完成字段校正，再走批准动作；不要在当前缺字段的 proposed_json 上直接点批准而把不完整记录带进正式库。

另外 **calibre、Upscayl 暂时不应批准**：calibre 现有 evidence 太泛，未证明具体转换/元数据/阅读功能；Upscayl 的正式版本停在 2024-12 且最新提交停在 2026-03，维护状态需要确认，中文界面也还只是第三方线索。它们不是被否定，只是先保持 pending。

### 2. 这 8 个工具分别是什么、解决什么问题

- **LocalSend**：同一 WiFi 下，让手机、电脑、平板直接互传文件，不用账号、云盘或上传下载。
- **Stirling PDF**：一个 PDF 工具箱，能合并、拆分、压缩、转格式、OCR、签名，支持浏览器/桌面/自己的服务器。
- **LosslessCut**：一把不重新压缩画面的“视频/音频剪刀”，几秒剪掉录屏头尾或多余片段。
- **HandBrake**：把太大的视频压小，或转成旧设备/平台更能播放的格式；它不负责剪辑。
- **Inkscape**：免费矢量绘图软件，用来做 Logo、图标、海报和示意图，放大也不会糊。
- **Krita**：免费数字绘画和插画软件，有笔刷、图层和动画工具，面向会画画的人。
- **calibre**：把许多电子书集中管理的“个人图书馆”，可整理书名/作者、转换格式并阅读。
- **Upscayl**：用 AI 把低清、老照片或小图片放大，让细节更清楚。

### 3. 哪些最值得先批准，哪些先别急

- **先批准（6 个）**：上面六个 READY。它们的共同点是需求具体、普通用户能懂、主要功能有 verified 原文佐证、免费版本可用、官方仓库仍在维护、与现有 15 个正式工具不重复。
- **先保持 pending（2 个）**：calibre 需要补充能够证明“格式转换、元数据、书库、阅读”的官方 evidence；Upscayl 需要确认官方维护状态、补官方中文证据，以及仓库/许可证字段。补齐后可重新提交审批。
- **没有 HOLD、没有 REJECT_RECOMMENDATION**。没有证据表明它们质量差或已停止维护；只是“暂时不要不补资料就批”。

### 4. 本轮核验了什么

- 8 个 **candidate ID 来自当前数据库**，当前全是 `pending_review`；8 个候选共 **39 条 candidate evidence，39/39 `verified`**。
- 8 个都有官方官网与可命名的官方代码仓库/开发站点；官方仓库/文档、许可证、版本/提交记录已交叉核对（本轮只读，未改任何状态）。
- 8 个都没有同名正式工具、同 URL 重复或其他明显重复候选；当前其余 22 个 pending 的重复标记均为空。
- 8 个的现有 evidence 原文校验都通过；但 **verified ≠ 全部结论充分**：calibre 是典型的“引文全通过、内容仍太泛”，因此 CONDITIONAL。
- 官方提交/版本（访问日期 2026-12-15）：
  - LocalSend v1.19.1（2026-12-12），最新提交 2026-12-14
  - Stirling PDF 3.6.1（2026-12-13），最新提交 2026-12-15
  - LosslessCut 3.70.3（2026-12-07），最新提交 2026-12-14
  - HandBrake 1.11.2（2026-06-07），最新提交 2026-12-14
  - Inkscape 最新提交 2026-12-10（GitLab）；正式 release feed 版本信息不完整，未据此作强断言
  - Krita 仓库最新提交 2026-12-14；官方下载页显示 5.3.5（2026-11-25），GitHub release feed 同日显示 v6.0.5.1——版本命名待核实，但维护活动明确
  - calibre 9.20.0（2026-12-13），最新提交 2026-12-14
  - Upscayl v2.15.1（2024-12-25），最新提交 2026-03-27
- 这些“最新提交/版本”是公开提交 feed 和官方 release 的信息，不等于对项目质量的独立审计；未使用 Stars 或下载量作为推荐依据。

## 第二部分：逐个工具审批卡片

说明：**使用难度**按普通非技术用户判断；“证据是否充分”区分“quote 原文校验通过”与“是否足以支持入库判断”。所有候选仍是 pending，下面的“最终建议”只是编辑建议。

### 1. LocalSend

- **一句话介绍**：同一 WiFi 下，手机、电脑之间直接互传照片、视频、文档的小工具，不需要账号或云盘。
- **能帮用户解决什么问题**：微信传大文件会压缩/有大小限制，网盘要登录上传下载；LocalSend 让同一局域网里的设备直接传，省步骤、保原文件。
- **适合哪些人**：普通个人、家庭、学生、教师、办公室人员；只要有手机和电脑。
- **典型使用场景**：(1) 手机拍的照片直接传到电脑，不经云盘；(2) 无外网教室/会议室里把文件发给同事的设备。
- **使用难度：低**。下载安装、打开、选择附近设备发送；无需服务器和账号。需同一 WiFi/热点、双方在线、允许设备发现。
- **中文体验**：第三方中文教程显示可切换简体中文，官方仓库也有中文讨论分类；可正常处理中文文件名/内容。官方本地化文件与当前版本 UI 尚未逐屏实测。
- **免费和收费情况**：Apache-2.0 免费开源，无广告/无隐藏费用；没有 API 费或服务器费。需同局域网；不是远程/跨网络网盘。
- **官方来源**：[官网](https://localsend.org/)、[官方 GitHub](https://github.com/localsend/localsend)、[官方 LICENSE](https://raw.githubusercontent.com/localsend/localsend/HEAD/LICENSE)。
- **身份与重复核验**：官网直接链接该 GitHub 仓库；无同名/同 URL 的正式工具或其他候选，无重复标记。
- **证据是否充分**：**充分（5/5 verified）**。`cev-682daae8-1`–`5` 支持五平台、离线、端到端加密、免费/Apache 许可。证据不足处：中文界面和防火墙细节主要来自第三方/使用常识。
- **主要风险或限制**：不是互联网远程传输；公共 WiFi 收陌生文件有风险；大文件要双方保持在线；路由器/防火墙可能造成发现失败。license 字段目前为 null（见第四部分）。
- **最终建议：READY**。核心理由是需求普遍、无账号低成本、证据可靠；批准前把 license 补为 `Apache-2.0`。
- **是否需要入库后补充教程**：**需要**。补最简单的“3 步发送”、同 WiFi/热点步骤、找不到设备的排查和共享安全提醒。

### 2. Stirling PDF

- **一句话介绍**：一个 PDF 处理百宝箱：合并、拆分、压缩、转格式、OCR、签名都能做，可以在浏览器、桌面或自己的服务器使用。
- **能帮用户解决什么问题**：办公文件/论文/合同通常只要其中几页，却要合并、压缩或 OCR；第三方在线 PDF 工具又让人担心文件隐私。
- **适合哪些人**：普通办公人员、学生、自由职业者、注重隐私的小团队；自托管版本面向有 IT 运维能力的人。
- **典型使用场景**：(1) 30 份扫描 PDF 合并、压缩并 OCR；(2) 在电脑/内网处理合同，拆分、脱敏、加签名，不上传第三方网站。
- **使用难度：中**。浏览器/桌面版常用功能直观；工具太多会让人找不到；Docker 自托管要 IT 技能。
- **中文体验**：官方仓库有中文翻译（含简体中文）和多语言界面；第三方中文教程也证实可切换。中文 OCR 实际准确率没有统一实测，不能把“界面中文”当“能完美识别中文扫描件”。
- **免费和收费情况**：**开放核心**：核心代码 MIT；部分目录是 Stirling PDF User License，Team/Enterprise/Cloud 的某些功能付费。免费计划约 `1 个 Cloud 用户`或自托管 `5 个用户`，自动化每月有额度（以 2026-12-15 官方定价页为准）；自托管要服务器。
- **官方来源**：[官网](https://www.stirling.com/)、[官方 GitHub](https://github.com/Stirling-Tools/Stirling-PDF)、[开放核心说明](https://www.stirling.com/open-core)、[定价](https://www.stirling.com/pricing)。
- **身份与重复核验**：官网直接链接官方仓库；无同名/重复工具或候选。
- **证据是否充分**：**充分（5/5 verified）**。支持 100+ 工具、Pipelines、桌面/浏览器/自托管、MIT 核心和免费额度。需要避免把整个产品说成“全 MIT 免费”。
- **主要风险或限制**：免费额度/付费功能会变；高级 OCR/AI/自动化收费；自托管有运维成本；“MIT”字段简化了开放核心许可；中文 OCR 未实测。
- **最终建议：READY**。批准前把 license 改为“MIT（core；部分目录 Stirling PDF User License）”，并在展示上写清免费额度。
- **是否需要入库后补充教程**：**需要**。补“普通用户用浏览器/桌面版完成合并/压缩/OCR 的 2 分钟教程”、免费额度说明和隐私提示。

### 3. LosslessCut

- **一句话介绍**：不重新压缩画面的快速视频/音频剪刀，几秒钟剪掉录屏头尾、广告或多余片段。
- **能帮用户解决什么问题**：用户只想剪掉一段视频的开头/结尾，不想把整段视频重新压缩、等待、掉画质；也可以提取音轨/字幕或合并同编码片段。
- **适合哪些人**：录屏、课程、短视频制作者和普通家庭用户；不需要专业剪辑基础。
- **典型使用场景**：(1) 把 40 分钟录屏剪成 8 分钟核心演示，画质不变；(2) 从视频中提取音乐轨或字幕轨。
- **使用难度：低**。下载、拖入文件、设起点终点、导出；仍要理解“关键帧”和“不重新编码”的含义。
- **中文体验**：第三方中文教程说明可在 `Settings → App language` 选择简体中文；官方文档以英文为主。中文文件名/音视频内容不受影响；官方本地化完整度未逐项核实。
- **免费和收费情况**：GPL-2.0；官网/GitHub 桌面版免费开源。Mac App Store 版本目前见约 €19.99（用于支持开发，地区/时间会变），不能把“官网免费”误写成“所有应用商店版本均免费”。无 API/硬件额外费用。
- **官方来源**：[官网](https://losslesscut.app/)、[官方 GitHub](https://github.com/mifi/lossless-cut)、[官方 LICENSE](https://raw.githubusercontent.com/mifi/lossless-cut/HEAD/LICENSE)。
- **身份与重复核验**：官网直接链接官方仓库；与 HandBrake（转码）、Kdenlive/Shotcut/OpenShot（剪辑）定位不同；无重复候选。
- **证据是否充分**：**充分（5/5 verified）**。覆盖无损剪切/合并/轨道、跨平台、免费、CLI/HTTP 接口。**GPL 许可不在现有 evidence 中**，来自官方仓库 LICENSE，建议补作 evidence/字段；不影响产品身份。
- **主要风险或限制**：剪切点受关键帧限制；不是全能剪辑软件；应用商店付费版和免费桌面版要讲清楚。`proposed_json.license` 当前为 null。
- **最终建议：READY**。批准前把 license 补为 `GPL-2.0`，在价格说明补 App Store 收费；不改变产品推荐。
- **是否需要入库后补充教程**：**需要**。补“无损剪切 vs 重新编码”的说明、3 步操作、关键帧限制。

### 4. HandBrake

- **一句话介绍**：把大视频压小、把不兼容格式转成更通用格式的免费开源转码器；它不剪辑内容。
- **能帮用户解决什么问题**：手机录的视频太大传不出去，或旧电视/播放器不识别另一种格式；HandBrake 用预设一键转成更常见的小体积 MP4。
- **适合哪些人**：普通家庭用户、学生、老师、办公室人员，以及需要压缩/转格式的视频拍摄者。
- **典型使用场景**：(1) 把婚礼/课程视频压到能通过网盘或聊天发给家人；(2) 把相机的非通用格式转成 MP4，让旧设备能播放。
- **使用难度：中**。下载安装、选预设容易，但编码器、画质/帧率、慢速转码可能让新手迷惑。
- **中文体验**：HandBrake 官方新闻带多语言翻译说明（含 Chinese），第三方教程显示 Preferences → Language 可选简体中文；官方文档以英文为主。中文文件名/内容可处理。
- **免费和收费情况**：GPL-2.0 为主（少数文件另有许可），完全免费；转码消耗自己的 CPU/GPU 和时间；没有 API 费。
- **官方来源**：[官网](https://handbrake.fr/)、[官方 GitHub](https://github.com/HandBrake/HandBrake)、[官方获取/许可说明](https://handbrake.fr/docs/en/latest/get-handbrake/where-to-get-handbrake.html)、[官方 LICENSE](https://raw.githubusercontent.com/HandBrake/HandBrake/HEAD/LICENSE)。
- **身份与重复核验**：官网/官方文档指向 HandBrake/HandBrake；与 LosslessCut（无损剪）及视频编辑器（剪辑）不同；无重复标记。
- **证据是否充分**：**充分（4/4 verified）**。4 条证据覆盖转码、不同平台、GPL/开源、免费和下载版本。数量少一条，但不是缺口。
- **主要风险或限制**：转码慢、会重新压缩、可能损失画质；不能剪内容；界面专业；**`platforms` 漏了 macOS，license 只写 GPL**（需按第四部分修正）。
- **最终建议：READY**。批准前把 platforms 改为 `Windows / macOS / Linux`、license 改为 `GPL-2.0（大部分；部分例外）`，不改变实质建议。
- **是否需要入库后补充教程**：**需要**。补“网页/聊天发送选哪个预设”“转码要多久”“压缩可能掉画质”的说明。

### 5. Inkscape

- **一句话介绍**：免费的矢量图编辑器，用来画 Logo、图标、海报、示意图；图形放大不会出现像素味。
- **能帮用户解决什么问题**：学生、教师、小店主和设计爱好者想做能印刷/放大的图，但不想订阅 Illustrator；需要 SVG 等可编辑、可缩放的矢量图。
- **适合哪些人**：平面设计师、学生教师、小店/初创团队和矢量图爱好者；需要点时间学贝塞尔线和节点。
- **典型使用场景**：(1) 做民宿/咖啡店 Logo，洗成招牌/名片；(2) 给学生做几何/物理示意图，或为网页做可缩放 SVG 图标。
- **使用难度：中**。下载桌面安装、基本图形能学着画；复杂插画/印刷稿需要设计基础。
- **中文体验**：官方翻译平台有简体中文（zh_Hans），界面多语言；中文社区教程较丰富。中文文件名和文字内容可处理，字体排版需自行选择中文字体。
- **免费和收费情况**：GPL-2.0-or-later，免费开源；无订阅/API/服务器成本；学习时间才是主要成本。
- **官方来源**：[官网](https://inkscape.org/)、[官方 GitLab](https://gitlab.com/inkscape/inkscape)、[官方许可](https://inkscape.org/about/license/)、[官方开发/获取源码](https://inkscape.org/develop/getting-started/)。
- **身份与重复核验**：官方代码在 GitLab（**无官方 GitHub**，镜像不能当官方开发仓库）；与 GIMP/Excalidraw/Penpot 的功能不同；无重复候选。
- **证据是否充分**：**充分（5/5 verified）**。支持矢量绘图、跨平台、GPL 和面向人群。`repo_url` 为空，license 只泛写 GPL；需补值（见第四部分），不是产品不确定。
- **主要风险或限制**：`repo_url` 缺失；license 未写版本；界面偏专业、复杂稿学习曲线；没有 AI 自动生图；官方 GitLab 而非常见 GitHub。
- **最终建议：READY**。批准前补 `repo_url=https://gitlab.com/inkscape/inkscape`，license 建议 `GPL-2.0-or-later`。
- **是否需要入库后补充教程**：**需要**。补 5 分钟入门、贝塞尔/节点概念、中文字体/印刷导出注意事项。

### 6. Krita

- **一句话介绍**：免费开源的专业数字绘画软件，有大量笔刷、图层、绘画辅助和动画工具。
- **能帮用户解决什么问题**：想画画、做漫画/插画但不想买昂贵软件；需要比普通画图工具更专业的笔刷、图层、动画和素材。
- **适合哪些人**：插画师、漫画作者、美术学生、教师和绘画爱好者；需要有绘画意愿，不是一键 AI 工具。
- **典型使用场景**：(1) 学生做毕业插画，用图层勾线、上色、导出；(2) 爱好者画漫画/临摹或做简单逐帧动画。
- **使用难度：中**。下载安装后就能画基础笔刷；图层、笔刷引擎、数位板、动画要学习；电脑内存最好 ≥16GB（官网建议）。
- **中文体验**：官网下载页提供简体中文界面，官方 FAQ 有中文版，界面语言可设置；中文教程/社区多。
- **免费和收费情况**：网站下载版免费、GNU GPL v3；Microsoft Store/Steam 等付费版用于支持开发，可自由选择；无数位板也可用，但数位板更好的体验。没有 API/服务器费。
- **官方来源**：[官网](https://krita.org/en/)、[KDE 官方 GitLab](https://invent.kde.org/graphics/krita)、[官方下载/系统需求](https://krita.org/en/download/)、[官方中文 FAQ](https://docs.krita.org/zh_CN/KritaFAQ.html)、[KDE 官方社区/仓库说明](https://docs.krita.org/en/contributors_manual/community.html)。
- **身份与重复核验**：KDE 官方文档说明开发仓库为 KDE Invent，GitHub 只是镜像；**repo_url 为 null**。与已有 GIMP 的通用修图/照片编辑不同，Krita 是数字绘画；无重复候选。
- **证据是否充分**：**充分（5/5 verified）**。支持专业免费、笔刷/图层/动画、GNU GPL、扩展/社区；**platforms 为空、license 未写版本、repo_url 为空**。另有下载页 5.3.5 与 GitHub releases v6.0.5.1 的版本标签不一致（待核，不影响维护活动）。
- **主要风险或限制**：需要绘画技能；不是 AI 生图；大画布占内存；缺平台/仓库/版本字段和 store 付费说明；版本标签歧义。
- **最终建议：READY**。批准前补 `repo_url=https://invent.kde.org/graphics/krita`、`platforms=["Windows","macOS","Linux"]`、`license=GPL-3.0`；版本标签另行核实即可。
- **是否需要入库后补充教程**：**需要**。补“不会画画也能开始”的教程、数位板/硬件要求、免费下载与付费应用商店版本区别。

### 7. calibre

- **一句话介绍**：电子书藏书管理软件：把散落的 EPUB、PDF、MOBI 等收进一个书库，整理作者、封面、标签，转换格式并可阅读。
- **能帮用户解决什么问题**：电子书散落在很多文件夹、格式各异、找不到书；calibre 集中整理、搜索和转换，让个人数字藏书有序且能发送到阅读器。
- **适合哪些人**：电子书重度读者、学生教师、资料收藏者；普通用户如果只偶尔打开一个 PDF，不一定需要一整套书库。
- **典型使用场景**：(1) 学生把课程 PDF/EPUB 归档为按学科管理的电子书库并转成电纸书格式；(2) 阅读爱好者整理上千本小说，按作者/封面/标签搜索。
- **使用难度：中**。下载安装后可拖入书籍；首次整理书库、元数据、转换和发送阅读器需要教程。
- **中文体验**：官网有简体中文语言选项，官方中文手册可见；中文书名/元数据可处理；文档复杂转换排版仍需实际尝试。
- **免费和收费情况**：GPL-3.0，免费开源（官网 about 页也写 completely free/open source）；没有强制付费或 API 费；需要电脑和电子书文件；官方 about 页自述“300万+活跃安装”是 vendor claim，未独立核实。
- **官方来源**：[官网](https://calibre-ebook.com/)、[官方 About（功能/采用自述）](https://calibre-ebook.com/about)、[官方下载](https://calibre-ebook.com/download)、[官方 GitHub](https://github.com/kovidgoyal/calibre)、[官方中文手册](https://manual.calibre-ebook.com/zh_CN/gui.html)、[官方手册首页](https://manual.calibre-ebook.com/)。
- **身份与重复核验**：官网、官方手册/ about，官方代码在 `kovidgoyal/calibre`；无同产品或重复候选。**proposed_json 只有 5 条较泛的官网证据：一站式电子书解决方案、软件、简体中文、版本订阅**。
- **证据是否充分**：**现有 evidence 只勉强证明“这是电子书管理软件”，不足以支撑具体“格式转换、元数据/书库管理、内置阅读器、ebook 格式”“向电子阅读器发送”等功能。** 官方 About 页有更具体文字（如 “calibre can convert dozens of file types.”），但当前未进入候选 evidence。因此不能给 READY。 
- **主要风险或限制**：**证据过泛是主风险**；`repo_url`、`license`、`platforms`、`pricing_note` 缺失；界面复杂、转换可能改变排版、电子书版权/DRM 需提醒。
- **最终建议：CONDITIONAL**。补官方 About/Manual 的功能 evidence 及字段后，产品本身很值得再评；当前保持 pending，不要批准。
- **是否需要入库后补充教程**：**需要**。补“添加书籍/切换中文/转换格式/发送阅读器”的新手教程、书库备份、版权说明。

### 8. Upscayl

- **一句话介绍**：AI 图像放大/增强桌面软件，把低清、模糊照片放大，尽量保留/补细节；桌面版免费、可本地运行。
- **能帮用户解决什么问题**：老照片、低清头像、电商小图要打印或上大屏时不够清楚；不想把私人照片上传云端，也不懂专业修图软件。
- **适合哪些人**：老照片用户、普通照片用户、学生、摄影/设计助理；不要求会修图，但要接受 AI 可能补错细节。
- **典型使用场景**：(1) 把父母的老照片放大，打印成相框照片；(2) 电商/设计助理批量放大低清产品小图做方案草稿。
- **使用难度：低**。桌面安装后选图片、选模型、点开始；需要较新 GPU/显存，效果依原图和模型。
- **中文体验**：第三方中文报道称新版支持中文界面与中文文档；官方下载/本地化文件未直接确认，需补官方截图或实测。处理中文图片文字时可以放大，但 AI 可能把字改错。
- **免费和收费情况**：桌面版 AGPL-3.0 免费开源、可离线使用；需自备 GPU/电脑。Upscayl Cloud 有云存储、人脸增强、生成等服务，价格本轮未核实；不是“云端免费”。
- **官方来源**：[官网](https://upscayl.org/)、[官方 GitHub](https://github.com/upscayl/upscayl)、[官方 LICENSE](https://raw.githubusercontent.com/upscayl/upscayl/HEAD/LICENSE)、[官方文档](https://docs.upscayl.org/)。
- **身份与重复核验**：官网与官方文档导航指向 `upscayl/upscayl`；现有工具中无同名/同用途重复（GIMP/Krita 是编辑/绘画，不是放大增强）。
- **证据是否充分**：**功能证据充分（5/5 verified）**：16×、多模型、批量、桌面免费开源、云端服务。但 `repo_url` 和 `license` 字段为 null（官方仓库/LICENSE 支持补 AGPL-3.0）；最新正式 release 2.15.1 是 **2024-12-25**，最新提交 2026-03-27——正式版本近一年未更新。中文 UI 来自第三方，未由官方确认。
- **主要风险或限制**：AI 可能伪造人脸/文字；GPU/显存要求；官方维护节奏/最新 release 不确定；中文 UI、云端价格未核实；生成结果不要用于伪造证据。
- **最终建议：CONDITIONAL**。先确认维护状态及中文证据、补 repo/license 字段，再考虑 READY；当前保持 pending。
- **是否需要入库后补充教程**：**需要（批准前或批准后配套）**。补“适合什么图/不适合什么图”、推荐模型/硬件、AI 瑕疵示例和隐私说明。

## 第三部分：批量审批清单

| 工具 | Candidate ID | 最终建议 | 主要理由 | 尚存问题 |
|---|---|---|---|---|
| LocalSend | `cand-682daae8` | **READY** | 需求普遍、五平台、离线/加密、免费、证据 5/5；无重复 | license 字段 null（补 Apache-2.0）；中文 UI/防火墙问题未逐屏实测 |
| Stirling PDF | `cand-d992d163` | **READY** | 日常 PDF 刚需、100+ 工具、官方仓库活跃、证据 5/5 | license 仅写 MIT（需写清开放核心）；免费额度/付费与中文 OCR 要说明 |
| LosslessCut | `cand-cb072760` | **READY** | 清晰简单的高频需求：无损快剪；5/5 verified | license 字段 null（补 GPL-2.0）；App Store 付费版、无损限制需说明 |
| HandBrake | `cand-97754551` | **READY** | 视频压小/兼容的明确需求；4/4 verified，成熟免费 | platforms 漏 macOS；license 只写 GPL；转码耗时/有损要说明 |
| Inkscape | `cand-4c39febc` | **READY** | 免费矢量 Logo/图标/海报，中文支持，证据 5/5 | repo_url null（补官方 GitLab）；license 建议 GPL-2.0-or-later；学习门槛 |
| Krita | `cand-1697b624` | **READY** | 免费专业数字绘画、笔刷/图层/动画、中文友好、5/5 | repo_url null→官方 KDE GitLab；platforms 空；license 规范到 GPL-3.0；版本标签歧义 |
| calibre | `cand-c44d7795` | **CONDITIONAL** | 产品成熟、需求清楚、中文手册；但 evidence 过泛 | 补具体转换/元数据/阅读器 evidence；repo/license/platforms/pricing_note 缺失 |
| Upscayl | `cand-c7c1f4c4` | **CONDITIONAL** | AI 放大需求具体、桌面免费、证据 5/5 | 最新正式 release 2024-12；repo/license 字段 null；中文 UI、云价格、维护待确认 |

**统计：READY 6、CONDITIONAL 2、HOLD 0、REJECT_RECOMMENDATION 0。** 8 个 ID 与当前数据库完全一致，8 个都是 `pending_review`。

## 第四部分：待补充事项（不隐藏不确定性）

### 4.1 proposed_json 字段补正（按候选逐项）

下面“建议值”均来自官网/官方仓库/官方文档，**本轮没有写入数据库**。“批准前必须”指这些是 READY 前要先完成的已知数据补正；非必须项是后续完善。

| 候选 | 字段 | 当前值 | 建议值/来源 | 批准前必须？ |
|---|---|---|---|---|
| LocalSend | `license` | null | `Apache-2.0`；cev-682daae8-5 + [官方 LICENSE](https://raw.githubusercontent.com/localsend/localsend/HEAD/LICENSE) | 是 |
| Stirling PDF | `license` | MIT | `MIT (core)；部分目录为 Stirling PDF User License`；[open core 说明](https://www.stirling.com/open-core) | 是 |
| Stirling PDF | `pricing_note` | 已有免费额度摘要 | 补当前免费 plan/automation credits 具体数值；[定价页](https://www.stirling.com/pricing) | 否（补充） |
| LosslessCut | `license` | null | `GPL-2.0`；[官方 LICENSE](https://raw.githubusercontent.com/mifi/lossless-cut/HEAD/LICENSE) | 是 |
| HandBrake | `platforms` | Windows、Linux | 加 `macOS`→ Windows/macOS/Linux；cev-97754551-3 + 官方下载页 | 是 |
| HandBrake | `license` | GPL | `GPL-2.0（大部分；部分文件另有许可）`；[官方许可说明](https://handbrake.fr/docs/en/latest/get-handbrake/where-to-get-handbrake.html) + LICENSE | 是 |
| Inkscape | `repo_url` | null | `https://gitlab.com/inkscape/inkscape`（官方 GitLab，不是 GitHub）；[开发文档](https://inkscape.org/develop/getting-started/) | 是 |
| Inkscape | `license` | GPL | `GPL-2.0-or-later`；[官方许可页](https://inkscape.org/about/license/) + COPYING | 否 |
| Krita | `repo_url` | null | `https://invent.kde.org/graphics/krita`；[KDE 官方贡献者文档](https://docs.krita.org/en/contributors_manual/community.html) | 是 |
| Krita | `platforms` | [] | Windows/macOS/Linux；[官方下载页](https://krita.org/en/download/) | 是 |
| Krita | `license` | GNU GPL | `GPL-3.0`；官方下载页（GNU GPL v3） | 是 |
| calibre | `repo_url` | null | `https://github.com/kovidgoyal/calibre`；官方手册 | 是 |
| calibre | `license` | null | `GPL-3.0`；[官方 LICENSE](https://raw.githubusercontent.com/kovidgoyal/calibre/HEAD/LICENSE) | 是 |
| calibre | `platforms` | [] | Windows/macOS/Linux；[官方下载页](https://calibre-ebook.com/download) | 是 |
| calibre | `pricing_note` | null | `免费且开源（GPL-3.0）`；[官方 About](https://calibre-ebook.com/about) | 否 |
| calibre | `core_features` / evidence | 只有泛泛“一站式”等 | **先补**官方 About/Manual 的原文 evidence：转换电子书、元数据/书库、内置阅读器、内容服务器；[About](https://calibre-ebook.com/about)、[Manual](https://manual.calibre-ebook.com/) | 是 |
| Upscayl | `repo_url` | null | `https://github.com/upscayl/upscayl`；官网/官方文档导航 | 是 |
| Upscayl | `license` | null | `AGPL-3.0`；[官方 LICENSE](https://raw.githubusercontent.com/upscayl/upscayl/HEAD/LICENSE) | 是 |
| Upscayl | `pricing_note` | 桌面免费、云版有定价页 | 补当前云版实际价格；查不到则明确写“未知”；[官网](https://upscayl.org/) | 否（但对展示有价值） |

### 4.2 尚未核实、需后续判断的事项

1. **calibre 的功能证据链缺口**：这是本批唯一“5/5 verified 但内容不够”的明确例子。应补官方原文和 evidence 后再批准；官方 About 页提供如 “calibre can convert dozens of file types.” 的原文，但尚未入 candidate_evidence。
2. **Upscayl 的维护状态**：官方 release feed 最新为 v2.15.1（2024-12-25），最新提交 2026-03-27；需要查看官方 issue/公告/维护者说明，确认不是停更或仅维护。若确认正在维护，再补中文和字段后可能升 READY。
3. **Upscayl 中文界面**：只有第三方报道/教程，官方本地化文件/下载页未确认；正式入库前宜补官方截图或实测。其云端价格也未确认。
4. **Krita 版本命名**：官方下载页主下载显示 5.3.5，GitHub release feed 同日出现 v6.0.5.1；最好向官方发布渠道确认当前稳定版/分支，避免正式工具记录版本写错。这不影响其产品身份或提交活跃。
5. **Stirling PDF 许可/价格细则**：当前 `license=MIT` 过度简化；官方为开放核心，部分目录单独条款。免费额度和付费团队计划还在变化；中文 OCR 的真实准确率未实测。
6. **HandBrake 许可细节**：官方文档说 GPLv2；仓库 LICENSE 表示大部分 GPLv2、少数文件另有许可。`license` 字段建议加注释，不要只写 “GPL”。
7. **中文界面的一手体验**：LocalSend、LosslessCut、HandBrake、Upscayl 的中文界面/中文教程主要来自第三方教程或官方旧新闻；没有逐屏安装验证。Krita 已有官方中文资料；calibre 官方中文手册可见。
8. **中国内地网络/应用商店**：本轮能访问官网，但没有在中国内地网络、各安卓/iOS 商店逐项实测下载速度、账号、支付或可用性；不声称“无任何访问障碍”。
9. **量化采用信号**：除了 calibre 官方 About 自述“300 万活跃安装”（vendor claim，未独立核实）外，本轮没有使用 Stars、下载量、付费用户或市场规模数字。官方仓库持续提交、发布和第三方教程只能作为采用/维护的弱至中等信号。
10. **价格/合规**：Stirling PDF 的开放核心、HandBrake 的例外许可、Stirling/Krita 的付费应用商店版本，以及 Upscayl 云端服务的条款都需要在展示时明确；未做完整隐私政策和跨境数据审查。
11. **没有安装/性能测试**：本轮是资料核验，不是下载安装、中文 OCR、GPU 放大、完整转码或矢量编辑的实操评测；这些要在批准后/教程阶段补。
12. **无来源过时/矛盾的确证**：主要资料都在 2026-12-15 访问；但 Krita 版本标签有差异，Stirling 许可表述、HandBrake 的“GPL”精度问题已在上面列明。未发现需要推翻身份的其他矛盾。

## 第五部分：审批操作说明（仅说明，本轮未执行）

### 5.1 建议 Human 怎么做

- **建议批准（READY，6 个）**：
  - LocalSend `cand-682daae8`
  - Stirling PDF `cand-d992d163`
  - LosslessCut `cand-cb072760`
  - HandBrake `cand-97754551`
  - Inkscape `cand-4c39febc`
  - Krita `cand-1697b624`
- **保持 pending、先补资料（CONDITIONAL，2 个）**：
  - calibre `cand-c44d7795`
  - Upscayl `cand-c7c1f4c4`
- **暂缓（HOLD）：无。**
- **不建议收录（REJECT_RECOMMENDATION）：无。**

### 5.2 如 Human 同意，下一步调用现有审核流程的什么操作

1. **先补字段**：第四部分 4.1 的“必须”项（LocalSend license；Stirling license；LosslessCut license；HandBrake platforms/license；Inkscape repo_url；Krita repo_url/platforms/license，以及 calibre/Upscayl 若日后升级为 READY 所需字段）需由 Human 授权的字段补全/后续采集流程写入候选的 `proposed_json`。**本轮没有执行**，也不建议绕过审核用直接 SQL 写入或私下改数据库；当前系统没有通用的候选字段编辑表单，若没有这个步骤，直接批准会把缺字段的当前记录带到正式工具中。
2. **在 `/review?status=pending_review` 打开候选详情**：逐个核对上面卡片。页面会展示候选证据、来源快照、审核操作。
3. **对 6 个 READY（字段已补正后）使用现有“批准并入库”操作**：即 `POST /candidates/<candidate_id>/approve` 表单（现有审核流程），可写一条审核备注，例如 `MVP-2.1 R2：最终核验 READY，按第四部分补正字段后批准`。这 8 个候选当前都没有 `duplicate_of_tool_id` / `duplicate_of_candidate_id`，所以不需要 `confirm_duplicate`；无需使用 merge。系统会在事务中把该候选的 verified evidence 写入正式 evidence，并创建正式工具。
4. **calibre / Upscayl 不做 approve**：继续保留 `pending_review`；先补官方原文 evidence、字段和维护/中文证据，然后在下一轮复核中再提议批准（不要把本报告的 CONDITIONAL 当作批准）。
5. **本轮审批包不调用任何写操作**：`execution_authorized:false`。没有 `/approve`、`/reject`、`/merge`、`/recheck` 被调用，也没有改任何状态；Human 才是实际审核人。

### 5.3 审批前的最后检查

- 8 个候选 ID 必须保持当前值；8 个状态仍是 pending_review（本轮开始及结束都核实）。
- 当前 30 个 pending、1 approved、1 merged、15 正式工具、39 正式 evidence 不变。
- 在 Human 决定前，不创建正式工具、不写 evidence、不改审核历史。
- 如 Human 批准其中部分：批准后按正常流程 `/match` 会使用新增工具；未批准的候选继续不参与 `/match`。

---

**本轮结论：6 个 READY 可进入批准前字段补正/审核；2 个 CONDITIONAL 保持 pending；0 HOLD；0 REJECT_RECOMMENDATION。没有执行任何审批。**

---

## 附：只读保护核验（R2 结束时）

- **数据库**：开始前的全表内容摘要（含业务表、candidate evidence/event、attempts）与结束时 **完全相同**（SHA-256 `103e910429300b816ba90d1ea7f3512466b296aa2c81ca30916f632117f8d384`）；没有业务数据被写。
- **候选**：32 个候选仍为 `pending_review 30 / approved 1 / merged 1`；8 个目标 `cand-682daae8`、`cand-d992d163`、`cand-cb072760`、`cand-97754551`、`cand-4c39febc`、`cand-1697b624`、`cand-c44d7795`、`cand-c7c1f4c4` 都仍是 `pending_review`，其余 22 个 pending 未变。
- **正式数据**：15 tools / 5 opportunities / 5 relations / 39 evidence，未变；candidate_evidence 155、candidate_events 35、ingest_attempts 41，未变。
- **数据库完整性**：`PRAGMA integrity_check = ok`；`PRAGMA foreign_key_check` 0 行。
- **Git**：HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd` 未变；`main`；开始 112 → 结束 **114** 条工作区路径，**staged 0**；状态差异只有本轮新增的这两份文件：`mvp2/MVP2_1_FIRST_BATCH_APPROVAL_REPORT.md`、`mvp2/acceptance/mvp2_1-first-batch-approval-proposal.json`；没有修改产品代码、原有评估报告、既有验收文件、候选/业务数据。
- **没有执行** git commit、push、reset、clean、分支切换、候选 approve/reject/merge/recheck；也没有进行任何数据库写入。**本轮结束，等待 Human 审批。**
