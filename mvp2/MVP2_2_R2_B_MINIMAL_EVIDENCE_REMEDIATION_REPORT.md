# MAIsland Studio — MVP-2.2 R2-B Minimal Evidence Remediation Report

生成日期：2026-12-15（Asia/Shanghai）  
**最终状态：PASS**（授权范围内完成；无 R2-C 实施、无 Git commit/push、无生产发布）

范围：只处理 R2-B 审计确认的 VSCode / Krita / LibreOffice / Stirling PDF / Firefox 五项。
机器可读验收结果：[mvp2_2-r2-b-minimal-evidence-remediation.json](acceptance/mvp2_2-r2-b-minimal-evidence-remediation.json)。
本次没有修改 LosslessCut 的任何 Evidence、anchor、verified 状态或 constraint 文件。

## 1. 实际修改记录

### 1.1 数据库逻辑变更

| 表/记录 | 前 | 后 | 说明 |
|---|---:|---:|---|
| tools | 21 | 21 | 无新增/删除；4 个 profile 字段变更 + 对应 updated_at |
| evidence | 69 | **86** | **新增17条 verified**；无删除；1条旧记录仅改 claim（ev-firefox-01）；旧 quote/URL/状态未改 |
| tool-linked evidence | 64 | **81** | 新增17条全部 tool-linked；5条 opportunity-only 原样保留并被catalog排除 |
| catalog evidence | 64 | **81** | 实测 buildCatalog 返回 |
| candidate_events | 41 | 41 | 未改 |
| pending_review candidates | 24 | 24 | 未改 |
| integrity_check / FK | ok / 0 | **ok / 0** | 无违反 |

**按工具的新增数量：** VSCode +5（2→7）、Krita +2（5→7）、LibreOffice +1（2→3）、Stirling PDF +8（5→13）、Firefox +1（1→2），其他16个工具 Evidence 原样。  
**新增 Evidence IDs（17）：** `ev-vscode-03,04,05,06,07`；`cev-1697b624-6,7`；`ev-libreoffice-03`；`cev-d992d163-6…13`；`ev-firefox-02`。

**实际 profile 修改（只改以下字段，未覆盖其它字段）：**

| 工具 | 字段 | 前（摘要） | 后（摘要） |
|---|---|---|---|
| VSCode | summary | 官网强调编写代码、协作以及跨设备继续工作 | 明确人类多人协作需 Live Share扩展，支持共同编辑/共享调试；需登录、平台/版本限制；扩展维护模式；VS2026已移除；高级功能支持依语言/平台 |
| LibreOffice | summary | 免费、私密的办公套件 | 免费、私密的**开源**办公套件，包含 Writer文字处理/Calc电子表格/Impress演示文稿 |
| Stirling PDF | summary | 原文（见JSON `profile_changes`） | 对齐Reader/Signing/Pipelines/AI/API/MCP能力，并标账户/团队credits/部署限制、自托管AI默认关闭 |
| Stirling PDF | core_features_json（6项中4项修订，2项保留） | 6项旧文本 | 更精确的 Reader、Signing、Pipelines日志（40条/30天）、AI/API/MCP条件、OAuth/OIDC与SAML SSO、S3/SFTP/FTP/通知、无网络；无整表覆盖/删除其它项（见3节） |
| Firefox | summary | 官网强调隐私与开放网络 | 免费澄清：独立浏览器、拦截追踪器且不出售个人数据 |
| Firefox | pricing_note | null | 官方FAQ：Firefox Browser 免费使用，无隐藏费用 |
| ev-firefox-01 | claim | 把“提供免费内置VPN”写为 claim | 删除VPN断言，仅保留独立浏览器/拦截追踪器/不出售数据；quote保持原样 |
| 4个工具 | updated_at | 旧值 | 更新到 `2026-12-15T10:42:59.812Z`（VSCode/LibreOffice/Stirling/Firefox）；Krita仅加Evidence，未改tool行 |

**没有改动：** .env.local、LosslessCut 任何行、constraint-definitions/constraint-check、Prompt、Matcher、Provider、Schema、模型配置；没有改其他工具与其他表的行；没有新增文件机制或平行Evidence存储。  
**本次模型/API消耗：0次调用、¥0。** 只读本机状态、官方公开页面检索/抓取、sqlite本地事务写入以及项目既有测试。

### 1.2 逐工具完成的整改

- **VSCode（P1 人类协作）**：从 Microsoft Learn 官方 Live Share 文档新增5条证据，证明人类用户实时协作编辑/共享调试、访问条件（VS Code1.72+；Windows7/8.1/10、macOS Sierra10.12+、64位Linux；32位Linux/ARM不支持；登录需Microsoft账号或GitHub）、维护/弃用状态及高级功能不完全按语言/平台。**未把 AI Agent 协作当 human 协作**；旧ev-vscode-01 verbatim quote未改。`多人协作`的hard anchor仍只在Excalidraw（见9节R2-C）。
- **Krita（P1 平台）**：官方下载页 System Requirements 新增 `cev-1697b624-6`：Windows8.1+/macOS10.15/Linux。另加`cev-1697b624-7`记录付费商店版和Microsoft Store需Windows10+的差别；没有推断平台功能差异。Krita Windows/macOS/Linux hard现可机检。
- **LibreOffice（P1 组件）**：官网主页新增`ev-libreoffice-03`，逐项文字定义Writer word processor / Calc spreadsheet / Impress presentations；profile summary 现在写组件。不再只靠 office suite 一词。
- **Stirling PDF（P1未证实声明）**：新增8条官方docs/product/pricing/solutions证据，逐项对应签名与证书、Reader、AI、API/MCP、Pipelines Documents日志/CSV/Review、credits与SSO/来源/通知/气隙；无法只凭一句营销语支撑的细节，改成有条件的准确范围（详见2、3节）。
- **Firefox（免费属性）**：新增FAQ `ev-firefox-02`: Firefox Browser本身免费、无隐藏费用。旧`ev-firefox-01`只删除claim的VPN断言，quote保持原样；同时发现官网首页“free built-in VPN”促销与FAQ“Firefox does not have a built-in VPN”矛盾（见4节保留事项）。

