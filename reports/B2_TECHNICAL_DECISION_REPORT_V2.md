# MAIsland PoC-1B — B-2 技术方案独立复审与 PES v2 最终设计

**文档性质**：独立技术复审与候选架构设计；不是正式规格、不是 ADR、不是安全验收结论。  
**日期**：2026-12-13  
**范围**：B-2（事件身份、唯一性、重试歧义）  
**状态约束**：B-1 Blocking；B-2 Blocking；C2-F 未批准；PoC-1B 禁止执行。

> **证据标记**  
> **[事实]** 已有材料/测试直接支持。  
> **[分析]** 由事实与协议语义推导，尚未实现验证。  
> **[假设]** 方案成立所依赖、当前未验证的前提。  
> **[待验证]** 必须通过实现/测试/平台验证。

---

## 0. 复审结论摘要

1. 上一版 PES 的核心方向成立，但存在四个实质缺口：**序列连续性规则、严格崩溃窗口、历史去重证据生命周期、lease 与 fencing 混淆**。
2. 本版将 PES 修订为 **PES v2**：
   - `event_key = (producer_id, producer_seq)`；
   - `producer_seq` **严格连续**，只允许 `last_terminal_seq + 1`；
   - 每个序列必须有终态：`ACCEPTED` 或 `VOID`；
   - 去重账本 **永久保留**（可归档 payload，不可删除 key/tombstone）；
   - 增加 `registry_incarnation`，防止 Registry 回滚被误认为正常；
   - 明确 lease 只提供“授权代际”，不等于 F1/F2/F3 fencing；
   - 增加密钥注册、轮换、撤销、丢失协议；
   - 给出完整局部/Registry 状态机与 12 个反例。
3. PES v2 仍**强依赖 B-1** 的原子 admission 与旧写者拒绝；依赖 C2-F 的入口/隔离，但 C2-F 不能替代 B-1 或密钥真实性。
4. **推荐 PES v2 作为 B-2 的候选最终方案**，但不宣称已实现/已验收；A/B/C 的适用场景在 §11 单独说明。
5. 当前无法实现的保证：完全克隆检测、同 UID 私钥保护、旧 FD/后代绝对 fencing、Registry 丢失后的永久幂等。必须显式列为剩余风险。

---

## 1. 问题本质与目标

### 1.1 本质

B-2 是“信息不足下的身份判定”：

> 调用方可能超时、重试、崩溃、恢复、克隆、回滚；Registry 只能看到提交内容。系统必须判断两次提交是否属于同一逻辑事件，并在无法判断时安全地表达不确定性。

`event_id + body` 无法区分：

- 同一逻辑事件的重试；
- 两个独立发生、内容完全相同的事件。

### 1.2 目标

| # | 目标 |
|---|---|
| G1 | 同一逻辑事件重试不产生重复业务记录 |
| G2 | 两个独立同内容事件不被错误合并 |
| G3 | 崩溃/重启后可恢复未完成事件 |
| G4 | 克隆/回滚/双实例/身份损坏可安全处理 |
| G5 | 事件、生产者、代际、尝试、Registry 记录身份分层 |
| G6 | 冲突可审计、可恢复 |
| G7 | 与 B-1 的原子性/并发/fencing 正确衔接 |
| G8 | 可验证：不变量、状态机、测试、验收标准 |

### 1.3 不可实现的边界

**[分析]** 两个完全相同的持久状态 + 相同私钥 + 无外部可信锚，无法仅凭本地状态证明“谁是原实例”。  
因此 PES v2 不承诺绝对克隆检测；只承诺：

- 可检测的回滚/代际冲突；
- 可拒绝的旧 epoch 写入；
- 无法证明时 fail-closed；
- 剩余风险显式记录。

---

## 2. 成熟实践与适用边界

| 实践 | 可借鉴 | 不能直接照搬 |
|---|---|---|
| Kafka 幂等生产者 | PID + epoch + sequence；broker 去重；旧 epoch 失效 | Kafka 依赖 broker 原子日志；克隆/恢复仍可能复制状态 |
| Stripe 幂等键 | 服务端持久化 key→结果；同 key 异内容冲突 | key+body 相同仍可能是独立事件 |
| Outbox | 本地事务 + 待发送记录；重试恢复 | 跨存储无原子事务仍有窗口 |
| 数据库唯一约束 | 唯一键冲突可检测 | 不能证明来源真实性；删除/归档会破坏历史去重 |

