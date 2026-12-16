# MAIsland Studio — MVP-2.2 / R2-B Evidence 质量与覆盖审计报告

生成日期：2026-12-15（Asia/Shanghai）  
**最终状态：READY_FOR_REVIEW**  
**只读调查与方案设计；未实施 R2-B/R2-C，未修改任何源码、Prompt、Schema、Evidence、数据库或模型。**

机器可读结果（全部69条Evidence评估、21工具分级、17约束支持矩阵、锚点与补证建议、保护核验）：  
[mvp2_2-r2-b-evidence-quality-coverage-audit.json](acceptance/mvp2_2-r2-b-evidence-quality-coverage-audit.json)

## 1. 执行摘要

### 1.1 直接结论

**当前 Evidence 体系足以支撑受控内测/人工监控的日常推荐，但不足以支撑“所有细分功能都已证实”的公开承诺，也不足以让所有17项硬约束都覆盖同等深度。建议实施一次最小 R2-B 证据补齐/范围澄清；不要大改架构。**

- 本次重新读取当前库：**tools21 / evidence69 / candidate_events41 / pending24**；integrity ok、FK0、digest `ce1dafc2…`；安装状态与上轮I-03交付一致。
- `buildCatalog`实际送入模型目录的是 **64** 条 tool-linked verified evidence（69−5条opportunity-only）；21工具全部进入catalog。**这64条全部是官方来源**：official_website 56、github_repo 5、official_docs 2、official_repository 1。剩余5条是官方repo的**public issue tracker用户报告**，只是opportunity线索，**不进入catalog，不能当工具能力证据**。
- **69/69 verified**；无未verified、无来源不明、无第三方博客/评测。逐条quote和claim可对得上，**没有发现明显伪造、错误归属或同事实相反的quote**；无非同义完全重复quote/claim。存在1对Mermaid近似重复（官网一段 vs GitHub README，Jaccard≈0.50）与14组同URL多quote（同页多段，不是独立验证）。
- **覆盖问题仍然实质存在**：14/21工具≤2条Evidence，4个只有1条（Firefox/Git/OBS/VLC），14个旧工具的`core_features_json`、`platforms_json`、`license`为空；70条use_cases和40条core_features中的许多具体功能没有逐项证据。
- **没有C/D级**：所有21工具的核心定位都至少有一条官方直接表述，未发现明显Evidence-能力冲突/错归属。**A级12个，B级9个**（分级是核心推荐的可信度/缺口排序，不是产品能力定性；具体缺口见第10节）。
- **I-03四项锚点复核：** `无需账号`（LocalSend FAQ）范围和原文最干净；`开放格式`（Obsidian）可接受但“Free without limits”的许可范围要另核；`多人协作`（Excalidraw）合理但措辞宽泛、不是显式“多人同时编辑”；**`不重新编码`的 `cev-cb072760-2` 范围偏窄却被接入通用hard，属于P0锚点范围过宽**：原文针对remux换封装，不直接等于剪切/修剪不重新编码。LosslessCut官方当前Features页有更贴切的直接句，但尚未入DB（见第7、11节）。
- **证据质量的最大风险不是假quote，而是“profile/use_cases/core_features 超出了Evidence范围”**：如Stirling PDF的签名/证书/AI/API/MCP、VSCode的`collaborate with agents`被概括为协作、HandBrake的“Mac”不能命中macOS词条、Firefox的`免费`实际由`free VPN`字样触发。
- **旧13硬约束覆盖不均**：当前checker支持工具数：免费17、开源17、跨平台3、macOS5、Windows6、Linux6、Android1、iOS1、Notebook1、Python1、SQL1、浏览器4、本地1。新四都只有1个工具。**没有任何约束为零支持**，但覆盖极不均衡且有术语/版本假阳性/假阴性（详见第8节）。
- **成本**：本次 **0次模型API调用、¥0**；只有读脚本/SQL和2个官方页面的候选来源核验（LosslessCut docs、Krita download）。后续R2-B最小实施估计1名reviewer约0.5–1人日，0模型调用；不新增schema/code。

### 1.2 最值得优先补的5项（详见第11节）

1. **LosslessCut — `不重新编码`用于裁切/修剪的直接证据（P0）**：当前anchor只覆盖remux；官方Features页已看到更合适的 “cuts, merges and edits … without re-encoding”句，但未加入。
2. **VSCode — 人类多人协作证据（P1）**：`collaborate with agents`不能证明人类多人协作；官方Live Share是候选来源，须核实当前功能与范围。
3. **Krita — Windows/macOS/Linux平台证据（P1）**：platforms_json有声明但5条evidence完全无OS，当前checker因此无法验证这些平台hard；官方下载页有系统要求。
4. **LibreOffice — Writer/Calc/Impress组件级证据（P1）**：当前只有两条“免费/开源office suite”泛句，常用三组件与具体use_cases没有直接引证。
5. **Stirling PDF — 签名/AI/API/MCP/阅读视图/Pipelines日志等宣称的官方证据或删减（P1）**：5条evidence仅覆盖部分PDF工具与Pipelines概括等；`summary/core_features`明显超出引用范围。

**答案预告：** 是否足够受控内测：**是，有边界**；可放心核心推荐：第10节A级；需先补证：第10节B级；值得实施R2-B：**是，但只做以上窄范围Evidence包和范围澄清**；不用重做69条评价、换模型或新建检索系统。

---

## 2. 数据库实际基线（本次重新读取，不沿用假设）

