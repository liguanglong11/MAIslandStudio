# ADR-B2-PES-V3 — 事件身份、唯一性与重试歧义（PES v3）

**Status**: DRAFT  
**Decision State**: NOT ACCEPTED  
**Implementation Authorization**: NOT GRANTED  
**Technical Review**: PENDING_CHATGPT_ROUND_20_REVIEW  
**Self Review**: SELF_REVIEW_PASS + BLOCKED_BY_HUMAN_DECISION + PENDING_EXTERNAL_VALIDATION（见 §49）  
**Related Gates**: B-1 BLOCKING / B-2 BLOCKING / C2-F NOT APPROVED  
**PoC-1B**: NOT AUTHORIZED  
**Date**: 2026-12-13  
**Document Type**: ADR Candidate Draft（非正式 ADR、非规范变更、非实现授权）
**Revision**: FINAL-TECH-REVIEW-20（继承证据完整性、条件表达式身份、结构化差异记录、JSON/人类同源）

> 本文件是候选草案。任何“推荐”“应”“必须”均为草案中的技术决策建议，不表示已获 Human 批准或已进入正式规范。

---

## 1. Title

B-2 事件身份、唯一性与重试歧义：Producer Epoch Sequence（PES v3）候选决策。

---

## 2. Status

- **DRAFT**；
- 未提交正式 ADR 接受审查；
- 未修改任何正式规范；
- 未变更 B-1/B-2/C2-F 门禁。

---

## 3. Decision State

**NOT ACCEPTED**。

- 本草案不得被引用为“已批准架构”；
- 不得据此启动实现；
- 不得据此关闭任何 Gate。

---

## 4. Context

MAIsland PoC-1B 需要解决 B-2：

- 同一逻辑事件重试不得产生重复业务记录；
- 两个独立发生但内容相同的事件不得被错误合并；
- 崩溃/重启/克隆/回滚/身份损坏下必须安全处理；
- 必须与 B-1 的原子性、并发、fencing 正确衔接；
- 必须明确事件、生产者、代际、尝试、Registry 记录的身份层次。

V3.2 已完成五项协议闭环（Grant 生命周期、Grant 原子消费、`atomic_admit`、VOID 可验证性、预检查/原子决策分层）。本草案将这些结论整理为 ADR 候选。

---

## 5. Problem Statement

仅凭 `event_id + body` 无法区分：

1. 同一逻辑事件的重试；
2. 两个独立、内容完全相同的事件。

这是信息不足问题。任何方案必须明确：

- 哪些场景可区分；
- 哪些场景只能 fail-closed；
- 哪些场景必须接受残余风险；
- 哪些保证依赖 B-1、C2-F、外部锚或人工治理。

---

## 6. Goals

| # | 目标 |
|---|---|
| G1 | 同一逻辑事件重试不产生重复业务记录 |
| G2 | 不同 `producer_seq` 且不同 `event_id` 的独立事件不被合并 |
| G3 | 已持久化 inflight/Registry 事件在崩溃后可恢复 |
| G4 | 可检测的克隆/回滚/双实例冲突 fail-closed |
| G5 | 身份层次清晰：registry/producer/key/seq/event/attempt/record |
| G6 | 冲突可审计、可恢复 |
| G7 | 与 B-1 原子 admission/fencing 正确衔接 |
| G8 | 提供可测试的契约与验收标准 |

---

## 7. Non-Goals

- 不承诺检测“完全克隆且使用相同 seq/body”的独立事件；
- 不承诺在没有任何持久化记录时恢复事件；
- 不承诺 DB 与 `restore_epoch` 一致回滚可自动检测；
- 不承诺同 UID 私钥保护；
- 不承诺旧 FD/后代的绝对 fencing；
- 不承诺跨 Registry 双写全局唯一；
- 不替代 B-1/C2-F 的独立验收。

---

## 8. Threat Model and Assumptions

### 8.1 威胁模型

- 不同 UID 未授权进程属于 T2；
- 同 UID 恶意进程暂不纳入 T2；
- 同 UID 非协作进程不得视为可信写入参与者；
- 旧 FD、fork、posix_spawn、dup、SCM_RIGHTS、后代进程可能保留写能力；
- 私钥可能被复制/泄露；
- Registry 数据可能回滚/丢失；
- 客户端可能超时、崩溃、重试、克隆、回滚。

### 8.2 假设

| # | 假设 | 状态 |
|---|---|---|
| A1 | Registry 单写入者/串行化写事务 | 待 B-1 验证 |
| A2 | B-1 提供原子 admission 与 fencing | BLOCKING |
| A3 | Producer 私钥受平台保护 | 待 C2-F/平台验证 |
| A4 | `restore_epoch` 有外部/人工锚 | 未部署 |
| A5 | 治理角色/审批模型可定义 | PENDING_HUMAN_DECISION |
| A6 | SQLite 单写者/WAL 能力满足事务契约 | 待验证 |

---

## 9. Terminology

| 术语 | 定义 |
|---|---|
| Registry | 权威事件账本与 producer/key/grant 状态存储 |
| `registry_id` | Registry 命名空间 |
| `restore_epoch` | Registry 数据恢复代际（外部/人工锚） |
| `producer_id` | 稳定生产者身份，随机生成，与密钥解耦 |
| `key_id` | 公钥标识；一个 producer 可有多个 key |
| `producer_seq` | 逻辑事件序号，严格连续、跨 key/epoch 保持 |
| `event_key` | `(registry_id, producer_id, producer_seq)` |
| `event_id` | producer 作用域唯一事件标识；不可变 |
| `body_sha256` | 完整 payload 摘要；不可变 |
| `attempt_id` | 单次传输尝试；不参与去重 |
| `logical_operation_id` | 逻辑操作身份；跨重试稳定 |
| `logical_operation_registry` | 永久逻辑操作身份账本；`(registry_id,producer_id,logical_operation_id)` 全局唯一 |
| `operation_result_ref` | 已提交操作的不可变结果快照引用 |
| `fault_id` | 仅 ACCEPTED 的业务故障记录身份 |
| `terminal_record_seq` | ACCEPTED/VOID 终态账本记录身份 |
| `audit_record_id` | 审计记录身份 |
| `registry_term` | Registry 启动/恢复代际；旧 term 的 Grant/lease 失效 |
| `protocol_version` | 协议版本 |
| `body_encoding_version` | Canonical body 编码版本 |
| `ACCEPTED` | 事件终态，产生业务记录 |
| `VOID` | 事件终态，不产生业务记录；永久保留 |
| Recovery Grant | 治理签发的恢复授权会话 |

---

## 10. Decision

采用 **PES v3**：

1. 稳定 `producer_id`，`key_id` 分离；
2. `event_key=(registry_id,producer_id,producer_seq)`；
3. `producer_seq` 严格连续，只允许 `last_terminal_seq+1`；
4. 每个 seq 恰好一个永久终态：`ACCEPTED` 或 `VOID`；
5. `event_id` 在 `(registry_id,producer_id)` 内唯一且不可变；
6. 不可变事件身份：`(registry_id,producer_id,seq,event_id,body_sha256)`；
7. 永久去重账本；
8. 会话式 Recovery Grant；
9. Grant 消费与终态同事务；
10. `atomic_admit` 统一授权决策；
11. `restore_epoch` 与 key 状态分离；
12. VOID 独立权限；普通 Producer burn 政策待 Human；
13. 预检查不授权；查询永不自动 submit。

---

## 11. Event Identity Model

### 11.1 字段

| 字段 | 生成者 | 作用域 | 不可变 | 说明 |
|---|---|---|---|---|
| `registry_id` | Registry | 部署内 | 是 | 命名空间 |
| `producer_id` | 注册时随机 | Registry 内 | 是 | 与 key 解耦 |
| `key_id` | Producer | 每 producer | 否 | 轮换 |
| `producer_seq` | Producer | 每 producer | 是 | 严格连续 |
| `event_id` | Producer | 每 producer 唯一 | 是 | 不允许跨 seq 重绑 |
| `body_sha256` | Producer/Registry | 每请求 | 是 | 完整 payload |
| `attempt_id` | Producer | 每 attempt | 否 | 传输追踪 |
| `fault_id` | Registry | Registry 内 | 是 | **仅 ACCEPTED** 分配；业务故障记录身份 |
| `terminal_record_seq` | Registry | Registry 内 | 是 | 每个终态（ACCEPTED/VOID）唯一、永久的账本记录序号 |
| `audit_record_id` | Registry | Registry 内 | 是 | 审计记录身份，不复用 fault/terminal |

> `record_seq` 仅作为 `terminal_record_seq` 的兼容别名；新协议/新代码必须使用 `terminal_record_seq`。VOID 没有 `fault_id`，但有 `terminal_record_seq`。

### 11.2 唯一性

- `event_key` 主键；
- `(registry_id,producer_id,event_id)` 唯一；
- 同 producer 同 event_id 不同 seq → 拒绝；
- 不同 producer 可复用 event_id。

### 11.3 行为矩阵

| seq | event_id | body | 结果 |
|---|---|---|---|
| 同 | 同 | 同 | 幂等返回 |
| 同 | 异 | 同 | `CONFLICT_EVENT_ID` |
| 同 | 同 | 异 | `CONFLICT_BODY` |
| 异 | 异 | 同 | 两条独立记录 |
| 异 | 同 | 同 | `AMBIGUOUS_EVENT_ID` |
| 异 | 同 | 异 | `AMBIGUOUS_EVENT_ID` |

### 11.4 序号

- `seq=last_terminal_seq+1`；
- 无跳号；
- 放弃必须 VOID；
- seq 永不重用；
- `last_terminal_seq` 与终态同事务推进；
- `event_id` 不允许跨 seq 重新绑定。

---

## 12. Producer and Key Lifecycle

### 12.1 Key 状态

| 状态 | 新事件 | 既有 inflight 查询 | 终态操作 | 历史只读 |
|---|---|---|---|---|
| `active` | ✅ | ✅ | ✅ | ✅ |
| `retired` | ❌ | ✅ | ❌（需新 key + grant） | ✅ |
| `revoked` | ❌ | ❌（治理） | ❌（治理） | ❌（治理） |
| `unverified` | ❌ | ❌ | ❌ | ❌（恢复期） |

### 12.2 规则

- `producer_id` 与 key 解耦；轮换保留 producer_id/seq；
- 新 key 注册不自动获得旧 inflight 接管权限；
- 终态操作需要 active key 或 recovery grant；
- 已泄露 key 不得恢复写权；
- key 丢失/Producer 永久丢失走治理 VOID；
- 同 UID 私钥保护依赖平台/C2-F。

---

## 13. Recovery Grant Protocol

### 13.1 模型

**会话式 Grant**：

- 绑定 registry/producer/seq/event_id/body_sha256/beneficiary key；
- `query` 是严格只读的协议状态查询；不消费、不改 Grant 状态/版本、不写事件终态、不推进 seq；
- `complete|void` 终态操作恰好消费一次；
- 终态提交后 `CONSUMED`；
- 过期/撤销后不可 terminal；
- 已消费后读取既有终态。

### 13.2 数据模型

```text
recovery_grant {
  grant_id, issuer, issuer_key_id, beneficiary_key_id,
  registry_id, producer_id, producer_seq,
  event_id, body_sha256,
  allowed_terminal: complete|void,
  status: ISSUED|ACTIVE|CONSUMED|EXPIRED|REVOKED,
  version, issued_at, not_before, expires_at,
  registry_term, body_encoding_version, activation_id,
  terminal_kind, terminal_record_seq, consumed_at, revoked_at,
  revoke_reason, approval_id, evidence_hash, signature
}
```

`query_count`/`max_queries` 不再属于 Grant 权威状态：查询限流由独立 rate limiter 负责；查询次数仅作为非权威遥测，写入失败不影响查询结果。

### 13.3 状态机

```text
ISSUED --activate--> ACTIVE
ACTIVE --query--> ACTIVE
ACTIVE --complete--> CONSUMED(ACCEPTED)
ACTIVE --void--> CONSUMED(VOID)
 ACTIVE --expire (T1/T2 only)--> EXPIRED
ACTIVE --revoke--> REVOKED
CONSUMED/EXPIRED/REVOKED --terminal--> reject (except existing)
```

**签发/激活**：

- 签发主体：`producer_recovery_authority`（组织角色 PENDING_HUMAN_DECISION）；
- 签发者用授权 key 签名 Grant；Grant 初始 `ISSUED`，不可使用；
- 激活主体：Registry/独立 Activator；必须验证 issuer 权限、approval、scope、版本、签名；
- 受益人不能自行激活；
- issuer key 被撤销/过期时，未激活 Grant 不可激活；已激活 Grant 标 `REVOKED`（不采用 SUSPENDED）；
- 激活与审计同事务。

**Issuer 失效的权威检查**：

- 不采用 `SUSPENDED` 状态；统一使用 `REVOKED` + `revoke_reason=ISSUER_REVOKED`；
- `atomic_admit` 必须直接检查当前 issuer 的 active/version；不能只依赖 Grant.status；
- issuer 撤销事务递增 issuer version；Grant 可异步/批量标 REVOKED，但未标记前 admission 已拒绝；
- issuer 失效后的 Grant 不得恢复；恢复需重新签发新 Grant。

### 13.4 并发

| 场景 | 结果 |
|---|---|
| 同 Grant 并发 complete | 一胜；另一个 `GRANT_CONSUMED` |
| complete vs void | 一终态；另一个冲突 |
| query 后 complete | 成功 |
| 超时重试 | 已终态幂等 |
| 事务失败 | Grant 未消费 |
| 到期/撤销 vs terminal | 同一写事务序列；按 COMMIT 顺序确定顺序 |
| query 与 revoke/expire | query 只读；不改变状态 |

---

## 14. Atomic Admission Contract

### 14.1 输入

```text
atomic_admit({
  op, registry_id, restore_epoch, registry_mode_version,
  protocol_version, body_encoding_version,
  producer_id, producer_version, producer_seq, expected_last_seq,
  key_id, key_version, producer_epoch, lease_id?,
  event_id, body_sha256, terminal,
  grant_id?, grant_version?, grant_scope_hash?, allowed_terminal?,
  approval_id?, approval_version?, actor?, reason_hash?, evidence_hash?,
  logical_operation_id, request_nonce, attempt_id?
})
```

### 14.2 事务内复核

- Registry mode/gate；
- restore_epoch；
- protocol_version/body_encoding_version；
- Producer status/version；
- producer_epoch/lease；
- key status/version；
- event_key；
- event_id 唯一索引；
- expected_last_seq；
- Grant status/version/scope/expiry/revoked/consumed；
- issuer status/version（若为 recovery）；
- approval；
- logical_operation_id 与 intent 的绑定；
- 终态；
- fault_id（仅 ACCEPTED）/terminal_record_seq；
- audit。

### 14.3 输出

```text
{ outcome: ACCEPTED|VOID|IDEMPOTENT|REJECTED|STATE_CHANGED|CONFLICT,
  fault_id?, terminal_record_seq?, audit_record_id?, new_last_seq?,
  rejection_code?, state_version? }
```

### 14.4 线性化点

- 事务 COMMIT 是唯一线性化点；
- 提交前无终态、无 Grant 消费；
- 提交后终态/索引/seq/Grant/审计同时可见；
- 响应丢失通过 event_key 幂等读取。

---

## 15. Idempotent Result Read

### 15.1 新写入授权 vs 已终态读取

| 类型 | 检查 |
|---|---|
| 新写入 | 当前 Registry/Producer/epoch/key/Grant/审批全部有效 |
| 已终态读取 | 精确 event_key + 不可变身份；只读；不写；不消费 Grant；不推进 seq |

### 15.2 规则

- 已 ACCEPTED 后 key revoke：普通读取拒绝；新 active key + recovery grant 可读；治理可读；
- 已 VOID 后 Producer 停用：同上；
- Grant 已消费重试：返回既有终态；
- 同 event_key 不同 event_id：冲突，不读；
- 同 event_key/event_id 不同 body：冲突，不读；
- 不同 producer 读：拒绝；不得泄露其他 producer 信息。

### 15.3 信息泄露边界

- 只返回该 producer 的精确事件；
- 不提供搜索/列表；
- 不在错误中泄露其他 producer 的 fault_id/body；
- 读取需要签名；revoked key 仅治理。

