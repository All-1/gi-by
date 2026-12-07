# Component Context: bp_knowledge_tests/admin/src/api

REST client for `bp-knowledge-tests/v1`.

**Parent:** [../PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md)

| File | Role |
|------|------|
| `client.ts` | `fetch` + nonce header |
| `catalog.ts` | Tests, questions, answers, critical update |
| `draft.ts` | In-memory questions/answers; writes them only from save and critical update |
| `config.ts` | Settings GET/PATCH |
| `reporting.ts` | Results + analytics |
| `types.ts` | Shared DTOs |

Uses `window.bpKnowledgeTestsAdmin.restUrl` and `restNonce`.