| 项 | 实测 |
|---|---|
| 项目 | `/Users/wang/Downloads/万事岛MAIslandStudio` |
| HEAD / 分支 | `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd` / `main` |
| Git状态 | 验证前 **140**条路径，staged **0**；4个既有tracked修改仍存在；未动 |
| 表计数 | tools **21** / evidence **69** / candidate_events **41** / pending **24** |
| DB digest / integrity / FK | `ce1dafc287db9d97294a524edd69b2a082378e7a2a7960429fabb2491b4876ad` / **ok** / **0** |
| 全部证据状态 | **69 verified**，同日核验2026-12-15（10个时点） |
| tool-linked / opportunity-only | **64 / 5**；none有两者/无归属 |
| catalog | 21 tools，**64 evidence**；`buildCatalog`过滤`verified AND tool_id IS NOT NULL` |
| I-03文件现状 | prompt `83bbc297…`、definitions `22b78cd4…`、constraint-check `ade67b29…`、matcher `fdf4ad84…`、output-validator `0a444ef8…`；与实施验收一致 |
| 前序交付 | I-03 implementation report/JSON和 E2E report/JSON均在；I-03 E2E历史结果36/36 PASS（本次未重跑模型） |
| 本次是否改业务数据 | **否**；只读连接+Python/sqlite查询；无写入、无Evidence状态/内容变更 |

**辅助盘点（结构，不代表质量好坏）：**

- Evidence来源：official_website 56、github_repo 5、official_docs 2、official_repository 1、public_issue_tracker 5（后5是opportunity-only）。
- Tool-linked evidence来源URL：64条来自 **26个URL、22个域名**；14组URL被多quote共用（最多LocalSend6、Stirling/Inkscape/Krita/LosslessCut/Mermaid各5、Mermaid GitHub5、HandBrake4）；这些是**同一官方页面多段**，不是独立外部验证。
- 证据数分布：1条=4工具；2条=10工具；4条=1；5条=4；6条=1；10条=1。**≤2条者14/21**。
- `core_features_json`空：14工具；`platforms_json`空：14；`license` null：14；`pricing_note` null：15。**70个use_cases/40个core_features条目**（主要集中于新7工具）中有许多未逐条引证。
- **5条 opportunity Evidence**（ev-opp-audacity-01, ev-opp-excalidraw-01, ev-opp-jupyterlab-01, ev-opp-obs-01, ev-opp-vscode-01）来自官方repo issue tracker：是**用户报告/需求线索**，不是厂商能力陈述；不应被当成“工具支持某能力”的证据。当前`buildCatalog`正确排除，`groundModelOutput`也不接受候选引用它们（若tool_id不匹配/目录未提供）。
- 相同quote/claim标准化重复：**0**；只有Mermaid `cev-18df3a0b-1` / `cev-9d247c76-1` 文本相似度约0.50（同一功能换转述）；没有发现相互直接矛盾的两条能力quote。
- `verified_at`只表示当时存在该quote的核验；数据库没有保存完整网页快照/hash，**不是永久事实证明**。源网页之后变更仍需复核。

---

## 3. 21个工具的 Evidence 覆盖清单

（全量证据 claim/quote/source/issue在JSON `tool_assessments`和`evidence_assessments`。本表按核心功能给等级；A/B判定解释见第10节。等级不是“该工具全靠证据完整”，而是就**核心推荐**是否需要先补证。具体缺口可在该工具JSON中查看。）

| 工具 | 名称 | Ev数 | 等级 | 核心判断（A可用核心/B先补具体缺口） |
|---|---|---:|---|---|
| 7zip | 7-Zip | 2 | A | 核心官方表述直接：高压缩率文件归档工具、免费开源。核心压缩/存档推荐可放心使用。 |
| audacity | Audacity | 2 | B | 官方证据明确免费开源录音/音频编辑；核心录制/编辑有证据。 |
| excalidraw | Excalidraw | 2 | A | 两条官方证据直接覆盖手绘虚拟协作白板、协作、开源；核心用途证据充分。 |
| firefox | Mozilla Firefox | 1 | B | 一条官方证据覆盖独立浏览器、拦截跟踪器、不出售数据；核心隐私浏览有依据。 |
| gimp | GIMP | 2 | A | 官方明确跨平台免费开源图像编辑器；核心图像编辑用途可靠。 |
| git | Git | 1 | B | 官方证据直接定义免费开源分布式版本控制系统；核心VCS用途充分。 |
| handbrake | HandBrake | 4 | A | 四条官方证据覆盖转码器、几乎任意格式到现代codec、多线程、多平台、GPL、免费；核心转码证据充分。 |
| inkscape | Inkscape | 5 | A | 官方证据覆盖专业矢量图形、Linux/macOS/Windows、免费、GPL、绘图/格式/文字/曲线；核心充分。 |
| jupyterlab | JupyterLab | 2 | B | 官方文档直接称可扩展Notebook编写/编辑环境及web-based；核心有证据。 |
| krita | Krita | 5 | A | 五条官方证据直接覆盖专业数字绘画、免费开源/GPL、笔刷/图层/辅助/动画、素材/插件、社区；核心充分。 |
| libreoffice | LibreOffice | 2 | B | 官方两句话支持free/open source office suite的广义定位。 |
| localsend | LocalSend | 6 | A | 6条官方证据覆盖跨平台、免费开源、端到端加密、离线本地网络、Apache-2.0、无需账号登录；核心文件传输证据充分。 |
| losslesscut | LosslessCut | 5 | A | 五条官方证据覆盖无损剪切音频视频、remux不重编码、OS、免费/查看源码、snapshots/CLI/HTTP；核心证据强。 |
| mermaid | Mermaid | 10 | A | 10条官方/官方repo证据覆盖JS文本图表、20+类型、Live Editor、GitHub原生渲染、v13 DOM-free、MIT；核心充分。 |
| obs-studio | OBS Studio | 1 | A | 官方证据明确免费开源、视频录制/直播、Twitch/YouTube等推流、H264/AAC录制；核心有直接证据。 |
| obsidian | Obsidian | 2 | B | 官方称免费灵活应用/私人思考；open file formats/数据自有；核心笔记/开放格式有证据。 |
| postgresql | PostgreSQL | 2 | A | 官方两句覆盖对象关系DB、开源、SQL扩展、可靠/健壮/性能、存储扩展复杂工作负载；核心DB/SQL有直接证据。 |
| python | Python | 2 | B | 官方证据确认编程语言、快速开发/整合系统、OSI开源许可、可免费使用分发（含商业）。 |
| stirling-pdf | Stirling PDF | 5 | B | 五条官方证据覆盖100+ PDF工具（edit/convert/compress/compare/OCR/redact）、Pipelines概念、浏览器/桌面/Docker、MIT核心、free plan用户额度。 |
| vlc | VLC media player | 1 | A | 官方一段证据明确免费开源跨平台播放器/framework，播放大多数多媒体、DVD/CD/VCD、多种流协议；核心播放充分。 |
| vscode | Visual Studio Code | 2 | B | 官方证据可支持代码编辑器及写代码、继续工作、open source平台；核心代码编辑有证据。 |

