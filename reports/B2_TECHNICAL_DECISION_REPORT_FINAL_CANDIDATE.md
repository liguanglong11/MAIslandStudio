# MAIsland PoC-1B — B-2 PES v3 最终候选协议闭环报告

**文档性质**：最终候选协议与架构审查材料；不是正式规格、不是 ADR、不是安全验收结论。  
**日期**：2026-12-13  
**范围**：B-2（事件身份、唯一性、重试歧义）  
**门禁**：B-1 Blocking；B-2 Blocking；C2-F 未批准；PoC-1B 禁止执行。

> **证据标记**  
> **[事实]** 已有材料/测试直接支持。  
> **[分析]** 由事实与协议语义推导，尚未实现验证。  
> **[假设]** 方案成立所依赖、当前未验证的前提。  
> **[待验证]** 必须通过实现/测试/平台验证。

---

## 0. 最终裁决摘要

| # | 问题 | 回答 |
|---|---|---|
| 1 | PES v3 是否仍是最佳候选架构？ | **是，修正后仍是最佳候选**。A/B 无法同时满足 G1/G2；原始 C 不完整；PES v3 的严格 seq/终态/永久账本/密钥状态机是当前最自洽方案。 |
| 2 | 六个问题是否全部闭环？ | **协议语义全部闭环**：G2、不可变字段、密钥撤销恢复、操作签名、Registry 恢复、VOID 治理均有明确规则。**工程实现/平台能力未闭环**，依赖 B-1、C2-F、人工治理。 |
| 3 | 是否发现需要推翻 PES v3 的新问题？ | **没有发现必须推翻的新问题**，但发现 v3 的两处必须修正：同 event_key 同 body 不同 event_id 不能幂等；revoked key 的 inflight 需要治理恢复路径。修正后为最终候选。 |
| 4 | 哪些保证依赖 B-1？ | 原子 ACCEPTED/VOID、seq/fault_id 唯一、scan+append、旧 epoch 写入拒绝、F1/F2/F3 fencing、Terminal 互斥。 |
| 5 | 哪些依赖人工治理/外部锚？ | Registry 一致回滚检测（restore_epoch 外部锚/人工）、key revoked 后 inflight 恢复、永久丢失 Producer 的 VOID、跨 Registry 迁移、克隆同 seq/body 的残余风险接受。 |
| 6 | 最终推荐 | **PES v3 Final Candidate**：稳定 producer_id、key_id 分离、`event_key=(registry_id,producer_id,seq)`、严格连续 seq、ACCEPTED/VOID、永久账本、密钥三态、操作签名、恢复门禁、治理 VOID。 |

**裁决**：PES v3 不需要 v4；但必须把“event_id 不可变”和“revoked key 恢复路径”写入协议。修正后称 **PES v3 Final Candidate**，仍不是正式架构决策。

---

## 1. G2 精确修订

### 1.1 G2 的准确表述

> G2：**不把两个独立事件错误地合并为一条记录**；在可区分时允许它们成为两条独立记录。  
> G2 不是“所有相同 body 的提交都必须成为两条记录”。

### 1.2 全部行为表

| # | producer | seq | event_id | body | 结果 | 分类 |
|---|---|---|---|---|---|---|
| 1 | 同 | 同 | 同 | 同 | 幂等返回既有记录 | 重试 |
| 2 | 同 | 同 | 异 | 同 | `CONFLICT_EVENT_ID`，fail-closed | 冲突 |
| 3 | 同 | 同 | 同 | 异 | `CONFLICT_BODY`，fail-closed | 冲突 |
| 4 | 同 | 异 | 异 | 同 | **两条独立记录** | 独立事件（G2 满足） |
| 5 | 同 | 异 | 同 | 同 | `AMBIGUOUS_EVENT_ID`，fail-closed | 拒绝，不合并、不接受为独立 |
| 6 | 同 | 异 | 同 | 异 | `AMBIGUOUS_EVENT_ID`，fail-closed | 拒绝 |
| 7 | 异 producer | 任意 | 任意 | 同 | 两条独立记录（各自命名空间） | 独立事件 |

**明确**：

- “不同 seq 就一定满足 G2”是**不准确**的。只有“不同 seq + 不同 event_id”才是可接受的独立事件。
- 同 producer、不同 seq、相同 event_id：**拒绝**，因为 `(producer_id,event_id)` 是 producer 内唯一约束；无法区分是生产者复用 ID 还是两个独立事件误用同一个 ID。
- 不同 event_key（包括不同 seq 或不同 producer）、相同 body、不同 event_id：允许独立记录。
- 不同 producer 可以复用同一 event_id；唯一约束是 `(producer_id,event_id)`，不是全局 event_id。

