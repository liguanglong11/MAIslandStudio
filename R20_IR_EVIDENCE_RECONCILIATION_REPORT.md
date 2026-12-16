# R20_IR_EVIDENCE_RECONCILIATION_REPORT

**Task ID**: R20-IR-EVIDENCE-01  
**Mode**: READ-ONLY / EVIDENCE RECONCILIATION  
**Date**: 2026-12-14  
**Subject**: MAIsland B-2 PES v3 — Round 20 (FINAL-TECH-REVIEW-20)  
**Verdict**: **FAIL — R20-C2 / R20-C3 / R20-C4 声明不成立；R20-C1 仅部分成立；90 项测试数字与分组统计不符**

> 本报告仅做只读证据核验。未修改 ADR、Review Notes、verify_r20 源码、任何正式基线；未启动 PoC、SQLite 写入、迁移、恢复、WAL 或 fencing 实验；未改变任何治理状态。本报告不构成 ChatGPT 独立审查结论，也不改变 ADR DRAFT / NOT ACCEPTED 等状态。

## 0. 证据基础（只读重建）

- ADR：commit `3642d684979c64347f79a57fde78fba1c9a47212`，`reports/ADR_B2_PES_V3_DRAFT.md`，113,018 bytes / 2,026 行，SHA-256 `fc2001fdcdb5573cab4d5ee280b9d68cdf5672cff99648acfa2ffc292b57dde3`，Raw HTTP 200。
- Review Notes：commit `2796867b4878c497bb85310ab9332ecdf2f39a0a`，`reports/ADR_B2_PES_V3_DRAFT_REVIEW_NOTES.md`，72,698 bytes / 927 行，SHA-256 `d457f16c8c764402a565b8b828edf26c837e5cf144dc3ff4675bd798b6aa45bb`，Raw HTTP 200。
- 核验器：从 **已发布 Review Notes §3 的 `python` 代码块中重新提取**（不是取本地未确认副本）；提取文本 67,716 bytes（含最后换行），SHA-256 `04574536925e430eb8eab9889eaa28707f3f7744f171c88d6525c81796eb73fd`，与本次运行副本仅差末尾一个换行的 67,715 bytes 版本内容一致。`VERSION='verify_r20 v8.0'`，Python 3.9.6。
- 下文引用的行号均为**内嵌源码**行号。所有运行输入均从上述 commit 原文或由其派生的内存副本生成；除本报告文件外未写入任何文件。

## 1. R20-01 — IR 条件表达式冲突检测

**结论：FAIL**。IRX 是死状态，无任何写入路径；G01 **没有**触发 `IR/condconf`。原声明“同字段不同表达式→IR/condconf 冲突（G01 exit 1）”不成立（exit 1 来自其它旧检查）。

### 1.1 IRX 全部出现位置（grep 证据）

```text
262: IRX=[]
263: def build_ir(t):
264:     IRX.clear()
443:  ... 'ir_condconf':list(IRX), ...
```

`grep -c "IRX.append"` = **0**。全源码仅此 3 处使用 IRX：初始化、每轮清空、把空列表放进返回 dict。**没有任何 append/写入**；`ir_condconf` 恒为 `[]`。

### 1.2 运行时证明

导入已发布核验器并执行：

```text
build_ir(BASELINE):  IRX == [] ; ir_condconf len == 0
build_ir(G01 注入):  IRX == [] ; ir_condconf len == 0
G01 output contains "condconf": False
```

### 1.3 G01 完整 JSON 输出（differences=5）

