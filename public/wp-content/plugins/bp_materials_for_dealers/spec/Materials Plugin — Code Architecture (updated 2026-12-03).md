# Materials Plugin — Code Architecture

**Status:** Implementation-oriented architecture draft  
**Date:** 2026-12-03  
**Product:** WordPress Materials Plugin (`bp_materials_for_dealers`)  
**Content type:** `material`  
**Included module:** Browser-side PDF-to-Gutenberg Importer  
**Based on:** [Materials Plugin — PRD (updated 2026-12-03)](Materials%20Plugin%20%E2%80%94%20PRD%20%28updated%202026-12-03%29.md) and [Materials Plugin — Architecture (updated 2026-12-03)](Materials%20Plugin%20%E2%80%94%20Architecture%20%28updated%202026-12-03%29.md)  
**Related system:** [Testing System — Project Documentation](../../bp_knowledge_tests/spec/Testing%20System%20%E2%80%94%20Project%20Documentation.md)

---

# 1. Purpose

This document translates the agreed Materials Plugin architecture into a concrete code-level design. It describes the proposed directory structure, PHP classes, JavaScript modules, REST contract, persistence, importer lifecycle, security hooks and testing responsibilities.

It does not replace the PRD or the Architecture document:

- The **PRD** remains the source of truth for product requirements.
- The **Architecture** document remains the source of truth for the system boundaries and agreed architectural decisions.
- This **Code Architecture** defines how those decisions should be implemented in code.

Where this document introduces a concrete implementation detail that has not previously been agreed, it is marked **Proposed**. It must not be treated as a new product requirement without an explicit decision.

# 2. Implementation Principles

1. **One plugin, one content type.** Material management and the PDF importer belong to `bp_materials_for_dealers`; the importer is not a separate plugin.
2. **WordPress owns Material content and editorial administration.** Material records, publication status, taxonomies, Gutenberg content, media attachments and editor capabilities remain in WordPress. End-user account authorization is owned by `bp_contracts`, which checks access before calling the trusted server-side content provider in `bp_materials_for_dealers`.
3. **Use native WordPress functionality where it is sufficient.** The CPT uses the native editor and REST post controller. Do not build a parallel content editor or custom content storage.
4. **Keep layers separate.** Admin UI and REST controllers coordinate requests; application services implement use cases; focused components perform validation, block generation and media ingestion.
5. **Keep the importer independent of its OCR engine.** Scribe.js is the V1 engine, but it is accessed only through an adapter.
6. **Keep the browser/server contract stable.** The versioned IR is independent of both Scribe.js and Gutenberg.
7. **No original PDF upload.** The browser reads the PDF locally. Only the finished IR, diagnostics and extracted resources are sent during the commit request.
8. **No server-side import history or report storage.** Import jobs, statuses and conversion reports remain client-side. A dedicated plugin-owned `idempotency_keys` table stores only retry/commit coordination state and is cleaned up after its finite retention period.
9. **No Material-specific caching in V1.** Material page and REST responses use `Cache-Control: private, no-store` as a defensive header.
10. **No silent content loss.** Unrecognized elements become a suitable node, a visual fallback or a placeholder block, and are represented in the report.
11. **Do not add infrastructure without a requirement.** V1 does not introduce a queue server, a full import-history table, a separate authentication system, chunked uploads or a separate materials service. The dedicated idempotency table is a narrowly scoped operational safeguard, not an import-history store.

# 3. System Boundaries

```text
                       WordPress site root
┌──────────────────────────────────────────────────────────────────────────┐
│  bp_contracts                                                            │
│  ├── Personal-account Material reader/modal                              │
│  ├── Existing account styles and navigation                              │
│  └── Existing centralized authorization check                            │
│                         │ trusted server-side call                       │
│                         ▼                                                │
│  bp_materials_for_dealers                                                │
│  ├── Material CPT/taxonomies and Gutenberg administration               │
│  ├── MaterialContentProvider (server-side integration)                   │
│  ├── PDF importer, REST commit and conversion services                   │
│  ├── gi_new_material_config                                              │
│  └── gi_new_material_idempotency_keys                                    │
│                         │                                                │
│                         ▼                                                │
│  wordpress_framework: DBWorker + DBUtility                               │
│                                                                          │
│  WordPress core: posts, taxonomies, attachments, Gutenberg APIs           │
└──────────────────────────────────────────────────────────────────────────┘
```


## 3.1 Dependency direction

- `bp_materials_for_dealers` does not depend on `bp_contracts` or `bp_knowledge_tests`.
- `bp_contracts` owns the end-user reader and access decision. It performs the existing centralized authorization check and then calls the server-side `MaterialContentProvider` exposed by `bp_materials_for_dealers`.
- `bp_materials_for_dealers` must not call `bp_contracts`, depend on its modal/styles or duplicate its authorization logic.
- There is no dedicated Material theme template, public front-end permalink, public archive or independent end-user REST read route. Gutenberg administration remains available through capability-protected WordPress APIs.
- The Testing System must not read Materials tables or post metadata directly. Its V1 reference remains non-public and must resolve through the authorized `bp_contracts` account flow; future picker work is deferred.
- Future Laravel/React integration uses the site's existing centralized authentication solution and must respect the same protected content boundary.

## 3.2 V1 integration with the Testing System

**V1:** the Testing System continues to store the question's `reference` as free text. It must not rely on a public Material permalink because end-user Material reading is account-only. Any future reference resolution or picker should open the Material through the authorized `bp_contracts` account flow. The Materials Plugin does not modify Testing System tables or implement a Material picker.

**Later:** a Material picker may be added to the Testing System editor. It should store a Material ID and open it through the authorized `bp_contracts` account flow. It must not depend on a public Materials REST read endpoint. This is outside the current V1 implementation.

The Testing System continues to own its temporary **Подсказки** and **Examined** workflow. Materials does not track whether a user has read a Material.

# 4. Technology and Platform Baseline

| Area | V1 choice |
|---|---|
| CMS and administration | WordPress 7.1 or later |
| PHP | PHP 8.3 or later; PHP 8.4+ preferred |
| Content storage | WordPress CPT `material` and Gutenberg markup in `post_content` |
| Server language | PHP |
| Browser language | JavaScript (ES modules) |
| Import extraction/OCR | Scribe.js behind an adapter |
| Browser processing | Web Workers; local PDF `File` object |
| Admin UI | WordPress admin and `@wordpress/components` |
| JS build | `@wordpress/scripts` |
| REST | WordPress REST API, namespace `bp-materials/v1` |
| Settings | Custom table `gi_new_material_config` (configuration only) |
| Idempotency | Dedicated table `$wpdb->prefix . 'gi_new_material_idempotency_keys'`; unique scoped key and finite retention |
| Media | Standard WordPress uploads and attachment records |

The Scribe.js package's AGPL-3.0 license is an accepted V1 dependency risk, not legal clearance. The dependency must be recorded. Revisit the license obligations before wider distribution or a change in deployment model.

# 5. Plugin Directory Structure

The following is the proposed V1 structure. Names may be adjusted to match the repository conventions, but responsibilities and dependency boundaries should remain the same.