### 1.3 event_id 的唯一性

- `event_id` 是 **producer 作用域的唯一业务标识 + 审计/关联字段 + 冲突检测字段**。
- 它**不是**全局唯一键，也不单独决定逻辑事件身份。
- 唯一约束：`(producer_id, event_id)`。
- 同 producer 同 event_id 不同 seq → `AMBIGUOUS_EVENT_ID`。
- 不同 producer 可复用 event_id。

---

## 2. 同一 event_key 的不可变字段

### 2.1 不可变事件身份

```text
immutable_event_identity =
  (registry_id, producer_id, producer_seq,
   event_id, body_sha256)
```

| 字段 | 是否不可变 | 说明 |
|---|---|---|
| `registry_id` | 是 | 命名空间 |
| `producer_id` | 是 | 稳定生产者身份 |
| `producer_seq` | 是 | 事件序号 |
| `event_id` | **是** | 同一 event_key 的重试必须一致 |
| `body_sha256` | **是** | 覆盖完整业务 payload |
| 业务元数据 | **是（包含在 body 中）** | 任何影响事件语义的元数据必须进入 body hash |
| `attempt_id` | 否 | 每次传输尝试变化 |
| `nonce` | 否 | 每次尝试变化 |
| `producer_epoch` | 否 | 新租约可变化 |
| `key_id` | 否 | 密钥轮换可变化（受状态机约束） |
| `requested_at` | 否 | 传输元数据 |

### 2.2 重试规则

- 重试必须复用：`registry_id/producer_id/seq/event_id/body_sha256`。
- 重试可以变化：`attempt_id/nonce/epoch/key_id`（key 状态允许时）。
- 同 event_key 同 body 不同 event_id → **冲突**，不得幂等返回。
- 同 event_key 同 event_id 不同 body → **冲突**。
- 同 event_key 同 event_id 同 body → 幂等。

### 2.3 为什么 event_id 必须不可变

- 如果同 event_key 允许 event_id 变化，`event_id` 唯一约束无法检测生产者复用/混淆；
- 同 seq 同 body 不同 event_id 可能是“同一事件换了标识”或“两个独立事件误用同一 seq”；
- 无法安全区分时，**fail-closed** 比静默接受更安全。

---

## 3. 密钥状态机与撤销恢复

### 3.1 密钥状态

| 状态 | 新事件 | 既有 inflight 查询 | 既有 inflight 重试/完成 | 历史只读查询 | 新 key 接管 |
|---|---|---|---|---|---|
| `active` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `retired` | ❌ | ✅ | ❌（需新 active key + grant） | ✅ | ✅ |
| `revoked` | ❌ | ❌（需治理） | ❌（需治理） | ❌（需治理） | ✅（新 key + grant） |
| `lost`（逻辑状态） | ❌ | ❌ | ❌ | ❌ | ✅（新身份/grant） |

### 3.2 状态转换

```text
REGISTERED(active)
  ├─ rotate → active(new key) + retired(old key)
  ├─ revoke → revoked
  └─ lose   → lost

retired
  ├─ revoke → revoked
  └─ lose   → lost

revoked
  └─ no return to active（只能新建 key/producer）

lost
  └─ new producer_id 或 governance recovery
```

### 3.3 撤销后 inflight 恢复

**问题**：key revoked 后，未完成 inflight 不能由旧 key 完成；Producer 不能永久卡死。

**协议**：

1. Producer 生成新 key，注册到同一 `producer_id`（若身份仍可控），新 key `active`。
2. 申请 **recovery grant**：
   - 由治理主体（`producer_recovery_authority`）签发；
   - 范围：`producer_id`、`seq`（仅未终态）、`event_id`、`body_sha256`、允许动作 `query|complete|void`、有效期、单次 nonce、grant_id；
   - 签名/审计；不可用于新 seq。
3. 新 key 用 grant 签名 `recovery` 请求：
   - 查询既有 event_key/body；
   - 若已 ACCEPTED → 返回既有；
   - 若不存在 → 允许以 **同一 event_key/event_id/body** 完成一次（不是新事件）；
   - 若需放弃 → 治理 VOID。
