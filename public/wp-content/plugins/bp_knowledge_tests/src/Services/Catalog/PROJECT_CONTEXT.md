# Component Context: bp_knowledge_tests/src/Services/Catalog

Test-factory CRUD. `gi_new_tests.version` starts at 1. `TestCatalog::recordSavedVersion` adds 1 after **Сохранить тест** on an existing test. Critical update adds 1 in `CriticalUpdateTest`. Question and answer writes do not add their own increment.

**Parent:** [../PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md)

| Service | Operations |
|---------|------------|
| `TestCatalog` | `listAll`, `find`, `create`, `update`, `delete` |
| `QuestionCatalog` | per-test questions CRUD |
| `AnswerCatalog` | answer **options**; `setCorrectAnswerIdsForQuestion`, `maximumCorrectForTest` |
| `ConfigCatalog` | `gi_new_test_config` get/set |
| `ConfigSaveService` | batch settings + achievement recalc trigger |
| `AdminConfigValidator` | allowlisted keys / value validation |

HTTP: [../../Infrastructure/Http/PROJECT_CONTEXT.md](../../Infrastructure/Http/PROJECT_CONTEXT.md).
