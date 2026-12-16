# MAIsland PoC-1B — B-2 PES v3.2 原子授权与恢复闭环审查

**文档性质**：技术补充审查与候选协议设计；不是正式 ADR、不是安全验收结论。  
**基础**：`B2_PES_V3_1_FINAL_GAP_REVIEW.md`、`B2_TECHNICAL_DECISION_REPORT_FINAL_CANDIDATE.md`  
**日期**：2026-12-13  
**门禁**：B-1 Blocking；B-2 Blocking；C2-F 未批准；PoC-1B 禁止执行。

> **证据标记**  
> **[事实]** 已有材料/测试直接支持。  
> **[分析]** 由协议语义推导，尚未实现验证。  
> **[假设]** 方案成立所依赖、当前未验证的前提。  
> **[待验证]** 必须通过实现/测试/平台验证。

---

## 1. Executive Summary

1. V3.1 的 D1–D8 结论保留；五项剩余问题均有可实现的协议解。
2. **Recovery Grant 采用会话式模型（A）**：query 不消费；`complete|void` 终态操作恰好消费一次；终态提交与 Grant 消费同事务。
3. **Grant 消费与终态提交必须同一原子事务**；不存在“先消费后崩溃”或“先终态后消费”的窗口。事务失败不消耗 Grant；提交后响应丢失可由 event_key 幂等恢复。
4. **`atomic_admit` 扩展为完整授权决策契约**：Registry mode/gate、restore_epoch、producer、epoch/lease、key status/version、event_key、event_id、expected_last_seq、Grant、审批、终态、fault/record、审计全部在同一事务复核；预检查不产生写入许可。
5. **正常 VOID 不依赖 Registry 持久化 inflight**：它是“对下一个未终态 seq 的主动放弃（burn）”，Registry 可验证的只是 seq/terminal/active key；`inflight_digest` 无独立安全意义。若业务不允许“未提交 seq 的 burn”，必须改为治理路径，不能伪称服务端已验证本地 inflight。
6. 未发现必须推翻 PES v3 的新结构性反例；PES v3 仍是首选候选。
7. **裁决**：
   - `READY_FOR_ADR_DRAFTING`：**是**；
   - `READY_FOR_ADR_ACCEPTANCE`：**是（条件式）**，ADR 必须记录 Grant 会话、VOID burn 政策、治理角色、外部锚；
   - `READY_FOR_IMPLEMENTATION`：**否**，B-1/C2-F/治理/测试未满足。

---

## 2. Scope and Evidence

### 2.1 已核对材料

| 材料 | 核对结果 |
|---|---|
| `reports/B2_PES_V3_1_FINAL_GAP_REVIEW.md` | 本地文件 537 行、20051 字节；与公网 URL 字节一致（SHA-256 `7e41ee...`） |
| `reports/B2_TECHNICAL_DECISION_REPORT_FINAL_CANDIDATE.md` | 本地文件 497 行、21189 字节；与公网 URL 字节一致（SHA-256 `b7b0f0...`） |
| `10_POC_EXECUTION_SPEC.md` | 当前文件是 PoC-1 执行规范，未定义 B-2 身份/Registry/Grant 规范；本报告不将其视为 B-2 正式规范 |
| B-1/B-2/Registry/Producer/Recovery/VOID/审计/恢复门禁材料 | 以 V3.1/V3 Final Candidate 及既有 D1–D8 结论为基础；未发现正式 ADR 接受记录 |

### 2.2 证据边界

- 本报告不把候选报告视为正式 ADR；
- 未修改 `10_POC_EXECUTION_SPEC.md`；
- 未修改任何正式规范、ADR、Manifest、实施计划、源码或测试；
- 未执行 PoC-1B、迁移、SQL、E2E 或 Git 操作；
- 未宣布任何门禁通过。

---

## 3. V3.1 Baseline

V3.1 已确认：