```json
{"checker": "verify_r20 v8.0", "python": "3.9.6", "input_sha256": "8812237301b951d9264e5bab30f7d2a52a7232b8ae9828ee5e581d509ce55897", "label": "G01_cond_expr_conflict", "differences": 5, "ops": 11, "findings": [{"difference_id": "19c633261154841d", "rule": "IR/recovery_complete", "severity": "ERROR", "source_section": "IR", "operation": "recovery_complete", "field": "approval_id", "expected": null, "actual": null, "source_token": "approval_id 同状态重复证据: CONDITIONAL @row5", "inheritance_origin": null, "condition_expression": null, "comparison_result": "MISMATCH", "explanation": "approval_id 同状态重复证据: CONDITIONAL @row5"}, {"difference_id": "8a765095ce60c4c4", "rule": "§39/recovery_complete", "severity": "ERROR", "source_section": "§39", "operation": "recovery_complete", "field": "evidence_hash", "expected": null, "actual": null, "source_token": "条件字段在 §39 缺失 OPTIONAL: evidence_hash", "inheritance_origin": null, "condition_expression": null, "comparison_result": "MISMATCH", "explanation": "条件字段在 §39 缺失 OPTIONAL: evidence_hash"}, {"difference_id": "4c92ac8ee972b55c", "rule": "§43/recovery_complete", "severity": "ERROR", "source_section": "§43", "operation": "recovery_complete", "field": null, "expected": null, "actual": null, "source_token": "条件字段集差异", "inheritance_origin": null, "condition_expression": null, "comparison_result": "MISMATCH", "explanation": "条件字段集差异"}, {"difference_id": "2e4a21d0bb846a73", "rule": "§43/recovery_complete", "severity": "ERROR", "source_section": "§43", "operation": "recovery_complete", "field": null, "expected": null, "actual": null, "source_token": "条件表达式差异", "inheritance_origin": null, "condition_expression": null, "comparison_result": "MISMATCH", "explanation": "条件表达式差异"}, {"difference_id": "e9956639267e8abf", "rule": "§51.2/recovery_complete", "severity": "ERROR", "source_section": "§51.2", "operation": "recovery_complete", "field": "approval_id", "expected": null, "actual": null, "source_token": "条件字段重复: approval_id tokens OPT(approval_id) / PAIR(approval_id,evidence_hash)", "inheritance_origin": null, "condition_expression": null, "comparison_result": "MISMATCH", "explanation": "条件字段重复: approval_id tokens OPT(approval_id) / PAIR(approval_id,evidence_hash)"}], "ir_records": 635, "ir_unique_pairs": 206, "ir_roles": {"authoritative": 250, "derived": 254, "comparison": 97}, "ir_sections": {"§51.1": 43, "§51.2": 207, "§43": 207, "§39": 81, "§50.1": 43, "§50.2": 54}}
```

人类 DIFF（与 findings 一一对应，同一 order）：

```text
  DIFF: [19c633261154841d] IR/recovery_complete: approval_id 同状态重复证据: CONDITIONAL @row5
  DIFF: [8a765095ce60c4c4] §39/recovery_complete: 条件字段在 §39 缺失 OPTIONAL: evidence_hash
  DIFF: [4c92ac8ee972b55c] §43/recovery_complete: 条件字段集差异
  DIFF: [2e4a21d0bb846a73] §43/recovery_complete: 条件表达式差异
  DIFF: [e9956639267e8abf] §51.2/recovery_complete: 条件字段重复: approval_id tokens OPT(approval_id) / PAIR(approval_id,evidence_hash)
```

G01 的 5 条 finding 规则：`IR/recovery_complete`（同状态重复证据）、`§39/recovery_complete`（条件字段缺失 OPTIONAL）、`§43/recovery_complete`（条件字段集差异）、`§43/recovery_complete`（条件表达式差异）、`§51.2/recovery_complete`（条件字段重复 tokens）。**无 `IR/condconf`**。

### 1.4 为什么条件表达式不同没有产生 IR 冲突

`build_ir` 的 IR 完整性分组键为（源码 424–425 行）：

```python
condkey=r['condition_expression'] if r['status']=='CONDITIONAL' else ''
k=(r['source_section'],r['source_role'],r['operation'],r['field'],condkey,r.get('inheritance_origin',''))
```

该键把 `condition_expression` 收入 key：G01 中 `recovery_complete/approval_id` 的两条 CONDITIONAL 记录分别为 `OPT(approval_id)` 与 `PAIR(approval_id,evidence_hash)`，被分入两个不同 group（G01 时 22 条 CONDITIONAL 记录 → 22 个 group），永不互相比较，所以 `ir_dups`/`ir_conf` 为空、`ir_condconf`（恒空）亦为空。

实际出现的 5 条差异是旁路检查，不是 IR 条件冲突检测：

- `IR/recovery_complete … 同状态重复证据: CONDITIONAL @row5` 来自 legacy `duplicates` 循环（按 (op,field) 而非表达式，把两条不同表达的 CONDITIONAL 错当作“同状态重复证据”）；
- `§51.2/recovery_complete … 条件字段重复: approval_id tokens OPT(...) / PAIR(...)` 来自 check() 中 `cond_list(e['cond'])` 之后的下游比较；
- 其余来自 §43/§39 投影比较（条件字段集/表达式差异、可选字段缺失）。

**对原声明的影响**：R20-C2（“条件身份未含表达式”修复）所宣称的证据“同字段不同表达式→IR/condconf 冲突（G01 exit 1）”不成立；Round 21 R21-C2 指出的缺陷仍然存在。需要：分组冲突键剔除 expression、比较表达式集合；把冲突从 IR integrity 直接产出；删除 IRX 或真正写入。

## 2. R20-02 — 结构化 Findings

**结论：FAIL**。findings 是结构一致的 dict 容器，但不是携带真实语义的 structured difference data：expected/actual/condition_expression 永远 null，inheritance_origin 由 message 文本子串推断，source_section/operation/field 多处错位。

### 2.1 BASELINE 完整 JSON（findings=[]）

