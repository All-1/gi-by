# Component Context: bp_materials_for_dealers

## 1. Purpose

Educational, technical, and informational **Materials** for dealers: a `material` content type, Gutenberg editing, a browser-side PDF-to-Gutenberg importer, and reading inside the personal account.

**This directory holds the product spec only.** There is no plugin entry point, `src/`, schema, or admin UI here yet.

| Concern | Owner (specified, not built) |
|---------|------------------------------|
| `material` content type, taxonomies, Gutenberg admin, PDF importer, commit pipeline, server-side content provider | This plugin |
| End-user reader and the existing account authorization check | **`bp_contracts`** |
| Knowledge tests, hints, and the dealer **Материалы** catalog page | **`bp_knowledge_tests`** — a different feature |

**Parent:** [Site PROJECT_CONTEXT.md](../../../PROJECT_CONTEXT.md)  
**Shell (reader, later):** [bp_contracts/PROJECT_CONTEXT.md](../bp_contracts/PROJECT_CONTEXT.md)  
**Related product:** [bp_knowledge_tests/PROJECT_CONTEXT.md](../bp_knowledge_tests/PROJECT_CONTEXT.md)

## Child directories

| Directory | Context |
|-----------|---------|
| [spec/](./spec/PROJECT_CONTEXT.md) | PRD, architecture, code architecture, implementation plan |

---

## 2. How to read documentation

| Layer | Document | Use when |
|-------|----------|----------|
| **Product** | [PRD](./spec/Materials%20Plugin%20%E2%80%94%20PRD%20%28updated%202026-12-03%29.md) | What V1 must do |
| **System design** | [Architecture](./spec/Materials%20Plugin%20%E2%80%94%20Architecture%20%28updated%202026-12-03%29.md) | Boundaries, security, agreed decisions |
| **Code design** | [Code Architecture](./spec/Materials%20Plugin%20%E2%80%94%20Code%20Architecture%20%28updated%202026-12-03%29.md) | Proposed classes, directories, APIs |
| **Execution** | [Implementation plan v1.2](./spec/Materials_Plugin_Implementation_Plan_2026-12-03_v1.2.md) | Task order only |
| **Index** | [spec/PROJECT_CONTEXT.md](./spec/PROJECT_CONTEXT.md) | Map and editing rules |

**Rule:** The implementation plan does not change product or architecture decisions. [DEVELOPMENT_RULES.md](../../../DEVELOPMENT_RULES.md) §2.10 wins on bootstrap, class size, and test tooling. The Materials spec wins on product behavior, the account-access boundary, and the data model. Behavior that is later built belongs in the lowest `PROJECT_CONTEXT.md` that covers that code, plus [CHANGELOG.md](../../../CHANGELOG.md) when the change is significant.

---

## 3. Name boundary

| Path | What it is |
|------|------------|
| `bp_materials_for_dealers` | This plugin. Educational Materials and the PDF importer. Directory and slug agreed 2026-12-08. |
| [`bp_materials`](../bp_materials/PROJECT_CONTEXT.md) | Existing kitchen accessories and the `gi_kitchen_material` dictionary. |

Table names `gi_new_material_*` remain **Proposed**. The spec still uses REST namespace `bp-materials/v1` and PHP namespace `BpMaterials`. The repo entry file is `index.php` ([DEVELOPMENT_RULES.md](../../../DEVELOPMENT_RULES.md) §2.10); the spec’s `bp-materials.php` is a proposal.

**Status:** specs linked; plugin directory agreed; implementation not started.
