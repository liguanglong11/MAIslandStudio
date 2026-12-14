
# MAIsland MVP Remaining Work and Critical Path

> **Document version:** 1.0 (initial planning basis; not an approved WBS)  
> **Generated at:** 2026-12-14T22:52:38+08:00 (2026-12-14T14:52:38Z)  
> **Baseline:** local HEAD `98acba8a136a3ff4b3e17c14ea4362e2c5a6b4fd`; local root `43d75e547966a5a8a5c67d21dfdb49d84afdebee`  
> **SHA-256 (self-excluding):** `a358b1d2d415259d34badcb2c23b1ae0fbb236b3b7e3c7fa7dfb3ff719a32643`

## 0. Scope definition and caveats

There is **no approved MVP charter or DoD** in the repository. The closest candidate is the **1.0 discovery-platform scope** (`01_PRODUCT_SPEC.md:96–109`): resource library, search, detail, opportunity discovery, AI, user, admin, monetization, compliance. The term “1.0（MVP，3 个月）” appears only in unapproved research (`06:216`), and its three-month claim is **not an approved schedule**. I use the 1.0 scope as the provisional MVP boundary for this planning analysis only. If Human adopts a different MVP, the list and percentages change.

Also, **M1–M4.2 are not defined in the MAIsland documents** (only a passing reference to M1 data-model detail exists at `02:370`, `03:584`). The phase labels in this document are the auditor's **proposed initial sequence**, not official plans.

**Starting point:** stage M0 engineering preparation; M0-4.1B closed; M0-4.2 documentation baseline recorded; M0-4.2 subject (PoCs + stack freeze) not closed; **no application code, app dependencies, database, tests, or runnable/startable product entry exist**. MVP feature implementation is **0%**.

## 1. Remaining work by gate (proposed phase map)

### R0 — Complete the M0-4.2 validation/decision gate (highest priority)

| Work item | Prerequisites | Acceptance evidence required |
|---|---|---|
| R0.1 Reconcile the evidence baseline | Human ownership; no code needed | Correct dated references to PoC-1 execution/result in `04`, `05`, `10`; no current-state sentence says “PoC 未执行”; no gate status contradicts an approval that actually occurred |
| R0.2 Re-establish authorized gates / record versions | Owner/审批 record; `10:79–84` currently shows G1–G5 unapproved | Dated approvals and scope for every future action; no PoC-1 approval → PoC-1B inference |
| R0.3 Decide PoC-1 remediation | Human approval; preserve failed result | Written remediation plan + approval; re-test rules; original failed evidence retained |
| R0.4 Finish mandatory PoC suite | G1/G2 etc.; PoC spec and 10:898–916 | Gate-passing evidence for PoC-2, 2B, 3, 4, 5, 6, 8 preferably in the specified dependency order: **2B → 8 → 4 → 5 → 2 → 3 → 6** (PoC-1 must be remedied/re-decided). PoC-7 is optional. `10:125–142,898–916` |
| R0.5 Resolve `06` review M1–M10 and architecture open questions | Project owner; architecture research | Approved revision or explicit deferral; AR-Q1–AR-Q11 decisions (`02:795–805`) closed enough to freeze data model |
| R0.6 Data classification & processing-region matrix | User/legal; `04:253` says not started | Approved classifications/retention; deployment-region decision; this gates data model and hosting |
| R0.7 Freeze technology stack and versions (`D-150`) | PoC outcomes; 03 decisions D-132–D-143 / D-163–D-168 approvals | Written decision entries; approved versions for framework, ORM, DB, search, auth, provider; only then can dependencies enter `package.json` (`04:51–54,254`; `02:19`)
| R0.8 Remote / clean-release prerequisites (publication path) | Human scope; GitHub recheck; identity; branch protection | Clean Release Line is currently **BLOCKED** after 21 findings; resolve/re-review before any push. This blocks collaboration/publication, not local MVP coding by itself |

Gate R0 exit: **all required PoCs have pass evidence or a documented, approved alternative; tech stack is frozen; data classification/region decisions exist; the outstanding product architecture questions no longer block M1**. Current status: **not met**.

### R1 — M1: turn architecture into an executable detailed design

