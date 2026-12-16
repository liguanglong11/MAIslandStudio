# MAIsland PoC-1B — B-2 第三轮独立审查与 PES v3 最终架构裁决

**文档性质**：独立技术裁决与候选协议设计；不是正式规格、不是 ADR、不是安全验收结论。  
**日期**：2026-12-13  
**范围**：B-2（事件身份、唯一性、重试歧义）  
**门禁**：B-1 Blocking；B-2 Blocking；C2-F 未批准；PoC-1B 禁止执行。

> **证据标记**  
> **[事实]** 已有材料/测试直接支持。  
> **[分析]** 由事实与协议语义推导，尚未实现验证。  
> **[假设]** 方案成立所依赖、当前未验证的前提。  
> **[待验证]** 必须通过实现/测试/平台验证。

---

## 0. 最终技术裁决摘要

| # | 问题 | 裁决 |
|---|---|---|
| 1 | PES v2 是否成立？ | **不成立为完整方案**：Registry incarnation 与数据一起回滚时无法检测；G2 被无条件宣称；event_id 规则与 I4 冲突；Registry 命名空间不一致；密钥轮换会改变 producer_id。 |
| 2 | 是否需要 PES v3？ | **需要**。v3 的本质区别：`producer_id` 与密钥解耦、`event_key` 包含 `registry_id`、`event_id` 限定为 producer 作用域唯一审计键、严格 `ACCEPTED/VOID` 终态、外部 restore marker 要求、G2 明确收窄。 |
| 3 | 最佳替代架构 | **PES v3**。A/B 无法同时满足 G1/G2；C 原始协议不完整；没有更简单且满足当前目标的替代。 |
| 4 | 当前 PoC 无法解决的问题 | 完全克隆检测；DB+incarnation 一致回滚；同 UID 私钥保护；旧 FD/后代绝对 fencing；事件在任何持久化前崩溃的恢复。 |
| 5 | 最终建议的 B-2 协议 | **PES v3**：稳定 `producer_id` + `key_id` + 严格连续 `producer_seq` + `event_key=(registry_id,producer_id,seq)` + 永久去重账本 + `ACCEPTED/VOID` + 租约代际 + 外部恢复标记 + fail-closed。 |
| 6 | 是否有更简单实现 | 若业务放弃 G2，A + 永久去重账本更简单；但当前目标包含 G2，不能作为完整替代。 |
| 7 | 是否值得引入外部可信服务 | **当前 PoC 不建议**。外部锚能解决 rollback/克隆检测，但引入运维/成本/新单点；应在正式产品阶段按安全等级决定。当前接受明确残余风险并以人工恢复兜底。 |

**核心判断**：PES v2 的方向可保留，但其“无条件 G2 + incarnation 防回滚 + 密钥派生 producer_id”不成立。PES v3 是修订后的最终推荐候选，仍需 B-1 和人工治理，不是已验收方案。

---

## 1. 目标重新校准

### 1.1 原始 G1–G8

| # | 目标 | 可实现的准确表述 |
|---|---|---|
| G1 | 重试不产生重复 | 在 B-1 原子 admission + 去重账本永久保留 + 同一 producer 状态未被克隆的前提下成立 |
| G2 | 独立同内容不合并 | **仅在不同 producer_seq 时成立**；完全克隆使用相同 seq/body 时无法区分，不能无条件保证 |
| G3 | 崩溃后可恢复未完成事件 | **仅限已被本地 inflight 或 Registry 持久化的事件**；事件发生但未持久化时不可恢复 |
| G4 | 克隆/回滚/双实例/损坏可安全处理 | 可检测的冲突 fail-closed；完全克隆/一致回滚无法绝对检测 |
| G5 | 身份分层 | 可以，需明确 producer/key/seq/attempt/record |
| G6 | 冲突可审计、可恢复 | 可以，需永久账本、VOID、审计 |
| G7 | 与 B-1 衔接 | B-2 定义语义；原子性/fencing 必须由 B-1 |
| G8 | 可验证 | 在收窄范围内可以；绝对保证不可验证 |

### 1.2 明确删除的过度承诺

