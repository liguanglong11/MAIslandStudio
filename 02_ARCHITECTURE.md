# 02｜技术架构（ARCHITECTURE）

| 项 | 值 |
| --- | --- |
| 项目 | MAIsland Studio（万事岛） |
| 文档版本 | v0.5（M0-4.1B Phase 3.1 领域模型收尾） |
| 更新日期 | 2026-12-12 |
| 状态 | **设计提案**：文中所有具体技术方案均未获批准，决策状态以 `03_DECISION_LOG.md` **第 9 节（附录 D）与第 11 节（附录 F）** 为准 |
| 上游文档 | `00_MASTER_CONTEXT.md`、`01_PRODUCT_SPEC.md` |
| 本版变更 | M0-4.1B Phase 2：新增 Creator & Opportunity 模块映射、12 类长期领域对象、用户角色与 RBAC 分离、ENG-6 长期定位升级、上传资产域影响分析；**六大引擎名称/顺序/职责未变** |

> 本文档只描述结构与取舍，不含实现代码。

---

## 1. 架构原则

| 编号 | 原则 | 落地手段 |
| --- | --- | --- |
| A1 | **模块化单体**优先，不无理由上微服务 | 单进程 + 单数据库 + 应用层模块边界 |
| A2 | **三层架构**：战略引擎 → 业务模块 → 共享基础设施 | 见第 2、3 节 |
| A3 | **能力全量、按策略激活** | Capability Registry + Policy Engine |
| A4 | **资源库是事实来源，AI 只做理解、编排与解释** | 检索走 SQL；LLM 输出必须带证据引用 |
| A5 | **业务边界靠应用层约束，不靠拆库** | 模块导出 service 接口；禁止跨模块访问 Repository/表 |
| A6 | **国内/海外并列** | Provider/Adapter 抽象 + 区域路由 |
| A7 | **最小个人信息** | 必要字段、IP/UA 哈希、保留期可配置 |
| A8 | **可审计** | 高风险操作进审批队列，全部写 `audit_log` |
| A9 | **可降级** | 外部依赖失败时页面仍可用 |

---

## 2. 三层架构总览

```
┌─────────────────────────────────────────────────────────────────────────┐
│ L1  六大业务战略引擎（战略层｜不可增删改名）                              │
│  ENG-1 资源智能 │ ENG-2 增长 │ ENG-3 收入 │ ENG-4 AI Agent │            │
│  ENG-5 生态分发 │ ENG-6 全球商业与支付                                   │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ 每引擎下辖一组业务模块
┌──────────────────────────────────▼──────────────────────────────────────┐
│ L2  业务模块与领域服务（实现层｜每个模块归属唯一引擎）                     │
│  res.*  │ growth.*  │ rev.*  │ agent.*  │ dist.*  │ pay.*               │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ 复用
┌──────────────────────────────────▼──────────────────────────────────────┐
│ L3  共享基础设施与横切能力（平台层）                                      │
│  identity/authz │ audit │ approval │ notification │ storage │            │
│  jobs+outbox │ observability │ config+capability │ i18n                 │
└─────────────────────────────────────────────────────────────────────────┘

运行时形态：单个 Next.js 进程 + 单个 PostgreSQL 实例 + 对象存储（建议，待批准）
```

**分层规则**

1. L1 是**战略概念**，不直接对应代码目录；代码里体现为 L2 模块的归属关系。
2. L2 模块**只属于一个引擎**，禁止"一个模块服务两个引擎"（需要共享时下沉到 L3）。
3. L3 不包含业务规则，只提供通用能力。
4. 依赖方向只能 `L2 → L3`；`L2 → L1` 不存在（L1 不是代码层）。
5. 引擎之间的关系由 L2 模块之间的**协议调用**表达，不得跨层跳跃。

---

## 3. 引擎 ↔ 业务模块映射（建议，待批准）

| 引擎 | 业务模块（L2） | 领域服务 | 1.0 状态 |
| --- | --- | --- | --- |
| **ENG-1 Resource Intelligence Engine** 资源智能 | `res.knowledge`（工具/厂商/事实/价格/来源）、`res.taxonomy`（分类/标签）、`res.curation`（导入/去重/核验）、`res.index`（检索索引与查询） | 资源写入服务、核验状态机、索引构建 | ✅ 核心 |
| **ENG-2 Growth Engine** 增长 | `growth.discovery`（SEO/落地页/站内搜索入口）、`growth.content`（内容供给）、`growth.engagement`（收藏/反馈/纠错）、`growth.lifecycle`（通知/邮件） | 内容编排、漏斗埋点 | ✅ 基础版 |
| **ENG-3 Revenue Engine** 收入 | `rev.affiliate`（项目/链接/点击/归因/佣金）、`rev.ads`（广告位/披露）、`rev.reporting`（收入与对账） | 归因引擎、台账记账、对账 | ✅ 核心 |
| **ENG-4 AI Agent Engine** AI Agent | `agent.intent`（意图解析）、`agent.runtime`（编排/工具调用）、`agent.gateway`（多模型路由）、`agent.prompt`（提示词版本）、`agent.eval`（评测） | 推荐编排、证据装配 | ✅ 核心 |
| **ENG-5 AI Ecosystem Distribution Engine** 生态分发 | `dist.api`（对外只读 API）、`dist.feed`（结构化数据/Feed）、`dist.connectors`（第三方生态连接器）、`dist.metering`（用量计量） | 分发网关、配额与计量 | ⏸ 仅预留 |
| **ENG-6 Global Commerce & Payment Engine** 全球商业与支付 | `pay.channels`（支付通道）、`pay.billing`（计费）、`pay.settlement`（结算）、`pay.compliance`（税务/合规） | 支付路由、结算引擎 | ⏸ **1.0 占位 / 长期必备** |

**归属说明**

- 检索（`res.index`）属于 **ENG-1**：它是对资源资产的索引能力；ENG-4 通过资源服务消费，不重复实现检索。
- 归因（`rev.affiliate`）属于 **ENG-3**：它是收入核算的一部分，不属于 AI 或分发。
- 用户反馈/纠错（`growth.engagement`）属于 **ENG-2**：它的目的是留存与内容改进，写入资源库需经 ENG-1 的核验通道。

---

**M0-4.1B 模块映射（Phase 3 修订版，建议，待批准）**

> Creator & Opportunity Economy 是**跨引擎主题**，**不新增引擎**；每个模块归属唯一引擎。
> 本节映射为 **Phase 3 正式修订建议**，未经用户批准前不得视为已批准架构。

