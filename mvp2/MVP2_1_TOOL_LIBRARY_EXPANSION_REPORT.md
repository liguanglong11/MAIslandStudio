# MAIsland Studio — MVP-2.1 真实工具库扩充与增长闭环验证报告

执行日期：2026-12-15（Asia/Shanghai）  
结论：**PASS（本轮发现、采集、核验、送审范围）**。现有 `/collect` 流程新增 **30 个真实官网来源候选**，五方向各 6 个；**30/30 仍为 `pending_review`**，**145 条 candidate_evidence 全部 verified**，没有自动批准、自动拒绝、没有新建正式工具、没有把 pending 候选送入 `/match`。

实际采集时间：12:49:56–12:57:53 +08；最终回归验收完成于约 13:02 +08。机器可读逐候选记录：[acceptance/mvp2_1-expansion.json](acceptance/mvp2_1-expansion.json)。

## 一、数量口径（不要把发现、采集、核验、待审核混在一起）

| 阶段 | 数量 | 说明 |
|---|---:|---|
| 初始线索 | 30 | 五个方向各 6 个，来自任务给出的发现方向；每个都先用真实官方 URL 做 preflight |
| 补充评估的替代 | 8 | 因 GitHub API 429 后评估的同方向替代；实际选用 3 个，其余 5 个未入选 |
| 已发现/已评估合计 | **38** | 30 初始 + 8 补充；这不是“已采集”数 |
| 实际 `/collect` 尝试 | **37** | 初始 30 次（23 成功 + 7 个 GitHub API 429）+ 官网重试 4 次（4 成功）+ 替代 3 次（3 成功） |
| 新增已采集并核验的候选 | **30** | 全部 30 个最终 candidate |
| 新增 candidate_evidence | **145** | verified **145 / 145**；30 个候选来源均 HTTP 200 |
| 新增 pending_review 候选 | **30** | pending **30/30**；新增 approved / rejected / merged 都为 **0** |
| 新增正式 tools / 正式 evidence | **0 / 0** | 进入正式库仍需 Human 在 `/review` 逐条审核 |

方向分布（实际新增 pending）：**A 6、B 6、C 6、D 6、E 6**。证据分布：27 个候选各 5/5，Ollama 4/4，HandBrake 4/4，Hoppscotch 2/2；平均 4.83 条/候选。没有用占位或凑数候选降低 evidence 门槛。

## 二、执行前基线、现有功能与数据保护

- Git：`main`，HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，`git status --porcelain=v1 -uall` **109 条路径**，staged 0。已保存完整 status 清单（ignored `.tmp/`）。
- 数据库基线：**15 tools / 5 opportunities / 5 relations / 39 evidence / 2 tool_candidates / 10 candidate_evidence / 5 candidate_events / 4 ingest_attempts**。两个历史候选分别 `approved`（GitHub Mermaid）和 `merged`（官网 Mermaid）；正式库 15 个工具，Mermaid 只有 1 行且已合并两个来源，不能重复创建。
- `.env.local` 存在且已 gitignored；未读取、未修改、未输出密钥。
- 写入前用 SQLite backup API 创建 **`.data/backups/mvp0.pre-mvp2_1.20261215.sqlite`**（245,760 bytes，SHA-256 `690e6fd33a7d41ad9a512cf8df88b500310033363b6e7ba522240561304efffc`，`integrity_check=ok`，15/5/5/39）。
- 复用的现有能力：`/collect` 官网 URL 采集；现有 qwen4-max LLM 整理与严格 shape 校验；现有 quote 原文精确子串校验（`candidate_evidence.verification_status`）；现有 `findDuplicate`；现有 SQLite 候选/证据/事件/尝试表；`/review` 页面与候选详情；`/match` 的 `buildCatalog` 与 evidence 校验；既有测试。没有新增爬虫/架构/依赖，没有改数据库 schema。
- 本轮只新增 2 个文档/验收文件；`mvp1/acceptance/http-acceptance.json` 被重跑验收刷新了时间。没有产品代码改动。

## 三、发现渠道与筛选依据