**结论 [分析]**：需要“生产者作用域 + 单调序号 + 权威端去重 + 代际隔离 + 永久去重账本”。

---

## 3. A/B/C 再评估

| 方案 | 仍适用场景 | 不适用场景 | 结论 |
|---|---|---|---|
| A 幂等优先 | 业务能接受“独立同内容被静默合并”，且只需简单重试 | 要求 G2、可审计漏报 | 保留为简化选项，不推荐用于当前目标 |
| B 歧义拒绝 | 业务能接受合法重试被拒，且有人工恢复 | 高可用、自动重试 | 保留为保守选项，不推荐用于当前目标 |
| C 原始身份源 | 仅作为“需要生产者身份”的方向 | 缺少 attempt 生命周期、克隆/回滚、权威去重 | 原始 C 不完整，不能直接实施 |
| PES v2 | 需要同时满足 G1/G2/G3/G4/G6 | 完全克隆、同 UID 私钥保护、旧 FD 绝对 fencing | **推荐候选**，条件成立 |

**不是对 A/B/C 投票；PES v2 是新的候选架构。**

---

## 4. PES v2 完整架构

### 4.1 组件

```text
Producer (调用方)
  ├─ producer_id / key pair
  ├─ local durable state (single inflight)
  └─ submission client

Registry (权威端)
  ├─ producer registry (key, epoch, lease, last_terminal_seq)
  ├─ event ledger (event_key → record / tombstone)
  ├─ event_id index
  └─ registry_incarnation
```

### 4.2 核心键

```text
event_key = (producer_id, producer_seq)
content_key = (event_id, body_sha256)
```

- `producer_epoch` **不是** event_key 的组成部分；它是写入授权/审计元数据。
- `producer_seq` 是**逻辑事件序号**，跨 epoch 单调、严格连续、不复用。
- `attempt_id` 是单次传输尝试，不参与去重。
- `fault_id` 是 Registry 记录标识，不是现实事件身份。

### 4.3 核心不变量

| # | 不变量 |
|---|---|
| I1 | 每个 `(producer_id, producer_seq)` 最多一个终态：`ACCEPTED` 或 `VOID` |
| I2 | 新事件只能使用 `last_terminal_seq + 1`；不允许跳号 |
| I3 | 同一 `event_key` + 同 body → 幂等返回；异 body → 冲突 |
| I4 | 不同 `event_key` + 同 body → 不同事件，不合并 |
| I5 | 旧 epoch 的新写入拒绝；旧 epoch 对既有 key 的只读幂等可返回 |
| I6 | `last_terminal_seq` 只能单调递增；不得回退 |
| I7 | 去重账本 key/tombstone 永久保留；payload 可归档 |
| I8 | 无法证明连续性 → fail-closed，不猜测 |

### 4.4 为什么严格连续

- 允许跳号会产生“未解释的空洞”，无法判断是丢事件、放弃事件还是攻击。
- 严格 `last+1` 使每个序列都有明确终态；放弃事件也必须写 `VOID`。
- 代价：一个事件未解决时，后续事件不能分配；可用性降低，但语义可验证。

---

## 5. 完整身份模型与字段语义

### 5.1 身份字段

| 字段 | 表达对象 | 生成者 | 作用域 | 生命周期 | 跨重启 | 认证职责 |
|---|---|---|---|---|---|---|
| `producer_id` | 生产者身份（公钥指纹） | 安装时生成密钥后派生 | 逻辑全局 | 密钥生命周期 | 是 | 由签名证明持有，非认证根 |
| `key_id` | 密钥版本 | 生产者 | 每 producer | 密钥轮换 | 是 | 否 |
| `producer_epoch` | 写入代际 | Registry | 每 producer | 租约周期 | 是 | 否 |
| `producer_seq` | 逻辑事件序号 | 生产者 | 每 producer | 单调、连续 | 是 | 否 |
| `event_id` | 调用方事件标识 | 生产者 | 调用方 | 事件生命周期 | 是 | 否 |
| `body_sha256` | 内容摘要 | 生产者 | 每请求 | 持久 | 是 | 否 |
| `attempt_id` | 单次提交尝试 | 生产者 | 单次尝试 | 单次请求 | 否 | 否 |
| `fault_id` | Registry 记录标识 | Registry | Registry 内 | 持久 | 是 | 否 |
| `record_seq` | Registry 日志序号 | Registry | Registry 内 | 持久 | 是 | 否 |
| `registry_incarnation` | Registry 数据代际 | Registry | 每 Registry 实例 | 数据恢复/重建 | 是 | 否 |

