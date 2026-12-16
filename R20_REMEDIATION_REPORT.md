# R20_REMEDIATION_REPORT

**Task ID**: R20-REPAIR-01  
**Date**: 2026-12-14  
**Scope**: verify_r20 v9.0 (嵌入 Review Notes §3) + Review Notes draft  
**Status**: DSH 自审（SELF-REVIEW）— 不代表 ChatGPT 独立审查通过、Human 接受或实施授权  
**Governance**: ADR DRAFT / NOT ACCEPTED / Implementation NOT GRANTED / B-1、B-2 BLOCKING / C2-F NOT APPROVED / PoC-1B NOT AUTHORIZED（未改变）

> 本报告只读核验；修改的正式范围仅为 Review Notes 草案与其中 verify_r20 源码。未改 ADR（SHA 未变）。未启动 PoC、SQLite 写入、迁移、恢复、WAL、多进程或 fencing 实验。

## 1. 原问题与根因

| 原问题 | 根因 | 修复 |
|---|---|---|
| R20-C2 条件冲突：IRX 无写入，G01 未产生 IR/condconf | 分组 key 包含 condition_expression，不同表达式落入不同 group，永不比较；IRX 仅 clear/返回空 list | 删除 IRX；冲突键改为 (section, role, op, field, inheritance_origin)（不含表达式）；组内比较表达式集合并新增 ir_condconf；跨源聚合也检测 |
| R20-C4 findings 伪结构化 | make_findings 只接收 (rule,msg) 元组，字段由 rule 按 `/` 切分 / msg 正则 / substring 猜测；expected/actual/condition 恒 null | 新增 make_finding 显式字段；全部 71 个比较点改为 add(make_finding(...)) 直接给出 section/role/row/op/field/expected/actual/token/condition/origin；make_findings 遇非 dict 报 TypeError |
| R20-04 IR 统计不自洽 | by_role 只统计三类，漏 inherited 34 → 599≠633 | by_role 加 inherited；ir_roles_sum；ir_comparison_outcome；comparison_outcome_reason |
| R20-C3 仍有语义截断 | canonical()/normcat()/normcat_cat() 用 re.sub(r"[（(].*", "") 删括号；toks_ordered 删 ? 并截 = 后缀；未处理 \| | 删除 canonical/normcat/normcat_cat；新增 header_key 显式别名表；toks_ordered 仅按分隔符切分；field_tokens 只接受 terminal 固定值；parse_table 支持反斜杠转义 |
| 继承 fail-open / 多层不支持 | _resolve43 遇环 `return []`，找不到返回 []；build_ir 只在 src_op 存在时展开且只一层 | _resolve43 对缺失/歧义/环 raise SystemExit；实现 prose 继承递归（多层）；build_ir 收集 ir_inherit_errors → IR/inherit finding |
| 90 项统计 91≠90 | Notes §4「Round13–19 历史注入 80」包含 F01 后又单独列 F01 | 更正为 79；互斥分组统计见 §4 |

## 2. 修复前后源码差异（verify_r20）

- 旧：`verify_r20 v8.0`，67716 bytes / 852 行，SHA-256 `04574536925e430eb8eab9889eaa28707f3f7744f171c88d6525c81796eb73fd`（Review Notes v8.0 原内嵌）。
- 新：`verify_r20 v9.0`，87439 bytes / 1056 行，SHA-256 `37b49f020a0f16da199ce6242f867da2f4932b920b6126d7e1f5210786025b9a`（Review Notes §3 内嵌）。
- Review Notes：旧 sha `d457f16c8c764402a565b8b828edf26c837e5cf144dc3ff4675bd798b6aa45bb`（927 行 / 72698 B）→ 新 sha `5dc1347d32c49048c15d7eb5c35d583d700688d3f2be048685ceec244dce0856`（1173 行 / 97597 B）。
- ADR：未修改，仍 `fc2001fdcdb5573cab4d5ee280b9d68cdf5672cff99648acfa2ffc292b57dde3`（2026 行 / 113018 B）。