- 从任务给出的五个方向与项目线索出发，再用真实官方站点核实是否可访问、是否有具体可描述的用途。没有用 GitHub Stars、榜单排名作为质量门槛，也没有把“星数高”当成真实需求。
- 30 个最终候选的官方站点在采集时均为 HTTP 200；另在采集后独立再次 GET，**30/30 仍为 200**。同时核对了 **30/30 官方代码仓库**（29 GitHub + 1 GitLab）：仓库链接可访问，并读取公共 `commits.atom` / GitLab commits API（不占 GitHub API 配额）得到最新提交/活动日期，范围 **2026-03-27 至 2026-12-15**。
- 维护信号较弱/较久未更新、需人工优先看的三个：Whisper（最新提交 2026-08-31）、Upscayl（2026-03-27）、DevToys（2026-09-29）；其余大多数在 2026-12 仍有提交。这里的“最新提交”只作为公开维护线索，不等于质量保证，也没有对所有项目的版本发布节奏做完整审计。
- 需求信号是“公开产品能力 + 明确用户任务”的判断（如表下所列），不是量化市场调研；本轮没有引用国内榜单数字或虚构下载量/GitHub 星数。是否适合普通用户与部署门槛在每行明确标注。

## 四、30 个候选逐项（名称、分类、官网、GitHub、证据、理由）

> 表内名称、分类来自候选的 `proposed_json`；`verified` 为 verified/total candidate_evidence；最新提交来自官方代码仓库公开提交 feed（日期为 UTC 或 GitLab 返回日期截取）。
> **†** = 这 11 个候选的 `proposed_json.repo_url` 没有在官网采集时回填（模型只给了 null）；其官方 GitHub/GitLab 地址在发现阶段独立确认、链接 HEAD/feed 可访问，源码链接也已出现在来源快照的 GitHub 链接信息里。它们并没有被自动写入或批准，人工审核时可核实。Inkscape 的官方源码在 GitLab（无官方 GitHub）。19 个候选已把 repo_url 存在候选记录中。
> 表格中的“候选”是待审核记录，不是正式工具；主库 tools 仍为 15。


### A — AI 与办公效率（6 个，均为 pending）