### 15.4 协议状态查询与审计

**严格只读**：

- Event/terminal 查询不改变 terminal、`last_terminal_seq`、Grant status/version；
- 不消费 Grant；
- 不写业务记录；
- Grant 表不保存 query_count；查询次数仅非权威遥测。

**审计分层**：

| 类型 | 写入 | 失败是否影响查询 |
|---|---|---|
| 安全审计（访问终态/敏感结果） | 追加到审计存储 | **是**：失败返回 `AUDIT_UNAVAILABLE`，不返回数据 |
| 查询限流 | 独立 rate limiter/窗口计数 | 失败返回 `RATE_LIMITED`，不改 Grant |
| 非权威遥测（延迟/次数） | best-effort | **否**：忽略 |

**要求**：

- 安全审计不可与协议状态事务混为一体，也不得反向修改 Grant/terminal；
- 审计失败不得导致“查询成功但无记录”的静默路径；
- 安全审计不可用时拒绝返回敏感数据；治理审计使用独立存储，若独立存储也不可用则拒绝；
- 查询永不自动 submit。

---

## 16. Revocation and Expiry Linearization

### 16.1 撤销操作

- key revoke；
- Producer disable；
- Grant revoke；
- Registry recovery gate；
- restore_epoch 提升。

这些操作必须：

- 在写事务中更新权威状态/版本；
- 与 `atomic_admit` 竞争同一写锁；
- 递增 version；
- 不能只改附属表而不改权威版本；
- 不能依赖客户端时间或预检查。

### 16.2 竞争

| 竞争 | 结果 |
|---|---|
| key revoke vs submit | 按串行写事务的 COMMIT 顺序：revoke 先提交则拒绝；submit 先提交则终态有效 |
| Producer disable vs submit | 同上 |
| Grant revoke vs terminal | 同上 |
| issuer revoke vs terminal | 同上；admission 直接检查 issuer active/version |
| restore_epoch vs write | restore 先提交则拒绝 |
| recovery gate vs write | gate 先提交则拒绝 |

### 16.3 Grant 过期

**`registry_clock` 是候选机制，不是已实现保证。** 本 ADR 不选择未经验证的 SQLite 时间方案。

| 时间基准 | 语义 | 状态 |
|---|---|---|
| T1 外部可信时间源 | 跨重启/恢复可验证 | 未部署；PENDING_HUMAN_DECISION |
| T2 持久化逻辑时钟 + 外部恢复锚 | 需证明跨重启/恢复不倒退 | 待 B-1 验证 |
| T3 无时间过期：`registry_term`/显式撤销 | 不依赖墙钟；Grant 在 term 结束/撤销时失效 | 可作为 fail-closed 回退 |

**规则**：

- 普通进程单调时钟**不能**直接当作跨重启/数据库恢复的持久时间基准；
- 无法证明时间状态（重启、恢复、时钟回拨）→ `TIME_UNVERIFIED`，禁止依赖 `expires_at` 的新写入；
- 每次 Registry 启动/恢复递增 `registry_term`；旧 term 的 Grant/lease 一律失效，已过期 Grant 不得因恢复复活；
- `restore_epoch` 提升同时废止所有旧 Grant；Grant ID 永不复用；
- **T1/T2**：`expires_at` 适用；`decision_time >= expires_at` → 拒绝；`EXPIRED` 可作为持久化状态，但原子 admission 必须重新计算过期谓词，不能只信 status；
- **T3**：`expires_at` 仅 advisory，不产生时间 `EXPIRED`；Grant 只通过 `CONSUMED`、`REVOKED`、`registry_term` 失效；
- `EXPIRED` 持久化失败不得导致接受：admission 以谓词为准；失败 → `GRANT_STATE_UNAVAILABLE`，fail-closed；
- 到期与 terminal/撤销/issuer 失效：同一写事务序列；按 COMMIT 顺序；已提交 terminal 不被后续过期/撤销反写；
- Grant 有效性以事务内 `decision_time` 为**授权判定点**；COMMIT 仍是终态/消费的线性化点；
- 判定后、COMMIT 前跨过 `expires_at` 不追溯失效；但若无法证明判定时间，则不得使用 `expires_at` 授权；
- 撤销/终态竞争按 COMMIT 顺序，不使用“先到者”这种模糊表述；
- 时钟回拨/不可信 → `CLOCK_REGRESSION`/`TIME_UNVERIFIED`，fail-closed。

### 16.4 SQLite

- `BEGIN IMMEDIATE`/单写者/WAL 是**候选实现**，未验证；
- SQLite 无 `SELECT FOR UPDATE`，不得机械套用其他数据库行锁语义；
- B-1 必须验证：写事务串行化、`version` CAS、唯一约束、`busy_timeout`、事务内时间采样；
- 读事务不得升级为写；
- 在 B-1 验证前，不得声称上述保证已实现。

---

## 17. VOID Policy

### 17.1 权限

- `submit` 与 `void` 是不同权限；
- 签名覆盖 operation；
- 普通 Producer 是否可 burn：`PENDING_HUMAN_DECISION`；
- 推荐默认不授予普通 Producer VOID；
- 正常 VOID 必须有独立权限；
- 治理 VOID 需 authority/approval/actor/reason/evidence/audit。

### 17.2 可验证性

- Registry 不需要证明本地 inflight；
- 正常 VOID 是 next seq 的主动放弃（burn）；
- `inflight_digest` 不是 Registry 已验证本地状态的证据；
- ACCEPTED/VOID 同一原子终态竞争；
- 终态不可撤销。

### 17.3 审计

- reason_code/reason_hash；
- actor/authorization；
- approval_id/evidence_hash（治理）；
- audit 与 VOID 同事务。

---

## 18. Registry Recovery and restore_epoch

- `restore_epoch` 与 key 状态分离；
- 提升 restore_epoch 默认废止旧 producer_epoch/lease/grant；
- 每次重启/恢复递增 `registry_term`；旧 term Grant/lease 失效，已过期 Grant 不得复活；
- 旧 Grant ID 永不复用；恢复后只能签发新 Grant；
- 不自动撤销所有 key；
- key 状态无法证明 → `UNVERIFIED`，禁止写；
- DB + restore_epoch 一致回滚：无外部锚不可检测；
- 外部锚方案：PENDING_HUMAN_DECISION；
- recovery gate 期间禁止写；
- 只允许治理只读；
- ledger 缺失/索引不一致 → fail-closed。

---

## 19. Audit and Evidence

- audit 与终态同事务；
- 记录 event_key/identity/terminal/`terminal_record_seq`/`fault_id`/`audit_record_id`/actor/approval；
- Grant 签发/激活/查询/终态/消费/过期/撤销均有审计；
- 撤销操作与版本更新同事务；
- 审计 append-only；
- 不允许事后补写终态审计。

---

## 20. Failure Semantics

| 失败 | 行为 |
|---|---|
| 事务提交前崩溃 | 回滚；无终态、无 Grant 消费 |
| 提交后响应丢失 | 重试读取既有终态 |
| Grant 消费失败 | 回滚；Grant 仍 ACTIVE |
| 唯一约束冲突 | abort；不覆盖 |
| 版本冲突 | `STATE_CHANGED`；重新读取 |
| DB busy | `RETRYABLE_BUSY`；有限退避 |
| 审计失败 | 整体回滚 |
| ledger/index 不一致 | fail-closed |
| Grant/issuer 状态不可验证 | `GRANT_STATE_UNAVAILABLE`；fail-closed |

---

## 21. Database Constraints

- `event_ledger` PK `(registry_id,producer_id,producer_seq)`；
- UNIQUE `(registry_id,producer_id,event_id)`；
- terminal CHECK；
- `producer.last_terminal_seq` 条件更新；
- `recovery_grant` PK/UNIQUE；
- grant `status IN (ISSUED,ACTIVE,CONSUMED,EXPIRED,REVOKED)` + `version`；无 SUSPENDED；
- `grant_op_ledger` PK `(registry_id,producer_id,operation_type,logical_operation_id)`；UNIQUE；`outcome` 枚举；
- `logical_operation_registry` PK/UNIQUE `(registry_id,producer_id,logical_operation_id)`；`operation_type` 绑定不可变；`result_ref` 永久；
- `logical_operation_registry`：BEFORE UPDATE OF operation_type/logical_intent_hash/result_ref 触发器 ABORT；BEFORE DELETE ABORT；受限写入接口（待 B-1 验证）；
- `operation_result`：PK `result_ref`；UNIQUE `logical_op_key`；UNIQUE `(logical_op_key, result_ref)`；payload/result_ref 不可覆盖/删除；仅 INSERT；禁止 INSERT OR REPLACE（待 B-1 验证）；
- 复合外键（防交叉引用，见 §38.8）：`logical_operation_registry(logical_op_key, operation_result_ref) REFERENCES operation_result(logical_op_key, result_ref)` 与 `operation_result(logical_op_key, result_ref) REFERENCES logical_operation_registry(logical_op_key, operation_result_ref)`，均 NOT NULL + DEFERRABLE INITIALLY DEFERRED；`registry.operation_result_ref` UNIQUE；`PRAGMA foreign_keys=ON`；DEFERRABLE 与复合父键行为待 B-1 实测；
- `terminal_record_seq` 唯一（ACCEPTED/VOID）；
- `fault_id` 唯一（仅 ACCEPTED；VOID 为 NULL）；
- `audit_record_id` 唯一且不复用；
- audit append-only；
- SQLite `BEGIN IMMEDIATE`/WAL 为候选实现，待 B-1 验证。

---

## 22. Concurrency and Crash Semantics

- 写事务串行化；
- 所有授权状态在事务内复核；
- 版本 CAS；
- 唯一约束；
- 线性化点=COMMIT；
- 状态变化返回确定结果；
- 查询只读，不自动 submit；
- 旧 epoch 只读需 gate/registry/producer/key 检查。

---

## 23. Security Invariants

1. 每 seq 最多一个终态；
2. Grant 最多一个终态消费；
3. 同 event_key 不可绑定不同 event_id/body；
4. 同 producer event_id 不可跨 seq；
5. 终态与 audit 同事务；
6. 撤销与终态同一权威状态竞争；
7. 预检查不授权；
8. 查询不写；
9. revoked key 无新写；
10. restore_epoch 不自动信任 key。

---

## 24. Testable Acceptance Criteria

- 同 identity 幂等；
- 同 seq 异 event_id/body 冲突；
- 同 producer event_id 跨 seq 拒绝；
- 不同 seq+event_id 同 body 两条记录；
- 每 seq 一终态；
- Grant query 不消费；
- Grant query 严格只读；安全审计失败不返回数据，遥测失败不影响；
- Grant terminal 一次；
- Grant 消费/终态同事务；
- Grant 签发/激活/issuer 撤销语义；
- issuer active/version 直接检查；
- logical_operation_id 跨 attempt 稳定；attempt_id 不改变逻辑身份；
- 同 nonce 跨 logical op `REPLAY_DETECTED`；同 logical op 换 attempt 允许；
- 同 logical op 改 event/body/terminal `LOGICAL_OP_INTEGRITY_CONFLICT`；
- 同 logical op 改 operation_type `LOGICAL_OP_TYPE_CONFLICT`；
- 各操作 logical_intent_hash 按 §39 计算；attempt/nonce 不影响 intent；
- Grant 生命周期操作使用 grant_op_ledger 幂等结果；不依赖 event_key；
- `logical_operation_registry` 唯一性约束；同身份不同 operation_type 拒绝；
- Grant 生命周期操作保存不可变 `operation_result_ref`；历史结果不随当前状态改变；
- nonce 清理不清理 logical 身份与结果；四种生命周期分离；
- 字段命名统一 `grant_scope_hash`/`body_encoding_version`；
- 所有权威写操作接入 `logical_operation_registry`；operation_type/intent_hash/结果引用数据库层不可变；
- 所有权威写操作有统一 `operation_result` 与恢复语义；grant_op_ledger 引用统一结果；
- grant_activate 通过 `grant_scope_hash` 绑定 scope（非禁止字段）；
- 响应丢失幂等；
- key revoke/Producer disable/restore/gate 竞争确定；
- 过期/撤销线性化；
- 无可信时间基准时 `TIME_UNVERIFIED`，不得用 `expires_at` 授权；
- 恢复/重启递增 `registry_term`，旧 Grant 不复活；
- CEB-1 规范化/重算/版本拒绝；
- `terminal_record_seq`/`fault_id`/`audit_record_id` 区分；
- 正常/治理 VOID 权限；
- 审计同事务；
- SQLite 事务符合契约。

---

## 25. Residual Risks

- 完全克隆同 seq/body 不可绝对检测；
- DB+restore_epoch 一致回滚无外部锚不可检测；
- 同 UID 私钥保护依赖 C2-F；
- §46 时序侧信道（身份查找先于授权复核的可观察时间差）：仅记录缓解候选，未授权实现，仍为残余风险（§46.6）；
- FD 逃逸依赖 B-1/OS；
- 未持久化事件不可恢复；
- Registry 数据丢失永久幂等不可证明；
- 跨 Registry 双写无全局唯一；
- 治理角色/审批未定义；
- `registry_clock` 未验证；无可信时间基准时无法按时间过期；
- 安全审计存储不可用时查询 fail-closed，影响可用性；
- CEB-1 版本升级需迁移与历史兼容；
- SQLite 单写者/事务/时间语义未验证。

---

## 26. Dependencies and Open Decisions

| 项 | 状态 |
|---|---|
| B-1 atomic_admit/fencing | BLOCKING |
| C2-F | NOT APPROVED |
| restore_epoch 外部锚 | PENDING_HUMAN_DECISION |
| Recovery Authority | PENDING_HUMAN_DECISION |
| 普通 Producer burn | PENDING_HUMAN_DECISION |
| VOID 独立权限 | PENDING_HUMAN_DECISION |
| SQLite 事务验证 | 待 B-1 |
| 治理审批模型 | PENDING_HUMAN_DECISION |
| registry_clock/时间基准 | PENDING_HUMAN_DECISION + B-1 验证 |
| CEB-1/规范化版本 | 技术候选；迁移待批准 |
| 安全审计存储/可用性 | 待 B-1/运维验证 |

---

## 27. Alternatives Considered

| 方案 | 结论 |
|---|---|
| A 幂等优先 | 不能区分独立同内容；仅适用接受静默合并 |
| B 歧义拒绝 | 可用性差；换 ID 仍可重复 |
| C 原始身份源 | attempt/克隆/回滚不完整 |
| PES v3 | 采用为候选 |
| 外部可信实例锚 | 可增强克隆/回滚，但引入新单点；未采用 |

---

## 28. Consequences

- 需要 Producer/Registry 较大改造；
- 需要 B-1 原子 admission/fencing；
- 需要治理角色/外部锚；
- 严格 seq 降低可用性；
- VOID 权限需产品决策；
- 换取可审计、可验证的幂等边界。

---

## 29. Human Decision Register

| 决策 | 当前状态 |
|---|---|
| 是否允许普通 Producer 自主 VOID burn | PENDING_HUMAN_DECISION |
| VOID 是否必须使用独立 Grant/权限 | PENDING_HUMAN_DECISION |
| Recovery Authority 角色和审批边界 | PENDING_HUMAN_DECISION |
| restore_epoch 外部锚方案 | PENDING_HUMAN_DECISION |
| registry_clock/时间基准方案 | PENDING_HUMAN_DECISION |
| B-1 atomic_admit 实现与验收授权 | NOT GRANTED |
| C2-F 威胁模型与批准 | NOT APPROVED |
| ADR 接受 | NOT ACCEPTED |
| PoC-1B 执行 | NOT AUTHORIZED |

---

## 30. Implementation Gate

- ADR Draft: **CREATED**；
- ADR Acceptance: **NOT ACCEPTED**；
- Implementation Authorization: **NOT GRANTED**；
- B-1: **BLOCKING**；
- B-2: **BLOCKING**；
- C2-F: **NOT APPROVED**；
- PoC-1B: **NOT AUTHORIZED**。

---

## 31. Signature Payload and Replay Protection

### 31.1 签名覆盖字段

所有写操作签名覆盖：

