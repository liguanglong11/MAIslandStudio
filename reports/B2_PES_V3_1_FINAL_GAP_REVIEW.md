# MAIsland PoC-1B — B-2 PES v3.1 最终差异闭环审查

**文档性质**：差异审查与协议语义补齐；不是正式 ADR、不是安全验收结论。  
**基础**：`B2_TECHNICAL_DECISION_REPORT_FINAL_CANDIDATE.md`  
**日期**：2026-12-13  
**门禁**：B-1 Blocking；B-2 Blocking；C2-F 未批准；PoC-1B 禁止执行。

> **证据标记**  
> **[事实]** 已有材料/测试直接支持。  
> **[分析]** 由协议语义推导，尚未实现验证。  
> **[假设]** 方案成立所依赖、当前未验证的前提。  
> **[待验证]** 必须通过实现/测试/平台验证。

---

## 0. 最终结论

| 项 | 结论 |
|---|---|
| D1 event_id 唯一索引与终态原子性 | **ACCEPT + MODIFY**：必须在同一原子事务内完成；禁止独立预预留。 |
| D2 key 注册与 inflight 接管权限分离 | **MODIFY**：新 active key 不自动获得旧 inflight 权限；必须 recovery grant。 |
| D3 NOT_FOUND 与 Registry 恢复状态区分 | **MODIFY**：引入七态查询结果；query 永不自动 submit。 |
| D4 restore_epoch 与 key 状态分离 | **MODIFY**：restore_epoch 默认只废止旧 epoch/lease/grant；key 状态需独立复核，无法证明则 `UNVERIFIED`，不自动全量撤销。 |
| D5 正常 VOID 与治理 VOID | **MODIFY**：正常 VOID 必须有本地 inflight；从未提交 seq 只能治理 VOID；终态不可撤销。 |
| D6 操作签名载荷完整性 | **MODIFY**：补齐 restore_epoch、grant、reason/evidence、server 计算 body hash 等字段。 |
| D7 旧 epoch/key/恢复门禁统一判定顺序 | **ACCEPT + MODIFY**：给出唯一服务端顺序；旧 epoch 只读也必须通过门禁与 key 检查。 |
| D8 event_id 预留时点与并发 | **MODIFY/REJECT 独立 reservation**：不设持久化预预留；event_id 绑定与终态同事务。 |

**最终判定：`READY_FOR_ADR`（条件式）**。

- 协议语义已足以进入 ADR 起草；
- 不是 `READY_FOR_IMPLEMENTATION`；
- ADR 必须写入 B-1 原子契约、治理角色、restore_epoch 外部锚要求、key 状态复核规则与残余风险；
- B-1、B-2、C2-F 门禁不变。

---

## 1. D1 — event_id 唯一索引与终态原子性

### 1.1 结论

**ACCEPT + MODIFY**。ChatGPT 的原子性要求成立；但“独立 reservation 状态”不成立，必须把 event_id 绑定纳入同一个原子 admission 事务。

### 1.2 必须同事务更新的对象

| 对象 | 是否同事务 | 说明 |
|---|---|---|
| event_key 终态（ACCEPTED/VOID） | 是 | ledger 唯一终态 |
| `(registry_id,producer_id,event_id)` 索引 | 是 | 与终态绑定，不能先预留后提交 |
| `last_terminal_seq` | 是 | 只能与终态一起推进 |
| `fault_id/record_seq` | 是（ACCEPTED） | 与 ACCEPTED 同事务分配 |
| 审计记录 | 是 | ACCEPTED/VOID/治理审计同事务 |
| VOID 治理审计 | 是 | 治理授权与 VOID 同事务 |
| 回复/幂等结果 | 由终态派生 | 不在终态前持久化“成功” |

### 1.3 事务模型

```text
BEGIN ATOMIC ADMISSION
  1. 校验 registry mode / restore_epoch / ledger_complete
  2. 锁定 producer 行
  3. 校验 seq == last_terminal + 1
  4. 查 event_key
  5. 查 event_id 索引
  6. 冲突则 ABORT（不写任何对象）
  7. 分配 record_seq/fault_id（仅 ACCEPTED）
  8. INSERT event ledger 终态
  9. INSERT/UPDATE event_id 索引（BOUND 或 VOIDED）
 10. UPDATE producer.last_terminal_seq
 11. INSERT audit
COMMIT
```