4. 旧 revoked key 不能写入，也不能查询；历史查询需治理。
5. 若 Producer 永久丢失/无新 key：治理可对未终态 seq 执行 **governance VOID**；已 ACCEPTED 不可 VOID。

**保证**：

- 已泄露 key 不再有写入权；
- Producer 可通过治理恢复，不永久卡死；
- 不会因恢复而创建新 seq/新事件；
- 治理 grant 必须审计，不能静默。

### 3.4 密钥生命周期规则

| 操作 | 规则 |
|---|---|
| 正常轮换 | 新 key 注册为 active；旧 key 立即变 retired；producer_id/seq 不变 |
| 泄露撤销 | 治理/旧 key 签名撤销；状态变 revoked；旧 key 无写入/查询权 |
| 丢失 | 标记 lost；新 key + recovery grant 接管；旧事件只可治理 |
| 旧 key 历史查询 | retired 可签名只读；revoked 仅治理 |
| 旧 epoch inflight | 只可由 active key（新 key）或治理 grant 完成/void；retired 不可写 |
| 新 key 接管 | 必须绑定同一 producer_id；不得新建 seq 空间 |
| 签名 | 轮换/撤销/恢复均需操作专属签名；见 §4 |

---

## 4. 操作专属签名载荷

### 4.1 通用规则

- 所有 JSON 使用 JCS；`body_sha256 = SHA-256(JCS(payload))`。
- 签名输入为 `JCS({op, ...})`，不签裸 body。
- `nonce` 每次尝试唯一；Registry 缓存 `(producer_id,key_id,nonce)`。
- `attempt_id` 每次传输新生成。
- 重试：`seq/event_id/body_sha256` 不变；`attempt_id/nonce/epoch/key_id` 可变化（受状态机约束）。

### 4.2 各操作字段

| 操作 | 必签字段 | 说明 |
|---|---|---|
| `submit` | `op,registry_id,producer_id,key_id,producer_seq,producer_epoch,event_id,body_sha256,attempt_id,nonce,requested_at` | 创建/重试事件 |
| `query` | `op,registry_id,producer_id,key_id,producer_seq,event_id,body_sha256?,nonce,requested_at` | 只读查询 |
| `void` | `op,registry_id,producer_id,key_id,producer_seq,producer_epoch,event_id,body_sha256?,reason_hash,nonce,requested_at` | 放弃未终态 seq |
| `lease` | `op,registry_id,producer_id,key_id,current_epoch,last_terminal_seq,nonce,requested_at` | 获取/续租 |
| `rotate_key` | `op,registry_id,producer_id,old_key_id,new_key_id,new_public_key,nonce,requested_at` + 旧 key 签名或恢复 grant | 轮换 |
| `revoke_key` | `op,registry_id,producer_id,key_id,reason_hash,nonce,requested_at` + 治理/旧 key 签名 | 撤销 |
| `recovery` | `op,registry_id,producer_id,new_key_id,producer_seq,event_id,body_sha256,grant_id,allowed_action,nonce,requested_at` + grant 签名 | 撤销/丢失后的恢复；必须与 inflight 不可变身份完全一致 |

### 4.3 nonce 过期

- nonce 缓存过期后，旧请求重放可能不再被 nonce 检测。
- **业务幂等不依赖 nonce**：即使 nonce 过期，`event_key + immutable identity` 仍由永久账本判定：
  - 已 ACCEPTED 同身份 → 返回既有；
  - 已 VOID → `SEQ_VOIDED`；
  - 不存在 → 可再次提交（若 seq 仍为 last+1）；
  - 冲突 → fail-closed。
- nonce 仅防“同 nonce 不同 payload”的重放；不能替代账本。

---

## 5. Registry 恢复强制流程

### 5.1 启动模式

| 模式 | 自动检测 | 允许写入 | 流程 |
|---|---|---|---|
| 正常启动 | ledger/checksum/restore_epoch | ✅（租约重新获取） | 验证、租约、服务 |
| 非计划崩溃重启 | 同上 | ✅（租约重新获取） | 验证、恢复 inflight |
| 数据库备份恢复 | restore_epoch/外部锚 | ❌ 直到人工确认 | recovery gate |
| Registry 重建 | 新 registry_id | ❌ 旧身份不自动 | 重新注册/导入 |
| ledger 缺失 | 检测 | ❌ | `LEDGER_MISSING`，人工 |
| restore_epoch 不可用 | 检测 | ❌ | `RECOVERY_UNVERIFIED` |
| restore_epoch 与 DB 一起回滚 | **无法检测** | ❌（必须人工） | 全停、人工对齐 |

