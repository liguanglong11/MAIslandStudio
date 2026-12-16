# MAIsland Studio — MVP-2.1 / R3 六候选资料字段补正报告

生成时间：2026-12-15T05:44:13.079Z（UTC；对应北京时间 2026-12-15 13:44）  
报告性质：**有限的候选资料字段补正**，不是批准、拒绝或合并。  
机器可读对照：[mvp2_1-first-batch-data-correction.json](acceptance/mvp2_1-first-batch-data-correction.json)

> 本轮由 Human 明确授权，仅对 6 个指定 pending 候选的 `proposed_json` 中 `name / official_url / repo_url / license / platforms / core_features / pricing_note` 做必要补正。未改变任何候选状态，未调用 approve/reject/merge，未写入正式工具/evidence/candidate_evidence/candidate_events，也未改代码、schema、分支或提交历史。

## 执行摘要

- **实际修改 6 条 `tool_candidates` 记录、12 个字段值**：LocalSend（1 字段）、Stirling PDF（2）、LosslessCut（1）、HandBrake（2）、Inkscape（2）、Krita（4）。除这 6 行之外，其他 26 行 tool_candidates（24 个 pending + 1 个 approved + 1 个 merged）内容没有变化。
- **6 个目标仍全部是 `pending_review`**；`reviewed_at`、`review_note`、`duplicate_of_*` 等其他字段未动，`candidate_events` 35 条没有新增。没有执行任何正式入库。
- **只写了一个数据库表和该表的一列**：`tool_candidates.proposed_json`（在事务里逐行更新）；其他 7 个表的完整快照前后相同。
- **写入前备份**：`.data/backups/mvp0.pre-mvp2_1-r3.20261215.sqlite`，585,728 bytes，SHA-256 `9a604e0f4f3be68154badab2e0eed0c6dbee4bbd42235c9daca24c92d9d655bd`，备份 `integrity_check=ok`；该目录被 Git 忽略，不在 Git 状态中。
- **关键补正**：LocalSend 补 Apache-2.0；Stirling PDF 把“MIT”改为 MIT 核心与 Stirling PDF User License 部分并补现行免费/付费 plan；LosslessCut 补 GPL-2.0-only；HandBrake 补 macOS 并细分许可/第三方；Inkscape 补 GitLab 仓库并记录源码 GPL-2.0-or-later 与完整二进制 GPL-3.0-or-later 的差别；Krita 补 KDE GitLab、Windows/macOS/Linux、GPL-3.0-or-later 和商店付费版本的关系。
- **最终决策状态不变**：人类仍需对 6 个候选做正式批准决定；本轮不预判审批。机器文件中 `execution_authorized_for_approval: false`。

## 1. 六个候选的原始字段和补正后字段

以下每个候选都列出全部 7 个允许字段的**原始值**和**补正后值**。“同左（未改）”表示该字段的值与原始值完全一致、没有覆盖。所有 6 个候选的 `current_status` 都是 `pending_review`。

### 1.1 LocalSend — `cand-682daae8`

当前审核状态：`pending_review`；已修改字段：`license`。

| 字段 | 原始值 | 补正后值 | 核验结果 |
|---|---|---|---|
| `name` | LocalSend | 同左（未改） | 已核实 · 未改 |
| `official_url` | https://localsend.org/ | 同左（未改） | 已核实 · 未改 |
| `repo_url` | https://github.com/localsend/localsend | 同左（未改） | 已核实 · 未改 |
| `license` | null（缺失） | Apache-2.0 | 已核实 · 已补正 |
| `platforms` | Windows；macOS；Linux；Android；iOS | 同左（未改） | 已核实 · 未改 |
| `core_features` | 支持 Windows、macOS、Linux、Android 和 iOS 多平台；完全离线工作，数据不离开本地网络；端到端加密（HTTPS）传输，可启用 PIN 验证增强安全性；支持照片、视频、文档、文本等任意文件类型；无需账号、登录或服务器，安装后零配置即可使用；以 WiFi 网络最大速度传输，无带宽限制 | 同左（未改） | 已核实 · 未改 |
| `pricing_note` | 100% 免费且开源，无广告、无跟踪、无隐藏费用 | 同左（未改） | 已核实 · 未改 |