**A级（12，核心功能有充分可靠官方证据）：** `7zip, excalidraw, gimp, handbrake, inkscape, krita, localsend, losslesscut, mermaid, obs-studio, postgresql, vlc`。  
**B级（9，核心基本有证据但有局部/范围缺口）：** `audacity, firefox, git, jupyterlab, libreoffice, obsidian, python, stirling-pdf, vscode`。  
**C（关键功能缺直接证据、风险较高）：0；D（冲突/错误归属）：0。**  
> A级也不意味着所有`use_cases/core_features`都有逐条证据：例如Krita的OS、LosslessCut的anchor范围仍需看第7/8节；B级也不是不能用，只是不能把缺口处说成已证实。

**优先补证排序（不是等级重排）：** LosslessCut锚点（P0）→ VSCode多人类协作 → Krita平台 → LibreOffice核心组件 → Stirling超出Evidence的声明。  
**结构薄弱面：** 14工具只有≤2条evidence；OBS Studio、VLC这种1条evidence虽然一段已经直接覆盖核心（因此A），但任何具体版本/平台/限制都无法回答；不能凭数量判断质量，两方面都要看。

---

## 4. 69条 Evidence 质量分析

**全69条逐字quote/claim/source/issue在JSON `evidence_assessments`；下表给出完整名单和审计结论。** 评价标签：`direct_official`=官方来源、claim忠实摘要、支持所宣称的明确范围；`narrow`=直接但仅覆盖较窄/笼统的陈述，不代表全部profile功能；`qualified_scope`=需要限定版本/范围/关键词，否则会用过头；`broad`=宽泛目录无法支撑未列具体功能；`vendor_claim`=官方厂商性能声称未独立验证；`marketing`=营销最高级；`context_only_official_issue_report`=官方issue tracker中的用户报告，仅opportunity上下文，不是产品能力证据。

| Evidence | 工具/机会 | 来源类型 | 审计结论 | 关键问题（若有） |
|---|---|---|---|---|
| `ev-7zip-01` | 7zip | official_website | narrow | no_format_extraction_detail |
| `ev-7zip-02` | 7zip | official_website | direct_official | — |
| `ev-audacity-01` | audacity | official_website | marketing | unverified_superlative |
| `ev-audacity-02` | audacity | official_website | direct_official | — |
| `ev-excalidraw-01` | excalidraw | official_website | qualified_scope | collaboration_scope_generic |
| `ev-excalidraw-02` | excalidraw | official_repository | qualified_scope | collaboration_scope_generic |
| `ev-firefox-01` | firefox | official_website | qualified_scope | free_in_built_vpn_not_browser_price; vpn_availability_terms_unverified |
| `ev-gimp-01` | gimp | official_website | narrow | generic_image_editor |
| `ev-gimp-02` | gimp | official_website | direct_official | — |
| `ev-git-01` | git | official_website | narrow | generic_vcs_no_workflow_detail |
| `cev-97754551-1` | handbrake | official_website | direct_official | — |
| `cev-97754551-2` | handbrake | official_website | direct_official | — |
| `cev-97754551-3` | handbrake | official_website | direct_official | — |
| `cev-97754551-4` | handbrake | official_website | direct_official | — |
| `cev-4c39febc-1` | inkscape | official_website | direct_official | — |
| `cev-4c39febc-2` | inkscape | official_website | direct_official | — |
| `cev-4c39febc-3` | inkscape | official_website | direct_official | — |
| `cev-4c39febc-4` | inkscape | official_website | direct_official | — |
| `cev-4c39febc-5` | inkscape | official_website | direct_official | — |
| `ev-jupyterlab-01` | jupyterlab | official_docs | narrow | no_data_analysis_detail |
| `ev-jupyterlab-02` | jupyterlab | official_docs | direct_official | — |
| `cev-1697b624-1` | krita | official_website | direct_official | — |
| `cev-1697b624-2` | krita | official_website | direct_official | — |
| `cev-1697b624-3` | krita | official_website | direct_official | — |
| `cev-1697b624-4` | krita | official_website | direct_official | — |
| `cev-1697b624-5` | krita | official_website | direct_official | — |
| `ev-libreoffice-01` | libreoffice | official_website | narrow | generic_suite_no_module_detail |
| `ev-libreoffice-02` | libreoffice | official_website | narrow | generic_suite_no_module_detail |
| `cev-682daae8-1` | localsend | official_website | direct_official | — |
| `cev-682daae8-2` | localsend | official_website | direct_official | — |
| `cev-682daae8-3` | localsend | official_website | direct_official | — |
| `cev-682daae8-4` | localsend | official_website | direct_official | — |
| `cev-682daae8-5` | localsend | official_website | direct_official | — |
| `cev-682daae8-6` | localsend | official_website | direct_official | — |
| `cev-cb072760-1` | losslesscut | official_website | direct_official | — |
| `cev-cb072760-2` | losslesscut | official_website | qualified_scope | remux_context_only; i03_anchor_scope_overbroad |
| `cev-cb072760-3` | losslesscut | official_website | direct_official | — |
| `cev-cb072760-4` | losslesscut | official_website | narrow | open_source_license_not_directly_stated |
| `cev-cb072760-5` | losslesscut | official_website | direct_official | — |
| `cev-18df3a0b-1` | mermaid | official_website | direct_official | — |
| `cev-18df3a0b-2` | mermaid | official_website | direct_official | — |
| `cev-18df3a0b-3` | mermaid | official_website | direct_official | — |
| `cev-18df3a0b-4` | mermaid | official_website | qualified_scope | v13_beta |
| `cev-18df3a0b-5` | mermaid | official_website | vendor_claim | unmeasured_vendor_benchmark |
| `cev-9d247c76-1` | mermaid | github_repo | direct_official | — |
| `cev-9d247c76-2` | mermaid | github_repo | direct_official | — |
| `cev-9d247c76-3` | mermaid | github_repo | qualified_scope | v13_beta_context |
| `cev-9d247c76-4` | mermaid | github_repo | direct_official | — |
| `cev-9d247c76-5` | mermaid | github_repo | direct_official | — |
| `ev-obs-studio-01` | obs-studio | official_website | narrow | no_scene_source_detail |
| `ev-obsidian-01` | obsidian | official_website | narrow | generic_description |
| `ev-obsidian-02` | obsidian | official_website | narrow | free_terms_scope_unverified |
| `ev-postgresql-01` | postgresql | official_website | direct_official | — |
| `ev-postgresql-02` | postgresql | official_website | direct_official | — |
| `ev-python-01` | python | official_website | narrow | generic_language_no_domain_detail |
| `ev-python-02` | python | official_website | direct_official | — |
| `cev-d992d163-1` | stirling-pdf | official_website | broad | broad_catalogue_not_specific_feature_proof |
| `cev-d992d163-2` | stirling-pdf | official_website | narrow | pipeline_general_no_audit_detail |
| `cev-d992d163-3` | stirling-pdf | official_website | direct_official | — |
| `cev-d992d163-4` | stirling-pdf | official_website | direct_official | — |
| `cev-d992d163-5` | stirling-pdf | official_website | direct_official | — |
| `ev-vlc-01` | vlc | official_website | direct_official | — |
| `ev-vscode-01` | vscode | official_website | qualified_scope | agent_not_human_collaboration; claim_overgeneralizes_collaboration |
| `ev-vscode-02` | vscode | official_website | direct_official | — |
| `ev-opp-audacity-01` | opp-audacity-truncate-silence | public_issue_tracker | context_only_issue_report | not_product_capability |
| `ev-opp-excalidraw-01` | opp-excalidraw-selfhost | public_issue_tracker | context_only_issue_report | not_product_capability |
| `ev-opp-jupyterlab-01` | opp-jupyterlab-variable-inspector | public_issue_tracker | context_only_issue_report | not_product_capability |
| `ev-opp-obs-01` | opp-obs-preview-stutter | public_issue_tracker | context_only_issue_report | not_product_capability |
| `ev-opp-vscode-01` | opp-vscode-web-audio-cues | public_issue_tracker | context_only_issue_report | not_product_capability |