### 5.2 本地状态字段

| 字段 | 含义 | 约束 |
|---|---|---|
| `state_version` | 状态格式版本 | 固定 |
| `producer_id` | 身份 | 与密钥匹配 |
| `key_id` | 当前密钥 | active |
| `producer_epoch` | 当前租约 epoch | 0 表示未租约 |
| `registry_id` | Registry 标识 | 与连接一致 |
| `registry_incarnation` | Registry 数据代际 | 不匹配则 fail-closed |
| `last_terminal_seq` | 最后一个 `ACCEPTED/VOID` 的 seq | 单调递增 |
| `inflight` | 当前唯一未终态事件 | null 或 `{seq,event_id,body_sha256,attempt_id}` |
| `lease_deadline` | 租约到期（Registry 逻辑时间） | 仅作提示 |
| `checksum` | 状态完整性 | 双槽/校验 |

**派生值**：

```text
next_seq = last_terminal_seq + 1
```

不单独存储 `next_seq`，避免与 `last_terminal_seq` 不一致。

### 5.3 Registry 状态字段

| 字段 | 含义 |
|---|---|
| `producer_id` | 主键 |
| `key_id` / `public_key` | 当前/历史密钥 |
| `status` | active / revoked |
| `current_epoch` | 当前写入代际 |
| `lease_deadline` | 当前租约到期 |
| `last_terminal_seq` | 最后 ACCEPTED/VOID 的 seq |
| `registry_incarnation` | 数据代际 |
| `updated_at` / `checksum` | 审计/完整性 |

---

## 6. 完整状态机

### 6.1 本地状态

```text
EMPTY
  last_terminal=0, inflight=null
    │ allocate
    ▼
INFLIGHT(seq)
  seq = last_terminal+1
    ├─ Admit → ACCEPTED(seq) → last_terminal=seq, inflight=null
    ├─ Void  → VOID(seq)     → last_terminal=seq, inflight=null
    ├─ crash → reload → resolve
    └─ conflict → FAIL_CLOSED
```

### 6.2 合法/不合法组合

| last_terminal | inflight | registry last | 判定 | 动作 |
|---|---|---|---|---|
| N | null | N | 合法 | 可分配 N+1 |
| N | seq=N+1 | N | 合法 | 重试/查询 |
| N | seq≠N+1 | N | 不合法 | fail-closed |
| N | null | N+1 | 不合法（缺 inflight） | 回滚/恢复 |
| N | seq=N+1 | N+1 | 合法（ACK 丢失） | 查询确认→committed |
| N | null | >N+1 | 不合法（跳号/回滚） | fail-closed |
| N | any | <N | 不合法（Registry 回退） | fail-closed |
| N | any | incarnation 不同 | 不合法 | fail-closed/人工 |
| state checksum 错 | any | any | 不合法 | fail-closed/恢复 |
| epoch 与当前不符 | any | any | 需租约 | 重新 AcquireLease |

### 6.3 状态转换规则

1. **Allocate**：仅当 `inflight=null`；`seq=last+1`；持久化 inflight；fsync。
2. **Accept**：Registry 返回 ACCEPTED；本地 `last=seq`，清 inflight；fsync。
3. **Void**：Registry 返回 VOID；本地 `last=seq`，清 inflight；fsync。
4. **Crash**：读状态；校验 checksum；按 §6.2 处理。
5. **Rollback**：本地 last < registry last 且不满足 ACK-lost 条件 → fail-closed。
6. **Registry rollback**：registry incarnation 变化/本地 last > registry last → fail-closed。
7. **Epoch change**：先解决 inflight，再分配新事件；旧 inflight 可只读查询/重提。

