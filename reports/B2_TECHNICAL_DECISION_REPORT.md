# MAIsland PoC-1B — B-2 技术攻坚与最终推荐方案

**文档性质**：技术研究与架构建议，不是正式规格、不是 ADR、不是安全验收结论。  
**日期**：2026-12-13  
**范围**：B-2（事件身份、唯一性、重试歧义）  
**约束**：B-1、B-2 继续 Blocking；C2-F 未批准；PoC-1B 不得执行。

> **证据标记**  
> **[事实]** 已有项目材料/测试直接支持。  
> **[分析]** 由事实与协议语义推导，尚未实现验证。  
> **[假设]** 方案成立所依赖、但当前未验证的前提。  
> **[待验证]** 必须通过实现/测试/平台验证才能成立。

---

## 1. 问题本质与目标

### 1.1 本质

B-2 不是“生成一个更长的 ID”，而是：

> 在调用方可能超时、重试、崩溃、恢复、克隆、回滚，且 Registry 只能看到提交内容的情况下，系统如何判断两次提交是否属于同一个逻辑事件，并在无法判断时安全地表达不确定性。

只靠 `event_id + body` 无法区分：

- 同一逻辑事件的重试；
- 两个独立发生、但内容完全相同的事件。

这是**信息不足**问题，不是哈希强度问题。

### 1.2 必须满足的目标

| # | 目标 | 说明 |
|---|---|---|
| G1 | 重试不产生重复业务记录 | 同一逻辑事件的重试返回同一结果 |
| G2 | 独立同内容事件不被错误合并 | 两个真实独立事件必须可区分 |
| G3 | 崩溃/重启后可恢复未完成事件 | 不丢、不重复、不误判 |
| G4 | 克隆/回滚/双实例/身份损坏可安全处理 | 无法证明时 fail-closed，不静默猜测 |
| G5 | 身份层次清晰 | 事件、生产者、生产者代际、请求尝试、Registry 记录分开 |
| G6 | 冲突可审计、可恢复 | 保留证据，提供人工恢复入口 |
| G7 | 与 B-1 正确衔接 | 原子性/并发/fencing 不由 B-2 伪造 |
| G8 | 可验证 | 有明确不变量、状态机、测试与验收标准 |

### 1.3 核心不可能性

**[分析]** 若两个运行实例拥有完全相同的持久状态、相同的密钥、相同的外部环境，且没有任何外部可信锚，系统无法仅凭本地状态证明“谁是谁”。因此任何方案都必须：

- 明确哪些场景可检测；
- 明确哪些场景只能 fail-closed 或接受残余风险；
- 不宣称“绝对克隆检测”。

---

## 2. 成熟软件实践与适用边界

### 2.1 Kafka 幂等生产者

Kafka 的幂等生产者使用：

- Producer ID（PID）；
- Producer Epoch；
- 每分区单调 Sequence Number。

Broker 按 `(PID, epoch, sequence)` 去重；新 epoch 使旧 epoch 失效。  
**可借鉴**：生产者身份、代际、单调序号三元组；服务端去重；旧代际拒绝。  
**边界**：Kafka 的保证依赖 broker 的原子日志与 epoch 管理；克隆/恢复仍可能复制 PID/epoch；跨集群不自动唯一。

### 2.2 Stripe 风格幂等键

客户端提供 Idempotency Key，服务端保存 key → 请求哈希/响应；重试返回同一结果。  
**可借鉴**：服务端持久化幂等结果；同 key 异内容冲突。  
**边界**：同一 key + 同一内容仍可能是两个独立事件；单靠幂等键不能解决 B-2 的“独立同内容”问题。

### 2.3 Outbox / 去重表

本地事务写业务表 + outbox，消费者按去重键处理。  
**可借鉴**：本地持久化与发送分离；重试可恢复；去重键必须由业务定义。  
**边界**：跨存储无原子事务时，仍会出现“已发送未确认/已确认未标记”的窗口。