```text
{
  protocol_version, body_encoding_version,
  registry_id, restore_epoch,
  producer_id, producer_seq, event_id, body_sha256,
  operation, terminal,
  key_id, producer_epoch,
  logical_operation_id,
  grant_id?, grant_scope_hash?, approval_id?,
  request_nonce, attempt_id?, issued_at
}
```

- `operation` 必签，不能由传输层推断；
- `terminal` 必签（ACCEPTED/VOID）；
- `grant_scope_hash` 覆盖 Grant 的 registry/producer/seq/event_id/body/beneficiary/actions；
- `approval_id` 必签（治理操作）；
- `protocol_version`/`body_encoding_version` 必签；
- `logical_operation_id` 必签，是逻辑操作身份；
- `attempt_id` 可签，但只用于追踪，不参与逻辑相等性/防重放绑定；
- 域分离前缀：`MAIsland/B2/PESv3/<operation>`；不同 operation 的签名不可互用。

§31 仅规定通用密码学规则；**每种操作的完整签名消息以 §35 为权威定义**；`logical_intent_hash` 按 §39 定义。其他章节不得重复定义冲突载荷。

### 31.2 防重放

- `request_nonce` 128-bit 随机；
- 唯一性范围：`(registry_id, producer_id, key_id, request_nonce)`；
- Registry replay 表记录 `first_seen_at`、`logical_operation_id`、`intent_hash`；
- TTL ≥ 最大重试窗口 + 允许时钟偏差；过期条目可清理；
- 同 nonce + 不同 `logical_operation_id` → `REPLAY_DETECTED`；
- 同 nonce + 同 `logical_operation_id` + 不同 `attempt_id` → **允许**（传输重试），不判 replay；
- 同 nonce + 同 `logical_operation_id` + 不同 `intent_hash` → `LOGICAL_OP_INTEGRITY_CONFLICT`；
- 同 nonce + 同 logical/intent → 幂等/允许；
- nonce 过期后重放不能产生第二个业务效果：写路径仍由 `event_key + terminal + seq` 约束；查询只读；
- `attempt_id` 不参与去重/逻辑相等性比较。

### 31.3 nonce 生命周期与永久幂等身份分离

| 对象 | 生命周期 | 清理 |
|---|---|---|
| nonce 记录 | 防重放传输机制 | TTL ≥ 最大重试窗口 + 时钟偏差后可安全清理 |
| `logical_operation_registry` 身份登记 | **永久** | 不得随 nonce 清理 |
| 已提交操作结果 + `operation_result_ref` | **永久** | 不得随 nonce 清理 |
| attempt_id | 单次尝试 | 遥测/TTL，无业务语义 |

规则：

- nonce 过期/删除不得使已成功的逻辑操作变成可重新执行的新操作；
- nonce 过期后旧 `logical_operation_id` 的重试仍由 `logical_operation_registry` 处理；
- 同 nonce、不同 logical_operation_id 继续执行既有 replay 检测；
- Grant 生命周期操作不依赖 `event_key`/ACCEPTED/VOID 实现幂等。

---

## 32. Canonical Body Encoding

### 32.1 版本

**CEB-1**：

- 输入是完整业务 payload（JSON object）；
- 使用 RFC 8785 JCS 规范化；
- UTF-8，无 BOM；
- 不执行 Unicode 规范化（NFC/NFD 不改变字节；由业务定义字符串相等）；
- 拒绝孤立 surrogate、NaN、Infinity、重复 key；
- 对象 key 按 JCS 排序；数组保持顺序；`null` 保持 `null`；
- 数字按 JCS 规则；
- 不允许尾随字节/多个 JSON 值。

### 32.2 摘要

```text
body_sha256 = SHA-256(CEB-1(payload))
```

- 客户端提交原始 payload，不提交“仅 hash”；
- Registry 重新 canonicalize + hash；
- 不一致 → `BODY_HASH_MISMATCH`；
- 客户端提交的 hash 不是权威证明。

### 32.3 升级

- `body_encoding_version` 必签；
- Registry 支持当前版本与前一版本；
- 新版本不得静默改变语义；
- 版本切换需 ADR/迁移；历史记录保留原版本；
- 不支持版本 → `UNSUPPORTED_ENCODING`。

---

## 33. Terminal and Audit Record Identity

| 身份 | 适用终态 | 作用域 | 说明 |
|---|---|---|---|
| `terminal_record_seq` | ACCEPTED/VOID | Registry 内唯一、永久 | 终态账本记录定位符 |
| `fault_id` | 仅 ACCEPTED | Registry 内唯一 | 业务故障记录身份；VOID 不分配 |
| `audit_record_id` | 所有操作 | Registry 内唯一 | 审计记录；不得复用 terminal/fault |
| `record_seq` | 兼容别名 | — | 仅等价于 ACCEPTED 的 `terminal_record_seq`；新代码禁用 |

- VOID 无业务记录，但必须有 `terminal_record_seq`、event_key、不可变身份、reason/actor/evidence 和审计；
- ACCEPTED 同时有 `fault_id` 与 `terminal_record_seq`；
- ID 不跨 Registry 重用；
- 迁移/恢复时保留原 ID 映射；无法映射 → 人工。

---

## 34. Logical Operation Identity and Retry

### 34.1 两种身份

| 身份 | 字段 | 生成时点 | 作用域 | 生命周期 | 参与逻辑相等性 |
|---|---|---|---|---|---|
| Logical Operation Identity | `logical_operation_id` | 客户端首次发起逻辑操作时 | `(registry_id,producer_id,logical_operation_id)` 全局唯一 | 从发起到终态/审计保留 | **是** |
| Transport Attempt Identity | `attempt_id` | 每次传输尝试 | 单次尝试 | 单次请求 | **否** |

`logical_operation_id` 推荐 UUIDv7/ULID；同一逻辑操作的所有重试必须复用。
`attempt_id` 每次重试重新生成；只用于追踪/诊断/遥测。

**权威唯一性**：`logical_operation_registry` 以 `(registry_id, producer_id, logical_operation_id)` 为全局唯一键；同一身份只能绑定一种 `operation_type` 与一个 `logical_intent_hash`；首个权威操作的身份登记与该操作结果在同一原子事务完成（见 §38.4）。

### 34.2 逻辑请求相等性

```text
logical_intent_hash = SHA-256(JCS(logical_intent_message[operation_type]))
```

- `logical_intent_message[operation_type]` 的每种操作定义见 §39；
- `attempt_id`、`request_nonce`、`issued_at` **不**进入 `logical_intent_hash`；
- `request_nonce` 只用于传输重放防护；
- `attempt_id` 不改变逻辑操作身份；
- 同一 logical op 的签名消息可因 attempt_id/nonce 变化而不同，但 `logical_intent_hash` 不变。

### 34.3 Registry 识别重试

统一全局判定顺序见 §46；本小节只保留逻辑操作身份冲突语义：

- 同 logical_operation_id + 同 operation_type + 同 intent → 恢复原结果；
- 同 logical_operation_id + 不同 operation_type → `LOGICAL_OP_TYPE_CONFLICT`（优先于 event_key 终态返回）；
- 同 logical_operation_id + 同 operation_type + 不同 intent → `LOGICAL_OP_INTEGRITY_CONFLICT`；
- 不同 logical_operation_id + 同 event_key + 同终态内容 → 按事件唯一性处理（既有终态/`LOGICAL_OP_MISMATCH` 审计），不得误认为同一逻辑操作；
- 不同 logical_operation_id + 同 event_key + 不同终态内容 → 事件唯一性冲突。

### 34.4 失败语义表

| 场景 | 结果 |
|---|---|
| 首次请求未到达 Registry | 无记录；同一 logical op 可重试 |
| 到达但事务未提交 | 回滚；同 logical op 可重试 |
| 提交成功但响应丢失 | 同 event_key 查询 → `IDEMPOTENT` |
| 同 logical op 换 attempt_id 重试 | 允许；不判 replay |
| 同 nonce 同 logical op 换 attempt_id | 允许；replay 绑定 logical op+intent |
| 同 nonce 不同 logical op | `REPLAY_DETECTED` |
| 同 logical op 篡改 event_id/body/terminal | `LOGICAL_OP_INTEGRITY_CONFLICT` |

**安全不变量**：同一 logical op 最多一个权威终态；attempt 次数不影响该不变量。

---

## 35. Operation-Specific Signature Messages

### 35.1 通用绑定原则

每类操作使用独立域前缀 `MAIsland/B2/PESv3/<operation>`；不得复用 submit 载荷。

| 数据类别 | 示例 | 处理 |
|---|---|---|
| Authenticated request intent | registry/producer/seq/event/body/terminal/grant scope/approval/nonce/logical op | 进入签名消息 |
| Registry authoritative state | mode/restore_epoch/producer status/lease/key status/Grant status/issuer status | 事务内读取/复验，**不**由客户端声明授权 |
| Transaction CAS/version | expected_last_seq、key_version、grant_version、approval_version、mode_version | 事务内比较；变化 → `STATE_CHANGED` |

`expected_last_seq` 是**客户端签名的条件意图**，用于 CAS；`registry_mode_version`、`producer_version`、`key_version`、`grant_version`、`approval_version`、`lease_id` 是 Registry 权威状态，不由客户端签名授权，事务内读取/比较。

### 35.2 操作消息

| 操作 | 必签 intent 字段 | 额外授权上下文 |
|---|---|---|
| `submit` | op, registry_id, restore_epoch, producer_id, seq, event_id, body_sha256, terminal, key_id, producer_epoch, logical_operation_id, nonce, protocol/encoding version | `expected_last_seq` |
| `producer_void` | op, registry_id, restore_epoch, producer_id, seq, event_id, body_sha256, terminal=VOID, key_id, producer_epoch, logical_operation_id, nonce, protocol/encoding version | `expected_last_seq`；独立 VOID 权限 |
| `recovery_complete` | op, registry_id, producer_id, seq, event_id, body_sha256, terminal, grant_id, grant_scope_hash, beneficiary_key_id, logical_operation_id, nonce | grant_version、approval |
| `grant_issue` | op=grant_issue, registry_id, producer_id, grant_id, issuer, issuer_key_id, beneficiary_key_id, grant_scope_hash, allowed_terminal, expires_at/term, approval_id, logical_operation_id, nonce | issuer 权限/approval |
| `grant_activate` | op=grant_activate, registry_id, producer_id, grant_id, grant_version, activation_id, activator_id, approval_id, logical_operation_id, nonce, protocol_version, body_encoding_version, grant_scope_hash, beneficiary_key_id | activator 权限 |
| `grant_revoke` | op=grant_revoke, registry_id, producer_id, grant_id, grant_version, reason_hash, actor, approval_id, logical_operation_id, nonce | issuer/治理权限 |
| `governance_void` | op=governance_void, registry_id, producer_id, seq, event_id?, body_sha256?, approval_id, actor, reason_hash, evidence_hash, logical_operation_id, nonce | 治理审批 |
| `query` | op=query, registry_id, restore_epoch, producer_id, seq, event_id, key_id, nonce, protocol/encoding version | 读取权限 |
| `lease` | op=lease, registry_id, restore_epoch, producer_id, key_id, known_epoch, last_terminal_seq, logical_operation_id, nonce | 服务器权威 epoch |
| `rotate_key` / `revoke_key` | op, registry_id, restore_epoch, producer_id, key_id/old/new, approval_id, actor, reason_hash, logical_operation_id, nonce | 治理/旧 key 签名 |

> 上表为摘要；§35.5/§35.6 是完整权威定义。

### 35.5 字段性质分类

| 字段 | 类别 | 说明 |
|---|---|---|
| `registry_id` | SIGNED_INTENT | 命名空间 |
| `producer_id` | SIGNED_INTENT | 主体 |
| `producer_seq` | SIGNED_INTENT | 序号 |
| `event_id` | SIGNED_INTENT | 事件标识 |
| `body_sha256` | SIGNED_INTENT | Registry 按 CEB-1 重算 |
| `operation`/`terminal` | SIGNED_INTENT | 操作与终态 |
| `key_id` | SIGNED_INTENT（签名者标识） | 参与验签；**不进入 logical_intent_hash** |
| `producer_epoch` | SIGNED_INTENT（客户端声明） | 事务内与权威 epoch 复核 |
| `restore_epoch` | SIGNED_INTENT（客户端声明） | 事务内与权威值复核 |
| `grant_id` | SIGNED_INTENT | Grant 对象 |
| `grant_scope_hash` | AUTHENTICATED_OBJECT_REFERENCE | Registry 从 Grant 行重算 |
| `approval_id` | SIGNED_INTENT | 审批对象由 Registry 验证 scope/status/version |
| `protocol_version` | SIGNED_INTENT | 版本 |
| `body_encoding_version` | SIGNED_INTENT | 版本 |
| `expected_last_seq` | TRANSACTION_CAS_INPUT（已签名条件意图） | 与权威 last 比较 |
| `registry_mode_version` | REGISTRY_AUTHORITATIVE_STATE | 不签名；事务读取 |
| `producer_version` | REGISTRY_AUTHORITATIVE_STATE | 不签名；CAS |
| `key_version` | REGISTRY_AUTHORITATIVE_STATE | 不签名；CAS |
| `grant_version` | REGISTRY_AUTHORITATIVE_STATE | 不签名；CAS |
| `approval_version` | REGISTRY_AUTHORITATIVE_STATE | 不签名；CAS |
| `lease_id` | REGISTRY_AUTHORITATIVE_STATE | 不签名；事务读取 |
| `actor` | SIGNED_INTENT（治理） | 操作主体 |
| `reason_hash` | SIGNED_INTENT | 撤销/治理原因 |
| `evidence_hash` | SIGNED_INTENT | 外部证据摘要+指针 |
| `nonce` | TRANSPORT_ONLY（已签名） | 防重放；不进入 intent hash |
| `logical_operation_id` | SIGNED_INTENT | 逻辑操作身份 |
| `attempt_id` | TRANSPORT_ONLY（已签名） | 追踪；不进入 intent hash |
| `issuer`/`activator`/`beneficiary` | SIGNED_INTENT | Grant 生命周期角色 |
| `activation_id` | SIGNED_INTENT | 激活标识 |

### 35.6 各操作完整签名消息

| 操作 | 签名主体/验证密钥 | 域标签 | 必填 | 条件必填 | 禁止 |
|---|---|---|---|---|---|
| `submit` | producer key | `.../submit` | op, registry_id, restore_epoch, producer_id, seq, event_id, body_sha256, terminal=ACCEPTED, key_id, producer_epoch, expected_last_seq, logical_operation_id, nonce, protocol/encoding | — | grant_id/grant_scope/approval/actor/reason/evidence |
| `producer_void` | producer key（需独立 VOID 权限） | `.../producer_void` | op, registry_id, restore_epoch, producer_id, seq, event_id, body_sha256, terminal=VOID, key_id, producer_epoch, expected_last_seq, reason_hash, logical_operation_id, nonce, protocol/encoding | evidence_hash | grant_id/approval |
| `recovery_complete` | beneficiary active key + grant | `.../recovery_complete` | op, registry_id, producer_id, seq, event_id, body_sha256, terminal, grant_id, grant_scope_hash, beneficiary_key_id, logical_operation_id, nonce | approval_id | issuer/activator/actor |
| `recovery_void` | beneficiary active key + grant | `.../recovery_void` | op, registry_id, producer_id, seq, event_id, body_sha256, terminal=VOID, grant_id, grant_scope_hash, beneficiary_key_id, reason_hash, logical_operation_id, nonce | approval_id, evidence_hash | issuer/activator |
| `grant_issue` | issuer key | `.../grant_issue` | op=grant_issue, registry_id, producer_id, grant_id, issuer, issuer_key_id, beneficiary_key_id, grant_scope_hash, allowed_terminal, expires_at/term, approval_id, logical_operation_id, nonce | evidence_hash | key_id(producer)/seq/event_id/body/terminal |
| `grant_activate` | activator key | `.../grant_activate` | op=grant_activate, registry_id, producer_id, grant_id, activation_id, activator_id, approval_id, grant_scope_hash, beneficiary_key_id, logical_operation_id, nonce, protocol_version, body_encoding_version | — | seq/event_id/body/terminal（scope 通过 grant_scope_hash 绑定，非禁止字段） |
| `grant_revoke` | issuer 或治理 key | `.../grant_revoke` | op=grant_revoke, registry_id, producer_id, grant_id, actor, reason_hash, approval_id, logical_operation_id, nonce | evidence_hash | seq/event_id/body/terminal |
| `governance_void` | governance key | `.../governance_void` | op=governance_void, registry_id, producer_id, seq, event_id?, body_sha256?, approval_id, actor, reason_hash, evidence_hash, logical_operation_id, nonce | terminal=VOID | grant_id |
| `query` | producer key | `.../query` | op=query, registry_id, restore_epoch, producer_id, seq, event_id, key_id, nonce, protocol/encoding | — | terminal/body_sha256 |
| `lease` | producer key | `.../lease` | op=lease, registry_id, restore_epoch, producer_id, key_id, known_epoch, last_terminal_seq, logical_operation_id, nonce | — | seq/event_id/terminal |
| `rotate_key`/`revoke_key` | 治理或旧 key | `.../rotate_key` `.../revoke_key` | op, registry_id, restore_epoch, producer_id, key_id(s), approval_id, actor, reason_hash, logical_operation_id, nonce | evidence_hash | seq/event_id/body/terminal/grant_id |