```json
{"checker": "verify_r20 v8.0", "python": "3.9.6", "input_sha256": "fc2001fdcdb5573cab4d5ee280b9d68cdf5672cff99648acfa2ffc292b57dde3", "label": "BASELINE", "differences": 0, "ops": 11, "findings": [], "ir_records": 633, "ir_unique_pairs": 205, "ir_roles": {"authoritative": 248, "derived": 254, "comparison": 97}, "ir_sections": {"§51.1": 43, "§51.2": 205, "§43": 207, "§39": 81, "§50.1": 43, "§50.2": 54}}
```

### 2.2 三个不同类型差异的完整 JSON findings

**(a) missing_field（结构缺失类，differences=2）**

```json
{
  "checker": "verify_r20 v8.0",
  "python": "3.9.6",
  "input_sha256": "63860d1989c4384e99cdbc59786e22165d1ff571adac4cea192b85407b94db17",
  "label": "missing_field",
  "differences": 2,
  "ops": 11,
  "findings": [
    {
      "difference_id": "78c28c00e8897725",
      "rule": "§51.2/producer_void",
      "severity": "ERROR",
      "source_section": "§51.2",
      "operation": "producer_void",
      "field": "restore_epoch",
      "expected": null,
      "actual": null,
      "source_token": "公共字段未显式列出: restore_epoch",
      "inheritance_origin": null,
      "condition_expression": null,
      "comparison_result": "MISMATCH",
      "explanation": "公共字段未显式列出: restore_epoch"
    },
    {
      "difference_id": "ebf39397089a2405",
      "rule": "§51.2/submit",
      "severity": "ERROR",
      "source_section": "§51.2",
      "operation": "submit",
      "field": "restore_epoch",
      "expected": null,
      "actual": null,
      "source_token": "公共字段未显式列出: restore_epoch",
      "inheritance_origin": null,
      "condition_expression": null,
      "comparison_result": "MISMATCH",
      "explanation": "公共字段未显式列出: restore_epoch"
    }
  ],
  "ir_records": 631,
  "ir_unique_pairs": 203,
  "ir_roles": {
    "authoritative": 246,
    "derived": 254,
    "comparison": 97
  },
  "ir_sections": {
    "§51.1": 43,
    "§51.2": 203,
    "§43": 207,
    "§39": 81,
    "§50.1": 43,
    "§50.2": 54
  }
}
```

**(b) E01_enum_qual（枚举校验类，differences=2）**

```json
{
  "checker": "verify_r20 v8.0",
  "python": "3.9.6",
  "input_sha256": "bb1de97096f1732832a244ffd54e95978b0e80eb12d9db82202c361704fb978a",
  "label": "E01_enum_qual",
  "differences": 2,
  "ops": 11,
  "findings": [
    {
      "difference_id": "dce43b0519bae5eb",
      "rule": "enum/§51.1",
      "severity": "ERROR",
      "source_section": "enum",
      "operation": "§51.1",
      "field": "nonce",
      "expected": null,
      "actual": null,
      "source_token": "nonce 非法进签名值: '是（任意限定词）'",
      "inheritance_origin": null,
      "condition_expression": null,
      "comparison_result": "MISMATCH",
      "explanation": "nonce 非法进签名值: '是（任意限定词）'"
    },
    {
      "difference_id": "ac8910fedfeb04da",
      "rule": "§50.1",
      "severity": "ERROR",
      "source_section": "§50.1",
      "operation": null,
      "field": "nonce",
      "expected": null,
      "actual": null,
      "source_token": "签名属性错误: nonce §51=是（任意限定词） §50=是",
      "inheritance_origin": null,
      "condition_expression": null,
      "comparison_result": "MISMATCH",
      "explanation": "签名属性错误: nonce §51=是（任意限定词） §50=是"
    }
  ],
  "ir_records": 633,
  "ir_unique_pairs": 205,
  "ir_roles": {
    "authoritative": 248,
    "derived": 254,
    "comparison": 97
  },
  "ir_sections": {
    "§51.1": 43,
    "§51.2": 205,
    "§43": 207,
    "§39": 81,
    "§50.1": 43,
    "§50.2": 54
  }
}
```

**(c) G04_inherit_conflict（IR 继承冲突类，differences=4）**