修改字段的官方依据（来源 URL 详见第 2 节）：

- **license**：官方 LICENSE 是 Apache License 2.0；既有 candidate evidence `cev-682daae8-5` 也是 Apache-2.0。

### 1.2 Stirling PDF — `cand-d992d163`

当前审核状态：`pending_review`；已修改字段：`license`, `pricing_note`。

| 字段 | 原始值 | 补正后值 | 核验结果 |
|---|---|---|---|
| `name` | Stirling PDF | 同左（未改） | 已核实 · 未改 |
| `official_url` | https://www.stirling.com/ | 同左（未改） | 已核实 · 未改 |
| `repo_url` | https://github.com/Stirling-Tools/Stirling-PDF | 同左（未改） | 已核实 · 未改 |
| `license` | MIT | Open core：MIT（核心）；部分目录受 Stirling PDF User License 等独立许可限制 | 已核实 · 已补正 |
| `platforms` | Windows；macOS；Linux；Web | 同左（未改） | 已核实 · 未改 |
| `core_features` | 单一编辑器内含 100+ PDF 工具：编辑文本与页面、转换、压缩、比较、OCR、脱敏等；阅读视图支持搜索、高亮、批注与页面旋转；签名功能：添加签名、向同事请求签名、使用证书签名并事后验证；Pipelines 流水线自动分类、脱敏与归档文档，每次运行记录日志并可导出 CSV，失败或待处理文档进入 Review 人工处理；可选 AI 助手处理任务或回答文档问题，并可通过 MCP/API 连接自有 AI 工具；自托管部署：可在自有服务器、气隙（无网络）环境运行，并支持自有 SSO 登录；可读写 S3、SFTP、FTP 与网络共享，通知 Slack、Teams、邮件与 webhooks | 同左（未改） | 已核实 · 未改 |
| `pricing_note` | 提供免费方案：Stirling Cloud 上 1 位用户，或自托管服务器上最多 5 位用户；在编辑器与阅读器中自行运行的工具不消耗额度，自动化运行、Pipelines、AI、API 与 MCP 使用每月免费额度。另有付费定价页与按用户计费的 Team 方案。 | 免费计划 $0/月：1,000 automation credits/月；Stirling Cloud 1 用户或自托管最多 5 用户；在编辑器/阅读器中手工运行的工具不消耗 credits；Pipelines、AI、API、MCP 等自动化使用 credits。Team $1 USD/用户/月（2,500 credits/月），Enterprise 定制。 | 已核实 · 已补正 |

修改字段的官方依据（来源 URL 详见第 2 节）：

- **license**：官方 open-core 页说明：核心为 MIT；部分目录受单独的 Stirling PDF User License 等许可限制，不能把整包写成纯 MIT。仓库 LICENSE 逐目录列出了这些例外。
- **pricing_note**：官方 pricing 页（2026-12-15）：Free $0/月、1,000 automation credits/月，Cloud 1 用户或自托管最多 5 用户；手工编辑器/阅读器工具不用 credits；Team $1 USD/用户/月、2,500 credits/月；Enterprise 定制。

### 1.3 LosslessCut — `cand-cb072760`

当前审核状态：`pending_review`；已修改字段：`license`。

| 字段 | 原始值 | 补正后值 | 核验结果 |
|---|---|---|---|
| `name` | LosslessCut | 同左（未改） | 已核实 · 未改 |
| `official_url` | https://losslesscut.app/ | 同左（未改） | 已核实 · 未改 |
| `repo_url` | https://github.com/mifi/lossless-cut | 同左（未改） | 已核实 · 未改 |
| `license` | null（缺失） | GPL-2.0-only | 已核实 · 已补正 |
| `platforms` | Windows；macOS；Linux | 同左（未改） | 已核实 · 未改 |
| `core_features` | 无损剪切与修剪视频和音频，速度以秒计；合并剪辑片段或编码相同的整个文件；添加、移除、替换或提取音频、字幕等轨道；不重新编码更改封装格式（如 MKV 转 MP4）；检测场景、黑帧和静音并据此分割，支持片段、标记与章节导入导出；提供快照与帧导出、键盘快捷键、CLI 和 HTTP API | 同左（未改） | 已核实 · 未改 |
| `pricing_note` | 官网与 GitHub 版本免费且开源，应用商店版本需付费购买以支持开发者 | 同左（未改） | 已核实 · 未改 |