| 候选名 | 规范化模块 | 归属引擎 | 职责 | 1.0 状态 |
| --- | --- | --- | --- | --- |
| creator.profiles | `growth.creators` | ENG-2 | 创作者/开发者/服务者/推广者**业务档案**（技能、地区、作品入口、资质申请） | 预留（`inactive`） |
| creator.submissions | `res.submissions` | ENG-1 | **统一提交受理**（产品/服务/机会/内容）：提交状态、业务验收、入库触发 | 预留 |
| creator.catalog | **组合视图**（`res.submissions` + `res.knowledge`） | ENG-1 | 作品目录，不单独设模块 | 预留 |
| resource.knowledge | `res.knowledge` | ENG-1 | 资源入库、事实、来源、价格、检索索引 | ✅ 核心 |
| **opportunity.catalog** | **`opp.catalog`** | **ENG-1** | 机会内容、六类类型、**声明条件**、有效期、生命周期 | **1.0 只读发现** |
| **opportunity.curation** | **`opp.curation`** | **ENG-1** | 来源登记、证据、**六维核验**、变化检测、过期提醒 | 运营内部 |
| opportunity.matching | `agent.opportunity` | ENG-4 | 机会与能力/兴趣/地区/时间的匹配与解释 | 预留 |
| **opportunity.participation** | **`opp.participation`** | **ENG-1** | 申请、**运行时资格校验**、参与、交付、完成、争议 | 预留 |
| promotion/affiliate | `rev.affiliate` | ENG-3 | 联盟项目、推广计划、链接、**归因**、**佣金** | 平台侧 ✅ |
| commerce.order | `pay.orders` | ENG-6 | 订单、支付态、退款 | 占位 |
| commerce.settlement | `pay.settlement` | ENG-6 | 结算批次、打款 | 占位 |

> **已退役命名**：`rev.opportunities` 与 `rev.participations` **不再作为正式推荐映射**（Phase 2.3 撤回）。历史记录见 `03` D-207。

**边界约束（防重复，硬性）**

1. 推广归因与佣金计算**只属于** `rev.affiliate`；`growth.creators` **不得**承载归因或佣金逻辑。
2. 订单、支付、退款、结算**只属于** `pay.*`；`opp.*` **不得**承载资金流。
3. 机会的"发布提交"走 `opp.catalog` 的草稿态，**不**写 `res.submissions`（避免跨引擎写入）；`res.submissions` 处理产品/服务/内容。
4. 收藏（favorite）是用户侧书签，**不写** `opp.participation`；两者不得混用同一状态机。
5. `opp.catalog` 与 `opp.participation` 是**两个独立模块**：各自拥有对象、状态机与应用服务，仅通过服务与事件交互。
6. 归档/下架**只改变可见性与申请入口**，不删除、不自动终止既有参与与争议记录。

**模块归属图（与上表一一对应）**

```mermaid
graph TB
  subgraph E2["ENG-2 Growth"]
    CR["growth.creators<br/>业务档案"]
  end
  subgraph E1["ENG-1 Resource Intelligence"]
    SB["res.submissions<br/>统一提交受理"]
    RS["res.knowledge<br/>资源事实"]
    OC["opp.catalog<br/>机会内容与生命周期"]
    OV["opp.curation<br/>来源与六维核验"]
    OP["opp.participation<br/>申请/参与/交付/争议"]
  end
  subgraph E4["ENG-4 AI Agent"]
    OM["agent.opportunity<br/>匹配与解释"]
  end
  subgraph E3["ENG-3 Revenue"]
    RA["rev.affiliate<br/>链接/归因/佣金"]
  end
  subgraph E6["ENG-6 Commerce"]
    PO["pay.orders"]
    PS["pay.settlement"]
  end

  CR -->|"作者"| SB
  SB -->|"产品/服务/内容"| RS
  SB -->|"机会"| OC
  OV -.->|"核验结果"| OC
  OC -->|"申请窗口"| OP
  CR -->|"申请人"| OP
  OC --> OM
  CR --> OM
  RS -->|"联盟项目"| RA
  OC -->|"推广型"| RA
  OP -.->|"完成事件（可选）"| RA
  OP -->|"服务型"| PO
  PO -->|"支付/退款"| PS
  RA -.->|"收益权利"| PS
```

## 4. 模块边界与数据访问约束

> **关键纠正**：模块化单体**只有一个数据库实例、一套连接池、一个事务边界**。不得按模块拆成多个独立数据库。

### 4.1 数据层

| 约束 | 说明 |
| --- | --- |
| 单库单实例 | 一个 PostgreSQL 数据库，所有模块共享同一连接池 |
| 表命名前缀 | `res_` / `growth_` / `rev_` / `agent_` / `dist_` / `pay_` / `sys_`，一眼可见归属 |
| 单事务 | 跨模块写操作在同一事务内完成，不使用分布式事务 |
| 迁移统一管理 | 所有表迁移由单一迁移目录管理，不按模块拆库迁移 |
| 外键可用 | 允许跨模块外键（同库），但**禁止跨模块直接 JOIN 业务表**（见 4.2） |

**明确禁止**：每模块独立数据库、独立 schema 实例、独立 DB 账号、跨库查询。

### 4.2 应用层（真正的边界）

| 规则 | 说明 | 强制手段 |
| --- | --- | --- |
| B1 只暴露 service | 每个模块只导出 `application/` 下的用例服务，Repository 与领域实体**不对外导出** | `package.json` 的 `exports` 白名单 + lint |
| B2 禁止跨模块 import 内部路径 | 只能 `import { X } from '@/modules/res'`，不能深入 `res/internal/*` | ESLint `no-restricted-imports` / dependency-cruiser，CI 阻断 |
| B3 禁止跨模块直写表 | 其他模块不得直接调用对方的 Repository 或写对方的表前缀 | 代码评审 + CI 规则 |
| B4 领域事件 | 跨模块副作用通过进程内事件（`tool.verified`、`click.recorded`）解耦 | 事件总线；需要跨边界一致性时用 Outbox（同库） |
| B5 用例编排 | 跨模块流程由 application 层用例编排，单事务 | 事务边界在用例层显式声明 |

### 4.3 依赖方向

```
app (Next.js 路由/RSC)
  └─▶ modules/*/application  （唯一入口）
        └─▶ modules/*/domain
              └─▶ modules/*/infrastructure
                    └─▶ sys/*（L3）
```

- 模块之间只允许 `application → application` 调用。
- `domain` 不得依赖框架、HTTP、数据库驱动。
- L3 可被 L2 依赖，L3 不得反向依赖业务模块。

---

## 5. 能力注册与激活（Capability First, Activation by Policy）

### 5.1 模型（`sys_` 前缀）

```
sys_capabilities(id, key, name, engine, maturity, risk_level, owner)
sys_capability_activations(id, capability_key, scope_type[global|region|role|user|percentage],
                           scope_value, state[inactive|shadow|active], reason,
                           activated_by, activated_at, expires_at, approved_by)
```

- 能力 key 在代码中注册（编译期常量），不可运行时新增。
- 激活记录在数据库，可按地区/角色/用户/百分比灰度。
- 敏感能力变更加审批（第 12 节）。