```json
{
  "checker": "verify_r20 v8.0",
  "python": "3.9.6",
  "input_sha256": "9c661c8ee4bd2811142fc4c877fd888e904654b1dd9cce57b8cbf03552af11d9",
  "label": "G04_inherit_conflict",
  "differences": 4,
  "ops": 11,
  "findings": [
    {
      "difference_id": "82a8f10f92152dd2",
      "rule": "IR/inherit",
      "severity": "ERROR",
      "source_section": "IR",
      "operation": "inherit",
      "field": "producer_void",
      "expected": null,
      "actual": null,
      "source_token": "producer_void/grant_id 继承状态 REQUIRED 与权威 FORBIDDEN 不一致 (row 4, origin recovery_complete.intent)",
      "inheritance_origin": "producer_void/grant_id 继承状态 REQUIRED 与权威 FORBIDDEN 不一致 (row 4, origin recovery_complete.intent)",
      "condition_expression": null,
      "comparison_result": "MISMATCH",
      "explanation": "producer_void/grant_id 继承状态 REQUIRED 与权威 FORBIDDEN 不一致 (row 4, origin recovery_complete.intent)"
    },
    {
      "difference_id": "18ea7a6f72131092",
      "rule": "§43/producer_void",
      "severity": "ERROR",
      "source_section": "§43",
      "operation": "producer_void",
      "field": "intent",
      "expected": null,
      "actual": null,
      "source_token": "intent 多余: beneficiary_key_id,grant_id,grant_scope_hash",
      "inheritance_origin": null,
      "condition_expression": null,
      "comparison_result": "MISMATCH",
      "explanation": "intent 多余: beneficiary_key_id,grant_id,grant_scope_hash"
    },
    {
      "difference_id": "fb8434efe254e160",
      "rule": "§43/producer_void",
      "severity": "ERROR",
      "source_section": "§43",
      "operation": "producer_void",
      "field": "intent",
      "expected": null,
      "actual": null,
      "source_token": "intent∩禁止: grant_id",
      "inheritance_origin": null,
      "condition_expression": null,
      "comparison_result": "MISMATCH",
      "explanation": "intent∩禁止: grant_id"
    },
    {
      "difference_id": "fd737d6a65157365",
      "rule": "§43/producer_void",
      "severity": "ERROR",
      "source_section": "§43",
      "operation": "producer_void",
      "field": "onlysig",
      "expected": null,
      "actual": null,
      "source_token": "onlysig 缺失: expected_last_seq",
      "inheritance_origin": null,
      "condition_expression": null,
      "comparison_result": "MISMATCH",
      "explanation": "onlysig 缺失: expected_last_seq"
    }
  ],
  "ir_records": 635,
  "ir_unique_pairs": 205,
  "ir_roles": {
    "authoritative": 248,
    "derived": 254,
    "comparison": 97
  },
  "ir_sections": {
    "§51.1": 43,
    "§51.2": 205,
    "§43": 209,
    "§39": 81,
    "§50.1": 43,
    "§50.2": 54
  }
}
```

### 2.3 逐字段来源（make_findings，源码 541–560 行）

```python
parts=rule.split('/')
section=parts[0] or None
op=parts[1] if len(parts)>1 else None
m=re.search(r'([a-z_<>]+)', msg)
field=m.group(1) if m else None
did=hashlib.sha256((rule+'|'+msg).encode()).hexdigest()[:16]
recs.append({'difference_id':did,'rule':rule,'severity':'ERROR','source_section':section,'operation':op,
             'field':field,'expected':None,'actual':None,'source_token':msg,
             'inheritance_origin':(msg if 'inheritance_origin' in msg or 'origin' in msg else None),
             'condition_expression':None,'comparison_result':'MISMATCH','explanation':msg})
```

| 字段 | 实际取值方式 | 准确性判断 |
|---|---|---|
| difference_id | SHA-256(rule+'|'+msg) 前 16 hex | 同输入确定稳定；但只反映文本，不反映 IR 记录/来源定位 |
| rule | diff tuple 的 rule 字符串 | 容器规则标识，无独立 rule catalogue |
| severity | 恒为 `ERROR` | 无分类区分（缺 severity mapping） |
| source_section | rule 的 `/` 前段 | missing_field → `§51.2` 正确；E01 → `enum`（应为 §51.1，枚举来自 §51.1）；G04 → `IR`（非 § 来源）→ **错** |
| operation | rule 的 `/` 第二段 | missing_field → `producer_void` 正确；E01 → `§51.1`（不是 operation）→ **错**；G04 → `inherit`（不是 operation）→ **错** |
| field | 对 msg 做 `[a-z_<>]+` 首次匹配 | missing_field → `restore_epoch` 正确；E01 → `nonce` 正确；G04 → `producer_void`（实为 operation）→ **错**；`intent 多余: beneficiary_key_id,...` 类 → `intent`（类别非具体字段）→ **错**；`条件字段集差异` → null |
| expected / actual | 恒 `null` | **从未填充**；没有任何代码为其赋值 |
| source_token | 等于 msg（人类说明） | 不是原始源 token（原始源字段/条件 token） |
| inheritance_origin | msg 中是否含 `inheritance_origin` 或 `origin` 子串，命中就取整条 msg | G04 取到整句解释而非 `recovery_complete.intent` → **错**；无 origin 的差异恒 null |
| condition_expression | 恒 `null` | G01 条件表达式冲突的两条表达式完全丢失 → **不满足 R20-C2 的保留要求** |
| comparison_result | 恒 `MISMATCH` | 非固定占位本应来自比较；缺失 MATCH/其他结果 |
| explanation | 等于 msg | 人类可读，但与 source_token 双重复用同串 |