### 2.4 结论

**[分析]** 成熟实践的共同点是：

1. 身份不是单个 UUID，而是**作用域 + 代际 + 单调序号**；
2. 去重必须在**权威端**完成；
3. 旧代际必须被权威端拒绝；
4. 克隆/回滚无法仅靠本地状态完全检测，需要权威端状态或外部锚。

---

## 3. A/B/C 与其他候选方案比较

### 3.1 原始方案回顾

| 方案 | 原始语义 | 主要问题 |
|---|---|---|
| A 幂等优先 | 同 `event_id` 同 body → 重试，返回既有 `fault_id` | 独立同内容事件可能被静默合并 |
| B 歧义拒绝 | 无法证明同一事件 → fail-closed 并报告歧义 | 合法重试可能被拒绝；换 ID 重提仍可重复 |
| C 身份源 | `instance_id` + 单调 `occurrence_seq` + `attempt_id` | `attempt_id` 生命周期、克隆、回滚、当前持有者未定义 |

### 3.2 比较维度

| 维度 | A | B | C | 推荐方案 PES |
|---|---|---|---|---|
| 独立同内容事件 | 可能合并 | 拒绝，不合并 | 元组不同可区分；克隆/回滚可能冲突 | 通过生产者序号区分 |
| 合法重试 | 幂等 | 可能拒绝 | 元组一致则幂等 | 幂等 |
| 崩溃恢复 | 依赖 event_id 保留 | 依赖拒绝策略 | 依赖本地计数恢复 | 依赖持久状态 + 权威端 last_seq |
| 克隆检测 | 无 | 无 | 本地 ID，不能证明 | 代际 + 租约降低，但不能绝对 |
| 回滚检测 | 无 | 无 | 计数回退可能误判 | 权威端 last_seq 检测 |
| B-1 依赖 | 并发查重+append | 同 A | 同 A + 跨存储 | 原子 admission 强依赖 |
| 调用方改造 | 小 | 小 | 大 | 中（密钥/状态/租约） |
| Registry 改造 | 中 | 中 | 大 | 大（producer registry + admission） |
| 可测试性 | 高 | 高 | 低 | 中高（可分层） |

**不排名、不选 A/B/C。** PES 是新的推荐候选，不是对 A/B/C 的投票。

---

## 4. 最终推荐方案：PES（Producer Epoch Sequence）

### 4.1 名称与定位

**PES = Producer Epoch Sequence + Registry Admission Ledger**

它是 C 类“增加身份源”的强化设计，但不是 C 的原始协议，也不宣称 C 已闭合。

### 4.2 核心思想

以 Registry 为权威端，建立：

```text
Producer Identity (producer_id, public key)
  + Producer Sequence (durable, monotonic across epochs)
  + Body Hash
  = Event Key
```

去重键：

```text
event_key = (producer_id, producer_seq)
```

`producer_epoch` 是**写入授权/审计元数据**，不是事件键的一部分。这样同一逻辑事件在代际变化后仍能按同一 `producer_seq` 重试，不会因 epoch 改变而生成第二个键。

辅助内容身份：

```text
content_key = (event_id, body_sha256)
```

Registry 记录：

```text
record_seq, fault_id, event_key, event_id, body_sha256, producer_epoch, accepted_at, attempt_id
```

### 4.3 核心不变量

1. **同一 event_key + 同一 body** → 同一逻辑事件重试，返回既有记录。
2. **同一 event_key + 不同 body** → 冲突，fail-closed。
3. **不同 event_key + 相同 body** → 不同逻辑事件；允许独立记录（不合并）。
4. **旧 producer_epoch 的新写入** → 拒绝；但旧 epoch 对**既有 event_key** 的幂等查询/重试可以返回既有记录，不产生写入。
5. **本地 seq 低于 Registry last_accepted_seq** → 回滚/克隆迹象，fail-closed。
6. **event_id 冲突但 event_key 不同** → 歧义，fail-closed，不静默合并。
7. **producer_seq 不得重置**；epoch 变化不重置 seq，否则同一事件会被当成新事件。
8. **无法证明身份连续性** → fail-closed + 审计，不猜测。