### 5.2 判定链

```
请求 → 能力存在？ → 有激活记录？ → 作用域命中？ → 未过期？ → 审批已完成？
     → 放行；否则返回"能力未开放"（而非 404）
```

### 5.3 1.0 能力清单（示例）

| key | 归属引擎 | 1.0 默认 |
| --- | --- | --- |
| `res.catalog.public` | ENG-1 | active（CN） |
| `res.search.fulltext` | ENG-1 | active（CN） |
| `agent.recommend` | ENG-4 | shadow → active（灰度） |
| `growth.i18n.en` | ENG-2 | inactive |
| `rev.affiliate.tracking` | ENG-3 | active（CN） |
| `rev.ads.display` | ENG-3 | inactive（待确认） |
| `dist.public_api` | ENG-5 | inactive |
| `pay.checkout` | ENG-6 | inactive |
| `opp.catalog.read` | ENG-1 | active（CN） |
| `growth.favorite.opportunity` | ENG-2 | active（CN） |
| `opp.curation.verify` | ENG-1 | inactive（内部） |
| `opp.catalog.publish` | ENG-1 | inactive |
| `opp.participation.apply` | ENG-1 | inactive |
| `growth.creator_profile` | ENG-2 | inactive |
| `res.submission.create` | ENG-1 | inactive |
| `pay.order.create` | ENG-6 | inactive |

> `growth.i18n.en`、`dist.public_api`、`pay.checkout` 在 1.0 就要**设计与骨架到位**，只是默认关闭。

---

## 6. 分层与关键用例

| 用例 | 所属引擎 | 事务 | 说明 |
| --- | --- | --- | --- |
| `SearchResources` | ENG-1 | 只读 | 筛选解析 → 索引查询 → 分页 |
| `GetResourceDetail` | ENG-1 | 只读 | 聚合事实/价格/标签/来源/披露 |
| `RecommendTools` | ENG-4 | 只读 + 记录 | 意图 → 资源召回 → 重排 → 证据装配 → 解释 |
| `RecordClick` | ENG-3 | 单写 + 事件 | 写 `rev_clicks` → 发事件 → 302 |
| `IngestConversion` | ENG-3 | 幂等写 | postback/CSV → 匹配 click → 写 conversion → 记账 |
| `SubmitCorrection` | ENG-2 → ENG-1 | 单写 | 写 `growth_corrections` → 入核验队列 |
| `ApproveAction` | L3 | 事务 + 审计 | 审批 → 执行 → 双写审计 |
| `ListOpportunities` | ENG-3 | 只读 | 1.0：筛选 + 详情 |
| `ToggleOpportunityFavorite` | ENG-2 | 单写 | 1.0：收藏/取消收藏（书签，非申请） |
| `SubmitProductService` | ENG-1 | 事务 + 审批 | 中期：提交 → 审核 → 上架 |
| `ApplyOpportunity` | ENG-3 | 事务 + 审批 | 中期：申请 → 参与 → 收益记录 |
| `MatchOpportunity` | ENG-4 | 只读 | 长期：机会与能力画像匹配（1.0 不做） |

---

## 7. 核心数据模型初稿

> 单库；表名带模块前缀；主键 UUIDv7；时间 `timestamptz`；金额整数最小单位或 `numeric(18,6)`。

### 7.1 ENG-1 资源智能

```sql
res_tools(id, slug UNIQUE, status[draft|pending|verified|stale|disputed|archived],
          name_i18n jsonb, tagline_i18n jsonb, description_md, website_url,
          vendor_id, primary_category_id, pricing_model,
          regions text[], china_accessible bool, has_free_tier bool,
          verified_at, verified_by, confidence, popularity_score,
          created_at, updated_at)
res_tool_facts(id, tool_id, kind[price|region|capability|compliance], value jsonb,
               source_id, verified_at, verified_by, status[ok|stale|conflict])
res_pricing_plans(id, tool_id, name, billing_cycle, amount_minor, currency,
                  region, notes, source_id, verified_at)
res_sources(id, type[official|affiliate|docs|manual], url, title, retrieved_at, reliability)
res_vendors(id, name, website, hq_region)
res_categories(id, parent_id, path, name_i18n, sort_order)
res_tags(id, group_id, key UNIQUE, name_i18n, synonyms text[], status[active|merged|deprecated])
res_tool_tags(tool_id, tag_id, weight)
res_search_docs(tool_id PK, tsv tsvector, tags_text, price_low, price_high,
                regions text[], quality_score, updated_at)
```

### 7.2 ENG-2 增长

```sql
growth_favorites(id, user_id, tool_id, folder_id, created_at)
growth_feedback(id, user_id, tool_id, kind[bug|price|broken|suggest], body, status)
growth_corrections(id, user_id, tool_id, field, old_value, new_value, status, handled_by)
growth_reviews(id, user_id, tool_id, rating, body, status[pending|approved|hidden])
growth_events(id, kind[view|search|click_detail], occurred_at, visitor_hash, meta jsonb)
```

### 7.3 ENG-3 收入

```sql
rev_affiliate_programs(id, tool_id, vendor_id, network, commission_type, rate numeric(10,4),
                       currency, attribution_window_days, terms jsonb,
                       status[active|paused|ended])
rev_affiliate_links(id, program_id, slug UNIQUE, destination_url, subid_param,
                    status[active|paused|blocked])
rev_clicks(id, link_id, click_id UUID UNIQUE, occurred_at, page_path, referrer,
           utm jsonb, country, device, ip_hash, ua_hash, is_bot)
rev_conversions(id, program_id, click_id, order_ref, amount_minor, currency,
                commission_minor, status[pending|approved|rejected|paid],
                occurred_at, confirmed_at, source[postback|csv|manual],
                external_id UNIQUE, raw_payload jsonb)
rev_commission_ledger(id, conversion_id, direction, amount_minor, currency,
                      fx_rate, period, entry_type[accrual|adjust|settle], created_at)
rev_ad_slots(id, placement, position, type, creative_id, disclosure_id,
             status[draft|active|paused], schedule)
rev_ad_events(id, slot_id, kind[impression|click], occurred_at, visitor_hash)
rev_disclosures(id, scope, text, version, active)
```

### 7.4 ENG-4 AI Agent

```sql
agent_runs(id, kind[intent|recommend|explain], input_fingerprint, provider_key, model_key,
           prompt_version_id, latency_ms, tokens_in, tokens_out, cost_minor,
           status[ok|degraded|refused|failed], created_at)   -- 不存用户原文
agent_recommendations(id, run_id, tool_id, rank, reason, evidence jsonb, confidence,
                      evidence_status[sufficient|insufficient])
agent_prompt_versions(id, key, version, template, active, created_at)
agent_model_configs(id, provider_key, model_key, region, role[primary|fallback|embedding],
                    weight, enabled, cost_per_1k_in, cost_per_1k_out)
```