- ❌ “PES 能绝对检测克隆”
- ❌ “incarnation 与数据库一起备份仍能检测 rollback”
- ❌ “不同 event_key 一定代表不同逻辑事件”
- ❌ “租约过期等于 fencing”
- ❌ “事件未持久化也能恢复”
- ❌ “永久幂等”在没有永久账本时仍成立

---

## 2. PES v2 逐项审查

### 2.1 Registry rollback / incarnation

**v2 问题**：

- `registry_incarnation` 与 Registry 数据一起备份；旧备份恢复会把 incarnation 一起回滚，系统看不到差异。
- 因此 v2 的 `REGISTRY_ROLLBACK` 只对“数据回滚但 incarnation 未回滚”的意外情况有效，不能覆盖一致回滚。

**结论 [分析]**：

1. `registry_incarnation` **不是可信回滚检测锚**；它是本地数据版本字段。
2. 需要独立于 Registry 数据备份的 `restore_epoch`/外部标记，才能检测一致回滚。
3. 没有外部锚时，任何恢复都必须被视为**治理事件**：停止写入、人工确认、重建/对齐；不能自动继续。
4. v3 将 `registry_incarnation` 降级为本地一致性字段，新增 `restore_epoch` 作为“外部锚或人工标记”；没有外部锚则 `restore_epoch` 只能由运维在恢复时显式提升，系统无法自动检测“忘记提升”的情况。

### 2.2 克隆与 G2

**v2 问题**：一边承认完全克隆不可检测，一边宣称 G2“独立同内容不合并”。

**推演**：两个 Producer 完全复制 producer_id、私钥、本地状态、last_terminal_seq、inflight、key_id、epoch/lease：

| 场景 | 结果 |
|---|---|
| 同 epoch 并发 | 租约只允许一个当前 epoch；若两者都持有同一 epoch，Registry 无法区分 |
| 同 seq 同 body | 第一个 ACCEPTED；第二个按 event_key 幂等返回既有 → **合并**，G2 失败 |
| 同 seq 异 body | 第一个 ACCEPTED；第二个 CONFLICT_BODY → fail-closed |
| 一个先提交，另一个随后 | 后者同 key/body 返回既有 → 合并；异 body 冲突 |
| 租约过期与接管 | 新 epoch 可接管；旧实例在过期前仍可写；旧 FD 仍可能写 |
| 两个实例提交两个独立但完全相同的事件 | 若使用同一 seq/body，无法区分；若 seq 不同，可区分 |

**裁决**：

- **G2 不能无条件保证**；只能保证“**不同 producer_seq 的独立事件不合并**”。
- 同 seq/body 的完全克隆事件无法区分；系统只能选择：
  - 幂等返回（合并，G2 失败）；或
  - 对同 seq/body 的重复提交 fail-closed（会误拒合法重试）。
- PES v3 选择**幂等返回**（保留 G1），并明确 G2 收窄；不假装两者同时绝对成立。
- 若业务要求绝对 G2，必须引入**外部实例身份锚**（硬件/独立服务），当前 PoC 不具备。

### 2.3 event_id 语义

**v2 冲突**：I4 说“不同 event_key + 同 body → 不同事件”；admission 又说同 event_id 不同 event_key → `AMBIGUOUS_EVENT_ID`。两者可能冲突。

**v3 裁决**：

- `event_id` 是**producer 作用域的审计/关联标识 + 冲突检测字段**，不是全局唯一键，也不单独决定逻辑事件身份。
- 唯一约束：`(producer_id, event_id)` 唯一；不同 producer 可复用同一 event_id。
- 同 producer、同 event_id、不同 event_key → `AMBIGUOUS_EVENT_ID`，fail-closed（生产者复用标识，不能安全判断）。
- 不同 event_key、不同 event_id、同 body → 独立事件；允许。
- I4 修正为：“不同 event_key 且不同 event_id 的同 body 提交 → 不同事件；同 producer 同 event_id 不同 key → 冲突。”

### 2.4 Registry 命名空间

**v2 问题**：`event_key=(producer_id,seq)`，但跨 Registry 时 producer_id 不唯一；不同章节对 registry_id 处理不一致。

**v3 裁决**：