### 4.4 为什么推荐

- 直接解决“独立同内容”问题：两个事件使用不同 `producer_seq`，即使 body 相同也不合并。
- 直接解决“重试”问题：同一 `event_key` 幂等。
- 回滚可检测：Registry 保存 `last_accepted_seq`，本地 seq 回退可被发现。
- 克隆可降低风险：Registry 只允许一个当前 epoch；旧 epoch 被拒绝。
- 代际变化不重置 seq：旧 inflight 可按同一 event_key 查询/重提，不会因新 epoch 产生第二个键。
- 与 B-1 边界清晰：PES 定义身份与 admission 语义；原子性/fencing 由 B-1 提供。
- 与 C2-F 边界清晰：C2-F 只提供入口/隔离，不替代身份真实性。

### 4.5 方案成立的前提（必须明确）

| 前提 | 状态 |
|---|---|
| Registry 单写入者 + 原子 admission | **[假设]** 依赖 B-1 |
| Producer 私钥不可被同 UID 非协作进程读取 | **[假设]** 需要平台/密钥保护 |
| Registry 能持久化 producer 状态 | **[假设]** 需要 schema/迁移 |
| 租约过期/续租可判定 | **[待验证]** |
| 克隆不能获得比旧实例更高的 epoch 而不被拒绝 | **[待验证]** 依赖 B-1 |
| 同一 producer 同时最多一个 inflight | **[假设]** PES 协议约束；换取可判定的恢复语义 |

---

## 5. 完整事件身份模型

| 字段 | 表达对象 | 生成者 | 作用域 | 生命周期 | 跨重启 | Registry 持久化 | 认证职责 |
|---|---|---|---|---|---|---|---|
| `producer_id` | 生产者身份（公钥指纹/稳定 ID） | 调用方安装时 | 全局（逻辑） | 安装生命周期 | 是 | 是 | 否（由签名证明持有） |
| `producer_epoch` | 生产者写入代际/租约代 | Registry | 每 producer | 租约周期 | 是 | 是（审计） | 否 |
| `producer_seq` | 逻辑事件序号 | 调用方 | 每 producer（跨 epoch） | 单调递增 | 是 | 是（随记录） | 否 |
| `event_id` | 调用方逻辑事件标识 | 调用方 | 调用方 | 事件生命周期 | 是 | 是 | 否 |
| `body_sha256` | 请求内容摘要 | 调用方/Registry | 每请求 | 持久 | 是 | 是 | 否 |
| `attempt_id` | 一次提交尝试 | 调用方 | 单次尝试 | 单次请求 | 否 | 仅审计 | 否 |
| `fault_id` | Registry 故障记录标识 | Registry | Registry 内 | 持久 | 是 | 是 | 否 |
| `record_seq` | Registry 日志序号 | Registry | Registry 内 | 持久 | 是 | 是 | 否 |

**关键区分**：

- `producer_id` 不是“当前进程”；它由私钥持有证明。
- `producer_epoch` 不是时间戳；它由 Registry 分配，旧 epoch 的新写入被拒绝，但不改变 `producer_seq` 的事件身份。
- `producer_seq` 是**逻辑事件**序号，不是网络尝试序号；重试复用。
- `attempt_id` 不参与去重；只用于追踪。
- `fault_id` 是 Registry 记录标识，不是现实事件的哲学身份。

---

## 6. 身份生成、持久化、重试和恢复协议

### 6.1 启动与租约

调用方启动：