- `event_key=(registry_id,producer_id,producer_seq)`；
- 严格连续 seq；
- `ACCEPTED/VOID` 唯一终态；
- `event_id` producer 作用域唯一且不可变；
- `last_terminal_seq` 与终态同事务推进；
- Recovery Grant 绑定精确事件身份；
- restore_epoch 与 key 状态分离；
- Registry recovery gate；
- 治理 VOID 不得覆盖终态。

V3.1 未闭环的五项：

1. Grant 的 query/terminal 生命周期冲突；
2. Grant 消费与终态提交的原子性；
3. `atomic_admit` 未覆盖全部授权状态；
4. 正常 VOID 的客户端 inflight 声明不可被服务端验证；
5. 预检查与原子决策层的边界未正式分开。

---

## 4. V32-1 Recovery Grant Lifecycle

### 4.1 方案比较

| 维度 | A 会话式 Grant | B 分阶段 Grant |
|---|---|---|
| query 与 complete 关系 | 同一会话内 query 不消费，terminal 一次 | query grant 与 terminal grant 分离 |
| 安全性 | 高；scope 精确、terminal 唯一 | 高；但需两次签发/两次审计 |
| 复杂度 | 中；一个 Grant 状态机 | 高；两个 Grant 生命周期、两套失效 |
| 可审计性 | 单会话完整轨迹 | 跨两个 Grant 关联复杂 |
| 失败恢复 | 查询不消耗；terminal 失败可重试 | 查询授权消耗后可能无法完成，需重签 |
| 超时/撤销 | 会话级过期/撤销 | 两个 Grant 独立过期/撤销 |
| 用户体验 | 一次授权完成恢复 | 多次治理交互 |

### 4.2 推荐：A 会话式 Grant

**推荐 A**，但修正 V3.1 的 `max_uses=1`：

- `query` **不消费** Grant；
- `complete|void` 是**终态操作**，恰好消费一次；
- Grant 在终态提交前保持 `ACTIVE`；
- 终态提交后 `CONSUMED`；
- 过期/撤销后不可 terminal；
- 允许在有效期内多次 query，但终态只能一次。

### 4.3 Grant 数据模型

```text
recovery_grant {
  grant_id            PK,
  issuer              // producer_recovery_authority
  issuer_key_id,
  beneficiary_key_id,
  registry_id,
  producer_id,
  producer_seq,
  event_id,
  body_sha256,
  allowed_terminal: complete|void,   // query 隐含允许
  status: ACTIVE|CONSUMED|EXPIRED|REVOKED,
  version,                           // CAS
  issued_at,
  not_before,
  expires_at,
  query_count,
  max_queries?,
  terminal_kind,                     // ACCEPTED|VOID
  terminal_record_seq,
  consumed_at,
  revoked_at,
  approval_id,
  evidence_hash,
  signature
}
```

### 4.4 状态机

```text
ISSUED
  │ activate (commit)
  ▼
ACTIVE
  ├─ query → ACTIVE (query_count+1)
  ├─ complete → CONSUMED (terminal ACCEPTED)
  ├─ void → CONSUMED (terminal VOID)
  ├─ expire → EXPIRED
  └─ revoke → REVOKED

CONSUMED/EXPIRED/REVOKED
  └─ no new terminal; read existing terminal only
```

### 4.5 状态转换表

| 当前 | 事件 | 前置 | 下一状态 | 持久化 |
|---|---|---|---|---|
| ISSUED | activate | 签名/审批有效 | ACTIVE | status/version |
| ACTIVE | query | scope/beneficiary/key 有效 | ACTIVE | query_count |
| ACTIVE | complete | 无终态、key active、未过期 | CONSUMED | terminal + consumed_at + version |
| ACTIVE | void | 无终态、key active、未过期 | CONSUMED | terminal + consumed_at + version |
| ACTIVE | expire | now >= expires_at | EXPIRED | status/version |
| ACTIVE | revoke | 治理授权 | REVOKED | status/version |
| CONSUMED | query | — | CONSUMED | 返回既有终态 |
| EXPIRED/REVOKED | terminal | — | 不变 | 拒绝 |