### 7.5 ENG-5 / ENG-6（1.0 不建表，仅字段与接口预留）

```sql
-- ENG-5 预留：dist_clients, dist_api_keys, dist_usage   （1.0 不启用）
-- ENG-6 预留：pay_transactions, pay_settlements, pay_fx_rates （1.0 不启用）
```

### 7.6 L3 横切

```sql
sys_users(id, email, password_hash, status, created_at)
sys_sessions(id, user_id, expires_at, ip_hash)
sys_roles(id, key), sys_user_roles(user_id, role_id)
sys_capabilities(...), sys_capability_activations(...)
sys_approval_requests(id, action_key, payload jsonb, risk_level, requested_by,
                      status, decided_by, decided_at)
sys_audit_log(id, actor_id, action, target_type, target_id, before jsonb, after jsonb, ip_hash)
sys_outbox(id, topic, payload, status, created_at, sent_at)
sys_jobs(id, kind, payload, run_at, status, attempts)
```

### 7.7 业务不变量（必须保留）

| 编号 | 不变量 | 强制方式 |
| --- | --- | --- |
| I1 | `rev_commission_ledger` **只追加**，不更新历史金额 | 数据库权限 + 代码无 UPDATE 路径 |
| I2 | `rev_conversions.external_id` **唯一**，重复回调幂等 | UNIQUE 约束 + upsert |
| I3 | `rev_ad_slots.disclosure_id` **非空**；`active` 时披露必须有效 | NOT NULL + 触发器/应用校验 |
| I4 | `res_tool_facts` 的每条事实必须有 `source_id` | NOT NULL + 校验 |
| I5 | 金额不得为浮点；币种必填 | 类型约束（`numeric`/整数） |
| I6 | `agent_recommendations.tool_id` 必须存在于 `res_tools` | 外键 |

---

### 7.8 长期领域对象（完整愿景所需，**不要求本轮建表**）

> 说明：以下为**领域对象清单**，用于确认架构边界；SQL、索引与字段级设计在 M1 完成。
> 本表不冻结物理表结构、唯一性约束与多级归因规则。

| 对象 | 定义与职责 | 主要关系 | 关键生命周期 | 归属模块 | 阶段 | 未定规则 |
| --- | --- | --- | --- | --- | --- | --- |
| **Creator Profile** | 创作者/开发者/服务者/推广者的**业务档案**（技能、地区、作品入口、资质状态） | 1:1 `sys_users`；1:N 提交/作品/参与 | 申请 → 审核 → 激活 → 暂停/注销 | `growth.creators` | 预留 / 中期 | 角色获得机制、资质分级 |
| **Submission（统一受理）** | 提交受理记录：**受理 → 内容审核（L3）→ 业务验收 → 入库/驳回** | N:1 Creator；1:1 目标对象 | 草稿 → 提交 → 审核中 → 验收 → 入库/驳回 → 撤回 | `res.submissions` | 预留 / 中期 | 各类型验收标准 |
| **Opportunity** | 结构化机会：发布方、六类类型、**声明条件**、价值机制、核验状态、有效期 | N:1 发布方；0..N Resource | 草稿 → 待核验 → 已核验 → **open** →（**closed** / **suspended**）→ **archived** | `opp.catalog` | **1.0 只读**；中期可发布 | 机会与任务/招聘的边界 |
| **Opportunity Source** | 来源与证据：发布主体、原始来源、采集方式、证据引用、整理人 | N:1 Opportunity | 采集 → 登记 → 复核 → 失效 | `opp.curation` | 运营内部 | 采集合规边界 |
| **Declared Qualification（声明条件）** | 机会**声明**的参与要求（技能/地区/资质/名额） | N:1 Opportunity | 定义 → 生效 → 失效 | `opp.catalog` | 预留 | 条件模板化程度 |
| **Runtime Eligibility（运行时资格）** | 申请时/接受时/履约时的**实际校验结果** | N:1 Opportunity；N:1 User | 申请校验 → 接受复核 → 履约复核 | `opp.participation` | 预留 | 复核失败的处置规则 |
| **Application / Participation** | 申请与参与记录（**独立状态机，不含争议**） | N:1 Opportunity；N:1 User | applied → accepted → in_progress → delivered → **confirmed** → **completed**；或 rejected / cancelled | `opp.participation` | 预留 / 中期 | 超时规则、自动完成规则 |
| **Dispute（争议）** | **独立业务对象与独立状态机**：争议发起、证据、裁决、审计 | N:1 Participation（基数待设计）；N:1 裁决人 | opened → evidence_collecting → under_review → decided → closed / appealed | `opp.participation`（同引擎独立聚合，后续可拆模块） | 预留 | 裁决主体与流程（**D-220 待确认**）、上诉规则 |
| **Promotion Program** | **平台内**推广计划（区别于联盟项目） | N:1 发布方；N:N 机会/资源 | 草稿 → 审核 → 运行 → 暂停 → 结束 | `rev.affiliate`（扩展） | 预留 / 中期 | 与联盟项目的关系 |
| **Attribution** | 点击/转化归因；区分**归因主体**（平台/用户） | N:1 Promotion Program / 联盟项目 | 发生 → 归因 → 过期 | `rev.affiliate` | 1.0 联盟已有；中期扩展 | `subject` 字段定义、多级归因（**待定**） |
| **Commission** | 佣金/收益权利记录；来源多样 | N:1 Order / Participation / 联盟回传 | 计提 → 待确认 → 已确认 → 已结算/冲正 | `rev.affiliate`（权利） | 1.0 联盟应收；长期应付 | `source_type` 取值、分成规则（**待定**） |
| **Order** | 交易订单 | N:1 买卖双方；1:N 明细 | 创建 → 待支付 → 已支付 → 履约 → 完成/退款/取消 | `pay.orders` | 长期 | 三种交易模式选型（**待定**） |
| **Earnings Ledger** | 收益权利账本（平台收入 vs 用户应得） | 1:N Commission；按受益人与账户隔离 | 分录追加 → 汇总 → 待结算 | **待确认**（业务归属 ENG-3；物理模型待定） | 长期 | 账户模型、余额与冲正（**待确认**） |
| **Settlement** | 结算批次与打款 | N:1 收款方；1:N 待结算收益 | 生成 → 审核 → 打款 → 完成/失败 | `pay.settlement` | 长期 | 通道、税务、币种（**待定**） |
| **Review / Moderation** | **内容**审核记录（L3 机制，业务结论归模块） | N:1 提交/机会/评价 | 待审 → 通过/驳回/复审 | L3（机制） | 1.0 基础；中期扩展类型 | 审核 SLA、申诉 |
| **Verification** | **事实**核验记录（六维，业务所有） | N:1 对象 | 待核验 → 已核验 → 过期 → **待复核**（与 Participation 的 Dispute 无关） | `res.curation` / `opp.curation` | 1.0 资源事实；中期扩展 | 核验标准与来源要求 |