- `event_key=(registry_id, producer_id, producer_seq)`。
- `producer_id` 只在 Registry 内唯一；注册时绑定 registry_id。
- 跨 Registry 是**迁移/复制**，不是同一身份空间；默认**不允许双写**。
- 迁移采用 stop-the-world：旧 Registry 只读/撤销租约 → 导出 ledger/producer/restore_epoch → 新 Registry 导入 → 新 registry_id/新 epoch → 生产者重新注册；旧事件不自动在新 Registry 重试，除非显式映射。
- 同一 producer 双 Registry 并发写入：默认禁止；若发生，两边可能各自接受，无法全局唯一；必须靠迁移协议/运维隔离。

### 2.5 密钥生命周期

**v2 问题**：`producer_id` 由公钥指纹派生；轮换密钥会改变 producer_id，破坏序列空间。

**v3 裁决**：

- `producer_id` = 注册时生成的随机 UUID/ULID，**与密钥解耦**。
- `key_id` = SHA-256(public key) 的短标识；一个 producer 可有多个 key。
- 轮换保留 producer_id 和 seq 空间；旧 key 变 `retired`，可完成既有 inflight 的只读/重试，不能创建新 seq；新 key `active`。
- 泄露/撤销：key `revoked`，所有请求拒绝；历史查询需治理权限。
- 丢失：无法恢复旧 producer 身份；新建 producer_id，旧事件不可重试。
- 旧 epoch inflight：旧 key retired 仍可签名“完成既有 key”的重试；不能新分配。

### 2.6 状态机

v2 的 `last_committed_seq`/`last_accepted_seq`/`next_seq` 有歧义；v3 只保留：

- `last_terminal_seq`（本地/Registry）
- `inflight`（单个）
- `next_seq = last_terminal_seq+1` 派生
- `registry_restore_epoch`
- `producer_epoch`

### 2.7 VOID/ACCEPTED 竞争

v2 未定义并发；v3 用 Registry 原子终态转换：

- 每个 `(registry_id,producer_id,seq)` 只能有一个终态；
- ACCEPTED 与 VOID 竞争，先提交者赢；后者按终态返回冲突/幂等；
- 已 ACCEPTED 后 VOID → `ALREADY_ACCEPTED`；
- 已 VOID 后 ACCEPT → `SEQ_VOIDED`。

### 2.8 签名/nonce

v2 未完整定义；v3 定义签名覆盖字段、body 规范化、nonce 缓存、重试字段稳定性、旧 key 查询。

### 2.9 目标校准

见 §1、§17。

---

## 3. PES v3 最终架构

### 3.1 组件

```text
Producer
  ├─ producer_id (stable random ID)
  ├─ key_id / key pair (rotatable)
  ├─ local state: last_terminal_seq, inflight, epoch, restore_epoch
  └─ client

Registry
  ├─ registry_id (stable namespace)
  ├─ restore_epoch (external/manual anchor; see §5)
  ├─ producer registry (producer_id, keys, status, epoch, lease, last_terminal)
  ├─ event ledger (event_key → ACCEPTED/VOID)
  ├─ event_id index (producer_id,event_id)
  └─ record_seq
```

### 3.2 核心键

```text
event_key = (registry_id, producer_id, producer_seq)
event_id_key = (producer_id, event_id)
```

- `producer_seq` 严格连续，跨 key 轮换、跨 epoch 保持。
- `event_id` 不是全局键；只在 producer 内唯一。
- `attempt_id` 只用于传输追踪。

### 3.3 终态

```text
ACCEPTED(fault_id, record_seq, body_sha256, key_id, epoch)
VOID(reason, actor, body_sha256?, key_id, epoch)
```

- 每个 seq 恰好一个终态。
- VOID 永久保留。
- 无 `REJECTED` 终态；拒绝不是终态，必须通过 VOID 或保持 inflight/fail-closed。

### 3.4 不变量