修改字段的官方依据（来源 URL 详见第 2 节）：

- **license**：官方 `package.json` 的 `license` 字段是 `GPL-2.0-only`；官方 LICENSE 是 GPLv2 文本。

### 1.4 HandBrake — `cand-97754551`

当前审核状态：`pending_review`；已修改字段：`license`, `platforms`。

| 字段 | 原始值 | 补正后值 | 核验结果 |
|---|---|---|---|
| `name` | HandBrake | 同左（未改） | 已核实 · 未改 |
| `official_url` | https://handbrake.fr/ | 同左（未改） | 已核实 · 未改 |
| `repo_url` | https://github.com/HandBrake/HandBrake | 同左（未改） | 已核实 · 未改 |
| `license` | GPL | GPL-2.0（整体构建与多数文件）；部分文件为 GPL-2.0+/LGPL-2.1+/BSD/MIT/X11 等，第三方组件各按自身许可（见 LICENSE） | 已核实 · 已补正 |
| `platforms` | Windows；Linux | Windows；macOS；Linux | 已核实 · 已补正 |
| `core_features` | 将几乎任何格式的视频进行转换；输出为现代、广泛支持的编解码格式；多线程视频转码；跨平台支持 Windows、Mac 与 Linux；开源且由志愿者维护 | 同左（未改） | 已核实 · 未改 |
| `pricing_note` | 免费且开源（官网标注 It's free! / Free and Open Source） | 同左（未改） | 已核实 · 未改 |

修改字段的官方依据（来源 URL 详见第 2 节）：

- **license**：官方 LICENSE：多数文件 GPLv2，部分文件 GPL-2.0+/LGPL-2.1+/BSD/MIT/X11；整体构建按 GPLv2 生效，第三方组件各有许可。
- **platforms**：官方下载页列 Windows、macOS、Linux；既有 candidate evidence `cev-97754551-3` 也明确支持 Windows、Mac、Linux。

### 1.5 Inkscape — `cand-4c39febc`

当前审核状态：`pending_review`；已修改字段：`repo_url`, `license`。

| 字段 | 原始值 | 补正后值 | 核验结果 |
|---|---|---|---|
| `name` | Inkscape | 同左（未改） | 已核实 · 未改 |
| `official_url` | https://inkscape.org/ | 同左（未改） | 已核实 · 未改 |
| `repo_url` | null（缺失） | https://gitlab.com/inkscape/inkscape | 已核实 · 已补正 |
| `license` | GPL | GPL-2.0-or-later（多数源代码）；完整二进制 GPL-3.0-or-later（部分第三方/例外文件另见 COPYING） | 已核实 · 已补正 |
| `platforms` | Linux；macOS；Windows | 同左（未改） | 已核实 · 未改 |
| `core_features` | 灵活的绘图工具；广泛的文件格式兼容性；强大的文字工具；贝塞尔曲线与螺线（spiro）曲线；扩展（Extensions）支持 | 同左（未改） | 已核实 · 未改 |
| `pricing_note` | 免费软件，自由开源（GPL 许可） | 同左（未改） | 已核实 · 未改 |

修改字段的官方依据（来源 URL 详见第 2 节）：

- **repo_url**：官方“Getting Started”开发文档要求从 GitLab 获取：`https://gitlab.com/inkscape/inkscape`；未把 GitHub 镜像当官方开发仓库。
- **license**：官方 COPYING（2026-12-15）：多数源代码 GPL-2.0-or-later；“complete binaries ... GNU GPL version 3 or later”；少数例外/第三方另行说明。