### 5.2 recovery gate

恢复完成前禁止：

- `submit`、`void`、`lease`、`rotate_key`、`revoke_key`、`recovery` 写入；
- 只允许治理签名的只读审计查询；
- 任何生产者不得自动继续。

### 5.3 恢复判定

- 校验 ledger 完整性、`record_seq` 高水位、producer registry、tombstones；
- 校验 `restore_epoch` 来自外部/人工锚；
- 校验通过后，提升 `restore_epoch`，使旧租约/旧 key 失效；
- 生产者重新 `lease`，按 §8 恢复；
- 不一致 → fail-closed。

**不可实现**：DB 与 restore_epoch 一致回滚时，无外部锚无法自动检测；必须人工治理。

---

## 6. VOID 治理恢复协议

### 6.1 Producer 正常 VOID

- 仅对 `seq=last+1` 且无 ACCEPTED；
- active key 签名；
- 写 VOID 终态；
- 永久保留。

### 6.2 治理 VOID

| 场景 | 治理主体 | 授权 | 限制 |
|---|---|---|---|
| key revoked，inflight 无法完成 | `producer_recovery_authority` | recovery grant / 治理签名 | 仅未终态 seq |
| Producer 状态损坏 | 治理 | 审计 + grant | 仅未终态；需证据 |
| Producer 永久丢失 | 治理 | 审计 + 公告 | 仅未终态 |
| 已 ACCEPTED | — | — | **禁止 VOID** |
| 已 VOID | — | — | 幂等返回，禁止改写 |

### 6.3 原子竞争

- ACCEPTED 与 VOID 同一 seq 并发：Registry 原子终态，先到者赢；
- 已 ACCEPTED 后 VOID → `ALREADY_ACCEPTED`；
- 已 VOID 后 ACCEPT → `SEQ_VOIDED`；
- 管理员不得覆盖终态，只能对未终态发起治理操作。

---

## 7. 完整身份模型

| 字段 | 定义 | 作用域 | 不可变 | 认证 |
|---|---|---|---|---|
| `registry_id` | Registry 命名空间 | 部署内唯一 | 是 | 否 |
| `restore_epoch` | 外部/人工恢复代际 | 每 Registry | 是（恢复时提升） | 否 |
| `producer_id` | 稳定生产者身份 | Registry 内 | 是 | 否 |
| `key_id` | 密钥标识 | 每 producer | 否（轮换） | 否 |
| `producer_epoch` | 写入代际 | 每 producer | 否（租约） | 否 |
| `producer_seq` | 逻辑事件序号 | 每 producer | 是 | 否 |
| `event_id` | 生产者事件标识 | 每 producer 唯一 | 是 | 否 |
| `body_sha256` | 完整 payload 摘要 | 每请求 | 是 | 否 |
| `attempt_id` | 单次传输尝试 | 每 attempt | 否 | 否 |
| `fault_id` | Registry 记录标识 | Registry 内 | 是 | 否 |
| `record_seq` | Registry 日志序号 | Registry 内 | 是 | 否 |

**不可变事件身份**：

```text
(registry_id, producer_id, producer_seq, event_id, body_sha256)
```

---

## 8. 完整事件状态机

```text
EMPTY(last=0, inflight=null)
  │ allocate seq=1
  ▼
INFLIGHT(seq)
  ├─ ACCEPTED → TERMINAL(seq,ACCEPTED)
  ├─ VOID     → TERMINAL(seq,VOID)
  ├─ crash    → RECOVERING
  └─ conflict → FAIL_CLOSED

RECOVERING
  ├─ query same identity → ACCEPTED/VOID
  ├─ query missing → retry / fail
  └─ mismatch → FAIL_CLOSED

TERMINAL(seq)
  └─ allocate seq+1 → INFLIGHT(seq+1)
```

### 8.1 状态表

| 状态 | 允许 | 禁止 |
|---|---|---|
| EMPTY | allocate | submit 旧 seq |
| INFLIGHT | retry/query/void | 分配新 seq |
| RECOVERING | query/retry/void | 新 seq |
| TERMINAL | 下一 seq | 改写终态 |
| FAIL_CLOSED | 人工恢复 | 自动写入 |

### 8.2 序号规则

- 只能 `last_terminal+1`；
- 无跳号；
- 放弃必须 VOID；
- 序号永不重用；
- `fault_id` 由 ACCEPTED 分配。