| Work item | Prerequisites | Acceptance evidence required |
|---|---|---|
| R1.1 Detailed data model | R0.7 stack + data model decisions | SQL tables/columns/keys/indexes for 1.0 objects; migration IDs; ERD; all platform 1.0 invariants reviewed (`02:263–367`, `02:370` explicitly defers SQL/index/field detail to M1; `03:584`) |
| R1.2 Module/API contracts | R0.5; architecture baseline | Interfaces between `res.*`, `opp.*`, `rev.*`, AI, user, admin; ownership boundary and transaction rules; no ambiguity over contract shape |
| R1.3 Auth/RBAC/session design | chosen login method (AR-Q5), capability policy | Approval for user roles vs admin RBAC (`02:635–666`); session/auth design including rate limits/security |
| R1.4 UI/UX specification | Product decisions (PS-Q7 etc.) | Page/route inventory for F1–F7; acceptance states; responsive/mobile decision; content and disclosure requirements (`01:148–245`, `01:523–540`) |
| R1.5 Test/data-quality plan | R1.1–R1.4; approved acceptance targets | Unit/integration/E2E/data-quality/recommendation tests traced to requirements; fixtures + target metrics; owner sign-off. The generic test strategy only exists at `02:755–764` |
| R1.6 Ops/deployment design | Cloud/region, data classification, budget | Environment topology, backup/observability, migration/rollback, NFR acceptance plan (`02:726–746`; `02:791–805`) |

Gate R1 exit: approved detailed design allows a development team to start without inventing contract/decision details. **No M1 deliverable exists; this is a proposed phase.**

### R2 — M2: implement the 1.0 product (current 0%)

Build all nine 1.0 capability domains from `01:96–109`. No code exists; add:

| Workstream | Minimum implementation outcome for MVP | Dependencies / acceptance anchor |
|---|---|---|
| W1 Resource library | Tool entity, categories/tags, source, price, verification status; typed model and data ingestion | `01:96–100`; R1 data model; all fields/rules in `01:248–299` |
| W2 Search | Full-text search, structured filters (category/tag/price/region/verification), sorting | `01:99`; must use accepted search design after PoC-1 remediation |
| W3 Tool detail | Evidence source/verification time/price table/related tools | `01:100`; F3 (`01:170–183`) |
| W4 Opportunity discovery | Search/filter/list/detail, favorite/unfavorite, favorite list; explicitly no application eligibility | `01:101,165–214`; F7 |
| W5 AI recommendation | Single-turn requirement parsing → tool candidates → evidence-based explanation; opportunity explanation | `01:102`, `01:299–355`; provider approval; budget. Must never output unsupported claims (`01:320–331`) |
| W6 User functions | Favorites, feedback, corrections; account/auth as approved | `01:103`, `01:170–183`, `02:635–666` |
| W7 Admin | Resource CRUD, bulk import, verification queue, correction queue, opportunity entry/verification | `01:104`, `01:462–492` |
| W8 Monetization | Affiliate programme, promotion links, click tracking, three attribution methods, commission ledger, disclosure, reconciliation | `01:105`, `01:356–447`; no 1.0 payment/settlement (`01:110–124`) |
| W9 Compliance | Privacy policy, disclosure copy, retention, audit log, opportunity authenticity marking | `01:106`, `01:449–461`, `02:742–753` |

Cross-cutting implementation must include domain boundary enforcement (`02:155–196`), migration ownership, capability gating/activation (`02:219–242`), error handling, observability, data-quality controls, and secure configuration. Existing environment script/package skeleton are not counted as feature implementation.

Gate R2 acceptance (proposed, needs Human approval): every 1.0 scope capability passes linked requirement acceptance; no implementation contrary to approved decisions; code builds from a clean checkout with pinned dependencies; no critical security blocker; user-visible smoke flows work.

### R3 — M3: integration testing and MVP acceptance

From `02:755–764` and `01:508–561`:

- unit tests for money/attribution/evidence/state machines;
- integration tests with the chosen PostgreSQL for migrations, transactions, idempotency and outbox;
- Playwright E2E for search → detail → outbound, admin approval; browser install must first be authorized (currently P2 not approved; no browser files);
- data-quality checks for missing sources, expiry, conflict, duplication;
- recommendation regression/quality set with approved thresholds;
- security/NFR checks for auth, rate limits, logging, privacy, retention, backup/restore;
- integrated acceptance against the approved 1.0 acceptance/DoD — **targets are currently “待确认”** (`01:508–521`), so they must be set before gate scoring.