**合计：** `direct_official` 42；`narrow` 12；`qualified_scope` 7；`broad` 1；`vendor_claim` 1；`marketing` 1；`context_only` 5，共69。  
**判读：**
- 来源**官方性强**，quote/claim总体忠实；问题**主要在覆盖、适用范围和从profile延伸出的未引用声明**，不是编造来源。
- 低质量/不宜单独作为能力证据的：5个issue报告（仅opportunity）；Mermaid v13 beta/性能营销（3条）；Firefox free VPN词面错用；VSCode agent句；LosslessCut remux句；完整版profile有大量细节无直接引证。
- **精确重复检查**：0对完全重复quote/claim；14组同URL多quote不是重复证据，是同一页面多陈述；Mermaid两条近似重复（非独立验证）。
- **矛盾**：没有发现直接相反的quote；不过 `summary` / `core_features` 有时把beta/性能/许可/平台/其它能力说得比quote更广（属于scope/overclaim，不是 quote 自相矛盾）。
- **版本/过时**：Mermaid `v13`在证据中明确是beta；`HandBrake1.11.2`和Krita5.3.5为当前页面文本。其余没有明确版本戳/已归档快照，不能证明未来不变；本次未逐条重新抓取69URL。

---

## 5. 来源可靠性分析

| 来源类型 | 数量 | 可信度/用途 | 判断 |
|---|---:|---|---|
| official_website | 56 | 工具厂商官方站/官方项目页 | 高；直接代表厂商陈述，但不是独立第三方评测 |
| official_docs | 2 | JupyterLab官方文档（Sphinx） | 高；能直接证明notebook/ web-based能力 |
| official_repository | 1 | Excalidraw官方GitHub仓库 | 高；项目README可作官方陈述 |
| github_repo | 5 | Mermaid官方GitHub仓库README | 高（官方repo），但与官网多条重复，不等于独立验证 |
| public_issue_tracker | 5 | 官方repo issue tracker中的用户报告 | **上下文/机会线索**；不是厂商产品承诺，**不进入工具catalog**，不能证明工具具备某能力 |

- 64条tool-linked全部官方主源；**无第三方评测/社区转述/未明确来源**。这轮没有发现“第三方评价被当官方”的情况。
- 官方性≠事实完备：官方市场页会使用“100+ tools”“world's most popular”“100×”等营销语；这些只能按vendor claim记录。所有quote都保存原文，无模型自造URL/quote迹象。
- 验证状态只说明原文当时存在；`verified_at`全部2026-12-15且只有十个时间点。未存储完整页面快照，站点更新后需要重验。
- 机会层5条的`verification_status=verified`仅表示报价/issue文本确实存在，**不表示该问题/能力主张被产品方确认**。当前 catalog 已排除（`tool_id IS NULL`），做法正确；不应在推荐时将其当能力证据。

---

## 6. Evidence 与功能声明的匹配：具体超出例子

**已确认的直接匹配（不是问题）：** GIMP跨平台免费开源图像编辑器、Inkscape平台/GPL/矢量/文字/曲线、Krita绘画/笔刷/图层/动画/GPL、HandBrake转码/codec/多平台、LosslessCut无损剪切/remux/OS/快照/CLI/HTTP、LocalSend平台/免费/加密/离线/许可/无账号、Excalidraw手绘协作白板、VLC播放与协议、OBS录制/直播、PostgreSQL对象关系/SQL、Mermaid文本图表/GitHub渲染。  
**但以下profile/use_cases/core_features声称没有逐项证据（本轮建议不把它们当已验证事实）：**