1. 读取本地 `producer_state`（含 `producer_id`、`producer_epoch`、`next_seq`、`last_committed_seq`、checksum）。
2. 生成 `nonce`，用私钥签名 `(producer_id, nonce, local_epoch, local_last_seq)`。
3. 调用 Registry `AcquireLease`。
4. Registry 校验公钥/签名/nonce；检查当前租约：
   - 若存在未过期租约 → 拒绝新租约（或只允许同一实例续租，需证明）。
   - 若已过期 → `epoch = current_epoch + 1`；返回 `(epoch, last_accepted_seq)`。
5. 调用方比较（PES 限定**同一 producer 同时最多一个 inflight**）：
   - `local_last_seq == registry_last_accepted_seq` → 正常；若存在 inflight，其 seq 必须为 last+1。
   - `local_last_seq + 1 == registry_last_accepted_seq` 且 inflight.seq 匹配 → 这是“已采纳但 ACK 丢失”；查询同 key/body，确认后标记 committed；不得判为回滚。
   - `local_last_seq < registry_last_accepted_seq` 且不满足上一条 → 回滚/克隆，fail-closed。
   - `local_last_seq > registry_last_accepted_seq` → 存在未确认事件，进入恢复流程（查询/重提交）。
6. 持久化新 epoch 与租约到期时间；fsync。

### 6.2 本地事件分配

创建新逻辑事件：

1. `seq = next_seq`。
2. 构造 `event_key=(producer_id, seq)`、`event_id`、`body_sha256`；epoch 仅随请求提交，用于写入授权。
3. 在 `producer_state` 写入 `inflight={seq,event_id,body_sha256,attempt_id}`，`next_seq=seq+1`；双槽/checksum；fsync。
4. 发送 `Submit(event_key,event_id,body,attempt_id,signature)`。
5. 收到 ACK → 标记 `last_committed_seq=seq`，清除 inflight；fsync。
6. 未收到 ACK → 保留 inflight；重试同一 `event_key/body`，生成新 `attempt_id`。

### 6.3 Registry admission（原子）

`Admit(request)` 必须在 B-1 的原子边界内执行：

1. 验证 producer 公钥签名、nonce、租约/epoch。
2. 查 `event_key=(producer_id, producer_seq)`：
   - 存在且 `body_sha256` 相同 → 返回既有 `fault_id`（幂等）；**即使 epoch 已旧，也只读返回，不写入**。
   - 存在且 body 不同 → `CONFLICT_BODY`，fail-closed。
3. 若 `event_key` 不存在，且 `epoch != current_epoch` → 拒绝 `STALE_EPOCH`。
4. 查 `event_id`：
   - 存在且属于同一 `event_key` 且 body 相同 → 幂等。
   - 存在但 `event_key` 不同或 body 不同 → `AMBIGUOUS_EVENT_ID`，fail-closed。
5. 分配 `record_seq`、`fault_id`。
6. append Registry 记录（记录当前 `producer_epoch` 供审计）。
7. 更新 `producer.last_accepted_seq = producer_seq`。
8. 提交事务。

**注意**：步骤 2–8 必须是一个原子操作；否则并发下会重复。步骤 2 的“旧 epoch 只读幂等返回”不得更新 `last_accepted_seq`。

### 6.4 恢复流程

| 现场 | 行为 |
|---|---|
| inflight 存在，Registry 有同 key 同 body | 标记 committed，更新 last_seq |
| inflight 存在，Registry 无记录 | 若旧 epoch 已失效，用**新 epoch + 同一 seq/key** 重提交；若 registry 已存在同 key 则只读返回；新 attempt_id |
| inflight 存在，Registry 有同 key 异 body | fail-closed；保留证据 |
| 本地 seq < registry last，且不满足“仅差一个 inflight”条件 | 回滚/克隆；fail-closed；人工恢复 |
| 本地 seq + 1 == registry last 且 inflight 匹配、Registry 同 key/body | ACK 丢失；标记 committed，不判回滚 |
| 本地 seq > registry last + inflight | 不一致；fail-closed |
| 本地状态损坏 | 从 Registry 查询；无法证明则 fail-closed |
| 租约过期 | 重新 AcquireLease；旧 epoch 的**新写入**失效；旧 inflight 按 event_key 查询/重提 |