```text
bp_materials_for_dealers/
├── bp-materials.php
├── composer.json
├── composer.lock
├── package.json
├── package-lock.json
├── readme.txt
│
├── src/
│   ├── Plugin.php
│   │
│   ├── Content/
│   │   ├── MaterialPostType.php
│   │   ├── MaterialCategoryTaxonomy.php
│   │   └── MaterialTagTaxonomy.php
│   │
│   ├── Access/
│   │   └── MaterialAccessHooks.php
│   │
│   ├── Publishing/
│   │   └── PlaceholderPublishingGuard.php
│   │
│   ├── Admin/
│   │   ├── MaterialsAdminMenu.php
│   │   ├── ImporterPage.php
│   │   └── ImporterAssets.php
│   │
│   ├── Configuration/
│   │   ├── ConfigRepository.php
│   │   └── ConfigSchema.php
│   │
│   ├── Database/
│   │   ├── DatabaseFacadeAdapter.php
│   │   └── SchemaManager.php
│   │
│   ├── Integration/
│   │   └── MaterialContentProvider.php
│   │
│   ├── Rest/
│   │   ├── RestRegistrar.php
│   │   └── ImportController.php
│   │
│   └── Import/
│       ├── ImportCommitService.php
│       ├── IrValidator.php
│       ├── IrSanitizer.php
│       ├── TextConservationChecker.php
│       ├── BlockBuilder.php
│       ├── ImageIngestor.php
│       ├── CommitReportBuilder.php
│       └── Idempotency/
│           ├── IdempotencyStore.php
│           ├── IdempotencyKeyRepository.php
│           ├── IdempotencyRecord.php
│           └── CommitRollback.php
│
├── assets/
│   ├── src/
│   │   └── importer/
│   │       ├── index.js
│   │       ├── app/
│   │       │   ├── ImporterApp.js
│   │       │   └── ImportResultView.js
│   │       ├── intake/
│   │       │   ├── FilePicker.js
│   │       │   └── FileValidator.js
│   │       ├── queue/
│   │       │   ├── ImportQueue.js
│   │       │   └── ImportJob.js
│   │       ├── workers/
│   │       │   └── pdf-worker.js
│   │       ├── engine/
│   │       │   ├── ScribeAdapter.js
│   │       │   ├── PageAnalyzer.js
│   │       │   ├── TextLayerValidator.js
│   │       │   ├── DocumentProcessor.js
│   │       │   └── recognition/
│   │       │       ├── LayoutRecognizer.js
│   │       │       ├── HeadingRecognizer.js
│   │       │       ├── ParagraphRecognizer.js
│   │       │       ├── ListRecognizer.js
│   │       │       ├── TableRecognizer.js
│   │       │       ├── CodeRecognizer.js
│   │       │       ├── CaptionRecognizer.js
│   │       │       └── FormulaRecognizer.js
│   │       ├── ir/
│   │       │   ├── IrBuilder.js
│   │       │   └── ChapterSplitter.js
│   │       ├── diagnostics/
│   │       │   ├── ReportCollector.js
│   │       │   └── ConservationChecker.js
│   │       └── storage/
│   │           └── ReportStorage.js
│   │
│   ├── build/
│   │   └── importer/                 # generated by @wordpress/scripts
│   │
│   └── js/
│       └── vendor/                   # optional: standalone browser-ready scribe.js
│
└── tests/
    ├── phpunit/                      # isolated unit tests
    ├── integration/                  # real WordPress + framework/database integration
    ├── js/                           # JavaScript unit tests
    ├── e2e/                           # complete account/import workflows
    └── pdf-corpus/
        ├── text-based/
        ├── scanned/
        ├── mixed/
        ├── multi-column/
        ├── tables/
        ├── code/
        ├── english/
        └── russian/
```

There is no Material reader template in the active theme. The reader is implemented in `bp_contracts` and reuses the personal-account layout, styles and modal.

**Scribe.js location is conditional on the verified distribution:** if a standalone browser-ready `scribe.js` file is sufficient, keep it under `bp_materials_for_dealers/assets/js/vendor/`. If the package requires npm installation, a build step or multiple runtime files, manage those dependencies in the existing site-root vendor/dependency repository (at the same level as `wp-admin`, `wp-content` and `wp-includes`) and deploy only the required runtime assets. Do not install npm dependencies at the site root solely to use one standalone JS file.

## 5.1 Composer and JavaScript build

**Proposed:** use Composer PSR-4 autoloading for PHP classes, with a plugin namespace such as `BpMaterials\\`. The plugin bootstrap loads `vendor/autoload.php` if it exists and fails with an admin-visible diagnostic if required dependencies are missing.

Use `@wordpress/scripts` to bundle the importer and its worker entry point when a build is required. WordPress packages should be externalized according to the standard build configuration where appropriate. Scribe.js and its required language data are served locally; do not introduce a site-root npm installation when the chosen distribution is a standalone browser-ready file. The adapter hides the final Scribe package location from the rest of the importer.

Do not introduce a PHP framework, a separate JS application framework, a message broker or a server-side worker service for V1.

# 6. Bootstrap and Plugin Lifecycle

## 6.1 `bp-materials.php`

Responsibilities:

- Define plugin version, file path and URL constants.
- Load Composer autoloading.
- Register activation/deactivation hooks.
- Create the `Plugin` instance and call its boot method.
- Avoid business logic in the plugin entry file.

## 6.2 `Plugin`

`Plugin` is the composition root. It constructs the concrete services and registers WordPress hooks.

It should:

- Instantiate post type and taxonomy registrars.
- Instantiate access and publishing hooks.
- Instantiate admin menu, page and asset components.
- Instantiate REST registration and the import commit service.
- Provide configuration access to components that need it.

Do not create a general-purpose dependency injection framework or service container for this plugin. Constructor injection and explicit wiring in `Plugin` are sufficient for V1.

## 6.3 Activation and schema versioning

Activation/schema migration should create or update both `gi_new_material_config` and `gi_new_material_idempotency_keys`. Plugin-owned custom-table reads and writes must use the existing `DBWorker` and `DBUtility` instances from `wordpress_framework` through the plugin's database adapter/repositories. Use WordPress schema APIs such as `dbDelta()` where required; isolate schema-level `$wpdb` usage if the facades do not support it. Store the schema version using the site's established migration convention and run forward-only schema upgrades.

Deactivation must not delete Materials, taxonomies, attachments, reports or configuration. Destructive uninstall behavior is not part of V1; preserve content unless a future explicit decision defines otherwise.

# 7. Core Content Model

## 7.1 Material post type

`MaterialPostType` registers the `material` CPT on `init`.

Required characteristics:

- Supports `title`, `editor`, `excerpt` and `revisions`.
- `show_ui` is enabled for the WordPress admin.
- `show_in_rest` is enabled for Gutenberg.
- REST namespace: `bp-materials/v1`.
- REST base: `materials`.
- The native WordPress REST posts controller is retained; no custom Material controller is needed for ordinary CRUD.
- Editorial statuses are Draft and Published. Import-generated posts are always Draft.
- Access restrictions are applied independently of publication status.

End-user front-end queryability, public permalinks and archives are disabled; the reader is not resolved through the active theme. Keep Gutenberg administration and its REST integration enabled, but restrict collection/item reads and writes to users with appropriate Material editing/management capabilities. Verify the CPT registration arguments and REST controller permissions in the supported WordPress version; `show_in_rest` must not accidentally create a public end-user reading path.

## 7.2 Taxonomies

`MaterialCategoryTaxonomy` registers `material_category` as hierarchical. It is used for both categorization and grouping in V1.

`MaterialTagTaxonomy` registers `material_tag` as non-hierarchical.

Both taxonomies:

- Are attached to `material`.
- Are available in Gutenberg and the REST API (`show_in_rest => true`).
- **Proposed route configuration:** use the `bp-materials/v1` REST namespace with distinct bases such as `material-categories` and `material-tags`, so the same authentication guard can protect taxonomy data.
- Use WordPress term storage and standard term-management UI.

No separate grouping table, taxonomy or domain object is introduced. Public taxonomy archives and navigation/filter presentation remain outside V1; anonymous term REST requests must not reveal Materials organization data.

## 7.3 Post metadata

The plugin uses one private post meta key for imported Material identification:

| Meta key | Purpose |
|---|---|
| `_material_import_key` | Stores the import key on each Material created by the importer; supports diagnostics and deduplication checks |

This meta is private and must not be exposed as a public REST field.

## 7.4 Manual Material editing

Manual creation and editing use the standard Gutenberg editor. The plugin does not create a parallel editor, duplicate the post content in a custom table or introduce proprietary block formats.

# 8. PHP Components and Responsibilities

The classes below are the proposed code-level boundaries. Keep each class focused; do not split a class further unless implementation complexity warrants it.