### 4.6 并发规则

| 场景 | 结果 |
|---|---|
| 同 Grant 并发 complete | 一个事务成功；另一个 `GRANT_CONSUMED` + 既有终态 |
| 同 Grant 并发 complete/void | 一个终态；另一个 `CONFLICT_TERMINAL` |
| query 后 complete | query 不消费；complete 成功 |
| 请求超时后重试 | 已终态则幂等；未终态则重试 |
| 事务失败后重试 | Grant 未消费；可重试 |
| 到期与 terminal 并发 | 原子比较；先到期则拒绝，先提交则有效 |
| 撤销与 terminal 并发 | 先撤销则拒绝，先 terminal 则终态有效、撤销仅审计 |

**关键**：Grant 状态、终态、event_id、last_seq、审计同一事务；不存在“query 消耗后无法 complete”的路径。

---

## 5. V32-2 Atomic Grant Consumption

### 5.1 错误模型

| 错误 | 原因 | 协议防护 |
|---|---|---|
| Grant 先消费、终态未提交 | 分两个事务/先 update grant | 同一事务；失败回滚 |
| 终态先提交、Grant 未消费 | 分两个事务/遗漏 | 同一事务；Grant CAS 与终态同提交 |
| 并发重放 | 两个事务都读到 ACTIVE | Grant 行锁 + `version` CAS；唯一终态 |
| 响应丢失 | 客户端重试 | event_key 查询幂等；Grant 已消费但终态匹配 |

### 5.2 原子事务契约

```text
BEGIN IMMEDIATE / SERIALIZABLE
  1. lock registry_state row
  2. lock producer row
  3. lock grant row (if recovery)
  4. lock key row
  5. validate registry mode/gate/restore_epoch
  6. validate producer status/epoch
  7. validate key status/version
  8. validate grant status/version/scope/expiry/revoked/terminal
  9. validate expected_last_seq
 10. validate event_key/event_id/identity
 11. update grant status=CONSUMED, version=version+1,
     terminal_kind, terminal_record_seq, consumed_at
 12. insert/update event ledger terminal
 13. insert/update event_id index
 14. update producer.last_terminal_seq
 15. insert audit
COMMIT
```

### 5.3 线性化点

**线性化点 = 事务提交**。

- 提交前：Grant 仍 ACTIVE；终态不可见；崩溃回滚。
- 提交后：Grant CONSUMED；终态、event_id、last_seq、审计同时可见。
- 响应丢失：客户端重试读 event_key；终态存在则幂等。

### 5.4 CAS/锁条件

```text
UPDATE recovery_grant
SET status='CONSUMED', version=version+1, ...
WHERE grant_id=? AND status='ACTIVE' AND version=?
```

- rowcount 必须为 1；否则 abort；
- `event_ledger` PK `(registry_id,producer_id,seq)`；
- `event_id` UNIQUE `(registry_id,producer_id,event_id)`；
- `producer.last_terminal_seq = expected_last_seq` 条件更新；
- 唯一约束冲突 → abort。

### 5.5 隔离级别

- 最低 `SERIALIZABLE` 或等价的 `BEGIN IMMEDIATE` + 行锁；
- 不允许 `READ COMMITTED` 下“先查后写”；
- SQLite 使用单写者/WAL 时，写事务天然串行；仍需唯一约束与版本 CAS；
- 不能把“数据库事务”当作唯一保证；必须同时有约束与 CAS。

---

## 6. V32-3 Complete atomic_admit Contract

### 6.1 输入