### 6.5 本地状态格式

```json
{
  "producer_id": "ed25519:<fingerprint>",
  "producer_epoch": 7,
  "next_seq": 1042,
  "last_committed_seq": 1041,
  "inflight": {
    "seq": 1042,
    "event_id": "uuid",
    "body_sha256": "...",
    "attempt_id": "uuid"
  },
  "checksum": "sha256:..."
}
```

- 双槽写入（A/B）或 temp+rename；file L2 + dir fsync。
- 损坏时保留原文件，fail-closed；不得静默清零。

### 6.6 错误码

| 错误码 | 含义 | 调用方行为 |
|---|---|---|
| `STALE_EPOCH` | 旧代际 | 重新租约；不重试旧 epoch |
| `CONFLICT_BODY` | 同 key 异 body | fail-closed；人工 |
| `AMBIGUOUS_EVENT_ID` | event_id 冲突 | fail-closed；人工 |
| `LEASE_HELD` | 其他实例持租约 | 等待/只读；不写入 |
| `ROLLBACK_DETECTED` | 本地 seq 回退 | fail-closed；恢复 |
| `STATE_CORRUPT` | 本地状态损坏 | fail-closed；恢复 |
| `REGISTRY_UNAVAILABLE` | 暂时不可用 | 保留 inflight；退避重试 |

---

## 7. 并发与原子性设计

### 7.1 必需语义

PES 要求 Registry admission 至少满足：

- **Atomicity**：查重、append、更新 `last_accepted_seq` 全有或全无；
- **Linearizability**（建议）：若提交 A 在 B 开始前完成，则 A 的 admission 顺序在前；
- 若只做到 Serializability，必须明确实时边界与重试语义，不得默认。

**本报告不替 B-1 选择语义**；PES 只说明“需要哪一种能力”。

### 7.2 为什么需要 B-1

- 没有原子 admission，两个并发提交可能都查不到记录，然后都 append；
- 没有 fencing，旧 epoch 的写者可能在 epoch 更新后继续写入；
- 没有 seq 原子分配，`fault_id` 可能重复。

### 7.3 C2-F 的位置

- C2-F 的 Single Entry 可减少并发入口；
- 服务内部串行化不等于原子性/线性一致性；
- C2-F 不证明旧 FD/后代失权；
- 因此 C2-F 不能替代 B-1 的 admission/fencing。

---

## 8. 克隆、回滚、双实例和崩溃恢复

### 8.1 克隆

| 场景 | 检测 | 处理 | 残余 |
|---|---|---|---|
| 目录复制后新实例启动 | 同 producer_id；AcquireLease | 旧租约未过期 → 拒绝；过期 → 新 epoch | 旧实例在过期前仍可用旧 epoch 写入 |
| 两个实例同时运行 | 租约互斥 | 只有一个 epoch 有效 | 克隆+B-1 失败时可能双写 |
| 克隆后旧实例死亡 | 租约过期 | 新 epoch；last_seq 校验 | 需等待过期 |
| 克隆后旧实例仍存活 | 租约未过期 | 新实例等待/只读 | 可用性代价 |

### 8.2 回滚

- Registry 保存 `last_accepted_seq`；
- 本地 seq 回退 → `ROLLBACK_DETECTED`；
- 不允许静默重置 seq；
- 恢复需人工/治理，不得自动猜测。

### 8.3 双实例

- 同一 producer_id 只允许一个当前 epoch；
- 第二实例必须等待租约过期或显式接管；
- 接管必须经过 B-1 的 fencing，不得只靠 PID/launchd。

### 8.4 崩溃

