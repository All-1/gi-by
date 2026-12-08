# Component Context: bp_materials_for_dealers/spec

Product requirements and engineering plans for educational Materials and the PDF-to-Gutenberg importer. **Spec prose wins over later code comments** when they disagree; code should be fixed, or the spec updated by an explicit decision.

**Parent:** [../PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md)

## Child directories

No subdirectories. The four documents below live in this folder.

---

## Document map

Source-of-truth order is top to bottom. A lower document must not silently change a higher one.

| Order | File | Audience | Contents |
|-------|------|----------|----------|
| 1 | [Materials Plugin — PRD (updated 2026-12-03).md](./Materials%20Plugin%20%E2%80%94%20PRD%20%28updated%202026-12-03%29.md) | Product, QA | Requirements and V1 acceptance |
| 2 | [Materials Plugin — Architecture (updated 2026-12-03).md](./Materials%20Plugin%20%E2%80%94%20Architecture%20%28updated%202026-12-03%29.md) | Architects | Boundaries, security, agreed decisions, open items §14 |
| 3 | [Materials Plugin — Code Architecture (updated 2026-12-03).md](./Materials%20Plugin%20%E2%80%94%20Code%20Architecture%20%28updated%202026-12-03%29.md) | Developers | Proposed classes, directories, REST, persistence |
| 4 | [Materials_Plugin_Implementation_Plan_2026-12-03_v1.2.md](./Materials_Plugin_Implementation_Plan_2026-12-03_v1.2.md) | Developers | Phases 0–10, task order, step-size rules |

---

## Where the work lands

Nothing in this folder is implemented. When a phase starts, code follows [DEVELOPMENT_RULES.md](../../../../DEVELOPMENT_RULES.md) §2.8–§2.10 and the code architecture. §2.10 wins on bootstrap, class size, and test tooling. The spec wins on product behavior, the account-access boundary, and the data model.

| Spec area | Intended location |
|-----------|-------------------|
| CPT, importer, commit, content provider | This plugin (`bp_materials_for_dealers`) |
| Account reader and authorization check | [`bp_contracts`](../../bp_contracts/PROJECT_CONTEXT.md) — specified, not built |
| Testing System §§2.9, 21, 22, 24, 25 | [`Testing System — Project Documentation.md`](../../bp_knowledge_tests/spec/Testing%20System%20%E2%80%94%20Project%20Documentation.md) |

The dealer **Материалы** page in knowledge tests is topic explanations for a test. It is not this Materials plugin.

---

## Editing rules

1. **PRD** — do not rewrite requirements silently. Record an explicit decision, then update Architecture if the boundary changes.
2. **Architecture** — system boundaries and the security model stay here. Code Architecture may add **Proposed** implementation detail; it does not become a product requirement on its own.
3. **Implementation plan** — ordering and task size only. Stop the affected step if it conflicts with the three documents above.
4. **Cross-links** — link the December 2026 filenames in this folder. The Testing System document lives under `bp_knowledge_tests/spec/`, not as a copy here.

---

## Phase status (at a glance)

| Phase | Scope | Status |
|-------|--------|--------|
| — | Specs in the repo and linked from project context | Done |
| 0 | Check assumptions against this repository | Not started |
| 1–10 | Plugin, reader, importer, acceptance | Not started — see the implementation plan |