### 1.6 Krita — `cand-1697b624`

当前审核状态：`pending_review`；已修改字段：`repo_url`, `license`, `platforms`, `pricing_note`。

| 字段 | 原始值 | 补正后值 | 核验结果 |
|---|---|---|---|
| `name` | Krita | 同左（未改） | 已核实 · 未改 |
| `official_url` | https://krita.org/en/ | 同左（未改） | 已核实 · 未改 |
| `repo_url` | null（缺失） | https://invent.kde.org/graphics/krita | 已核实 · 已补正 |
| `license` | GNU GPL | GPL-3.0-or-later | 已核实 · 已补正 |
| `platforms` | []（空） | Windows；macOS；Linux | 已核实 · 已补正 |
| `core_features` | 提供适用于不同画风的多种笔刷类型；支持图层、绘画辅助工具与线条稳定器；内置动画工具用于制作动画作品；可通过笔刷、图案、矢量库、纹理包和页面模板扩展素材；支持插件以添加新功能；设有在线艺术家社区用于分享作品与交流 | 同左（未改） | 已核实 · 未改 |
| `pricing_note` | 免费且开源（professional FREE and open source painting program） | 官网下载版免费且开源（GPL-3.0）；Microsoft Store、Steam、Epic Games Store、Mac App Store 有可选付费版本，用于支持 Krita 开发（价格随商店变化）；无强制订阅。 | 已核实 · 已补正 |

修改字段的官方依据（来源 URL 详见第 2 节）：

- **repo_url**：KDE 官方贡献者文档说明代码仓库为 `https://invent.kde.org/graphics/krita`；官方下载页 Source Code 也指向它（GitHub 只是镜像）。
- **license**：Krita 官方许可证页说整包 GPL v3；KDE 官方仓库有 `LICENSES/GPL-3.0-or-later.txt`，源文件使用 SPDX `GPL-3.0-or-later`。
- **platforms**：官方下载页明确提供 Windows installer/portable、macOS installer、Linux AppImage，系统需求列 Windows/macOS/Linux。
- **pricing_note**：官方下载页：网站下载版免费（GPLv3）；Microsoft Store、Steam、Epic Games Store、Mac App Store 有可选付费版本支持开发，价格随商店变化。

> 说明：未改字段也逐项核对了官网/官方仓库和已有 verified evidence；确认无需替换才保持原值。`core_features` 等大量文本未改。上表的“同左”是明确的值相同，不是没有核验。

## 2. 每个修改字段的官方来源 URL

以下 URL 均于 2026-12-15（Asia/Shanghai）访问。它们只用于核实，不是写入 candidate_evidence 的新 evidence；数据库 evidence 表/候选证据关联没有改动。