**关系总览（文字）**

```
User 1─1 Creator Profile 1─N Submission ──(受理→内容审核→业务验收)──▶ Resource / Opportunity / Content
Opportunity 1─N Declared Qualification
Opportunity 1─N Application ──(接受)──1:1 Participation
Participation ──(完成·可选)──▶ Commission（beneficiary=user）
Order 1─N Commission（source_type=order）
Commission N:1 Earnings Ledger（按 beneficiary_type + account_type 隔离）
Earnings Ledger ──(待结算)──▶ Settlement
Promotion Program 1─N Attribution 1─N Commission
```

**三个独立状态机（不得合并）**

| 状态机 | 关键状态 | 与其他状态机的关系 |
| --- | --- | --- |
| **Opportunity** | draft → pending_review → verified → **open** →（**closed** / **suspended**）→ **archived** | `close` 只关闭申请入口；`suspend` 停止公开展示；`archive` 归档 |
| **Participation** | applied → accepted → in_progress → delivered → **confirmed** → **completed**；或 rejected / cancelled | 机会关闭后**可继续推进**；**不包含 disputed 状态** |
| **Dispute** | opened → evidence_collecting → under_review → decided → closed / appealed | **独立对象**，通过关联关系挂到 1..N 个 Participation |

**confirmed 与 completed 的区别（避免重复状态）**

| 状态 | 确认主体 | 确认对象 | 判定主体 | 业务含义 |
| --- | --- | --- | --- | --- |
| **confirmed** | 发布方 / 需求方 | **交付物是否符合约定** | 人工确认 | 交付被接受，但不必然等于流程结束 |
| **completed** | 系统 / 业务规则 | **参与生命周期终态** | 业务规则（含超时自动完成，待定） | 参与正式结束 |

> `completed` 可由 `confirmed` 触发，也可由取消/超时规则进入（规则**待定**）；**不得用同一状态同时表达"对方认可"和"流程终态"**。

**Close / Unpublish / Archive 的区别**

| 动作 | 作用 | 对已有参与 | 对争议 | 可逆性 |
| --- | --- | --- | --- | --- |
| **Close** | 停止接受**新申请** | 不受影响，继续推进 | 不受影响 | 可重新开放 |
| **Unpublish / Suspend** | 停止**公开展示**或临时下架 | 继续独立推进 | 继续独立处理 | 可恢复 |
| **Archive** | 生命周期**归档** | 要求无进行中参与（或经合规强制归档） | **不要求无争议** | 一般不可逆 |

- **正常归档**可以设"无进行中参与"条件，但**不得成为紧急合规下架的门槛**。
- **紧急下架**：只改变可见性；已有参与与争议继续独立处理；**记录不删除**。

> **不可混淆**：`Verification`（事实核验）、`Review/Moderation`（内容审核）、`Entity Qualification`（主体资质）是**三种不同流程**，不得合并为一个状态机。

### 7.9 用户上传资产域（第 10 类）与 Creator Submission 的关系

> 依据：`07_TECH_RESEARCH_COMPARISON.md` §4.3-C 已预留"第 10 类 用户上传内容（User-Generated Assets）"，1.0 不开放。

| 维度 | 结论 |
| --- | --- |
| 与 Submission 的关系 | 上传资产是 **Submission 的附件/交付物**，不是 Submission 本身；提交记录存元数据，资产存对象存储 |
| 与 Resource 的关系 | **不得**把上传资产简单并入 `res_tools` 的普通字段；资产有独立的存储、删除、版权与审核要求 |
| 模块归属 | 资产存储归 **L3 storage adapter**；资产元数据由 `res.submissions` 引用 `asset_id` |
| 数据分类 | 保持**独立分类**（第 10 类），不并入现有九类；含个人信息时**叠加**受个人信息类约束 |
| 治理要求 | 病毒扫描、类型/大小白名单、内容审核、签名 URL、按用户隔离、删除传播（原件+衍生+CDN+备份） |
| 1.0 | **不开放上传**；仅保留接口与分类定义 |
| 待定 | 版权投诉通道、内容安全方案、衍生数据生命周期 |

### 7.10 事务、并发与模块协调（不依赖"同引擎"论据）

> **先纠正一个错误论据**：Phase 2.2 曾以"必须同一引擎才能保证单事务"论证 Participation 归属，**该论据不成立**。
> 模块化单体 + 单一主数据库下，任何两个模块都能参与同一事务；**引擎归属是业务所有权问题，不是事务能力问题**。

**四个边界必须分开**

| 边界 | 回答的问题 | 决定因素 |
| --- | --- | --- |
| 引擎归属 | 谁对该领域成败负责 | 业务战略与产品所有权 |
| 模块边界 | 谁能写哪些表、暴露哪些服务 | 代码与数据所有权 |
| 状态机边界 | 哪些状态、谁能触发 | 业务规则 |
| 事务边界 | 一次用例内哪些写入必须原子 | 一致性要求 |

**原子操作（必须单事务）**

| 用例 | 原子内容 |
| --- | --- |
| 申请创建 | 资格快照 + 申请记录 + **名额占用**（条件更新） |
| 名额控制 | `UPDATE ... SET used = used + 1 WHERE used < capacity` 或等价行锁，避免超卖 |
| 发布入库 | Submission 状态迁移 + 目标对象创建（Resource / Opportunity） |
| 接受申请 | 申请 → 参与状态迁移 + 名额确认 |
| 完成参与 | 参与完成 + 证据引用 |

**并发与幂等**

1. 名额必须用**原子条件更新或行锁**，禁止"先查后写"。
2. 重复申请用**唯一约束**（`opportunity_id + user_id + 状态窗口`）或幂等键保护。
3. 跨模块副作用走 **Outbox + 幂等消费**，消费者按事件 ID 去重。
4. 同一业务动作重放不得产生第二条分录或第二次名额占用。

**资格校验的三个时点（不得合并为一次）**

| 时点 | 校验内容 | 失败后果 |
| --- | --- | --- |
| 申请时 | 声明条件 + 运行时资格 | 拒绝申请 |
| 接受时 | 复核（条件可能已变） | 拒绝接受 |
| 履约时 | 交付证据与资格持续有效 | 拒绝确认完成 |

**模块之间禁止直接读写对方内部表**

1. 模块只导出 `application/` 服务与领域事件；
2. 跨模块只允许 `application → application` 调用；
3. 禁止跨模块 Repository 调用与直写表（CI 规则强制）；
4. 需要一致性时用 Outbox（同库），不用分布式事务。

**Order 与 Commission 的跨模块说明（修正）**

