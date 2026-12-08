# Materials Plugin — Implementation Plan

**Version:** 1.2  
**Date:** 2026-12-03  
**Updated:** 2026-12-03 — redundant task boundaries and repeated instructions simplified; tests remain part of each implementation step.
**Scope:** V1 WordPress Materials Plugin (`bp_materials_for_dealers`), integrated browser-side PDF-to-Gutenberg importer, and the required personal-account reader integration in `bp_contracts`.

## 1. Purpose

This plan turns the three project documents into a dependency-ordered sequence of small AI-assisted coding tasks. It is an execution plan, not a replacement for the source documents. Version 1.2 removes avoidable task fragmentation and repeated instructions while preserving the agreed V1 scope, test coverage and code-size limit.

### Source-of-truth order

1. **[Materials Plugin — PRD](Materials%20Plugin%20%E2%80%94%20PRD%20%28updated%202026-12-03%29.md):** product requirements and V1 acceptance criteria.
2. **[Materials Plugin — Architecture](Materials%20Plugin%20%E2%80%94%20Architecture%20%28updated%202026-12-03%29.md):** system boundaries, agreed decisions, security model and architectural constraints.
3. **[Materials Plugin — Code Architecture](Materials%20Plugin%20%E2%80%94%20Code%20Architecture%20%28updated%202026-12-03%29.md):** proposed classes, directories, interfaces, API contracts and implementation guidance.
4. **This Implementation Plan:** ordering and task decomposition only. It must not silently change product or architectural decisions. Index: [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

When a conflict or ambiguity is discovered, stop the affected step and resolve it against the source documents. Do not invent a new requirement to make implementation easier.

## 2. Step size and execution rules

- **Target:** no more than 800 changed handwritten lines per coding step.
- **Absolute limit:** 1,000 changed handwritten lines, including production code, tests, fixtures expressed as code, migrations and build/configuration code.
- Exclude generated build output, installed third-party dependencies, vendored Scribe.js runtime/language binaries, binary PDF/image fixtures and lockfile-only changes.
- If a task may exceed 1,000 lines, split it before implementation into independently testable tasks. Do not solve this by moving tests into a later phase.
- A step should normally produce one reviewable commit or pull request. A phase groups related completed steps and has one exit check.

### Required workflow for every step

1. Read the referenced PRD, Architecture and Code Architecture sections, then inspect the actual repository and its conventions.
2. Confirm real interfaces and dependencies before coding. Never guess `DBWorker`/`DBUtility` signatures, WordPress hooks or existing `bp_contracts` behavior.
3. Implement only the defined scope; avoid unrelated refactoring.
4. Add the tests that belong to the feature in the same step, run them and perform relevant static/build checks.
5. Verify the acceptance criteria. Stop if a prerequisite or focused test fails.
6. Report files changed, handwritten LOC, tests and commands run, results, deviations and unresolved issues (template in §7).

### Test-as-you-code policy

Testing is part of each feature, not a final-phase activity:

- Add unit/component tests in the same step as the logic or UI they cover.
- Add real WordPress/database/framework integration tests as soon as the required boundary exists. Until then, test the available layer; add the boundary test in the first step where both sides are present.
- Add JavaScript tests alongside intake, queue, worker, adapter, recognizer, IR, report and chapter components.
- Add PDF-corpus fixtures/assertions with the extraction or recognizer being introduced.
- Add Gutenberg serialization/parsing tests with each block-builder change; begin real-editor validation as soon as generated blocks exist and extend it as blocks are added.
- Add account-access and complete importer end-to-end tests when those workflows are introduced.
- Final-phase work runs the accumulated suites and genuinely cross-system scenarios; it does not create missing unit/component/integration tests.
- Every bug fix includes a regression test in the same corrective step.

A step is complete only when its feasible focused tests are present and passing. If a dependency is not available yet, record exactly which integration test is deferred and add it in the first step where it can run.

## 3. Non-negotiable V1 architecture rules

These are invariants, not repeated implementation tasks. The detailed source sections remain authoritative.

- `bp_materials_for_dealers` owns the `material` CPT, taxonomies, Gutenberg administration, importer, commit pipeline and server-side `MaterialContentProvider`. `bp_contracts` owns the end-user reader and existing account authorization.
- `bp_materials_for_dealers` must not depend on `bp_contracts`, reproduce its authorization logic or expose a public Material permalink, archive, theme reader or general end-user REST read route.
- Published is an editorial status, not public access permission. End users read published Materials only through the authorized `bp_contracts` account flow; Gutenberg REST remains editor-capability protected.
- The original PDF stays in the browser and is never uploaded. One final commit request per Material carries the versioned IR, diagnostics and extracted resources; V1 has no chunked upload.
- WordPress APIs own posts, taxonomies, attachments and Gutenberg serialization. Custom-table reads/writes use the existing `DBWorker` and `DBUtility` through focused repositories; any direct `$wpdb` operation must be narrow, prepared and justified.
- `gi_new_material_config` stores configuration only. `gi_new_material_idempotency_keys` stores only commit-coordination state, not import history, reports, PDF, IR or image payloads.
- Idempotency claims use the unique scoped key and conditional owner-token updates, never read-then-write locking. Expiry cleanup must preserve active and `cleanup_required` records.
- Reports/status checkpoints live in browser `localStorage` under the agreed lifecycle. Full IR and binary resources remain in memory and are not persisted there or on the server.
- Scribe.js is accessed only through `ScribeAdapter`; the versioned IR is independent of Scribe.js and Gutenberg.
- Unknown content must be represented by an editable node, visual fallback or `material-placeholder` and reported. Placeholders block publishing.
- Imported images use ordinary WordPress uploads; direct URLs are publicly reachable by URL, an accepted V1 risk. No Material-specific caching is introduced.
- Do not add a separate importer plugin, server-side PDF processor, queue server, message broker, new authentication system, read-progress tracking or future Material picker in V1.

## 4. Phase overview

The revised plan contains **57 bounded tasks across 11 phases**. Investigation tasks are distinguished from coding tasks; every coding task remains below the 1,000-line hard limit.

| Phase | Name | Main outcome |
|---|---|---|
| 0 | Repository and dependency verification | Implementation assumptions checked against real repositories and installed framework |
| 1 | Plugin foundation | Activatable plugin and JavaScript build foundation |
| 2 | Material content model and access boundary | Native Material administration and trusted account content-provider integration |
| 3 | Placeholder publishing protection | Publishing blocked while placeholder content remains |
| 4 | Database and configuration | Both custom tables, shared-facade repositories, idempotency state and cleanup |
| 5 | PHP import/commit pipeline | A validated IR can be committed safely into a Draft Material |
| 6 | Browser importer foundation | Admin screen, local file queue, progress, statuses and report storage |
| 7 | Scribe.js extraction | Local browser text extraction/OCR and worker processing |
| 8 | Recognition and IR construction | Recognized structure, fallbacks and chapter-ready IR |
| 9 | End-to-end importer workflow | Commit, retry, report merge, multi-PDF isolation and chapter splitting |
| 10 | Cross-system verification and V1 acceptance | Run accumulated tests and verify complete workflows, security and deployment readiness |

A phase may contain investigation/documentation tasks as well as code. Phase dependencies are listed on each step; a later phase need not wait for unrelated work when its explicit dependencies are satisfied.

# Phase 0 — Repository and dependency verification

**Phase goal:** remove implementation assumptions that cannot safely be guessed from architecture documents. This phase should not add product functionality.

**Primary source sections:** Architecture §§7.2–7.3, 14; Code Architecture §§4–5, 9.3, 10, 13; PRD §§6.1, 6.4, 8.

## 0.1 — Inspect the actual WordPress/plugin repositories

**Type:** investigation; no production-code change  
**Dependencies:** none  
**Budget:** no code

**Work**
- Locate the WordPress root and the directories `bp_materials_for_dealers`, `bp_contracts`, and `wordpress_framework`.
- Record current PHP, WordPress, MySQL/MariaDB and Node/npm versions used by the target environment.
- Inspect existing plugin bootstrap conventions, Composer autoloading, namespaces, activation hooks, admin menu patterns and asset enqueueing.
- Identify the existing test runners and how integration tests obtain a real WordPress installation.
- The Materials plugin directory is `wp-content/plugins/bp_materials_for_dealers`. `wp-content/plugins/bp_materials` is the existing kitchen accessories plugin; do not create this product there and do not modify that plugin.
- Identify the actual `bp_contracts` account handler, reader/modal entry point, styles and centralized authorization method.

**Verification**
- Record the existing PHP/JavaScript test commands and locate the WordPress integration and browser/e2e test harnesses. Do not create a new harness or placeholder smoke test during repository discovery.

**Acceptance criteria**
- A short repository map exists with exact paths and conventions.
- The implementation plan's proposed paths are mapped to actual repository paths.
- No files are modified merely to make the repository resemble the proposed tree.

## 0.2 — Verify `DBWorker` and `DBUtility` capabilities

**Type:** investigation; no production-code change  
**Dependencies:** 0.1  
**Budget:** no code

**Work**
- Read the actual `DBWorker` and `DBUtility` implementations and their existing call sites.
- Confirm APIs for inserts, unique-key conflict handling, conditional updates, fetch operations, prepared parameters and error reporting.
- Specifically determine whether the facades can express:
  - atomic insert protected by the unique `(operation_scope, key_hash)` index;
  - conditional owner-token/status updates;
  - lease heartbeat and stale-owner takeover;
  - cleanup selection/deletion by status and expiry.
- Confirm which schema operations require WordPress schema APIs such as `dbDelta()`.
- If a required atomic statement is unsupported, identify the narrowest prepared `$wpdb` operation that must be isolated in the repository.

**Verification**
- Use a disposable database probe to confirm the required atomic and conditional operations. Treat the probe as a temporary capability check; implement durable adapter/repository tests in Phase 4.

**Acceptance criteria**
- A method/signature map is recorded using the real framework API.
- The team knows exactly which, if any, operations need isolated `$wpdb` statements.
- No parallel database abstraction or speculative facade wrapper is introduced.

## 0.3 — Verify Scribe.js distribution and capabilities

**Type:** technical spike; temporary test code only  
**Dependencies:** 0.1  
**Budget:** no more than 300 LOC of temporary spike code

**Work**
- Inspect the selected `scribe.js-ocr` distribution and identify the minimum runtime files, worker assets, WASM and English/Russian language data.
- Determine whether a standalone browser-ready runtime is sufficient.
- Only use the site-root vendor/dependency repository if npm installation, a build step or multiple runtime files are actually required. Otherwise plan to keep the runtime under `bp_materials_for_dealers/assets/js/vendor/`.
- Verify local asset loading, worker compatibility and correct `.wasm` MIME serving in the target environment.
- Test text extraction, OCR, word positions/confidence, layout evidence, embedded-image extraction and page-region rendering against representative PDFs.
- Record the AGPL-3.0 dependency and its accepted-but-not-legally-cleared status. Do not characterize this spike as legal clearance.

**Verification**
- Use a temporary browser spike and a small representative PDF set to establish what the package can do. Record the results and retain useful input fixtures; add maintained automated tests when the final runtime and adapter are implemented in Phase 7.

**Acceptance criteria**
- The chosen packaging route is documented with the exact required files.
- A minimal browser test proves the runtime can be loaded locally.
- Unsupported or unreliable capabilities are recorded with a proposed adapter-level fallback.
- The IR contract is not changed to fit Scribe.js output.

## 0.4 — Freeze the V1 IR and REST contract fixtures

**Type:** contract/documentation and fixture task  
**Dependencies:** 0.1, 0.3  
**Budget:** no more than 500 LOC of schema/fixture/test code

**Work**
- Translate the conceptual version-1 IR in the Architecture and Code Architecture documents into a strict, versioned schema/validator fixture.
- Define allowed node types, required fields, inline allow-list, resource references, diagnostic metadata and image/fallback resource shape without changing the documented semantics.
- Confirm Gutenberg list/table nested structures against the target WordPress/Gutenberg baseline; record verified shapes as fixtures.
- Define the import request, success response and stable error-code envelope from Code Architecture §10.
- Define request fingerprint inputs so semantically identical retries have stable canonicalization. Include operation scope, IR and resource metadata/content hashes; do not include the raw PDF.
- Keep diagnostic page references out of saved Material content and post metadata.

**Tests to add/run in this step:**
- Add valid and invalid JSON fixtures and executable contract tests for schema version, node/resource shapes, resource references and request/response envelopes.
- Include regression fixtures for unknown node types, unsupported schema versions, malformed nested structures and mismatched resource IDs.

**Acceptance criteria**
- Version 1 has a documented schema and valid/invalid fixtures.
- Request and response examples are testable.
- Unsupported versions and unknown unsafe node/resource shapes have defined rejection behavior.
- No unapproved product behavior or new persistent storage is added.

**Phase exit check**
- The real repository conventions, DB facade limitations, Scribe packaging and versioned API contract are known.
- Phase 1 must not begin against guessed interfaces.

---

# Phase 1 — Plugin foundation

**Phase goal:** create an activatable plugin, its composition root and a repeatable JavaScript build.

**Primary source sections:** Code Architecture §§4–6, 22–24; Architecture §§5, 12.1.

## 1.1 — Create the plugin bootstrap and composition root

**Dependencies:** Phase 0.1  
**Code budget:** ≤800 LOC

**Work**
- Create `bp-materials.php` using the repository's actual plugin conventions; define version, path and URL constants and register activation/deactivation hooks.
- Set up Composer PSR-4 autoloading for the agreed plugin namespace (for example `BpMaterials\`). Load the autoloader when required and show an administrator-visible diagnostic if a required dependency is missing.
- Create `Plugin` as the composition root. Use explicit wiring and constructor injection; do not introduce a general-purpose DI container.
- Keep the entry file free of business logic. Wire components as they are introduced in later phases rather than creating placeholder services for classes that do not yet exist.
- Do not delete Materials, taxonomies, attachments or configuration on deactivation/uninstall.

**Tests to add/run in this step:**
- Add bootstrap and composition-root tests for activation/loading, autoloading diagnostics, hook registration and safe deactivation.
- Verify activation/deactivation preserves existing content and plugin data.

**Acceptance criteria**
- WordPress activates the plugin, the composition root boots once, and the entry file contains no business rules.
- Missing required dependencies produce a controlled admin diagnostic.

## 1.2 — Configure the JavaScript build foundation

**Dependencies:** 1.1, 0.3  
**Code budget:** ≤700 LOC, excluding generated build files and lockfile-only changes

**Work**
- Add `package.json` and `@wordpress/scripts` configuration using repository conventions.
- Create the importer entry point and configure a worker entry/build path if required by the verified bundler setup.
- Externalize WordPress packages according to standard build conventions where appropriate.
- Keep Scribe.js runtime/language data local. Do not add site-root npm dependencies unless Phase 0 proved they are required.

**Tests to add/run in this step:**
- Add build checks for the importer and worker entry points and verify emitted asset references resolve.
- Establish the JavaScript test command with a minimal test that later feature tests can extend.

**Acceptance criteria**
- Build/test commands run and the importer bundle and worker assets can be enqueued by later admin work.
- No unnecessary site-root npm installation or CDN runtime dependency is introduced.

**Phase exit check**
- Plugin activation and the JavaScript build work on the minimum supported baseline: WordPress 7.1 and PHP 8.3+.

# Phase 2 — Material content model and access boundary

**Phase goal:** deliver native WordPress Material management and the one-way integration boundary with `bp_contracts`.

**Primary source sections:** PRD §§1.1–1.2, 7.1, 7.5, 8; Architecture §§4–5, 6.1–6.2, 9–10; Code Architecture §§3, 7–8, 11, 18–19.

## 2.1 — Register the Material CPT and taxonomies

**Dependencies:** Phase 1  
**Code budget:** ≤900 LOC

**Work**
- Implement `MaterialPostType`, `MaterialCategoryTaxonomy` and `MaterialTagTaxonomy`.
- Register the `material` CPT with title, editor, excerpt and revisions; enable the admin UI and Gutenberg REST integration under `bp-materials/v1` with base `materials`.
- Keep Draft and Published as editorial statuses. Configure the CPT as non-public/non-queryable and without public archives or permalinks.
- Register hierarchical `material_category` and flat `material_tag`, attach both to `material`, and expose them to Gutenberg using distinct protected route bases.
- Use native WordPress post/term storage. Categories provide V1 grouping; do not add another grouping entity or taxonomy.

**Tests to add/run in this step:**
- Add PHPUnit tests for CPT/taxonomy registration arguments, supported fields, hierarchy, route bases and status behavior.
- Add WordPress integration tests proving capable editors can create/edit Materials and assign/read categories and tags through native editor APIs.

**Acceptance criteria**
- Editors manage Materials and organization through native Gutenberg and taxonomy controls.
- Material content remains standard block markup in `post_content`; imported posts can be created as Draft.

## 2.2 — Restrict Gutenberg REST and taxonomy access to editors

**Dependencies:** 2.1  
**Code budget:** ≤800 LOC

**Work**
- Implement `MaterialAccessHooks` and the required native REST permission customization.
- Restrict Material collection/item reads and writes to users with the appropriate Material editing/management capabilities.
- Apply equivalent protection to Material taxonomy REST operations. Login or generic `read` capability is not sufficient.
- Keep Gutenberg administration functional for authorized editors.

**Tests to add/run in this step:**
- Add a permission matrix for anonymous users, ordinary logged-in users, capable editors and administrators across Material collection/item and taxonomy read/write routes.
- Verify denial occurs before protected content/terms are returned and retain positive editor CRUD coverage from 2.1.

**Acceptance criteria**
- Only appropriately capable users can use the Material and taxonomy REST administration routes.

## 2.3 — Disable public routes and discovery

**Dependencies:** 2.1, 2.2  
**Code budget:** ≤700 LOC

**Work**
- Exclude Material titles/content and taxonomy organization from public search, feeds, sitemaps and oEmbed. CPT permalink/archive settings are established and tested in 2.1.
- Do not create a Material theme template or public reader route.
- Apply defensive `Cache-Control: private, no-store` behavior to relevant Material responses; do not implement Material-specific caching.

**Tests to add/run in this step:**
- Add request-level tests for public URL/archive, search, feed, sitemap and oEmbed exposure, including anonymous and ordinary authenticated requests.
- Verify defensive cache headers and that editor-only REST administration from 2.2 remains available.

**Acceptance criteria**
- Public front-end and discovery surfaces do not expose Material content or organization data.

## 2.4 — Implement the trusted `MaterialContentProvider`

**Dependencies:** 2.1, 2.2  
**Code budget:** ≤600 LOC

**Work**
- Implement the internal server-side `MaterialContentProvider` using WordPress APIs.
- Return the content needed by the account reader. Do not register a public HTTP route.
- Treat Draft/missing/unavailable Materials as unavailable to the end-user reader; only Published content can be returned through this account-reading contract.
- Do not call `bp_contracts` or duplicate its authorization logic.

**Tests to add/run in this step:**
- Add unit tests for Published, Draft, missing and malformed Material records and the provider response shape.
- Add an integration assertion that the provider is a trusted PHP interface and registers no public read route.

**Acceptance criteria**
- A trusted PHP caller can retrieve available Published Material content; Draft and unavailable records are not exposed to the account reader.

## 2.5 — Add the authorized account-side retrieval handler in `bp_contracts`

**Dependencies:** 2.4 and Phase 0.1  
**Code budget:** ≤800 LOC

**Work**
- Extend the existing `bp_contracts` server-side account handler using verified repository conventions.
- Resolve the current account/user and requested Material ID from trusted server-side context.
- Run the existing centralized access check (`checkUserAccess(...)` or its verified equivalent) on every content request.
- Reject unauthorized or unavailable requests before calling `MaterialContentProvider`; return only the content needed by the account reader.
- Apply `Cache-Control: private, no-store` to the account response where the current handler permits it.
- Do not add a second authorization policy to `bp_materials_for_dealers`.

**Tests to add/run in this step:**
- Test that authorization runs before the provider call, denied requests never call the provider, and allowed requests return only permitted content.
- Cover missing IDs, Draft/unavailable records, tampered identifiers and allowed/denied account contexts.

**Acceptance criteria**
- Only an authorized account request can retrieve Published Material content; unauthorized requests are rejected before the provider is called.

## 2.6 — Add the Material reader/modal to the existing personal-account UI

**Dependencies:** 2.5  
**Code budget:** ≤800 LOC

**Work**
- Add the reader entry point/modal inside the existing personal-account interface in `bp_contracts`.
- Reuse the current account layout, styles, navigation and interaction patterns.
- Render content returned by the authorized server-side handler. Do not create a theme template, public Material page, independent reader app or Draft preview route.

**Tests to add/run in this step:**
- Add UI/component tests for opening/closing the reader, loading/error/empty states and content rendering.
- Add an account-flow end-to-end test proving an authorized account can open a Published Material and an unauthorized account cannot.

**Acceptance criteria**
- The reader is integrated into the existing personal-account experience and uses the existing authorization path.

**Phase exit check**
- Editors manage Materials natively; end-user reading is available only through the authorized `bp_contracts` account flow.

# Phase 3 — Placeholder publishing protection

**Phase goal:** prevent publication while any top-level or nested `material-placeholder` block remains.

**Primary source sections:** PRD §§7.4–7.5; Architecture §§7.9, 12; Code Architecture §§8, 17, 21.

## 3.1 — Implement and enforce the placeholder publishing guard

**Dependencies:** Phase 2.1  
**Code budget:** ≤800 LOC

**Work**
- Implement `PlaceholderPublishingGuard` using `parse_blocks()` and recursive inspection of nested blocks.
- Reject REST publication/update with a clear `WP_Error` when a placeholder remains.
- Protect non-REST save paths by preventing the status transition to Published and showing an administrator notice.
- Allow Draft and other non-published saves; permit publication after all placeholders are removed/replaced.
- Cover every supported route that can transition a Material to Published. Do not rely on disabling the editor's Publish button.

**Tests to add/run in this step:**
- Add unit tests for top-level, nested, deeply nested, absent and malformed placeholder structures.
- Add WordPress integration tests for REST and non-REST publication attempts, Draft saves, corrected content and successful publication after removal.

**Acceptance criteria**
- No Material containing `material-placeholder` can transition to Published through a supported save path.

**Phase exit check**
- Server-side publishing protection is verified independently of editor UI state.

# Phase 4 — Database, configuration and idempotency persistence

**Phase goal:** create the two agreed custom tables through the shared framework facades and make commit coordination safe before wiring the commit pipeline.

**Primary source sections:** Architecture §§3, 6.3–6.4, 7.4, 13–14; Code Architecture §§6.3, 8–9, 15.5, 20–21, 24.

## 4.1 — Implement the narrow database facade adapter

**Dependencies:** Phase 0.2, Phase 1  
**Code budget:** ≤600 LOC

**Work**
- Implement `DatabaseFacadeAdapter` around the actual `DBWorker` and `DBUtility` instances supplied by `wordpress_framework`.
- Expose only the narrow operations needed by repositories; do not create a parallel database layer.
- Isolate any unavoidable prepared `$wpdb` statement and document why the facades cannot express it.
- Keep WordPress schema APIs separate from ordinary table reads/writes.

**Tests to add/run in this step:**
- Add adapter unit/contract tests for parameter mapping, returned values, errors and conditional operations.
- Add a real-framework integration test using the actual facade instances. Reuse Phase 0.2 findings rather than retaining a second disposable probe.

**Acceptance criteria**
- The adapter works against real facade signatures; any `$wpdb` exception is narrow, prepared and justified.

## 4.2 — Create/version both custom tables

**Dependencies:** 4.1  
**Code budget:** ≤900 LOC

**Work**
- Implement forward-only `SchemaManager` migration/version handling using the site's established convention.
- Create/upgrade `$wpdb->prefix . 'gi_new_material_config'` with `id`, unique `name` and `value`.
- Create/upgrade `$wpdb->prefix . 'gi_new_material_idempotency_keys'` with the agreed scoped key hash, request fingerprint, state/owner/lease data, result identifiers, rollback journal, timestamps and expiry.
- Add the unique composite index `(operation_scope, key_hash)` and required status/expiry and lease indexes.
- Use WordPress schema APIs such as `dbDelta()` where required; activation must preserve existing data.
- Do not add PDF, full IR, image or report payload columns.

**Tests to add/run in this step:**
- Add real database migration tests for fresh installation, repeat activation, forward upgrade and data preservation.
- Verify the unique composite index prevents duplicate scoped keys and the tables contain only their agreed data responsibilities.

**Acceptance criteria**
- Both tables are created/upgraded safely and the schema version advances only after successful migration.
- The idempotency table enforces the unique claim boundary and stores no import/report payload.

## 4.3 — Implement configuration schema and repository

**Dependencies:** 4.2  
**Code budget:** ≤700 LOC

**Work**
- Implement `ConfigSchema` and `ConfigRepository` for `ocr_languages`, `low_confidence_threshold`, `queue_concurrency`, `report_expiry_days` and `idempotency_retention_days`.
- Validate types, allowed languages and safe/default values.
- Keep the configuration table configuration-only; do not store reports, jobs, commit results or idempotency records.

**Tests to add/run in this step:**
- Add unit tests for defaults, valid values, invalid types/ranges and supported OCR languages.
- Add repository integration tests for reads/writes through the shared facade and verify non-configuration data cannot be written through this repository.

**Acceptance criteria**
- Defaults, validation and persistent configuration work through the shared database layer.

## 4.4 — Implement atomic idempotency repository operations

**Dependencies:** 4.2, Phase 0.2  
**Code budget:** ≤800 LOC

**Work**
- Implement `IdempotencyRecord` and `IdempotencyKeyRepository`.
- Implement atomic claim using the unique composite index; never use read-then-write locking.
- Implement conditional status/owner-token updates, lease heartbeat, completion and release/retryable transitions.
- Support same-key/same-fingerprint replay and reject same-key/different-fingerprint reuse.
- Prevent a stale owner from continuing after ownership changes.
- Use shared facades wherever supported; isolate only the unsupported atomic statement if required.

**Tests to add/run in this step:**
- Add real-database integration tests for concurrent same-key claim, same-key/same-fingerprint replay, different-fingerprint conflict, conditional owner updates, heartbeat and stale-owner rejection.
- Do not rely only on mocked repository tests for atomicity.

**Acceptance criteria**
- One owner can claim a scoped key; conflicting payloads and stale owners cannot create or mutate a second operation.

## 4.5 — Implement `IdempotencyStore` lifecycle and stale recovery

**Dependencies:** 4.4  
**Code budget:** ≤700 LOC

**Work**
- Implement the application-facing `IdempotencyStore` for claim, lookup, heartbeat, completion, retryable release and `cleanup_required` transitions.
- Recover stale processing records using owner/lease rules.
- Do not reclaim a record while rollback/cleanup remains incomplete.
- Return stored Material IDs/status on completed replay; never recreate artifacts on replay.

**Tests to add/run in this step:**
- Add unit tests for allowed/forbidden state transitions and recovery decisions.
- Add integration tests for lease expiry, owner takeover, completed replay and preservation of `cleanup_required` records.

**Acceptance criteria**
- State transitions are explicit; completed replay returns its stored result; incomplete cleanup remains protected.

## 4.6 — Implement finite-retention cleanup

**Dependencies:** 4.3, 4.5  
**Code budget:** ≤600 LOC

**Work**
- Add the scheduled cleanup task using existing WordPress scheduling conventions.
- Delete only expired `completed` and safely `retryable` records using the configured retention period.
- Never delete active `processing` or `cleanup_required` records through ordinary expiry cleanup.
- Keep cleanup safe to rerun.

**Tests to add/run in this step:**
- Add scheduled-task/repository integration tests for expiry boundaries, repeat execution and preservation of active/`cleanup_required` rows.

**Acceptance criteria**
- Eligible expired records are removed; active and incomplete-cleanup records are retained.

**Phase exit check**
- Both tables migrate safely; repositories use the existing framework; atomic claims, ownership and finite cleanup are covered by integration tests.

# Phase 5 — PHP import and commit pipeline

**Phase goal:** accept a valid versioned IR and safely create one editable Draft Material with standard WordPress APIs.

**Primary source sections:** PRD §§2–5, 6.2–6.3, 7.2, 7.4–7.5; Architecture §§7.3–7.9, 8–9; Code Architecture §§8, 10–17, 20–21.

## 5.1 — Implement IR validation

**Dependencies:** Phase 0.4, Phase 4  
**Code budget:** ≤800 LOC

**Work**
- Implement `IrValidator` for `schemaVersion: 1`.
- Validate top-level title, resources, nodes, required fields, field types, allowed node types and resource references.
- Reject unsupported schema versions, malformed structures, duplicate resource IDs, unresolved resource IDs and invalid nested node shapes.
- Validate diagnostic metadata shape without copying page references into saved Material content.
- Enforce resource count/dimension/size bounds defined by the implementation contract.

**Tests to add/run in this step:**
- Add table-driven PHPUnit tests using Phase 0.4 valid/invalid fixtures for every node type, schema version, required field and resource reference.
- Assert validation failures occur before any post or attachment creation; include oversized and excessive-resource cases.

**Acceptance criteria**
- Valid version-1 fixtures pass.
- Each malformed/unsupported fixture is rejected with a stable validation error.
- Unknown node types cannot be silently ignored.
- No WordPress post/media side effect occurs during validation.

## 5.2 — Implement IR sanitization

**Dependencies:** 5.1  
**Code budget:** ≤700 LOC

**Work**
- Implement `IrSanitizer`.
- Sanitize text and inline formatting using the documented allow-list: emphasis, strong, link, code, subscript and superscript.
- Allow only safe URL protocols.
- Reject scripts, event attributes, arbitrary HTML, arbitrary styles and unsupported tags.
- Keep recognition decisions out of the sanitizer.

**Tests to add/run in this step:**
- Add sanitizer tests for safe text/formatting/links and hostile markup, event attributes, script payloads, unsafe URL schemes and malformed inline data.
- Add regression cases proving valid content remains intact while disallowed markup cannot reach block generation.

**Acceptance criteria**
- Safe text and allowed formatting are preserved.
- Unsafe tags, attributes and URL protocols are removed or rejected according to the contract.
- Sanitization tests cover malicious and valid examples.

## 5.3 — Implement image resource validation and ingestion

**Dependencies:** 5.1, 5.2  
**Code budget:** ≤800 LOC

**Work**
- Implement `ImageIngestor`.
- Decode base64 safely and validate actual file content, MIME type and extension.
- Use WordPress file-type checks and standard upload/attachment APIs.
- Reject SVG and unsupported formats.
- Enforce configured resource count, dimensions and byte-size bounds.
- Create attachment metadata and associate new attachments with the Material when available.
- Return IR resource-ID to attachment-ID mappings and artifact identifiers for rollback.
- Do not trust client-supplied attachment IDs.

**Tests to add/run in this step:**
- Add unit tests for valid supported image formats, MIME/extension mismatch, corrupt base64, SVG rejection, size/dimension/count limits and forged attachment identifiers.
- Add WordPress integration tests for real Media Library creation/metadata and cleanup after partial attachment failures.

**Acceptance criteria**
- Valid supported images become ordinary Media Library attachments.
- Invalid/mismatched/SVG resources are rejected.
- Resource IDs resolve only to attachments created by the current commit.
- Failures expose enough artifact information for compensation.
- Tests cover validation and attachment-creation failures.

## 5.4 — Implement `BlockBuilder` for headings, paragraphs and inline formatting

**Dependencies:** 5.1, 5.2  
**Code budget:** ≤700 LOC

**Work**
- Implement Gutenberg conversion for H1-H3 headings and paragraphs.
- Convert allowed inline formatting into supported block markup/attributes.
- Use WordPress block structures and core serialization APIs.
- Do not generate arbitrary HTML or proprietary blocks.

**Tests to add/run in this step:**
- Add unit tests for H1-H3, paragraph and inline allow-list mapping; serialize and parse each result with WordPress block APIs.
- Add an initial real-editor fixture check so block validity is verified as soon as generated blocks exist, not deferred until the end.

**Acceptance criteria**
- Heading and paragraph fixtures produce native Gutenberg blocks.
- Supported inline formatting survives serialization/parsing.
- Tests verify the serialized structure and expected text.

## 5.5 — Implement `BlockBuilder` for lists, tables and code

**Dependencies:** 5.4, Phase 0.4  
**Code budget:** ≤800 LOC

**Work**
- Implement ordered and unordered lists with correct nested list-item structures.
- Implement native Table blocks for validated/reliable table IR.
- Implement the visual fallback path for table IR that has a fallback resource.
- Implement Code blocks while preserving line breaks and indentation.
- Use block shapes verified against the target Gutenberg version.

**Tests to add/run in this step:**
- Add unit/serialization tests for ordered/unordered and nested lists, native tables, fallback tables and code indentation/line breaks.
- Extend the real-editor fixture check to every block type introduced in this step and assert there are no invalid-block warnings.

**Acceptance criteria**
- List, table and code fixtures serialize into valid native blocks.
- Unreliable tables use the supplied visual fallback where available.
- Missing fallback is not silently discarded; it is handled by the placeholder path.
- Unit tests cover nested lists and representative tables.

## 5.6 — Implement `BlockBuilder` for images, formulas and placeholders

**Dependencies:** 5.3, 5.4, 5.5  
**Code budget:** ≤700 LOC

**Work**
- Convert image nodes using the attachment mapping from `ImageIngestor`.
- Preserve supported alt text and captions.
- Convert formulas to the V1 visual image fallback.
- When no visual fallback can be produced, create the documented `material-placeholder` paragraph representation.
- Map explicit placeholder nodes to the same agreed placeholder representation.
- Do not store diagnostic page references in block content.

**Tests to add/run in this step:**
- Add unit/serialization tests for image attachment mapping, alt text/captions, formula image fallback and placeholder output.
- Verify placeholder output is detected by the Phase 3 guard and extend real-editor validation for image/formula/placeholders.

**Acceptance criteria**
- Images and captions appear at the correct document position.
- Formulas use visual fallback or placeholder, never silent deletion.
- Placeholder content is detectable by Phase 3 publishing guard.
- Tests verify block structure and resource resolution.

## 5.7 — Implement server-side text conservation checking

**Dependencies:** 5.1, 5.2, 5.4, 5.5, 5.6  
**Code budget:** ≤700 LOC

**Work**
- Implement `TextConservationChecker`.
- Compare expected source text represented in the validated IR with text represented by generated blocks.
- Produce findings when text is missing or materially changed.
- Preserve a diagnostic locator where available without writing source page numbers into the Material.
- Do not silently modify or discard source text to make the check pass.

**Tests to add/run in this step:**
- Add unit tests for exact preservation, whitespace/format normalization, omitted text, changed text and benign formatting differences.
- Add integration assertions that any conservation finding is included in the commit result and causes `Needs Review`.

**Acceptance criteria**
- A complete fixture passes.
- Fixtures with omitted or altered text produce a finding.
- Conservation findings cause `Needs Review`, not `Completed`.
- Tests cover whitespace/formatting normalization rules documented for the checker.

## 5.8 — Implement server-side commit report composition

**Dependencies:** 5.1–5.7  
**Code budget:** ≤600 LOC

**Work**
- Implement `CommitReportBuilder`.
- Merge client diagnostics with server-side validation, sanitization, resource, block-generation and conservation findings.
- Include summary counts, issue severity/code/description, diagnostic page where supplied, confidence where relevant and Material/block locator where available.
- Build failure details including what failed, possible missing content and whether retry/reprocessing is possible.
- Return the report to the browser only; never persist it.

**Tests to add/run in this step:**
- Add unit tests for clean results, warnings, low-confidence OCR, fallback, placeholder, conservation mismatch and failure-report composition.
- Verify the builder returns findings only and never calls a persistence repository.

**Acceptance criteria**
- Clean conversion produces a clean report.
- Warnings, low-confidence findings, fallbacks, placeholders or conservation mismatches result in `Needs Review`.
- Server report generation has no persistence side effect.
- Tests cover status/report decisions.

## 5.9 — Implement compensating rollback

**Dependencies:** 4.5, 5.3, 5.6  
**Code budget:** ≤800 LOC

**Work**
- Implement `CommitRollback`.
- Journal each Material, attachment and generated file created by the current commit.
- On failure, remove only artifacts created by that commit.
- Do not delete pre-existing Materials or unrelated attachments.
- If rollback is incomplete, retain a `cleanup_required` idempotency state and enough journal data to resume cleanup.
- Treat WordPress database writes and filesystem operations as compensating operations, not one ACID transaction.

**Tests to add/run in this step:**
- Add failure-injection integration tests after each post/attachment/file creation and during each compensating delete.
- Assert only artifacts created by the current request are removed and failed cleanup retains a resumable `cleanup_required` journal.

**Acceptance criteria**
- Failure after post creation removes that post.
- Failure after one or more attachment creations removes those attachments/files.
- A rollback failure leaves `cleanup_required` and blocks unsafe retry.
- Tests inject failures after each persistence stage.

## 5.10 — Implement `ImportCommitService`

**Dependencies:** 4.5, 5.1–5.9  
**Code budget:** ≤900 LOC

**Work**
- Implement the orchestration service for one Material commit.
- Claim/check the idempotency key before creating side effects.
- Validate and sanitize the IR, ingest resources, build blocks, run conservation checks and create the `material` post as Draft.
- Store `_material_import_key` only as non-authoritative diagnostic metadata if used; never use it as the concurrency lock.
- Complete the idempotency record with Material ID and result status.
- On failure, run compensation and release/mark the idempotency record according to rollback outcome.
- A completed replay returns the existing Material identifier/status without repeating uploads or post creation.

**Tests to add/run in this step:**
- Add service-level integration tests for the complete successful pipeline, validation rejection before side effects, same-key replay and same-key fingerprint conflict.
- Inject failures at each orchestrated stage and assert either complete rollback or a protected `cleanup_required` state; verify no duplicate posts/attachments on replay.

**Acceptance criteria**
- A hand-authored valid IR creates one Draft Material with valid block markup.
- A retry with the same key and same request returns the same Material ID.
- Same key with a different fingerprint returns a conflict.
- Failed commit has no residual artifacts, or is explicitly `cleanup_required`.
- The detailed report is returned, not stored.

## 5.11 — Add the authenticated import REST endpoint

**Dependencies:** 5.10  
**Code budget:** ≤800 LOC

**Work**
- Implement `RestRegistrar` and thin `ImportController`.
- Register `POST /bp-materials/v1/imports`.
- Require administrator capability (`manage_options`) and a valid REST nonce.
- Validate request shape and delegate to `ImportCommitService`.
- Return the documented success envelope and stable machine-readable errors, including 400, 401/403, 409, 413, 422 and 500 cases.
- Do not create custom CRUD routes for Materials; native CPT REST remains responsible for Gutenberg CRUD.
- Do not include original PDF bytes in the request.

**Tests to add/run in this step:**
- Add REST tests for capability, nonce, malformed request, payload-size rejection, validation errors, idempotency conflict, successful commit and stable error envelopes.
- Assert rejected requests create no posts/attachments and that the endpoint never accepts or stores the original PDF.

**Acceptance criteria**
- Unauthorized requests are rejected before commit processing.
- Malformed requests are rejected without side effects.
- Valid requests return `completed` or `needs_review` with Material ID/edit URL and report.
- Idempotency conflicts and payload errors map to stable codes/statuses.
- REST controller contains no IR node conversion logic.

**Phase exit check**
- A fixture IR can be committed through the authenticated REST endpoint into a Draft Material; safe retries and rollback behavior pass integration tests.

---

# Phase 6 — Browser importer foundation

**Phase goal:** create the administrator-side importer shell and reliable browser-local job lifecycle before connecting real OCR.

**Primary source sections:** PRD §§2.3, 5, 7.2; Architecture §§7.1, 7.5, 7.8; Code Architecture §§5, 12, 16, 19.

## 6.1 — Add importer admin menu, page and assets

**Dependencies:** Phase 1, Phase 2.1  
**Code budget:** ≤700 LOC

**Work**
- Implement `MaterialsAdminMenu`, `ImporterPage` and `ImporterAssets`.
- Restrict the importer page to administrators.
- Enqueue the compiled bundle only on the importer screen.
- Pass the REST URL, REST nonce, current importer capability state, `wp_max_upload_size()`, OCR languages, queue settings and report-expiry setting to the app.
- Treat browser-provided capability data as UI configuration only; REST rechecks permission.

**Tests to add/run in this step:**
- Add admin integration tests for menu/page capability restrictions and asset enqueueing only on the importer screen.
- Add an app boot test verifying the expected localized REST/configuration values are passed without trusting them as authorization.

**Acceptance criteria**
- The importer appears only for authorized administrators.
- Assets load only on the importer page.
- Required REST/settings values are available to the app.
- Direct REST access remains protected independently.

## 6.2 — Implement PDF file intake and validation

**Dependencies:** 6.1  
**Code budget:** ≤600 LOC

**Work**
- Implement `FilePicker` and `FileValidator`.
- Support selecting one or multiple PDFs.
- Validate file type and source size against the value supplied from `wp_max_upload_size()`.
- Keep selected PDFs as browser `File` objects only.
- Do not upload, persist or copy the original PDF to WordPress or `localStorage`.

**Tests to add/run in this step:**
- Add JavaScript unit tests for valid PDFs, wrong MIME/extension, configured size boundary, multiple selection and empty selection.
- Add a browser/network test confirming selecting files does not issue a request containing the PDF or retain it in persistent browser storage.

**Acceptance criteria**
- Valid PDFs can be selected.
- Invalid type/oversized files are rejected with a clear message.
- Multiple valid files can be selected independently.
- Network inspection confirms selection does not upload the PDF.

## 6.3 — Implement independent queue and job lifecycle

**Dependencies:** 6.2, 4.3  
**Code budget:** ≤800 LOC

**Work**
- Implement `ImportQueue` and `ImportJob`.
- Maintain independent job state for each PDF.
- Support Queued, Processing, Needs Review, Completed and Failed states.
- Implement conservative configurable concurrency.
- Process pages within a document sequentially.
- Support cancellation and ensure failure/cancellation of one job does not stop other jobs.
- Release temporary buffers/bitmaps when no longer needed.

**Tests to add/run in this step:**
- Add JavaScript unit tests for every status transition, queue concurrency, job independence, cancellation, failure isolation and resource cleanup.
- Include a multi-job test where one job fails/cancels while another completes.

**Acceptance criteria**
- A batch can contain multiple independent jobs.
- One failed/cancelled job does not prevent others from running.
- Queue concurrency respects configuration.
- Job transitions and cancellation are covered by JavaScript unit tests.

## 6.4 — Implement worker communication and progress events

**Dependencies:** 6.1, 6.3  
**Code budget:** ≤700 LOC

**Work**
- Create the `pdf-worker.js` entry point and a narrow message protocol between the page and worker.
- Send processing commands and receive progress, diagnostics, completion and failure messages.
- Keep heavy PDF work off the main page thread.
- Ensure a worker failure is associated with its own ImportJob.
- Implement cancellation/termination cleanup.

**Tests to add/run in this step:**
- Add worker protocol tests for progress, completion, error, cancellation, malformed messages and job-ID correlation.
- Add a browser integration test confirming a worker failure affects only its own job and terminates/releases resources.

**Acceptance criteria**
- UI remains responsive while worker tasks run.
- Progress is associated with the correct job.
- Worker errors fail only the affected job.
- Cancellation releases worker resources.

## 6.5 — Implement client report storage and status/result UI

**Dependencies:** 6.3, 6.4  
**Code budget:** ≤800 LOC

**Work**
- Implement `ReportCollector`, `ReportStorage`, `ImporterApp` and the initial `ImportResultView`.
- Persist only report text/counters and short diagnostic excerpts in `localStorage`.
- Checkpoint the report after each processed page.
- Do not store PDF files, extracted binaries, complete IR or a resumable processing checkpoint.
- On reload, show the last report checkpoint as interrupted/Failed; require the administrator to select the PDF again.
- Remove abandoned/failed report entries after configured expiry or dismissal.
- Provide a clear operation and keep result data in current page state; Phase 9 invokes the clear operation after the server confirms a successful commit.

**Tests to add/run in this step:**
- Add tests for report checkpointing, expiry, dismissal, reload/interrupted state, the clear operation and failed-commit persistence.
- Assert `localStorage` never contains the original PDF, complete IR or binary resources. Test the actual successful-commit trigger in Phase 9.2.

**Acceptance criteria**
- Report checkpoints survive reload only as diagnostics.
- Processing cannot resume from `localStorage`.
- Successful commit clears stored report data.
- Failed commit can retain the current tab's in-memory IR/resources for retry, but no such data is persisted.
- UI displays all five statuses and per-job progress/report information.

**Phase exit check**
- Multiple local PDF jobs can be selected, queued, monitored and reported without any original PDF upload or server-side import state.

---

# Phase 7 — Scribe.js extraction and OCR

**Phase goal:** produce normalized per-page extraction data in browser workers through a replaceable adapter.

**Primary source sections:** PRD §§2.2, 3.1–3.3, 6.1, 6.4; Architecture §§7.1–7.2; Code Architecture §§12.3–12.4, 21.5, 23–24.

## 7.1 — Package the verified local Scribe.js runtime

**Dependencies:** Phase 0.3, Phase 1.2  
**Code budget:** ≤500 LOC, excluding Scribe runtime/language binaries

**Work**
- Place standalone browser-ready files under the plugin's vendor asset directory when that distribution is sufficient.
- Use the site's existing root-level vendor/dependency repository only if Phase 0.3 established that npm/build/multiple runtime files require it.
- Include locally served English and Russian language data and required WASM/worker assets.
- Verify MIME configuration for WASM and correct asset URLs.
- Record the Scribe.js package/version/license in project dependency documentation. Use Phase 0.3's packaging decision; do not repeat the exploratory capability spike.

**Tests to add/run in this step:**
- Add the maintained deployment smoke test for local runtime, worker, WASM and both language packs.
- Verify network requests do not fetch Scribe.js or language data from a CDN.

**Acceptance criteria**
- Runtime and language data load from the site's own assets.
- No CDN dependency is introduced.
- Worker/WASM loading succeeds in the target environment.
- Dependency license risk is recorded.

## 7.2 — Define normalized extraction types and `ScribeAdapter`

**Dependencies:** 7.1  
**Code budget:** ≤700 LOC

**Work**
- Implement the adapter interface for loading/initializing Scribe, page analysis, text extraction, OCR, confidence/position metadata and resource release.
- Normalize Scribe-specific objects into project-owned extraction data.
- Make `ScribeAdapter` the only module that directly calls Scribe.js APIs.
- Provide adapter-level errors for unavailable extraction features.
- Keep Scribe object types out of recognizers and IR.

**Tests to add/run in this step:**
- Add adapter contract tests using a fake Scribe implementation for normalized text, positions, confidence, layout evidence, failures and cleanup.
- Add a small real-runtime contract test to ensure the installed distribution conforms to the same adapter contract.

**Acceptance criteria**
- A fake adapter can be used in unit tests.
- Downstream modules consume only normalized project types.
- Adapter contract supports replacement/supplementation without changing the IR.
- Resource release can be called after success, failure and cancellation.

## 7.3 — Implement page analysis and text-layer plausibility validation

**Dependencies:** 7.2  
**Code budget:** ≤700 LOC

**Work**
- Implement `PageAnalyzer` and `TextLayerValidator`.
- Detect pages with usable selectable text versus pages requiring OCR.
- Detect implausible text layers such as broken Cyrillic encoding using valid-letter share and replacement/private-use character signals.
- Make thresholds configurable/tunable against corpus results.
- Route implausible text layers to OCR rather than accepting garbage text.

**Tests to add/run in this step:**
- Add unit/corpus tests for valid English/Russian text layers, scanned pages, mixed documents, broken Cyrillic and implausible/private-use text.
- Verify page-by-page routing chooses direct extraction or OCR as expected and records the decision.

**Acceptance criteria**
- Usable text pages use direct extraction.
- Scanned pages and implausible text-layer pages are routed to OCR.
- Mixed documents select the method independently per page.
- Tests cover English, Russian, scanned and broken-text examples.

## 7.4 — Implement worker-based text extraction and OCR

**Dependencies:** 7.2, 7.3, 6.4  
**Code budget:** ≤800 LOC

**Work**
- Connect the PDF worker to the adapter.
- Process pages sequentially within each document.
- Use the configured English/Russian OCR language data.
- Return normalized text, word positions, confidence and layout evidence where supported.
- Emit page-level progress and OCR page counts.
- Release page/document resources and temporary bitmaps promptly.
- Keep concurrency conservative and configurable.

**Tests to add/run in this step:**
- Add worker integration tests for text extraction, English/Russian OCR, progress events, confidence/positions, cancellation and memory/resource release.
- Run the relevant text-based/scanned/mixed corpus subset during this step, not only in the final phase.

**Acceptance criteria**
- Text-based, scanned and mixed PDFs produce normalized page results.
- English and Russian OCR execute using local assets.
- Confidence and page diagnostics are available to the report collector.
- Worker cancellation/failure releases resources and does not affect other jobs.

## 7.5 — Verify embedded image extraction and page-region fallbacks

**Dependencies:** 7.2, 7.4  
**Code budget:** ≤700 LOC

**Work**
- Verify extraction of embedded images and rendering of page regions using the selected Scribe distribution.
- If unsupported or unreliable, add a narrowly scoped compatible helper behind the extraction boundary.
- Generate browser-local image resources for extracted images and required visual fallbacks.
- Report any element that cannot be extracted/rendered.
- Do not upload images before the final commit request.

**Tests to add/run in this step:**
- Add corpus assertions for embedded-image extraction and page-region rendering/fallback output, including failure diagnostics when unsupported.
- Verify resources remain browser-local before commit and that worker/page failure does not leak temporary image buffers.

**Acceptance criteria**
- Representative embedded images can be preserved or the failure is explicitly reported.
- Region fallbacks can be produced for cases where the selected adapter supports them.
- No resource is silently omitted.
- The PDF and generated resources remain local until commit.

**Phase exit check**
- Representative text, scanned and mixed PDFs produce normalized extraction data and OCR evidence through the worker/adapter boundary.

---

# Phase 8 — Structure recognition and IR construction

**Phase goal:** convert normalized extraction evidence into the agreed version-1 IR without coupling it to Scribe.js or Gutenberg.

**Primary source sections:** PRD §§3–4, 7.2, 7.4; Architecture §§7.2–7.3, 7.9; Code Architecture §§12.5, 13–14, 16, 21.4–21.5.

## 8.1 — Implement IR models, builder and resource references

**Dependencies:** Phase 0.4, Phase 7  
**Code budget:** ≤800 LOC

**Work**
- Implement `IrBuilder` and project-owned IR types.
- Build the documented top-level structure: `schemaVersion`, title, resources and nodes.
- Assign unique resource IDs and resolve references consistently.
- Carry diagnostic metadata such as page, extraction method and confidence only for reporting.
- Keep page references and extraction metadata out of the generated Material content.
- Add contract tests against Phase 0.4 fixtures.

**Tests to add/run in this step:**
- Add unit and contract tests for versioned IR construction, title/source, unique resource IDs, resolved references, diagnostic metadata and deterministic serialization.
- Run all Phase 0.4 schema fixtures against the produced IR and PHP contract validator.

**Acceptance criteria**
- Normalized extraction results can produce valid version-1 IR.
- Every referenced resource exists and has a unique ID.
- IR serialization is stable enough for canonical request fingerprinting.
- IR does not contain Scribe-specific object shapes.

## 8.2 — Implement reading order and multi-column layout recognition

**Dependencies:** 8.1  
**Code budget:** ≤800 LOC

**Work**
- Implement `LayoutRecognizer`.
- Group normalized text/layout regions and determine logical reading order.
- Support common multi-column layouts.
- Preserve region ordering in IR nodes.
- Emit diagnostics when reading order is uncertain.

**Tests to add/run in this step:**
- Add recognizer unit tests and PDF-corpus assertions for single-column and multi-column reading order, region grouping, uncertainty warnings and complete text retention.
- Include regression fixtures where column order is ambiguous or reading order could otherwise be interleaved.

**Acceptance criteria**
- Representative single- and multi-column fixtures have expected ordering.
- Uncertain region ordering is reported.
- No text is discarded by layout grouping.

## 8.3 — Implement heading, paragraph and inline recognition

**Dependencies:** 8.1, 8.2  
**Code budget:** ≤800 LOC

**Work**
- Implement `HeadingRecognizer` for H1-H3 using available typography, position and hierarchy evidence.
- Implement `ParagraphRecognizer` for paragraph grouping and inline runs.
- Recognize supported emphasis, strong and link formatting, plus code/sub/sup inline forms when supported by extraction evidence.
- Keep recognition heuristics in the browser layer, not PHP.

**Tests to add/run in this step:**
- Add recognizer unit tests and corpus assertions for H1-H3 hierarchy, paragraph grouping, links and supported inline formatting.
- Include low-confidence/ambiguous headings and verify they remain represented and reported.

**Acceptance criteria**
- Common heading hierarchy and paragraph grouping work against fixtures.
- Inline formatting maps only to the documented allow-list.
- Low confidence and ambiguous classification are reported.
- Recognition never silently deletes text.

## 8.4 — Implement ordered and unordered list recognition

**Dependencies:** 8.2, 8.3  
**Code budget:** ≤700 LOC

**Work**
- Implement `ListRecognizer`.
- Recognize ordered/unordered lists and nesting where supported by evidence.
- Preserve item order and text.
- Emit a warning or fallback when list structure is uncertain.

**Tests to add/run in this step:**
- Add unit/corpus tests for ordered, unordered, nested, interrupted and visually ambiguous lists.
- Assert item order and text are preserved; uncertain list boundaries produce a diagnostic rather than dropping content.

**Acceptance criteria**
- Numbered and bulleted fixtures produce correct IR list structures.
- Supported nesting is preserved.
- Uncertain content remains represented and reported.

## 8.5 — Implement table recognition and visual fallback

**Dependencies:** 7.5, 8.1, 8.2  
**Code budget:** ≤800 LOC

**Work**
- Implement `TableRecognizer`.
- Reconstruct an editable table only when the extracted structure is sufficiently reliable.
- Use a browser-generated visual fallback resource for complex/unreliable tables when possible.
- If a visual fallback cannot be generated, create the documented placeholder representation and report it.
- Do not treat Scribe table detection as proof that reconstruction is correct.

**Tests to add/run in this step:**
- Add unit/corpus tests for simple editable tables, complex fallback tables, missing fallback placeholders and table text conservation.
- Verify every uncertain table has a report issue and no cell text is silently omitted.

**Acceptance criteria**
- Simple representative tables produce structured table IR.
- Complex tables use a visual fallback or placeholder.
- Every fallback/uncertain table is reported.
- No table content disappears silently.

## 8.6 — Implement code, captions, image association and formula recognition

**Dependencies:** 8.1–8.5, 7.5  
**Code budget:** ≤900 LOC

**Work**
- Implement `CodeRecognizer` preserving line breaks and indentation.
- Implement `CaptionRecognizer` to associate captions with images/tables where recognizable.
- Implement `FormulaRecognizer`; use visual fallback for V1 formulas.
- Use a placeholder if a formula/region has no reliable editable or visual representation.
- Keep each recognizer independently testable.

**Tests to add/run in this step:**
- Add unit/corpus tests for code indentation/newlines, caption association, image association, formula fallback and placeholder behavior.
- Include independent recognizer tests and verify ambiguous associations are reported rather than guessed silently.

**Acceptance criteria**
- Code examples preserve meaningful indentation and line breaks.
- Captions are associated where evidence is sufficient and ambiguity is reported.
- Formulas use the visual fallback or placeholder path.
- No unsupported content is silently discarded.

## 8.7 — Implement client-side conservation and unrecognized-element handling

**Dependencies:** 8.1–8.6  
**Code budget:** ≤800 LOC

**Work**
- Implement the client `ConservationChecker`.
- Compare extracted source text with the text represented by IR.
- Emit a diagnostic when text is missing or materially altered.
- Ensure each unrecognized element produces a suitable node, visual fallback or placeholder and a report entry.
- Mark the document for `Needs Review` when there is a warning, fallback, placeholder or conservation mismatch.

**Tests to add/run in this step:**
- Add client tests for complete/incomplete IR, omitted nodes, altered text, fallback/placeholder generation and `Needs Review` decisions.
- Assert every deliberately unrecognized fixture creates a representation or an explicit failure plus a report issue.

**Acceptance criteria**
- Complete fixtures pass conservation checks.
- Deliberately incomplete IR fixtures create diagnostics.
- Unrecognized elements always have an output representation or an explicit failure.
- Client status decision matches the agreed V1 rules.

**Phase exit check**
- Corpus fixtures produce versioned IR with expected order/content, explicit fallbacks and no silent content loss.

---

# Phase 9 — Commit, review and complete importer workflows

**Phase goal:** connect the browser processing pipeline to the PHP commit endpoint and implement all agreed administrator workflows.

**Primary source sections:** PRD §§4.2–4.3, 5, 7.2; Architecture §§7.4–7.8; Code Architecture §§10, 15–16, 19, 21.6.

## 9.1 — Implement client commit payload and unique import keys

**Dependencies:** Phase 5.11, Phase 8  
**Code budget:** ≤700 LOC

**Work**
- Build one request per Material using `import_key`, finished IR and client diagnostics.
- Include extracted image/fallback bytes in the IR resource collection as base64 only at commit time.
- Generate a unique import key for each new Material commit.
- Generate separate keys for split chapters. Retry reuse is handled by step 9.2.
- Never include the source PDF in the request.

**Tests to add/run in this step:**
- Add JavaScript contract tests comparing payloads with Phase 0.4 request fixtures, including resources, diagnostics and operation scope.
- Verify newly created commits/chapters receive distinct keys and no source PDF bytes or object are serialized.

**Acceptance criteria**
- Request shape matches the PHP REST contract; each new Material/chapter commit receives a new key; the original PDF is never sent.

## 9.2 — Implement commit result handling and retry behavior

**Dependencies:** 9.1  
**Code budget:** ≤800 LOC

**Work**
- Connect importer jobs to the REST endpoint.
- Map stable API error codes into client-visible diagnostics and status transitions.
- Merge server findings with client report data.
- Keep IR/resources and the original import key in memory after a failed commit so retry uses the same key and semantic payload without repeating OCR while the tab remains open.
- After successful commit (including `Needs Review`), invoke `ReportStorage` clear while keeping the result visible in current page state.
- Add Gutenberg edit links for created Draft Materials.

**Tests to add/run in this step:**
- Add client/server integration tests for stable response/error codes, report merging, same-key/same-payload retry, in-memory retry data and clear-on-success behavior.
- Verify the UI never marks a failed commit as Completed.

**Acceptance criteria**
- Successful commit displays Material edit link and final status.
- Server/client findings appear in the same report.
- Retry after a recoverable failure uses the same key and does not rerun processing.
- `Needs Review` is final for the importer; administrators correct the Draft in Gutenberg rather than manually changing it to Completed.

## 9.3 — Implement chapter identification and review UI

**Dependencies:** 8.3, 9.1  
**Code budget:** ≤800 LOC

**Work**
- Implement `ChapterSplitter` over the completed IR.
- Identify candidate boundaries from recognized top-level headings.
- Show proposed chapters/boundaries to the administrator.
- Allow the administrator to choose which sections become separate Materials.
- Keep the default as one PDF = one Material.
- Do not introduce cross-reference preservation in V1.

**Tests to add/run in this step:**
- Add unit tests for chapter boundaries, unsplit default, selecting/excluding sections, edge headings and preservation of every IR node across slices.
- Add UI tests for reviewing/selecting candidate chapters and maintaining a one-Material default.

**Acceptance criteria**
- The full PDF is processed into one IR before splitting.
- Candidate chapters are reviewable and selectable.
- Default behavior produces one Material.
- Splitting does not require re-running PDF extraction.

## 9.4 — Implement independent chapter commits and aggregate reporting

**Dependencies:** 9.2, 9.3  
**Code budget:** ≤800 LOC

**Work**
- Slice IR into selected chapter segments.
- Send one independent commit request per resulting Material.
- Give each chapter its own import key.
- Retry a failed chapter independently with its original key.
- Merge reports and calculate the aggregate result using the worst child result.
- Ensure a failed chapter does not roll back successful chapters.

**Tests to add/run in this step:**
- Add integration tests where multiple chapter commits succeed/fail independently, a failed chapter retries with the same key and successful chapters are not rolled back.
- Verify aggregate status always reflects the worst child result and all child diagnostics remain visible.

**Acceptance criteria**
- Successful chapters remain committed when another chapter fails.
- Failed chapters can be retried independently.
- Aggregate report contains all child results.
- The default unsplit workflow remains unchanged.

## 9.5 — Complete multi-PDF administrator workflow

**Dependencies:** 6.3–6.5, 7, 8, 9.1–9.4  
**Code budget:** ≤900 LOC

**Work**
- Connect file selection, independent jobs, worker processing, reports, optional chapter review, commit, retry and Gutenberg edit links into the complete importer flow.
- Ensure one failing document does not stop other documents.
- Ensure statuses follow the documented lifecycle.
- Ensure all report and binary-storage lifecycle rules are maintained.
- Add focused end-to-end coverage for the integrated screen.

**Tests to add/run in this step:**
- Add browser end-to-end tests for selecting multiple PDFs, independent queue/processing, one failed job, successful commits, chapter splitting, per-chapter retry and result links.
- Assert original PDF files are never sent, reports follow the storage lifecycle and one document's failure cannot stop another.

**Acceptance criteria**
- Administrator can select multiple PDFs and monitor each independently.
- Each selected PDF can be processed and committed independently.
- A job failure does not interrupt other jobs.
- Chapter splitting, per-chapter retries and report aggregation work.
- Original PDFs are never uploaded or retained by WordPress.

**Phase exit check**
- The full administrator workflow produces editable Draft Materials and reports all issues without introducing server-side import history or report persistence.

---

# Phase 10 — Cross-system verification, hardening and V1 acceptance

**Phase goal:** run the complete test coverage created during implementation, verify integrated workflows and establish V1 deployment readiness. This phase is primarily verification, not late test development.

**Primary source sections:** PRD §§7.4–7.5, 8; Architecture §§7, 9, 12–14; Code Architecture §§20–24.

**Entry checklist (not a separate coding step):**
- Confirm each completed implementation step has its focused tests and recorded results.
- Confirm every test deferred because a dependency was unavailable has been added in the first step where it became runnable.
- Resolve missing test coverage before calling the affected feature complete; do not create a new generic test framework here unless a real integration gap requires it.

## 10.1 — Run PHP, JavaScript and PDF-corpus regression suites

**Dependencies:** Phases 1–9  
**Code budget:** no feature-code budget; any correction remains a separate ≤1,000-LOC tested step

**Work**
- Run all PHP unit tests and JavaScript unit/component tests.
- Run the complete representative PDF corpus: text-based, scanned, mixed, English/Russian, multi-column, tables, images/captions, code/formulas, broken text layers and large scanned documents.
- Compare extraction/IR assertions with expected fixtures and review known limitations against PRD V1 quality expectations.

**Tests to run in this step:**
- All PHP/JS tests added in Phases 1–9 and all maintained corpus assertions.

**Acceptance criteria**
- All suites pass, or each remaining corpus limitation is explicitly reported and accepted against the PRD.
- Every regression fix includes its test in the same corrective step.

## 10.2 — Run WordPress/framework/database integration tests

**Dependencies:** 10.1, Phases 2–5  
**Code budget:** no feature-code budget; any harness correction remains a separate ≤1,000-LOC tested step

**Work**
- Run against a real test WordPress installation with the actual `wordpress_framework` plugin and `DBWorker`/`DBUtility` instances.
- Verify migrations/repositories, unique-key atomicity, replay/fingerprint conflict, owner-token updates, heartbeat, stale recovery and finite cleanup.
- Verify post/taxonomy/Gutenberg serialization and Media Library attachment creation/deletion.
- Run failure-injection rollback scenarios across database and filesystem side effects.

**Tests to run in this step:**
- All real WordPress/database integration tests from Phases 2, 4 and 5, including concurrent duplicate commits and incomplete-cleanup recovery.

**Acceptance criteria**
- Real framework/database behavior is exercised; atomicity is not inferred from mocks.
- Concurrent duplicate requests do not create duplicate Materials or attachments; unsafe retry is blocked while cleanup is incomplete.

## 10.3 — Validate Gutenberg editor and publishing behavior

**Dependencies:** 10.1–10.2, Phases 3, 5, 8 and 9  
**Code budget:** no feature-code budget; any fixture/harness correction remains a separate ≤1,000-LOC tested step

**Work**
- Open generated Materials in the real Gutenberg editor on the supported WordPress baseline.
- Validate generated block types/nesting against accepted corpus fixtures.
- Verify imported Materials remain Draft and placeholders prevent publication through REST and non-REST paths.
- Verify corrected Materials can be published after placeholder removal/replacement.

**Tests to run in this step:**
- Run real-editor fixtures created alongside each `BlockBuilder` step and the publishing-guard integration tests.

**Acceptance criteria**
- Accepted corpus outputs open without invalid-block warnings; imported Materials are Draft; publishing protection is server-side.

## 10.4 — Run account-security and full importer end-to-end scenarios

**Dependencies:** 10.1–10.3, Phases 2–9  
**Code budget:** no feature-code budget; any e2e harness correction remains a separate ≤1,000-LOC tested step

**Work**
- Verify `bp_contracts` performs the centralized authorization check before calling `MaterialContentProvider`.
- Verify public permalinks, archives, search, feeds, sitemaps, oEmbed and general end-user REST reads do not expose Material content.
- Verify capable editors retain Gutenberg access and ordinary uploaded image URLs remain accessible as the accepted V1 exception.
- Run multi-PDF selection, independent failure, chapter splitting, same-key retry, concurrent duplicate commit, payload rejection and rollback scenarios.

**Tests to run in this step:**
- Account reader and importer browser/server end-to-end tests added in Phases 2 and 9, plus the security regressions from Phases 2–3.

**Acceptance criteria**
- Only the authorized account flow exposes Material content to end users.
- Multi-document and chapter workflows pass; original PDFs are never uploaded or retained.

## 10.5 — Perform deployment, payload and browser-resource hardening

**Dependencies:** 10.1–10.4  
**Code budget:** no feature-code budget; any code/configuration correction is a separate ≤1,000-LOC tested step

**Work**
- Verify source PDF size enforcement uses `wp_max_upload_size()`.
- Measure final JSON payload sizes, including base64 resources; confirm web-server request-body, PHP `post_max_size` and `memory_limit` settings are adequate.
- Verify 413/payload-limit failures are clear and leave no partial persistent artifacts.
- Test large scanned PDFs on representative administrator machines; tune worker/queue concurrency and verify temporary bitmaps/buffers are released.
- Confirm logs contain useful stage/error/correlation information but no original PDFs, base64 images, full IR, unnecessary document text or internal tokens. Ensure REST responses do not expose stack traces, filesystem paths or SQL details.
- Confirm `private, no-store` response behavior and absence of Material-specific caching.
- Record tested browser/hardware observations; do not invent a formal support floor before evidence exists.

**Tests to run in this step:**
- Stress tests for large scanned/mixed PDFs, request-payload boundaries and 413 responses, resource release on success/failure/cancellation, and sensitive-data leakage in logs/responses.

**Acceptance criteria**
- Payload limits and required deployment settings are known and tested.
- Large-document processing has acceptable resource behavior on the tested machines.
- Failure paths leave no partial artifacts unless cleanup is explicitly retained as `cleanup_required`.
- Deployment notes record any required web-server/PHP configuration.

**Phase exit check — V1 acceptance**
The plugin is accepted when the PRD §7.5 criteria are verified: manual Material management/organization; published Material reading only through the authorized `bp_contracts` account; representative text/scanned/mixed PDF processing with English/Russian OCR; common editable Gutenberg structures and fallbacks; optional chapter splitting; useful reports; independent multi-PDF processing; no PDF upload/retention; safe idempotent retry/rollback; and server-side placeholder/public-access protection.

## 5. Execution order and parallel work

Execute steps in dependency order. The step-level `Dependencies` fields are authoritative; a phase number alone must not block work whose prerequisites have already passed.

- Phase 0 must be completed before implementation choices that depend on repository-specific APIs or Scribe packaging.
- Phase 2.5–2.6 (the `bp_contracts` retrieval handler and reader UI) can proceed as soon as Phase 2.4 (`MaterialContentProvider`) passes. They do not depend on the PDF importer and should not be held until Phases 5–9 finish.
- The importer path depends on the Material CPT, protected admin REST boundary, database/idempotency work and the PHP commit endpoint.
- Browser extraction/recognition work can proceed once the build foundation and Scribe capability/package decisions are ready; it must not change the agreed IR contract to fit the OCR engine.
- Phase 10 runs the tests already created in Phases 1–9 and closes only genuine integration, editor, security and deployment gaps.

## 6. V1 exclusions and deferred work

Do not create separate implementation tasks for features explicitly outside V1: a Testing System Material picker, read-progress tracking/analytics, a future React/Laravel connector, public Material reading routes, separate grouping storage, server-side import history/reports, chunked upload, private image delivery, Material-specific caching, perfect visual reconstruction, special Gutenberg highlighting, or a formal browser/hardware support floor before representative testing. The Scribe.js AGPL-3.0 decision remains an accepted dependency risk, not legal clearance.

## 7. Step-completion record

For each completed step, record the following in the implementation task/PR:

```text
Step ID:
Step name:
Source sections consulted:
Files changed:
Approximate handwritten LOC:
Tests added/updated:
Commands/tests executed:
Results:
Acceptance criteria:
Known limitations or deviations:
Database/schema impact:
Security/access impact:
Ready for dependent step: Yes / No
```

Use this record for every completed step. The test-as-you-code and acceptance rules in §2 apply; Phase 10 is a regression/acceptance gate, not a substitute for missing feature tests.