| # | 不变量 |
|---|---|
| J1 | 每个 `(registry_id,producer_id,seq)` 恰好一个终态 |
| J2 | 新 seq 只能 `last_terminal+1` |
| J3 | 同 key 同 body 幂等；异 body 冲突 |
| J4 | 不同 seq 不合并（即使 body/event_id 相同） |
| J5 | 同 producer 同 event_id 不同 seq → 冲突 |
| J6 | 旧 epoch 新写入拒绝；既有 key 只读幂等可返回 |
| J7 | 去重账本永久保留 |
| J8 | 无外部 restore_epoch 证据时，不得自动恢复写入 |

---

## 4. 最终身份模型

| 字段 | 定义 | 生成者 | 作用域 | 跨重启 | 认证 |
|---|---|---|---|---|---|
| `registry_id` | Registry 命名空间 | Registry 初始化 | 全局唯一（部署内） | 是 | 否 |
| `restore_epoch` | 外部/人工恢复代际 | 运维/外部锚 | 每 Registry | 是 | 否 |
| `producer_id` | 生产者稳定身份 | 注册时随机生成 | Registry 内 | 是 | 否 |
| `key_id` | 公钥标识 | 生产者 | 每 producer | 是 | 否 |
| `producer_epoch` | 写入代际 | Registry | 每 producer | 是 | 否 |
| `producer_seq` | 逻辑事件序号 | 生产者 | 每 producer | 是 | 否 |
| `event_id` | 生产者事件标识 | 生产者 | 每 producer | 是 | 否 |
| `body_sha256` | 内容摘要 | 生产者 | 每请求 | 是 | 否 |
| `attempt_id` | 单次尝试 | 生产者 | 单次请求 | 否 | 否 |
| `fault_id` | Registry 记录标识 | Registry | Registry 内 | 是 | 否 |
| `record_seq` | Registry 日志序号 | Registry | Registry 内 | 是 | 否 |

**关键**：

- `producer_id` 不是密钥指纹；轮换不改变。
- `event_id` 不是全局唯一；同 producer 唯一约束。
- `fault_id` 不是现实事件身份。
- 任何字段都不单独承担认证。

---

## 5. Registry 可信状态与 rollback 机制

### 5.1 可信状态组成

Registry 必须持久化：

- `registry_id`；
- `restore_epoch`（外部/人工锚）；
- producer registry；
- event ledger + tombstones；
- event_id index；
- `record_seq` 高水位。

### 5.2 incarnation 的正确位置

- `registry_incarnation` 只能作为**本地数据版本**，不能作为防一致回滚的锚。
- 真正需要的是 **`restore_epoch`**：独立于数据库备份保存（运维记录/WORM/外部服务）。
- 若 `restore_epoch` 与数据库一起回滚，系统**无法检测**；这是不可实现的边界。

### 5.3 恢复策略

| 场景 | 行为 |
|---|---|
| 数据回滚但 restore_epoch 未变 | 若可检测（本地 last > registry last）→ fail-closed；否则无法检测 |
| 数据+restore_epoch 一致回滚 | **无法自动检测**；必须人工确认/全量停止 |
| 无外部锚 | 任何恢复都按治理事件处理：停止写入、人工对齐、显式提升 restore_epoch |
| Registry 重建 | 新 registry_id + restore_epoch；生产者重新注册；旧 ledger 需导入/映射 |
| 数据丢失 | 不能承诺永久幂等；人工重建，旧 key 标记 unknown |

**结论**：v3 不再声称 `registry_incarnation` 能检测一致回滚；只声称“可检测的不一致”和“人工恢复流程”。

---

## 6. 完整状态机

### 6.1 本地状态

| 字段 | 含义 |
|---|---|
| `producer_id` | 稳定身份 |
| `key_id` | 当前 active key |
| `producer_epoch` | 当前 lease epoch |
| `last_terminal_seq` | 最后 ACCEPTED/VOID |
| `inflight` | null 或 `{seq,event_id,body_sha256,attempt_id}` |
| `registry_id` / `restore_epoch` | 绑定 Registry |
| `checksum` | 完整性 |

`next_seq = last_terminal_seq+1`（派生，不存储）。

### 6.2 合法/非法状态表