---

## 7. 事件生命周期与崩溃窗口

### 7.1 正常路径

1. 事件产生（业务层）。
2. Allocate：`seq=last+1`；inflight 持久化；fsync。
3. Submit：带 `event_key/event_id/body/attempt_id/epoch/signature/nonce`。
4. Registry Admit 原子：查重、append、更新 last。
5. ACK：本地标记 ACCEPTED；fsync。
6. 业务完成。

### 7.2 崩溃窗口

| 窗口 | 已持久化 | 能保证 | 不能保证 |
|---|---|---|---|
| 事件产生前 | 无 | 无 | 无法恢复未发生/未观察事件 |
| 事件产生后、身份未持久化 | 业务可能已发生 | 系统未记录 | 不能声称可恢复；不得生成替代事件 |
| inflight 持久化中 | 部分状态 | checksum/双槽可检测 | 业务事件是否真实发生 |
| inflight 持久化成功、未提交 | inflight | 可重试/查询；不会分配新 seq | Registry 是否已有旧记录（需查） |
| Registry 已接受、响应丢失 | Registry 记录 | 同 key/body 查询返回 | 调用方是否知道 |
| 收到响应、本地状态未持久化 | Registry 有 | 重启查询/重试同 key | 本地是否已确认 |
| Registry 崩溃、未持久化 | 无 | 无 | 不能声称已接受 |

**明确 [事实/分析]**：系统不能恢复“从未被任何持久化机制记录”的事件；不得用新 event_id 代替丢失事件。

### 7.3 重试规则

- 重试复用 `event_key`、`event_id`、`body`；生成新 `attempt_id`。
- 同 key 同 body → 幂等。
- 同 key 异 body → conflict。
- 新独立事件 → 新 seq；即使 event_id/body 相同也不合并。
- 不允许跳号；放弃事件必须 `VOID`。

---

## 8. Registry 原子 admission 规则

### 8.1 Admit 输入

```text
producer_id, key_id, producer_seq, producer_epoch,
event_id, body, body_sha256, attempt_id,
nonce, signature, registry_incarnation
```

### 8.2 规则

1. 校验 `registry_incarnation` 与当前一致；否则 `REGISTRY_ROLLBACK`。
2. 校验 producer active、key active、签名/nonce。
3. 校验 `producer_seq == producer.last_terminal_seq + 1`：
   - `seq <= last` → 查 event_key：
     - 同 body → 幂等返回既有记录（只读，不改状态）；
     - 异 body → `CONFLICT_BODY`；
     - 若为 VOID → `SEQ_VOIDED`；
     - 若账本无该 key → `DEDUP_EVIDENCE_MISSING`，fail-closed。
   - `seq > last+1` → `SEQ_GAP`。
4. 校验 `producer_epoch == current_epoch`；旧 epoch 新写入 → `STALE_EPOCH`。
5. 查 `event_id`：
   - 同 event_key/body → 幂等；
   - 不同 event_key/body → `AMBIGUOUS_EVENT_ID`，fail-closed。
6. 分配 `record_seq/fault_id`。
7. append `ACCEPTED` 记录。
8. 更新 `producer.last_terminal_seq=seq`；更新租约/审计。
9. 原子提交；返回 fault_id。

### 8.3 Void 规则

- 仅 producer 可 void 自己的 `last+1`；
- 必须无既有 event_key/ACCEPTED；
- 写 `VOID` tombstone（reason、operator/actor、time、checksum）；
- 更新 last；
- VOID 永久保留；后续同 seq 重试返回 `SEQ_VOIDED`。

### 8.4 错误码

| 错误码 | 含义 |
|---|---|
| `SEQ_GAP` | 跳过 seq |
| `SEQ_REGRESSION` | seq 倒退/重复且内容冲突 |
| `CONFLICT_BODY` | 同 key 异 body |
| `SEQ_VOIDED` | 该 seq 已 void |
| `DEDUP_EVIDENCE_MISSING` | 去重账本缺失该 key |
| `STALE_EPOCH` | 旧 epoch 新写入 |
| `AMBIGUOUS_EVENT_ID` | event_id 冲突 |
| `REGISTRY_ROLLBACK` | incarnation 不匹配 |
| `LEASE_HELD` | 租约被占 |
| `KEY_REVOKED` | 密钥撤销 |