- `pay.orders`（ENG-6）与 `rev.affiliate`（ENG-3）**归属不同模块**，不得默认"订单域内单事务写入佣金"。
- 正确做法：订单状态迁移在 ENG-6 内原子完成；佣金计提由**事件驱动**（`order.paid` → ENG-3 消费，幂等），对账按事件 ID 与订单号双向核对。
- 若未来要求强一致，可在同一数据库事务内编排，但必须由**应用层用例**显式声明，且不得跨模块直写表。

## 8. ENG-4 AI Agent 引擎设计

### 8.1 证据可追溯（核心约束）

**目标**：不是"幻觉率为 0"这种不可测量的口号，而是**每条推荐都能指回资源库的具体字段，且可被人工复核**。

```
用户需求
  → 意图解析（结构化，不含结论）
  → 资源服务召回（SQL/索引，候选必须来自 res_*）
  → 重排（匹配度 / 证据充分性 / 新鲜度）
  → 证据装配（为每个候选收集 2~5 条字段级证据）
  → LLM 生成解释（只能组织语言，不得新增实体）
  → 输出校验（tool_id ∈ 候选；evidence 字段真实存在；否则拒绝输出该条）
  → 若整体证据不足 → 返回"无法给出可靠推荐"或标记"待核验"
```

**证据不足的处理（三选一，按场景）**

| 场景 | 处理 |
| --- | --- |
| 候选存在但关键字段（价格/可用地区）缺失 | 输出推荐 + 标记 `evidence_status=insufficient` + 前台提示"信息待核验" |
| 候选全部缺证据 | **拒绝推荐**，返回检索结果列表 + 说明原因 |
| 模型输出含候选之外的实体 | 丢弃该条并记录 `agent_runs.status=refused` |

### 8.2 Provider 层

```
interface LLMProvider {
  chat(req): Promise<{text, usage, providerKey, modelKey}>
  embed(req): Promise<{vectors, usage}>
}
```

| 维度 | 策略 |
| --- | --- |
| 区域 | 大陆 → 国产 provider；海外 → 当地 provider（预留） |
| 角色 | `primary` / `fallback` 按权重与健康度 |
| 成本 | 超日预算 → 降级到低成本模型或纯检索 |
| 失败 | 重试 1 次 → 切 fallback → 再失败降级为搜索结果 |
| 可复盘 | 记录 provider/model/prompt 版本 |

### 8.3 质量指标（替代"幻觉率 0"）

| 指标 | 目标 |
| --- | --- |
| 证据覆盖率 | ≥ 95% 的推荐含 ≥2 条可复核证据 |
| 无证据输出数 | **0**（由输出校验强制） |
| 证据不足拒绝率 | 记录并监控，不作 KPI 压制（宁可拒绝） |
| 首字延迟 P90 | ≤ 3 s |

---

## 9. ENG-5 生态分发（预留设计）

**定位**：把资源与答案能力输出到用户已在的 AI 生态（搜索引擎、AI 助手、开发者 API、结构化数据）。

| 能力 | 1.0 | 说明 |
| --- | --- | --- |
| 结构化数据（JSON-LD / Feed） | 设计到位，可输出 | SEO 与 AI 抓取友好 |
| 只读 API | 接口设计 + 鉴权骨架，默认关闭 | `dist.api` |
| 第三方连接器（MCP/插件） | 仅接口预留 | 不实现 |
| 用量计量 | 表结构预留 | `dist_metering` |

**约束**：分发只读资源视图，不暴露个人信息；任何对外输出都必须带来源与更新时间。

---

## 10. ENG-6 全球商业与支付（长期完整定位）

> **定位升级（M0-4.1B Phase 2）**：ENG-6 不再只是"预留占位"，而是**长期必须建成的商业与支付引擎**。
> **但 1.0 不开发支付系统、不接真实资金流、不做提现与结算。**

| 能力 | 1.0 | 长期 |
| --- | --- | --- |
| 支付通道适配（微信/支付宝/Stripe 等） | ⏸ 接口占位 | ✅ 多通道路由与降级 |
| 订单与计费 | ⏸ 数据模型预留 | ✅ 下单、支付态、对账 |
| 退款 | ❌ | ✅ 退款、红冲（**不改历史分录**） |
| 佣金相关财务协作 | ⏸ 仅应收台账（ENG-3） | ✅ 应付、结算、代扣代缴 |
| 多币种 | ⏸ 汇率快照字段 | ✅ 多币种计价与结算 |
| 结算 | ❌ | ✅ 批次、打款、失败重试 |
| 财务记录与审计 | ⏸ 部分 | ✅ 完整账务与审计留痕 |

**三种待研究交易模式（不得擅自确定唯一模式）**

| 模式 | 说明 | 资金流 | 适用条件 |
| --- | --- | --- | --- |
| **A. 平台导流** | 平台只导流，第三方直接交易 | 不经过平台 | 无支付资质时可行 |
| **B. 平台代收分账** | 平台收款后按规则分账 | 经平台 | 支付资质、资金合规 |
| **C. 直连收款** | 创作者/服务者自收款，平台收服务费 | 不经过平台（或仅服务费） | 各方具备资质 |

> **硬约束**：模式未定前**不得实现分账逻辑**；1.0 的佣金只记**应收**，不触发任何对外付款。

### 10.1 三条独立经济路径（不得串成单一流水线）

| 维度 | A 平台联盟收入 | B 用户推广收益 | C 服务/数字产品交易 |
| --- | --- | --- | --- |
| 需要 Opportunity | ❌ | ✅（推广型） | ✅（服务/产品型） |
| 需要 Participation | ❌ | ⚠️ 可选（授权登记） | ✅ |
| 需要 Attribution | ✅（subject=platform） | ✅（subject=user） | ⚠️ 可选 |
| 需要 Order | ❌ | ❌ 通常不需要 | ✅ |
| 平台收入 | ✅ **Commission**（联盟佣金） | ⚠️ **Platform Fee**（服务费/差价） | ✅ **Platform Fee**（交易手续费） |
| 用户/创作者收益 | — | ✅ **Commission**（beneficiary=user） | ✅ **Creator Earnings**（创作者/服务者应得） |
| 资金路径 | 平台收款 | 平台代收或商户直付（**待定**） | 平台代收或创作者直收（**待定**） |

**四类收入概念（不得混用）**

| 概念 | 定义 | 典型来源 | 受益人 |
| --- | --- | --- | --- |
| **Commission** | 联盟或推广产生的**佣金权利** | 路径 A / B | 平台或用户（由 beneficiary 决定） |
| **Platform Fee** | 平台在交易或服务中收取的**服务费 / 手续费** | 路径 C | 平台 |
| **Creator Earnings** | 创作者/服务者因**销售或交付**应得的收益 | 路径 C | 创作者 / 服务者 |
| **Settlement** | 将已确认权利或收益**实际支付**的过程 | 应付方向 | 收款方 |

