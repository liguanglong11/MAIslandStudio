# MAIsland Product Development Baseline — Sanitization Record

> **Recorded at:** 2026-12-14T23:34:26+08:00  
> **Scope:** five product-development baseline reports for review branch `review/product-development-baseline-20261214`  
> **Status:** sanitized-copy record; this is a scoped report-review artifact, not a Clean Release or first official release authorization.

## What was changed

| Category | Change | Occurrences |
|---|---|---:|---|
| Local absolute paths | Replaced user-home paths with neutral labels: repository root, `external-clean-release-design/`, `external-adversarial-review/`, `external-history-audit/`. | 6 occurrences in 2 reports |
| Local host detail | Removed OS version, CPU architecture and memory size from the PoC environment line; software versions and measurements retained. | 1 phrase in `MAISLAND_POC_EVIDENCE_REGISTER.md` |
| Derived embedded digest | For the two changed Markdown reports, the `SHA-256 (self-excluding)` field was recalculated for the sanitized text using the existing `__SELF_SHA256__` placeholder convention. | 2 fields |
| Unchanged copies | `MAISLAND_PRODUCT_DEVELOPMENT_BASELINE.md` and `MAISLAND_MVP_REMAINING_WORK.md` contained none of the flagged values and are byte-identical to the original files. | 2 reports |

No password, token, private-key block, connection-string credential or other credential was found in these five reports. No file outside the five-report scope plus this record was added.

## SHA-256 values (detached file hashes)

| File | Original file SHA-256 | Sanitized file SHA-256 |
|---|---|---|
| `MAISLAND_PRODUCT_DEVELOPMENT_BASELINE.md` | `fc57fc4a76af0e543ee4241b53f281789110a448008e8971c87db27d1c376cce` | `fc57fc4a76af0e543ee4241b53f281789110a448008e8971c87db27d1c376cce` |
| `MAISLAND_PHASE_COMPLETION_MATRIX.csv` | `d08c29af2489a78f4ba0a844b0847acb8cdc86a29016b386f4028d5e809a6396` | `287bfb2e0691a4e8e497b44dc499c860fa661398e41462e79aed308c72fd63b3` |
| `MAISLAND_POC_EVIDENCE_REGISTER.md` | `6b86c91006bb06c8f02b47a4b45063f751e3eab5ca5a7c0b3256ff9d84ec600a` | `9f97e591dd4972cfe03e674db546763d1627595569b13b3cfa858b2e3b52208a` |
| `MAISLAND_MVP_REMAINING_WORK.md` | `a583adfc26e082e4d8791f24db539c442be12744cc700f40d8e8e91744654418` | `a583adfc26e082e4d8791f24db539c442be12744cc700f40d8e8e91744654418` |
| `MAISLAND_PROGRESS_EVIDENCE_INDEX.md` | `54346f28438ba418caf65c17db16558c0be98d1ec89d564631aa4a3b4f55654f` | `8bbb71e6de6b93affc9eb1112d940ea7c45fb7b102025b4d07a49b97791bb50f` |

All other bytes are unchanged. The sanitized copies do not all match the original file hashes: the paths/host detail were changed in three reports, and their detached SHA-256 values differ accordingly. The original source reports remain untouched in their source directory; this record does not restate their local path.

## Verification method

- Read all five source reports in full; searched for home paths, e-mail/IP/credential patterns, host/OS detail, and personal identifiers; compared each sanitized copy with its source.
- Verified no user-home absolute path prefix remains in the five sanitized reports; validated the CSV has the same 46 rows and 14 columns after sanitization.
- Recomputed SHA-256 from the final upload bytes. The branch contains only the five reports and this record under `reports/product-development-baseline/`.