- **Stirling PDF**：`summary/core_features`的签名/证书验证、阅读视图搜索/高亮/批注/旋转、AI助手、API/MCP、SSO/S3/SFTP/FTP/Slack/Teams/email/webhooks、Pipelines日志/CSV/Review等无引用；`cev-d992d163-1`只列edit/convert/compress/compare/OCR/redact + “dozens more”，不能代替每个具体功能；连“PDF合并”未在此quote逐项列。
- **Mermaid**：主题/颜色/字体/布局方向、内容净化/sandbox模式无引用；`v13`是beta（summary未充分qualify）；性能“50×…aim100×”是vendor benchmark。GitHub/官网两条近重复不增加独立性。
- **VSCode**：`ev-vscode-01`的“collaborate with agents”不能证明人类多人协作；调试、浏览器/不同设备 continuation、扩展安装没有直接quote；summary的“协作”要限定为Agent协作。
- **Obsidian**：`use_cases`的双向链接、本地查看/编辑无引用；`Free without limits`的商业/地域/许可范围未核。官方免费/私人思考/开放格式则有证据。
- **LibreOffice**：Writer/Calc/Impress以及“文档/电子表格/演示”具体use_cases没有引用；仅“免费/开源office suite”。
- **Git**：仅一句VCS定义。分支/协作合并/回退审计这些use_cases未引用（是常识性推断，不是证据）。
- **Python**：通用语言与许可直接；Web/数据/AI/自动化use_cases无引用；版本/平台无证据。
- **JupyterLab**：Notebook authoring/编辑和web-based直接；数据分析/可视化/执行细节未直接引用。
- **Audacity**：录音/音频编辑直接；降噪、格式/平台细节无引用。
- **OBS Studio**：录制和直播直接；场景、来源、摄像头/屏幕捕获细节无引文；平台/许可元数据空。
- **7-Zip/GIMP**：核心archiver/image editor直接用词有，但具体支持格式/解压查看/合成/格式转换细节无逐项证据。
- **VLC**：核心播放直接；具体codec/平台清单无枚举（虽然“cross-platform”词有）。
- **LocalSend**：`summary/core_features`的任意文件类型、PIN验证/HTTPS、无需服务器/零配置、WiFi最高速/无带宽限制没有引用；“无需账号”“本地/离线”“E2E加密”“免费开源”“Apache2”有直接证据。
- **Krita**：核心绘画功能充分；但其platforms_json中Windows/macOS/Linux没有evidence，当前checker不能验证Krita的平台hard；商店收费版本差异部分仅在pricing_note。
- **Firefox**：核心隐私浏览直接；“免费”当前checker的命中其实来自“free built-in VPN”这半句，不是浏览器本身定价；扩展支持无引文。

**结论：** `summary/use_cases/core_features` 是 discovery hints/运营摘要；按Prompt规则不可当引用证据。Risk是模型会读这些字段（summary/use_cases在catalog；core_features不在catalog），可能按常识补全。当前grounding能阻止“无任何引用证据的候选”，但**不能自动识别候选引用的证据是否语义上包住某个细节**（Evidence质量审计要补的上游缺口）。

---

## 7. I-03 四项新约束的 Evidence 复核

| Canonical/锚点 | 当前原文 | 范围判定 |
|---|---|---|
| **无需账号 / cev-682daae8-6** | “No. LocalSend does not require any account or login. Just install and start sharing.” | **良好**：FAQ直接回答；scope是安装/使用/分享无需账户登录；不能推出匿名协议、无需PIN、无需接收方许可。未扩大。 |
| **不重新编码 / cev-cb072760-2** | “Change the format (remux), for example from MKV to MP4, without re-encoding” | **P0范围过宽**：引文只证明remux/换封装时不重编码，**不直接证明裁切/修剪**不重编码；但当前I-03硬约束把该anchor用于“剪录屏头尾”等（E2E-03/04、R1-12）。cev-cb...1的“losslessly”**正确地**没有当anchor。 |
| **开放格式 / ev-obsidian-02** | “Obsidian uses open file formats, so you’re never locked in. You own your data for the long term. Free without limits.” | **基本良好**：直接open file formats，未指具体格式；不声称所有格式开放。附加“Free without limits”的许可范围需单核，但不影响open_format约束本身。 |
| **多人协作 / ev-excalidraw-01/02** | “virtual collaborative whiteboard… collaborative and end-to-end encrypted” | **合理但偏宽**：支持协作白板，但没有明确“多人同时编辑/共享方式/权限”；“多人”是合理上下文推断，需scope注记。不能拿VSCode的agent句作同类证据。 |

**附加发现：**
- 没有证据被“错误地同时用于多个不同约束”：例如 `ev-obsidian-02`确实同时支持`免费`和`开放格式`（原句两者都有）；`ev-excalidraw-02`支持`开源`和`多人协作`（原句都有）；`ev-gimp-01`支持多个平台（原句列多个OS）。这些是多属性句的合法共用，不是错用。
- 但旧词面匹配有两类值得复核：**Firefox `免费`由“free VPN”命中**（可能是假满足）；**跨平台只3工具**，Inkscape/Krita等有平台信息但不含`跨平台`字面 →检查器不能认可（可能是假阴性）。这种属于旧13约束语义，不只是Evidence数量，需R2-B数据+后续单独规则审查。
- **对I-03建议：不要直接改锚点或放宽；先在R2-B补LosslessCut官方features原文、VSCode人类协作原文，再在授权范围内单独review anchor映射。**

---

## 8. 17项 canonical constraints 的 Evidence 覆盖

以下“支持工具”为**当前 `checkHardConstraints` 在每工具全部tool evidence上返回ok**的结果（程序实测；非独立真值）。它体现当前可机检面，不是“工具是否实际具备能力”的全称结论。