> 禁止：把所有平台收入统一称为 Commission；把平台收入与用户推广收益混为一谈；把创作者销售收入视为平台佣金。
> `Commission` 的受益人可为平台或用户，但**账务必须按 beneficiary 隔离**；物理表与账本模型**不冻结**。

**三个不可混淆的关系**

1. **Attribution 独立于 Participation**：平台联盟路径无参与；参与也可无归因；1 次参与可对应 N 条归因。
2. **Commission 独立于 Order**：`source_type ∈ {affiliate_report, order, manual}`；路径 A/B 不经过 Order。
3. **Earnings ≠ Settlement**：前者是权利（应得），后者是履行（打款）。结算只读已确认收益，失败产生冲正分录，不改历史。

### 10.2 Earnings Ledger 的边界（本轮不冻结）

| 项 | 当前结论 |
| --- | --- |
| 业务归属 | 收益**权利**属 ENG-3；**结算**属 ENG-6 |
| 物理模型 | **待确认**：单账本 + 维度隔离，或双账本，均未定 |
| 候选维度 | `beneficiary_type`、`account_type`、`source_type` 仅作候选记录，**不冻结字段与约束** |
| 禁止 | 平台收入与用户应得直接汇总；用 Order 覆盖全部 Commission 来源 |

> **不得**将平台服务费、交易手续费、联盟佣金与创作者收益统一命名为 `Commission` 并混算；必须在 `account_type` / `source_type` 上可区分。

## 11. 权限模型

| 层 | 机制 |
| --- | --- |
| 认证 | 会话 Cookie（HttpOnly/Secure/SameSite=Lax）+ CSRF；登录方式**待确认** |
| 授权 | RBAC（`viewer` / `editor` / `verifier` / `finance` / `admin`）+ 资源级校验 |
| 敏感操作 | Step-up：二次确认 |
| 后台隔离 | `/admin` 全路由强制鉴权，默认拒绝 |
| API | 角色 + 能力激活双重判定 |

**禁止**：前端隐藏按钮当权限控制；服务端用例层必须校验。

---

### 11.2 用户参与角色 ≠ 后台 RBAC（必须分离）

| 维度 | 用户参与角色 | 后台管理 RBAC |
| --- | --- | --- |
| 集合 | Explorer / Developer / Promoter / Creator / Provider / Partner | viewer / editor / verifier / finance / admin |
| 作用对象 | 业务能力（发布、参与、推广） | 后台操作（录入、核验、审批、结算） |
| 是否互斥 | **可同时拥有多个** | 按最小权限授予 |
| 控制方式 | 业务资格（qualification）+ 能力激活 | 角色 + 资源级校验 |
| 存储 | 业务域（如 `growth.creators`） | `sys_roles` / `sys_user_roles` |

**禁止**

1. 把 Creator / Provider 等业务角色直接写成 RBAC role。
2. 用后台角色替代业务资格判定（例如"是 admin 就能发布产品"）。
3. 假设角色互斥（同一用户可同时是 Creator + Promoter）。

**能力叠加判定**：同一用户的不同能力，由**各自的资格与门禁**独立判定；一个能力通过不代表其他能力通过。

## 12. 审批与 Hybrid 自动化

| 操作 | 风险 | 自动化级别 |
| --- | --- | --- |
| 内容草稿、标签建议、纠错分类 | 低 | 自动执行 |
| 批量导入预览、去重建议、价格变动提示 | 中 | 自动 + 人工确认 |
| 商业位上架、佣金率修改、排序权重调整 | 高 | 人工审批 |
| 能力激活/关闭、数据删除、导出用户数据 | 极高 | 双人审批 + 审计 |

```
触发 → 生成 sys_approval_requests → 队列 → 通过/拒绝（记录理由）
     → 通过则执行 + 写 sys_audit_log；拒绝则回滚
     → 超时（建议 48h）自动过期
```

---

### 12.1 L3 与业务审核的职责边界

> L3 提供**通用治理机制**；业务模块持有**业务结论**。

| 概念 | 本质 | 归属 | L3 提供 | 业务提供 | 禁止 |
| --- | --- | --- | --- | --- | --- |
| **Review / Moderation** | 内容合规审核 | 共享能力 | 队列、规则配置、记录、审计 | 业务定义审什么、阈值、SLA | L3 决定是否上架 |
| **Approval** | 通用审批流 | L3 基础设施 | 请求、步骤、决策、超时 | 业务注册 action 与风险等级 | 业务自建审批引擎 |
| **Verification** | 事实核对 | **业务所有** | 证据存储、审计 | `res.curation` / `opp.curation` 六维核验 | L3 判定事实真伪 |
| **Entity Qualification** | 主体资质 | **业务所有**（`growth.creators`） | 审批流、凭证存储 | 资质规则与有效期 | 资质通过 = 所有参与资格 |
| **Submission Review** | 提交物审核编排 | **业务模块**（`res.submissions`） | Review + Approval 服务 | 编排内容审核、业务验收、入库 | 内容通过即入库 |
| **Opportunity Verification** | 机会六维核验 | **业务所有**（`opp.curation`） | 审计 | 逐维记录与复核 | 合并为单一状态位 |

**四条硬规则**

1. **L3 不持有业务结论**：L3 记录谁在何时批了什么；资源是否上架、机会是否可推荐由业务模块持有。
2. **ENG-1 不负责系统 RBAC**：权限判定只走 L3 `authz`；ENG-1 可发起资质申请，但不能授予系统权限。
3. **内容审核通过不等于资源入库**：审核是发布流程的前置条件，入库是业务状态迁移。
4. **主体资质通过不等于获得所有机会参与资格**：资质是宽条件；具体机会资格由 `opp.participation` 在申请/接受/履约三时点判定。

## 13. 审计、可观测与扩展路径

**审计**：`sys_audit_log` 只追加；记录谁/何时/对象/改前改后/IP 哈希；财务操作保留原始报文。

**可观测**：结构化日志、关键链路追踪、指标看板、错误上报；外部依赖调用必须有超时与熔断。

**扩展路径**

| 触发条件 | 动作 |
| --- | --- |
| 采集/任务压垮 Web 进程 | `res.curation` 抽为独立 worker（同库） |
| 检索性能不达标 | `res.index` 内部替换为独立检索引擎，接口不变 |
| 模型成本失控 | `agent.gateway` 独立服务 + 队列 |
| 参与写入压垮 E1 | `opp.participation` 抽为**同库**独立 worker，引擎归属与事务模型不变 |
| 生态调用量增长 | `dist.*` 独立网关 |
| 跨境支付启用 | `pay.*` 独立服务（强合规隔离） |
| 团队 > 8 人且模块冲突频繁 | 按引擎拆分服务，先拆 ENG-3 与 ENG-5 |

**现在不做**：不预建消息队列、不预拆服务、不按模块拆库。

---

## 14. 部署与运维（建议，待批准）