**结论依据**：`make_findings(diffs)` 只接收 `(rule, msg)` 元组（554–556 行），拿不到 IR 记录、原始 token、条件、inheritance origin；所以以上字段只能为 null 或由字符串猜出。这是一个**固定的结构化外壳**，并非从 IR 比较直接生成的、可回链的来源化差异数据。原 R20-C4 “全部差异转为结构化 finding…结构字段齐全”仅成立在“有固定 keys + JSON/human 同集合 + ID 稳定”三项；在“字段值正确/来源可追溯/condition/inheritance 真实”上不成立。

## 3. R20-03 — 90 单元测试统计

**测试执行结论：90/90 与既定预期一致（PASS）。报告分组统计：FAIL（91 ≠ 90）。**

重新运行（以从 Notes 提取的 verify_r20 v8.0 与 commit 原文 ADR）：总 90 项，全部 `actual == expected`；无 MISSING、无 ANCHOR NOT FOUND、无意外。

**退出码分布**（expected = actual）：exit 0 × 5；exit 1 × 65；exit 2 × 20。

**分组计数（据 90 个独立 ID 实际清点）**：BASELINE 1；POSITIVE_reorder_std/POSITIVE_reorder43 2；空白正测（D17_ws_ok、E03_enum_ws_ok）2；其余历史注入 79；F01_inherit_missing 1；Round20 G01/G03/G04/G05/G06 5。合计 **1+2+2+79+1+5 = 90**。

**91 vs 90 的差异解释**：Review Notes §4 表写 “Round13–19 历史注入 80”，随后又单列 “R19 F01 继承源缺失 1”。独立清点显示 Round13–19 的注入实际为 79（= 80 − F01），F01 被计入 80 之后又被单独列一行，导致表中各项相加 1+2+2+80+1+5=91，而实际测试 ID 为 90。**没有删除/新增/改预期**；这是 Notes §4 的分组计数错误（F01 双计）。应以 79 取代 80（或说明 80 已含 F01）。

### 3.1 全部 90 个测试 ID、预期退出码、实际退出码