**禁止**：

- 先插入 event_id 索引、后提交 ledger 的两阶段预预留；
- 先分配 fault_id、后写 ledger；
- 先推进 last_terminal、后写审计；
- 任何“部分提交后修复”的路径。

### 1.4 部分提交反例

| 反例 | 结果 |
|---|---|
| event_id 索引插入后崩溃，ledger 未写 | 事务回滚，索引消失；无孤儿 |
| ledger 写后崩溃，last 未推进 | 事务回滚；无半终态 |
| last 推进后崩溃，审计未写 | 事务回滚；审计与终态同生共死 |
| 两个并发同 event_id 不同 seq | 唯一索引只允许一个；另一个 ABORT；无双终态 |
| VOID 审计写后崩溃 | 事务回滚；无“已 VOID 无审计” |

### 1.5 B-1 必须提供的契约

```text
atomic_admit(
  registry_id, producer_id, expected_last_seq,
  event_key, immutable_identity,
  terminal: ACCEPTED | VOID,
  event_id, body_sha256,
  audit_record
) -> { outcome, fault_id?, record_seq?, new_last_seq }
```

保证：

- 单事务、全有或全无；
- 对同一 producer 串行化（至少 serializable）；
- 唯一约束冲突必须 abort，不得静默覆盖；
- 失败不得推进 `last_terminal_seq`；
- 审计与终态同事务；
- 返回可线性化结果。

---

## 2. D2 — key 注册与 inflight 接管权限分离

### 2.1 结论

**MODIFY**。新 key 注册为 active **不等于**获得旧 inflight 的接管权限；必须显式 recovery grant。

### 2.2 权限矩阵

| 操作 | active key | retired key | revoked key | 新 active key + grant |
|---|---|---|---|---|
| 创建新 seq | ✅ | ❌ | ❌ | ❌（grant 不允许新 seq） |
| 查询既有 inflight | ✅ | ✅ | ❌ | ✅（scope 内） |
| 重试/完成既有 inflight | ✅ | ❌ | ❌ | ✅（scope 内） |
| 历史只读 | ✅ | ✅ | ❌ | ✅（scope 内） |
| 接管旧 inflight | 自动？**否** | 否 | 否 | ✅ 仅 grant |
| 轮换 key | 旧 active 签名 | ❌ | ❌ | 治理 grant |

### 2.3 recovery grant 数据模型

```text
recovery_grant {
  grant_id,
  issuer,                    // producer_recovery_authority
  issuer_key_id,
  beneficiary_key_id,
  registry_id,
  producer_id,
  producer_seq,
  event_id,
  body_sha256,
  allowed_actions: query|complete|void,
  issued_at,
  expires_at,
  max_uses: 1,
  used_at,
  approval_id,
  evidence_hash,
  signature
}
```

规则：

- 受益者必须是同一 producer 的 active key；
- 精确绑定 `event_key + event_id + body_sha256`；
- 只能用于未终态 seq；
- 单次消费；使用后 `used_at` 与审计同事务；
- 不能用于新 seq；
- 过期/已用/scope 不符 → `GRANT_INVALID`；
- 签发者/审批 ID/证据必须可审计；
- 旧 revoked key 不能借 grant 恢复写权。

### 2.4 反例

| 反例 | 结果 |
|---|---|
| 新 key active，无 grant，提交旧 seq | `RECOVERY_GRANT_REQUIRED` |
| grant 绑定 seq A，提交 seq B | `GRANT_SCOPE_MISMATCH` |
| grant 一次用完后重放 | `GRANT_CONSUMED` |
| grant 受益 key 被撤销 | `GRANT_INVALID` |
| 旧 revoked key 使用 grant | `KEY_REVOKED` |
| grant 过期后旧 inflight | 重新申请/治理；不自动写 |

---

## 3. D3 — NOT_FOUND 与 Registry 恢复状态区分

### 3.1 结论