| Class | Responsibility | Must not do |
|---|---|---|
| `Plugin` | Wire services and register hooks | Contain business rules |
| `MaterialPostType` | Register the CPT and its REST configuration | Implement access checks or content conversion |
| `MaterialCategoryTaxonomy` | Register hierarchical categories | Implement custom grouping storage |
| `MaterialTagTaxonomy` | Register tags | Implement search/filter presentation |
| `MaterialAccessHooks` | Prevent public front-end/archive access and enforce editor-only Gutenberg REST permissions | Duplicate the `bp_contracts` account authorization system or provide a public reader route |
| `PlaceholderPublishingGuard` | Prevent publishing while placeholder blocks remain | Rewrite or silently remove placeholders |
| `MaterialsAdminMenu` | Register the plugin's admin menu | Process PDFs |
| `ImporterPage` | Render the importer admin page container | Run extraction synchronously in PHP |
| `ImporterAssets` | Enqueue the built importer assets, pass REST URL/nonces/settings | Hold importer state on the server |
| `ConfigRepository` | Read and write configuration-only rows in `gi_new_material_config` through the shared database adapter | Store reports, import jobs or idempotency records |
| `ConfigSchema` | Define setting keys, types, validation and defaults | Contain runtime UI code |
| `RestRegistrar` | Register the custom import route | Implement import business rules |
| `ImportController` | Check request shape, authorization/nonce, delegate, map results to HTTP responses | Decode/convert every IR node itself |
| `ImportCommitService` | Coordinate validation, ingestion, block creation, post creation, report result and rollback | Process the original PDF |
| `IrValidator` | Validate schema version, required fields, node/resource shapes and references | Trust client-supplied data |
| `IrSanitizer` | Sanitize text, links, inline formatting and allowed attributes | Make recognition decisions |
| `TextConservationChecker` | Compare expected text with IR/block output and create findings | Modify source PDF or silently discard text |
| `BlockBuilder` | Map validated IR nodes to core Gutenberg block structures and serialize them | Call Scribe.js or read browser data |
| `ImageIngestor` | Validate decoded image resources and create WordPress attachments | Accept SVG or arbitrary file types |
| `CommitReportBuilder` | Merge client diagnostics with server validation/build findings for the response | Persist reports |
| `IdempotencyStore` | Claim, read, heartbeat, complete and release a record through `IdempotencyKeyRepository` in `gi_new_material_idempotency_keys` | Store IR, PDF, image bytes or report content |
| `IdempotencyKeyRepository` | Perform unique-key claims and conditional updates through `DBWorker`/`DBUtility`; isolate unsupported atomic SQL if necessary | Use `wp_options` or implement read-then-write locking | 
| `IdempotencyRecord` | Represent the decoded state of an idempotency record | Access WordPress globals directly |
| `CommitRollback` | Remove artifacts created by a failed commit and restore retryability; leave cleanup state journaled until complete | Delete pre-existing Material content or unrelated attachments |
| `DatabaseFacadeAdapter` | Adapt the existing `DBWorker` and `DBUtility` instances to the repositories' narrow needs | Reimplement the framework's database layer |
| `SchemaManager` | Version and migrate the two plugin-owned custom tables | Store runtime import state |
| `MaterialContentProvider` | Expose Material content through a trusted server-side integration point for `bp_contracts` | Register a public end-user read endpoint or call `bp_contracts` for authorization |

## 8.1 WordPress API usage

Use WordPress core APIs for the operations they own:

- `register_post_type()` and `register_taxonomy()` for content registration.
- `wp_insert_post()` / `wp_update_post()` for Material creation and updates.
- `wp_insert_attachment()`, `wp_upload_bits()` and attachment metadata functions for imported images.
- `serialize_blocks()` to serialize Gutenberg block structures.
- `parse_blocks()` for placeholder inspection and block-level validation.
- `DBWorker` and `DBUtility` (instantiated by `wordpress_framework`) for plugin-owned custom-table reads/writes, through focused repositories.
- WordPress schema APIs for custom-table creation/upgrades where required.
- Direct `$wpdb` only if the shared facades cannot express a required atomic statement or a WordPress schema API requires it. Such access must be isolated in the database adapter/repository, use prepared SQL and have a documented reason; do not spread `$wpdb` use through business logic.

Do not write directly to `wp_posts`, `wp_postmeta`, term tables or attachment metadata when a WordPress API exists for the operation.

# 9. Configuration and Database

## 9.1 Custom configuration table

Logical table: `gi_new_material_config`; physical name: `$wpdb->prefix . 'gi_new_material_config'`.

```sql
CREATE TABLE <prefix>gi_new_material_config (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(191) NOT NULL,
    value LONGTEXT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY name (name)
);
```

This table contains configuration only. It is not a storage location for per-import state, idempotency keys or reports. It is accessed through repositories backed by the existing `DBWorker` and `DBUtility` facades.


## 9.2 Configuration keys

| Key | Type | Purpose |
|---|---|---|
| `ocr_languages` | Array of language codes | Initial allowed set: English and Russian |
| `low_confidence_threshold` | Number | Threshold used to add low-confidence report issues; tune against the PDF corpus |
| `queue_concurrency` | Integer | Maximum number of concurrently processed PDF jobs; use a conservative V1 default |
| `report_expiry_days` | Integer | Lifetime of abandoned/failed browser report entries in `localStorage` |
| `idempotency_retention_days` | Positive integer | Finite retention window for completed/retryable idempotency records; active and `cleanup_required` records are not deleted by ordinary expiry cleanup |

The original PDF intake limit is not a custom setting. It is obtained from `wp_max_upload_size()` and enforced by the browser intake component. The final JSON commit payload remains subject to the web-server request-body limit and PHP `post_max_size` / `memory_limit`.

No import-history table, report table, question-learning table or separate constants table is created. The single additional operational table below is solely for idempotency and is not an import-history store.

## 9.3 Idempotency keys table

Logical name: `idempotency_keys`. Physical name: `$wpdb->prefix . 'gi_new_material_idempotency_keys'`.

```sql
CREATE TABLE <prefix>gi_new_material_idempotency_keys (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    operation_scope VARCHAR(100) NOT NULL,
    key_hash CHAR(64) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    owner_token CHAR(64) NULL,
    lease_expires_at DATETIME NULL,
    material_id BIGINT UNSIGNED NULL,
    result_status VARCHAR(32) NULL,
    artifact_journal LONGTEXT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    expires_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY scope_key (operation_scope, key_hash),
    KEY status_expiry (status, expires_at),
    KEY lease_expiry (status, lease_expires_at)
);
```

The exact column types/index lengths must be checked against the supported MySQL/MariaDB versions and `dbDelta()` behavior during migration testing. No foreign key is assumed; WordPress installations commonly manage these relationships through application logic.

The raw client key is not stored. `key_hash` is SHA-256 of the client-generated key. `request_hash` is a canonical fingerprint of the semantic commit payload (IR plus resource metadata/content hashes and operation scope). Reusing a key with a different request hash returns a conflict and never mutates the original record.

`status` is one of `processing`, `completed`, `retryable` or `cleanup_required`. `owner_token` and `lease_expires_at` support ownership and stale-request recovery. `artifact_journal` contains only the identifiers/paths needed to compensate for side effects created by this commit (Material ID, attachment IDs, generated file paths). `material_id` and `result_status` allow a successful replay to return the same result without repeating uploads or post creation.

The table must not store the original PDF, full IR, image bytes, conversion report or general import history. Completed and retryable records receive an `expires_at` calculated from the configured finite retention window. A scheduled cleanup removes only expired completed/retryable records. `processing` rows are recovered using lease/owner rules; `cleanup_required` rows remain until cleanup is completed. Once a record expires and is safely deleted, its key is no longer reserved; clients must not rely on retries beyond the configured retention window.