每种操作的事务内权威复核：registry mode/gate、restore_epoch、producer、epoch/lease、key 状态、相关对象（event_key/event_id 或 grant/issuer/activator/approval）状态；CAS：expected_last_seq 或对应对象 version。

### 35.3 间接绑定

- `grant_scope_hash`：Registry 从 Grant 行重算；不一致拒绝；
- `approval_id`：Registry 从审批对象重算 scope/version/status；不一致拒绝；
- `body_sha256`：Registry 从 payload 重算 CEB-1；
- `issuer`/`activator`/`beneficiary`：从 Registry 状态验证，不信任客户端声明。

### 35.4 版本与域分离

- `protocol_version`/`body_encoding_version` 必签；不支持版本拒绝；
- `key_id` + 算法标识参与验签；防止算法混淆；
- 域前缀防止跨 operation 重放；
- Registry 先验签，再在 `atomic_admit` 内复验授权状态；验签成功不等于授权成功。

---

## 36. Terminal Idempotency and Conflict Matrix

| # | 条件 | 结果 |
|---|---|---|
| 1 | 同 event_key/event_id/body/terminal | `IDEMPOTENT` |
| 2 | 同 event_key/event_id/body/不同 terminal | `CONFLICT_TERMINAL`（已 ACCEPTED 收 VOID → `ALREADY_ACCEPTED`；已 VOID 收 ACCEPTED → `SEQ_VOIDED`） |
| 3 | 同 event_key/不同 event_id | `CONFLICT_EVENT_ID` |
| 4 | 同 event_key/同 event_id/不同 body | `CONFLICT_BODY` |
| 5 | 同 logical_operation_id/不同业务载荷 | `LOGICAL_OP_INTEGRITY_CONFLICT` |
| 6 | 已 ACCEPTED 后收到 VOID | `ALREADY_ACCEPTED` |
| 7 | 已 VOID 后收到 ACCEPTED | `SEQ_VOIDED` |
| 8 | 同 event_id 出现在不同 event_key | `AMBIGUOUS_EVENT_ID` |
| 9 | 同 nonce 被不同 logical op 复用 | `REPLAY_DETECTED` |
| 10 | 同 nonce/同 logical op/不同 attempt_id | 允许重试；已终态则 `IDEMPOTENT` |
| 11 | 同 nonce/同 logical op/不同 intent | `LOGICAL_OP_INTEGRITY_CONFLICT` |
| 12 | 不同 logical op/同 event_key 同身份 | `IDEMPOTENT` + `LOGICAL_OP_MISMATCH` 审计 |
| 13 | 不同 logical op/同 event_key 异身份 | `CONFLICT_*` |

**优先级**：先执行 `logical_operation_registry` 身份/类型/intent 判定（§46）；只有身份未登记时，才进入 event_key 终态与对象唯一性判定。event_key 既有终态不得绕过 logical 类型冲突检查。

**Error codes**：

| 错误码 | 含义 |
|---|---|
| `IDEMPOTENT` | 精确不可变身份已有终态 |
| `CONFLICT_TERMINAL` | 已有终态与请求 terminal 冲突 |
| `ALREADY_ACCEPTED` | 已 ACCEPTED，收到 VOID |
| `SEQ_VOIDED` | 已 VOID，收到 ACCEPTED |
| `CONFLICT_EVENT_ID` | 同 event_key 不同 event_id |
| `CONFLICT_BODY` | 同 event_key/event_id 不同 body |
| `AMBIGUOUS_EVENT_ID` | 同 producer event_id 跨 seq |
| `LOGICAL_OP_INTEGRITY_CONFLICT` | 同 logical op 但 intent 改变 |
| `LOGICAL_OP_TYPE_CONFLICT` | 同 logical op 但 operation_type 改变 |
| `LOGICAL_OP_MISMATCH` | 终态身份匹配但 logical op 不同；仅审计 |
| `REPLAY_DETECTED` | nonce 跨 logical op 重用 |
| `STATE_CHANGED` | 权威版本/CAS 变化 |
| `INVALID_SIGNATURE_DOMAIN` | operation 域不符 |
| `GRANT_STATE_UNAVAILABLE` | Grant/issuer 状态不可验证 |
| `GRANT_CONFLICT` | Grant 生命周期并发版本冲突 |

---

## 37. Protocol Verification Matrix

| # | 场景 | 预期 | 章节 |
|---|---|---|---|
| 1 | 首次提交成功，响应丢失，更换 attempt_id 重试 | `IDEMPOTENT`；不 REPLAY | §34.4、§36 |
| 2 | 同 nonce 被另一个 logical_operation_id 复用 | `REPLAY_DETECTED` | §31.2 |
| 3 | 同 logical op 但 event_id 被修改 | `LOGICAL_OP_INTEGRITY_CONFLICT` | §34.2/§36 |
| 4 | 同 logical op 但 body_sha256 被修改 | `LOGICAL_OP_INTEGRITY_CONFLICT` | §34.2/§36 |
| 5 | 同 logical op 但 terminal 从 ACCEPTED 改为 VOID | `LOGICAL_OP_INTEGRITY_CONFLICT`；若已终态则 `ALREADY_ACCEPTED`/`SEQ_VOIDED` | §34.2/§36 |
| 6 | 签名有效但 Registry authoritative version 已变化 | `STATE_CHANGED`；重新读取 | §14.2、§35.1 |
| 7 | Grant 到期与 terminal commit 竞争 | 按 COMMIT 顺序；一终态 | §16.2/§16.3 |
| 8 | issuer 失效与 Grant 使用竞争 | admission 检查 issuer；前者先提交则拒绝 | §13.3、§16.2 |
| 9 | Grant 撤销与 terminal commit 竞争 | 按 COMMIT 顺序；一终态 | §16.2 |
| 10 | 已 ACCEPTED 后收到 VOID | `ALREADY_ACCEPTED` | §36 |
| 11 | 已 VOID 后收到 ACCEPTED | `SEQ_VOIDED` | §36 |
| 12 | Grant 生命周期请求跨操作类型重放 | 域前缀/operation 不符 → `INVALID_SIGNATURE_DOMAIN` | §35.4 |

---

## 38. Grant Lifecycle Operation Result Ledger

Grant issue/activate/revoke 不依赖 `event_key`/ACCEPTED/VOID 终态，必须有自己的权威操作结果记录。

### 38.1 记录模型

```text
grant_op_ledger {
  grant_op_key,          // = (registry_id, producer_id, operation_type, logical_operation_id) UNIQUE（Grant 操作结果账本）
  grant_id,
  logical_intent_hash,
  outcome,               // SUCCEEDED | REJECTED_DETERMINISTIC
  grant_version_after,
  grant_status_after,
  operation_result_ref,  // 不可变结果快照引用（§38.5）
  audit_record_id,
  record_seq,
  created_at
}
```

- `SUCCEEDED` 持久化：同一 logical op 的重试直接返回既有结果，不重复签发/激活/撤销；
- `REJECTED_DETERMINISTIC` 持久化：确定性拒绝（如 scope 不符、issuer 已失效）可稳定返回；
- 事务回滚/结果未知：**不写记录**，重试允许；
- `CONFLICT`/`STATE_CHANGED`：非终态，不写记录；按新版本重试或重新读取。

`grant_op_ledger` 只记录 Grant 生命周期操作结果，**不是**全局 logical_operation_id 唯一性账本；全局唯一性由 `logical_operation_registry` 负责（§38.4）。

### 38.2 原子性

Grant 状态变更 + `grant_op_ledger` 行 + 审批/审计在同一原子事务：

```text
BEGIN
  validate grant/issuer/activator/approval + logical intent
  CAS grant_version / approval_version
  INSERT operation_result(outcome, payload_hash, ...)     -- 先建不可变结果行
  INSERT logical_operation_registry(operation_type, intent_hash, result_ref)  -- 纯 INSERT；无 UPDATE
  apply grant status change
  INSERT grant_op_ledger(outcome=SUCCEEDED, operation_result_ref)
  INSERT audit
COMMIT
```

唯一合法状态转换：

- `logical_operation_registry`：仅原子事务内 **INSERT**；禁止 UPDATE/DELETE/INSERT OR REPLACE（见 §47）；
- `operation_result`：仅 INSERT 后不可变；禁止覆盖/删除 payload/result_ref；
- Grant 状态等业务对象按各自有限状态机转换；
- 任何事务回滚不留下 registry/result 占位行。

插入顺序：`operation_result` 与 `logical_operation_registry` 为 DEFERRABLE 复合外键（§38.8），同一事务内**先插任一表均可**；COMMIT 时数据库统一校验两向 FK。文档中“先 result 后 registry”仅为推荐的实现约定（应用层协议），不是数据库强制顺序；唯一数据库强制点是 COMMIT 时必须双向完整。

外键/插入顺序证明（数据库级完整性）：

- `operation_result.result_ref` 全局 UNIQUE；
- `logical_operation_registry(logical_op_key, operation_result_ref)` 与 `operation_result(logical_op_key, result_ref)` 双向复合 FK（NOT NULL + DEFERRABLE），保证身份行与结果行成对存在（§38.8）；
- 插入顺序：推荐实现顺序为 `INSERT operation_result` → `INSERT logical_operation_registry(..., result_ref)` → 业务状态与专属 ledger；因两个 FK 为 DEFERRABLE，先插 registry 亦可，二者均须同一事务且 COMMIT 时双向完整（数据库强制点）；避免任何跨事务的未提交临时引用；
- 一逻辑操作多结果：`logical_operation_registry` 每身份一行，`result_ref` 列唯一（UNIQUE），阻止绑定第二个结果；
- 孤立结果/孤立身份：单事务原子性；任一 INSERT 失败整体回滚；
- 结果丢失：提交后不可删除（§38.7/§47），响应丢失按 result_ref 恢复。

### 38.3 重试/并发/恢复

| 场景 | 结果 |
|---|---|
| 成功但响应丢失，换 attempt 重试 | `grant_op_key` 命中 → 返回既有 `SUCCEEDED` |
| 同 logical op 换 nonce | 同上 |
| 同 logical op 改 Grant 参数 | `LOGICAL_OP_INTEGRITY_CONFLICT` |
| 不同 logical op 并发修改同一 Grant | grant_version CAS；一胜，另一个 `STATE_CHANGED`/`GRANT_CONFLICT` |
| 同 nonce 不同 logical op | `REPLAY_DETECTED` |
| 事务失败/回滚 | 无记录；重试允许 |
| Registry 重启/恢复 | 持久化记录返回 `SUCCEEDED`；不会重复执行 |
| 结果查询权限 | issuer/activator/beneficiary/治理；审计 |
| 保留期限 | 永久（与去重账本一致） |

**不变量**：同一 Grant 生命周期 logical op 最多一次权威状态变更。

### 38.4 Logical Operation Registry（全局唯一身份账本）

```text
logical_operation_registry {
  logical_op_key,        // 规范编码 registry_id/producer_id/logical_operation_id（§38.8）PK/UNIQUE
  operation_type,        // 一旦登记不可变
  logical_intent_hash,   // 不可变
  subject_ref,           // 主体（producer_id 等）
  object_ref,            // 对象（event_key 或 grant_id 等）
  operation_result_ref,  // 不可变结果快照引用（NOT NULL；复合 FK，见 §38.8）；result_state 经此联结读取，不重复存储
  record_seq, created_at
}
```

规则：

- 唯一作用域 `(registry_id, producer_id, logical_operation_id)`；数据库唯一约束强制执行；
- 同一身份只能绑定一种 `operation_type`；不同 operation_type → `LOGICAL_OP_TYPE_CONFLICT`；
- 同身份同 operation_type 但不同 `logical_intent_hash` → `LOGICAL_OP_INTEGRITY_CONFLICT`；
- 首次权威操作的身份登记与操作结果在同一原子事务；事务外不得预占；
- 事务回滚不留占位记录；提交但响应丢失时按 `operation_result_ref` 联结读取 result 的 `result_state` 并恢复原结果；
- 并发同身份由唯一约束 + 事务保证；崩溃/恢复不产生第二个权威结果；
- 登记永久保留，不随 nonce 清理（§31.3）；
- 尚未提交的临时事务状态不得被当作永久结果。

### 38.5 不可变操作结果快照

```text
operation_result_snapshot {
  result_ref,            // 永久引用（不可变）
  operation_type, logical_operation_id, registry_id, producer_id,
  outcome,               // 原始返回结果
  fault_id?/terminal_record_seq?/grant_status_after?/grant_version_after?,
  response_body_hash,    // 原始响应编码摘要
  body_encoding_version, created_at, integrity_checksum
}
```

- 已提交 Grant 生命周期操作保存**不可变原始结果**；后续 Grant 状态变化不改变历史结果；
- 快照字段、编码、版本与完整性保护固定；`result_ref` 永久有效，不指向会被覆盖的当前 Grant 状态；
- 响应丢失/Registry 恢复后，重试按 `operation_result_ref` 返回原始结果；
- 读取历史结果必须**重新执行当前权限检查**（issuer/activator/beneficiary/治理）；不得泄露已无权读取的信息；
- deterministic rejection 仅对确定性原因持久化；瞬时故障/未知提交状态不得固化为最终拒绝。

### 38.6 统一事务模型（所有权威写操作）

| 操作 | 使用 logical_operation_registry | 结果记录 | 事务内原子绑定 |
|---|---|---|---|
| `submit`/ACCEPTED | 是（首次） | `operation_result`（fault_id/terminal_record_seq） | 身份登记 + event ledger + audit |
| `producer_void` | 是（首次） | `operation_result`（terminal_record_seq） | 同上 + VOID 权限 |
| `governance_void` | 是 | `operation_result` | 身份登记 + 终态 + approval + audit |
| `recovery_complete` | 是 | `operation_result` + grant 状态 | 身份登记 + event ledger + grant 消费 + audit |
| `recovery_void` | 是 | `operation_result` + grant 状态 | 同上 |
| `grant_issue` | 是 | `grant_op_ledger` + `operation_result_ref` | 身份登记 + Grant 创建 + approval + audit |
| `grant_activate` | 是 | `grant_op_ledger` + `operation_result_ref` | 身份登记 + Grant 状态 + audit |
| `grant_revoke` | 是 | `grant_op_ledger` + `operation_result_ref` | 身份登记 + Grant 状态 + audit |
| `lease` | 是（写授权） | `operation_result`（epoch 结果） | 身份登记 + lease 状态 + audit |
| `rotate_key` | 是 | `operation_result` | 身份登记 + key 状态 + audit |
| `revoke_key` | 是 | `operation_result` | 身份登记 + key 状态 + audit |

统一原则：

- 身份登记与第一次权威操作结果原子绑定；事务外不得预占；
- 事务回滚不留下永久身份记录；
- 已提交但响应丢失 → 按 `operation_result_ref` 恢复原始结果；
- 同一 logical_operation_id 不允许产生第二个权威结果；
- 同身份同 intent 不同 attempt → 恢复原结果；
- 同身份不同 operation_type → `LOGICAL_OP_TYPE_CONFLICT`；
- 同身份同 operation_type 不同 intent → `LOGICAL_OP_INTEGRITY_CONFLICT`。