**MODIFY**。仅返回 `NOT_FOUND` 不足以决定重试；必须返回 registry/ledger/gate 上下文。

### 3.2 查询结果状态

| 状态 | 含义 | 允许 submit？ |
|---|---|---|
| `NEVER_SUBMITTED` | ledger 完整，seq=last+1，无记录 | ✅ 正常模式 |
| `NOT_FOUND` | ledger 完整，查询目标无记录 | 仅当 seq=last+1 且正常模式；否则 ❌ |
| `LEDGER_INCOMPLETE` | ledger 缺失/校验失败 | ❌ |
| `RECOVERY_GATE` | Registry 恢复门禁未完成 | ❌ |
| `REGISTRY_MISMATCH` | registry_id/restore_epoch 不符 | ❌ |
| `INDEX_INCONSISTENT` | event_id 索引与 ledger 不一致 | ❌ |
| `ACCEPTED/VOID` | 终态存在 | 幂等/冲突，不新写 |

### 3.3 规则

- `query` 永不自动 submit；
- 只有显式 `submit` 且状态为 `NEVER_SUBMITTED/NOT_FOUND` 才可重试；
- `LEDGER_INCOMPLETE/RECOVERY_GATE` 下的 missing 一律不得解释为“未提交”；
- `INDEX_INCONSISTENT` 必须 fail-closed + 人工重建；
- 查询响应必须包含 `ledger_complete`、`recovery_gate`、`registry_id`、`restore_epoch`、`last_terminal_seq`、`event_key`、`outcome`。

### 3.4 反例

| 反例 | 正确行为 |
|---|---|
| ledger 丢失，query missing | `LEDGER_INCOMPLETE`，拒绝 submit |
| recovery gate 中，query missing | `RECOVERY_GATE`，拒绝 |
| restore_epoch 不符 | `REGISTRY_MISMATCH`，拒绝 |
| 索引有、ledger 无 | `INDEX_INCONSISTENT`，人工 |
| ledger 完整，seq=last+1 无记录 | `NEVER_SUBMITTED`，允许 submit |

---

## 4. D4 — restore_epoch 与 key 状态分离

### 4.1 结论

**MODIFY**。restore_epoch 提升默认废止**旧 producer_epoch/lease/recovery grant**，不自动撤销全部 key；但 key 状态必须独立复核。

### 4.2 恢复时废止对象

| 对象 | 默认处理 |
|---|---|
| 旧 `producer_epoch` | 废止 |
| 旧 lease | 废止 |
| 旧 recovery grant | 废止 |
| 旧 key 本身 | **不自动撤销** |
| key 状态 | 独立复核；无法证明则 `UNVERIFIED` |

### 4.3 key 状态复核

- key registry 必须带 `key_status_epoch`/审计链；
- 若 key registry 不在回滚范围或可外部校验：保留 active/retired/revoked；
- 若 key registry 与数据一起回滚、无法证明当前状态：所有 key 标 `UNVERIFIED`，禁止写入，直到治理复核；
- 不把 `UNVERIFIED` 当作 revoked；也不当作 active；
- `UNVERIFIED` 是恢复期临时状态，不是永久 key 状态；必须由治理复核转回 active/retired/revoked；
- 复核完成后恢复原状态或明确撤销。

### 4.4 为什么不能只靠 restore_epoch

- restore_epoch 只证明“Registry 数据代际变了”；
- 它不证明 key 撤销记录没有被回滚；
- 若 key 撤销被回滚，攻击者可利用“看似 active”的旧 key；
- 因此必须分离：代际授权失效 + key 状态独立可信复核。

### 4.5 反例

| 反例 | 结果 |
|---|---|
| restore_epoch 提升，key 状态可外部验证 | key 保留原状态 |
| restore_epoch 提升，key 撤销记录可疑 | key `UNVERIFIED`，禁止写 |
| 旧 grant 在恢复后重放 | `GRANT_STALE` |
| 旧 lease 在恢复后写入 | `STALE_EPOCH` |
| 管理员直接把所有 key 撤销 | 过度；需审计/治理，不是默认 |

---

## 5. D5 — 正常 VOID 与治理 VOID

### 5.1 结论