```text
atomic_admit({
  op: submit|void|recovery_complete|governance_void,
  registry_id, restore_epoch,
  registry_mode_version,
  producer_id, producer_version, producer_seq, expected_last_seq,
  key_id, key_version,
  producer_epoch, lease_id?,
  event_id, body_sha256,
  terminal: ACCEPTED|VOID,
  grant_id?, grant_version?, allowed_terminal?,
  approval_id?, approval_version?, actor?, reason_hash?, evidence_hash?,
  request_nonce, attempt_id?
}) -> {
  outcome: ACCEPTED|VOID|IDEMPOTENT|REJECTED|STATE_CHANGED|CONFLICT,
  fault_id?, record_seq?, new_last_seq?,
  rejection_code?, state_version?
}
```

### 6.2 预检查 vs 原子复核

| 层 | 内容 | 能否授权写入 |
|---|---|---|
| 请求预检查 | 格式、字段、签名、初步 key/registry 存在性 | **否** |
| 原子事务内复核 | 所有授权状态 + 版本/CAS + 终态 | **是** |
| 事务提交 | 终态/索引/seq/grant/审计 | 线性化点 |
| 提交后响应 | 幂等查询/返回 | 不改变状态 |

### 6.3 事务内验证

| 状态 | 验证 |
|---|---|
| Registry mode/gate | 正常；非 recovery gate |
| restore_epoch | 等于当前 |
| Producer | active，未删除 |
| producer_epoch/lease | 新写入等于 current；lease 有效 |
| key | active/retired 规则；版本匹配；未 revoked/unverified |
| event_key | 不存在或同身份幂等 |
| event_id | 不存在或同 key；无跨 seq 冲突 |
| expected_last_seq | 等于 last_terminal_seq |
| Grant | ACTIVE、scope、beneficiary、version、未过期、未撤销、未消费 |
| 审批 | approval 有效、scope 匹配（治理） |
| 终态 | 无既有 ACCEPTED/VOID |
| fault/record | 唯一分配 |
| 审计 | 同事务写入 |

### 6.4 TOCTOU 处理

| 并发变化 | 结果 |
|---|---|
| key 在预检查后 revoke | 事务复核失败 `KEY_REVOKED`；不写 |
| Producer 停用 | `PRODUCER_DISABLED`；不写 |
| restore_epoch 提升 | `RESTORE_EPOCH_CHANGED`；不写 |
| Grant 撤销 | `GRANT_REVOKED`；不写 |
| Registry 进入 recovery gate | `RECOVERY_GATE`；不写 |
| expected_last_seq 被占用 | 一个成功；另一个 `SEQ_CONFLICT`/幂等 |

### 6.5 输出语义

- `ACCEPTED`：新终态；
- `VOID`：新终态；
- `IDEMPOTENT`：同不可变身份既有终态；
- `REJECTED`：永久拒绝（冲突/权限）；
- `STATE_CHANGED`：预检查后状态变化；客户端必须重新读取，不得盲目重试旧请求；
- `CONFLICT`：终态/seq/event_id 冲突；
- `RETRYABLE_BUSY`：仅数据库忙/锁冲突；可退避重试，不改变语义。

---

## 7. V32-4 VOID Verifiability

### 7.1 事实分层

| 事实 | 谁知道 | 签名能证明 | Registry 能否验证 |
|---|---|---|---|
| 本地存在 inflight | Producer | 只能证明“客户端声明” | **否** |
| inflight 未被篡改 | Producer | 只能证明摘要一致 | **否** |
| seq 是 last+1 | Registry | 签名覆盖 seq | **是** |
| 无既有终态 | Registry | — | **是** |
| key active | Registry | 签名持有 | **是** |
| body/event_id 不可变 | Registry/账本 | 签名+hash | **是**（新写入时） |

### 7.2 五个问题的回答

1. **Registry 不持久化 inflight，正常 VOID 是否安全？**  
   **是**。正常 VOID 是“对 `last+1` 未终态 seq 的主动放弃”，不是对本地 inflight 的证明。它只产生 VOID 终态，不创建业务记录；原子竞争保证不会与 ACCEPTED 双终态。
2. **`inflight_digest` 是否有独立安全意义？**  
   **没有**。它只能作为客户端审计/关联字段；Registry 不能据此证明本地状态。不得用它授权。