- 提交前崩溃：inflight 未写 → 无事件；写后崩溃 → 恢复重提交；
- 提交后响应前崩溃：inflight 存在；查询/重提交同 key；
- ACK 后崩溃：last_committed 可能未持久化；重启查 Registry；
- Registry 崩溃：恢复后按 event_key 查询；旧 epoch 仍拒绝。

---

## 9. 与 B-1、C2-F 的依赖关系

| 能力 | B-2/PES | B-1 | C2-F |
|---|---|---|---|
| event_key 去重语义 | ✅ 定义 | ❌ | ❌ |
| 原子查重 + append | 需要 | 需 B-1（未关闭） | ❌ |
| producer_epoch 更新/校验 | 需要 | 需 B-1 原子/fencing（未关闭） | 部分入口 |
| seq/fault_id 唯一 | 需要 | 需 B-1（未关闭） | ❌ |
| 旧写者拒绝（F2） | 需要 | 需 B-1（未关闭） | 入口部分 |
| 旧 FD/后代失权（F1/F3） | 需要 | 需 B-1（未关闭） | ❌ |
| IPC 访问限制 | 否 | ❌ | ✅（未验证） |
| 调用方身份真实性 | 部分（签名） | ❌ | ✅（未验证） |
| 同 UID 非协作 | 否 | ❌ | 可能不足 |

**结论**：PES 不能替代 B-1；B-1 不能替代生产者密钥/租约语义；C2-F 不能替代两者。

---

## 10. 完整异常场景分析

| # | 场景 | PES 行为 | 依赖/残余 |
|---|---|---|---|
| 1 | 首次提交成功 | 新记录 | — |
| 2 | 已采纳、响应丢失、重试 | 同 key/body → 既有 | B-1 原子查重 |
| 3 | 未采纳、超时重试 | 同 key 重提交；新 attempt_id | 需区分 inflight |
| 4 | 同 id/body 两个独立事件 | 不同 seq → 两条记录 | 需要生产者正确分配 seq |
| 5 | 同 id 异 body | CONFLICT_BODY | — |
| 6 | 持久化 seq 后、提交前崩溃 | inflight 重提交 | 本地状态 |
| 7 | 提交后、响应前崩溃 | 查询/重提交 | Registry 可见性 |
| 8 | 重启后重试 | 读 inflight/state | 状态完整性 |
| 9 | 快照回滚 | ROLLBACK_DETECTED | Registry last_seq |
| 10 | 克隆双实例 | 租约/epoch 拒绝旧 | 过期窗口 |
| 11 | Registry 重启 | 查询既有 | 恢复 |
| 12 | 恢复期间并发 | 依赖 B-1 原子 admission | B-1 |
| 13 | 两实例同元组 | epoch/租约拒绝或冲突 | 无认证时残余 |
| 14 | 身份文件缺失/损坏 | STATE_CORRUPT；fail-closed | 恢复流程 |
| 15 | 旧实例停止、新接管、旧事件重试 | 旧 epoch STALE；新实例需恢复旧 inflight | 交接协议 |

---

## 11. 安全威胁与剩余风险

| 威胁 | 防护 | 剩余风险 |
|---|---|---|
| 不同 UID 伪造提交 | IPC 权限/签名 | 若 IPC 可达且私钥可读，仍可伪造 |
| 同 UID 非协作进程 | 不信任；密钥保护 | T2 不含恶意；非协作仍可能读写 |
| 旧进程/FD 写入（F1） | B-1 fencing | 未关闭；路径权限不足 |
| 旧写入被接受（F2） | 原子 admission/epoch | 未关闭；依赖 B-1 |
| 后代持有写能力（F3） | 进程树/FD 审计 | 无全局保证 |
| 克隆 | epoch/租约 | 租约过期窗口；完全克隆不可绝对检测 |
| 回滚 | last_accepted_seq | Registry 丢失则无法检测 |
| 私钥泄露 | 密钥保护 | 同 UID 可读则失效 |
| Registry 被篡改 | 审计/备份 | 单点信任 |
| 重放 | nonce/租约/签名 | 需时钟/存储支持 |
| 跨 Registry | 无 | 仅本地 UUID/文件不能证明 |