**MODIFY**。正常 VOID 必须有本地 inflight；从未提交的 seq 只能治理 VOID；终态不可撤销。

### 5.2 正常 VOID

| 项 | 规则 |
|---|---|
| 发起者 | 当前 active key（或恢复 grant） |
| 绑定 | `event_key + event_id + body_sha256` |
| 本地 inflight | **必须存在**；请求携带 inflight 摘要 |
| 序号 | 必须 `last_terminal+1` |
| 已 ACCEPTED | 拒绝 `ALREADY_ACCEPTED` |
| 已 VOID | 幂等 `SEQ_VOIDED` |
| reason | `reason_code + reason_hash + 证据指针` |
| 可撤销 | **否** |
| 原子性 | 与 ACCEPTED 同一事务竞争 |

### 5.3 治理 VOID

| 项 | 规则 |
|---|---|
| 发起者 | `producer_recovery_authority` + 治理审批 |
| 适用 | key revoked、状态损坏、Producer 永久丢失 |
| 从未提交 seq | **允许**，但必须有恢复证据/审批；不能由普通 Producer 发起 |
| 绑定 | 已知则绑定完整身份；未知则绑定 seq + 证据 |
| 审批 | `approval_id`、actor、reason、evidence_hash |
| 可撤销 | **否** |
| 审计 | 必须与 VOID 同事务 |
| 已终态 | 禁止覆盖 |

### 5.4 原子竞争

- 同一 seq 的 ACCEPTED/VOID 在 B-1 同一原子边界；
- 先到者终态；
- 后到者返回 `ALREADY_ACCEPTED`/`SEQ_VOIDED`；
- 管理员不得覆盖终态。

### 5.5 反例

| 反例 | 结果 |
|---|---|
| 正常 VOID 无 inflight | `NO_INFLIGHT`，拒绝 |
| 正常 VOID 从未提交 seq | 拒绝；需治理 |
| 已 ACCEPTED 后治理 VOID | `ALREADY_ACCEPTED` |
| VOID 后重新 submit | `SEQ_VOIDED` |
| VOID 与 submit 并发 | 一终态 |

---

## 6. D6 — 操作签名载荷完整性

### 6.1 结论

**MODIFY**。原表字段不完整；必须补齐 restore_epoch、grant、reason/evidence、server 计算 body hash、lease 权威 epoch 等。

### 6.2 通用规则

- Registry 必须接收实际 payload 并自行计算 `body_sha256`；不得信任客户端 hash。
- 签名覆盖 `JCS({op,...})`；payload 作为独立字段传输。
- `reason_hash` 必须对应完整 reason/evidence 的 canonical bytes；治理证据可外部存储，但 hash 与指针必须签名。
- `nonce` 只防传输重放；业务幂等由永久账本决定。
- 客户端 `epoch` 是“已知/声明值”，服务器权威值另行返回；不能用客户端值授权。

### 6.3 操作字段

| 操作 | 签名覆盖的关键字段 |
|---|---|
| `submit` | op, registry_id, restore_epoch, producer_id, key_id, seq, client_epoch, event_id, body_sha256, attempt_id, nonce, requested_at |
| `query` | op, registry_id, restore_epoch, producer_id, key_id, seq, event_id, nonce, requested_at |
| `void` | op, registry_id, restore_epoch, producer_id, key_id, seq, client_epoch, event_id, body_sha256, inflight_digest, reason_code, reason_hash, evidence_hash, approval_id?, grant_id?, nonce, requested_at |
| `lease` | op, registry_id, restore_epoch, producer_id, key_id, known_epoch, last_terminal_seq, nonce, requested_at |
| `rotate_key` | op, registry_id, restore_epoch, producer_id, old_key_id, new_key_id, new_public_key, approval_id?, nonce, requested_at |
| `revoke_key` | op, registry_id, restore_epoch, producer_id, key_id, reason_hash, approval_id, actor, nonce, requested_at |
| `recovery` | op, registry_id, restore_epoch, producer_id, new_key_id, seq, event_id, body_sha256, grant_id, allowed_action, nonce, requested_at |
| `governance_void` | op, registry_id, restore_epoch, producer_id, seq, event_id?, body_sha256?, approval_id, actor, reason_hash, evidence_hash, nonce, requested_at |