Gate R3 exit: approved test suite passes with recorded results, no open critical defect, measurable target acceptance completed. **0 tests exist today.**

### R4 — M4: staging/production deployment and launch readiness

- build/CI pipeline; pinned lockfile and reproducible dependency install;
- staging environment and migration rehearsal; rollback drill;
- production PostgreSQL/cloud/object storage/CDN/domain/TLS, affordable budget (proposed range `02:738`), hosting/ICP/region decisions;
- observability, structured logs, error reporting, dashboards, backups/restore tests;
- security/compliance review, privacy stuff, registration/ICP/terms/disclosures (`02:742–753`);
- release provenance/security gate and separately approved clean GitHub release.

Gate R4 exit: staged user journeys pass; rollback/backup tested; production conditions and legal/compliance approvals exist; release identity/security gate approved. This is **not started**.

## 2. Critical path and dependencies

```text
Correct/re-authorize baseline state (R0.1–R0.2)
   ├─ Data classification / region (R0.6) ─────────────┐
   ├─ PoC-1 remediation decision ──┐                    │
   ├─ PoC-2B ORM ──> PoC-8/4/5/2/3/6 via gates       │
   └─ 06 revisions + architecture Q closure ──┐       │
                                               ▼       ▼
                                  R0.7 tech stack freeze + data model
                                                  │
                                        R1 detailed schema/API/UI/test
                                                  │
                                   R2 implement 9 1.0 capability domains
                                                  │
                                        R3 integration/E2E/acceptance
                                                  │
                                        R4 staging → production → launch
```

- **Critical path now:** baseline state correction + authorized gate record → PoC completion/stack freeze → detailed data/API design → core implementation → integration/E2E → deployment/launch. Data classification/region should start in parallel; it can block R1 data model and R4 hosting. 
- Do not start feature implementation before the stack decisions are frozen; `02:9` says all specific technology choices remain proposals and `04:51` says no named technology may be treated as approved (`04:54,D-150`; 02:9). Do not treat PoC-1 failure as permission to choose a replacement without a new decision.
- The clean release line is blocked separately by adversarial review; no branch, temp repo, commit, fetch or push is authorized. It is an engineering publication dependency, not a substitute for product work.

## 3. MVP acceptance criteria (to be approved; not yet official)

A credible MVP candidate is “done” only when all of the following are evidenced:

1. All 1.0 capability domains above have traceable requirements, implemented code and linked tests; all prohibited/1.0-inactive features remain disabled.
2. Application starts from a clean checkout with pinned dependencies; database migrations apply on a fresh DB and roll back cleanly; no unresolved blocker.
3. `02:755–764` test layers pass, with recorded results; recommendation quality thresholds are agreed and met; success-metric targets (currently pending `01:508–521`) are set and measured.
4. Security/privacy/compliance checks for 1.0 pass; no secret or local data is released; data classification and retention decisions are applied.
5. Staging deployment, backup/restore, monitoring and rollback are demonstrated; production launch go/no-go is recorded.
6. A human-approved MVP/DoD and an approved release scope exist. **Without them there is no objective pass/fail standard.**

## 4. What cannot be estimated yet

- A delivery date or team-size estimate: no approved WBS, no capacity/velocity baseline, no target MVP date (the “3 months” in 06 is unapproved research).
- Whether additional PoCs beyond PoC-1 are necessary for every 1.0 feature: yes by current spec; result will shape M1.
- Which candidate components are selected: no stack/version/vendor is frozen.
- Exact effort split/percentages beyond the initial funding-style model in the baseline: open decisions and missing detailed design prevent a reliable bottom-up estimate.

## 5. Immediate next-step checklist

- [ ] Human/owner reconciles `04`/`05`/`10` PoC/gate statements with `evidence/poc-1/` without changing evidence.
- [ ] Authorize (or reject) PoC-1 remediation; separately respect PoC-1B boundary.
- [ ] Approve/disapprove gates and complete PoC-2B/8/4/5/2/3/6 (PoC-7 optional).
- [ ] Resolve technology decisions; write `D-150` freeze entries.
- [ ] Start data classification + deployment-region work.
- [ ] Approve MVP scope/DoD, success targets, and the detailed phase plan.
- [ ] Then enter M1 detailed design — not before.

**Status: the project is not at MVP. It is at a documentation/validation boundary inside M0; the actual MVP implementation remains ahead.**