---

## 9. Lease 与 fencing 规则

### 9.1 Lease 生命周期

| 阶段 | 规则 |
|---|---|
| 创建 | 生产者签名请求；Registry 校验 key；无未过期租约时创建，epoch=current+1 |
| 续租 | 仅当前 epoch/key 有效；续租需签名/nonce |
| 过期 | Registry 逻辑时间到期；旧 epoch 新写入拒绝 |
| 接管 | 旧租约过期后新 epoch；旧 inflight 先查询/重提 |
| Registry 重启 | 租约失效；epoch 保留；registry incarnation 不变则重新租约 |
| Registry 回滚 | incarnation 变化；生产者 fail-closed，不自动重放 |

### 9.2 三个不同保证

| 层 | 保证 | 机制 |
|---|---|---|
| Lease 失效 | 旧 epoch 不再被 Registry 接受新写入 | admission 校验 |
| 旧代际拒绝 | 旧 epoch 请求返回 `STALE_EPOCH` | Registry 原子状态 |
| 底层旧写者失权 | 旧 FD/后代不能写底层文件 | B-1/OS fencing，**不是 lease** |

**明确**：租约超时 **不等于** F1/F3 fencing；只实现 F2（Registry 接受层）的一部分。

### 9.3 安全接管模式

- **safe**：旧实例已确认退出/关闭 FD，才允许新 epoch；保证强，可用性低；
- **lease-only**：租约过期即允许新 epoch；旧 FD 可能仍写；只保证 Registry 拒绝旧 epoch；
- **默认建议**：生产使用 safe；lease-only 仅用于可接受残余风险的环境。

---

## 10. 历史去重证据生命周期

### 10.1 永久账本

```text
event_key → { outcome: ACCEPTED|VOID, body_sha256, fault_id?, record_seq, producer_epoch, accepted_at }
```

- **event_key 与 outcome 永久保留**；
- payload 可归档/压缩，但 key、body hash、outcome 不得删除；
- `VOID` 也永久保留，防止 seq 重用。

### 10.2 清理/归档

- 允许归档事件正文；不允许删除去重键；
- 如业务要求删除，必须定义**保留窗口**；窗口外不再承诺幂等，并显式标记；
- 不得在证据消失后声称永久幂等。

### 10.3 备份/恢复

- Registry 备份必须包含 producer registry + event_key ledger + tombstones + incarnation；
- 恢复旧备份 → incarnation 变化；生产者检测 `REGISTRY_ROLLBACK`，fail-closed；
- 不允许自动把旧备份当作当前状态继续写入；
- 数据丢失且无备份 → 不能证明幂等；需人工重建，旧 key 标记 unknown。

### 10.4 跨 Registry

- `registry_id` 命名空间；event_key 不含 registry_id 时不能跨 Registry 唯一；
- 建议 event_key 逻辑上 `(registry_id, producer_id, seq)`；跨 Registry 迁移需导入 ledger，未设计；
- 仅本地 UUID/文件不能证明跨 Registry 唯一性。

---

## 11. 密钥生命周期

| 阶段 | 协议 | 残余风险 |
|---|---|---|
| 注册 | 生成 Ed25519 密钥；`producer_id = "p-" + base32(SHA-256(public_key))`；Registry 存公钥 | 注册接口需认证/限流 |
| 私钥保护 | OS Keychain/0600 文件；禁止日志/备份明文 | 同 UID 可读则失效 |
| 克隆 | 复制密钥 → 同 producer_id；lease/epoch 限制 | 两实例同时持有密钥时无法区分 |
| 泄露 | 撤销 key；epoch 失效；审计 | 撤销前攻击者可提交 |
| 轮换 | 新 key/new producer_id；旧 key 撤销；旧事件保留 | 旧 seq 不能迁移；需旧身份完成/void |
| 撤销 | `status=revoked`；所有请求拒绝 | 传播窗口 |
| 丢失 | 无法恢复旧身份；新建 producer_id | 旧事件不可重试；人工 |
| 同 UID 非协作 | 不信任；C2-F/平台隔离 | 可能读密钥/伪造 |