### 6.4 grant / lease 细节

- recovery grant 必须由签发者签名，包含 `grant_id/issuer/beneficiary/scope/actions/expiry/max_uses=1`；
- Registry 验证 grant 签名、状态、scope、单次消费；
- lease 请求的 `known_epoch` 只用于一致性提示；服务器返回权威 epoch；
- 旧 epoch 只读查询也必须签名，且通过 registry gate、producer、key 状态检查。

---

## 7. D7 — 统一判定顺序

### 7.1 结论

**ACCEPT + MODIFY**。需要唯一顺序，且旧 epoch 只读不能绕过门禁。

### 7.2 服务端顺序

```text
1. 解析请求 / 验签（key_id 对应公钥）
2. Registry 模式与 recovery gate
   - LEDGER_INCOMPLETE / RECOVERY_GATE → 仅治理只读
3. registry_id + restore_epoch 匹配
4. Producer 存在且未删除
5. Producer 状态（active/revoked/lost）
6. producer_epoch：
   - 新写入：必须等于 current_epoch
   - 只读：允许旧 epoch，但必须继续步骤 7
7. key 状态：
   - active：读写
   - retired：只读 + 既有 event_key 查询
   - revoked/unverified：拒绝（治理例外）
8. event_key 是否存在
9. 不可变身份是否完全匹配
10. 终态/幂等/冲突/新写入
```

### 7.3 关键保证

- 旧 epoch 只读也必须通过 2/3/4/7；
- revoked key 即使 epoch 旧也拒绝；
- recovery gate 中任何 missing 都不能触发新写；
- registry mismatch 不返回 ledger 内容；
- 索引/ledger 不一致 fail-closed。

### 7.4 反例

| 反例 | 结果 |
|---|---|
| 旧 epoch + revoked key + query | 拒绝 |
| recovery gate + missing + submit | 拒绝 |
| 正确 epoch + revoked key + submit | 拒绝 |
| 旧 epoch + retired key + 既有 event | 只读返回 |
| 旧 epoch + active key + 新 seq | `STALE_EPOCH` |
| registry mismatch + query | `REGISTRY_MISMATCH` |

---

## 8. D8 — event_id 预留时点与并发

### 8.1 结论

**MODIFY；拒绝独立持久化 reservation**。event_id 在 Registry 原子 admission 内与终态同时绑定，不设长期 RESERVED 状态。

### 8.2 生命周期

| 阶段 | event_id 状态 |
|---|---|
| 本地 inflight | 本地记录，不具有权威性 |
| Registry admission 事务内 | 事务内检查/插入，未提交不可见 |
| ACCEPTED | `BOUND` 永久 |
| VOID | `VOIDED` 永久 |
| 事务失败 | 无状态（回滚） |
| ledger 重建 | 从终态重建；不一致则 fail-closed |

### 8.3 并发规则

- 唯一约束 `(registry_id,producer_id,event_id)`；
- 两个不同 seq 同 event_id 并发：一个提交成功，另一个 `AMBIGUOUS_EVENT_ID`；
- 同 seq 同 event_id/body：幂等；
- 同 seq 不同 event_id/body：冲突；
- 不允许“先预留、后慢慢提交”。

### 8.4 孤儿/恢复

- 事务回滚无孤儿；
- 索引有、ledger 无 → `INDEX_INCONSISTENT`，禁止写；
- ledger 有、索引无 → 重建索引；重建前禁止写；
- VOID 后 event_id 永久 `VOIDED`，新 seq 必须新 event_id；
- 不会因 reservation 永久阻塞；最多需要新 event_id。

### 8.5 反例

| 反例 | 结果 |
|---|---|
| 两个 seq 同 event_id 并发 | 一胜一冲突 |
| 崩溃在插入索引后、ledger 前 | 回滚，无孤儿 |
| VOID 后复用 event_id | `EVENT_ID_VOIDED` |
| 索引/ledger 不一致 | fail-closed |
| 恢复后重建 | 以 ledger 为准 |

---

## 9. 更新后的 G1–G8