| 本地 last | inflight | Registry last | body 匹配 | 判定 | 动作 |
|---|---|---|---|---|---|
| N | null | N | — | 合法 | 分配 N+1 |
| N | N+1 | N | — | 合法 | 可重试 |
| N | N+1 | N+1 | 同 body | ACK 丢失 | 查询确认后 ACCEPTED |
| N | N+1 | N+1 | 异 body | 冲突 | fail-closed |
| N | N+1 | N+1 | 记录为 VOID | 终态冲突 | fail-closed/审计 |
| N | null | N+1 | — | 缺 inflight | 回滚/恢复；fail-closed |
| N | null | >N+1 | — | 跳号/回滚 | fail-closed |
| N | any | <N | — | Registry 回退 | fail-closed |
| N | any | restore_epoch 不匹配 | — | Registry 恢复 | fail-closed/人工 |
| N | seq≠N+1 | any | — | 非法 | fail-closed |
| checksum 错 | any | any | — | 状态损坏 | fail-closed/恢复 |

**规则**：不能只看序号大小；必须查询 `event_key` 的终态与 body，验证完整事件身份。

### 6.3 状态转换

| 当前 | 事件 | 下一状态 |
|---|---|---|
| EMPTY(last=0) | allocate | INFLIGHT(1) |
| INFLIGHT(seq) | ACCEPTED | TERMINAL(seq,ACCEPTED) |
| INFLIGHT(seq) | VOID | TERMINAL(seq,VOID) |
| INFLIGHT(seq) | crash | 恢复查询 |
| INFLIGHT(seq) | conflict | FAIL_CLOSED |
| TERMINAL(seq) | allocate | INFLIGHT(seq+1) |

---

## 7. 正常事件生命周期

1. 业务事件产生。
2. `seq=last_terminal+1`；生成 event_id；持久化 inflight + state；fsync。
3. 构造请求：`registry_id,producer_id,key_id,seq,epoch,event_id,body_sha256,attempt_id,nonce`；签名。
4. Registry 原子 admission。
5. ACCEPTED → fault_id；本地 last=seq，清 inflight；fsync。
6. 返回业务结果。
7. 重试复用 seq/event_id/body；新 attempt_id/nonce。
8. 放弃：提交 VOID；本地 last=seq；清 inflight。

---

## 8. 崩溃与恢复协议

| 窗口 | 已持久化 | 能保证 | 不能保证 |
|---|---|---|---|
| 事件产生前 | 无 | 无 | 不能恢复未发生事件 |
| 事件产生后、inflight 前 | 业务可能发生 | 系统未记录 | 不能恢复；不得伪造 |
| inflight 写入中 | 部分 | checksum 检测 | 事件是否真实 |
| inflight 完成、未提交 | inflight | 可重试 | Registry 是否已有 |
| Registry 接受、响应丢失 | Registry | 查询返回 | 调用方是否知道 |
| 响应收到、本地未持久化 | Registry | 重启查询 | 本地确认 |
| 本地备份回滚 | 旧状态 | last < registry 可检测 | 一致回滚/丢失 |
| Registry 备份回滚 | 旧状态 | restore_epoch 可检测（若外部） | 一致回滚无法检测 |

**恢复顺序**：

1. 校验本地 checksum；
2. 校验 `registry_id/restore_epoch`；
3. AcquireLease/续租；
4. 比较 last/registry last；
5. 查询 inflight event_key/body；
6. 仅当 body/终态一致才 ACCEPTED/VOID；
7. 不一致 fail-closed；
8. 任何证据缺失 → 人工。

---

## 9. Lease / Epoch / Fencing

### 9.1 Lease

- 创建：签名请求；无未过期租约 → epoch+1。
- 续租：当前 epoch/key；逻辑 deadline。
- 过期：旧 epoch 新写入拒绝。
- 接管：新 epoch；旧 inflight 查询/重试；safe 模式要求旧实例确认退出。
- Registry 重启：租约失效，epoch 保留；生产者重新租约。
- 时钟：使用 Registry 逻辑 tick，不依赖墙钟；时钟异常 fail-closed。

### 9.2 Fencing 分层

| 层 | 机制 | 现状 |
|---|---|---|
| F1 底层 FD 写 | OS/B-1 | 未关闭；lease 不撤销 |
| F2 Registry 接受 | admission 校验 epoch | 需 B-1 原子 |
| F3 后代持有者 | 进程树/FD 审计 | 无全局保证 |