| 候选 | 修改字段 | 官方来源 URL（可点击） | 来源说明了什么 |
|---|---|---|---|
| LocalSend | `license` | <https://raw.githubusercontent.com/localsend/localsend/HEAD/LICENSE>；<https://github.com/localsend/localsend> | 官方 LICENSE 是 Apache License 2.0；既有 candidate evidence `cev-682daae8-5` 也是 Apache-2.0。 |
| Stirling PDF | `license` | <https://www.stirling.com/open-core>；<https://raw.githubusercontent.com/Stirling-Tools/Stirling-PDF/HEAD/LICENSE> | 官方 open-core 页说明：核心为 MIT；部分目录受单独的 Stirling PDF User License 等许可限制，不能把整包写成纯 MIT。仓库 LICENSE 逐目录列出了这些例外。 |
| Stirling PDF | `pricing_note` | <https://www.stirling.com/pricing> | 官方 pricing 页（2026-12-15）：Free $0/月、1,000 automation credits/月，Cloud 1 用户或自托管最多 5 用户；手工编辑器/阅读器工具不用 credits；Team $1 USD/用户/月、2,500 credits/月；Enterprise 定制。 |
| LosslessCut | `license` | <https://raw.githubusercontent.com/mifi/lossless-cut/HEAD/package.json>；<https://raw.githubusercontent.com/mifi/lossless-cut/HEAD/LICENSE> | 官方 `package.json` 的 `license` 字段是 `GPL-2.0-only`；官方 LICENSE 是 GPLv2 文本。 |
| HandBrake | `license` | <https://raw.githubusercontent.com/HandBrake/HandBrake/HEAD/LICENSE>；<https://handbrake.fr/docs/en/latest/get-handbrake/where-to-get-handbrake.html> | 官方 LICENSE：多数文件 GPLv2，部分文件 GPL-2.0+/LGPL-2.1+/BSD/MIT/X11；整体构建按 GPLv2 生效，第三方组件各有许可。 |
| HandBrake | `platforms` | <https://handbrake.fr/downloads.php>；<https://github.com/HandBrake/HandBrake> | 官方下载页列 Windows、macOS、Linux；既有 candidate evidence `cev-97754551-3` 也明确支持 Windows、Mac、Linux。 |
| Inkscape | `repo_url` | <https://inkscape.org/develop/getting-started/>；<https://gitlab.com/inkscape/inkscape> | 官方“Getting Started”开发文档要求从 GitLab 获取：`https://gitlab.com/inkscape/inkscape`；未把 GitHub 镜像当官方开发仓库。 |
| Inkscape | `license` | <https://gitlab.com/inkscape/inkscape/-/raw/master/COPYING>；<https://inkscape.org/about/license/> | 官方 COPYING（2026-12-15）：多数源代码 GPL-2.0-or-later；“complete binaries ... GNU GPL version 3 or later”；少数例外/第三方另行说明。 |
| Krita | `repo_url` | <https://docs.krita.org/en/contributors_manual/community.html>；<https://krita.org/en/download/> | KDE 官方贡献者文档说明代码仓库为 `https://invent.kde.org/graphics/krita`；官方下载页 Source Code 也指向它（GitHub 只是镜像）。 |
| Krita | `license` | <https://krita.org/en/about/license/>；<https://invent.kde.org/graphics/krita/-/raw/master/LICENSES/GPL-3.0-or-later.txt> | Krita 官方许可证页说整包 GPL v3；KDE 官方仓库有 `LICENSES/GPL-3.0-or-later.txt`，源文件使用 SPDX `GPL-3.0-or-later`。 |
| Krita | `platforms` | <https://krita.org/en/download/> | 官方下载页明确提供 Windows installer/portable、macOS installer、Linux AppImage，系统需求列 Windows/macOS/Linux。 |
| Krita | `pricing_note` | <https://krita.org/en/download/> | 官方下载页：网站下载版免费（GPLv3）；Microsoft Store、Steam、Epic Games Store、Mac App Store 有可选付费版本支持开发，价格随商店变化。 |

**额外既有证据交叉核对**：LocalSend 的 `cev-682daae8-5` 已是 Apache-2.0；HandBrake 的 `cev-97754551-3` 已确认 Windows/Mac/Linux。两者都属于原有 verified evidence，本轮未新增或修改 evidence。

## 3. 每个字段是否已核实

每个候选 7 个允许字段均已检查；下表的“已改·已核实”表示基于官方来源做了补正，“未改·已核实”表示对照官方页面/仓库/现有 evidence 后保留原值。所有 6 个候选的核实结果均为通过。

| 候选 | name | official_url | repo_url | license | platforms | core_features | pricing_note |
|---|---|---|---|---|---|---|---|
| LocalSend | 未改·已核实 | 未改·已核实 | 未改·已核实 | 已改·已核实 | 未改·已核实 | 未改·已核实 | 未改·已核实 |
| Stirling PDF | 未改·已核实 | 未改·已核实 | 未改·已核实 | 已改·已核实 | 未改·已核实 | 未改·已核实 | 已改·已核实 |
| LosslessCut | 未改·已核实 | 未改·已核实 | 未改·已核实 | 已改·已核实 | 未改·已核实 | 未改·已核实 | 未改·已核实 |
| HandBrake | 未改·已核实 | 未改·已核实 | 未改·已核实 | 已改·已核实 | 已改·已核实 | 未改·已核实 | 未改·已核实 |
| Inkscape | 未改·已核实 | 未改·已核实 | 已改·已核实 | 已改·已核实 | 未改·已核实 | 未改·已核实 | 未改·已核实 |
| Krita | 未改·已核实 | 未改·已核实 | 已改·已核实 | 已改·已核实 | 已改·已核实 | 未改·已核实 | 已改·已核实 |