```text
01 BASELINE  expected=0  actual=0
02 POSITIVE_reorder_std  expected=0  actual=0
03 POSITIVE_reorder43  expected=0  actual=0
04 missing_field  expected=1  actual=1
05 extra_field  expected=1  actual=1
06 wrong_attribution  expected=1  actual=1
07 required_status  expected=1  actual=1
08 signer_attribution  expected=1  actual=1
09 I01_dup51  expected=1  actual=1
10 I02_dup43  expected=1  actual=1
11 I03_req_to_cond  expected=1  actual=1
12 I04_cond_semantic  expected=1  actual=1
13 I05_opt_to_req  expected=1  actual=1
14 I06_forbidden_allow  expected=1  actual=1
15 I07_inherit_change  expected=1  actual=1
16 I08_s501_missing  expected=1  actual=1
17 I09_s502_signer  expected=1  actual=1
18 I10_s502_status  expected=1  actual=1
19 I11_authority  expected=1  actual=1
20 S01_cond_to_req  expected=1  actual=1
21 S02_cond_to_opt  expected=1  actual=1
22 S03_opt_to_req39  expected=1  actual=1
23 S04_req_to_opt39  expected=1  actual=1
24 S05_forbidden_allow  expected=1  actual=1
25 S06_cond_expr_changed  expected=1  actual=1
26 S07_cond_expr_removed  expected=1  actual=1
27 S08_s39_state  expected=1  actual=1
28 S09_s43_cond  expected=1  actual=1
29 H1_missing_header  expected=2  actual=2
30 H2_dup_header  expected=2  actual=2
31 H3_unknown_header  expected=2  actual=2
32 H4_colcount  expected=2  actual=2
33 H5_escape  expected=2  actual=2
34 N01_s511_sign  expected=1  actual=1
35 N02_s501_sign  expected=1  actual=1
36 N03_s511_intent  expected=1  actual=1
37 N04_s501_intent  expected=1  actual=1
38 N05_s512_signer  expected=1  actual=1
39 N06_global_intent  expected=1  actual=1
40 N07_derived_only  expected=1  actual=1
41 N08_extra_col  expected=2  actual=2
42 N09_dup_op  expected=2  actual=2
43 N10_dup_canonical  expected=2  actual=2
44 N11_header_collision  expected=2  actual=2
45 C01_cond_sign  expected=1  actual=1
46 C02_cond_intent  expected=1  actual=1
47 C03_cond_cat  expected=1  actual=1
48 C04_cond_expr  expected=1  actual=1
49 C05_cond_op  expected=1  actual=1
50 C06_onlysig_intent  expected=1  actual=1
51 C07_onlysig_cat  expected=1  actual=1
52 C08_onlysig_sign  expected=1  actual=1
53 C09_onlysig_req_overlap  expected=1  actual=1
54 C10_s502_intent_extra  expected=1  actual=1
55 C11_s502_consistency  expected=1  actual=1
56 C12_s512_intent_tamper  expected=1  actual=1
57 C13_global_actor  expected=1  actual=1
58 C14_state_conflict_forbidden  expected=1  actual=1
59 C16_unknown_state  expected=2  actual=2
60 C17_missing_state  expected=1  actual=1
61 D01_cond_dup_same  expected=2  actual=2
62 D02_cond_dup_cross  expected=2  actual=2
63 D03_forbidden_dup  expected=1  actual=1
64 D04_intent_dup  expected=1  actual=1
65 D05_onlysig_dup  expected=1  actual=1
66 D06_unknown_sign  expected=1  actual=1
67 D07_unknown_intent  expected=1  actual=1
68 D08_unknown_cat  expected=1  actual=1
69 D10_state_cross  expected=1  actual=1
70 D11_s39_cross_state  expected=1  actual=1
71 D12_ir_uniqueness  expected=1  actual=1
72 D16_empty_cell  expected=2  actual=2
73 D17_ws_ok  expected=0  actual=0
74 D18_case_cat  expected=1  actual=1
75 E01_enum_qual  expected=1  actual=1
76 E02_enum_trailing  expected=1  actual=1
77 E03_enum_ws_ok  expected=0  actual=0
78 E04_cond_trailing  expected=2  actual=2
79 E05_cond_missing_paren  expected=2  actual=2
80 E06_cond_extra_paren  expected=2  actual=2
81 E07_cond_empty  expected=2  actual=2
82 E08_cond_double_comma  expected=2  actual=2
83 E09_cond_upper  expected=2  actual=2
84 E10_cond_leading  expected=2  actual=2
85 F01_inherit_missing  expected=1  actual=1
86 G01_cond_expr_conflict  expected=1  actual=1
87 G03_inherit_dup  expected=1  actual=1
88 G04_inherit_conflict  expected=1  actual=1
89 G05_cat_bracket  expected=1  actual=1
90 G06_enum_suffix  expected=1  actual=1
```

### 3.2 测试退出码分布（重跑实测）

```text
exit 0: 5  (BASELINE, POSITIVE_reorder_std, POSITIVE_reorder43, D17_ws_ok, E03_enum_ws_ok)
exit 1: 65
exit 2: 20
total: 90; mismatch expected!=actual: 0
```

## 4. R20-04 — IR 统计

**结论：FAIL（输出统计不自洽） / PARTIAL（inherited 实际参与部分检查）**

`out['ir_roles']` 实际输出（BASELINE）：`{"authoritative": 248, "derived": 254, "comparison": 97}`，和 = **599**，而 `ir_records` = **633**，差 **34**。

直接统计 `build_ir(t)['records']` 的 source_role（Counter）：

| source_role | 数量 | 是否出现在 JSON ir_roles |
|---|---:|---|
| authoritative | 248 | 是 |
| derived | 254 | 是 |
| comparison | 97 | 是 |
| **inherited** | **34** | **否** |
| 合计 | **633** | — |

即 248+254+97+34=633 与 total 一致；但对外 `by_role` 字典见源码 443 行：`for k in ('authoritative','derived','comparison')` 漏掉 `inherited`，故其和 599 ≠ 633。因此不能声称“各角色数量之和等于 IR 总数”；问题在报告统计，非记录丢失。

### 4.1 inherited 是否参与检查（按源码与实际注入）

- 完整性分组 `grp` 的条件是 `if r['source_role'] not in ('authoritative','derived','comparison','inherited'): continue` → **包含 inherited**。实测 G03_inherit_dup：`ir_dups = [('§43','producer_void','reason_hash','REQUIRED',2,3)]`（重复继承字段被检出）。
- 继承-权威一致性 `ir_inherit` 通过 `r['source_role']=='inherited'` 检查；实测 G04_inherit_conflict：`ir_inherit = [('producer_void','grant_id','REQUIRED','FORBIDDEN',4,'recovery_complete.intent')]`（1 条）。
- 来源行号 `bad_provenance` 对全部 records 不筛 role → inherited 被覆盖。
- **缺口**：inherited 记录的 `comparison_outcome` 仅为 `'N/A'` / `''`（实测集合 = `{'', 'N/A'}`），没有 MATCH/MISMATCH；inherited 与权威状态比较只在单独 `ir_inherit` 里，不进入 `comparison_outcome` 产出。另 `by_role` 统计将其遗漏（见上）。
- 空/缺失继承：`_resolve43(t,'no_such_op',...)` 返回 `[]`（静默）；合成环（见 §5）同样返回 `[]` → 继承完整性尚未 fail-closed（R21-C1）。