**明确**：lease 过期只保证“旧 epoch 新写入被 Registry 拒绝”，不保证旧 FD/后代不能写底层文件。

---

## 10. 密钥生命周期

| 阶段 | 规则 |
|---|---|
| 注册 | producer_id 随机生成；key_id=hash(pub)；Registry 绑定 |
| 正常轮换 | 新 key active；旧 key retired；producer_id/seq 不变 |
| 泄露撤销 | key revoked；所有新请求拒绝；历史查询需治理 |
| 丢失 | 不能恢复旧 producer；新建身份；旧事件不可重试 |
| 旧 key 历史查询 | retired 可签名只读查询；revoked 仅治理 |
| 旧 epoch inflight | retired key 可完成既有 event_key 的幂等重试/查询；不能新 seq |
| key_id 关系 | key_id 属于 producer；producer 可有多个 key |
| 同 UID | 私钥可读则签名身份失效；依赖平台/C2-F |

---

## 11. 签名、nonce 与重放防护

### 11.1 签名覆盖

```text
sig = Sign(key, JCS({
  op: "submit"|"query"|"void"|"lease",
  registry_id, producer_id, key_id,
  producer_seq, producer_epoch,
  event_id, body_sha256, attempt_id, nonce,
  requested_at
}))
```

- `body_sha256 = SHA-256(canonical_body_bytes)`；JSON 使用 JCS，其他类型使用明确字节规范。
- Registry 重新计算 body hash，拒绝不一致。
- `attempt_id` 每次尝试新生成；不参与去重。
- `nonce` 每次尝试唯一；Registry 缓存 `(producer_id,key_id,nonce)` 防重放；TTL 覆盖最大重试窗口。
- 重试：seq/event_id/body 不变；attempt_id/nonce 变化；epoch 可变化（新租约）。
- 旧 epoch 只读：签名含当前/旧 epoch；Registry 允许 retired key 对既有 key 只读。
- revoked key：拒绝；历史查询需治理签名。

### 11.2 重放规则

| 情况 | 行为 |
|---|---|
| 同 nonce 同 payload | 返回既有结果（幂等） |
| 同 nonce 不同 payload | `REPLAY_DETECTED` |
| 新 nonce 同 event_key/body | 正常幂等/重试 |
| 新 nonce 新 seq | 正常 |
| revoked key | 拒绝 |

---

## 12. ACCEPTED / VOID 原子竞争

| 场景 | Registry 行为 |
|---|---|
| Submit 与 VOID 并发同 seq | 原子终态，先到者赢；后者 `CONFLICT_TERMINAL` |
| 超时 Submit 与 VOID 重试 | 已 ACCEPTED → 返回既有/`ALREADY_ACCEPTED`；已 VOID → `SEQ_VOIDED` |
| 跨 epoch Submit/VOID | 旧 epoch 新写入拒绝；既有终态只读返回 |
| 已 ACCEPTED 后 VOID | `ALREADY_ACCEPTED`，不改变终态 |
| 已 VOID 后 ACCEPT | `SEQ_VOIDED`，不改变终态 |

**实现要求**：终态转换必须在 B-1 原子边界内；不能先查后写。

---

## 13. 永久去重账本与归档

- `event_key` + `outcome` + `body_sha256` 永久保留；
- payload 可归档；
- VOID 永久保留；
- 不允许删除后仍承诺永久幂等；
- 备份必须包含 ledger/tombstone/restore_epoch；
- 数据丢失且无备份 → 幂等不可证明，人工重建；
- 跨 Registry 不共享账本，除非显式导入。

---

## 14. Registry 迁移

| 模式 | 规则 |
|---|---|
| 同 Registry 重建 | 保留 registry_id + restore_epoch；导入完整 ledger；否则不得复用 seq |
| 跨 Registry 迁移 | stop-the-world；旧 Registry 只读/撤销租约；导出 ledger/producers；新 registry_id；生产者重新注册；旧事件不自动重试 |
| 双写 | **禁止**；无法保证全局唯一 |
| 迁移后旧事件 | 需显式映射表；否则 `UNKNOWN`，人工 |
| 跨 Registry 唯一性 | 仅本地 UUID/文件不能证明；每个 Registry 独立命名空间 |