**T2 边界**：不同 UID 未授权纳入；同 UID 恶意不纳入；同 UID 非协作不可信。  
**不得**把同 UID 恶意被排除解释为同 UID 非协作可信。

---

## 12. 测试计划及验收标准

### 12.1 单元/属性测试

- seq 单调递增；重试复用 seq；新事件新 seq；
- 同 key 同 body 幂等；同 key 异 body 冲突；
- 同 event_id 不同 key 冲突；
- 旧 epoch 拒绝；租约过期/续租；
- 状态 checksum/双槽损坏检测；
- last_accepted_seq 回滚检测。

### 12.2 集成测试

| ID | 场景 | 验收 |
|---|---|---|
| T01 | 首次提交 | 一记录，fault_id 正确 |
| T02 | 响应丢失重试 | 不新增记录 |
| T03 | 独立同内容 | 两记录，两个 fault_id |
| T04 | 同 ID 异 body | 拒绝，不新增 |
| T05 | 提交前崩溃 | 恢复后仅一记录 |
| T06 | 提交后崩溃 | 恢复后仅一记录 |
| T07 | 回滚 | ROLLBACK_DETECTED，不写入 |
| T08 | 克隆双实例 | 旧 epoch 被拒；最多一个有效 |
| T09 | 身份损坏 | fail-closed，不猜测 |
| T10 | Registry 恢复 | 查询一致 |
| T11 | 并发提交 | 原子 admission，无重复 |
| T12 | 旧 FD/后代 | B-1 证据；旧写入不被接受 |

### 12.3 故障注入

- 部分写、EINTR、fsync 失败、目录 fsync 失败；
- append 后崩溃、响应丢失、恢复中并发；
- 状态文件 torn write、checksum 错误；
- 租约过期/时钟偏移；
- 克隆/快照/回滚。

### 12.4 B-1 验收

- admission 原子性；
- seq/fault_id 唯一；
- 旧写者 F1/F2/F3 拒绝；
- Terminal 与 append 互斥；
- 并发下线性一致性或明确 Serializability（由 Human 选）。

### 12.5 C2-F 验收

- Single Entry；
- IPC 权限限制不同 UID；
- 调用方身份认证；
- 同 UID 非协作边界；
- 不得宣称 C2-F 解决 F1/F2/F3。

### 12.6 验收标准

- 任何“同 key 同 body”重试不得产生第二条记录；
- 任何“不同 event_key”不得被合并；
- 任何冲突必须 fail-closed 且有审计；
- 任何回滚/损坏不得被静默修复；
- 所有安全声明必须有测试/平台证据。

---

## 13. 正式规格未来需要修改的文件和章节

| 文件 | 建议修改 | 状态 |
|---|---|---|
| `10_POC_EXECUTION_SPEC.md` | 新增 B-2 验收附录/引用；不改变九项 PoC 计数 | 待批准 |
| `02_ARCHITECTURE.md` | 新增 Event Identity & Producer Registry 章节 | 待批准 |
| `03_DECISION_LOG.md` | 新增 ADR：PES 身份/租约/admission | 待批准 |
| 新文件 `11_B2_EVENT_IDENTITY_SPEC.md` | 完整协议、状态机、错误码、测试 | 待批准 |
| `04_DEVELOPMENT_STATUS.md` | 门禁状态、B-2 进展 | 待批准 |
| `05_HANDOFF.md` | 交接与未决事项 | 待批准 |

**本轮不修改任何文件。** 以上仅为未来修改清单，需 Human/ADR 批准。

---

## 14. 当前不能解决或必须等待外部条件的事项