---

## 9. 全局一致性检查

| # | 检查 | 结果 |
|---|---|---|
| 1 | event_key/event_id/body 语义一致 | ✅ 修正后一致 |
| 2 | 状态转换前置条件 | ✅ 已定义 |
| 3 | 每序号最多一个终态 | ✅ 原子转换 |
| 4 | ACCEPTED/VOID 同一原子边界 | ✅ 要求 B-1 |
| 5 | 旧/新 epoch 越权 | ✅ 旧 epoch 新写入拒绝；既有只读 |
| 6 | 旧/新 key 冲突 | ✅ retired 只读；完成需新 active key + grant；revoked 无写 |
| 7 | nonce 过期影响幂等 | ✅ 不依赖 nonce；账本保证 |
| 8 | Registry 恢复自动绕过 | ✅ recovery gate |
| 9 | 本地回滚静默丢 inflight | ✅ last/registry/ledger 校验；不一致 fail |
| 10 | 克隆绝对检测 | ✅ 已收窄，不宣称绝对 |
| 11 | 新永久阻塞 | ✅ revoked key 有治理恢复；无 grant 则显式阻塞 |
| 12 | B-1/B-2/C2-F 依赖 | ✅ 矩阵保持 |

---

## 10. 反例验证矩阵

| # | 反例 | 预期 | 允许 | 禁止 | 依赖 | 残余 |
|---|---|---|---|---|---|---|
| 1 | 完全克隆同启动 | 租约一 epoch | 旧 epoch 新写入拒绝 | 同 seq/body 合并为独立事件 | B-1 | G2 收窄 |
| 2 | 同密钥不同状态 | key/seq 冲突 | 查询/恢复 | 新 seq 覆盖 | B-1 | 状态不一致 |
| 3 | 同 seq 同 body 同 event_id | 幂等 | 返回既有 | 第二个终态 | B-1 | 克隆合并 |
| 4 | 同 seq 同 body 异 event_id | 冲突 | fail-closed | 幂等/新记录 | B-1 | 无 |
| 5 | 同 seq 异 body | 冲突 | fail-closed | 覆盖 | B-1 | 无 |
| 6 | 同 producer 异 seq 同 event_id 同 body | `AMBIGUOUS_EVENT_ID` | 拒绝 | 独立记录/合并 | B-1 | 生产者复用 |
| 7 | 异 seq 异 event_id 同 body | 两条记录 | 独立 | 合并 | B-1 | 无 |
| 8 | Registry 一致回滚 | 无法检测 | 人工停写 | 自动继续 | 外部锚 | 重放 |
| 9 | 本地/Registry 分别回滚 | fail-closed | 人工 | 自动写 | B-1 | 一致回滚 |
| 10 | submit/VOID 并发 | 一终态 | 原子竞争 | 双终态 | B-1 | 无 |
| 11 | 旧 epoch 重试+新事件 | 旧只读/新写 | 正常 | 旧新写 | B-1 | 旧 FD |
| 12 | 密钥轮换旧 inflight | 新 active key + grant 完成 | 完成既有 seq | 新 seq/旧 key 写 | 密钥协议 | 撤销窗口 |
| 13 | 撤销后重放 | 拒绝 | 治理查询 | 写入 | 密钥/治理 | 撤销前 |
| 14 | 跨 Registry 双写 | 禁止 | 停写迁移 | 双写 | 运维 | 全局唯一 |
| 15 | FD 逃逸 | B-1 检查 | 拒绝旧写 | 直接文件写 | B-1 | F1/F3 |
| 16 | 事件未持久化崩溃 | 不可恢复 | 人工 | 伪造恢复 | 无 | 事件丢失 |

---

## 11. G1–G8 最终保证等级

| 目标 | 等级 | 条件 |
|---|---|---|
| G1 重试不重复 | 条件保证 | B-1 + 永久账本 + 同状态未克隆 |
| G2 独立同内容不合并 | 收窄 | 不同 seq + 不同 event_id 才接受为独立；同 event_id 拒绝 |
| G3 崩溃恢复 | 收窄 | 仅已持久化 inflight/Registry |
| G4 克隆/回滚 | 条件/部分 | 可检测冲突 fail；一致回滚/完全克隆不可检测 |
| G5 身份分层 | 可保证 | 字段/协议 |
| G6 冲突审计 | 可保证 | 账本/VOID/治理 |
| G7 B-1 | 依赖 | 原子/fencing |
| G8 可验证 | 收窄 | 范围明确 |