3. **正常 VOID 是否必须基于 Registry 已登记的 admission？**  
   **不必须**。Registry 可验证的是 `seq=last+1`、无终态、active key；这足以安全执行 VOID。若产品要求“必须先提交过”，需增加独立的 `SUBMIT_INTENT` 状态，不能由 digest 冒充。
4. **从未提交 Registry 的 seq 是否只能治理 VOID？**  
   **技术安全上不必**：正常 VOID 可作为 burn。若产品政策禁止 burn，则必须治理；这是产品政策，不是协议安全结论。
5. **如何防止 ACCEPTED 与 VOID 双终态？**  
   同一 `atomic_admit` 事务 + 唯一 `event_key` 终态 + 终态 CAS；先提交者赢，后到者返回既有终态/冲突。

### 7.3 协议定义

- 正常 VOID 允许：active key、`seq=last+1`、无终态、签名绑定 event_id/body_sha256；
- 不要求 Registry 持久化 inflight；
- `inflight_digest` 可选，仅审计；
- 治理 VOID 用于：非 next seq、Producer 丢失/损坏、政策禁止 burn；
- 终态不可撤销。

### 7.4 安全边界

- 正常 VOID 可能“烧掉”一个本可提交的 seq；这是可用性/产品政策风险，不是双终态风险；
- 若业务不能接受 burn，必须在 ADR 中规定正常 VOID 需要治理审批，或引入 `SUBMIT_INTENT`；
- 不得声称 Registry 已验证本地 inflight。

---

## 8. V32-5 Precheck and Atomic Decision

### 8.1 两层

**A. 预检查层（快速拒绝，不授权）**

- 结构/字段；
- 签名格式；
- registry_id 提示；
- key 初步存在；
- 速率/大小限制；
- 只读查询的初步过滤。

**B. 原子决策层（唯一授权）**

- 在 B-1 事务内重验所有状态；
- 版本/CAS；
- 决定终态/幂等/拒绝；
- 原子写终态、索引、seq、Grant、审计。

### 8.2 唯一服务端顺序

```text
1. 请求预检查（不授权）
2. 开启原子事务
3. Registry mode / recovery gate
4. registry_id + restore_epoch
5. Producer 状态
6. producer_epoch / lease
7. key 状态 + key_version
8. event_key 存在性
9. 不可变身份完全匹配
10. Grant（如有）：status/version/scope/expiry/revoked/consumed
11. expected_last_seq
12. event_id 唯一索引
13. 终态决定
14. 写终态/索引/seq/Grant/审计
15. COMMIT
16. 响应/幂等查询
```

### 8.3 查询与写入

| 类型 | 规则 |
|---|---|
| 写 | 必须原子决策；预检查不授权 |
| 读（普通） | 只读事务；检查 gate/registry/producer/key；不自动 submit |
| 读（旧 epoch） | 允许旧 epoch，但必须 gate 正常、registry 匹配、producer active、key active/retired；revoked/unverified 拒绝 |
| 查询 missing | 不自动 submit；仅返回状态 |
| 冲突 | `STATE_CHANGED`/`CONFLICT`；重新读取，不盲目重试 |

---

## 9. Concurrency and Crash Counterexamples