## 5. R20-05 — 规范化与字段抽取（输入 / 实际输出 / 预期）

**结论：FAIL**。泛化括号截断、问号删除、等号截断仍在；转义竖线不支持；别名归一化与当前单层继承记录存在，但继承在缺失/环上静默返回空。

### 5.1 canonical() 括号处理

源码（22–25 行）：`h=norm(h); h=re.sub(r'\(.*','',h); return h.split('/')[0]`。`norm` 先做去空白/去 backtick/全角括号归一。

| 输入 | 实际输出 | 预期（语义保留） | 判定 |
|---|---|---|---|
| `进 intent/hash（注解）` | `进intent` | 表头别名解析可得到 `进intent`，但不得因括号内容消失而合并不同语义表头 | 截断（括号内容被删） |
| `signature(optional)` | `signature` | 与 `signature` 同义仅当明确允许；通用括号删除不可接受 | 截断 |
| `进签名（x）` | `进签名` | 括号限定词语义应保留或显式允许 | 截断 |
| `进 intent` | `进intent` | 空白归一（0 个括号） | 允许 |

源码证据：`re.sub(r'\(.*','',h)` 是通用删除，无 allowlist；不是 field-specific 规则。

### 5.2 normcat() / normcat_cat() 括号处理

`normcat`（check 内 727 行起）：`for p in re.split(r'/|\s+',x): p=re.sub(r'[（(].*','',p); ... return frozenset(parts)`；`normcat_cat`（840 行）同。

| 输入 | 实际输出 | 判定 |
|---|---|---|
| `SIGNED_INTENT（注解）` | `{'SIGNED_INTENT'}` | 括号语义被删（应不同或显式拒绝） |
| `TRANSPORT_ONLY（扩展）` | `{'TRANSPORT_ONLY'}` | 同上 |
| `SIGNED_INTENT/SIGNED_INTENT(x)` | `{'SIGNED_INTENT'}` | 两个语义不同的值被折叠为同一 frozenset |
| `仅签名` | `{'仅签名'}` | 无括号不变（允许） |

### 5.3 toks_ordered() 注解 / 问号 / 等号

源码（70–79 行）：`strip_documented_annotations` 白名单删除注解后，仍有 `s=re.sub(r'\b(可选|客户端声明|如适用|需要时|在 43\.[0-9]+ 基础上增加|仅追踪|可)\b','',s)`、`s=s.replace('?','')`、`if '=' in t: t=t.split('=')[0]`。

| 输入 | 实际输出 | 预期 | 判定 |
|---|---|---|---|
| `a?, b=ACCEPTED, c` | `['a','b','c']` | 保留 `a?` 与 `b=ACCEPTED` 语义（或只按明确规则处理） | 问号被删、等号后缀被截 |
| `a=b=c` | `['a']` | 不应静默截断 | 截断 |
| `reason_hash（在 43.1 基础上增加）, nonce` | `['reason_hash','nonce']` | 该确属文档化注解，移除后可接受（allowlist positive） | 允许 |
| `x（p）` | `['x（p）']` | 未知括号内容保留 | 通过（未被泛化删） |

### 5.4 表格转义竖线处理

`parse_table` 的 `cells(l) = [c.strip() for c in l.strip().strip('|').split('|')]` **没有任何 `\|` 转义处理**。合成输入：

```text
| A | B |
|---|---|
| x \| y | z |
```

实际输出：`PARSE ERROR(escape-test): row 3 cols != header 2`（按 `|` 拆成 3 列：`['x \\', 'y', 'z']`）。预期：转义竖线属于单元格内容 → 2 列，应为 `['x \| y', 'z']`。当前 ADR 中 `\|` 出现 0 次，故 baseline 未触发；属未支持的语法缺口。

### 5.5 §39 与 §43 别名归一化

`ALIAS={'producer':'producer_void','governance':'governance_void'}`。实际 `build_43(t)` keys = `[governance_void, grant_activate, grant_issue, grant_revoke, lease, producer_void, recovery_complete, recovery_void, revoke_key, rotate_key, submit]`；`build_39(t)` keys = 同上 + `query`。→ 两个 §43 标题别名 `producer`/`governance` 均被归一化成 `_void`；**PASS**（针对当前文档）。

### 5.6 多层继承与来源追踪