---

## 15. 反例验证矩阵

| # | 反例 | 检测 | 阻止 | 依赖 | 残余 | 验证 |
|---|---|---|---|---|---|---|
| 1 | 完全相同目录副本同时启动 | lease/epoch；同 epoch 无法区分 | 旧 epoch 新写入拒绝 | B-1 | 同 seq/body 合并；G2 失败 | 克隆测试 |
| 2 | 相同密钥不同本地状态 | key_id/seq/registry last | 冲突/回滚检测 | B-1 | 状态不一致可能 fail | 密钥克隆测试 |
| 3 | 同 seq 同 body | event_key | 幂等 | B-1 | 克隆独立事件合并 | 重复提交测试 |
| 4 | 同 seq 异 body | body hash | CONFLICT_BODY | B-1 | 无 | 冲突测试 |
| 5 | 不同 seq 同 event_id 同 body | producer+event_id 唯一 | `AMBIGUOUS_EVENT_ID` | B-1 | 生产者复用 ID 被拒 | 冲突测试 |
| 6 | Registry 旧备份且 restore_epoch 一起回滚 | **无法检测**（无外部锚） | 不能自动阻止 | 外部锚 | 可能重放/重复 | 备份恢复演练 |
| 7 | 本地/Registry 分别回滚 | last/restore_epoch | fail-closed | B-1/人工 | 一致回滚不可检测 | 双向回滚测试 |
| 8 | 同 seq 提交/VOID 并发 | 原子终态 | 一终态 | B-1 | 无 | 并发测试 |
| 9 | 旧 epoch 重试 + 新 epoch 新事件 | 既有多读；新 seq | 旧新写入拒绝 | B-1 | 旧 FD | 混合测试 |
| 10 | 密钥轮换时旧 inflight | retired key | 完成旧 key；不新 seq | 密钥协议 | 撤销窗口 | 轮换测试 |
| 11 | 密钥撤销后旧请求重放 | revoked | 拒绝 | 密钥协议 | 撤销前窗口 | 撤销测试 |
| 12 | 跨 Registry 迁移双边写 | 禁止双写 | 停写/切换 | 运维 | 双写无法全局唯一 | 迁移演练 |
| 13 | fork/dup/SCM_RIGHTS 逃逸 | B-1/FD 审计 | 若唯一入口可拒绝 | B-1 | 直接文件写 | FD 测试 |
| 14 | 事件后、身份持久化前崩溃 | 无记录 | 不能恢复 | 无 | 事件丢失 | 崩溃注入 |

---

## 16. B-1 / B-2 / C2-F 依赖矩阵

| 能力 | B-2/PES v3 | B-1 | C2-F |
|---|---|---|---|
| event_key/seq/终态语义 | ✅ | ❌ | ❌ |
| 原子 ACCEPTED/VOID | 需要 | 必须（未关闭） | ❌ |
| seq/fault_id 唯一 | 需要 | 必须（未关闭） | ❌ |
| 旧 epoch 新写入拒绝 | 需要 | 必须（未关闭） | 入口部分 |
| F1/F3 底层 fencing | 需要 | 必须（未关闭） | ❌ |
| Registry restore_epoch | 需要 | 外部/人工 | ❌ |
| IPC 访问控制 | 否 | ❌ | 必须验证 |
| 调用方身份真实性 | 部分（签名） | ❌ | 必须验证 |
| 同 UID 非协作 | 否 | ❌ | 可能不足 |

---

## 17. G1–G8 最终保证等级

| 目标 | 等级 | 条件/说明 |
|---|---|---|
| G1 重试不重复 | **条件保证** | B-1 原子 + 永久账本 + 同 producer 状态未克隆 |
| G2 独立同内容不合并 | **收窄** | 仅不同 seq；完全克隆同 seq/body 不能保证 |
| G3 崩溃恢复 | **收窄** | 仅已持久化 inflight/Registry 事件；未持久化不可恢复 |
| G4 克隆/回滚 | **条件/部分** | 可检测冲突 fail-closed；一致回滚/完全克隆不可检测 |
| G5 身份分层 | **可保证** | 字段/协议定义 |
| G6 冲突审计 | **可保证** | ledger/VOID/审计 |
| G7 B-1 衔接 | **依赖 B-1** | B-2 不替代 |
| G8 可验证 | **收窄范围** | 不能验证绝对保证 |