主要差异（旧→新）：

| 位置 | 旧 | 新 |
|---|---|---|
| 全局 | `IRX=[]` + `IRX.clear()` + `'ir_condconf':list(IRX)`，无 append | IRX 全部删除；`ir_condconf` 由 build_ir 直接计算（同源/跨源、带 expected/actual/source rows） |
| header | `canonical(h)`：`re.sub(r'\(.*','',h)` 后 split('/') | `header_key(h)`：仅 norm 后查显式 `HEADER_ALIASES`（含 进intent/hash、类型/格式、签名独有(不进intent)、intent特有(签名缺失)），未登记 header → SystemExit |
| 类别 | 内嵌 `normcat` / 全局 `normcat_cat` 去括号 | 删除两函数；统一 `catset(x)=frozenset(fmt_enum(...))` |
| token | `toks_ordered`：额外 `re.sub(可选|客户端声明|...|可)`、`replace('?','')`、`split('=')[0]` | 只做文档化注解白名单删除 + 按分隔符切分；新增 `field_tokens`：仅允许 `terminal=ACCEPTED|VOID` 并映射为 terminal，其余 x=y 报错 |
| 表格 | `cells` 用 `split('|')` | 逐字符解析，支持 `\|` 转义（`x \| y` 保持一列） |
| 继承 | `_resolve43` 环/缺失 return []；prose 仅顶层一次 | `_resolve43` 递归表内「全部」+ prose「在 43.N 基础上」，缺失/歧义/环 raise；build_ir 收集 ir_inherit_errors，输出 IR/inherit finding |
| 冲突 | 分组 key 含 `condkey`；legacy duplicates by (op,field) | 组键不含表达式；条件记录按表达式集合比较（同源 + 跨源），exact duplicate→ir_dups；status 不同→ir_conf |
| 统计 | by_role 三类 | 四类（加 inherited）+ ir_roles_sum + ir_comparison_outcome + ir_inherited |
| findings | `make_findings` 从 tuple/msg 推断 | `make_finding` 显式字段；`make_findings` 只接受 dict 并仅排序+生成稳定 id；check 的全部 71 个 append 改为 add(...) |

## 3. 新增测试（23 项）

### 3.1 CLI 注入 X01–X06（6 项）

| Test ID | 输入 | 预期 | 实际 | 退出码 | 对应规则 |
|---|---|---|---|---|---|
| X01_cond_conflict_cross_src | 跨源同字段不同条件表达式：§51.2 grant_issue evidence_hash 的 OPT 改为 PAIR(evidence_hash,approval_id) | 1 | 1 | 1 | IR/condconf |
| X02_cond_duplicate_expr_same | §43.6 条件 OPT(evidence_hash) 重复同 token：OPT(evidence_hash)+OPT(evidence_hash) | 2 | 2 | 2 | PARSE ERROR duplicate conditional field |
| X03_cond_status_conflict | §51.2 grant_revoke 把 evidence_hash 加入 intent 列，与既有 CONDITIONAL 冲突 | 1 | 1 | 1 | IR/conflict |
| X04_inherit_cycle | prose 继承互换为 43.1→43.5、43.4→43.2，形成 recovery_void→producer_void→recovery_void | 2 | 2 | 2 | PARSE ERROR cyclic inheritance |
| X05_inherit_missing_src | §43.5 的「在 43.4 基础上」改为「在 43.98 基础上」 | 1 | 1 | 1 | IR/inherit (unresolved inheritance source) |
| X06_inherit_dup | §43.2 的 intent 增加重复的「submit 全部 intent」行，复制 inherited 字段 | 1 | 1 | 1 | IR/dup, source_role=inherited |

### 3.2 断言测试 Y01–Y17（17 项，Python in-process，全部 PASS / exit 0）