基线 `build_ir` 中 `source_role='inherited'` 34 条；origin 分布：`submit.intent` 10，`submit.onlysig` 5，`recovery_complete.intent` 13，`recovery_complete.onlysig` 4，声明记录 `submit` 1，`recovery_complete` 1。示例：`{operation: producer_void, field: <inherit>, status: INHERIT, source_section: §43, source_row: 4, source_role: inherited, source_token: '在 43.1 基础上', inheritance_origin: submit}`。→ 当前 ADR 的两条直接继承（producer_void←submit, recovery_void←recovery_complete）字段级展开存在且 `inheritance_origin` 可追踪；**PASS（仅当前一层）**。

但：`_resolve43(t,'no_such_op','intent',set())` 返回 `[]`，不报错；合成环测试（把 producer_void 的 intent 行替换为 `recovery_void 全部 intent`，把 recovery_void 行替换为 `submit 全部 intent`）调用 `_resolve43(t2,'producer_void','intent',set())` 返回 `[]`（len 0），无 `PARSE ERROR`。`_resolve43` 只递归 table 中的 `全部` 引用，**不解析 prose 「在 43.N 基础上」的递归**（`build_ir` 仅对当前 op 做一次 prose 展开）→ 真正多层 prose 继承不支持。**结论：继承来源追踪部分成立；fail-closed 不成立**（R21-C1 保留）。

## 6. 对 Round 20 修复声明的影响（总体）

| Round 20 声明 | 本报告结论 | 理由 |
|---|---|---|
| R20-C1 inherited integrity | **PARTIALLY RESOLVED / 声明过度** | inherited 参与 grp/ir_dups/ir_inherit/bad_provenance 存在（G03/G04 实测）；但 by_role 不计 inherited（和 599≠633）；comparison_outcome 对 inherited 不作为；缺失/环静默返回 [] |
| R20-C2 condition expression identity | **FAIL / 声明不成立** | IRX 无 append；G01 无 IR/condconf；同一字段不同表达式被分开，实际由 legacy duplicates 与下游 cond_list 报出（且误当“同状态重复”） |
| R20-C3 normalization | **FAIL / 声明不成立** | canonical/normcat/normcat_cat 仍通用删括号；toks_ordered 仍删 `?`、截 `=`；转义 `\|` 不支持 |
| R20-C4 structured records | **FAIL / 声明不成立（部分外壳成立）** | dict 外壳字段齐全但 expected/actual/condition_expression 恒 null；inheritance_origin/field/source_section/operation 由 message 文本猜，多处错；只有 JSON/人类同源、ID 稳定成立 |
| 90 tests | **测试结果 PASS；统计 FAIL** | 90 项实测全符合预期；Notes 表分组数字按 80+F01 重复计得 91 |

**是否需要后续修复**：是。至少需要（按 Round 21 方向）：(1) 条件冲突改为按 (section, role, op, field, origin) 分组、比较表达式集合并直出结构化 finding，删除 IRX 死状态；(2) findings 从比较结果对象直接构造，填 expected/actual/condition/inheritance，不再按消息文本猜；(3) by_role 加 inherited；(4) 移除通用括号截断、? / = 截断，改 allowlist；(5) 修正 Notes §4 统计；(6) 继承解析 fail-closed（缺失/环/歧义显式报错）。在完成前，**不得宣称 Round 20 的 C2/C3/C4 已闭环**，也不得把 SELF_REVIEW_PASS 当作独立审查通过。

## 7. 未解决 / 后续

- 以上问题均需在后续轮次中以正式文本和核验器修复并重新发布、重跑（本报告不修改任何正式文件）。
- R20-01/R20-02/R20-05 的失败证据全部可由上述源码行号 + 已公开 Review Notes 复现；R20-03 的 90 项重跑与退出码见 §3 列出的清单。
- 治理状态未变：ADR DRAFT / NOT ACCEPTED / Implementation NOT GRANTED / B-1、B-2 BLOCKING / C2-F NOT APPROVED / PoC-1B NOT AUTHORIZED。
- 本任务只读：未修改 ADR、Review Notes、verify_r20 源码或正式基线；未执行 PoC、SQLite 写入、迁移、恢复、WAL、fencing 实验。仅生成本报告文件。

## 8. 复现命令（摘要）

```text
# 1) 从 Notes §3 提取核验器，运行基线/注入（示例）
python3 /tmp/verify_r20_published.py /tmp/r20_adr.md BASELINE
python3 /tmp/verify_r20_published.py /tmp/r20_adr.md G01_cond_expr_conflict
# 2) grep IRX 证明无写入
grep -n "IRX" /tmp/verify_r20_published.py; grep -c "IRX.append" /tmp/verify_r20_published.py
# 3) 统计角色与 inherited
#    build_ir(ADR) -> Counter(source_role) == {derived:254, authoritative:248, comparison:97, inherited:34}
```

**End of report.**