`IdempotencyKeyRepository` performs the unique insert and state transitions through the shared `DBWorker`/`DBUtility` facades. An atomic insert protected by the unique index is required; never implement the claim as a separate read followed by a write. If the facades cannot express the atomic claim/conditional update, isolate the minimum required prepared `$wpdb` statement in the repository and document why the facade was insufficient. WordPress options are not used for idempotency.

# 10. REST API

Namespace: `bp-materials/v1`.

Every custom route declares a `permission_callback`. REST requests use WordPress authentication and a REST nonce for the administrator importer. Capability checks remain server-side; hiding a button is not authorization.

## 10.1 Routes

| Method | Route | Owner | Purpose |
|---|---|---|---|
| `POST` | `/imports` | Custom `ImportController` | Validate and commit one IR to one Draft Material |
| `GET` | `/materials` | Native CPT REST controller | List/search for users with appropriate Material editing/management capabilities only |
| `GET` | `/materials/{id}` | Native CPT REST controller | Retrieve one Material for users with appropriate editing/management capabilities only |
| `POST` / `PUT` / `PATCH` | `/materials` or `/materials/{id}` | Native CPT REST controller | Standard Gutenberg creation/update/editing operations, subject to WordPress capabilities |

The Material CPT uses `rest_namespace => 'bp-materials/v1'` and `rest_base => 'materials'`, so the standard controller handles Gutenberg administration CRUD. Do not create duplicate custom CRUD routes. The native controller's GET permissions must be restricted to the appropriate editors/administrators; a generic logged-in/read-capable user must not obtain Material content through REST. End-user reading is not implemented by these routes: `bp_contracts` authorizes the account request and calls `MaterialContentProvider` on the server. No public permalink, theme template or general end-user read route exists.

## 10.2 Import request

One request represents one Material commit. The browser sends:

```json
{
  "import_key": "client-generated-unique-key",
  "ir": {
    "schemaVersion": 1,
    "title": { "value": "Material title", "source": "metadata" },
    "resources": [],
    "nodes": []
  },
  "diagnostics": {
    "summary": {},
    "issues": []
  }
}
```

The image data is carried in the IR resource collection as specified in the Architecture document. `diagnostics` contains client-side findings only. The source PDF itself is never included.

The browser reuses the same `import_key` when retrying the same Material commit. A new PDF or a separately split chapter gets a new key.

## 10.3 Success response

Conceptual response:

```json
{
  "status": "completed",
  "material": {
    "id": 123,
    "edit_url": "https://example.test/wp-admin/post.php?post=123&action=edit"
  },
  "report": {
    "summary": {},
    "issues": []
  }
}
```

`status` is `completed` or `needs_review`. Both mean a usable Draft Material was committed. `failed` is a client-visible import result when no successful Material commit occurred; it is not a persisted server import-job status.

An idempotent replay after a successful commit returns the existing Material ID and final result status. It does not recreate attachments or posts. Since reports are not stored server-side, the browser retains the detailed report locally until it clears it according to the agreed rules.

## 10.4 Error responses

Use stable machine-readable error codes and clear administrator-facing messages.

| HTTP status | Example code | Meaning |
|---|---|---|
| `400` | `invalid_ir` | Invalid or unsupported IR schema/payload |
| `401` / `403` | `not_authorized` | Missing login, nonce or required capability |
| `409` | `import_in_progress` | Another request currently owns the same import key |
| `409` | `idempotency_key_reused` | The same key was previously claimed for a different request fingerprint |
| `413` | `payload_too_large` | Web server or PHP rejected the final request body |
| `422` | `resource_rejected` | Invalid image type, unresolved resource reference or invalid semantic content |
| `500` | `commit_failed` | Commit failed; rollback is attempted and the browser may retry with the same key |

The exact error-code list can be extended, but codes must remain stable enough for the browser UI to handle without parsing message text.

# 11. Access Control and Security

## 11.1 Access rule

End-user reading is available only through the existing personal account in `bp_contracts`. Its server-side handler performs the centralized account authorization check for the current account/user and requested Material before asking `bp_materials_for_dealers` for the content. Reuse the established `checkUserAccess(...)` flow where applicable; do not create a second Materials-specific account policy.

- There is no public/front-end Material permalink, archive, search result or general end-user REST read endpoint.
- The Material content provider is a trusted server-side integration point; it is not exposed as a public HTTP route.
- Gutenberg administration remains available through WordPress APIs only to users with the appropriate Material editing/management capabilities.
- Published Materials remain unavailable to end users outside the authorized account flow; publication status is editorial, not an access override.
- The importer is restricted to administrators using `manage_options` and a valid REST nonce.
- Imported image URLs remain directly accessible in ordinary uploads; this is the accepted V1 exception.

## 11.2 Enforcement points

1. **Personal-account reader:** `bp_contracts` performs the existing centralized account authorization check on every request before calling `MaterialContentProvider` in `bp_materials_for_dealers`.
2. **Content provider:** server-side interface only; it does not register a public read endpoint and does not call into `bp_contracts`.
3. **Gutenberg REST:** native Material collection/item/taxonomy routes are restricted to users with the appropriate Material editing/management capabilities. Login or the generic `read` capability alone is not enough.
4. **Front-end routes:** disable public queryability, public archives and direct end-user Material permalinks. No active-theme reader template is created.
5. **Public discovery:** exclude Material titles/content from public search, sitemaps, feeds and oEmbed.
6. **Caching:** no Material-specific cache in V1; account-reader responses must be private and bypass shared caches.

The enforcement tests must cover authorized and unauthorized account requests, direct front-end route denial, REST reads by ordinary authenticated users, REST access by editors, and unrelated REST endpoints.


## 11.3 Imported images

Images are stored in the normal uploads directory and linked as WordPress attachments. Direct file URLs remain accessible to anyone who knows them. This is an accepted V1 risk and must not be described as protected by the Material access rule.

`ImageIngestor` must still:

- Validate decoded bytes, MIME type and extension.
- Verify the file using WordPress file-type checks.
- Reject SVG.
- Generate attachment metadata and image sizes.
- Associate the attachment with the Material.
- Record the attachment ID for rollback.

## 11.4 Input safety

The browser is not trusted. The server must validate all request data even though only administrators can access the importer.

- Validate `schemaVersion` and every node/resource shape.
- Apply allow-list sanitization to inline formatting and links.
- Permit only safe URL protocols.
- Validate base64 decoding, MIME and actual file content.
- Enforce resource count, dimensions and byte-size bounds.
- Reject unknown node types unless the schema explicitly defines a safe fallback.
- Never accept client-supplied attachment IDs as trusted references; resolve only resource IDs created during the current commit.

# 12. Browser Importer Architecture

The importer is a JavaScript application loaded only on its WordPress admin page.

## 12.1 UI responsibilities

The UI provides:

- Multi-file PDF selection.
- Intake validation using `wp_max_upload_size()` as the maximum source PDF size.
- A queue with independent jobs.
- Queued/Processing/Needs Review/Completed/Failed statuses.
- Progress and cancellation.
- Chapter review and selection when splitting is enabled.
- Per-document conversion reports.
- Links to edit created Draft Materials in Gutenberg.

The UI does not upload PDFs and does not perform document processing on the main page thread.

## 12.2 Queue and job model

`ImportQueue` owns the selected batch and concurrency. `ImportJob` represents one source PDF and its browser-local lifecycle.

Each job holds in memory:

- The browser `File` object.
- Processing state and progress.
- The unfinished IR.
- Extracted resources/image bytes.
- Client diagnostics.
- The current commit key(s).

Jobs are independent. Failure or cancellation of one job must not stop other queued jobs.

The queue concurrency is configurable but conservative. Pages within a document are processed sequentially to bound memory use. The browser releases page bitmaps and temporary buffers as soon as they are no longer needed.

## 12.3 Processing pipeline