| Test ID | 输入/断言 | 预期 | 实际 |
|---|---|---|---|
| Y01_roles_include_inherited | 基线 JSON: ir_roles 含 inherited=34; ir_roles_sum==ir_records==633 | PASS | PASS |
| Y02_comparison_outcome_sum | 基线 JSON: MATCH 283 / MISMATCH 0 / NOT_APPLICABLE 350; 合计 633 | PASS | PASS |
| Y03_outcome_reason_present | 基线 633 条记录全部有 comparison_outcome_reason | PASS | PASS |
| Y04_struct_fields_present_missing | missing_field 的 findings: 13 个必填字段都在，expected/actual 非 null，source_section=§51.2、field=restore_epoch | PASS | PASS |
| Y05_condconf_from_IR | G01 findings 存在 IR/condconf；不再出现“同状态重复证据” | PASS | PASS |
| Y06_inherit_conflict_structured | G04 IR/inherit expected=FORBIDDEN actual=REQUIRED origin=recovery_complete.intent field=grant_id | PASS | PASS |
| Y07_json_human_same_ids | G01 JSON finding IDs == DIFF 行 ID 集合（5/5） | PASS | PASS |
| Y08_stable_ids | G01 运行两次 difference_id 顺序完全一致 | PASS | PASS |
| Y09_header_alias_strict | header_key(进 intent/hash)=进intent；header_key(签名独有（x）) 抛 PARSE ERROR | PASS | PASS |
| Y10_tokens_preserve_question_equal | toks_ordered(a?, b=ACCEPTED, c)=[a?,b=ACCEPTED,c]；field_tokens(terminal=ACCEPTED)=[terminal] | PASS | PASS |
| Y11_unknown_equals_rejected | field_tokens(x=y) 抛 PARSE ERROR | PASS | PASS |
| Y12_escaped_pipe | parse_table 的 x \| y 返回 2 列且第一列为 x | y | PASS | PASS |
| Y13_alias_consistent | build_43/build_39 中 producer_void/governance_void 已归一；无 producer/governance；§39 多 query | PASS | PASS |
| Y14_missing_source_raises | _resolve43(no_such_op) 抛 SystemExit（PARSE ERROR） | PASS | PASS |
| Y15_multilevel_resolution | 合成多级（43.4 继承 43.1）后 _resolve43(recovery_void,intent) 长度 14→24 且含 producer_seq | PASS | PASS |
| Y16_inherited_in_duplicate_check | X06 的 IR/dup source_role=inherited | PASS | PASS |
| Y17_IRX_removed | 源码文本不含 IRX | PASS | PASS |

注：Y 测试通过导入 verify_r20 v9.0 后直接调用 build_ir/header_key/toks_ordered/field_tokens/_resolve43/parse_table 与运行注入 JSON 断言；不是退出码型 CLI 测试，harness 退出码为 0。每项断言失败会抛 AssertionError；本次 17/17 通过。

## 4. 完整测试清单与统计

### 4.1 历史回归（90 项，与 Round 20 历史预期一致；未修改任何预期）