| Canonical | 支持工具数 | 当前支持的tool_id | 缺口/警告 |
|---|---:|---|---|
| 免费 | 17 | 7zip,audacity,firefox,gimp,git,handbrake,inkscape,krita,libreoffice,localsend,losslesscut,mermaid,obs-studio,obsidian,python,stirling-pdf,vlc | Firefox is matched only because the quote contains “free built-in VPN”; the browser price claim is not directly evidenced. Verify before treating as hard. |
| 开源 | 17 | 7zip,audacity,excalidraw,gimp,git,handbrake,inkscape,krita,libreoffice,localsend,mermaid,obs-studio,postgresql,python,stirling-pdf,vlc,vscode | LosslessCut is not matched because its evidence says “look at the code” but not an explicit open-source licence; GPL metadata not citable. This is a false-negative for a possibly valid claim. |
| 跨平台 | 3 | gimp,handbrake,vlc | Only literal “跨平台/cross-platform” hits count. Tools with platform lists but no exact term (e.g. Krita, Inkscape for cross-platform) are missed. Do not infer from platforms metadata. |
| macOS | 5 | gimp,inkscape,localsend,losslesscut,stirling-pdf | Krita no OS evidence; HandBrake quote says “Mac” but checker evidence-term is “macos/mac os x”, so macOS fails despite semantic support. |
| Windows | 6 | gimp,handbrake,inkscape,localsend,losslesscut,stirling-pdf | Krita no OS evidence; other declared platform metadata not citable. |
| Linux | 6 | gimp,handbrake,inkscape,localsend,losslesscut,stirling-pdf | Krita no OS evidence; other declared platform metadata not citable. |
| Android | 1 | localsend | Only LocalSend evidence names Android. No other coverage. |
| iOS | 1 | localsend | Only LocalSend evidence names iOS. No other coverage. |
| Notebook | 1 | jupyterlab | Only JupyterLab. |
| Python | 1 | python | Only Python. |
| SQL | 1 | postgresql | Only PostgreSQL. |
| 浏览器 | 4 | firefox,jupyterlab,mermaid,stirling-pdf | Literal browser/web-based hits; not all browser-capable tools. |
| 本地 | 1 | localsend | Only LocalSend quote includes local. |
| 无需账号 | 1 | localsend | Anchor cev-682daae8-6/localSend only. |
| 不重新编码 | 1 | losslesscut | Anchor cev-cb072760-2/losslesscut only; scope only remux → anchor overbroad. |
| 开放格式 | 1 | obsidian | Anchor ev-obsidian-02/obsidian only; exact open file formats; other tools unknown. |
| 多人协作 | 1 | excalidraw | Anchors ev-excalidraw-01/02 only; VSCode agent evidence not allowed; coverage extremely narrow. |

**核心发现：**
- **没有任何约束为0支持**。但有10/17只有1个工具支持：Android、iOS、Notebook、Python、SQL、本地、无需账号、不重新编码、开放格式、多人协作；相对狭窄不等于缺陷（Python语言/Notebook等本来如此），但“覆盖广度”低。
- **新4项各只有1工具**：`无需账号`=LocalSend；`不重新编码`=LosslessCut；`开放格式`=Obsidian；`多人协作`=Excalidraw。符合锚点设计，但若用户需求匹配其他能力，就可能被安全地判unknown而不是错推荐；这是覆盖上限。
- **跨平台仅3个**：GIMP/HandBrake/VLC。Inkscape/Krita/Stirling等有多个平台信息，但quote或claim没有`跨平台`词（或仅有平台列表），所以不能过`跨平台`约束。Krita的platforms元数据完全无evidence；HandBrake的“Mac”因词表证据term是`macos/mac os x`不能命中`macOS`hard。应优先补原文/只做scope明确。
- **Firefox `免费`**由“free built-in VPN”命中 → 旧词面检查的**假阳性风险**。不要用它作为“Firefox浏览器免费”的硬证据；需要浏览器定价的正式证据。
- **LosslessCut `开源`**当前checker不支持：evidence有“look at the code”但无open source/GPL明确表述；license字段GPL不是可引用evidence。说明“平台/许可/定价元数据不送catalog”也导致可验证性不足。
- 需要重点补的硬约束覆盖：P0 `不重新编码`（scope）；P1 `多人协作`（VSCode人类协作）；P1 `平台`（Krita）；`跨平台`语义规范化待Review；其它任务频度低可P2。
- **同一Evidence多约束**：如 obsidian-02(免费+开放格式)、excalidraw-02(开源+多人协作)、gimp-01(跨平台+平台)、localsend-1(平台)等均由同一原句的明确多属性支撑，**未发现错用**。不能仅因同ID出现多次就判重复/误用。

---

## 9. 推荐场景中的 Evidence 缺口

1. **是否能支持用户核心功能**：主干（图像/绘画/矢量、转码/剪切、文件传输、文本图表、协作白板、媒体播放、录制直播、数据库/SQL）有直接官方证据；办公三组件、文档库双向链接、调试/扩展、Stirling高级PDF功能等需补。
2. **是否满足硬约束**：I-03第7节与第8节；新4可机检但锚点scope有问题；“免费/跨平台/平台/开源”存在词面命中/漏判示例。不能用模型/常识补。
3. **特定操作方式**：LosslessCut“不重编码裁切”只能由remux句间接/不充分；HandBrake转码≠一定体积缩小；Mermaid主题/sanitize无证据；Stirling“merge”未在quote逐项列（只dozens more）。
4. **平台**：已声明平台的7工具中，Krita无evidence；HandBrake macOS词条不命；部分旧工具无platforms；平台不能从`platforms_json`自动当证据（且该字段未送catalog）。
5. **功能限制**：证据几乎不谈限制；新找到的LosslessCut features页明确“取决于file/format/codecs、关键帧切割限制”，但目前DB quote没有；Obsidian免费条款/Stirling免费额度限制未充分。必须在推荐时诚实说unknown，不把兼容性当保证。
6. **工具间差异**：主要差异有证据（GIMP图像vs Krita绘画vs Inkscape矢量；HandBrake转码vs LosslessCut无损/remux；Excalidraw人类白板vs Mermaid文本图表）；但LibreOffice vs其它office、VSCode human collab、Stirling其它PDF功能与别的工具差异支撑薄。
7. **模型是否会用名称/常识补全**：风险存在；`summary/use_cases`在catalog而常常超出evidence。Grounding只查引用是same tool的verified evidence，**不挑它是否真支持那句话**。故R2-B重点补充证据并收紧profile/use_cases措辞，避免“看似有引用、实际泛化”。