## 2. 新增17条Evidence的官方来源、原文与claim

**核验规则：** 所有页面均于2026-12-15从官方域名重新获取，HTTP 200；以下quote不改变原文，出现 `…` 的地方只表示省略了页面中间文字（并不是补写原文）。逐段做normalized token sequence核对，17/17通过。所有新行的`verification_status=verified`，`verified_at=created_at=2026-12-15T10:42:59.812Z`；`source_url/source_title/source_type`逐条可追溯（完整字段见JSON `evidence_added`）。


### ev-vscode-03 — vscode / Live Share 人类实时协同编辑/共享调试


- **Source**: [What is Live Share? - Live Share | Microsoft Learn](https://learn.microsoft.com/en-us/visualstudio/liveshare/)  
  type: `official_docs`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Live Share enables you to collaboratively edit and debug with others in real time, regardless of the programming languages you're using or app types you're building.
```


- **Claim**: Microsoft 官方 Live Share 文档：支持人类用户实时协作编辑和调试，不限定编程语言或应用类型。


### ev-vscode-04 — vscode / Live Share VS Code 前置条件(版本/OS)


- **Source**: [Install and sign in to Live Share in Visual Studio Code - Live Share | Microsoft Learn](https://learn.microsoft.com/en-us/visualstudio/liveshare/use/install-live-share-visual-studio-code)  
  type: `official_docs`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
You'll need Visual Studio Code (1.72.0 or later) running on one of the following operating systems: Windows: 7, 8.1, or 10. macOS: Sierra (10.12) and later. Linux: 64-bit Ubuntu Desktop 16.04 and later, Fedora Workstation 27 and later, or CentOS 7. 32-bit Linux isn't supported. ARM is currently not supported.
```


- **Claim**: Live Share 的 VS Code 扩展要求 VS Code 1.72.0+；支持 Windows 7/8.1/10、macOS Sierra 10.12+、64位 Linux（Ubuntu Desktop 16.04+/Fedora Workstation 27+/CentOS 7）；32位 Linux 与 ARM 不支持。


### ev-vscode-05 — vscode / Live Share 登录要求


- **Source**: [Install and sign in to Live Share in Visual Studio Code - Live Share | Microsoft Learn](https://learn.microsoft.com/en-us/visualstudio/liveshare/use/install-live-share-visual-studio-code)  
  type: `official_docs`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
To collaborate, you'll need to sign in to Visual Studio Live Share so everyone knows who you are. … You can sign in by using a Microsoft personal account (for example, @outlook.com), a Microsoft-backed work or school account (Azure Active Directory), or a GitHub account.
```


- **Claim**: Live Share 协作前需登录；可使用 Microsoft 个人账户、Microsoft 工作/学校账户（Azure AD）或 GitHub 账户。


### ev-vscode-06 — vscode / Live Share VS2026 废弃 / VS Code 扩展维护模式


- **Source**: [What is Live Share? - Live Share | Microsoft Learn](https://learn.microsoft.com/en-us/visualstudio/liveshare/)  
  type: `official_docs`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Live Share is deprecated in Visual Studio 2026. Visual Studio 2026 (version 18.12) no longer includes Live Share. The Live Share extension for Visual Studio Code remains in maintenance mode, with no new features planned.
```


- **Claim**: Microsoft 说明：Live Share 在 Visual Studio 2026 已弃用并已移除；VS Code 的 Live Share 扩展仍处于维护模式，无新功能计划。


### cev-1697b624-6 — krita / Krita Windows/macOS/Linux 系统要求


- **Source**: [Download | Krita](https://krita.org/en/download/)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Operating System : Windows 8.1 or higher / macOS 10.15 / Linux
```


- **Claim**: Krita 官方下载页的 System Requirements 列出 Windows 8.1 或更高、macOS 10.15、Linux。


### cev-1697b624-7 — krita / Krita 商店付费版本/Microsoft Store Windows10+


- **Source**: [Download | Krita](https://krita.org/en/download/)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Paid versions of Krita on other platforms. You will get automatic updates when new versions of Krita come out. After deduction of the Store fee, the money will support Krita development. For the Microsoft store version you will need Windows 10 or above.
```


- **Claim**: Krita 官方下载页说明其他平台有付费版本（新版自动更新，商店抽成后支持开发）；Microsoft Store 版本要求 Windows 10 或以上。


### ev-libreoffice-03 — libreoffice / LibreOffice Writer/Calc/Impress 组件级定义


- **Source**: [Free and private office suite, no forced AI — LibreOffice](https://www.libreoffice.org/)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Writer
A powerful word processor for everything from quick notes to full-length books.
…
Calc
A feature-rich spreadsheet to analyze data, crunch numbers, and create clear visuals.
…
Impress
Create engaging, multimedia presentations with ease and speed.
```


- **Claim**: LibreOffice 官方主页按组件分别说明 Writer 是文字处理器、Calc 是电子表格、Impress 是多媒体演示文稿工具。


### cev-d992d163-6 — stirling-pdf / Stirling Signing 签名/证书/验证


- **Source**: [Product - Stirling PDF](https://www.stirling.com/product)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Add your signature, request one from a colleague, or sign with a certificate and validate it later.
```


- **Claim**: Stirling PDF 的 Signing 支持添加签名、请求同事签名、使用证书进行数字签名并事后验证。


### cev-d992d163-7 — stirling-pdf / Stirling Reader 搜索/高亮/批注/旋转


- **Source**: [Product - Stirling PDF](https://www.stirling.com/product)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Open, search, highlight, comment and rotate in a quiet view. It's part of Stirling PDF, so the full editor is there when you need more.
```


- **Claim**: Stirling PDF 的 Reader 阅读视图支持打开、搜索、高亮、批注与页面旋转。


### cev-d992d163-8 — stirling-pdf / Stirling AI 助手能力、账户/credits/部署限制


- **Source**: [AI assistant | Stirling PDF](https://docs.stirlingpdf.com/Tools/Guides/AI-Assistant/)  
  type: `official_docs`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Stirling Cloud: included for signed-in accounts. AI use draws on your team's credits (Plans, credits and billing). Guests are asked to create an account. Desktop app: sign in to Stirling Cloud, or connect to a self-hosted server that has AI turned on (Connection modes). … Self-hosted server: AI is off until an admin sets it up (AI on your server). The admin can also turn off individual capabilities, so you may not see all of them. … Chat assistant Runs tools when you ask, for example "merge these into one PDF" or "convert this to PDF". Document questions Answers questions about the content of a PDF, for example "what's the payment deadline?".
```


- **Claim**: Stirling AI 助手受账户、credits 与部署条件限制：Stirling Cloud 对已登录账户提供并使用团队 credits；Desktop 需登录 Cloud 或连接已启用 AI 的自托管服务器；自托管默认关闭 AI，需管理员启用且可关闭部分能力。助手可在用户要求时调用工具（例如合并或转换 PDF），并可回答 PDF 内容问题。


### cev-d992d163-9 — stirling-pdf / Stirling API 与 MCP 及账户/credits 条件


- **Source**: [API and MCP | Stirling PDF](https://docs.stirlingpdf.com/Cloud/API-and-MCP/)  
  type: `official_docs`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Run PDF tools from your own scripts, or let an AI assistant such as Claude use them over MCP. Guests can't use the API or MCP, so create an account first. … API calls use team credits (Plans, credits and billing).
```


- **Claim**: Stirling PDF 提供 API（自有脚本调用 PDF 工具）与 MCP（Claude 等 AI 助手接入）；API/MCP 对 Guests 不可用，必须先有账户；API 调用使用团队 credits。


### cev-d992d163-10 — stirling-pdf / Stirling Pipelines Documents 日志/CSV/Review 与记录限制


- **Source**: [Documents | Stirling PDF](https://docs.stirlingpdf.com/Processor/Documents/)  
  type: `official_docs`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Open Processor → Documents to confirm a pipeline ran on a file, see which operation handled it and when, and spot anything that failed. Each row shows a file name, the operation, who ran it, the outcome and the time. … Export CSV downloads all loaded rows, including any hidden by the current filters. For failed runs and error details, open Review. … The page displays up to 40 recent file-operation records. A file processed several times can appear more than once. ... On a self-hosted server, records are kept for up to 30 days without an Enterprise licence.
```


- **Claim**: Pipelines 的 Documents 可查看最近 40 条处理记录（文件名、操作、操作者、结果、时间），支持 CSV 导出，失败详情到 Review；自托管在无 Enterprise 许可时记录最多保留 30 天，同一文件多次处理可出现多次。


### cev-d992d163-11 — stirling-pdf / Stirling 免费/付费 credits 与手工无 credits 权限


- **Source**: [Pricing - Stirling PDF](https://www.stirling.com/pricing)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Free 1,000 automation credits a month $0/month ... 100+ PDF tools, including 48 format conversions, free to run by hand ... 1 user on Stirling Cloud, up to 5 on your server ... Pipelines, AI, API and MCP (use credits) ... The tools you run yourself in the editor and reader use no credits, and they keep working when credits run out. ... On your own server, automation, AI and API calls stop until the next month. On Stirling Cloud they pause when you reach your limit, and you can pay as you go up to a monthly spend limit you choose.
```


- **Claim**: Stirling 官方定价页：Free 每月 1,000 automation credits，Cloud 1 用户/自托管最多 5 用户；Pipelines、AI、API、MCP 使用 credits；Editor/Reader 手工工具不耗 credits 且额度用尽仍可用；自托管自动化/AI/API 用尽即停至下月，Cloud 暂停并可选择按量付费。


### cev-d992d163-12 — stirling-pdf / Stirling SSO/存储源/通知/无网络自托管


- **Source**: [Pricing - Stirling PDF](https://www.stirling.com/pricing)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
It reads from and writes to S3, SFTP, FTP and network shares, and notifies Slack, Teams, email and webhooks. On your own servers, documents can also pass through ClamAV and Presidio. ... Not for OAuth2 or OIDC: it is on every plan, including Free. SAML 2.0 single sign-on needs the Enterprise plan. ... When you self-host, files are processed on your own infrastructure and a server can run with no internet connection.
```


- **Claim**: Stirling 官方 FAQ：可读写 S3、SFTP、FTP 与网络共享，通知 Slack、Teams、邮件与 webhooks；OAuth2/OIDC SSO 含所有计划（含 Free），SAML 2.0 SSO 仅 Enterprise；自托管文件在自有基础设施处理，服务器可无网络连接运行。


### cev-d992d163-13 — stirling-pdf / Stirling 行业 use_cases 官方出处


- **Source**: [Solutions by industry - Stirling PDF](https://www.stirling.com/solutions)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Defense: Work on sensitive files with no internet connection. Stirling PDF runs air-gapped on your own machines, so nothing leaves the network. ... Government: Release records without releasing private data. ... Enterprise servers keep an audit log. ... Healthcare: Keep patient files on your own servers. Read scans, redact identifiers and route records without sending them to a third party. ... Finance: Sort every statement and application as it arrives. ... Insurance: Route each claim file to the right desk. ... Industrials: Keep drawings and manuals inside the plant. Convert, compress and search technical PDFs offline, on servers you control. ... Energy: Use field documents where there is no connection.
```


- **Claim**: Stirling 官方 Solutions 页列出国防、政府、医疗、金融、保险、工业/能源场景示例，支撑现有 use_cases：离线敏感文件、发布前脱敏/审计日志、扫描件/病历流转、自动分类路由文档、离线图纸手册检索。


### ev-firefox-02 — firefox / Firefox 浏览器免费（FAQ）


- **Source**: [Firefox FAQ — Firefox.com](https://www.firefox.com/en-US/more/faq/)  
  type: `official_website`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Yep! The Firefox Browser is free. Super free, actually. No hidden costs or anything. You don't pay anything to use it.
```


- **Claim**: Firefox 官方 FAQ 明确说明 Firefox Browser 本身免费，无隐藏费用、使用无需付费。


### ev-vscode-07 — vscode / Live Share 高级功能语言/平台支持限制


- **Source**: [Platform and language support - Live Share | Microsoft Learn](https://learn.microsoft.com/en-us/visualstudio/liveshare/reference/platform-support)  
  type: `official_docs`; HTTP 200; status: **verified**; verified_at `2026-12-15T10:42:59.812Z`

- **Official quote** (verbatim; `…` marks an omitted passage):


```text
Visual Studio Live Share's features are intended to work across a diverse landscape of languages and application platforms. However, given the sheer number of variations, some platforms and languages are more complete than others. This document covers the current known state of a number of popular languages and platforms for currently supported features. … All languages / platforms have same file intellisense (when the respective extension is installed), as well as colorization and co-editing support. The lists below covers advanced features currently without complete, universal support:
```


- **Claim**: Microsoft 的 Live Share 平台/语言支持页说明：所有语言和平台都有共同编辑支持（已安装相应扩展时也有一致的文件 intellisense），但部分高级功能的支持依语言和平台而异，并非普遍完整支持。


**来源覆盖类别：** VSCode来自learn.microsoft.com官方文档（5条）；Krita来自krita.org/en/download官方站（2条）；LibreOffice来自libreoffice.org主页（1条）；Stirling来自stirling.com和docs.stirlingpdf.com官方产品/文档/定价/场景页（8条）；Firefox来自firefox.com官方FAQ（1条）。12个unique官方URL、12个source_checks记录，无第三方来源。[JSON `source_checks` 逐来源列出evidence IDs。]

## 3. 功能声明修订：前后对比

以下是本次改动，所有before原文也保存在JSON；没有覆盖未列出的字段。


### vscode.summary


**Before**

```text
微软的代码编辑器；官网强调编写代码、协作以及跨设备继续工作。
```


**After**

```text
微软的代码编辑器；官网强调编写代码与跨设备继续工作。人类多人协作需安装 Live Share 扩展，支持共同编辑与共享调试（共享调试等高级功能支持度依语言与平台而异）；扩展需登录且有平台/版本要求，现处维护模式（Visual Studio 2026 已移除 Live Share）。
```


原因：将模糊的“协作”限定为 Live Share 人类多人协作；加入操作条件（安装、登录、版本/平台限制、维护模式）和高级功能支持不均。  
证据：ev-vscode-03, ev-vscode-04, ev-vscode-05, ev-vscode-06, ev-vscode-07


### libreoffice.summary


**Before**

```text
LibreOffice 是免费、私密的办公套件。
```


**After**

```text
LibreOffice 是免费、私密的开源办公套件，包含 Writer 文字处理、Calc 电子表格与 Impress 演示文稿。
```


原因：将 unsupported 泛指 office suite 具体到官方逐项描述的 Writer/Calc/Impress；同时加入旧证据已支持的“开源”。  
证据：ev-libreoffice-03, ev-libreoffice-01, ev-libreoffice-02


### stirling-pdf.summary


**Before**

```text
Stirling PDF 是一款开放核心的 PDF 编辑与文档自动化平台，提供阅读、编辑、签名、转换、压缩、比较、OCR、脱敏等 100 多种工具，并可用流水线（Pipelines）对每份新文档重复执行相同步骤。可在浏览器、桌面端使用，也可通过 Docker 自托管在自有服务器甚至无网络环境中运行，并可选接入 AI 助手、API 与 MCP。
```


**After**

```text
Stirling PDF 是开放核心的 PDF 编辑与文档自动化平台，提供 100+ PDF 工具（阅读、编辑、签名、转换、压缩、比较、OCR、脱敏等）和 Pipelines；可在浏览器、Windows/macOS/Linux 桌面端或 Docker 自托管（可无网络）使用。Reader 支持搜索、高亮、批注与旋转；Signing 支持证书签名和验证；Pipelines 有处理记录、CSV 导出与 Review。AI 助手、API、MCP 受账户、团队 credits 与部署配置限制（自托管 AI 默认关闭）。
```


原因：将主要能力收窄/对齐到已加官方证据；写清 AI/API/MCP 的账户、credits 与部署条件。  
证据：cev-d992d163-6, cev-d992d163-7, cev-d992d163-8, cev-d992d163-9, cev-d992d163-10, cev-d992d163-11, cev-d992d163-12, cev-d992d163-13


### stirling-pdf.core_features_json


**Before**

```text
[
  "单一编辑器内含 100+ PDF 工具：编辑文本与页面、转换、压缩、比较、OCR、脱敏等",
  "阅读视图支持搜索、高亮、批注与页面旋转",
  "签名功能：添加签名、向同事请求签名、使用证书签名并事后验证",
  "Pipelines 流水线自动分类、脱敏与归档文档，每次运行记录日志并可导出 CSV，失败或待处理文档进入 Review 人工处理",
  "可选 AI 助手处理任务或回答文档问题，并可通过 MCP/API 连接自有 AI 工具",
  "自托管部署：可在自有服务器、气隙（无网络）环境运行，并支持自有 SSO 登录；可读写 S3、SFTP、FTP 与网络共享，通知 Slack、Teams、邮件与 webhooks"
]
```


**After**

```text
[
  "单一编辑器内含 100+ PDF 工具：编辑文本与页面、转换、压缩、比较、OCR、脱敏等",
  "阅读视图（Reader）支持搜索、高亮、批注与页面旋转",
  "签名功能：添加签名、向同事请求签名、使用证书签名并事后验证",
  "Pipelines 流水线自动分类、脱敏与归档文档，每次运行记录日志并可导出 CSV，失败或待处理文档进入 Review 人工处理；Documents 显示最近 40 条记录，自托管无 Enterprise 许可时默认保留最多 30 天",
  "AI 助手可回答文档问题并调用 PDF 工具：Stirling Cloud 需已登录账户并使用团队 credits，Desktop 需登录 Cloud 或连接已开启 AI 的自托管服务器（Local Only 不可用），自托管 AI 默认关闭、需管理员启用；API 供自有脚本调用、MCP 供 AI 助手接入，两者 Guests 不可用、需账户并使用团队 credits",
  "自托管部署可在自有服务器、气隙（无网络）环境运行；支持 OAuth2/OIDC SSO（所有计划，含 Free）和 SAML 2.0 SSO（仅 Enterprise）；可读写 S3、SFTP、FTP 与网络共享，并通知 Slack、Teams、邮件与 webhooks"
]
```


原因：4条被范围限定/纠正（Reader/Signing/Pipelines日志/AI/API/MCP/自托管SSO），新增条件：40条记录、30天保留、credits、OAuth/OIDC vs SAML、S3等集成均有新证据；不再把未证实的概括写在profile中。  
证据：cev-d992d163-6, cev-d992d163-7, cev-d992d163-8, cev-d992d163-9, cev-d992d163-10, cev-d992d163-11, cev-d992d163-12


### firefox.summary


**Before**

```text
Mozilla 的免费网页浏览器，官网强调隐私与开放网络。
```


**After**

```text
Mozilla 的免费网页浏览器，官网称其为独立浏览器，会拦截追踪器且不出售个人数据。
```


原因：移除无直接证据的“开放网络”措辞；改为旧证据直接支持的独立浏览器/拦截追踪器/不出售数据。  
证据：ev-firefox-01, ev-firefox-02


### firefox.pricing_note


**Before**

```text
None
```


**After**

```text
官方 FAQ：Firefox Browser 免费使用，无隐藏费用。
```


原因：新增官方 FAQ 直接免费证据后补充价格说明；不再依赖VPN的free字样。  
证据：ev-firefox-02


### evidence claim修订（仅1条旧记录）

| Evidence | 字段 | Before | After |
|---|---|---|---|
| ev-firefox-01 | claim | Firefox 是独立浏览器，会拦截追踪器、不出售个人数据，并提供免费的内置 VPN。 | Firefox 是独立浏览器，会拦截追踪器、不出售个人数据。 |

- **未改**`ev-firefox-01.quote/source_url/verification_status/verified_at/created_at`。原quote仍包含官网当前首页的 “free built-in VPN” 字样；我们不再让旧claim据此断言浏览器免费。**浏览器免费的直接证据改为`ev-firefox-02`**（FAQ）。
- `tools.updated_at` 的4个变化见JSON `updated_at_changes`；属于正常时间戳维护，不是能力内容。其它工具 `updated_at` 不变。

### Stirling PDF逐项声明处理（A/B/C定向）

| 声明/领域 | 原问题 | 处理（A新增官方证据 / C条件限定） | Added evidence |
|---|---|---|---|
| 数字签名与证书 | 之前只有summary、quote未直接描述证书签名 | **A**：官方product页直接写 add signature / colleague / certificate / validate later；同步修正summary/core | cev-d992d163-6 |
| Reader阅读视图 | 之前无search/highlight/comment/rotate引用 | **A**：直接列搜索/高亮/批注/旋转 | cev-d992d163-7 |
| AI助手能力与使用条件 | 之前泛称可选AI，无条件 | **A**：官方文档写可调用工具/回答文档；并将原文的Cloud登录+team credits、Desktop登录/自托管、默认关闭、管理员可关闭部分能力等条件写入profile | cev-d992d163-8 |
| API | 之前无引用 | **A**：官方文档 provide API from own scripts；Guests禁用需账户；API用团队credits | cev-d992d163-9（+11） |
| MCP | 之前无引用 | **A**：MCP供Claude等AI助手调用；Guests禁用需账户 | cev-d992d163-9（+11） |
| Pipelines日志/CSV/Review | 之前泛泛声称日志/CSV/review | **A**：Documents明确最近40条记录、CSV导出、失败Review；自托管无Enterprise默认30天 | cev-d992d163-10 |
| AI Assistant / API / MCP付费与配额 | 之前无完整条件 | **A**：定价页写1,000 credits/月 Free、Cloud1/自托管5用户、手工Editor/Reader不耗credits、耗尽行为 | cev-d992d163-11 |
| 自托管SSO / S3/SFTP/FTP /通知 /离线 | 之前profile概括，无引用 | **A**：官方定价/FAQ写OAuth2/OIDC所有计划（含Free）；SAML2.0仅Enterprise；写S3/SFTP/FTP/network shares、通知Slack/Teams/email/webhooks；可无网络 | cev-d992d163-12 |
| 行业use_cases | 之前五条use_cases缺引用 | **A**：官网站Solutions页逐项覆盖国防/政府/医疗/金融/保险/工业/能源；use_cases保持不变（内容已获直接依据） | cev-d992d163-13 |
| Local Only限制 | 官方AI文档说Local Only不可用 | **C**：写进`core_features`；**故意不逐字放进Evidence quote/claim**，因为旧词面“本地/local”会误把Stirling当作本地工具（见4节） | cev-d992d163-8 |
| 100+工具/浏览器桌面Docker/核心MIT/定价 | 前轮旧Evidence已支持 | 保留；不重复添加 | cev-d992d163-1…5 等旧证据 |

- 所有“超出原声称”的断言都来自本次新增官方原文；没有为了保留原描述而降低证据标准。
- Local Only限制：官方AI页写明“It isn't available in Local Only mode.”。本次没有把它写进Evidence quote/claim/claim，原因见下；它仍然在`core_features`里作为使用条件，并且本报告公开保留。`core_features_json`不进入buildCatalog，也不被`checkHardConstraints`当Evidence语料，因此不会改变`本地`硬约束支持集合。
- 对`Firefox`没有新建一条“VPN”功能Evidence；我们只把FAQ的免费证据用于定价。两边官方页面关于VPN互相矛盾，已作为未解决资料冲突报告，FAQ的“没有内置VPN”没有被写成工具能力。

## 4. 无法核实或保留的事项（不计作已证实）

1. **Firefox官方页面互相矛盾，保留给编辑/来源方。** 首页(current)有促销文字 “New Free Built-in VPN in Firefox Now with unlimited data through January 2027”，旧ev-firefox-01 quote也说 has a free built-in VPN；但同一官网FAQ明确写到 “Firefox does not have a built-in VPN … Mozilla VPN … in addition to … Firefox Browser”。本次不推断哪一个是最终事实或促销适用范围，不将VPN作为能力/免费依据，不修改旧quote。`ev-firefox-02`是独立FAQ直接证明**浏览器本身免费**。旧的free VPN字样仍会触发旧词面匹配；这是R2-C的语义问题（见9节）。
2. **Stirling AI “Local Only”不可用**：官方明确有此限制；因“local”会让旧`本地`硬约束误支持Stirling，本次只在`core_features`写条件并报告，不放进Evidence。后续需修term语义（R2-C-03）。
3. **VSCode共享调试的详细语言/平台差异**：官方platform-support表说明not complete universally；内部还有按语言表（部分shared debugging N/A）。本次只引用“不是全部普遍完整支持”的说明，未把整表放入Evidence，也未承诺某具体语言必支持共享调试。
4. **官方页会变**：日期2026-12-15的抓取/核验；没有全站快照，只有一个页面quote。价格/SSO/部署可能随官网更新。
5. **没有跑真实模型推荐回归**：本次是证据/文案数据修改；0次模型API，未读取/输出API Key。116项离线/确定性测试和16项I-03回归已通过；不能替代真实模型端到端好评测，留待后续正常评测。
6. **未对新Evidence逐条验证官方来源未来的可达性**：今天HTTP200；以后需要例行链接核验，本次不改证据验证机制。
7. **LosslessCut P0仍未解决**：按授权完全未动，见9节独立R2-C建议；不能宣称现在的`cev-cb072760-2`证明裁切/修剪不重编码。
8. **`core_features_json`不进入buildCatalog**：本次修复的是tool profile文案与Evidence；未来模型是否能稳定利用`summary`/新证据未经过真实模型复测；旧工具其它unsupported细节未重审（不扩大范围）。

## 5. buildCatalog 实际读取验证

```
before: 21 tools, 64 tool-linked evidence (DB69 -5 opp)
after : 21 tools, 81 tool-linked evidence (DB86 -5 opp)
```
- `buildCatalog(db)`（导入真实`mvp1/src/prompt.mjs`，不是手写复制）实测：**21个tool、81条evidence、81个unique ID**；**新增17/17都在catalog**；**全部81条tool-linked都在catalog**；5条opportunity-only未进入；无丢失旧evidence。 
- 新Evidence按工具：VSCode7、Krita7、LibreOffice3、Stirling13、Firefox2；其它工具计数原样（如Mermaid10、Inkscape5、HandBrake4…）。 
- `buildCatalog`输出字段仍是`profile_summary`,`use_cases`,`evidence[{evidence_id,claim,quote}]`等，schema没有改变；`core_features`仍未进入catalog（因此core_features条件不至于误触发hard；也只是profile注释）。
- `validateEvidenceDataset`：86条全部合法（source URL、required fields、verification status、verified_at datetime、tool ID均通过）；86 verified；0 unverified；0 needs_review。
- 17条新增quote逐段在对应官方页面正文按token连续匹配（`…`之外）；全部来源HTTP200。来源类型：官方docs/官网。无第三方/无opportunity有tool_id。

## 6. 数据库完整性检查

| 项 | 前 | 后 |
|---|---|---:|
| tools | 21 | 21 |
| evidence | 69 | 86 |
| tool-linked | 64 | 81 |
| opportunity-only | 5 | 5 |
| verified | 69 | 86 |
| candidate_events | 41 | 41 |
| pending candidates | 24 | 24 |
| integrity_check | ok | **ok** |
| foreign_key_check | 0 | **0** |
| DB digest（与审计同算法的全表hash） | ce1dafc287db9d97294a524edd69b2a082378e7a2a7960429fabb2491b4876ad | **0fc4ceeab9a92cc3e262d49276ca641f9e29c5941edc62f8d780923544ba09a3** |
| .data/mvp0.sqlite SHA256 | 48eb89e53b6487c58e0bddfc9435f04cde865661891ac89bcaa34389918975cb | **4b9f51ccfc907d2566c41fe792d8659d0311d3e15868168b7c5953299c4bc3bb** |

**字段级差异：** evidence +17、no deleted、只ev-firefox-01.claim发生变化；tools无增删，只4个summary/pricing/core_features字段+对应updated_at。其它所有表无行变更。  
**语义核验：** `checkHardConstraints`的17项全量before/after比，只有`Windows`、`macOS`、`Linux`的支持工具各新增`krita`、`vscode`（每条3个delta）；无其它约束变化。`本地`仍仅LocalSend（没有因为Stirling的Local Only文本误增）；`无需账号`仍LocalSend；`不重新编码`仍LosslessCut；`开放格式`仍Obsidian；`多人协作`仍Excalidraw。I03四新约束支持集/锚点ID/定义文件hash与修改前完全一致。  
- 未改动`constraint-definitions`/`constraint-check`/`prompt`/`matcher`/`output-validator`/`match-output-schema`，上面hash与审计基线一致（见JSON `protection.protected_code_hash_unchanged`）。

## 7. 测试结果

| 测试 | 结果 |
|---|---|
| `source scripts/env.sh && pnpm test`（最终数据后） | **116/116 PASS，0失败，0取消，0跳过；exit0**（duration 787.10ms） |
| `node --test mvp1/tests/i03-hard-constraints.test.mjs`（最终数据后） | **16/16 PASS，0失败**（exit0） |
| 既有MVP0/MVP1/MVP2自动化 | 在116项总套件中全部保持通过；没有删改测试或降低断言 |
| 模拟provider/匹配/grounding回归 | 在116项总套件中；未调用真实模型 |
| 真实LLM推荐回归 | **未重跑**：本次没有模型API调用，0成本/0 Key；不把未跑的当结果。已有确定性推荐/约束回归已全通过 |

测试未改任何现有测试文件；所有测试使用项目现有组件。**I03四约束的回归：CT-01…CT-12全部通过（含CT-12 VSCode agent不是人类多人协作），anchor rules通过。**

## 8. Git与工作区保护检查

- 开始：HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`，branch `main`，工作区状态条目 **142**（含前轮审计报告JSON与4个pre-existing tracked修改），staged **0**。
- 数据/测试完成后（交付前）：工作区条目仍**142**，与开始逐行一致（无源文件变更）；staged0。  
- 最终新增2个交付文件：报告+JSON，条目 **144**；staged **0**。无 `git add`（staged0）无commit/push/reset/clean/checkout/切换分支；未清理/覆盖任何已有未提交修改。  
- 4个既有tracked修改 `.gitignore`、`04_DEVELOPMENT_STATUS.md`、`05_HANDOFF.md`、`package.json` 原样存在；tracked source diff为0。  
- `.env.local` 未读写/未改；其mtime `Dec 15 01:52:05 2026`早于本次任务(start18:37 CST)，文件大小439；未读取或输出任何API Key。  
- 唯一写入的数据库文件是 `.data/mvp0.sqlite`（授权Evidence/profile写入）；未改 `.data/backups`，未改其它DB拷贝。  
- **未触碰LosslessCut**：旧证据行、`cev-cb072760-2`的quote/claim/verified状态、anchor关系、constraint文件全部未变。`constraint-definitions.mjs` sha仍`22b78cd4…`、constraint-check `ade67b29…`、prompt `83bbc297…`、matcher `fdf4ad84…`。

## 9. R2-C 独立变更建议（本次未实施）

### R2-C-01（P0，必须是单独Human审阅）— LosslessCut no_reencode anchor范围

- **现状（未改）：** `constraint-definitions`中的`不重新编码`anchor仍仅`cev-cb072760-2`(tool losslesscut)。该quote是“Change the format (remux), for example from MKV to MP4, without re-encoding”，只证明remux换封装时不重新编码；不能作为裁切/修剪不重新编码的全称证据。旧E2E中的裁切请求如果靠它通过，属于范围过宽。  
- **为什么R2-B没改：** 任务明确排除修改该Evidence、verified状态、anchor/引用、constraint-definitions、constraint-check、Prompt、Matcher。本次没有任何此类改动。  
- **建议R2-C处理（只建议）：**
  1. 重新取得LosslessCut官方 Features 页（https://losslesscut.app/docs/features）中“cuts, merges and edits … without re-encoding”的直接句及限制（取决于file/format/codecs、关键帧）；以官方原文为准决定是否新增一条Evidence。
  2. 评审含义：是否替换/补充anchor只对明确的cut/trim操作生效，是否把remux-only证据降为`不重新编码`的**remux范围**，是否新增操作级（trim/remux）scope字段；**不自动改verified/不改旧quote**。
  3. 加负向测试：HandBrake不得通过；`无损`≠自动不重编码；仅有remux句不能证明裁切；在没有新官方证据前，不宣称任何工具满足裁切不重编码。
  4. 运行`constraint-check`/I-03回归，并保留anchor hash基线；需Human明确批准后再做。

### R2-C-02 — VSCode人类多人协作是否接入hard anchor

- 新`ev-vscode-03`（+04/05/06/07条件）已证明人类实时协作编辑/共享调试及限制，但本次**未改**`多人协作`的evidenceIds（仍只有Excalidraw ev-excalidraw-01/02）。  
- 因此 `checkHardConstraints(['多人协作'], vscode evidence)` 仍false，不能对用户声称“VSCode已通过多人协作hard”；但这个false不符合新官方证据能力，需R2-C考虑是否把`ev-vscode-03`作为anchor、如何处理“维护模式/需扩展登录/支持依语言平台”的scope。**测试CT-12仍应保持：ev-vscode-01的agent句绝不能当human anchor。**

### R2-C-03 — 旧词面匹配的范围/否定语境问题

- `本地/local`：Stirling官方AI页的“Local Only mode”会使Stirling错误通过`本地`（AI quote里它恰恰是**不可用**）。本次从Evidence quote/claim退出该句（condition仍在core_features/报告）；根本修复应做R2-C（例如证据范围/否定语境/更强匹配，不是继续用字面substring）。
- `免费`：ev-firefox-01 quote的“free built-in VPN”仍会字面命中免费；我们已新增FAQ `ev-firefox-02`直接证据并去掉旧claim的VPN断言。因为浏览器本身确实免费，结果没变；但证据依据的语义与来源冲突应R2-C进一步清理（不要让free VPN成为免费依据）。
- `跨平台`：如HandBrake的“Mac”没有匹配macOS；Inkscape等多平台没有literal“跨平台”。本次Krita/VS Code的平台词因新原文可验证，但旧词面差异仍存，R2-C应统一同义词/平台枚举规则并重跑，不要手改quote来迎合checker。
- 上述全部为**建议，未实施**；本次没有修改任何constraint-definitions/constraint-check/prompt。

## 10. 剩余风险与Human审阅要点

- **P0 LosslessCut仍开放**；此次PASS不包含该问题，不能把它当已解决。
- 新VSCode协作证据未接`多人协作`hard；现有系统可能“普通问答下能引用新证据，但硬过滤仍排除VSCode”，需要R2-C产品决策。
- Firefox VPN官方两页矛盾未解，我们只是对“免费浏览器”取得直接FAQ证据；不要把VPN当已证实特性。
- VSCode Live Share是维护模式且VS2026已弃用（官方）；不要写成长期有保障的新功能，也不要省略实际需扩展/登录/OS支持条件。
- Stirling的Local Only限制/ credits/SSO/来源等依赖当前官网版本与套餐，文档价格/规则后续可能改；`core_features`不受catalog引用约束机制保护，不是可直接引用Evidence。
- 0次真实模型回归（无API Key读取/无模型调用）；116离线确定测试全部通过。这不足以证明模型对新文本的推荐质量在真实流量中无变化。
- 官方资料容易更新；本次抓取是2026-12-15快照，无raw full-page快照归档。若后续复核与原文不一致，以重新抓取 + Human审核为准，不得补写引文。
- 未做全69旧Evidence重审（仅指定5工具/17新增）；旧已审计B级缺口不因本次全部消失。

---

**最终结论：PASS**（在授权范围内：五项指定整改完成，17条官方Evidence新增+4个profile+1旧claim收窄，DB/catalog/verification/tests与保护检查通过；未触碰LosslessCut/R2-C。等待Human审阅。）