```text
BASELINE	0	0
POSITIVE_reorder_std	0	0
POSITIVE_reorder43	0	0
missing_field	1	1
extra_field	1	1
wrong_attribution	1	1
required_status	1	1
signer_attribution	1	1
I01_dup51	1	1
I02_dup43	1	1
I03_req_to_cond	1	1
I04_cond_semantic	1	1
I05_opt_to_req	1	1
I06_forbidden_allow	1	1
I07_inherit_change	1	1
I08_s501_missing	1	1
I09_s502_signer	1	1
I10_s502_status	1	1
I11_authority	1	1
S01_cond_to_req	1	1
S02_cond_to_opt	1	1
S03_opt_to_req39	1	1
S04_req_to_opt39	1	1
S05_forbidden_allow	1	1
S06_cond_expr_changed	1	1
S07_cond_expr_removed	1	1
S08_s39_state	1	1
S09_s43_cond	1	1
H1_missing_header	2	2
H2_dup_header	2	2
H3_unknown_header	2	2
H4_colcount	2	2
H5_escape	2	2
N01_s511_sign	1	1
N02_s501_sign	1	1
N03_s511_intent	1	1
N04_s501_intent	1	1
N05_s512_signer	1	1
N06_global_intent	1	1
N07_derived_only	1	1
N08_extra_col	2	2
N09_dup_op	2	2
N10_dup_canonical	2	2
N11_header_collision	2	2
C01_cond_sign	1	1
C02_cond_intent	1	1
C03_cond_cat	1	1
C04_cond_expr	1	1
C05_cond_op	1	1
C06_onlysig_intent	1	1
C07_onlysig_cat	1	1
C08_onlysig_sign	1	1
C09_onlysig_req_overlap	1	1
C10_s502_intent_extra	1	1
C11_s502_consistency	1	1
C12_s512_intent_tamper	1	1
C13_global_actor	1	1
C14_state_conflict_forbidden	1	1
C16_unknown_state	2	2
C17_missing_state	1	1
D01_cond_dup_same	2	2
D02_cond_dup_cross	2	2
D03_forbidden_dup	1	1
D04_intent_dup	1	1
D05_onlysig_dup	1	1
D06_unknown_sign	1	1
D07_unknown_intent	1	1
D08_unknown_cat	1	1
D10_state_cross	1	1
D11_s39_cross_state	1	1
D12_ir_uniqueness	1	1
D16_empty_cell	2	2
D17_ws_ok	0	0
D18_case_cat	1	1
E01_enum_qual	1	1
E02_enum_trailing	1	1
E03_enum_ws_ok	0	0
E04_cond_trailing	2	2
E05_cond_missing_paren	2	2
E06_cond_extra_paren	2	2
E07_cond_empty	2	2
E08_cond_double_comma	2	2
E09_cond_upper	2	2
E10_cond_leading	2	2
F01_inherit_missing	1	1
G01_cond_expr_conflict	1	1
G03_inherit_dup	1	1
G04_inherit_conflict	1	1
G05_cat_bracket	1	1
G06_enum_suffix	1	1
```

历史退出码分布：0×5、1×65、2×20（total 90）。

### 4.2 总计（互斥分组）

| 组 | 数量 | 退出码 |
|---|---:|---|
| 历史回归（含 BASELINE/POSITIVE/空白/F01/G 系列） | 90 | 0×5,1×65,2×20 |
| 新增 CLI 注入 X01–X06 | 6 | 1×4（X01,X03,X05,X06）, 2×2（X02,X04） |
| 新增断言 Y01–Y17 | 17 | harness exit 0（17/17 PASS） |
| **总计** | **113** | |

互斥检查：90+6+17=113；90 个历史 ID 唯一无重复；X 与 Y 前缀不重叠；每组只归属一个分组。

## 5. 正向测试与负向测试

- 正向（必须 exit 0）：BASELINE（含合法继承 agreement，含 34 条 inherited）、POSITIVE_reorder_std、POSITIVE_reorder43、D17_ws_ok、E03_enum_ws_ok；Y09 header 正例；Y10 token 正例；Y12 转义正例；Y15 多层继承正例。
- 负向（必须 exit 1/2 或抛错）：X01/X03/X05/X06 exit 1；X02/X04 exit 2；90 历史注入的 1/2；Y09 未登记 header 抛错；Y11 x=y 抛错；Y14 缺失源抛错。
- 未改变历史预期：90 个既有 ID 的 expected 与修复前一致并全部匹配。

## 6. 核验器各解析路径一致性