**明确**：签名证明“持有私钥”，不证明“当前持有者是原实例”；克隆/泄露仍是残余风险。

---

## 12. 主动反证（12 个反例）

| # | 反例 | 检测 | 阻止错误结果 | 依赖 | 残余风险 | 验证 |
|---|---|---|---|---|---|---|
| 1 | 两个完全相同目录副本同时启动 | lease：一个 epoch | 旧 epoch 新写入拒绝 | B-1/Registry | 过期窗口双写；同 seq/body 可能合并 | 克隆双启动测试 |
| 2 | 旧实例断网但继续运行 | lease 过期；旧 epoch 拒绝 | 旧新写入被拒 | B-1 | 旧 FD 直接写；F1/F3 | 断网/旧进程测试 |
| 3 | Registry 接受后立即崩溃 | 原子持久化/重启查询 | 同 key 幂等 | B-1 | 未落盘则事件丢失 | 崩溃注入 |
| 4 | Registry 恢复旧备份 | incarnation/epoch | 生产者 fail-closed | 备份/审计 | 数据丢失 | 备份恢复测试 |
| 5 | 本地恢复旧备份，Registry 未回滚 | local last < registry last | ACK 丢失仅差一才提交，否则 fail | 状态机 | 无法区分丢失/回滚 | 本地回滚测试 |
| 6 | 本地未回滚，Registry 回退 | local last > registry last | fail-closed | incarnation | Registry 丢失 | 双向回滚测试 |
| 7 | 同 producer 并发争同 seq | admission 原子 | 一胜；同 body 幂等，异 body 冲突 | B-1 | 同 body 克隆合并 | 并发测试 |
| 8 | 旧 epoch 重试 + 新 epoch 新事件 | event_key 查旧；新 seq | 旧只读；新写入 | B-1 | 旧 FD | 混合时序测试 |
| 9 | 去重历史被清理后再提交 | 账本/tombstone | 无法保证则 fail-closed | 保留策略 | 永久幂等失效 | 清理/归档测试 |
| 10 | 私钥复制到两个实例 | lease/epoch | 一实例写入；旧拒绝 | C2-F/平台 | 同 epoch 双写；无法区分 | 克隆密钥测试 |
| 11 | fork/dup/SCM_RIGHTS 写逃逸 | B-1/FD 审计 | 若 admission 是唯一入口，可拒绝 | B-1 | 直接文件写；F1/F3 | FD 逃逸测试 |
| 12 | 事件发生后、身份持久化前崩溃 | 无记录 | 不能恢复；不得伪造 | 无 | 事件丢失 | 崩溃注入 |

---

## 13. B-1、B-2、C2-F 依赖矩阵

| 能力 | PES v2 | B-1 | C2-F |
|---|---|---|---|
| event_key/seq 语义 | ✅ 定义 | ❌ | ❌ |
| 原子查重 + append | 需要 | 必须提供（未关闭） | ❌ |
| seq/fault_id 唯一 | 需要 | 必须提供（未关闭） | ❌ |
| 旧 epoch 写入拒绝（F2） | 需要 | 必须提供（未关闭） | 入口部分 |
| 旧 FD/后代失权（F1/F3） | 需要 | 必须提供（未关闭） | ❌ |
| Registry 回滚检测 | 需要 | 备份/incarnation | ❌ |
| IPC 访问控制 | 否 | ❌ | 必须验证 |
| 调用方身份真实性 | 部分（签名） | ❌ | 必须验证 |
| 同 UID 非协作 | 否 | ❌ | 可能不足 |

**结论**：PES v2 不替代 B-1；C2-F 不替代 B-1；B-1 不替代密钥/租约语义。

---

## 14. 测试计划与验收标准

### 14.1 模型/单元

- 状态机穷举：合法/非法组合；
- seq 连续、gap/regression/duplicate；
- event_key 同/异 body；
- VOID 终态；
- lease/epoch/incarnation；
- checksum/双槽。

### 14.2 集成