| # | 反例 | 预期 | 保证 |
|---|---|---|---|
| 1 | Grant query 后 complete | query 不消费；complete 成功 | Grant ACTIVE |
| 2 | 同 Grant 并发 complete | 一个成功；另一个幂等/GRANT_CONSUMED | 行锁+CAS |
| 3 | 同 Grant complete vs void | 一个终态；另一个冲突 | 唯一终态 |
| 4 | Grant 消费后事务崩溃 | 回滚；Grant 仍 ACTIVE | 同事务 |
| 5 | 终态提交后响应丢失 | 重试返回既有终态 | event_key 幂等 |
| 6 | Grant 到期与 terminal 并发 | 先到期拒绝；先提交有效 | 事务内比较 |
| 7 | Grant 撤销与 terminal 并发 | 先撤销拒绝；先提交有效 | 版本 CAS |
| 8 | key revoke 与写入并发 | 先 revoke 则拒绝；先提交则终态有效 | 事务内 key 版本 |
| 9 | Producer 停用与写入并发 | 先停用拒绝 | producer 版本 |
| 10 | restore_epoch 提升与写入并发 | 先提升拒绝 | registry 版本 |
| 11 | recovery gate 与写入并发 | gate 先则拒绝 | registry mode |
| 12 | 两请求同 expected_last_seq | 一胜；另一冲突/幂等 | last CAS |
| 13 | 正常 VOID 无本地 inflight | 允许 burn；审计 | 服务端只验证 seq/terminal |
| 14 | VOID 与 ACCEPTED 并发 | 一终态 | 原子事务 |
| 15 | 同 event_id 不同 seq 并发 | 一胜一冲突 | 唯一索引 |
| 16 | query missing + gate | 不 submit | 查询只读 |

---

## 10. Database and Transaction Requirements

### 10.1 约束

- `event_ledger` PK `(registry_id,producer_id,producer_seq)`；
- `event_ledger` UNIQUE `(registry_id,producer_id,event_id)`；
- `event_ledger.terminal IN ('ACCEPTED','VOID')`；
- `producer.last_terminal_seq` 条件更新；
- `recovery_grant` PK `grant_id`；UNIQUE `(registry_id,producer_id,seq,event_id)`；
- `recovery_grant.status` 枚举；`version`；
- `event_id` 唯一索引与 ledger 同表/同事务；
- `fault_id`/`record_seq` 唯一序列；
- audit append-only。

### 10.2 事务

- SQLite `BEGIN IMMEDIATE` 或 SERIALIZABLE；
- 单写者/WAL；
- `busy_timeout` + 有限重试；
- 行锁顺序：registry_state → producer → grant → key → event；
- 不允许在事务内做外部 I/O/人工审批调用。

### 10.3 提交后

- 响应丢失：event_key 查询；
- 客户端重试：同身份幂等；异身份冲突；
- Grant 已消费：同终态返回；异终态拒绝。

---

## 11. State Machines and Sequence Diagrams

### 11.1 Grant

```text
ACTIVE --query--> ACTIVE
ACTIVE --complete--> CONSUMED(ACCEPTED)
ACTIVE --void--> CONSUMED(VOID)
ACTIVE --expire--> EXPIRED
ACTIVE --revoke--> REVOKED
CONSUMED/EXPIRED/REVOKED --terminal--> reject (except existing)
```

### 11.2 Event

```text
EMPTY -> INFLIGHT -> ACCEPTED/VOID -> next
```

### 11.3 Sequence: recovery complete

```text
Producer -> Registry: recovery(complete, grant_id, identity, nonce)
Registry: precheck
Registry: BEGIN; lock grant/producer/key; validate; UPDATE grant CONSUMED; INSERT terminal; UPDATE last; audit; COMMIT
Registry -> Producer: ACCEPTED/fault_id
Producer: retry same identity -> Registry returns existing
```

### 11.4 Sequence: complete vs void

```text
Request A complete ─┐
                    ├─ atomic transaction -> one terminal
Request B void ─────┘
Loser: existing terminal / conflict
```

---

## 12. Minimal Test Plan

### 12.1 正常

- grant query then complete;
- grant query then void;
- normal void burn;
- idempotent retry.

### 12.2 并发

- same grant complete×2;
- complete vs void;
- key revoke vs write;
- producer disable vs write;
- restore_epoch vs write;
- gate vs write;
- same expected_last_seq;
- event_id collision.

### 12.3 故障

- crash before commit;
- crash after commit before response;
- grant consume rollback;
- audit rollback;
- DB busy.

### 12.4 恢复/撤销