- `check()` 仅以 `build_ir()` + `project_ir()` 为比较输入；无 `model()` 调用旁路（`model()` 旧 helper 仍存在但未在 check 中使用，属待清理死代码）。
- 各节均经统一 `parse_table` + `header_key`（显式别名）解析，列数/空 cell/未知 header 严格报错；`toks_ordered`/`field_tokens` 统一用于 §51.2/§43/§39/§50.2 字段集合。
- §43/§39 别名归一化（producer→producer_void，governance→governance_void）一致（Y13）。
- 继承：§43 表内「全部」与 prose「在 43.N 基础上」统一走 `_resolve43` 递归（Y15），缺失/歧义/环 raise（Y14/X04）；build_ir 的继承错误进 `ir_inherit_errors` 并转成 IR/inherit finding（X05/F01）。
- JSON/人类输出由同一个 `findings` 列表（make_findings 排序 + 稳定 id）渲染；人类行不另行构造（Y07/Y08）。

## 7. 未解决问题及残余风险

- 本报告为 DSH 自审，**不是** ChatGPT 独立审查通过，也不改变任何治理状态。
- `source_section`/`source_role` 在集合级（multi-field）finding 中可能为 null/`§51.2` 之类粗粒度；`source_row` 对集合级差异为 null（不适用），单字段项已给出。
- 跨源 `ir_condconf` 的 `source_section`/`source_role` 为逗号拼接字符串（非数组），但另有 source_sections/source_roles/logical_rows 数组字段；可后续统一类型。
- `model()`/`build_43()`/`build_39()`/`build_50()` 等旧 helper 仍存在（仅兼容/测试用，未被 check 调用）；可进一步清理，避免“旁路”误读。
- §41.2 自然语言 PAIR 仅令牌核对；IR 逻辑行号仍非 Markdown 物理行号；SQLite 运行时行为 SPECIFICATION_REVIEW_ONLY；B-1/B-2 仍 BLOCKING。
- 未修改 ADR，也未发布到 GitHub（任务要求本地修复与报告，等待独立审查）。

## 8. 对 C1–C4 的逐项重新判定（修复后 DSH 自审）

| 项 | 原对账结论 | 修复后 DSH 判定 | 关键证据 |
|---|---|---|---|
| C1 | PARTIALLY RESOLVED | **RESOLVED（DSH 重判）** | by_role 含 inherited=34, sum 633；X06 inherited IR/dup；G04 IR/inherit；X04 循环 exit2；X05 缺源 IR/inherit；Y15 多层 24 字段 |
| C2 | FAIL | **RESOLVED（DSH 重判）** | IRX 删除；G01→IR/condconf；X01 跨源→IR/condconf；X03→IR/conflict；X02/D01/D02 exit2；BASELINE 0 |
| C3 | FAIL | **RESOLVED（DSH 重判）** | canonical/normcat 删除；header_key 显式白名单；toks_ordered 保留 ?/=；field_tokens 校验；转义竖线；Y09–Y12；G05/G06/E01 |
| C4 | FAIL | **RESOLVED（DSH 重判）** | make_finding 显式 13 字段；make_findings 拒 tuple；expected/actual/condition/origin 真值（Y04/Y06）；ID 稳定/JSON-human 一致（Y07/Y08） |

这些重判仅表示 DSH 自审认为修复到位，**仍须 ChatGPT 独立审查确认**。

## 9. 修改文件清单

- `reports/ADR_B2_PES_V3_DRAFT_REVIEW_NOTES.md`（修订 §0/§1/§3/§4/§5/§6 并嵌入 verify_r20 v9.0）— 唯一修改的正式授权候选文件。
- `R20_REMEDIATION_REPORT.md`（本报告，新建）。
- `reports/ADR_B2_PES_V3_DRAFT.md` — **未修改**（SHA 未变 `fc2001…7dde3`）。
- 未修改 GitHub 仓库，未执行任何 PoC、SQLite 写入、迁移、恢复、WAL、多进程/fencing 实验；未改变治理状态。