---

## 12. 依赖矩阵

| 能力 | PES v3 | B-1 | C2-F |
|---|---|---|---|
| event_key/seq/终态 | ✅ | ❌ | ❌ |
| 原子 ACCEPTED/VOID | 需要 | 必须 | ❌ |
| seq/fault_id 唯一 | 需要 | 必须 | ❌ |
| 旧 epoch 新写入拒绝 | 需要 | 必须 | 入口部分 |
| F1/F3 底层 fencing | 需要 | 必须 | ❌ |
| restore_epoch | 需要 | 外部/人工 | ❌ |
| IPC 访问控制 | 否 | ❌ | 必须验证 |
| 调用方身份真实性 | 部分（签名） | ❌ | 必须验证 |
| 同 UID 非协作 | 否 | ❌ | 可能不足 |

---

## 13. 测试计划与验收标准

### 13.1 必测

- 16 个反例；
- 状态机穷举；
- ACCEPTED/VOID 并发；
- 旧 epoch/旧 key/轮换/撤销；
- 治理 recovery grant；
- restore_epoch/备份/ledger 缺失；
- 跨 Registry 迁移；
- FD 逃逸/B-1；
- 事件未持久化崩溃。

### 13.2 验收

1. 同完整不可变身份 → 幂等；
2. 同 seq 不同 event_id/body → 冲突；
3. 同 producer 同 event_id 不同 seq → 拒绝；
4. 不同 seq + 不同 event_id 同 body → 两条记录；
5. 每 seq 一个终态；
6. 旧 epoch 新写入拒绝；
7. revoked key 无写入；
8. recovery grant 可完成/void 未终态；
9. 无 restore_epoch 证据禁止写；
10. 所有安全声明有证据。

---

## 14. 实现顺序与规格修改

| 阶段 | 工作 | 前置 |
|---|---|---|
| P0 | 术语/不可变字段/错误码 | 无 |
| P1 | Registry ledger/producer registry/event_id 唯一索引 | B-1 接口 |
| P2 | 原子 ACCEPTED/VOID/seq | B-1 |
| P3 | Producer 状态/严格 seq/恢复 | P1/P2 |
| P4 | 密钥状态机/签名/治理 grant | P2 |
| P5 | Registry recovery gate/restore_epoch | 运维 |
| P6 | 测试/故障注入/验收 | P1–P5 |

**规格修改清单**：

| 文件 | 修改 |
|---|---|
| `02_ARCHITECTURE.md` | Event Identity / Producer Registry / Admission / Recovery |
| `03_DECISION_LOG.md` | ADR：PES v3 Final Candidate |
| 新文件 `11_B2_EVENT_IDENTITY_SPEC.md` | 完整协议/状态机/签名/治理/测试 |
| `10_POC_EXECUTION_SPEC.md` | B-2 验收引用，不改九项 PoC |
| `04_DEVELOPMENT_STATUS.md` | 门禁/状态 |
| `05_HANDOFF.md` | 交接/未决 |

**本轮不修改任何文件。**

---

## 15. 剩余风险

1. 完全克隆同 seq/body：G2 不能绝对保证。
2. DB+restore_epoch 一致回滚：无外部锚不可检测。
3. 同 UID 私钥保护：依赖平台/C2-F。
4. F1/F3：旧 FD/后代；依赖 B-1/OS。
5. 事件未持久化：不可恢复。
6. Registry 数据丢失：永久幂等不可证明。
7. 跨 Registry 双写：无法全局唯一。
8. 治理 grant 的授权模型：需项目治理定义。
9. 时钟/租约：依赖 Registry 逻辑时钟。
10. 外部锚：当前 PoC 建议不引入，接受残余风险。

---

## 16. 最终推荐

**PES v3 Final Candidate** 是当前最佳候选：

- 严格连续 seq + ACCEPTED/VOID；
- 不可变事件身份含 event_id/body；
- 稳定 producer_id + key_id 三态；
- 操作专属签名；
- Registry recovery gate + restore_epoch；
- 治理 VOID/恢复路径；
- 永久去重账本；
- 明确 G1–G8 收窄边界。

**推荐不等于批准**：B-1/B-2 仍 Blocking，C2-F 未批准；需 ChatGPT/Human 审查、ADR/规格批准、B-1 实现、测试与治理授权。

**结束。**