### 38.7 数据库不可变强制（SQLite 设计，待 B-1 验证）

SQLite 不存在内建数据库用户/角色权限系统；触发器可被 `DROP TRIGGER`、`trusted_schema` 设置影响；`sqlite3_set_authorizer` 只是连接级 SQL 授权回调，不是数据库文件安全边界。拥有数据库文件写权限或 schema 控制权的进程不能被触发器假定为受约束。完整机制与安全等级见 §47。

本轮可写入的规范约束：

- PK/UNIQUE `(registry_id, producer_id, logical_operation_id)`；
- 唯一合法状态转换 = 同一事务内对两表的 `INSERT`（两条都必须存在）；**插入顺序任意**——先插 `operation_result` 或先插 `logical_operation_registry` 均可，由 DEFERRABLE 双向复合外键保证最终一致性，COMMIT 是双向引用完整性必须成立的强制检查点；“先插 result 再插 registry”仅为推荐实现顺序（recommendation），不是唯一合法顺序；
- 不可变字段（operation_type/intent_hash/result_ref/payload）由 `BEFORE UPDATE ... RAISE(ABORT)` 触发器保护**仅对受控写入架构有效**；
- `BEFORE DELETE` 触发器 ABORT（同样仅对受控架构有效）；
- 所有连接必须统一初始化（触发器存在性校验、`trusted_schema`、authorizer 回调）；
- 实际 SQLite 行为（触发器/REPLACE/recursive_triggers/authorizer/WAL/多进程/文件权限）**待 B-1 实测验证**，本轮不声称已证明。

### 38.8 operation_result 与 logical_operation_registry 的关联约束（唯一方案：复合外键，防交叉引用）

logical_op_key 规范编码：`logical_op_key = registry_id + "/" + producer_id + "/" + logical_operation_id`。各分量限定字符集 `[A-Za-z0-9_-]`（UUIDv7/ULID/hex），`/` 为分隔符且分量内不含 `/`，因此编码确定性、可逆、无边界碰撞。§21/§38.4/§38.8/§44 统一使用该编码。