补充说明：`license` 的复合说明是字段值的一部分，不是法定意见；`core_features` 的文本沿用此前官方来源和 evidence 支持的内容，没有因为想“更完整”而扩写。`name` 和 `official_url` 均与官网标题/实际站点一致，未改。

## 4. 授权说明及复杂授权的特别注意事项

- **授权范围**：只补正 6 个指定 pending 候选的上述 7 个字段（`proposed_json`）；不包含批准、拒绝、合并、状态变更、正式入库、产品代码修改、数据库结构修改或其他 26 行候选的修改。本轮实际只改了其中 12 个字段值。
- **执行方式**：开始 `BEGIN IMMEDIATE`，逐个候选重新读取并校验 `candidate_id/status=pending_review` 和原始 proposed_json 与开始记录一致；只执行 `UPDATE tool_candidates SET proposed_json=? WHERE candidate_id=? AND status='pending_review'`（6 行各 1 次）；核对每次 changes=1 后 COMMIT。没有改 `status`、`reviewed_at`、`review_note`、duplicate 标记，没有写 review 事件。
- **Stirling PDF（开放核心）**：不能把整个产品写成 MIT。**核心代码是 MIT**；`app/proprietary`、`app/saas`、`engine`、`frontend/src/editor/proprietary` 等目录的 LICENSE 分别规定自己的许可（官方 open-core 页称部分受 **Stirling PDF User License** 限制）。免费额度也不等于“全部功能免费”：手工编辑器/阅读器工具不耗 credits，Pipelines/AI/API/MCP 使用每月 credits。相应字段已按这个层级写明；`pricing_note` 记录 2026-12-15 官方数额，未来要复查。
- **HandBrake**：官方 LICENSE 写的是多数文件 GPLv2、部分文件 GPL-2.0+/LGPL-2.1+/BSD/MIT/X11；整个构建以 GPLv2 生效，第三方组件各自有许可。`license` 字符串已明确“第三方组件各按自身许可”，不能把它当成单一纯 GPL-2.0 包。官方还说明 fdk-aac 默认未包含（与 GPLv2 不兼容），自定义打包/再分发要查原始 LICENSE/THANKS。
- **Inkscape**：官方 COPYING 明确多数源代码 GPL-2.0-or-later，**完整二进制目前按 GPL-3.0-or-later**；还有 CC0/公有领域、LGPL/MPL、GPLv3+ 等例外/双许可文件。故字段同时记录源代码与二进制两级许可，不简写成单层 “GPL”。
- **Krita**：官方许可页称整包 GPL v3；仓库 `LICENSES/GPL-3.0-or-later.txt` 与源文件的 SPDX 标识支持 GPL-3.0-or-later；部分文件是更宽松许可，打包的第三方库也各按自身许可。官网下载版免费；Microsoft Store、Steam、Epic Games Store、Mac App Store 的付费版是自愿支持，不是必须购买。
- **LosslessCut**：官方 `package.json` 使用 `GPL-2.0-only`；官网/GitHub 桌面版免费，应用商店付费分发与该收费描述不矛盾。字段记录 `GPL-2.0-only`，并非“GPL-2.0-or-later”。
- **LocalSend**：Apache-2.0（既有 evidence 也支持）。Apache-2.0 是宽松许可，但仍要求保留版权/许可声明；不把它误写成公有领域。
- 本报告记录的是官方许可证原文/页面，不是法律意见；若 MAIsland 未来要再分发二进制、修改并发布，仍需按各项目 LICENSE 和第三方组件清单做合规审查。

## 5. 无法确认或仍需补充的内容