- grant expiry vs terminal;
- grant revoke vs terminal;
- key revoked recovery;
- VOID after accepted;
- ACCEPT after void;
- ledger/index mismatch.

### 12.5 验收

- no double terminal;
- no grant double consume;
- no seq gap;
- no event_id duplicate;
- audit atomic;
- query never auto-submit.

---

## 13. Residual Risks and External Dependencies

1. Exact clone same seq/body: G2 still not absolute.
2. DB+restore_epoch consistent rollback: no external anchor.
3. Same UID key protection: platform/C2-F.
4. F1/F3 FD escape: B-1/OS.
5. Event never persisted: unrecoverable.
6. Registry data loss: idempotency unprovable.
7. Cross-registry dual write: no global uniqueness.
8. Governance role/approval model undefined.
9. Normal VOID burn policy is product decision.
10. External anchor not deployed in PoC.

---

## 14. V3.2 Delta Summary

| 项 | V3.1 | V3.2 |
|---|---|---|
| Grant query/terminal | max_uses=1 矛盾 | 会话式：query 不消费，terminal 一次 |
| Grant consumption | 未明确 | 同事务 + CAS + 线性化点 |
| atomic_admit | 参数不完整 | 覆盖 gate/restore/producer/key/grant/approval/seq/event |
| Normal VOID | 要求本地 inflight | 服务端只验证 seq/terminal；inflight_digest 非安全 |
| Precheck | 未分层 | 预检查不授权；原子层唯一授权 |
| TOCTOU | 未明确 | 版本/CAS；状态变化确定结果 |
| Readiness | READY_FOR_ADR | 可进入 ADR 接受审查；非实现 |

---

## 15. Readiness Verdict

| 状态 | 裁决 | 理由 |
|---|---|---|
| `READY_FOR_ADR_DRAFTING` | **YES** | 五项语义已明确，可起草 ADR |
| `READY_FOR_ADR_ACCEPTANCE` | **YES（条件式）** | 关键授权边界/原子契约明确；ADR 需记录 VOID burn 政策、治理角色、外部锚 |
| `READY_FOR_IMPLEMENTATION` | **NO** | B-1/C2-F/治理/测试/外部锚未满足 |

**是否结束协议层反复扩写？**  
**是**。五项问题已到可实现契约层；继续扩写只会重复。后续应进入 ADR 决策与 B-1 设计，不再新增协议分支。

**PES v3 是否仍首选？**  
**是**。无结构性反例；A/B/C 无法同时满足 G1/G2；PES v3.2 是当前最自洽候选。

---

## 16. ADR Drafting Requirements

ADR 必须明确：

1. Grant 会话式模型与状态机；
2. Grant 消费/终态同事务；
3. `atomic_admit` 输入/输出/错误/线性化点；
4. 正常 VOID 的 burn 政策（允许/需治理）；
5. `inflight_digest` 不是安全证据；
6. restore_epoch 与 key 状态复核；
7. 治理角色/审批/审计；
8. 外部锚是否引入；
9. B-1 依赖与验收；
10. 残余风险。

**需项目治理负责人单独批准**：

- 正常 VOID 是否允许 burn；
- recovery authority 角色与审批；
- restore_epoch 外部锚方案；
- B-1 优先级/实现授权；
- C2-F 威胁模型与批准。

---

## 17. Delivery Integrity and Authorization Compliance

- 本报告只新增 `reports/B2_PES_V3_2_ATOMIC_AUTHORIZATION_AND_RECOVERY_REVIEW.md`；
- 未修改 `10_POC_EXECUTION_SPEC.md`、正式规范、ADR、Manifest、实施计划、源码或测试；
- 未执行 PoC-1B、迁移、SQL、实际恢复或测试；
- 未执行 Git 操作；Git 工作区保持原状；
- 未改变 B-1/B-2/C2-F 门禁；
- 未宣布 C2-F 批准或 PoC-1B 可执行；
- 本报告不是正式 ADR，不自动转化为项目决策。

**结束。**