完整可执行 DDL（自包含；SQLite 允许 CREATE TABLE 中 FK 前向引用尚未创建的表，约束在写入时执行）：

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE operation_result (
  result_ref            TEXT NOT NULL,
  logical_op_key        TEXT NOT NULL,      -- 规范编码（见上）
  outcome               TEXT NOT NULL,
  result_state          TEXT NOT NULL CHECK (result_state IN ('COMMITTED','REJECTED_DETERMINISTIC')),
  payload               TEXT NOT NULL,
  payload_hash          TEXT NOT NULL,
  body_encoding_version TEXT NOT NULL,
  schema_version        TEXT NOT NULL,
  integrity_checksum    TEXT NOT NULL,
  audit_record_id       TEXT,
  created_at            TEXT NOT NULL,
  PRIMARY KEY (result_ref),
  UNIQUE (logical_op_key),
  UNIQUE (logical_op_key, result_ref),
  CONSTRAINT fk_result_reg FOREIGN KEY (logical_op_key, result_ref)
    REFERENCES logical_operation_registry (logical_op_key, operation_result_ref)
    DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE logical_operation_registry (
  logical_op_key       TEXT NOT NULL,
  operation_type       TEXT NOT NULL,       -- 唯一权威（result 不再存 operation_type）
  logical_intent_hash  TEXT NOT NULL,
  subject_ref          TEXT,
  object_ref           TEXT,
  operation_result_ref TEXT NOT NULL,
  record_seq           INTEGER,
  created_at           TEXT NOT NULL,
  PRIMARY KEY (logical_op_key),
  UNIQUE (operation_result_ref),
  UNIQUE (logical_op_key, operation_result_ref),
  CONSTRAINT fk_reg_result FOREIGN KEY (logical_op_key, operation_result_ref)
    REFERENCES operation_result (logical_op_key, result_ref)
    DEFERRABLE INITIALLY DEFERRED
);
```

说明：

- 两个 FK 均在 `CREATE TABLE` 内联声明，不使用 SQLite 不支持的 `ALTER TABLE ... ADD CONSTRAINT`；
- 两表互相引用：SQLite 在 DDL 时允许 FK 指向尚未创建的表；`PRAGMA foreign_keys=ON` 下写入/COMMIT 时执行检查；
- 双向复合 FK 均引用对方 `UNIQUE (logical_op_key, …)` 复合父键，父键满足 SQLite 复合外键要求；
- `DEFERRABLE INITIALLY DEFERRED`：同一事务内先插任意一表均可，COMMIT 时统一校验；提交后不允许不完整关联；
- 重复真相源消除（方案 B）：`operation_type` 只在 registry 存（权威）；`result_state` 只在 result 存（权威）；registry 经 `operation_result_ref` 联结读取 result 状态，不再重复存储 operation_type/result_state，避免两表字段不一致。选择理由：SQLite 无法跨表 CHECK 保证重复字段一致，保留重复字段会产生数据库层无法强制的一致性缺口；移除后由单列权威 + FK 保证一致。剩余风险：读取 registry 状态需一次联结（性能），且历史审计需同时引用两表；
- 不可变：`BEFORE UPDATE/DELETE` 触发器 + 纯 INSERT + 禁止 `INSERT OR REPLACE`/`UPSERT`（受控架构预期，待 B-1 实测）；PK/UNIQUE/FK 为 SQLite 原生；
- 待 B-1 实测：SQLite 实际版本对互相引用表 + DEFERRABLE 复合 FK 的执行行为、`foreign_keys` PRAGMA 初始化一致性。本轮未运行任何数据库操作，不声称 DDL 已执行通过。

四个性质证明：

- **性质 A 无孤立结果**：`fk_result_reg` 复合 FK → 单独插入 result 在 COMMIT 时失败；
- **性质 B 无孤立身份**：`fk_reg_result` 复合 FK → 单独插入 registry 在 COMMIT 时失败；
- **性质 C 无多结果绑定**：`operation_result.logical_op_key` UNIQUE + registry 每身份一行；
- **性质 D 历史不可变**：触发器 + 纯 INSERT + 禁 REPLACE（受控架构预期，待 B-1）；PK/UNIQUE/FK 为 SQLite 原生。

反例矩阵（文档级逻辑审查，非运行时执行）：

| # | 初始数据 | 操作 | 预期 | 约束层 |
|---|---|---|---|---|
| 1 | Registry A 引 R2，R2 属 B | INSERT/COMMIT | 拒绝 | SQLite 复合 FK（原生，DEFERRABLE 行为待 B-1） |
| 2 | 两个 Registry 共享同一 result_ref | INSERT | 拒绝 | `UNIQUE(operation_result_ref)` 原生 |
| 3 | 一个 Registry 对应多个 Result | INSERT | 拒绝 | `UNIQUE(operation_result_ref)` + `result.logical_op_key` UNIQUE 原生 |
| 4 | Result 缺 Registry | COMMIT | 拒绝 | 复合 FK 原生 |
| 5 | Registry 缺 Result | COMMIT | 拒绝 | 复合 FK 原生 |
| 6 | logical_op_key 匹配但 result_ref 不匹配 | COMMIT | 拒绝 | 复合 FK 原生 |
| 7 | result_ref 匹配但 logical_op_key 不匹配 | COMMIT | 拒绝 | 复合 FK 原生 |
| 8 | 先插 Registry 后插 Result（同事务） | COMMIT | 允许 | DEFERRED（SQLite 原生语义，待 B-1） |
| 9 | 先插 Result 后插 Registry（同事务） | COMMIT | 允许 | DEFERRED（同上） |
| 10 | 事务结束仍缺关联 | COMMIT | 拒绝 | 复合 FK 原生 |
| 11 | Registry.operation_type 与 Result 不一致 | — | 不可发生 | 方案 B：result 不存 operation_type，单一权威 |
| 12 | Registry.result_state 与 Result 不一致 | — | 不可发生 | 方案 B：registry 不存 result_state，单一权威 |
| 13 | logical_op_key 编码碰撞 | 两个不同身份同键 | 拒绝 | 编码规范（分量字符集约束 + 分隔符）+ PK 原生 |
| 14 | DDL 引用不存在列/错误父键 | CREATE | 拒绝 | SQLite 表解析（原生，待 B-1 实测确认） |
| 15 | DDL 语法不受支持 | CREATE | 拒绝 | 仅使用 SQLite 支持语法（内联 FK），待 B-1 实测确认 |

## 39. Per-Operation Logical Intent Messages

`logical_intent_hash = SHA-256(JCS(logical_intent_message[operation_type]))`

所有消息公共字段：`domain_label=MAIsland/B2/PESv3/<op>/intent`、`operation_type`、`logical_operation_id`、`registry_id`、`restore_epoch`、`protocol_version`、`body_encoding_version`。

所有消息排除（不进 intent/hash）：`nonce`、`attempt_id`、`issued_at`、`key_id`（签名者标识）、`producer_epoch`（客户端 epoch 声明，仅签名）、`lease_id`、`expected_last_seq`（CAS）、`registry_mode_version`、`producer_version`、`key_version`、`grant_version`、`approval_version`（权威状态/CAS）。

说明：`restore_epoch` 进入 intent——改变恢复代际即不同逻辑操作；`producer_epoch` 仅签名声明，不改变逻辑身份。

### 39.1 字段表

| 操作 | 不可变业务意图字段 |
|---|---|
| `submit` | producer_id, producer_seq, event_id, body_sha256, terminal=ACCEPTED |
| `producer_void` | producer_id, producer_seq, event_id, body_sha256, terminal=VOID, reason_hash, evidence_hash? |
| `grant_issue` | producer_id, grant_id, issuer, beneficiary_key_id, grant_scope_hash, allowed_terminal, expires_at/term, approval_id, evidence_hash? |
| `grant_activate` | producer_id, grant_id, activation_id, activator_id, approval_id, grant_scope_hash, beneficiary_key_id |
| `grant_revoke` | producer_id, grant_id, grant_scope_hash, actor, reason_hash, approval_id, evidence_hash? |
| `recovery_complete` | producer_id, producer_seq, event_id, body_sha256, terminal, grant_id, grant_scope_hash, beneficiary_key_id, approval_id? |
| `recovery_void` | producer_id, producer_seq, event_id, body_sha256, terminal=VOID, grant_id, grant_scope_hash, beneficiary_key_id, reason_hash, approval_id?, evidence_hash? |
| `governance_void` | producer_id, producer_seq, event_id?, body_sha256?, approval_id, actor, reason_hash, evidence_hash |
| `query` | producer_id, producer_seq, event_id |
| `lease` | producer_id |
| `rotate_key` | producer_id, target_old_key_id, target_new_key_id, new_public_key, approval_id, actor, evidence_hash? |
| `revoke_key` | producer_id, target_key_id, reason_hash, approval_id, actor, evidence_hash? |

注：`issuer_key_id`（grant_issue）与 `signer_key_id`（治理签名者）为签名者身份，仅进签名、不进 intent；`known_epoch`/`last_terminal_seq`（lease）为客户端声明/CAS，仅进签名；`target_key_id`/`target_old_key_id`/`target_new_key_id` 为目标对象身份，进 intent。

### 39.2 幂等完整性

同一 `logical_operation_id`：

- 相同 operation_type + 相同 logical_intent_hash → 恢复原操作结果；
- 不同 operation_type → `LOGICAL_OP_TYPE_CONFLICT`；
- 任意不可变业务意图字段不同 → `LOGICAL_OP_INTEGRITY_CONFLICT`；
- `expected_last_seq` 与版本类字段属于 CAS/权威状态，不进入 intent hash；变化 → `STATE_CHANGED`；
- attempt_id/nonce/传输次数变化不影响。

### 39.3 冲突矩阵

| 条件 | 结果 |
|---|---|
| 同 logical op / 同 op / 同 intent | 幂等恢复 |
| 同 logical op / 同 op / 改 grant_id、beneficiary、scope、expires_at、activator、reason、evidence 等 | `LOGICAL_OP_INTEGRITY_CONFLICT` |
| 同 logical op / 不同 op | `LOGICAL_OP_TYPE_CONFLICT` |
| 同 nonce / 不同 logical op | `REPLAY_DETECTED` |
| 同签名消息跨 operation 域 | `INVALID_SIGNATURE_DOMAIN` |
| 跨 protocol/encoding 版本 | 按 §35.4 兼容规则；不兼容则拒绝 |

---

## 40. Round 3 Protocol Verification Matrix

| # | 场景 | 预期 | 不变量 | 章节 |
|---|---|---|---|---|
| 1 | submit 成功后响应丢失，换 attempt 重试 | `IDEMPOTENT` | 单终态 | §34.4/§36 |
| 2 | 同 logical op、不同 operation_type | `LOGICAL_OP_TYPE_CONFLICT` | 身份-类型绑定 | §39.2 |
| 3 | grant_issue 改 beneficiary | `LOGICAL_OP_INTEGRITY_CONFLICT` | intent 不可变 | §39 |
| 4 | grant_issue 改 grant_id | `LOGICAL_OP_INTEGRITY_CONFLICT` | intent 不可变 | §39 |
| 5 | grant_issue 改 expires_at/term | `LOGICAL_OP_INTEGRITY_CONFLICT` | intent 不可变 | §39 |
| 6 | grant_activate 改 activator | `LOGICAL_OP_INTEGRITY_CONFLICT` | intent 不可变 | §39 |
| 7 | grant_revoke 改 reason_hash | `LOGICAL_OP_INTEGRITY_CONFLICT` | intent 不可变 | §39 |
| 8 | governance_void 改 evidence_hash | `LOGICAL_OP_INTEGRITY_CONFLICT` | intent 不可变 | §39 |
| 9 | 同 logical op、不同 nonce | 允许重试/幂等 | nonce 非 intent | §31.2/§38 |
| 10 | 同 nonce、不同 logical op | `REPLAY_DETECTED` | nonce 绑定 | §31.2 |
| 11 | 同一签名消息跨操作域重放 | `INVALID_SIGNATURE_DOMAIN` | 域分离 | §35.4 |
| 12 | 同一签名消息跨协议版本重放 | 拒绝或按兼容规则 | 版本绑定 | §35.4 |
| 13 | 签名有效但 Registry version 变化 | `STATE_CHANGED` | CAS | §14.2/§35.1 |
| 14 | grant_issue 成功后响应丢失 | 返回 `SUCCEEDED` | grant_op 幂等 | §38 |
| 15 | grant_activate 成功后响应丢失 | 返回 `SUCCEEDED` | grant_op 幂等 | §38 |
| 16 | grant_revoke 成功后响应丢失 | 返回 `SUCCEEDED` | grant_op 幂等 | §38 |
| 17 | Grant 生命周期事务回滚 | 无记录；可重试 | 原子性 | §38.2 |
| 18 | 两个不同 logical op 并发修改同一 Grant | grant_version CAS；一胜 | 单次状态变更 | §38.3 |
| 19 | Registry 恢复后重试已提交 Grant 操作 | 返回 `SUCCEEDED`，不重复执行 | 持久化结果 | §38.3 |

---

## 41. Canonical Field Names and Operation Coverage

### 41.1 统一字段命名

| 权威名称 | 废弃别名 | 语义 | 类型/格式 | JCS 规范化 | 进入 logical_intent_hash |
|---|---|---|---|---|---|
| `grant_scope_hash` | `scope_hash` | Grant 授权范围对象摘要 | SHA-256 hex | 是（对象内容） | 是（Grant 相关操作） |
| `body_encoding_version` | `encoding_version` | Canonical body 编码版本 | `"CEB-1"` 等字符串 | 是 | 是（公共字段） |
| `logical_operation_id` | — | 逻辑操作身份 | UUIDv7/ULID 字符串 | 是 | 是 |
| `terminal_record_seq` | `record_seq`（仅兼容别名） | 终态账本记录身份 | uint64 字符串 | 是 | 否（Registry 生成） |

- 对象身份（如 `grant_id`、`event_id`）与对象内容摘要（如 `grant_scope_hash`、`body_sha256`）不得混用；
- 语义相同的字段只保留权威名称；语义不同必须使用不同名称；
- 权威名称用于所有章节、表格、公式、示例与实现。

### 41.2 操作覆盖矩阵

| 操作 | 签名消息 §35.6 | intent §39 | domain | 权威复核 | CAS |
|---|---|---|---|---|---|
| `submit` | ✅ | ✅ | `.../submit` | registry/producer/epoch/key | expected_last_seq |
| `producer_void` | ✅ | ✅ | `.../producer_void` | 同上 + VOID 权限 | expected_last_seq |
| `recovery_complete` | ✅ | ✅ | `.../recovery_complete` | grant/issuer/beneficiary | grant_version、expected_last_seq |
| `recovery_void` | ✅ | ✅ | `.../recovery_void` | 同上 | grant_version、expected_last_seq |
| `grant_issue` | ✅ | ✅ | `.../grant_issue` | issuer/approval | issuer/approval version |
| `grant_activate` | ✅ | ✅ | `.../grant_activate` | activator/approval | grant_version、approval_version |
| `grant_revoke` | ✅ | ✅ | `.../grant_revoke` | actor/approval | grant_version、approval_version |
| `governance_void` | ✅ | ✅ | `.../governance_void` | governance/approval | expected_last_seq |
| `query` | ✅ | ✅ | `.../query` | 读取权限 | — |
| `lease` | ✅ | ✅ | `.../lease` | epoch/lease | — |
| `rotate_key` | ✅ | ✅ | `.../rotate_key` | 治理/旧 key | key_version |
| `revoke_key` | ✅ | ✅ | `.../revoke_key` | 治理/旧 key | key_version |

**governance_void 组合规则**：

- `event_id + body_sha256` 两者齐全：绑定完整不可变身份；
- 仅 `event_id` 或仅 `body_sha256`：拒绝 `GOVERNANCE_VOID_BINDING_INCOMPLETE`；
- 两者皆缺：仅允许“未提交 seq”治理放弃，且必须有 `approval_id + actor + reason_hash + evidence_hash` 与审计；不得绕过目标事件验证。

---

## 43. Authoritative Per-Operation Message Schema（由 §51 约束的逐操作 schema）

§43 是每种权威写操作的**逐操作完整消息 schema**，字段语义与归属以 §51 为唯一权威来源；§31 仅密码学通用规则，§35/§39/§50 为派生视图，冲突时以 §51 为准并回改派生章节。

通用规则（所有写操作）：

- 域前缀 `MAIsland/B2/PESv3/<operation>`，各操作唯一；
- 签名消息与 logical intent message 均 JCS 规范化；`logical_intent_hash = SHA-256(JCS(intent_message))`；
- `protocol_version`、`body_encoding_version`、`logical_operation_id`、`nonce` 必签必进消息；`attempt_id` 可签但仅传输追踪，不进 intent；
- `key_id` 是签名者标识，必签但不进 intent；
- `producer_epoch`/`restore_epoch` 是客户端签署声明，Registry 事务内复核；
- `registry_mode_version`/`producer_version`/`key_version`/`grant_version`/`approval_version`/`lease_id` 是权威状态/CAS，不签名；
- `grant_scope_hash` 是 AUTHENTICATED_OBJECT_REFERENCE（Registry 重算），进 intent（Grant 相关操作）。

各操作完整定义：

### 43.1 submit / ACCEPTED

| 项 | 定义 |
|---|---|
| operation_type | `submit`；domain `.../submit` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, producer_seq, event_id, body_sha256, terminal=ACCEPTED, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | key_id, producer_epoch, expected_last_seq, nonce；attempt_id 可选 |
| 条件必填 | NONE |
| 禁止 | grant_id, grant_scope_hash, approval_id, actor, reason_hash, evidence_hash |
| 权威复核 | registry mode/gate、restore_epoch、producer、epoch/lease、key |
| CAS | expected_last_seq |
| 结果恢复 | operation_result（fault_id/terminal_record_seq） |

### 43.2 producer VOID

在 43.1 基础上：`terminal=VOID`；必填增加 `reason_hash`；条件 `evidence_hash`；需独立 VOID 权限（是否授予普通 Producer 为 PENDING_HUMAN_DECISION）。

| 项 | 定义 |
|---|---|
| 必填（签名+intent） | reason_hash（在 43.1 基础上增加） |
| 条件必填 | OPT(evidence_hash) |
| 禁止 | grant_id, approval_id |

### 43.3 governance VOID

| 项 | 定义 |
|---|---|
| operation_type | `governance_void`；domain `.../governance_void` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, producer_seq, event_id?, body_sha256?, approval_id, actor, reason_hash, evidence_hash, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | expected_last_seq, nonce |
| 条件必填 | PAIR(event_id,body_sha256) |
| 禁止 | grant_id |
| 权威复核 | governance 权限、approval、producer |
| CAS | expected_last_seq |
| 结果恢复 | operation_result（terminal_record_seq） |

### 43.4 recovery_complete

| 项 | 定义 |
|---|---|
| operation_type | `recovery_complete`；domain `.../recovery_complete` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, producer_seq, event_id, body_sha256, terminal, grant_id, grant_scope_hash, beneficiary_key_id, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | key_id（beneficiary active key）, producer_epoch, nonce, attempt_id（可选） |
| 条件必填 | OPT(approval_id) |
| 禁止 | issuer, activator, actor |
| 权威复核 | grant/issuer active/version、beneficiary 有效、restore_epoch、epoch |
| CAS（仅签名，不进 intent） | grant_version、expected_last_seq |
| 结果恢复 | operation_result + grant 消费状态 |

### 43.5 recovery_void

在 43.4 基础上：`terminal=VOID`；必填增加 `reason_hash`；条件 `evidence_hash`；`expected_last_seq` 条件：目标 seq 尚未终态时才允许；已终态 → `ALREADY_ACCEPTED`/`SEQ_VOIDED`。

| 项 | 定义 |
|---|---|
| 必填（签名+intent） | reason_hash（在 43.4 基础上增加） |
| 条件必填 | OPT(approval_id,evidence_hash)+SEQ_PENDING |
| 禁止 | issuer, activator |

### 43.6 grant_issue

| 项 | 定义 |
|---|---|
| operation_type | `grant_issue`；domain `.../grant_issue` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, grant_id, issuer, beneficiary_key_id, grant_scope_hash, allowed_terminal, expires_at/term, approval_id, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | issuer_key_id, nonce |
| 条件必填 | OPT(evidence_hash) |
| 禁止 | key_id, producer_seq, event_id, body_sha256, terminal |
| 权威复核 | issuer active/version、approval scope/status/version |
| CAS | issuer/approval version |
| 结果恢复 | grant_op_ledger + operation_result_ref |

### 43.7 grant_activate

| 项 | 定义 |
|---|---|
| operation_type | `grant_activate`；domain `.../grant_activate` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, grant_id, grant_scope_hash, beneficiary_key_id, activation_id, activator_id, approval_id, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | nonce |
| 条件必填 | NONE |
| 禁止 | producer_seq, event_id, body_sha256, terminal（scope 通过 grant_scope_hash 绑定，非禁止） |
| 权威复核 | activator 权限、approval、grant 状态 |
| CAS | grant_version、approval_version |
| 结果恢复 | grant_op_ledger + operation_result_ref |

### 43.8 grant_revoke

| 项 | 定义 |
|---|---|
| operation_type | `grant_revoke`；domain `.../grant_revoke` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, grant_id, grant_scope_hash, actor, reason_hash, approval_id, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | nonce |
| 条件必填 | OPT(evidence_hash) |
| 禁止 | producer_seq, event_id, body_sha256, terminal |
| 权威复核 | actor/issuer 权限、approval、grant 状态 |
| CAS | grant_version、approval_version |
| 结果恢复 | grant_op_ledger + operation_result_ref |

### 43.9 lease

| 项 | 定义 |
|---|---|
| operation_type | `lease`；domain `.../lease` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | key_id, known_epoch（客户端声明）, last_terminal_seq（客户端声明）, nonce |
| 禁止 | producer_seq, event_id, terminal |
| 条件必填 | NONE |
| 权威复核 | epoch/lease 权威状态（服务器权威 epoch 返回） |
| CAS | lease 对象版本 |
| 结果恢复 | operation_result（epoch 结果） |

### 43.10 rotate_key

| 项 | 定义 |
|---|---|
| operation_type | `rotate_key`；domain `.../rotate_key` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, target_old_key_id, target_new_key_id, new_public_key, approval_id, actor, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | signer_key_id, nonce |
| 条件必填 | OPT(evidence_hash) |
| 禁止 | producer_seq, event_id, body_sha256, terminal, grant_id |
| 权威复核 | 治理/旧 key 权限 |
| CAS | key_version |
| 结果恢复 | operation_result |

### 43.11 revoke_key

| 项 | 定义 |
|---|---|
| operation_type | `revoke_key`；domain `.../revoke_key` |
| 必填（签名+intent） | registry_id, restore_epoch, producer_id, target_key_id, reason_hash, approval_id, actor, protocol_version, body_encoding_version, logical_operation_id |
| 必填（仅签名） | signer_key_id, nonce |
| 条件必填 | OPT(evidence_hash) |
| 禁止 | producer_seq, event_id, body_sha256, terminal, grant_id |
| 权威复核 | 治理/旧 key 权限 |
| CAS | key_version |
| 结果恢复 | operation_result |

一致性：§35.2/§35.5/§35.6/§39 与本表冲突时以本表为准。

## 44. Unified Immutable Operation Result（Round 5）

所有权威写操作使用统一结果模型：

```text
operation_result {
  result_ref,            // 永久、不可变引用
  logical_op_key,        // 规范编码（§38.8）；-> logical_operation_registry
  outcome,               // 原始返回结果（fault_id/terminal/grant 后状态/epoch 等）
  result_state,          // COMMITTED | REJECTED_DETERMINISTIC（唯一权威；registry 不重复存储）
  response_body_hash,
  body_encoding_version, schema_version,
  integrity_checksum,
  audit_record_id,
  created_at
}
```

`operation_type` 不在此表重复存储：经 `logical_op_key` 联结 `logical_operation_registry` 读取（§38.8 方案 B，单一权威）。

结果恢复规则：

1. 操作尚未提交：无结果记录，允许重试；
2. 事务已回滚：无结果记录，允许重试；
3. 已提交但响应丢失：按 `result_ref` 返回原始结果，不重新执行；
4. 已提交且后续对象状态变化：仍返回原始结果，不用当前对象状态重拼；
5. Registry 恢复后重试：按 `logical_op_key` → `result_ref` 恢复；
6. 结果记录不可用/完整性校验失败：`RESULT_UNAVAILABLE`，fail-closed，不重放业务操作；
7. 调用方已失去读取权限：按当前权限拒绝，不因幂等重试泄露敏感数据。

`grant_op_ledger` 是 Grant 专属操作结果账本，引用统一 `operation_result`；`logical_operation_registry.operation_result_ref` 是唯一结果真相源引用，不形成双重真相源。

---

## 45. Round 5 Verification Matrix（SPECIFICATION_REVIEW_ONLY）

| # | 输入条件 | 预期 | 正文 | 机制 | 残余风险 |
|---|---|---|---|---|---|
| 1 | 每种权威写操作接入 registry | 均有登记 | §38.6/§43 | 统一事务模型 | 无 |
| 2 | 同 logical op 跨 operation_type 并发 | `LOGICAL_OP_TYPE_CONFLICT` | §38.4 | 唯一键 | 无 |
| 3 | 同身份不同 intent | `LOGICAL_OP_INTEGRITY_CONFLICT` | §38.4 | intent 比较 | 无 |
| 4 | 同身份同 intent 不同 attempt | 恢复原结果 | §34.4/§44 | 结果引用 | 无 |
| 5 | UPDATE operation_type | 数据库拒绝 | §38.7 | 触发器 ABORT | 待 B-1 验证 |
| 6 | UPDATE logical_intent_hash | 数据库拒绝 | §38.7 | 触发器 ABORT | 待 B-1 验证 |
| 7 | 已提交 result_ref 被覆盖 | 拒绝 | §38.7 | 触发器 ABORT | 待 B-1 验证 |
| 8 | DELETE 已提交身份 | 拒绝 | §38.7 | BEFORE DELETE ABORT | 待 B-1 验证 |
| 9 | 首次事务回滚后重提 | 不残留；可重试 | §38.4/§38.6 | 同事务 | 无 |
| 10 | 首次提交响应丢失 | 恢复原始结果 | §38.5/§44 | 快照 | 无 |
| 11 | 多写入路径绕过 | 被受限接口拒绝 | §38.7 | 权限模型 | 待 B-1 验证 |
| 12 | Registry 恢复后恢复结果 | 原始结果 | §44 | 永久账本 | 数据丢失 |
| 13 | 所有写操作 protocol_version | 必签/拒绝 | §43 | schema | 无 |
| 14 | 所有写操作 body_encoding_version | 必签/拒绝 | §43 | schema | 无 |
| 15 | recovery_complete 代际绑定 | restore_epoch 复核 | §43/§35.6 | 权威复核 | 无 |
| 16 | recovery_void 目标绑定 | event_id/body/seq/CAS | §43/§35.6 | 组合校验 | 无 |
| 17 | grant_issue 绑定 | beneficiary/scope/term/expiry | §43/§39 | 签署+复核 | 无 |
| 18 | grant_activate 绑定 | scope/beneficiary/activator | §43/§35.6 | grant_scope_hash | 无 |
| 19 | grant_revoke 绑定 | scope/actor/reason/version | §43/§39 | CAS | 无 |
| 20 | governance_void 目标绑定 | 组合校验 | §41.2 | 必填规则 | 无 |
| 21 | submit/producer VOID 终态绑定 | 完整身份 | §43/§35.6 | CAS | 无 |
| 22 | lease 对象与版本绑定 | Lease/key 身份 | §43/§35.6 | 权威复核 | 无 |
| 23 | rotate/revoke_key 目标绑定 | Key 身份/权限 | §43/§35.6 | key_version | 无 |
| 24 | domain separation | `INVALID_SIGNATURE_DOMAIN` | §35.4 | 域前缀 | 无 |
| 25 | 跨协议版本重放 | 拒绝/兼容规则 | §35.4 | 版本必签 | 兼容窗口 |
| 26 | Registry 权威状态变化 CAS | `STATE_CHANGED` | §14.2/§35.1 | CAS | 无 |
| 27 | 所有权威写操作产生不可变结果 | 均有 operation_result | §44 | 统一模型 | 无 |
| 28 | 成功后响应丢失 | 恢复原始结果 | §44 | result_ref | 无 |
| 29 | 后续对象状态变化后重试 | 仍恢复原始结果 | §44 | 不可变快照 | 无 |
| 30 | Registry 恢复后重试 | 原始结果 | §44 | 永久账本 | 数据丢失 |
| 31 | 结果快照完整性损坏 | `RESULT_UNAVAILABLE` fail-closed | §44 | checksum | 无 |
| 32 | 结果引用缺失 | `RESULT_UNAVAILABLE` | §44 | 引用校验 | 无 |
| 33 | 调用方权限撤销后读取 | 拒绝 | §44 | 当前权限重查 | 策略待定 |
| 34 | 确定性拒绝 vs 瞬时失败 | 仅确定性拒绝持久化 | §38.5/§44 | outcome 枚举 | 误判需测试 |

全部为 **SPECIFICATION_REVIEW_ONLY**：未执行任何测试/PoC；SQLite 触发器/约束能力待 B-1 验证。

---

## 46. Global Decision Order and Conflict Matrix（Round 6）

### 46.1 全局判定顺序（所有权威写操作）

```text
1. 请求结构 / 大小 / 速率检查（纯预检查，不授权）
2. 域分离 + 签名验证 + key_id/算法标识
3. logical_operation_registry 身份查找
4. 已存在身份：operation_type 一致性（否则 LOGICAL_OP_TYPE_CONFLICT）
5. 已存在身份：logical_intent_hash 一致性（否则 LOGICAL_OP_INTEGRITY_CONFLICT）
6. 已存在身份：内部经 operation_result_ref 联结读取 result.result_state=COMMITTED（仅内部）
6a. 当前授权复核（key/producer/grant/issuer/approval 与结果读取权限）
6b. 授权通过才读取结果 payload；execute/query 未通过 → 对外 NOT_AUTHORIZED；read-result 未通过 → 对外 READ_RESULT_DENIED；均不读取不披露 payload
6c. 对外返回原始结果或具体错误码（仅授权通过时）
7. 首次操作：Registry authoritative state 检查（mode/gate/restore/producer/epoch/key/grant/issuer/approval）
8. event_key / 目标对象身份与不可变内容检查（终态存在→事件唯一性语义）
9. CAS/version 比较
10. 同一原子事务：INSERT operation_result → INSERT logical_operation_registry → 权威状态变更 → 专属 ledger → audit（此处顺序为 Recommended implementation order，非规范约束；两表 INSERT 顺序任意，COMMIT 为双向完整性强制检查点，见 §38.7/§38.8）
11. COMMIT 后返回原始结果；响应丢失按 result_ref 恢复
```

纯预检查位置可因性能调整，但不得改变权威冲突语义；第 3–5 步先于第 8 步，event_key 既有终态不得绕过 logical 类型冲突检查。

### 46.2 冲突矩阵

| 情况 | 必须结果 |
|---|---|
| 同 logical op / 同 operation_type / 同 intent | 恢复原始结果 |
| 同 logical op / 不同 operation_type | `LOGICAL_OP_TYPE_CONFLICT`（即使 event_key 已有终态） |
| 同 logical op / 同 operation_type / 不同 intent | `LOGICAL_OP_INTEGRITY_CONFLICT` |
| 同 logical op / 同 intent / 不同 attempt | 恢复原始结果；不重复写终态 |
| 不同 logical op / 同 event_key / 同终态内容 | 事件唯一性语义（既有终态 + `LOGICAL_OP_MISMATCH` 审计）；不得视为同一逻辑操作 |
| 不同 logical op / 同 event_key / 不同终态内容 | 事件唯一性冲突拒绝 |
| 同 logical op 事务回滚 | 不留下永久身份/结果 |
| 同 logical op 已提交响应丢失 | 返回已提交原始结果 |

区分三层幂等：**logical operation 幂等**（§46.1 第 3–6 步）、**event_key 唯一性**（第 8 步）、**业务对象状态幂等**（终态/结果恢复）。三者不能互相替代。

### 46.3 关键反例

1. X 已成功 submit；再以 X 发起不同 operation_type 且引用既有 event_key → `LOGICAL_OP_TYPE_CONFLICT`，不提前返回 ACCEPTED；
2. 原 submit 成功；同 X、同 intent、不同 attempt → 返回原始 submit 结果，不重复写终态。

### 46.4 内部冲突判定与对外信息披露分离

三层分离：

| 层 | 内容 | 对外可见 |
|---|---|---|
| 内部权威冲突判定 | logical 类型/intent/event_key/CAS 判定 | 否（仅审计） |
| 当前授权复核 | producer/key/grant/issuer/approval 权限 | 否 |
| 对外错误码 | 按调用者当前权限映射 | 是 |

规则：

- 调用者**当前无权执行/查询**（key revoked/producer 停用/无权获知存在性）时，无论内部是否命中永久身份或冲突，一律返回 `NOT_AUTHORIZED`；不得泄露身份是否存在、冲突类型、历史结果；
- 调用者有权查询但无权读取结果 → `READ_RESULT_DENIED`（不含 payload/摘要）；execute/query 失败 → `NOT_AUTHORIZED`；
- 调用者有权时，才返回具体错误码（`LOGICAL_OP_TYPE_CONFLICT`/`LOGICAL_OP_INTEGRITY_CONFLICT`/`IDEMPOTENT` 等）；
- 审计记录保存完整内部判定；对外响应与审计分离；
- 不因隐藏信息而削弱服务端冲突判定与安全审计。

流程图（与正文一致）：

```text
signature ok
  └─ logical lookup (internal)
       ├─ exists: type/intent conflict → internal code
       ├─ committed: internal result_ref lookup
       │    ├─ execute/query FAIL → external NOT_AUTHORIZED
       │    ├─ read-result FAIL → external READ_RESULT_DENIED
       │    └─ authorization OK → read payload → external result
       └─ absent: authoritative checks → event_key → CAS → atomic write → external result
audit: 记录完整 internal 判定（不依赖 external 响应）
```

### 46.5 统一外部披露出口（覆盖全部分支）

所有分支（身份不存在、类型冲突、intent 冲突、已提交、CAS 冲突、权威状态失败、回滚重试）统一经过：

```text
internal decision (identity/conflict/result_ref)
  → 当前操作授权复核（execute/query 权限）
  → 独立结果读取授权（read-result 权限）
  → payload 读取
  → 统一外部错误码映射（unified disclosure）
  → 安全审计（记录完整 internal 判定）
```

规则：

- execute/query 授权失败（含 key/Grant/Producer 权限失效、对象无权获知存在性）→ 统一 `NOT_AUTHORIZED`，同一响应外壳，不披露内部阶段、身份是否存在、冲突类型、result_ref、payload 摘要；
- read-result 授权失败（有权查询但无权读结果）→ `READ_RESULT_DENIED`（不含 payload/摘要），不泄露身份内容；
- 对象不存在与无权获知存在性合并为同一对外码 `NOT_AUTHORIZED`，防止存在性侧信道；
- 有权且命中 → 才返回具体码（`LOGICAL_OP_TYPE_CONFLICT`/`LOGICAL_OP_INTEGRITY_CONFLICT`/`IDEMPOTENT`/原始结果）；
- “授权通过执行”不等于“有权读历史结果”；两者独立复核；
- 侧信道：所有错误分支使用同一响应结构；审计/内部日志记录完整判定但不进入对外响应。

覆盖表：

| 状态 | 对外 |
|---|---|
| key/Grant/Producer 权限失效（含已提交） | `NOT_AUTHORIZED` |
| 无权读历史结果 | `READ_RESULT_DENIED` |
| logical 不存在 | `NOT_AUTHORIZED`（不泄露不存在） |
| 有权 + 类型冲突 | `LOGICAL_OP_TYPE_CONFLICT` |
| 有权 + intent 冲突 | `LOGICAL_OP_INTEGRITY_CONFLICT` |
| 有权 + 已提交 | 原始结果 |
| 有权 + CAS/版本冲突 | `STATE_CHANGED` |

### 46.6 时序侧信道边界

- 统一响应结构与统一错误码**不等于**统一响应时间；本 ADR 消除的是**内容/错误码侧信道**（同一码合并存在性与无权），不宣称消除时序侧信道；
- 内部身份查找先于授权复核（§46.1 第 3–6 步）可能产生可观察的时间差（命中/未命中、结果存在与否）；
- 缓解选项（时间归一、查询路径归一、填充延迟）属于实现决策，**本 ADR 不授权实现**，仅记录为候选；
- 未采取缓解前，时序侧信道为**残余风险**，列入 §25 Residual Risks；Review Notes 同步记录。

---

## 47. SQLite Capability and Security Boundaries（Round 6）

### 47.1 安全目标分层

| 目标 | 覆盖对象 |
|---|---|
| A 防止正常应用路径意外修改永久记录 | 受控写入接口 + 约束/触发器 |
| B 防止同 UID 非协作进程绕过应用接口 | OS 文件/目录权限 + 单连接/锁定 + B-1 |
| C 防止不同 UID 未授权进程直接修改文件 | OS 权限/进程隔离 |
| D 防止拥有 DB 文件写权限或 schema 控制权的进程修改 | **当前威胁模型不保证** |
| E 防止旧服务/旧 FD/fork/后代在撤销后继续写入 | B-1 fencing（F1/F2/F3） |

### 47.2 SQLite 机制真实语义

| 机制 | 真实能力 | 边界 |
|---|---|---|
| UNIQUE/PRIMARY KEY | 表内约束强制 | 受 schema 控制 |
| CHECK/FK | 行级约束 | 可被 schema 修改绕过 |
| BEFORE UPDATE/DELETE 触发器 | 对合法 SQL 路径强制 | 可 DROP；受 `trusted_schema`/`recursive_triggers` 影响；非文件级边界 |
| INSERT OR REPLACE | 先 DELETE 后 INSERT；可能触发 DELETE 触发器或按冲突算法替换 | 必须显式禁止 REPLACE 语义并验证触发器行为 |
| `sqlite3_set_authorizer` | 连接级 SQL 授权回调 | 不构成文件级安全边界 |
| 文件/目录权限 | OS 层 | 同 UID 共享；不同 UID 由 OS 强制 |
| WAL/事务 | 单写者、COMMIT 原子性 | 多连接/多进程时序待 B-1 |

### 47.3 保证等级

- **SQLite 原生约束可强制**：UNIQUE/PK/CHECK/FK（schema 未被篡改时）；
- **受控应用写入架构预期提供的保证**：统一初始化（校验触发器存在、authorizer、trusted_schema）+ 唯一写入接口；该保证**不是**数据库原生保证，需 B-1 验证连接/进程隔离后才能成立；
- **OS 权限/进程隔离依赖**：目标 B/C；
- **B-1 必须实测**：触发器行为、REPLACE 冲突、recursive_triggers、多连接初始化、WAL/事务时序、F1/F2/F3；
- **当前威胁模型不保证**：拥有文件写权限/schema 控制权的攻击者（目标 D）。

### 47.4 保持 B-1 阻塞

以下仍待 B-1 实测：实际触发器行为；REPLACE 与冲突算法；所有连接初始化一致性；WAL/事务时序；多进程访问；旧 FD/后代 fencing；不同 UID 未授权访问；数据库文件/目录权限；schema 修改边界。本轮不执行任何运行时验证。

---

## 48. Round 6 Verification Matrix（SPECIFICATION_REVIEW_ONLY）

| # | 输入条件 | 预期 | 正文 | 是否可由规格证明 | 需 B-1 实测 | 残余风险 |
|---|---|---|---|---|---|---|
| 1 | 每个操作 protocol_version | 必签/拒绝 | §35.6/§43 | 是 | 否 | 无 |
| 2 | 每个操作 body_encoding_version | 必签/拒绝 | §35.6/§43 | 是 | 否 | 无 |
| 3 | recovery_complete 代际绑定 | restore_epoch 复核 | §43 | 是 | 否 | 无 |
| 4 | recovery_void 目标事件+CAS | event_id/body/seq | §43 | 是 | 否 | 无 |
| 5 | grant_issue 绑定 | beneficiary/scope/term/expiry | §43/§39 | 是 | 否 | 无 |
| 6 | grant_activate 绑定 | scope/beneficiary/activator | §43/§35.6 | 是 | 否 | 无 |
| 7 | grant_revoke 绑定 | scope/actor/reason/version | §43/§39 | 是 | 否 | 无 |
| 8 | governance_void 目标绑定 | 组合校验 | §41.2 | 是 | 否 | 无 |
| 9 | submit/producer VOID 绑定 | 完整终态身份 | §43 | 是 | 否 | 无 |
| 10 | lease 消息 | 对象/版本 | §43 | 是 | 否 | 无 |
| 11 | rotate/revoke_key 消息 | 分别定义 | §43 | 是 | 否 | 无 |
| 12 | §35 与 §39 字段一致 | 逐字段一致 | §43 | 是 | 否 | 无 |
| 13 | domain separation | 唯一 | §35.4 | 是 | 否 | 无 |
| 14 | 同 logical op 跨 operation_type | `LOGICAL_OP_TYPE_CONFLICT` | §46.2 | 是 | 否 | 无 |
| 15 | 同 logical op 不同 intent | `LOGICAL_OP_INTEGRITY_CONFLICT` | §46.2 | 是 | 否 | 无 |
| 16 | 同 logical op 不同 attempt | 恢复原结果 | §46.2 | 是 | 否 | 无 |
| 17 | event_key 已存在 + logical 类型冲突 | 类型冲突优先 | §46.2/§46.3 | 是 | 否 | 无 |
| 18 | event_key 已存在且逻辑一致 | 恢复原结果 | §46.2 | 是 | 否 | 无 |
| 19 | 不同 logical op 复用 event_key | 事件唯一性语义 | §46.2 | 是 | 否 | 无 |
| 20 | 首次事务回滚 | 无占位 | §38.2/§38.4 | 是 | 否 | 无 |
| 21 | 已提交响应丢失 | 恢复原始结果 | §38.5/§44 | 是 | 否 | 无 |
| 22 | Registry 恢复后重试 | 原始结果 | §44 | 是 | 否 | 数据丢失 |
| 23 | 普通 UPDATE 拒绝 | ABORT | §38.7/§47 | 部分 | 是 | 仅受控架构 |
| 24 | DELETE 拒绝 | ABORT | §38.7/§47 | 部分 | 是 | 仅受控架构 |
| 25 | INSERT OR REPLACE 路径 | 禁止/显式语义 | §47.2 | 部分 | 是 | 需触发器验证 |
| 26 | recursive_triggers 配置 | 统一初始化 | §47.2 | 部分 | 是 | 配置漂移 |
| 27 | 触发器被删/schema 修改 | 超出触发器保护 | §47.2/§47.3 | 否 | 是 | 目标 D 不保证 |
| 28 | 第二连接绕过受控接口 | 需统一初始化/权限 | §47.3 | 部分 | 是 | 同 UID |
| 29 | 不同 UID 未授权访问 | OS 权限 | §47.3 | 部分 | 是 | 目标 C |
| 30 | WAL 与事务并发 | 单写者 COMMIT | §16.4/§47 | 部分 | 是 | 时序 |
| 31 | 旧 FD/后代继续写 | B-1 fencing | §47.3 | 否 | 是 | F1/F3 |
| 32 | 重复 result_ref | 唯一约束 | §44/§21 | 是 | 否 | 无 |
| 33 | 一逻辑操作绑多个结果 | 唯一绑定 | §44/§38.2 | 是 | 否 | 无 |
| 34 | 已提交 payload 修改 | 拒绝 | §38.7/§44 | 部分 | 是 | 仅受控架构 |
| 35 | 已提交结果删除 | 拒绝 | §38.7/§44 | 部分 | 是 | 仅受控架构 |
| 36 | 结果引用缺失 | `RESULT_UNAVAILABLE` | §44 | 是 | 否 | 无 |
| 37 | Grant ledger 与统一结果不一致 | 拒绝/一致 | §44 | 是 | 否 | 无 |
| 38 | 事务回滚后无孤立结果 | 同事务 | §38.2 | 是 | 否 | 无 |
| 39 | 已提交响应丢失恢复 | 原始结果 | §44 | 是 | 否 | 无 |
| 40 | 对象状态变化后仍恢复历史 | 不可变快照 | §44 | 是 | 否 | 无 |
| 41 | 结果读取权限撤销 | 当前权限拒绝 | §44 | 是 | 否 | 策略待定 |
| 42 | 结果完整性校验失败 | `RESULT_UNAVAILABLE` fail-closed | §44 | 是 | 否 | 无 |

全部为 SPECIFICATION_REVIEW_ONLY：未执行测试/PoC；“需 B-1 实测”项保持 B-1 BLOCKING。

---

## 49. Round 7 Self Review Status

**SELF_REVIEW_PASS** + **BLOCKED_BY_HUMAN_DECISION** + **PENDING_EXTERNAL_VALIDATION**

### 49.1 三轮红队审查（结论与修复）

| 轮次 | 视角 | 发现（已修复） |
|---|---|---|
| R1 协议/密码学 | 签名、domain、JCS、intent、nonce、attempt、key/epoch/restore、Grant scope、重放、跨类型冲突、版本 | P0-1：§43 已改为自包含逐操作 schema；版本字段全操作必签；governance_void 组合规则；§46.4 信息披露分离 |
| R2 数据库/并发/恢复 | 唯一性、事务、CAS、外键、回滚、并发、响应丢失、WAL、结果快照、永久账本、fencing | P1-1：§38.2 增加 result→registry 插入顺序与外键/唯一证明；§47 等级修正（受控架构仅“预期”） |
| R3 治理/一致性 | Human 决策、越权、ADR/Notes 一致、术语、状态、交叉引用、残留旧规则、过度声称 | P1-2：删除头部 READY_FOR_HUMAN_ACCEPTANCE_REVIEW；状态改 PENDING_CHATGPT_ROUND_7_REVIEW；§48 运行时项标待实测；Notes 同步 |

### 49.2 状态依据

- `SELF_REVIEW_PASS`：本轮授权范围内可自主解决的 P0/P1 已闭环；Gate A–D 满足；
- `BLOCKED_BY_HUMAN_DECISION`：VOID burn/VOID 独立权限/Recovery Authority/restore_epoch 外部锚/T1-T3 时间基准仍 PENDING_HUMAN_DECISION；
- `PENDING_EXTERNAL_VALIDATION`：SQLite 触发器/REPLACE/authorizer/WAL/多进程/文件权限与 F1/F3 fencing 必须 B-1 实测，C2-F 未批准。

`SELF_REVIEW_PASS` 不代表 ADR 接受、实现或 PoC 授权。

---

## 50. Machine-Checkable Field Model（§51 的一致性视图）

### 50.1 字段分类（所有操作通用）

| 字段 | 进签名 | 进 intent/hash | 类别 | 说明 |
|---|---|---|---|---|
| operation_type | 是 | 是 | SIGNED_INTENT | 操作类型 |
| protocol_version | 是 | 是 | SIGNED_INTENT | 版本绑定 |
| body_encoding_version | 是 | 是 | SIGNED_INTENT | 编码绑定 |
| logical_operation_id | 是 | 是 | SIGNED_INTENT | 逻辑身份 |
| registry_id | 是 | 是 | SIGNED_INTENT | 命名空间 |
| restore_epoch | 是 | 是 | SIGNED_INTENT | 恢复代际绑定 |
| producer_id / producer_seq / event_id / body_sha256 / terminal | 是 | 是（适用时） | SIGNED_INTENT | 对象/终态身份 |
| grant_id | 是 | 是（适用时） | SIGNED_INTENT | Grant 身份 |
| grant_scope_hash | 是 | 是（适用时） | AUTHENTICATED_OBJECT_REFERENCE | scope 摘要 |
| approval_id | 是 | 是（适用时） | SIGNED_INTENT | 审批身份 |
| allowed_terminal | 是 | 是（适用时） | SIGNED_INTENT | 允许终态 |
| expires_at / term | 是 | 是（适用时） | SIGNED_INTENT | 期限 |
| issuer / actor / activator_id | 是 | 是（适用时） | SIGNED_INTENT | 主体身份 |
| activation_id | 是 | 是（适用时） | SIGNED_INTENT | 激活身份 |
| reason_hash | 是 | 是（适用时） | SIGNED_INTENT | 原因摘要 |
| evidence_hash | 是 | 是（适用时，条件） | SIGNED_INTENT | 证据摘要 |
| key_id / signer_key_id / issuer_key_id | 是 | 否 | 签名者标识 | 轮换可变化 |
| target_key_id / target_old_key_id / target_new_key_id / beneficiary_key_id / new_public_key | 是 | 是（适用时） | SIGNED_INTENT | 目标对象身份 |
| producer_epoch / known_epoch / last_terminal_seq | 是 | 否 | 仅签名 | 客户端声明；Registry 复核 |
| expected_last_seq | 是 | 否 | TRANSACTION_CAS_INPUT | 条件意图；CAS |
| registry_mode_version / producer_version / key_version / grant_version / approval_version / lease_id | 否 | 否 | REGISTRY_AUTHORITATIVE_STATE | 事务读取/CAS |
| nonce | 是 | 否 | TRANSPORT_ONLY | 防重放 |
| attempt_id | 是（可选） | 否 | TRANSPORT_ONLY | 仅追踪 |

**规则**：`logical intent message ⊂ 签名消息`；`logical_intent_hash = SHA-256(JCS(intent message))`；intent 仅含上表“进 intent/hash=是”的字段；attempt-specific/签名者标识/CAS/权威状态字段一律不进 intent。

### 50.2 逐操作一致性（11 类写操作）

| operation_type | 签名独有（不进 intent） | intent 特有（签名缺失） | 一致性 |
|---|---|---|---|
| submit | key_id, producer_epoch, expected_last_seq, nonce, attempt_id | 无 | ✅ |
| producer_void | key_id, producer_epoch, expected_last_seq, nonce, attempt_id | 无 | ✅ |
| governance_void | expected_last_seq, nonce | 无 | ✅ |
| recovery_complete | key_id, producer_epoch, nonce, attempt_id | 无 | ✅ |
| recovery_void | key_id, producer_epoch, nonce, attempt_id | 无 | ✅ |
| grant_issue | issuer_key_id, nonce | 无 | ✅ |
| grant_activate | nonce | 无 | ✅ |
| grant_revoke | nonce | 无 | ✅ |
| lease | key_id, known_epoch, last_terminal_seq, nonce | 无 | ✅ |
| rotate_key | signer_key_id, nonce | 无 | ✅ |
| revoke_key | signer_key_id, nonce | 无 | ✅ |

校验方式：**预期字段集合唯一取自 §51.2**；将 §43（签名+intent / 仅签名 / 禁止行）、§39.1（intent 行）、§50.1/§50.2（分类与差异行）作为派生视图与 §51.2 逐操作、逐字段比较。§43/§39/§50 均非字段唯一来源。差异数必须为 0 才可标记一致性 Gate 通过；核验脚本源码与实测输出见 Review Notes §4。

---

## 51. Canonical Field Registry（唯一字段权威来源，Round 12）

权威层级：§51 = 字段语义与归属的**唯一规范来源**；§43 = 由 §51 约束的逐操作消息 schema（派生）；§39 = 由 §51 派生的逻辑意图定义（派生）；§50 = 由 §51 派生的机器可核对一致性视图（派生）。任何章节不得再自称字段唯一来源。冲突时以 §51 为准并回改派生章节。

每个 Canonical 字段必须可确定以下属性（§51.1 + §51.2 合并给出）：

1. Canonical Field Name；2. 所属实体/数据结构；3. 适用操作类型；4. required/conditional/optional/forbidden；5. 类型与规范格式；6. 字段语义；7. 是否进入签名/身份计算；8. 条件字段触发条件；9. 适用状态/生命周期限制；10. 字段来源与派生关系。

### 51.1 全局字段分类

| 字段 | 语义 | 类型/格式 | 进签名 | 进 intent/hash | 类别 |
|---|---|---|---|---|---|
| operation_type | 操作类型 | 枚举字符串 | 是 | 是 | SIGNED_INTENT |
| registry_id | 命名空间 | `[A-Za-z0-9_-]+` | 是 | 是 | SIGNED_INTENT |
| restore_epoch | 恢复代际 | 非负整数字符串 | 是 | 是 | SIGNED_INTENT |
| protocol_version | 协议版本 | 版本字符串 | 是 | 是 | SIGNED_INTENT |
| body_encoding_version | 编码版本 | 版本字符串 | 是 | 是 | SIGNED_INTENT |
| logical_operation_id | 逻辑身份 | UUIDv7/ULID 字符串 | 是 | 是 | SIGNED_INTENT |
| producer_id | 生产者身份 | `[A-Za-z0-9_-]+` | 是 | 是（适用时） | SIGNED_INTENT |
| producer_seq | 事件序号 | 非负整数字符串 | 是 | 是（适用时） | SIGNED_INTENT |
| event_id | 事件身份 | `[A-Za-z0-9_-]+` | 是 | 是（适用时） | SIGNED_INTENT |
| body_sha256 | 载荷摘要 | 64 hex | 是 | 是（适用时） | SIGNED_INTENT |
| terminal | 终态 | ACCEPTED/VOID | 是 | 是（适用时） | SIGNED_INTENT |
| grant_id | Grant 身份 | `[A-Za-z0-9_-]+` | 是 | 是（适用时） | SIGNED_INTENT |
| grant_scope_hash | scope 摘要 | 64 hex | 是 | 是（适用时） | AUTHENTICATED_OBJECT_REFERENCE |
| approval_id | 审批身份 | `[A-Za-z0-9_-]+` | 是 | 是（适用时） | SIGNED_INTENT |
| allowed_terminal | 允许终态 | complete/void | 是 | 是（适用时） | SIGNED_INTENT |
| expires_at / term | 期限 | ISO8601/时长 | 是 | 是（适用时） | SIGNED_INTENT |
| issuer / actor / activator_id | 主体身份 | `[A-Za-z0-9_-]+` | 是 | 是（适用时） | SIGNED_INTENT |
| activation_id | 激活身份 | `[A-Za-z0-9_-]+` | 是 | 是（适用时） | SIGNED_INTENT |
| reason_hash | 原因摘要 | 64 hex | 是 | 是（适用时） | SIGNED_INTENT |
| evidence_hash | 证据摘要 | 64 hex | 是 | 是（适用时，条件） | SIGNED_INTENT |
| beneficiary_key_id / target_key_id / target_old_key_id / target_new_key_id / new_public_key | 目标对象身份 | `[A-Za-z0-9_-]+`/公钥编码 | 是 | 是（适用时） | SIGNED_INTENT |
| key_id / signer_key_id / issuer_key_id | 签名者身份 | `[A-Za-z0-9_-]+` | 是 | 否 | 签名者标识 |
| producer_epoch / known_epoch / last_terminal_seq | 客户端声明/CAS 提示 | 非负整数字符串 | 是 | 否 | 仅签名 |
| expected_last_seq | CAS | 非负整数字符串 | 是 | 否 | TRANSACTION_CAS_INPUT |
| registry_mode_version / producer_version / key_version / grant_version / approval_version / lease_id | 权威状态/CAS | 整数字符串 | 否 | 否 | REGISTRY_AUTHORITATIVE_STATE |
| nonce | 防重放 | 128-bit hex | 是 | 否 | TRANSPORT_ONLY |
| attempt_id | 传输追踪 | UUID | 是（可选） | 否 | TRANSPORT_ONLY |

### 51.2 逐操作权威矩阵（唯一预期来源）

格式：`intent = 签名+intent 字段集合`；`onlysig = 仅签名字段集合`；`forbidden = 禁止字段集合`。条件字段在条件列注明。以下 11 行即为核验脚本的预期来源（脚本必须从本节解析，不得内置硬编码副本）。

| operation_type | intent | onlysig | forbidden | 条件 |
|---|---|---|---|---|
| submit | registry_id, restore_epoch, producer_id, producer_seq, event_id, body_sha256, terminal, protocol_version, body_encoding_version, logical_operation_id | key_id, producer_epoch, expected_last_seq, nonce, attempt_id | grant_id, grant_scope_hash, approval_id, actor, reason_hash, evidence_hash | NONE |
| producer_void | submit 全部 intent + reason_hash | submit 全部 onlysig | grant_id, approval_id | OPT(evidence_hash) |
| governance_void | registry_id, restore_epoch, producer_id, producer_seq, approval_id, actor, reason_hash, evidence_hash, protocol_version, body_encoding_version, logical_operation_id | expected_last_seq, nonce | grant_id | PAIR(event_id,body_sha256) |
| recovery_complete | registry_id, restore_epoch, producer_id, producer_seq, event_id, body_sha256, terminal, grant_id, grant_scope_hash, beneficiary_key_id, protocol_version, body_encoding_version, logical_operation_id | key_id, producer_epoch, nonce, attempt_id | issuer, activator, actor | OPT(approval_id) |
| recovery_void | recovery_complete 全部 intent + reason_hash | recovery_complete 全部 onlysig | issuer, activator | OPT(approval_id,evidence_hash)+SEQ_PENDING |
| grant_issue | registry_id, restore_epoch, producer_id, grant_id, issuer, beneficiary_key_id, grant_scope_hash, allowed_terminal, expires_at, term, approval_id, protocol_version, body_encoding_version, logical_operation_id | issuer_key_id, nonce | key_id, producer_seq, event_id, body_sha256, terminal | OPT(evidence_hash) |
| grant_activate | registry_id, restore_epoch, producer_id, grant_id, grant_scope_hash, beneficiary_key_id, activation_id, activator_id, approval_id, protocol_version, body_encoding_version, logical_operation_id | nonce | producer_seq, event_id, body_sha256, terminal | NONE |
| grant_revoke | registry_id, restore_epoch, producer_id, grant_id, grant_scope_hash, actor, reason_hash, approval_id, protocol_version, body_encoding_version, logical_operation_id | nonce | producer_seq, event_id, body_sha256, terminal | OPT(evidence_hash) |
| lease | registry_id, restore_epoch, producer_id, protocol_version, body_encoding_version, logical_operation_id | key_id, known_epoch, last_terminal_seq, nonce | producer_seq, event_id, terminal | NONE |
| rotate_key | registry_id, restore_epoch, producer_id, target_old_key_id, target_new_key_id, new_public_key, approval_id, actor, protocol_version, body_encoding_version, logical_operation_id | signer_key_id, nonce | producer_seq, event_id, body_sha256, terminal, grant_id | OPT(evidence_hash) |
| revoke_key | registry_id, restore_epoch, producer_id, target_key_id, reason_hash, approval_id, actor, protocol_version, body_encoding_version, logical_operation_id | signer_key_id, nonce | producer_seq, event_id, body_sha256, terminal, grant_id | OPT(evidence_hash) |

继承语义：表中“X 全部 intent/onlysig”表示集合并集（producer_void ← submit；recovery_void ← recovery_complete），核验脚本按并集展开。

一致性 Gate：核验脚本解析 §51.2 得到预期集合，再与 §43/§39/§50 派生视图逐操作比较；差异数必须为 0；脚本源码与实测输出见 Review Notes §4。

反例（核验必须能发现）：字段遗漏、多余字段、归属错误、必填/可选状态错误、签名字段归属错误、signer/target 互换、字段放错操作类型。

---

## 52. logical_op_key 规范编码的强制层级（Round 12）

编码定义：`logical_op_key = registry_id + "/" + producer_id + "/" + logical_operation_id`；三个分量均限定 `[A-Za-z0-9_-]+`（UUIDv7/ULID/hex 满足），`/` 为分隔符且分量内不含 `/`，因此编码确定性、可逆、无边界碰撞（§38.8）。

强制层级（不得混淆）：

| 层 | 内容 | 保证什么 |
|---|---|---|
| A 数据库原生 | PK/UNIQUE/FK（§38.8） | 只保证**已写入的编码值**唯一、不可重复绑定；**不验证编码语义**（不验证分量字符集/分隔符/可逆性） |
| B 应用层规范编码验证 | 编码算法 + 分量字符集 + 分隔符规则 + 编码前后验证顺序（先验证三分量合法性，再拼接，再按拼接结果反解析校验一致）+ 非法输入统一拒绝（`INVALID_LOGICAL_OP_KEY`，不写入） | 所有受控写入入口必须使用同一编码实现（单一编码函数）；保证写入值合法 |
| C 受控写入架构/权限边界 | 单一写入接口、连接初始化、进程隔离（§47） | 防止绕过 B 的写入路径 |

方案评估结论（影响最小方案）：

- **不采用 SQLite CHECK 完整验证**：SQLite 无内建正则；`GLOB` 字符类不能可靠表达“三分量 + 两个分隔符 + 反解析一致”的完整语义，且自定义函数/正则扩展不被假定存在。因此 DDL 维持 Round 11 已通过的方案不变（PK/UNIQUE/FK 仅保护唯一性），编码合法性由 B 层负责；
- **不增加三分量冗余列**：会增加字段一致性问题（分量与编码必须同步），与 §38.8 方案 B“单一权威、避免重复真相源”冲突；查询需要三分量时从编码反解析（确定性、可逆）；
- 唯一性/迁移兼容：DDL 不变，不影响双向复合外键与迁移兼容。

回答验收问题：

- 谁负责验证编码合法性？应用层（B）；数据库（A）只保护已写入值的唯一性；
- 哪一层强制执行？B 在受控写入入口强制执行；A 的 PK/UNIQUE 作为第二道防线（唯一性）；
- 哪一层只能依赖上层正确性？A 无法验证语义，只能依赖 B 写入合法值；
- 如何检测绕过正常应用入口的非法数据？写入后由审计/完整性校验（受控架构 + 反解析一致性抽查）发现；进程级绕过检测依赖 §47 目标 B/C 与 B-1 fencing，属外部实测；
- B-1 如何实测？(1) 验证所有受控入口共用同一编码函数；(2) 构造非法分量（含 `/`、越界字符、空分量）被拒绝；(3) 验证直接 SQL 写入绕过 B 后能否被审计发现；(4) 验证 PK/UNIQUE 对已写入值的唯一性行为。

该项属于 B-1 必须验证的应用层不变量：**PENDING_EXTERNAL_VALIDATION**。

**结束。**