1. **绝对克隆检测**：无外部可信锚时，完全克隆不可区分；PES 只能通过 epoch/租约降低并 fail-closed。
2. **同 UID 非协作/私钥读取**：T2 不含同 UID 恶意；若同 UID 可读私钥，签名身份失效。
3. **B-1 原子/fencing**：PES 的 admission、epoch、seq 依赖 B-1；B-1 未关闭。
4. **C2-F 验证**：IPC 隔离、调用方认证未验证；不得假定。
5. **Registry 丢失/被篡改**：last_accepted_seq 与记录可能丢失；需备份/治理。
6. **跨 Registry 唯一性**：仅本地 UUID/文件不能证明；需注册/协调机制，未设计。
7. **Human 产品取舍**：是否接受租约等待/拒绝、密钥管理成本、残余风险。
8. **旧 FD/后代**：需要 B-1/平台能力，B-2 不能单独解决。
9. **密钥注册/轮换/撤销**：PES 需要 producer 公钥注册与撤销协议；本轮未设计。
10. **租约参数**：租期、续租、时钟偏移、撤销传播窗口；本轮未定，需实现/测试。

---

## 15. 最终推荐结论

**推荐技术路线：PES（Producer Epoch Sequence + Registry Admission Ledger）**，作为 B-2 的候选最终方案，提交 Human/ChatGPT 审查。

推荐理由：

1. 用 `(producer_id, producer_seq)` 作为权威去重键，`producer_epoch` 作为写入授权/审计元数据；直接区分“重试”与“独立同内容事件”；
2. 保留 `event_id` 作为内容/审计辅助，不把其唯一性当作真实性；
3. 用 Registry `last_accepted_seq` 检测回滚；
4. 用 epoch/租约降低克隆双写风险；
5. 明确依赖 B-1 的原子 admission/fencing，不伪造保证；
6. 明确依赖 C2-F 的入口/隔离，但不把 C2-F 当身份认证；
7. 提供可测试的不变量、错误码与验收标准。

**推荐不等于批准**：

- B-2 仍 **Blocking**；
- B-1 仍 **Blocking**；
- C2-F 仍 **未批准**；
- 本方案未实现、未测试、未验收；
- 需要 Human 批准 ADR/规格，随后实现与测试。

**残余风险必须显式接受**：

- 租约过期窗口内旧实例仍可能写入；
- 完全克隆不可绝对检测；
- 同 UID 非协作/私钥保护依赖平台；
- Registry 丢失/被篡改；
- 跨 Registry 唯一性未解决。

---

## 附录 A：与原始 A/B/C 的关系

| 原始方案 | PES 吸收/改变 |
|---|---|
| A 幂等优先 | 保留“同 key 同 body 幂等”，但 key 不再是裸 `event_id`，而是生产者序号 |
| B 歧义拒绝 | 保留“无法证明时 fail-closed”，但冲突分类更精确 |
| C 身份源 | 保留 `producer_id/seq` 思路，增加 epoch/租约/权威 last_seq，去掉未定义的 `attempt_id` 去重职责 |

PES 不是 A/B/C 的投票，也不宣称 A/B/C 已被否决。

## 附录 B：证据等级汇总

| 结论 | 等级 |
|---|---|
| `event_id + body` 无法区分独立同内容事件 | 事实（r10.2.13/14） |
| A 会静默合并 | 事实（原文） |
| B 可能拒绝合法重试 | 事实（原文） |
| C 的 attempt/克隆/回滚未定义 | 事实（r10.2.14/15 + 缺口） |
| 单一入口不自动 fencing | 分析 + L1 证据 |
| PES 可区分独立同内容 | 分析（待实现验证） |
| PES 依赖 B-1 | 分析（强依赖） |
| 租约/epoch 可降低克隆 | 假设（待验证） |
| 同 UID 私钥保护 | 假设（平台相关） |

---

**结束。**