```text
FilePicker
   ↓
FileValidator
   ↓
ImportQueue / ImportJob
   ↓
PDF Web Worker
   ↓
PageAnalyzer
   ├── usable text layer → text extraction
   └── scanned/implausible text → OCR
   ↓
ScribeAdapter
   ↓
TextLayerValidator + layout evidence
   ↓
Recognition modules
   ├── layout / reading order
   ├── headings and paragraphs
   ├── ordered and unordered lists
   ├── tables
   ├── code
   ├── captions and images
   └── formulas
   ↓
IrBuilder
   ↓
ConservationChecker
   ↓
(optional) ChapterSplitter and chapter review
   ↓
ReportStorage checkpoint + ImportResultView
   ↓
POST /imports (one request per Material)
```

## 12.4 Scribe adapter

`ScribeAdapter` is the only module allowed to call the Scribe.js API directly.

It exposes project-level operations such as:

- Load and initialize the local Scribe runtime and language data.
- Analyze a page and return normalized text/layout data.
- Extract text and confidence/position metadata.
- Perform OCR using the configured English or Russian language data.
- Expose table/layout/image-related results supported by the selected Scribe version.
- Release page/document resources when processing finishes or is cancelled.

The rest of the importer consumes the normalized adapter output, not Scribe-specific object structures. If Scribe.js must be replaced or supplemented, only this adapter and any narrowly affected extraction helper should change; the IR and PHP contract remain stable.

The current Scribe.js capabilities do not guarantee accurate recognition of every PDF. Embedded-image extraction and page-region rendering are verification items in implementation tests. A missing capability must produce an issue and use another extraction helper or a visual fallback; it must not silently drop the element.

## 12.5 Recognition modules

Recognition modules convert normalized extraction evidence into document semantics.

| Module | Output responsibility |
|---|---|
| `LayoutRecognizer` | Reading order and column/region grouping |
| `HeadingRecognizer` | H1/H2/H3 based on typography, position and hierarchy heuristics |
| `ParagraphRecognizer` | Paragraph grouping and inline text runs |
| `ListRecognizer` | Ordered/unordered list structure and nesting where recognizable |
| `TableRecognizer` | Editable table structure when reliable; otherwise an image fallback |
| `CodeRecognizer` | Code blocks preserving line breaks and indentation |
| `CaptionRecognizer` | Associate captions with images/tables where recognizable |
| `FormulaRecognizer` | Editable text representation only where reliable; otherwise image fallback or placeholder |

These modules are heuristic and must be tested using the representative PDF corpus. Their exact algorithms and thresholds are implementation-level tuning, not additional product requirements.

## 12.6 Client report storage

`ReportStorage` stores only text/counters and short diagnostic excerpts in `localStorage`.

It must not store:

- The original PDF.
- Extracted images or other binary resources.
- The complete IR.
- A resumable processing checkpoint.

The report is checkpointed after each processed page. A reload/closed tab cannot resume processing: the administrator must select the PDF again. The last report checkpoint may be restored and shown as an interrupted/Failed diagnostic until expiry.

After a failed commit, the current tab keeps the IR and resources in memory so the administrator can retry with the same commit key without repeating OCR. If the tab is closed, that in-memory result is lost; only the text/counter report may remain in `localStorage`.

After a successful commit (including `Needs Review`), clear the stored report for that import. Keep the result visible in the current page state until the administrator leaves the result screen. Remove abandoned/failed report entries after the configured expiry or when dismissed.

# 13. Intermediate Representation (IR)

The IR is the sole browser-to-server content contract. It is versioned and independent of Scribe.js, Gutenberg and the theme.

## 13.1 Top-level structure

```json
{
  "schemaVersion": 1,
  "title": {
    "value": "Kitchen Installation Guide",
    "source": "metadata"
  },
  "resources": [
    {
      "id": "r1",
      "kind": "image",
      "mime": "image/webp",
      "data": "<base64>",
      "alt": ""
    }
  ],
  "nodes": [
    {
      "type": "heading",
      "level": 1,
      "inlines": [{ "text": "Installation" }],
      "meta": { "page": 1, "method": "text", "confidence": 1.0 }
    },
    {
      "type": "paragraph",
      "inlines": [
        { "text": "See " },
        { "text": "the manual", "link": "https://example.com" }
      ],
      "meta": { "page": 2, "method": "ocr", "confidence": 0.81 }
    },
    {
      "type": "image",
      "resource": "r1",
      "caption": [{ "text": "Figure 1" }]
    },
    {
      "type": "table",
      "header": [],
      "rows": [],
      "fallbackResource": null
    },
    { "type": "code", "text": "if ($a) {\\n    run();\\n}" },
    { "type": "formula", "fallbackResource": "r2" },
    { "type": "placeholder", "elementType": "table" }
  ]
}
```

This is a conceptual version-1 shape aligned with the existing Architecture example. The full JSON Schema and strict field-by-field constraints can be expanded when implementation begins; this document does not silently introduce a different IR format.

## 13.2 Node types

| IR node | Gutenberg result |
|---|---|
| `heading` (`level` 1–3) | `core/heading` |
| `paragraph` | `core/paragraph` |
| ordered list | `core/list` with ordered attribute and list-item children |
| unordered list | `core/list` with unordered attribute and list-item children |
| `table` | `core/table` when reconstruction is reliable; otherwise image fallback |
| `image` | `core/image` with attachment ID and alt/caption data |
| `code` | `core/code` |
| `formula` | V1 visual image fallback; placeholder if no visual fallback can be produced |
| `placeholder` | `core/paragraph` with `material-placeholder` class |

The exact nested shape for list/table blocks must be validated against the target WordPress/Gutenberg version rather than built from assumptions.

## 13.3 Inline formatting

Inline formatting uses an allow-list only:

- emphasis;
- strong;
- link;
- code;
- subscript;
- superscript.

Arbitrary HTML, scripts, event attributes, styles and unsupported tags are not accepted from the client.

## 13.4 Diagnostic metadata

`meta` may contain page number, extraction method, confidence and fallback details. It is used only for client/server diagnostics and report generation. It is not copied into Material content or post metadata. Original PDF page references do not become part of the published Material.

## 13.5 Resource references

Each resource ID must be unique within the IR. Every image/fallback node must reference a resource that exists in the `resources` collection. Unreferenced resources may be rejected or ignored only after a diagnostic is created; resource loss must not be silent.

# 14. Gutenberg Block Generation

`BlockBuilder` receives validated, sanitized IR and a map of IR resource IDs to newly created WordPress attachment IDs.

## 14.1 Processing steps

1. Convert each IR node to the corresponding Gutenberg block structure.
2. Convert allowed inline runs to safe block inner markup.
3. Resolve image/resource references to the attachment IDs created by `ImageIngestor`.
4. Build nested list/table structures using the expected core block structure.
5. Convert placeholders to a standard paragraph with `className: material-placeholder` and the agreed text.
6. Serialize the full block tree using `serialize_blocks()`.
7. Parse the output again using `parse_blocks()` in tests and validate the expected node count/order and placeholder markers.

Do not generate proprietary blocks in V1. Core block markup is the stored format.

## 14.2 Content conservation

Two checks are required:

- **Client check:** compare normalized text extracted in the extraction stage with text represented in the IR before commit.
- **Server check:** compare normalized IR text with text represented by the generated Gutenberg blocks before saving.

Normalization may account for whitespace and equivalent line breaks, but it must not hide missing words. If the mismatch exceeds the selected tolerance, add a `possible_content_loss` warning and set the result to `Needs Review`.

The conservation checker reports findings; it does not silently modify or discard content to force a match.

## 14.3 Placeholder block

A placeholder is a standard paragraph block with the `material-placeholder` CSS class and agreed explanatory text, for example:

> Unconverted [element type]: compare this spot with the source document.

It marks the location where content could not be represented by an editable block or image fallback. No source PDF page number is stored in the Material.

# 15. Image Ingestion and Commit Transaction

The browser sends one final JSON commit request for each Material. The request contains the IR, client diagnostics and extracted image/fallback resources. The original PDF is never uploaded.

## 15.1 Commit orchestration

`ImportCommitService` coordinates the operation in this order:

1. Receive the already authenticated/authorized request from `ImportController`.
2. Validate the import key, calculate the canonical request fingerprint and atomically claim the corresponding row in `gi_new_material_idempotency_keys`.
3. Validate the IR schema and resource references.
4. Sanitize text, inline formatting and links.
5. Create a Draft Material shell so imported attachments can be associated with it.
6. Ingest every referenced image/fallback resource and record each new attachment ID.
7. Build Gutenberg blocks using the attachment map.
8. Run the server-side content conservation check.
9. Update the Draft Material with final serialized `post_content` and `_material_import_key`.
10. Determine `Completed` versus `Needs Review` from client diagnostics and server findings.
11. Mark the idempotency record completed with the Material ID and final result status.
12. Return the Material details and merged report to the browser.

The Material remains Draft even when the import result is `Completed`. Import completion is not publication.

## 15.2 Attachment ingestion

For each validated resource, `ImageIngestor`:

1. Strictly decodes the base64 payload.
2. Verifies actual file content and the allowed raster image MIME/extension using WordPress file checks.
3. Rejects SVG and unsupported formats.
4. Derives a deterministic, non-original filename from the import-key hash and resource ID. This gives stale-commit recovery a way to identify a file if PHP stops after the file write but before the attachment record is created. The filename is not treated as an access-control measure.
5. Writes the binary file into the normal uploads directory using WordPress media functions.
6. Records the resulting file path in the idempotency journal immediately.
7. Creates an attachment with the new Material as its parent.
8. Generates and stores attachment metadata/image sizes.
9. Returns the attachment ID and public URL to the block builder.
10. Adds the attachment ID to the idempotency journal immediately after creation so rollback can find it.

The exact allow-list of raster MIME types must match formats actually produced by the browser engine and be covered by tests.

## 15.3 Logical all-or-nothing behavior

A WordPress post/attachment operation spans database records and filesystem files. It must not be described as one guaranteed ACID transaction.

V1 provides **logical all-or-nothing behavior through compensating rollback**:

- Every new Material and attachment created during the commit is recorded in the idempotency journal.
- If a later step fails, `CommitRollback` deletes only artifacts created by that commit.
- Attachment deletion must remove its generated file and metadata using WordPress APIs.
- Material deletion must remove the newly created Draft post and its post metadata.
- The idempotency record becomes retryable only after rollback/cleanup has completed.
- If cleanup fails, retain a `cleanup_required` state and fail closed; do not allow a new attempt to create a duplicate while orphaned artifacts may remain.

Do not delete unrelated attachments, pre-existing posts or user content. The `post_parent` association and journal IDs define the scope of rollback.

## 15.4 Import key and retry behavior

The browser generates a sufficiently random unique key for each Material commit and stores it with the in-memory job. It must reuse the same key when retrying the exact same IR/result. A new document or each separately committed chapter receives its own key.

| Existing idempotency record | Server behavior |
|---|---|
| No record | Attempt atomic claim and begin commit |
| `processing`, valid lease | Do not create another Material; return `409 import_in_progress` |
| `completed` | Return existing Material ID and result status; do not re-ingest resources |
| `retryable` after successful cleanup | Allow the same key and same request fingerprint to be claimed for a retry |
| `cleanup_required` | Reject retry and require recovery before another create attempt |
| Expired/stale `processing` | Run the defined stale-owner recovery procedure; do not simply ignore the old record |

## 15.5 Dedicated-table claim and retry coordination

`IdempotencyStore` is the application-level coordinator. `IdempotencyKeyRepository` is the only component allowed to read or mutate `gi_new_material_idempotency_keys`.

**Claim and replay algorithm:**

1. Validate the caller's key format and operation scope.
2. Calculate `key_hash = SHA-256(import_key)` and a deterministic `request_hash` over the normalized request semantics. Do not hash irrelevant transport fields or unstable JSON property order.
3. Attempt one atomic insert into the table with `(operation_scope, key_hash)`, request hash, `processing` state, a random owner token, lease expiry and empty artifact journal. The unique composite index is the concurrency authority.
4. If the insert succeeds, the caller owns the operation and may proceed.
5. If the unique key already exists, read the row. A different request hash returns a conflict such as `idempotency_key_reused`; the same hash follows the status table in §15.4.
6. Every state transition and journal update is conditional on the current owner token/status. A request that loses ownership stops before its next side effect.
7. Renew the lease (heartbeat) between commit stages and before expensive resource operations.
8. Once rollback has completed, set `retryable` and apply the configured finite expiry. If rollback is incomplete, set `cleanup_required`; do not allow a new owner or ordinary expiry cleanup to remove that record.
9. On success, store only the Material ID and final import result status, set `completed` and calculate `expires_at` from `idempotency_retention_days`.
10. A scheduled cleanup deletes only expired `completed` and `retryable` rows. Stale `processing` rows follow the recovery procedure; `cleanup_required` rows remain until repaired.

The existing `DBWorker`/`DBUtility` APIs must be inspected to confirm they can express a unique atomic insert and conditional update. If not, isolate the minimum prepared `$wpdb` statements inside `IdempotencyKeyRepository`, document the limitation and test it against the supported database engines. Never implement claiming as a separate read followed by write; never use `wp_options` or `add_option()` for this purpose. The finite retention period must be selected/configured before release; the table must not accumulate successful keys forever.

## 15.6 Commit-size limits

The maximum source PDF size is the WordPress-configured intake size from `wp_max_upload_size()`. This is only an intake limit. Extracted images, base64 encoding and IR can make the commit request larger than the original PDF.

V1 uses one commit request per Material and does not implement chunked upload. The deployment must configure and test:

- web-server request-body size;
- PHP `post_max_size`;
- PHP `memory_limit`;
- practical request execution time.

If the final payload exceeds those limits, reject the commit without partial persistence. The browser retains the in-memory result while the tab remains open and displays the diagnostic. If the tab closes, the administrator must select and process the PDF again.

# 16. Import Statuses, Reports and Chapter Splitting

## 16.1 Client-side statuses

The statuses are held in the browser, not in a server import table:

```text
Queued → Processing → Completed
                    → Needs Review
                    → Failed
```

`Completed` and `Needs Review` mean a Draft Material was successfully committed. `Failed` means no successful commit exists for the job/commit in question.

A server request being in progress is represented by the current browser job state and the idempotency lock; it is not a persistent import-history entity.

## 16.2 Status decision

- Clean conversion with no report issues and no server findings → `Completed`.
- Any warning, low-confidence finding, fallback, placeholder or content-conservation mismatch → `Needs Review`.
- Unreadable document, unrecoverable whole-document processing failure, invalid/rejected commit or resource/payload failure → `Failed`.
- A Material with placeholders may be committed as a Draft with `Needs Review`, but publishing is blocked until all placeholders are removed or replaced.

`Needs Review` cannot be manually changed to `Completed` from the importer. Administrators correct the Draft Material in Gutenberg; the original import report remains the historical client report until it is cleared under the report rules.

## 16.3 Report composition

`ReportCollector` records client-side findings while processing. At commit, PHP validates the request and `CommitReportBuilder` adds server-side findings such as invalid IR, sanitization adjustments, block-build issues and conservation warnings.

The report includes the fields defined in the Architecture document:

- Summary: result, page count, OCR page count, element counts, errors, warnings and fallbacks.
- Issues: severity, stable code, description, page (diagnostic only), confidence where relevant, and a locator (Material ID, block index and short excerpt when available).
- Failure information: what failed, where identifiable, what may be missing and whether reprocessing is possible.

The server returns the merged report but never saves it.

## 16.4 Chapter splitting

The client always processes the complete PDF into one IR first. If the administrator selects splitting:

1. Identify candidate chapters from recognized top-level headings.
2. Show the proposed boundaries for administrator review.
3. Slice the IR into selected Material segments.
4. Generate a distinct import key for each Material segment.
5. Send one independent commit request per segment.
6. Retry failed segments independently with their original keys.
7. Merge the client-side reports; the aggregate result is the worst result among the child commits.