| 候选（ID）·候选分类 | 官网 / 官方源码 | verified | 最新提交 | 入选理由、需求信号与适用/门槛 |
|---|---|---:|---|---|
| **n8n**<br>`cand-8eddf62b`<br>开发工具 | [官网](https://n8n.io/)<br>[GitHub](https://github.com/n8n-io/n8n) | 5/5 | 2026-12-15 | **任务**：AI 工作流与自动化 / 低代码系统集成<br>**需求信号**：把表单、邮件、API、数据库、即时通讯与 LLM 连成自动化流程，减少跨系统重复操作；既可用可视化流程，也可在流程中写代码。<br>**适用/门槛**：个人自动化搭建者、小团队和开发人员；可自托管或云，部署/复杂流程需要技术能力。 |
| **Dify**<br>`cand-6ec438c4`<br>开发工具 | [官网](https://dify.ai/)<br>[GitHub](https://github.com/langgenius/dify) | 5/5 | 2026-12-15 | **任务**：AI Agent、工作流编排与 RAG 知识库平台<br>**需求信号**：团队想用可视化方式搭一个基于自有文档的 AI 应用/流程，同时保留模型、插件和部署选择。<br>**适用/门槛**：AI 应用搭建者、产品/研发小团队；云和企业版收费，自托管需 Docker/运维。 |
| **Open WebUI**<br>`cand-99819551`<br>开发工具 | [官网](https://openwebui.com/)<br>[GitHub](https://github.com/open-webui/open-webui) | 5/5 | 2026-12-07 | **任务**：本地/自托管多模型 AI 聊天界面<br>**需求信号**：想给本地 Ollama 或兼容 API 一个统一聊天、语音、检索界面，同时掌握数据留在哪里的主动权。<br>**适用/门槛**：本地 LLM 用户、小团队；需要自托管和基础运维。 |
| **MinerU** †<br>`cand-83140757`<br>数据与后端 | [官网](https://mineru.net/)<br>[GitHub](https://github.com/opendatalab/MinerU) | 5/5 | 2026-12-14 | **任务**：PDF/Office/扫描件结构化解析，面向 RAG 与 Agent<br>**需求信号**：论文、表格、扫描 PDF 转 Markdown/JSON/LaTeX 时，减少人工 OCR 和格式整理。<br>**适用/门槛**：偏开发者/研究人员和知识库建设者；可能需要 Python/GPU 环境。 |
| **AnythingLLM**<br>`cand-4ac04bc6`<br>办公效率 | [官网](https://anythingllm.com/)<br>[GitHub](https://github.com/Mintplex-Labs/anything-llm) | 5/5 | 2026-12-14 | **任务**：本地私有知识库与文档问答助手<br>**需求信号**：个人/小团队想对内部文档做问答、会议摘要和 Agent 任务，又不想把资料发到公共云。<br>**适用/门槛**：个人和资源有限的自托管团队；本地模型占用硬件。 |
| **Ollama**<br>`cand-6b893d1b`<br>开发工具 | [官网](https://ollama.com/)<br>[GitHub](https://github.com/ollama/ollama) | 4/4 | 2026-12-15 | **任务**：本地/云端运行开源 LLM 的模型运行器<br>**需求信号**：希望在离线或隐私场景下运行本地模型，或为本地工具提供统一的模型调用接口。<br>**适用/门槛**：技术用户、开发者为主；需要合适的内存/GPU，不是完整聊天办公套件。 |

### B — 自媒体与内容创作（6 个，均为 pending）

| 候选（ID）·候选分类 | 官网 / 官方源码 | verified | 最新提交 | 入选理由、需求信号与适用/门槛 |
|---|---|---:|---|---|
| **Whisper**<br>`cand-0dda0593`<br>媒体工具 | [官网](https://openai.com/index/whisper/)<br>[GitHub](https://github.com/openai/whisper) | 5/5 | 2026-08-31 | **任务**：多语言自动语音识别（ASR）<br>**需求信号**：播客、采访、课程和视频需要文字稿或字幕底稿，想按需转录而非只用商业在线服务。<br>**适用/门槛**：开发者/技术型创作者；原版 Whisper 是模型和代码，需 Python 和算力，不是完整字幕编辑器。 |
| **LosslessCut**<br>`cand-cb072760`<br>媒体工具 | [官网](https://losslesscut.app/)<br>[GitHub](https://github.com/mifi/lossless-cut) | 5/5 | 2026-12-14 | **任务**：无损视频/音频剪切、合并与轨道提取<br>**需求信号**：快速剪掉录屏片段、广告或多余头尾，希望不重新编码、保留原始画质。<br>**适用/门槛**：自媒体、视频创作者、普通用户；高级剪辑仍需完整编辑器，剪切点受关键帧影响。 |
| **Kdenlive** †<br>`cand-9a254c9b`<br>媒体工具 | [官网](https://kdenlive.org/)<br>[GitHub](https://github.com/KDE/kdenlive) | 5/5 | 2026-12-14 | **任务**：开源多轨非线性视频编辑（含字幕/调色/特效）<br>**需求信号**：预算有限的自媒体或小团队需要在桌面完成长视频、字幕、音频和调色剪辑。<br>**适用/门槛**：视频创作者和剪辑爱好者；功能较复杂，有学习曲线。 |
| **HandBrake**<br>`cand-97754551`<br>媒体工具 | [官网](https://handbrake.fr/)<br>[GitHub](https://github.com/HandBrake/HandBrake) | 4/4 | 2026-12-14 | **任务**：视频转码、压缩与格式兼容转换<br>**需求信号**：视频太大难发送，或播放器/设备不兼容时，需要开源跨平台转码工具和预设。<br>**适用/门槛**：普通用户到视频爱好者；转码耗时，压缩/转码有损需选参数，不做精细剪辑。 |
| **OpenShot Video Editor** †<br>`cand-a2c93bdf`<br>媒体工具 | [官网](https://www.openshot.org/)<br>[GitHub](https://github.com/OpenShot/openshot-qt) | 5/5 | 2026-12-12 | **任务**：开源视频剪辑：多轨、字幕、关键帧、特效<br>**需求信号**：想用免费桌面工具完成教程、社媒短视频或带标题的视频；4.3 版本开始有 GPU 加速。<br>**适用/门槛**：入门/中级剪辑者、预算有限的小团队；复杂项目体验受硬件和工程复杂度影响。 |
| **Shotcut** †<br>`cand-34d5570d`<br>媒体工具 | [官网](https://shotcut.org/)<br>[GitHub](https://github.com/mltframework/shotcut) | 5/5 | 2026-12-15 | **任务**：跨平台开源视频编辑器，原生支持大量 FFmpeg 格式<br>**需求信号**：素材来自不同手机/设备且格式混杂时，希望不先转码直接在同一时间线剪辑到 4K。<br>**适用/门槛**：想要免费本地剪辑的个人创作者和小团队；高级工作流需学习。 |

### C — 图片、视频与设计（6 个，均为 pending）

| 候选（ID）·候选分类 | 官网 / 官方源码 | verified | 最新提交 | 入选理由、需求信号与适用/门槛 |
|---|---|---:|---|---|
| **Inkscape** †<br>`cand-4c39febc`<br>图像设计 | [官网](https://inkscape.org/)<br>[GitLab](https://gitlab.com/inkscape/inkscape) | 5/5 | 2026-12-10 | **任务**：开源矢量图编辑：SVG、贝塞尔曲线、文字、扩展<br>**需求信号**：做 Logo、图标、流程图、海报和印刷矢量稿时，想避免订阅式设计软件。<br>**适用/门槛**：设计师、学生、预算有限的创作者；无官方 GitHub，源码在 GitLab。 |
| **Penpot** †<br>`cand-86af344a`<br>视觉协作 | [官网](https://penpot.app/)<br>[GitHub](https://github.com/penpot/penpot) | 5/5 | 2026-12-14 | **任务**：开源 UI/UX 设计、原型与设计系统协作<br>**需求信号**：小团队需要类似 Figma 的界面设计/原型能力，并重视开放格式与自托管。<br>**适用/门槛**：UI/UX 设计师、产品小团队；自托管需运维，插件生态相对较小。 |
| **Upscayl** †<br>`cand-c7c1f4c4`<br>图像设计 | [官网](https://upscayl.org/)<br>[GitHub](https://github.com/upscayl/upscayl) | 5/5 | 2026-03-27 | **任务**：本地 AI 图像超分辨率放大与增强<br>**需求信号**：低清头像、老照片、素材想放大 4×/16×，又不想上传图片到云端。<br>**适用/门槛**：普通图片用户到设计/摄影爱好者；本地 GPU 要求与处理时间视硬件而定。 |
| **Comfy**<br>`cand-a533ab31`<br>图像设计 | [官网](https://comfy.org/)<br>[GitHub](https://github.com/Comfy-Org/ComfyUI) | 5/5 | 2026-12-15 | **任务**：ComfyUI 节点式生成式图像/视频工作流<br>**需求信号**：创作者想自由组合模型与节点做定制视觉生成管线；官方现名为/常用名为 Comfy。<br>**适用/门槛**：高级创作者/技术型视觉用户；需本地 GPU/模型和节点工作流知识，门槛较高。 |
| **Krita** †<br>`cand-1697b624`<br>图像设计 | [官网](https://krita.org/en/)<br>[GitHub](https://github.com/KDE/krita) | 5/5 | 2026-12-14 | **任务**：开源数字绘画（笔刷、图层、动画）<br>**需求信号**：插画、漫画、概念设计个人创作者想用免费开源桌面软件完成绘制。<br>**适用/门槛**：插画师/爱好者；需要手绘基础，不是自动 AI 生成工具。 |
| **darktable**<br>`cand-470f9d53`<br>图像设计 | [官网](https://www.darktable.org/)<br>[GitHub](https://github.com/darktable-org/darktable) | 5/5 | 2026-12-14 | **任务**：RAW 摄影工作流与图库管理<br>**需求信号**：摄影爱好者要管理、显影 RAW 并做非破坏性调色，想用开源替代订阅式方案。<br>**适用/门槛**：摄影用户；学习曲线较高，不是一键修图软件。 |

### D — 开发者工具（6 个，均为 pending）

| 候选（ID）·候选分类 | 官网 / 官方源码 | verified | 最新提交 | 入选理由、需求信号与适用/门槛 |
|---|---|---:|---|---|
| **Bruno**<br>`cand-ea22869c`<br>开发工具 | [官网](https://www.usebruno.com/)<br>[GitHub](https://github.com/usebruno/bruno) | 5/5 | 2026-12-14 | **任务**：本地优先、Git 原生 API 客户端<br>**需求信号**：开发/测试团队想用 REST/GraphQL/gRPC/WebSocket 调试接口，并把 API 集合随 Git 评审，避免云账号依赖。<br>**适用/门槛**：API 开发者、测试工程师和小团队；高级企业集成/协作有授权限制。 |
| **Playwright**<br>`cand-6e7702a7`<br>开发工具 | [官网](https://playwright.dev/)<br>[GitHub](https://github.com/microsoft/playwright) | 5/5 | 2026-12-15 | **任务**：跨浏览器端到端自动化测试<br>**需求信号**：Web 团队要做可重复的回归测试，或用 Playwright 驱动浏览器自动化。<br>**适用/门槛**：QA/前端/开发者；需要编程和测试基础设施，不是普通消费者工具。 |
| **uv**<br>`cand-e71ae642`<br>开发工具 | [官网](https://docs.astral.sh/uv/)<br>[GitHub](https://github.com/astral-sh/uv) | 5/5 | 2026-12-14 | **任务**：高速 Python 包/项目管理与 Python 版本管理<br>**需求信号**：Python 开发时希望依赖安装更快、环境/锁文件/脚本/CLI 工具管理统一。<br>**适用/门槛**：Python 开发者；命令行工具，非 Python 项目不适用。 |
| **Ruff**<br>`cand-44f85ff1`<br>开发工具 | [官网](https://docs.astral.sh/ruff/)<br>[GitHub](https://github.com/astral-sh/ruff) | 5/5 | 2026-12-15 | **任务**：Rust 实现的快速 Python linter/formatter<br>**需求信号**：Python 项目想减少 lint/format 等待、统一代码风格并自动修复。<br>**适用/门槛**：Python 开发者/CI 团队；只覆盖 Python 代码。 |
| **DevToys**<br>`cand-00b538ee`<br>开发工具 | [官网](https://devtoys.app/)<br>[GitHub](https://github.com/DevToys-app/DevToys) | 5/5 | 2026-09-29 | **任务**：开源跨平台开发者离线工具箱<br>**需求信号**：日常 JSON/文本/编码/格式转换/生成等小任务多，不想开一串线上网页或联网工具。<br>**适用/门槛**：开发者；本候选来自官网，含 30 个离线工具，桌面/CLI。 |
| **Hoppscotch** †<br>`cand-3d338b6f`<br>开发工具 | [官网](https://hoppscotch.io/)<br>[GitHub](https://github.com/hoppscotch/hoppscotch) | 2/2 | 2026-11-27 | **任务**：开源 API 开发生态与轻量请求构造<br>**需求信号**：需要快速构造、发送 API 请求的开发者或接口测试用户。<br>**适用/门槛**：开发者；本次从官网短文本只得到 2 条 verified evidence，信息较少，需人工优先核对。 |

### E — 文件与日常效率（6 个，均为 pending）

| 候选（ID）·候选分类 | 官网 / 官方源码 | verified | 最新提交 | 入选理由、需求信号与适用/门槛 |
|---|---|---:|---|---|
| **LocalSend**<br>`cand-682daae8`<br>系统工具 | [官网](https://localsend.org/)<br>[GitHub](https://github.com/localsend/localsend) | 5/5 | 2026-12-14 | **任务**：局域网跨平台文件秒传<br>**需求信号**：手机↔电脑或同办公室多设备传文件，不想依赖云盘、账号或外网。<br>**适用/门槛**：普通用户；需同一局域网和防火墙允许设备发现，不是远程云传输。 |
| **Syncthing**<br>`cand-6c811e1a`<br>系统工具 | [官网](https://syncthing.net/)<br>[GitHub](https://github.com/syncthing/syncthing) | 5/5 | 2026-12-14 | **任务**：点对点持续文件同步<br>**需求信号**：多台设备要持续同步资料，又希望数据不经过中心云服务器。<br>**适用/门槛**：个人/小团队自托管用户；初次配置设备 ID/网络发现，需注意冲突和耗电。 |
| **calibre** †<br>`cand-c44d7795`<br>知识管理 | [官网](https://calibre-ebook.com/)<br>[GitHub](https://github.com/kovidgoyal/calibre) | 5/5 | 2026-12-14 | **任务**：电子书库管理、转换与阅读<br>**需求信号**：大量 EPUB/PDF/电子书需要统一管理、元数据和格式转换。<br>**适用/门槛**：电子书爱好者和重度阅读用户；桌面软件，界面较传统。 |
| **Pandoc** †<br>`cand-6b2313d0`<br>办公效率 | [官网](https://pandoc.org/)<br>[GitHub](https://github.com/jgm/pandoc) | 5/5 | 2026-12-14 | **任务**：通用文档格式转换（Markdown、Word、LaTeX、EPUB、HTML 等）<br>**需求信号**：技术文档/教程要一次写好并批量转成多种格式，或用模板和引文管理排版。<br>**适用/门槛**：技术写作者/开发者/研究人员；CLI 和 Haskell 库，非图形界面初学者工具。 |
| **Stirling PDF**<br>`cand-d992d163`<br>办公效率 | [官网](https://www.stirling.com/)<br>[GitHub](https://github.com/Stirling-Tools/Stirling-PDF) | 5/5 | 2026-12-15 | **任务**：自托管 PDF 编辑与文档自动化，100+ 工具<br>**需求信号**：大量 PDF 需要合并、拆分、OCR、压缩、签名或脱敏，又不想把敏感文件上传公共在线工具。<br>**适用/门槛**：个人和团队的办公/信息安全场景；Docker 自托管有运维成本，部分功能为开放核心付费能力。 |
| **Gotenberg**<br>`cand-a6087269`<br>开发工具 | [官网](https://gotenberg.dev/)<br>[GitHub](https://github.com/gotenberg/gotenberg) | 5/5 | 2026-12-14 | **任务**：Docker 化 PDF 转换/处理 API<br>**需求信号**：应用或小团队想把网页、HTML、Office 批量转 PDF 并需要合并、签名、校验等自动化服务端能力。<br>**适用/门槛**：开发/运维向，需要 Docker 和接口集成；不适合当作普通用户桌面办公软件。 |

> 名称备注：`Comfy` 是官网当前品牌，围绕 ComfyUI 工作流（也可识别人称 ComfyUI）；`OpenShot Video Editor` 是候选正式名；`darktable`、`calibre` 按候选原名保留小写。候选官网的正式 URL 以 `proposed_json.official_url` 为准；部分是从原提交 URL 301 重定向后的 final URL（如 LosslessCut → losslesscut.app，Stirling PDF → www.stirling.com）。

## 五、未采集、未入选项目及原因

### 5.1 初始线索中未成功采集（3 个）

初始 30 个线索中，7 个 GitHub URL 的采集被 GitHub 公共 API **HTTP 429** 拒绝（当时 rate_limit 显示 core remaining=0，reset 2026-12-15T05:37:15Z；本机没有 `GITHUB_TOKEN/GH_TOKEN/GITHUB_PAT` 环境变量，也没有使用任何未授权 token）。其中 4 个改走官方网站后成功（Ollama、HandBrake、Krita、Hoppscotch），以下 3 个未进入候选：

| 项目 | 尝试的官方来源 | 结果/原因 | 是否创建候选 |
|---|---|---|---|
| Subtitle Edit | `https://www.nikse.dk/subtitleedit`、`https://github.com/SubtitleEdit/subtitleedit` | 官网 https 初试 NETWORK；http/路径大小写变体返回 EMPTY_CONTENT（无法提取正文）；GitHub API 429 | 否 |
| FunASR | `https://github.com/modelscope/FunASR` | GitHub API 429；未找到/未采用其他已确认可采集的官方入口 | 否 |
| Blender | `https://www.blender.org/`、`https://github.com/blender/blender` | 官网站点 HTTP 403；GitHub API 429 | 否 |

这意味着 B 方向虽然用 6 个候选补齐，**专用字幕编辑器/中文 ASR 的覆盖仍偏弱**：B 现有 Whisper 负责转写，LosslessCut/HandBrake/Kdenlive/OpenShot/Shotcut 主要覆盖剪辑与转码；Subtitle Edit 与 FunASR 因上述原因没有 pending。请 Human 后续优先补这两个缺口。另外，Unsloth 等未在本轮逐项评估的其他任务线索不声称已检查；A 方向先用前 6 个已可描述、证据充分的候选。

### 5.2 补充评估但未入选（5 个）

为在 GitHub API 限流下补足 B/C 方向，实际对下列官网做了 fetch preflight；没有为它们创建候选：

| 备选 | 方向 | 官网 preflight | 未入选原因 |
|---|---|---|---|
| Buzz | B | 403 | 官网不可访问，未采用 GitHub API 重试 |
| FFmpeg | B | 200 | 可用；偏 CLI/开发者底层处理，B 先选了两个面向普通用户的视频编辑器，未占本轮 30 名额 |
| RawTherapee | C | 200 | 可用；类似 RAW 工具已有 darktable，避免同一细分重复占位 |
| OpenSCAD | C | 200 | 可用；偏程序化 3D CAD，相对目标人群较窄，未占本轮名额 |
| Pencil2D | C | 200 | 可用；与 C 的绘图/图像定位有重叠，未占本轮名额 |

补充后实际选用并将 pending 的 3 个替代是 **OpenShot（B）、Shotcut（B）、darktable（C）**；它们同样经过真实官网 `/collect`、AI 整理和 quote 核验，不是手工捏造的候选。

### 5.3 其他未完成项

- 没有自动补采 GitHub 仓库元数据：因为 API 配额为 0，未等待 reset，也没绕过限制；最终 30 个新候选的 `source_kind` 均为 `official_website`，没有新增 GitHub 来源候选。
- 没有自动批准、拒绝或合并任何新候选；不会替 Human 做入库决定。没有开展额外架构/爬虫开发。
- 没有声称所有 30 个都适合所有人：Comfy、MinerU、Gotenberg、Dify 自托管等门槛较高，表中已逐一注明。

## 六、采集与证据核验结果

- 正式流程：POST `/collect` → 真实 HTTP(GET/follow) 抓取官网 → 保存来源标题/URL/HTTP状态/抓取时间/SHA-256/正文快照 → 复用 qwen4-max 整理 → 服务端 shape 校验 → candidate_evidence 的 quote 对来源快照做精确子串核验 → 创建 `pending_review` 候选；未批准、未写正式 `evidence`。所有成功采集均通过现有 `/collect`，没有绕过。
- 30/30 候选 `source_http_status=200`、`source_content_sha256` 非空、`status=pending_review`。
- **145 条 candidate_evidence 全部 `verified`**；另外用 `snapshotSearchText` + `isQuoteInSource` 独立重算：**145 条 verified 的 quote 都在各自候选来源快照中，mismatch=0**；`verified_at` 全部非空。没有用 HTTP 200 替代内容核验，没有把 AI claim/summary 当成 quote。
- 每候选证据：27 个 5/5、Ollama 4/4、HandBrake 4/4、Hoppscotch 2/2。Hoppscotch 来自官网短文本，仅 2 条 verified，已明确标注为“需人工优先核对”，没有凑到 5 条而放宽标准。
- 30 个候选的 `duplicate_of_tool_id`、`duplicate_of_candidate_id`、`duplicate_reason` 全部为 NULL（**0 个新增重复标记**）；候选名/URL 无重复，且工具库仍然只有一条 Mermaid、一个正式库 15 个工具。每个候选只创建一次；没有同一工具的第二个来源候选。已有的 Mermaid approved/merged 历史未被新候选改写。
- 所有新增候选状态：`pending_review` 30，`approved` 0，`rejected` 0，`merged` 0。历史两个候选状态保持 approved 1 / merged 1。候选事件只追加了新候选的 `created` 事件（30 条），旧 5 条完整保留。
- 新 `ingest_attempts`：30 success + 7 failed（操作日志按现有尝试表记录）；没有因为失败而偷偷补写候选。

## 七、数据库前后统计

| 项目 | 执行前（备份） | 执行后（主库） | 变化 |
|---|---:|---:|---:|
| tools | 15 | **15** | 0 |
| opportunities | 5 | 5 | 0 |
| tool_opportunities | 5 | 5 | 0 |
| evidence（正式） | 39 | **39** | 0 |
| tool_candidates | 2 | **32** | **+30** |
| candidate_evidence | 10 | **155** | **+145** |
| candidate_events | 5 | **35** | +30（新候选 created） |
| ingest_attempts | 4 | **41** | +37（30 success + 7 fail） |
| candidate status：pending / approved / merged | 0 / 1 / 1 | **30 / 1 / 1** | +30 pending |
| 新候选 | 0 | **30** | 30 |
| 新候选 verified evidence | 0 | **145** | 145 |

保留性核对：全部现有 15 个 tools 行、全部 39 条 evidence 行、旧两个 tool_candidates 行、旧 candidate_evidence、旧 candidate_events（前 5 条）与备逐字段比较 **完全相同**；没有删除或修改旧工具、机会、关联、evidence、审核历史。`PRAGMA integrity_check=ok`，`PRAGMA foreign_key_check` 0 行。主库备份可回退至 pre-mvp2_1 快照；旧 pre-mvp2-merge、pre-mvp2 备份仍在。

## 八、实际页面与 /match 验收

- `GET /review?status=pending_review`：HTTP 200，页面含 `待审核 (30)`，30 个新候选名称全部出现。逐个 `GET /candidates/:id`：**30/30 HTTP 200**，每个页面显示自己的 `当前 verified N/N` 与“候选证据”，候选详情/来源快照可读。
- 正式 catalog：`buildCatalog(db)` 仍 **15** 条；不包含任何新 pending 名称；pending 未参与 `/match`。真实 qwen4-max 探针（需求：“我想找一个能连接 API 和第三方应用、把重复工作自动化的工作流工具。”）返回 HTTP 200、**0 个候选工具**、显示“资料不足”。其结构化推荐未包含 n8n；一次请求的自由文本解释里模型曾自行提到 n8n 这个词，但候选卡片仍为 0——因此本报告只声称“未作为候选项推荐”，不声称模型自由文本永远不出现某个品牌名。工具级隔离由 `buildCatalog`（15）与现有测试保证。
- 既有 `/match` 的固定验收仍通过：`node mvp1/tests/acceptance.mjs` **7/7**，真实 qwen4-max，`checked_at=2026-12-15T05:02:28.618Z`；原有 Obsidian 推荐与库外“资料不足”仍正常。该验收脚本的 count 断言已在前一轮改为和当前 DB 对照，本轮继续通过。
- 旧页面 `/tools`、`/tools/excalidraw`、`/opportunities` 等仍 200；没有改动匹配/推荐代码。

## 九、测试与完整性

- `pnpm test`：**90/90 PASS，0 fail**（83 项既有测试 + 7 项 merge 测试；本轮是数据任务，不新增代码测试）。
- `node mvp0/tests/acceptance.mjs`：**11/11 PASS**。
- `node mvp1/tests/acceptance.mjs`：**7/7 PASS**（real LLM，时间见上）。
- 独立重新计算 quote 子串：145/145，mismatch 0；来源 HTTP 200：采集时 30/30、独立复查 30/30。
- `/review` 与 30 个详情页面：30/30 正常；pending 统计 30。
- SQLite `integrity_check=ok`；`foreign_key_check` 0；没有 schema 迁移。
- 未覆盖/不能由本轮测试证明的内容：本轮的“需求信号”是定性判断，不是量化用户调研；公开仓库最新提交只支持维护活跃的初步信号，不是发布质量审计；本轮没有对 30 个来源做新的 AI 重新提取/人工重新核验，不把 quote 匹配当事实真实性的完整验证；没有对候选执行批准/拒绝。

## 十、Git、文件与密钥保护

- 开始时 `main`、HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、status 109 条路径、staged 0。
- 本轮结束：同一 HEAD/分支，**status 111 条路径**（新增本报告与 `mvp2/acceptance/mvp2_1-expansion.json`），**staged 0**；基线 109 条路径无缺失。相对开始只新增 2 个文档/验收文件，并刷新 `mvp1/acceptance/http-acceptance.json` 这一既有验收产物的时间/结果；没有产品源码改动、没有 schema/依赖变更。
- 没有 commit、push、分支切换、reset、clean 或 Clean Release。`.env.local` 未改/未跟踪/未泄露；未读取其值到输出。所有本地生成中间文件在 ignored `.tmp/`，数据库与备份在 ignored `.data/`。
- 主库写入前已备份 `mvp0.pre-mvp2_1.20261215.sqlite`（hash 见第二节）；没有删除任何旧备份/证据/候选。

## 十一、当前系统仍存在的限制与 Human 下一步

- **GitHub API 配额**：core 0/60（本环境未授权 token）；本轮仅通过官网成功采集，GitHub 元数据/README 源无法补采。11 个候选的 `proposed_json.repo_url` 为空（表中 †）；官方链接在发现阶段另行核验，但不能冒充 candidate 中已落库字段。若要补齐这些字段/多来源，需要后续在配额恢复后人工决定是否重采或做来源合并（不要重复创建候选）。
- **B 方向缺口**：本批未采集 Subtitle Edit、FunASR、Blender；B 的 6 个 pending 中 Whisper 偏模型/CLI、两个额外视频编辑器替代了原字幕/ASR 线索。没有自动寻找/接入新爬虫，保持现有系统。
- **证据语义**：verified 仅证明 quote 在抓取快照中逐字出现；不保证 AI 提炼的每项功能/许可/价格/平台都完整或永久正确；仍由 Human 审核。尤其 Hoppscotch 只有 2 条来自短官网文本。
- **维护与需求**：latest commit date 为公开仓库 feed 的初步信号；没有做版本支持周期、安全性、许可证合规或完整用户采用度评估。没有引用未核实的星数/下载量。
- **门槛**：Comfy、MinerU、Gotenberg、Dify 自托管、Ollama/Open WebUI 的自部署等面向技术用户；表中已注明，不包装成开箱即用的普通消费者工具。
- **审核状态**：本轮结束时 30 个新候选都还在 **pending_review**，没有任何 approved/rejected/merged；这是设计中的 Human 审核节点。请到 `http://127.0.0.1:3210/review?status=pending_review` 逐条处理；不要直接改数据库绕过审核。主 server 当前运行在 3210（最新代码/主库）；如未运行，按上文 `source scripts/env.sh && pnpm start` 启动。

**已发现 38（30 初始 + 8 补充评估）；已采集并核验 30；新增 pending 30；新增正式工具 0；未完成：3 个初始线索（API 限流/官网不可用）和若干补充评估但未入选项目，详见第五节。**