| 项 | 建议 | 备注 |
| --- | --- | --- |
| 运行形态 | 单 Node 进程（standalone）+ PM2/systemd 或单机 Compose | 无常驻编排 |
| 数据库 | 国内云托管 PostgreSQL（VPC + 白名单 + SSL） | 备案与厂商待确认 |
| 静态资源 | 对象存储 + CDN | — |
| 反向代理 | Nginx（TLS、压缩、限流） | — |
| 环境 | dev / staging / prod | 配置走环境变量 |
| 备份 | 每日全量 + binlog，7/30 天 | — |
| 观测 | 结构化日志 + 错误上报 + 指标看板 | 国际 SaaS 可达性差 |

**成本估算（1.0，月）**：服务器 ¥60–150；RDS ¥60–300；对象存储/CDN ¥20–100；域名证书 ¥10；模型调用 ¥50–500。合计约 **¥200–1000/月**。

---

## 15. 安全与合规

| 项 | 措施 |
| --- | --- |
| 个人信息 | 最小收集；IP/UA 哈希；AI 不存原文；保留期可配置（**数值待确认**） |
| 账号 | 密码哈希（argon2/bcrypt）、登录限流、会话过期 |
| 传输 | 全站 TLS |
| 注入 | 参数化查询（ORM/预编译） |
| 合规 | 隐私政策、用户协议、广告标识、Cookie 告知、删除入口 |
| 供应链 | lockfile 锁定（**待实测**）、依赖审计 |

---

## 16. 测试策略

| 层 | 工具建议 | 覆盖 |
| --- | --- | --- |
| 单元 | Vitest / `node:test` | 金额、归因匹配、证据装配、状态机 |
| 集成 | Vitest + 本地 PG | 迁移、事务、Outbox、postback 幂等 |
| E2E | Playwright（已锁 1.56.1，未安装） | 搜索→详情→跳转、后台审批 |
| 数据质量 | 自研脚本 | 缺来源、过期、冲突、重复 |
| 质量回归 | 评测集 | 推荐证据覆盖率 |

**门禁**：类型检查 + 单测 + 数据质量必须通过才允许发布。

---

## 17. 技术选型对比

> **全部为建议方案（待批准）**。既有记录只确认了"技术方向"，**不等于冻结技术栈、版本与供应商**（第一轮审查意见）。

| 领域 | 建议方案 | 优点 | 缺点/风险 | 国内可用 | 结论 |
| --- | --- | --- | --- | --- | --- |
| 框架 | Next.js（App Router）+ TypeScript | SSR/ISR 强、SEO 好、前后台同栈 | 升级破坏性变更、构建较重 | 高 | **建议（待批准）** |
| ORM | Drizzle + SQL 迁移 | 类型安全、SQL 可控 | 生态较小 | 高 | 建议（待批准） |
| 数据库 | PostgreSQL 16+ | JSONB/FTS/trgm/pgvector 一体 | 需托管实例 | 高 | 建议（待批准） |
| 搜索 | PG FTS + `pg_trgm`（应用层分词） | 零额外服务 | 10 万级后受限 | 高 | 建议（待批准），`pg_trgm` 待实测 |
| 缓存 | 进程内 LRU + HTTP 缓存 | 零运维 | 多实例不共享 | 高 | 建议（待批准） |
| 队列 | PG 表 + 定时任务 | 与事实库同事务 | 吞吐有限 | 高 | 建议（待批准） |
| 认证 | 邮箱密码（具体库待定） | 简单可控 | 微信/手机需另接 | 高 | 待确认登录方式 |
| i18n | 路由级多语言 | 结构清晰 | 工作量 | 高 | 建议（待批准） |
| UI | Tailwind + shadcn/ui | 轻、可定制 | 需设计规范 | 高 | 建议（待批准） |
| 部署 | 国内云单机 + Nginx + 托管 PG | 便宜可控 | 需备案 | 高 | 建议（待批准），备案待确认 |
| LLM | 国产模型 + Provider 抽象 | 可用、成本低 | 能力弱于顶级模型 | 高 | 建议（待批准），供应商与版本未冻结 |

**选型纪律**：以上未经项目统筹批准前，**不得写入 `package.json`**，不得在代码中引入。

---

## 18. 待确认架构问题

| 编号 | 问题 | 影响 |
| --- | --- | --- |
| AR-Q1 | 第 3 节"引擎 → 模块"归属映射是否认可 | 目录结构 |
| AR-Q2 | 单进程 + 单库形态是否接受 | 部署 |
| AR-Q3 | 后台与前台同应用（`/admin`） | 安全边界 |
| AR-Q4 | 搜索是否先只用 PG | 体验与运维 |
| AR-Q5 | 登录方式（邮箱/手机/微信） | 转化与合规 |
| AR-Q6 | 部署区域（大陆需备案 / 先香港） | 上线时间 |
| AR-Q7 | 是否 Docker 化交付 | 交付方式 |
| AR-Q8 | 数据保留期具体数值 | 合规 |
| AR-Q9 | 是否引入独立向量库（2.0） | 成本 |
| AR-Q10 | 是否允许第三方分析脚本 | 隐私 |
| AR-Q11 | 技术栈冻结时间点与冻结范围（框架/版本/供应商） | M0-4 启动条件 |

---

## 19. 变更记录

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-12-12 | v0.1 | M0-3 初稿（后经审查：引擎定义错误、选型状态越权、边界设计不当） |
| 2026-12-12 | v0.2 | 按第一轮审查重构：三层架构；六大官方引擎与模块映射；模块边界改为应用层约束（单库）；AI 改为证据可追溯；商业改为规则化约束；全部技术方案降级为建议方案 |
| 2026-12-13 | v0.3 | **M0-4.1B Phase 2 架构承接**：新增 6 个候选模块映射（creator/opportunity）；新增 §7.8 十二类长期领域对象与 §7.9 上传资产域；§10 ENG-6 升级为长期完整定位（1.0 不接资金流，三模式待研究）；§11.2 用户角色与 RBAC 分离；§5.3/§6 补机会相关能力与用例 |
| 2026-12-13 | v0.4 | **M0-4.1B Phase 3 基线同步**：模块映射改为 opp.catalog / opp.curation / opp.participation 归 ENG-1，退役 rev.opportunities 与 rev.participations；§7.8 增 Source、声明条件、运行时资格、Earnings Ledger 并拆分生命周期；新增 §7.10 事务并发模型（撤回同引擎等于单事务的论据）；§10 三路径与账本边界；§12.1 L3 六概念职责；§13 参与拆分边界 |
| 2026-12-13 | v0.5 | **M0-4.1B Phase 3.1**：Participation 与 Dispute 拆为独立状态机；明确 confirmed/completed 语义；新增 Close/Unpublish/Archive 三动作规则；§10.1 区分 Commission/Platform Fee/Creator Earnings/Settlement；ENG-1 定位措辞同步 |