The default is one PDF = one Material. V1 does not preserve cross-references between split chapters.

# 17. Placeholder Publishing Guard

`PlaceholderPublishingGuard` protects the publication transition for both Gutenberg REST requests and non-REST WordPress saves.

It must:

1. Inspect the proposed Material content using `parse_blocks()`.
2. Recursively inspect nested blocks for a paragraph with the `material-placeholder` class.
3. Reject a REST publication/update with a clear `WP_Error` response when a placeholder remains.
4. For non-REST save paths, prevent the post status from becoming `publish` and show an administrator notice explaining that the placeholder must be removed or replaced.
5. Allow Draft and other non-published editorial saves.
6. Permit publication once no placeholder block remains.

The check must run on every route that can change a Material's status to Published. Do not rely only on disabling the Publish button in JavaScript.

# 18. Personal Account Integration (`bp_contracts`)

The reader is part of the existing personal account, not the active theme and not `bp_materials_for_dealers`.

## 18.1 Reader ownership

`bp_contracts` owns the reader/modal and reuses the current personal-account layout, styles, navigation and interaction patterns. No dedicated `single-material.php` or other theme template is created. No public Material permalink, archive or separate end-user page is exposed.

## 18.2 Authorized content retrieval

For each request, the server-side `bp_contracts` handler:

1. Resolves the current authenticated user/account and requested Material ID from trusted server-side context.
2. Runs the existing centralized account authorization check for that user/account and Material (reuse the existing `checkUserAccess(...)` flow where applicable).
3. Rejects access when the user/account is not authorized or the Material is unavailable under the account's rules.
4. Calls the server-side `MaterialContentProvider` exposed by `bp_materials_for_dealers` to retrieve the Material content needed by the reader.
5. Returns/renders the content inside the existing personal-account UI and styles.

The browser must not be able to bypass the authorization check by calling a public Materials REST endpoint directly. `MaterialContentProvider` is an internal PHP integration surface, not a public HTTP endpoint. `bp_materials_for_dealers` must not depend on `bp_contracts` or reproduce its access rules.

## 18.3 Gutenberg administration and draft preview

Gutenberg administration remains a separate WordPress admin workflow. Its REST requests require the appropriate WordPress editing/management capabilities. End users do not receive direct draft preview URLs through the account reader; any future preview flow must be explicitly authorized by the existing account and WordPress edit-permission rules.


# 19. Administration and User Experience

## 19.1 Material administration

Use the native WordPress CPT editor and list table for creating, editing, saving and publishing Materials. Categories and tags are managed through their normal taxonomy controls.

The plugin's custom admin UI is limited to the PDF importer and any small configuration screen required for importer settings.

## 19.2 Importer screen

`ImporterPage` renders the admin screen root element. `ImporterAssets` loads the compiled JavaScript only on this screen and passes:

- REST endpoint URL;
- REST nonce;
- current user's importer capability state;
- source PDF size limit from `wp_max_upload_size()`;
- OCR languages and other importer settings;
- report-expiry configuration.

The browser UI must not assume that receiving these values grants permission. The REST endpoint validates the current user and nonce again.

# 20. Error Handling and Logging

Use stable error codes for machine handling and clear messages for administrators.

- Client extraction errors are captured by `ReportCollector` with page and stage context.
- Server validation and commit failures are returned as REST errors and merged into the current browser report.
- PHP logs may contain operational diagnostics (class, stage, error code and correlation/import hash), but must not log original PDFs, base64 images, full IR payloads or unnecessary document text.
- The client report may contain short excerpts because it is local to the browser; it must not store binary content or the full IR.
- Rollback failures are logged at error level and leave the idempotency record in `cleanup_required` state.
- Do not expose stack traces, filesystem paths, SQL text or internal tokens in REST responses.

# 21. Testing Architecture

Testing is required at unit, integration and end-to-end levels. Corpus-based extraction checks and real-editor validation supplement these three primary levels.

## 21.1 PHP unit tests

Test:

- CPT and taxonomy registration arguments.
- Configuration defaults, validation and persistence.
- IR schema-version validation and invalid node/resource rejection.
- Sanitization of text, links and inline markup.
- Text-conservation checks.
- Every IR node's mapping to Gutenberg blocks.
- Serialization and parsing of the resulting block tree.
- Placeholder detection in nested blocks.
- Publishing guard for REST and non-REST paths.
- Image MIME validation and attachment creation failures.
- CPT/REST registration and capability mapping; ensure ordinary logged-in users cannot retrieve Material content.
- Provider behavior for valid, missing, Draft and Published Material records.

## 21.2 Idempotency and rollback integration tests

These are especially important because WordPress post APIs and the filesystem are not one ACID transaction.

Test:

1. A first request claims a new key and creates one Material.
2. Repeating the same key after success returns the same Material ID and creates no new attachment or post.
3. Two simultaneous requests with the same key result in one owner and one conflict/replay, never two Materials.
4. A failure after Material creation triggers deletion of that Material.
5. A failure after one or more attachments have been created removes those attachments and generated files.
6. A cleanup failure leaves `cleanup_required` and prevents a retry from creating duplicates.
7. An expired/stale lock follows the recovery procedure and does not permit the previous owner to continue writing.
8. A retry after completed cleanup succeeds with the same key.
9. A deleted Material is not silently recreated by replaying a completed key; the replay response reports the stored result and missing target clearly.

## 21.3 WordPress and framework integration tests

Run against a real test WordPress installation with the actual `wordpress_framework` plugin and its `DBWorker`/`DBUtility` instances loaded.

Test:

- Schema creation/upgrades for `gi_new_material_config` and `gi_new_material_idempotency_keys`.
- Configuration and idempotency repositories using the shared database facades.
- Atomic unique-key claim under simultaneous requests; same key/same fingerprint replay; same key/different fingerprint conflict.
- Owner-token conditional updates, lease heartbeat, stale-owner recovery and finite expiry cleanup.
- Preservation of active and `cleanup_required` records by the cleanup job.
- Real `wp_insert_post()`/`wp_update_post()`, Gutenberg serialization, taxonomy assignment and Media Library attachment creation/deletion.
- REST permissions: ordinary logged-in users cannot read Materials; appropriately capable editors can use Gutenberg CRUD; importer endpoints require administrator capability and nonce.
- Trusted `MaterialContentProvider` integration with `bp_contracts`, including authorized and unauthorized account access decisions.
- Compensating rollback after failures at each persistence stage; `cleanup_required` is retained when rollback is incomplete.

The test suite must exercise the actual facade behavior rather than replacing every database operation with mocks. Narrow mocks remain appropriate for isolated unit tests.

## 21.4 JavaScript unit tests

Test:

- File intake validation and size limit.
- Queue independence, cancellation and concurrency.
- Page text-layer plausibility checks.
- Scribe adapter output normalization.
- Reading-order/layout recognizers.
- Heading, paragraph, list, table, code and caption recognition.
- IR assembly and resource references.
- Client conservation check.
- Chapter slicing.
- Report checkpoint, expiry and clear-on-success rules.
- Retry reuses the same import key and payload while the tab remains open.

## 21.5 PDF corpus tests

Maintain representative fixtures for:

- text-based PDFs;
- scanned PDFs;
- mixed text/scanned PDFs;
- English and Russian;
- multiple columns;
- tables of different complexity;
- embedded images and captions;
- code and formulas;
- broken/implausible text layers;
- large scanned documents.

For each fixture, keep expected extraction/IR assertions. Exact pixel-perfect layout reconstruction is not an acceptance target; content correctness, reading order, fallback visibility and no silent loss are.

## 21.6 Real editor and end-to-end tests