| 目标 | 等级 | 条件 |
|---|---|---|
| G1 重试不重复 | 条件保证 | B-1 原子 + 永久账本 + 同状态未克隆 |
| G2 独立同内容不合并 | 收窄 | 不同 seq + 不同 event_id 才接受为独立；同 event_id 拒绝 |
| G3 崩溃恢复 | 收窄 | 仅已持久化 inflight/Registry |
| G4 克隆/回滚 | 条件/部分 | 可检测冲突 fail；一致回滚/完全克隆不可检测 |
| G5 身份分层 | 可保证 | registry/producer/key/seq/event/record |
| G6 冲突审计 | 可保证 | 账本/event_id/VOID/治理 |
| G7 B-1 | 依赖 | 原子/fencing |
| G8 可验证 | 收窄 | 范围明确 |

---

## 10. 反例汇总

| # | 反例 | 结果 |
|---|---|---|
| 1 | 同 event_id 不同 seq 并发 | 一胜一冲突；无双终态 |
| 2 | event_id 索引插入后崩溃 | 回滚；无孤儿 |
| 3 | 新 active key 无 grant 接管旧 inflight | 拒绝 |
| 4 | grant 重用/过期/scope 不符 | 拒绝 |
| 5 | query missing + recovery gate | 不 submit |
| 6 | ledger 不完整 + missing | 不 submit |
| 7 | restore_epoch 提升 + key 状态可疑 | key `UNVERIFIED` |
| 8 | 正常 VOID 无 inflight | 拒绝 |
| 9 | 治理 VOID 从未提交 seq | 允许但需审批/证据 |
| 10 | 旧 epoch + revoked key 只读 | 拒绝 |
| 11 | 旧 epoch + retired key 既有事件 | 只读 |
| 12 | VOID 后 ACCEPT | `SEQ_VOIDED` |
| 13 | ACCEPTED 后 VOID | `ALREADY_ACCEPTED` |
| 14 | 索引/ledger 不一致 | fail-closed |

---

## 11. B-1 原子接口契约

```text
atomic_admit(request) -> result
```

必须保证：

1. 单事务；
2. 对同一 `(registry_id,producer_id)` 串行化；
3. 校验 `expected_last_seq`；
4. 唯一约束 `event_key` 与 `event_id`；
5. 终态、last、fault/record、审计同事务；
6. 失败不改变任何持久状态；
7. 返回可线性化 outcome；
8. 支持 ACCEPTED/VOID 竞争；
9. 支持 `INDEX_INCONSISTENT` 检测；
10. 支持恢复门禁期间的拒绝。

---

## 12. 残余风险

1. 完全克隆同 seq/body：G2 不能绝对保证。
2. DB+restore_epoch 一致回滚：无外部锚不可检测。
3. 同 UID 私钥保护：依赖平台/C2-F。
4. F1/F3：旧 FD/后代；依赖 B-1/OS。
5. 事件未持久化：不可恢复。
6. Registry 数据丢失：永久幂等不可证明。
7. 跨 Registry 双写：无法全局唯一。
8. 治理 grant/审批模型：需项目治理定义。
9. 外部锚：当前 PoC 建议不引入，接受残余风险。
10. key 状态复核依赖外部证据；无法证明时 `UNVERIFIED` 会降低可用性。

---

## 13. 最终结论

**`READY_FOR_ADR`（条件式）**：

- D1–D8 的协议语义已闭合；
- 无结构性缺陷需要推翻 PES v3；
- 可以进入 ADR 起草，但 ADR 必须包含：
  - B-1 `atomic_admit` 契约；
  - 治理角色与 recovery grant/审批；
  - restore_epoch 外部锚与 key 状态复核；
  - event_id 不可变/唯一约束；
  - 残余风险。

**不是 `READY_FOR_IMPLEMENTATION`**：

- B-1 未实现/未关闭；
- C2-F 未批准；
- 治理主体未定义；
- 外部锚未部署；
- 未执行测试/PoC。

**建议下一步**：以本报告为输入起草 ADR；由 Human 决定治理主体、restore_epoch 外部锚方案和 B-1 优先级。不得把本结论解释为门禁通过。

**结束。**