| ID | 场景 | 验收 |
|---|---|---|
| T01 | 首次提交 | 一记录 |
| T02 | 响应丢失重试 | 不新增 |
| T03 | 独立同内容 | 两记录 |
| T04 | 同 ID 异 body | 拒绝 |
| T05 | 提交前崩溃 | 恢复后一记录 |
| T06 | 提交后崩溃 | 恢复后一记录 |
| T07 | 本地回滚 | fail-closed |
| T08 | Registry 回滚 | 生产者 fail-closed |
| T09 | 克隆双实例 | 旧 epoch 拒绝 |
| T10 | 并发同 seq | 一胜/冲突 |
| T11 | VOID 后重试 | `SEQ_VOIDED` |
| T12 | 历史清理 | 无证据则 fail-closed |
| T13 | 密钥撤销 | 拒绝 |
| T14 | FD 逃逸 | B-1 证据；旧写拒绝 |

### 14.3 B-1/C2-F 验收

- B-1：原子 admission、seq/fault_id、F1/F2/F3、Terminal 互斥、Serializability/Linearizability（由 Human 选）；
- C2-F：Single Entry、IPC 权限、调用方认证、同 UID 边界；
- 不得用 C2-F 证据替代 B-1。

### 14.4 验收标准

- 同 key 同 body 不产生第二条记录；
- 不同 event_key 不合并；
- 任何冲突 fail-closed + 审计；
- 任何回滚/损坏不静默修复；
- 任何安全声明有测试/平台证据；
- 去重账本永久保留，除非明确接受窗口外不幂等。

---

## 15. 剩余风险与不可实现保证

1. **完全克隆**：无外部锚不可绝对检测；lease 过期窗口内旧实例可写。
2. **同 UID 私钥保护**：T2 不含同 UID 恶意；非协作仍可能读密钥。
3. **F1/F3**：旧 FD/后代可能继续写底层文件；lease/admission 不撤销；需 B-1/OS。
4. **Registry 丢失**：无永久账本则不能保证永久幂等；备份/恢复必须完整。
5. **跨 Registry 唯一性**：本地 UUID/文件不能证明；需协调，未设计。
6. **密钥轮换/撤销传播**：窗口内旧密钥可用；需治理。
7. **时钟/租约**：依赖 Registry 逻辑时间；时钟异常需 fail-closed。
8. **事件未持久化**：无法恢复从未记录的事件。

---

## 16. 最终推荐与正式规格修改清单

### 16.1 推荐

**推荐 PES v2 作为 B-2 候选最终方案**：

- 严格连续 `producer_seq` + `VOID` 终态；
- `event_key=(producer_id, producer_seq)`；
- 永久去重账本；
- `registry_incarnation`；
- lease/epoch 仅作授权代际，不冒充 F1/F3 fencing；
- 密钥生命周期完整定义；
- 强依赖 B-1 原子 admission，C2-F 仅入口/隔离。

**推荐不等于批准**：B-2/B-1 仍 Blocking，C2-F 未批准；未实现/未测试。

### 16.2 正式规格未来修改清单

| 文件 | 修改 |
|---|---|
| `02_ARCHITECTURE.md` | 新增 Event Identity / Producer Registry / Admission 章节 |
| `03_DECISION_LOG.md` | 新增 ADR：PES v2 身份、序列、租约、去重账本 |
| 新文件 `11_B2_EVENT_IDENTITY_SPEC.md` | 完整协议、状态机、错误码、保留策略、测试 |
| `10_POC_EXECUTION_SPEC.md` | 新增 B-2 验收引用/附录，不改变九项 PoC |
| `04_DEVELOPMENT_STATUS.md` | 门禁/进展 |
| `05_HANDOFF.md` | 交接/未决 |

**本轮不修改任何文件。**

---

## 附录：证据等级

| 结论 | 等级 |
|---|---|
| `event_id+body` 无法区分独立同内容 | 事实 |
| A 会静默合并 | 事实 |
| B 可能拒绝合法重试 | 事实 |
| C 原始协议不完整 | 事实/分析 |
| lease 超时≠fencing | 分析（L1 证据） |
| PES v2 可满足 G1/G2 | 分析（待实现） |
| 严格连续 seq 可消除跳号歧义 | 分析 |
| 永久账本可保持幂等 | 假设（需存储/备份） |
| 完全克隆不可检测 | 分析/不可实现 |
| 同 UID 私钥保护 | 假设（平台） |

**结束。**