- Open generated Material content in the real Gutenberg editor and verify no invalid-block warnings.
- Verify all imported Materials are Draft.
- Verify placeholders prevent publication and can be removed/replaced before successful publishing.
- Verify multiple PDFs process independently.
- Verify chapter splitting and independent chapter retries.
- Verify final payload rejection is handled without partial persistent artifacts.
- Verify the personal-account reader in `bp_contracts` renders Material content using existing account styles.
- Verify authorized accounts can read a Material and unauthorized accounts cannot.
- Verify direct front-end Material routes and public end-user REST reads are denied, including for ordinary logged-in users.
- Verify appropriately privileged editors can use Gutenberg administration routes.
- Verify ordinary uploaded image URLs remain accessible, reflecting the accepted V1 exception.

# 22. Implementation Sequence

The work should be delivered in small, testable stages.

| Stage | Scope | Exit condition |
|---|---|---|
| 1. Plugin skeleton | Bootstrap, Composer autoload, build setup, activation/schema migration | Plugin activates cleanly on WordPress 7.1+ and PHP 8.3+ |
| 2. Material content model | CPT, taxonomies, Gutenberg REST configuration, server-side content provider, non-public front-end configuration | Editors can manage Materials; end-user reading is available only through authorized `bp_contracts` account flow |
| 3. Publishing guard | Recursive placeholder detection and publish prevention | Material with placeholder cannot be published via Gutenberg or other save paths |
| 4. Database and configuration | `gi_new_material_config`, `gi_new_material_idempotency_keys`, schema migrations and shared DB facade repositories | Both tables migrate correctly; repositories pass integration tests |
| 5. REST import endpoint | Route, permission checks, request DTO/validation and error envelope | Invalid requests are rejected; no side effects occur before validation |
| 6. PHP conversion pipeline | IR sanitizer, image ingestion, block builder, conservation checker | A hand-authored fixture IR creates a valid Draft Material |
| 7. Idempotency/rollback | Dedicated-table unique claim, request fingerprint, journal, heartbeat, recovery, finite retention cleanup | Retry/concurrency/fingerprint/expiry/failure tests pass |
| 8. Browser foundation | Admin page, file selection, queue, report storage and progress | Multiple local PDF jobs are isolated and visible |
| 9. Scribe integration | Local Scribe runtime, adapter, OCR/text extraction and workers | Representative PDFs produce normalized extraction data |
| 10. Recognition and IR | Layout/structure recognizers, fallbacks, conservation, chapter splitter | Corpus assertions pass at agreed V1 quality level |
| 11. Full importer integration | Commit request, result view, retries and report merging | End-to-end import produces editable Draft Materials |
| 12. Hardening | Payload limits, security, supported browser/hardware observations and operational checks | Acceptance criteria and deployment checks pass |

# 23. Constraints and Deferred Items

The following are deliberately outside the detailed V1 code design or remain implementation verification items:

- **Recognition quality:** Scribe.js is selected, but the representative corpus determines actual quality. If it falls short, replace/supplement the adapter without changing the IR.
- **AGPL obligations:** accepted dependency risk, not legal clearance.
- **Browser/hardware floor:** determine after running corpus tests on representative administrator devices.
- **Future React/Laravel connector details:** use the site's centralized authentication solution; specify the precise contract when that integration is implemented.
- **Advanced navigation/search/filter UI:** outside the current PRD scope.
- **Material picker in Testing System:** future improvement; V1 keeps the existing free-text reference, resolved only through the authorized `bp_contracts` account flow (not a public permalink).
- **Chunked commit upload:** not implemented in V1. The web-server/PHP request limits must support the final single-request payload for the allowed source PDF size.
- **Private image delivery:** not implemented in V1; public direct image URLs are an accepted risk.
- **Caching:** no Material-specific caching in V1.

None of these deferred items blocks implementation of the V1 plugin architecture described here.

# 24. Architectural Rules for Contributors

1. Do not move Material content into a custom table; use the `material` CPT and Gutenberg `post_content`.
2. Do not create a separate importer plugin or server-side PDF-processing service.
3. Do not upload or retain the original PDF.
4. Do not allow code outside `ScribeAdapter` to depend directly on Scribe.js structures.
5. Do not make the IR dependent on Scribe.js or Gutenberg.
6. Do not generate arbitrary HTML or proprietary Gutenberg blocks.
7. Do not store reports, full IR or binary resources in the database. Reports may be stored in `localStorage` as agreed, but the full IR and binary resources must never be stored there.
8. Do not create a full import-history table. The dedicated `gi_new_material_idempotency_keys` table is permitted and required for retry protection; it is not a history store.
9. Do not store idempotency records in `wp_options` or use post meta as the authoritative duplicate-commit mechanism.
10. Do not implement an idempotency claim as a read followed by a write. Use the table's unique scoped key and conditional owner-token updates through the shared DB facades (or a narrowly isolated prepared SQL operation if the facades cannot express it).
11. Apply a finite retention period and scheduled cleanup to completed/retryable idempotency rows. Never expire active or `cleanup_required` rows before safe recovery.
12. Do not claim that database and filesystem operations are a single ACID transaction; implement and test compensating rollback.
13. Do not publish a Material containing a `material-placeholder` block.
14. Do not implement Material-specific caching in V1.
15. Do not add Material read-progress tracking; that belongs to the Testing System if ever required.
16. Do not make `bp_materials_for_dealers` depend on `bp_contracts`, Ratchet, Laravel or Reverb.
17. Keep end-user Material access inside `bp_contracts`; there must be no public front-end permalink, archive, theme reader template or general end-user REST read route. Do not duplicate account authorization logic in `bp_materials_for_dealers`.
18. Use `DBWorker` and `DBUtility` from `wordpress_framework` for plugin-owned custom-table operations. Isolate and justify any unavoidable direct `$wpdb` usage.
19. Use the plugin's JS assets for standalone Scribe.js; use the existing site-root vendor/dependency location only when npm/build/multiple runtime files are actually required.
20. Keep Material access enforcement on the server. Front-end hiding is not a security control.

# 25. Reference Material

## Project documents

- [Materials Plugin — PRD (updated 2026-12-03)](Materials%20Plugin%20%E2%80%94%20PRD%20%28updated%202026-12-03%29.md)
- [Materials Plugin — Architecture (updated 2026-12-03)](Materials%20Plugin%20%E2%80%94%20Architecture%20%28updated%202026-12-03%29.md)
- [Materials Plugin — Implementation Plan v1.2](Materials_Plugin_Implementation_Plan_2026-12-03_v1.2.md)
- [Testing System — Project Documentation](../../bp_knowledge_tests/spec/Testing%20System%20%E2%80%94%20Project%20Documentation.md), especially §§2.9, 21, 22, 24 and 25

## WordPress developer references

- [`register_post_type()`](https://developer.wordpress.org/reference/functions/register_post_type/) — CPT registration and REST configuration.
- [`register_taxonomy()`](https://developer.wordpress.org/reference/functions/register_taxonomy/) — taxonomy registration and REST support.
- [`serialize_blocks()`](https://developer.wordpress.org/reference/functions/serialize_blocks/) — serialize a Gutenberg block structure.
- [`parse_blocks()`](https://developer.wordpress.org/reference/functions/parse_blocks/) — parse block markup for validation and placeholder inspection.
- [`wp_upload_bits()`](https://developer.wordpress.org/reference/functions/wp_upload_bits/) — write generated image bytes to uploads.
- [`wp_generate_attachment_metadata()`](https://developer.wordpress.org/reference/functions/wp_generate_attachment_metadata/) — generate attachment metadata and image sizes.
- [`dbDelta()`](https://developer.wordpress.org/reference/functions/dbdelta/) — WordPress helper for creating and updating plugin database tables during schema migrations.
- [`rest_pre_dispatch`](https://developer.wordpress.org/reference/hooks/rest_pre_dispatch/) — route-aware REST request interception where needed for the authenticated Material read boundary.
- [`rest_pre_insert_{$this->post_type}`](https://developer.wordpress.org/reference/hooks/rest_pre_insert_this-post_type/) — validate Material data before a REST-based post insert/update, including publishing validation.
- [`wp_insert_post_data`](https://developer.wordpress.org/reference/hooks/wp_insert_post_data/) — last-stage post-data filtering for non-REST save paths.