---

## 18. 剩余风险与不可实现边界

1. 完全克隆同 seq/body：G2 无法保证；只能幂等合并或误拒。
2. DB + restore_epoch 一致回滚：无外部锚无法检测。
3. 同 UID 私钥读取：签名身份失效。
4. 旧 FD/后代：lease/admission 不撤销；B-1/OS 责任。
5. 事件未持久化：不可恢复。
6. Registry 数据丢失：永久幂等不可证明。
7. 跨 Registry 双写：无法全局唯一。
8. 密钥撤销传播窗口：旧 key 可能短期可用。
9. 时钟/租约：依赖 Registry 逻辑时钟。
10. 外部可信服务：可解决部分问题，但引入新单点/成本。

---

## 19. 正式规格未来修改清单

| 文件 | 修改 |
|---|---|
| `02_ARCHITECTURE.md` | Event Identity / Producer Registry / Admission / Restore 章节 |
| `03_DECISION_LOG.md` | ADR：PES v3 |
| 新文件 `11_B2_EVENT_IDENTITY_SPEC.md` | 完整协议/状态机/错误码/保留/迁移 |
| `10_POC_EXECUTION_SPEC.md` | B-2 验收引用/附录；不改九项 PoC |
| `04_DEVELOPMENT_STATUS.md` | 门禁/状态 |
| `05_HANDOFF.md` | 交接/未决 |

**本轮不修改任何文件。**

---

## 20. 最小实现复杂度与开发顺序

| 阶段 | 工作 | 前置 |
|---|---|---|
| P0 | 术语/ADR/验收标准 | 无 |
| P1 | Registry ledger + producer registry + event_id index | B-1 原子能力接口 |
| P2 | B-1 原子 admission（ACCEPTED/VOID/seq） | B-1 |
| P3 | Producer 状态 + strict seq + VOID | P1/P2 |
| P4 | Lease/epoch/restore_epoch + 密钥 | P2 |
| P5 | 恢复/迁移/归档 | P3/P4 |
| P6 | 测试/故障注入/验收 | P1–P5 |

**不能先做**：没有 B-1 原子 admission，不要实现“声称幂等”的写入路径。

---

## 21. 测试计划与验收标准

### 21.1 必须覆盖

- 14 个反例；
- 状态机合法/非法组合；
- ACCEPTED/VOID 并发；
- 旧 epoch/旧 key；
- 密钥轮换/撤销；
- restore_epoch/备份；
- 跨 Registry 迁移；
- FD 逃逸/B-1；
- 事件未持久化崩溃。

### 21.2 验收标准

1. 同 seq 同 body 不产生第二个终态；
2. 同 seq 异 body 冲突；
3. 不同 seq 不合并；
4. 同 producer 同 event_id 不同 seq 冲突；
5. 旧 epoch 新写入拒绝；
6. VOID/ACCEPTED 原子互斥；
7. 本地/Registry 回滚不自动写入；
8. 无 restore_epoch 证据 fail-closed；
9. 去重账本永久保留；
10. 所有安全声明附证据。

---

## 22. 最终推荐

**推荐 PES v3 作为 B-2 的最终候选协议**，并明确其保证范围：

- 强项：重试幂等、独立 seq 不合并、严格终态、永久账本、密钥轮换、可审计；
- 边界：完全克隆同 seq/body 不能保证 G2；一致回滚无外部锚不能检测；旧 FD/F3 依赖 B-1；同 UID 私钥依赖平台；
- 前置：B-1 原子 admission/fencing；C2-F 未批准；外部 restore_epoch 机制需运维；
- 不宣称：已实现、已验收、B-1/B-2 已通过。

**推荐不等于正式决策**：需 ChatGPT/Human 审查并批准 ADR/规格；本轮不修改任何文件，不执行实现或测试。

**结束。**