- **Stirling PDF 的数额会变化**：`pricing_note` 新值是 2026-12-15 的官方 pricing 页，未来可能调整；不需要追溯历史价格。
- **许可文件没有逐文件穷举**：HandBrake 的第三方组件很多、Inkscape 有例外/双许可、Krita 有部分宽松文件和第三方库；报告记录了官方 LICENSE 的层级和入口，但没有把每个第三方文件逐一审计。
- **Krita 官方网页文字**写的是 GPL v3，仓库 LICENSES 文件及源文件 SPDX 为 `GPL-3.0-or-later`；我们采用有文件级支持的 `GPL-3.0-or-later`，若未来官网文字变更，应再复核。
- **版本标签**：Krita 官方下载页主下载显示 5.3.5（2026-11-25），GitHub release feed 同日出现 v6.0.5.1；本任务的字段补正不依赖这个版本号，仍需在正式下载/教程中确认。
- **中文界面的一手体验**：本轮并未安装逐屏测试所有 6 个工具；中文 UI/中文教程的证据强度仍以此前 AI 报告的标注为准，未把第三方教程当成官方事实写入字段。
- **精确商店价格**：Krita 说明了有可选付费商店版本（官方下载页列出商店），未记录各区域价格；LosslessCut App Store 实价会随地区/时间变化。`pricing_note` 只写分发关系，不承诺永久价格。
- **中国大陆网络和应用商店可达性**：本轮能读取官网/官方仓库，但没有在中国大陆典型网络、各 Android/iOS 应用商店实际逐项下载/付款测试。
- **没有做新的安装/性能/OCR/转换测试**；字段补正是资料核实，不是产品功能实测。其余候选/字段不因本轮而获得变更授权。

## 6. 修改前后数据对比

- **修改前全表内容摘要**：`103e910429300b816ba90d1ea7f3512466b296aa2c81ca30916f632117f8d384`；**修改后**：`18599ca4b73ff84d656640478e0654a987eebe3c41e74d06ed57995a73685f4f`（已确认摘要变化仅来自 6 行 `tool_candidates.proposed_json`）。
- **发生变化的表/行**：仅 `tool_candidates` 的 6 行、6 个目标；每行只变 `proposed_json`。逐行字段差异见第 1 节；其余 24 个 pending 候选、既有 approved/merged 行、其他表全部没有变化。
- **修改字段总数**：12 个（6 个候选）；字段清单：
| Candidate ID | 工具 | 实际修改字段 | 修改数 |
|---|---|---|---:|
| `cand-682daae8` | LocalSend | `license` | 1 |
| `cand-d992d163` | Stirling PDF | `license`, `pricing_note` | 2 |
| `cand-cb072760` | LosslessCut | `license` | 1 |
| `cand-97754551` | HandBrake | `license`, `platforms` | 2 |
| `cand-4c39febc` | Inkscape | `repo_url`, `license` | 2 |
| `cand-1697b624` | Krita | `repo_url`, `license`, `platforms`, `pricing_note` | 4 |

- **记录数前后完全一致**：tools 15；opportunities 5；tool_opportunities 5；evidence 39；tool_candidates 32；candidate_evidence 155；candidate_events 35；ingest_attempts 41。
- **状态分布前后一致**：pending_review 30；approved 1；merged 1。
- **没有新增审核事件**：candidate_events 35 条，candidate_evidence 155 条未变；所有原候选 ID 不变。
- **数据库完整性与外键**：`PRAGMA integrity_check = ok`；`PRAGMA foreign_key_check` 返回 0 行。

## 7. 每个候选的当前审核状态

| 候选 | Candidate ID | 当前状态 | reviewed_at | review_note |
|---|---|---|---|---|
| LocalSend | `cand-682daae8` | `pending_review` | null | null |
| Stirling PDF | `cand-d992d163` | `pending_review` | null | null |
| LosslessCut | `cand-cb072760` | `pending_review` | null | null |
| HandBrake | `cand-97754551` | `pending_review` | null | null |
| Inkscape | `cand-4c39febc` | `pending_review` | null | null |
| Krita | `cand-1697b624` | `pending_review` | null | null |