---

## 10. A/B/C/D 工具分级

**分级标准：** A=核心能力有直接且足够具体的官方证据（核心推荐可放心；仍有细项可补）；B=核心大致支持，但有一个以上重要具体功能/属性无直接证据（推荐需限定）；C=关键功能缺直接证据且推荐风险高；D=明显冲突或错误归属。**这是审计优先级，不是法律结论；不是按evidence数量排名。**

| 等级 | 工具 | 依据/下一步 |
|---|---|---|
| **A（12）** | 7zip, Excalidraw, GIMP, HandBrake, Inkscape, Krita, LocalSend, LosslessCut, Mermaid, OBS Studio, PostgreSQL, VLC | 核心用途有官方直接句；但分别要记得特定缺口：Krita平台、LosslessCut anchor、Mermaid beta、LocalSend细节、7zip/GIMP/VLC详情、OBS场景。不能把非核心声明也说过头。 |
| **B（9）** | Audacity, Firefox, Git, JupyterLab, LibreOffice, Obsidian, Python, Stirling PDF, VSCode | 核心粗推荐仍有证据；但具体功能/条款缺口明显，详见第6节。**建议在提及相应细节/用于关键决策前补证**；不能作“所有细节已确认”推荐。 |
| **C（0）** | — | 未发现“关键功能完全缺直接官方证据”到需要降级的工具（B级多数仍有一句核心直接证据）。 |
| **D（0）** | — | 未发现明显冲突或错误归属：64工具证据tool归属正确，来源为官方；所有FK一致；无quote反证同一功能。 |

**“可以放心用于核心推荐”的A级不是保证：** 例如用户要求“不重新编码裁切”时 LosslessCut 虽然A仍受P0锚点范围风险；要求Krita平台则缺证据。**这些需要按用途+约束逐条看，不是单看等级。**

---

## 11. 补证优先级与建议官方来源

### 11.1 最值得优先补的5项