6 个目标均在列且均为 `pending_review`。本轮没有调用 approve/reject/merge；没有把任何候选从 pending_review 改为 approved/merged，也没有执行正式入库。

## 8. 数据库完整性检查结果

- SQLite `PRAGMA integrity_check`：**ok**。
- SQLite `PRAGMA foreign_key_check`：**0 行异常**。
- 备份文件也通过 `integrity_check=ok`（见执行摘要）。
- 全表计数与修改前一致；除授权 6 行 × 允许字段外，其余数据行一致。

## 9. Git HEAD 和工作区状态

- **HEAD**：`98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`（在补正开始和结束时相同）；分支 `main`。
- **工作区**：开始 114 条未提交/未跟踪路径、`staged 0`（这些是之前任务既有状态，全部保留）；本任务写入后实际为 **116 条**（新增本报告 + 修正 JSON）。
- **本任务新增（Git 可见）**：`mvp2/MVP2_1_FIRST_BATCH_DATA_CORRECTION_REPORT.md`、`mvp2/acceptance/mvp2_1-first-batch-data-correction.json`。除此之外 Git 状态无新增/删除/改名，所有原有内容保留。
- **数据库备份**：`.data/backups/mvp0.pre-mvp2_1-r3.20261215.sqlite` 按任务“建议先备份”创建；`.data` 被 Git 忽略，因此不出现在上面 Git 计数中。
- 未执行 commit、push、reset、clean；未切换分支；未修改产品代码、schema、.env.local 或密钥。

## 10. 实际修改的数据库记录及字段清单

实际被更新的数据库行是 6 条 `tool_candidates`（其余 26 行未更新）；写入内容是各行的 `proposed_json` 新版本。字段级清单：

| Candidate ID | 工具 | 实际修改字段 | 修改数 |
|---|---|---|---:|
| `cand-682daae8` | LocalSend | `license` | 1 |
| `cand-d992d163` | Stirling PDF | `license`, `pricing_note` | 2 |
| `cand-cb072760` | LosslessCut | `license` | 1 |
| `cand-97754551` | HandBrake | `license`, `platforms` | 2 |
| `cand-4c39febc` | Inkscape | `repo_url`, `license` | 2 |
| `cand-1697b624` | Krita | `repo_url`, `license`, `platforms`, `pricing_note` | 4 |

所有数值变化均有第 2 节的官方 URL 依据；所有 `changed_fields` 均属于授权允许字段；机器记录包含每条 `before`/`after`（7 个允许字段）、`field_sources`、`verification_status`、`current_status` 和 `execution_authorized_for_approval:false`。

---

**结束状态：6 个字段补正已完成；6 个目标仍 pending_review；没有正式审批。等待 Human 对 6 个候选的正式批准决定。**

## 最终验收核对（写入报告后复查）

- 6 个指定 candidate_id 仍全部是 `pending_review`；30 个 pending 总数未变；24 个其他 pending 候选及 2 个已有 approved/merged 行均未改。
- 正式 tools 15、evidence 39、candidate_evidence 155、candidate_events 35、ingest_attempts 41，均与本轮开始一致；所有原始 candidate ID 未变。
- `PRAGMA integrity_check=ok`；`PRAGMA foreign_key_check` 0 行。
- 最终全表摘要 `18599ca4b73ff84d656640478e0654a987eebe3c41e74d06ed57995a73685f4f` 与本任务记录的 after digest 一致（before 为 `103e910429300b816ba90d1ea7f3512466b296aa2c81ca30916f632117f8d384`）；改动仅来自 6 行 `tool_candidates.proposed_json`。
- Git HEAD 仍为 `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、分支 `main`、`staged 0`；工作区从 114 条变为 116 条，新增路径只有本报告和机器可读修正 JSON；原有工作区内容完整保留。
- 未执行 commit、push、reset、clean、分支切换，未改产品代码/依赖/.env.local/密钥；未调用 approve、reject、merge 或 recheck。

**结束：资料字段补正已完成并验收；等待 Human 对 6 个候选的正式批准决定。**