| 优先级 | 工具/能力缺口 | 推荐官方来源（需人工核实并摘原文） | 具体核实问题 | 价值 | 找不到可靠原文时 |
|---|---|---|---|---|---|
| **P0** | LosslessCut — `不重新编码`用于裁切/修剪 | <https://losslesscut.app/docs/features>（2026-12-15本次HTTP200看到原文） | “cuts…without re-encoding”原文及适用条件；功能受file/format/codecs、关键帧影响。 | 补上P0 anchor scope；防止把remux句误用到裁切。 | 不扩大anchor；对裁切语境保持unknown；**不得用无损=不重编码**。 |
| **P1** | VSCode — 人类多人协作 | [VS Code Live Share官方介绍](https://code.visualstudio.com/blogs/2017/11/15/live-share) + 核实当前Live Share docs | 是否仍支持真正多人共同编辑/调试、需扩展/帐号/平台/限制；不能算AI agent。 | 若成立，可为`多人协作`增加第二工具锚点；否则清理summary的协作暗示。 | 继续阻止VSCode满足`多人协作`；不扩锚点。 |
| **P1** | Krita — 平台（Windows/macOS/Linux） | <https://krita.org/en/download/>（已看到System Requirements原文） | 当前版本OS最低要求（页：Win8.1+/macOS10.15/Linux）、架构和GPU条件。 | 常用平台hard可直接验证，不再靠 platform元数据/常识。 | 不宣称平台hard满足；显示unknown。 |
| **P1** | LibreOffice — Writer/Calc/Impress | <https://documentation.libreoffice.org/> 的官方Getting Started Guide/产品页 | 官方是否明确列Writer(word processing)、Calc(spreadsheets)、Impress(presentations)及核心用途；选可逐字引用的当前版本。 | 高频办公三件套有直接证据；减少依赖名称推断。 | 仅说免费/开源办公套件，不承诺组件。 |
| **P1** | Stirling PDF — 未引用的核心能力 | <https://www.stirling.com/> 官方feature/pricing/docs | 签名/证书、AI/API/MCP、阅读视图、Pipelines log/CSV/Review、SSO/S3等是否当前/哪个付费档；及PDF合并等具体操作。 | 防止profile声明大于证据；避免推荐不存在的付费/功能。 | 从summary/core_features删去或标未验证，不用“dozens more”推论。 |

### 11.2 第二批（可随后，不一定本轮）

- **Obsidian — 双向链接、本地vault/view/edit**：官方 <https://help.obsidian.md/> /官方 obsidian-help repo；核实后补充。  
- **Mermaid — v13当前发布状态（beta?）、主题/字体/布局、sanitize/sandbox**：官方文档/release notes。不要把vendor性能当独立测量。  
- **LocalSend — 任意文件类型、PIN、HTTPS、无服务器/零配置、速度/带宽**：官方FAQ/docs。  
- **HandBrake — 压缩更小是否保证、Mac的macOS词、平台/限制**：官方docs。  
- **VSCode — 调试/扩展/平台**：官方docs（若保留这些use_cases）。  
- **Firefox — 免费浏览器定价、VPN条款/地域、扩展**：firefox.com官方。  
- **Git/Python/JupyterLab/Audacity/OBS等 — 具体use_cases的官方docs**：按高频问法补，不要求全功能全覆盖。  

**最小范围建议：** 只做P0/P1的5项，必要时含清理未证实profile声明；不要为了“齐全”一次补全69工具所有可能功能。  
**不要做：** 新建大规模标签系统/规则引擎、自动爬全官网、把营销语全部当事实、把每句摘要都自动升高confidence。  
**无法找到可靠来源时：** 明确标记unknown/未支持、把对应`use_cases/core_features/summary`收窄到已验证范围；不要写猜测来源、不要以第三方评价替代官方。

---

## 12. 工作量与成本估计

- **本次审计**：0次DeepSeek/其他模型API调用、**¥0** API费用；仅只读SQL/Node/Python脚本、静态hash、2个官方页面直接HTTP抓取（LosslessCut features、Krita download）用于候选来源核对；另有官方URL搜索辅助。无业务数据库/模型调用。
- **推荐R2-B最小Evidence包**：5项官方资料核实+摘原文+claim/scope review；1名审阅者估计 **0.5–1人日**（不含等待Human审批）；可纯证据数据操作，**无需代码/Schema改动**；不调用模型，API成本**¥0**。若包含profile/use_cases清理、既有anchor scope更新评审，另计约0.25–0.5人日。  
- **不建议**一次做全库69条重评或全功能补证；那会显著增加人工成本、重复/低价值材料，且不能显著降低当前最高风险（P0 anchor scope和5个B类具体缺口）。

---

## 13. 未解决问题与残余风险

- 未逐条重新fetch 69个URL；只据当前DB记录、2026-12-15 verified_at和quote做静态审计。源站改版/许可变化可能使证据过期，且没有为69条存原文快照/hash。
- 本轮**没有重新调用模型**；对模型会否按这些未证实profile说法推荐，依据前序R1/E2E实际记录与源码判断；不把未调用的假设当新事实。
- 分级/“核心功能”边界是审计判断，可能可讨论（A/B争议几个点：Krita平台缺证据、Mermaid beta、本地Send细节、LibreOffice组件）；JSON写了逐条依据，便于Human复核。
- 无C/D不代表全部安全：B级缺口、LosslessCut anchor P0、Firefox关键词假阳性等需处理；**存在一个硬约束锚点范围过宽（不是当前E2E失败：E2E的正确工具确实有该证据，但语义外推）。**
- “无证据”不等于“没有功能”；不能用本轮缺口推断工具不具备能力。同样，官方营销语不是独立实测。
- 本轮没有实施R2-B/C，也没有修改17约束/anchor；修复anchor scope、增加新anchor可能涉及R2-C独立审核，需Human决定。

---

## 14. Git、数据库及文件保护核验

- 验证开始：HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`、branch `main`、状态**140**、staged**0**；4个既有tracked修改保持不动。
- 验证结束（仅加本报告和验收JSON）：状态**142**、staged**0**；未 commit/push/reset/clean/checkout/切分支；未改源码/Prompt/Schema/Matcher/Provider/约束锚点/`.env.local`。
- 数据库：tools21/evidence69/candidate_events41/pending24；digest前后相同 `ce1dafc2…`；integrity ok、FK0；**无Evidence/数据库写操作**。
- 新文件仅：`mvp2/MVP2_2_R2_B_EVIDENCE_QUALITY_COVERAGE_AUDIT_REPORT.md` 与 `mvp2/acceptance/mvp2_2-r2-b-evidence-quality-coverage-audit.json`。  
- 未修改现有I-03/DeepSeek评测/acceptance基线。

---

## 15. 最终结论与八个指定问题

**最终状态：READY_FOR_REVIEW。** 盘点充分；到Human审阅。**不是R2-B实施授权。**

| 问题 | 回答 |
|---|---|
| 1 当前Evidence足以支撑受控内测？ | **是，有条件。** 64/64 tool-linked为官方、全部verified、全部入catalog；21工具核心定位均有直接官方论述；I-03 E2E/回归已有基础。仅适合受控、人工监控；不代表全部功能已证或公共发布就绪。 |
| 2 哪些工具可放心核心推荐？ | **A级12个：7zip, Excalidraw, GIMP, HandBrake, Inkscape, Krita, LocalSend, LosslessCut, Mermaid, OBS Studio, PostgreSQL, VLC。** 仍需按已列缺口/scope限定（尤其LosslessCut anchor P0、Krita平台）。 |
| 3 哪些工具需先补证据才可靠？ | **B级9个：Audacity, Firefox, Git, JupyterLab, LibreOffice, Obsidian, Python, Stirling PDF, VSCode。** 核心粗推荐可用，但具体能力/条款须补证；C/D无。 |
| 4 哪些Evidence需重新核验？ | 优先：`cev-cb072760-2`(remux vs裁切)、`ev-vscode-01`(agent≠human)、`cev-18df3a0b-4`/`cev-9d247c76-3`(v13 beta)、`cev-18df3a0b-5`(性能vendor)、`ev-firefox-01`(free VPN≠free browser)、`ev-obsidian-02`(free条款)、`ev-excalidraw-01/02`(协作scope)、`cev-cb072760-4`(开源许可未直说)。 |
| 5 哪些硬约束仍有Evidence缺口？ | 没有0支持；P0 `不重新编码`anchor scope；P1 `多人协作`仅Excalidraw/VSCode人类协作缺；`跨平台/平台` literal/synonym缺口（Krita无OS证据、HandBrake Mac词不命中、跨平台只3）；`免费`对Firefox有“free VPN”关键词假阳性；新四项都只1工具；Android/iOS/Notebook/Python/SQL/本地只1工具。详见第8节。 |
| 6 最值得优先补的5项？ | 第11节五项：LosslessCut不重编码裁切(P0)；VSCode人类多人协作；Krita平台；LibreOffice Writer/Calc/Impress；Stirling PDF未引用能力。每项有源URL、核实问题、价值、找不到来源的降级处理。 |
| 7 是否有必要实施R2-B？ | **有，值得做但范围要小**：补Evidence和scope/清理未证实声明，提升可信度；不是重做模型或架构。 |
| 8 R2-B最小实施范围？ | Human批准后只做前5项P0/P1证据包（+可选第二批），不新增模型/检索/词表/数据库schema；不改生产；anchor变更单列R2-C审查；0模型API。 |
