# Materials Plugin — Architecture

**Status:** Updated after architectural decisions made on 2026-11-24 and 2026-12-03. Remaining deferred items are listed in §14. **Product:** WordPress Materials Plugin (`material` content type, integrated PDF-to-Gutenberg Importer) **Based on:** [Materials Plugin PRD (updated 2026-12-03)](Materials%20Plugin%20%E2%80%94%20PRD%20%28updated%202026-12-03%29.md) **Related:** [Testing System](../../bp_knowledge_tests/spec/Testing%20System%20%E2%80%94%20Project%20Documentation.md) (`bp_knowledge_tests`, `bp_contracts`) **Execution:** [Implementation Plan v1.2](Materials_Plugin_Implementation_Plan_2026-12-03_v1.2.md) **Code:** [Code Architecture](Materials%20Plugin%20%E2%80%94%20Code%20Architecture%20%28updated%202026-12-03%29.md)

---

# 1. Purpose and Scope

This document describes how the Materials Plugin is built: its components, data model, the PDF import pipeline, the integration points and the boundaries with neighbouring systems.

The PRD remains the source of truth for *what* the plugin must do. This document answers *how*. PRD requirements are referenced by section number and are not restated.

Out of scope: detailed reader UI design, taxonomy presentation, search/filter UI and algorithm-level recognition heuristics. The V1 authorization boundary is decided: end-user reading is owned by `bp_contracts`; the Materials Plugin does not introduce a separate account policy.

# 2. Conventions

As in the Testing System documentation, requirements and decisions are kept distinct. Every architectural decision carries one label:

| Label | Meaning |
| --- | --- |
| **PRD** | Mandated by PRD v2.0 |
| **Proposed** | Recommended in this document; needs confirmation |
| **Open** | Not decided yet; listed in section 14 |
| **Agreed** | Decided by the product owner; recorded in the PRD or this decision log |
| **Deferred** | Deliberately postponed; does not block the V1 code architecture |

Plugin directory and slug: `bp_materials_for_dealers` (**Agreed**, 2026-12-08). The directory `bp_materials` is the existing kitchen accessories plugin and is not this product. Table names `gi_new_material_*` follow `gi_new_test_*` and remain **Proposed**.

# 3. Architectural Drivers

| Driver | Source | Architectural consequence |
| --- | --- | --- |
| PDF processing runs in the administrator’s browser | PRD §6.4 | Extraction, OCR and structure recognition are JavaScript. The server never has to receive the PDF. |
| Output is native, editable Gutenberg content | PRD §4.1, §6.3 | Standard block markup in `post_content`. No proprietary format. |
| PHP owns block generation, validation and saving | PRD §6.2 | The browser-to-server contract is a structured intermediate format, not HTML. |
| Original PDFs are never retained | PRD §2.3, §7.3 | The original PDF never leaves the browser; the server receives only the completed IR and extracted resources when the commit request starts. |
| No silent content loss | PRD §3.5, §7.4 | Conservation check, fallback representation and a report entry for every unrecognized element. |
| Documents are processed independently | PRD §2.3, §5.3 | One job per PDF, no shared state, failure isolation. |
| One plugin, one content type | PRD §1.1 | The importer is a module inside the plugin and produces ordinary `material` posts. |
| Future WordPress (headless) + Laravel + React platform | Testing System §24 | Materials remains CMS content in WordPress. Any future end-user/API consumption must use an authenticated, authorization-aware integration boundary; the current Gutenberg REST interface is not a public reader API. |
| Testing will later link to permanent materials | Testing System §2.9 | A small, one-way, read-only integration surface. |
| End-user access is available only through `bp_contracts` | Product decision, 2026-12-03 | `bp_contracts` owns the personal-account Material reader and applies the existing centralized authorization checks. Direct front-end routes and general end-user REST reads must not bypass this boundary. Imported image URLs remain the accepted exception (section 9.3). |
| Custom-table access uses shared framework facades | Product decision, 2026-12-03 | Plugin-owned database reads/writes use the existing `DBWorker` and `DBUtility` instances supplied by `wordpress_framework`; any unavoidable low-level access is isolated and justified. |
| Import commit retries must be idempotent | Product decision, 2026-12-03 | A dedicated plugin-owned idempotency table uses a unique key and expiring records; WordPress options are not used for idempotency storage. |

# 4. System Context

```text
┌──────────────────────────── WordPress ─────────────────────────────┐
│                                                                    │
│  bp_contracts                                                      │
│  ├── Personal-account Material reader and modal                   │
│  ├── Reuses existing account layout/styles                        │
│  └── Runs existing centralized access checks before content read  │
│                         │ trusted server-side call                 │
│                         ▼                                          │
│  bp_materials_for_dealers                                          │
│  ├── Material CPT, taxonomies and Gutenberg administration        │
│  ├── Server-side MaterialContentProvider                           │
│  ├── Browser-side PDF importer and PHP commit pipeline             │
│  ├── `gi_new_material_config`                                      │
│  └── `gi_new_material_idempotency_keys`                             │
│                                                                    │
│  wordpress_framework                                               │
│  └── Existing DBWorker and DBUtility database facades              │
│                                                                    │
│  bp_knowledge_tests                                                │
│  └── Stores a Material reference; no direct table access           │
└────────────────────────────────────────────────────────────────────┘
```

**Dependency rule (Agreed, 2026-12-03):** `bp_contracts` may call the server-side Material content interface exposed by `bp_materials_for_dealers`, but `bp_materials_for_dealers` must not depend on `bp_contracts`, its modal, styles or authorization implementation. `bp_contracts` performs the existing centralized account authorization check before requesting a Material. The end-user reader has no public permalink, theme template or independent public read endpoint. `bp_knowledge_tests` does not read Materials tables or post metadata directly; any future Material link/picker must resolve through the authorized personal-account flow.


# 5. Layered Architecture

The same separation the Testing System uses (Testing System §25), with the account reader owned by `bp_contracts`:

```text
Personal-account UI / modal (`bp_contracts`)
        ↓ existing account authorization
Trusted server-side content call
        ↓
`bp_materials_for_dealers` MaterialContentProvider / admin REST controllers
        ↓
Domain services: Material content · Import commit · IR validation · BlockBuilder
        ↓
Repositories / persistence adapters
        ↓
`wordpress_framework` DBWorker + DBUtility for plugin-owned custom tables
WordPress APIs for posts / postmeta / taxonomies / attachments
```

Rules:

1. The account UI never accesses WordPress storage directly.
2. `bp_contracts` owns end-user authorization and the account reading experience; `bp_materials_for_dealers` owns Material content and the server-side content-provider interface.
3. `bp_materials_for_dealers` does not call `bp_contracts` or duplicate its account authorization logic.
4. Custom-table access goes through the existing `DBWorker` and `DBUtility` facades via focused repositories. WordPress content entities continue to use WordPress APIs.
5. The browser importer talks to the server only through its authenticated administrator REST commit endpoint.


# 6. Domain and Data Model

## 6.1 Material (PRD §1.2)

A Material is a WordPress post of type `material`.

- Registered with `show_in_rest => true`, which the block editor requires.
- Supports title, editor, revisions and excerpt.
- Content is serialized Gutenberg block markup in `post_content`.
- Status is Draft or Published. Imported Materials are always created as Draft (PRD §4.2). Published does not mean public: end users can read a Published Material only through the authorized `bp_contracts` account flow (section 9).
- Private meta `_material_import_key` may retain a non-authoritative diagnostic hash/reference for troubleshooting. The authoritative duplicate-commit protection is the dedicated idempotency table described in §§6.3 and 7.4; post meta must not be used as the concurrency lock. No original PDF page references are stored on the Material (PRD §7.3).

## 6.2 Organization

| Taxonomy | Type | Notes |
| --- | --- | --- |
| `material_category` | Hierarchical | Registered with `show_in_rest` |
| `material_tag` | Flat | Registered with `show_in_rest` |

**Agreed (2026-11-24):** hierarchical `material_category` categories are sufficient for grouping in V1. No separate grouping entity or taxonomy is required.

## 6.3 Import results and idempotency (no import-history table)

V1 has no import-history, import-job or conversion-report table. Import progress, client statuses and detailed reports remain in browser `localStorage` under the agreed lifecycle. A dedicated plugin-owned table, physically named `$wpdb->prefix . 'gi_new_material_idempotency_keys'`, stores only the operational state required to make commit retries safe. Its logical purpose is the `idempotency_keys` store, not an import history.

The table stores a scoped hash of the client idempotency key, a canonical request fingerprint, processing state, owner/lease data, a compact rollback artifact journal and resulting Material ID/status. It does not store the PDF, full IR, binary images or conversion report. Completed and safely retryable records receive a finite expiry; a scheduled cleanup removes eligible expired records. Processing records are recovered by lease/owner rules, and `cleanup_required` records are not deleted until rollback is complete. `gi_new_material_config` remains configuration-only.


## 6.4 Configuration (Proposed)

One central key/value table, `gi_new_material_config` (`id`, `name`, `value`), mirroring `gi_new_test_config`. It stores configuration only: enabled OCR languages, low-confidence threshold, queue concurrency, browser report expiry and the finite idempotency-record retention period. It must not store idempotency records, per-request results or import reports.

# 7. PDF Importer Architecture

## 7.1 Responsibility split

| Runs in the browser (JavaScript) | Runs on the server (PHP) |
| --- | --- |
| File intake and import queue | Authorization and idempotent commit |
| Page analysis: text layer or OCR | IR validation and sanitization |
| Text extraction and OCR (Scribe.js) | Gutenberg block generation |
| Structure recognition | Material creation (Draft) |
| Image extraction and fallback rendering | Image ingestion into the standard uploads |
| Intermediate representation (IR) building and chapter splitting | Report building at commit (returned to the browser, not stored) |
| Progress UI, status and report storage (`localStorage`), chapter review UI | All-or-nothing commit with rollback on error; validation findings returned to the browser but not persisted |

**Key decision (Agreed):** the original PDF is read from the local `File` object and is **never uploaded**. This satisfies PRD §2.3 and §7.3 by construction: nothing exists on the server that must be deleted, including after failures.

Consequences to accept:

- “Process again” (PRD §5.3) means the administrator re-selects the file.
- The PDF object, processing state and unfinished IR are held in browser memory. Closing the tab mid-processing discards that in-memory work; the last saved text/counter report checkpoint may remain in `localStorage` until its configured expiry (section 7.8). Processing cannot resume from the checkpoint: the administrator must select the PDF again. The server has no source PDF to recover.

## 7.2 Client pipeline

```text
PDF (local File)
   ↓
1. Page analysis       per page: usable text layer, or OCR needed?
   ↓
2. Extraction          direct text, or OCR (English / Russian)  — Scribe.js adapter
   ↓
3. Structure recognition
                       columns and reading order, headings, paragraphs, lists,
                       tables, code, captions, formulas, images
   ↓
4. IR assembly         versioned JSON document tree + report data
   ↓
(optional) chapter review: choose how the document is split
   ↓
commit to server (one request per Material)
```

Design points:

- **Scribe.js is the selected V1 engine** (Agreed 2026-11-24) and sits behind an adapter interface so it can be replaced if a required capability proves insufficient. It provides PDF text extraction and OCR, word-level confidence and bounding boxes, font/style metadata, layout regions and table-detection/extraction helpers. It also supports English and Russian Tesseract language packs and worker-based processing.
- **Structure recognition remains our own layer.** Scribe.js supplies OCR/text and layout evidence; our recognizers decide which content becomes headings, paragraphs, lists, tables, code, captions or formulas. Table detection does not guarantee correct reconstruction. Embedded image extraction and page-region rendering must be verified during implementation; if Scribe.js does not cover a required case, add or replace the relevant adapter without changing the IR contract.
- **Licensing risk accepted for V1 planning:** the current `scribe.js-ocr` package is published under AGPL-3.0. This is not a legal clearance. Record the dependency and license, and revisit the obligations before wider distribution or a change in deployment model.
- **Text-layer validation.** A page can have selectable text that is garbage, for example broken Cyrillic encoding. Stage 1 checks the plausibility of the text layer (share of valid letters versus replacement or private-use characters) and routes implausible pages to OCR. Thresholds are tuned on the test corpus.
- **Heavy work runs in Web Workers.** The page UI only receives progress events. Scribe.js supports a worker pool; the importer controls concurrency conservatively and processes one PDF at a time per worker/document instance.
- **Scribe.js binaries and language data are served from the plugin directory**, not a CDN. Configure Scribe.js to load the English and Russian trained-data files from the local plugin assets. The web server must serve `.wasm` with the correct MIME type.

## 7.3 Intermediate Representation (IR)

The IR is the only contract between browser and server. It is independent of Scribe.js and of Gutenberg, and it carries a `schemaVersion`.

```json
{
  "schemaVersion": 1,
  "title": { "value": "Kitchen Installation Guide", "source": "metadata" },
  "resources": [
    { "id": "r1", "kind": "image", "mime": "image/webp", "data": "<base64>", "alt": "" }
  ],
  "nodes": [
    { "type": "heading", "level": 1, "inlines": [{ "text": "Installation" }],
      "meta": { "page": 1, "method": "text", "confidence": 1.0 } },
    { "type": "paragraph", "inlines": [
        { "text": "See " },
        { "text": "the manual", "link": "https://example.com" }
    ], "meta": { "page": 2, "method": "ocr", "confidence": 0.81 } },
    { "type": "image", "resource": "r1", "caption": [{ "text": "Figure 1" }] },
    { "type": "table", "header": [], "rows": [], "fallbackResource": null },
    { "type": "code", "text": "if ($a) {\n    run();\n}" },
    { "type": "formula", "fallbackResource": "r2" },
    { "type": "placeholder", "elementType": "table" }
  ]
}
```

Node types map one-to-one to the PRD §4.1 block table: heading (H1 to H3), paragraph, ordered and unordered list, table, image with caption, code, formula and placeholder (section 7.9).

The `meta` block (page, method, confidence, fallback flag) exists **for diagnostics and the report only**. It is discarded when blocks are built, so page references never reach the Material (PRD §5.2, §7.3).

Inline formatting is limited to an allow-list: emphasis, strong, link, code, sub and sup.

## 7.4 Server side: from IR to a draft Material

1. **Validate** the IR against the schema for the declared `schemaVersion`. Reject malformed payloads.
2. **Sanitize** text and inline markup with an allow-list (`wp_kses`-style). The payload comes from the browser, so it is untrusted.
3. **Save the images** with the standard WordPress media functions into the normal uploads folder. Each image gets an attachment ID.
4. **Build blocks.** `BlockBuilder` maps IR nodes to block arrays (image nodes use the saved attachments) and serializes them with core WordPress block serialization (`serialize_blocks()`), so the stored format is standard block markup (PRD §6.3).
5. **Create the Material.** Create the `material` post as Draft with the generated markup, then return the finished report and status.

**One request, all or nothing (Agreed).** The browser sends the finished result in one commit request: the IR, diagnostics, images (base64 inside JSON) and a unique import key. The server checks the capability and nonce before processing the payload.

**Idempotency uses a dedicated table (Agreed, 2026-12-03):** the import key is hashed with SHA-256 and stored with an operation scope and a canonical request fingerprint in `gi_new_material_idempotency_keys`. A unique composite index on `(operation_scope, key_hash)` provides the atomic claim boundary. The first request inserts a `processing` record with an owner token, lease expiry and empty artifact journal. A duplicate with the same key and same request fingerprint either receives the completed result, receives an in-progress conflict, or follows the defined stale-owner recovery path. Reusing the same key with a different request fingerprint is rejected with a conflict; a key must never silently identify two different payloads.

The repository uses the existing `DBWorker` and `DBUtility` facades. The facade API must be inspected to confirm it can perform an atomic insert protected by the unique index and conditional updates. If it cannot express the required operation, only that narrow statement may use a prepared low-level `$wpdb` operation inside the repository/adapter, with a documented reason. Do not use `wp_options` or `add_option()` for idempotency. Heartbeats and owner-token checks prevent a stale request from continuing after ownership changes. Completed results contain only Material identifiers/status, not reports or content payloads. A finite configurable retention policy and cleanup task remove expired completed/retryable records; active processing and `cleanup_required` rows are retained until safely resolved. The idempotency table is separate from the configuration table and is not an import-history store.


The server validates and sanitizes the IR, saves images, builds blocks and creates Draft Materials. If any step fails, it removes the posts and attachments created by that request and releases or marks the idempotency record so a retry can proceed safely. On success, it marks the key completed and retains the Material IDs. The exact stale-lock recovery and database/filesystem rollback mechanics are implementation details for the Code Architecture, and must be covered by concurrency and failure tests.

If the commit request fails, the import is shown as Failed with the server’s message, and the browser keeps the result in memory so the administrator can retry without reprocessing while the tab stays open.

**Risk and mitigation:** if generated markup differs from what a block’s `save()` produces, the editor reports “block validation failed”. `BlockBuilder` is therefore covered by tests that load generated content in the real editor and assert zero invalid blocks (section 12).

Math: core WordPress offers no formula block that is dependable across versions. V1 therefore uses the visual fallback (image) for formulas, which matches PRD §7.2. An editable representation can be added later behind the same IR node type.

## 7.5 Import lifecycle and statuses

```text
Queued ──▶ Processing ──┬──▶ Completed
                        ├──▶ Needs Review
                        └──▶ Failed
```

- **Queued:** the PDF waits in the browser queue.
- **Processing:** the browser worker is processing the PDF.
- **Needs Review** versus **Completed:** computed from client diagnostics plus server validation findings at commit and returned to the browser. Any warning, uncertain element, fallback or conservation mismatch yields Needs Review.
- **Failed:** the client records the failure and a diagnostic report. A job interrupted by a closed tab or a crash is shown as Failed from its last saved checkpoint (section 7.8). The server is not involved unless a commit request had started.
- Jobs are independent. One failing job has no effect on others (PRD §5.3). Queued/Processing/Needs Review/Completed/Failed are tracked in the browser; the server only sees a commit request and its idempotency record (section 6.3).
- PDFs in one upload run through a client-side queue. Concurrency is configurable. The default is conservative because OCR is CPU- and memory-heavy.

There is no manual move from Needs Review to Completed. The final status is fixed at commit. This closes Q6.

## 7.6 Images and fallbacks

Images and fallback renderings (complex tables, formulas, unrecognized regions) follow one path:

1. The browser extracts the image, or renders the page region to a bitmap.
2. The image goes into the IR as base64 inside the commit request (section 7.4). Nothing is uploaded earlier.
3. `ImageIngestor` validates type and size and saves the file with the standard WordPress media functions into the normal uploads folder (the **Media Library**), linked to the Material.
4. The IR resource ids resolve to those attachments when the blocks are built.

Only the **original PDF** is kept out of the Media Library (PRD §2.3). Extracted images and fallbacks are retained and attached to the generated Material. They are stored like any other WordPress upload (section 9.3).

Because the server only receives a finished result, there are no orphan uploads to clean up. The rollback in section 7.4 covers a failed commit.

## 7.7 Chapter splitting (PRD §4.3)

Splitting is an operation on the IR, not on the PDF.

1. Stages 1 to 4 always produce one IR for the whole document.
2. If splitting is selected, the UI shows the recognized chapters (top-level headings). The administrator picks the sections that become separate Materials.
3. The browser slices the IR at the chosen boundaries and sends one commit request per Material, each with its own import key. Each request is all-or-nothing, so one failed chapter does not roll back the others and can be retried alone. The browser merges the results into one report and status (the worst status wins).
4. All resulting Materials use the same `material` type.

Default stays one PDF = one Material. Cross-references between chapters are not preserved in V1.

## 7.8 Conversion report (PRD §5.2)

The client collects diagnostics during processing. At commit the server validates the content, adds its own findings (conservation check, block-generation warnings) and returns the finished report with the import status. **The server does not store the report.** The browser keeps it in `localStorage` during processing, shows it when the commit finishes, and clears it as soon as the commit succeeds.

```text
summary        result, pages processed, OCR pages, element counts,
               errors, warnings, fallbacks
issues[]       severity, code, description, page (diagnostic only),
               locator (Material id + block index + short text excerpt)
failure        what failed, where, what may be missing, can_reprocess
```

- Low-confidence OCR results (PRD §3.2) are issues with a confidence value and are surfaced in the conversion report. **Agreed (2026-11-24):** no special highlighting or annotation inside Gutenberg is required for V1.
- The locator lets an administrator find the affected spot in the editor. A block index plus a text excerpt stays useful even if blocks are edited later.
- The report is saved **before** the commit request is sent, so the report survives a failed commit.

**Local storage rules (Agreed 2026-11-24):**

- **Checkpoints.** The browser saves the report after every page, so a crash or a closed tab still leaves a partial report, shown as Failed.
- **Clear on commit.** When the commit succeeds, the browser deletes everything it stored for the import. The result screen keeps showing the report from memory until the administrator leaves it. If the commit fails, the stored data stays, so the import can be retried or dismissed.
- **Safety expiry.** Entries of interrupted or failed imports that nobody dismissed are removed after a configurable number of days.
- **Scope.** A report belongs to one browser profile on one device. Other administrators do not see it, and clearing site data deletes it.
- **Content.** Reports hold text and counters only, with short excerpts. Images are never kept in browser storage.
- **Accepted risk.** Once the result screen is closed, the report is gone. The Draft Materials remain and placeholder blocks mark unconverted spots (section 7.9), but the list of low-confidence text is gone. The PDF is not kept, so the report cannot be rebuilt.

## 7.9 No silent content loss (PRD §3.5, §7.4)

Three mechanisms enforce it:

1. **Fallback rule.** Every unrecognized element becomes the closest suitable node or an image fallback, plus a report issue. When neither is possible, it becomes a placeholder block at the same position (see below). There is no “drop” path in the recognition code.
2. **Content conservation check.** Before commit, the client compares normalized text extracted in stage 2 with the text contained in the IR. The server repeats the comparison between the IR and the generated blocks. A mismatch beyond tolerance adds a “possible content loss” warning and forces Needs Review.
3. **No false success.** Anything short of a clean conversion is reported as Needs Review, never Completed. Whether a Draft is created depends only on whether a usable result exists (see the table below).

**Placeholder blocks (Agreed).** An element that cannot be converted and has no image fallback is replaced, at the same position, by a placeholder block. It is a standard Gutenberg paragraph with the CSS class `material-placeholder`, reading “Unconverted \[element type\]: compare this spot with the source document.” It carries no page reference (PRD §7.3). The report is cleared after the commit, so the placeholder is the lasting marker of the problem. Low-confidence text is not replaced: it stays as ordinary blocks and is listed in the report.

**What gets committed.** Warnings, uncertain elements and fallbacks do not stop the commit. Placeholders are committed as explicit markers, but a Material containing a placeholder cannot be published (see below). Only a missing or rejected result stops the commit.

| Situation | Data sent to the server | Status |
| --- | --- | --- |
| Clean conversion, no issues | Yes | Completed |
| Warnings or low-confidence text | Yes | Needs Review |
| Fallback used (an image instead of a table or formula) | Yes | Needs Review |
| Element-level error: an element could not be converted, so a placeholder block was inserted | Yes | Needs Review |
| Whole-document failure: the PDF is unreadable or processing runs out of memory | No, because there is no usable result | Failed |
| The server rejects the commit: permissions, size or invalid data | Nothing is saved; the browser keeps the result so the administrator can retry | Failed |

## 7.10 Large documents (PRD §7.4, item 8)

- Pages are processed one at a time and streamed through the pipeline. Intermediate bitmaps are released immediately.
- The administrator can cancel an import and sees progress throughout.
- The maximum original PDF size equals the site-configured WordPress upload-size limit returned by `wp_max_upload_size()`. A larger PDF is rejected at intake with a clear message. This is the V1 intake rule, even though the PDF itself never reaches the server.
- A page that cannot be processed becomes an image fallback, or a placeholder block if that fails too, with a report entry. The rest of the document continues.
- The finished IR and base64 images may produce a commit request larger than the original PDF. The deployment must configure the web-server request-body limit and PHP `post_max_size`/`memory_limit` to accept the expected payloads for allowed PDFs. The importer does not introduce chunked uploads in V1. If the commit payload is rejected or exceeds the configured server limit, the import fails without partial persistence and the browser retains the report/result for retry or re-selection. The source-PDF size limit is therefore an intake limit, not a mathematical guarantee that the generated request will be the same size.

# 8. REST API

Namespace: `bp-materials/v1` (Proposed). Nonce-authenticated, with `permission_callback` on every route.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/imports` | Commit a finished import: IR, diagnostics, images and import key. Creates Draft Material(s) in one all-or-nothing request; returns the finished report and status. |
| GET | `/materials`, `/materials/{id}` | Native CPT REST controller for authorized WordPress editors/administrators only; not an end-user reading API. |

The `bp-materials/v1/materials` route is the WordPress administration/editor interface, not the personal-account reading endpoint. GET/list/item access must be restricted to users with the appropriate Material editing/management capabilities; authenticated status or the generic `read` capability alone is not sufficient. The account reader obtains content through the trusted server-side `MaterialContentProvider` interface after `bp_contracts` has completed its existing centralized authorization check. No public `wp/v2/material` route, public permalink, archive or general end-user REST read path may expose Material content. **Project minimums (Agreed 2026-11-24): WordPress 7.1 and PHP 8.3 or later.** PHP 8.4 or later is preferred for new deployments.

# 9. Security and Permissions

- **Administration:** the standard WordPress capabilities govern Material editing and publishing. The importer requires `manage_options`, so only administrators can use it (PRD §2.3). Gutenberg REST reads/writes are restricted to users with appropriate editing/management capabilities.
- **End-user reading:** `bp_contracts` owns the personal-account reader and applies the existing centralized account authorization checks. `bp_materials_for_dealers` exposes content to that trusted server-side integration, not through a public end-user route.
- **Commit authorization:** the commit route requires administrator rights and a valid nonce. There are no job ids to guess or reuse.
- **Input hardening:** schema validation, allow-list sanitization, payload size limits, image MIME and extension verification (`wp_check_filetype_and_ext`). SVG uploads are not accepted.
- **No server-side PDF handling:** a whole class of risk (malicious PDFs on the server) does not exist by design.
- **Access to published Materials:** end-user access is available only inside the personal account in `bp_contracts`. The account handler checks authorization on the server for the current account/user and requested Material before calling the Materials content-provider interface. Merely being logged in is not sufficient.

## 9.1 Access rule

**Agreed (2026-12-03):** end users may read Materials only inside the existing personal account provided by `bp_contracts`. `bp_contracts` performs the existing centralized authorization check for the current user/account and requested Material before invoking the trusted server-side content-provider interface in `bp_materials_for_dealers`. Where the existing account workflow uses `checkUserAccess(...)`, reuse that flow rather than introducing a Materials-specific policy.

- **Published does not mean public.** Draft and Published describe editorial state; publication does not create an end-user public route.
- **No direct reader route.** No public/front-end Material permalink, archive, taxonomy archive, search result or general end-user REST endpoint is provided.
- **Gutenberg administration is separate.** WordPress REST access needed by Gutenberg is restricted to users with appropriate Material editing/management capabilities. The generic `read` capability alone does not grant Material reading through a public endpoint.
- **Trusted integration boundary.** `bp_materials_for_dealers` exposes a server-side content-provider interface. It does not call `bp_contracts`, depend on its classes or reimplement its account authorization. The account-facing controller remains in `bp_contracts`.
- **Images remain an accepted exception.** Imported image files remain in the ordinary uploads folder; direct image URLs are not protected (section 9.3).

## 9.2 Enforcement points

| Surface | Mechanism |
| --- | --- |
| Personal-account reader | `bp_contracts` server-side handler performs the existing account authorization check on every content request, then calls the trusted `bp_materials_for_dealers` content provider |
| Material content provider | Server-side interface only; no public HTTP route is registered for end-user reading |
| Gutenberg REST | Require the appropriate Material editing/management capability for collection, item, taxonomy and write operations; do not treat login alone as authorization |
| Front-end permalinks and archives | Disabled for end-user reading (`publicly_queryable`/archive/query behavior configured accordingly); no dedicated theme template |
| Search, feeds, sitemaps and oEmbed | Exclude Material titles/content from public discovery |
| Caching | No Material-specific cache in V1; account responses must be private and non-cacheable by shared caches |
| Images and files | Standard uploads folder; direct image URLs remain unprotected (section 9.3) |


## 9.3 Images and files

Material images are stored in the standard WordPress uploads folder, like any other image. WordPress serves these files directly, without running PHP, so anyone who knows an image URL can open it without logging in. The account-reader content and editor REST data stay behind their respective authorization boundaries; the image files do not. **Agreed (2026-11-24): this exposure is accepted for V1; keep the existing standard-upload approach.**

- **Optional mitigation (Proposed):** give imported images random file names, so their URLs cannot be guessed.

# 10. Integration with Testing System and Personal Account

## 10.1 Testing System

The Testing System stores a question’s `reference` as free text, shown as a link when the value is a URL (Testing System §21.1). It also states that a future plugin will provide permanent materials (§2.9).

- **V1:** no direct Materials table or post-meta access is introduced in the Testing System. Its existing `reference` field remains free text; it must not be treated as a public Material permalink. A reference should resolve through the account-facing `bp_contracts` flow.
- **Later:** a Material picker may be added to the Testing System editor. It should store a Material ID and open the Material through an authorized `bp_contracts` account route, not a public permalink or end-user Materials REST route.
- **Boundary:** “has the user reviewed this?” stays in the Testing System (**Подсказки** and **Examined**). The Materials Plugin does not track user progress (PRD §7.3).

## 10.2 Personal account (`bp_contracts`)

**Agreed (2026-12-03):** the Material reader is implemented inside `bp_contracts`, within the existing personal-account interface and modal. It reuses the personal-account layout, styles and existing navigation patterns; no active-theme template or separate Material front-end page is required. Before the reader returns content, the `bp_contracts` server-side handler runs the existing centralized access check for the current account/user and requested Material. It then obtains the Material through the supported server-side content-provider interface in `bp_materials_for_dealers`. The Materials Plugin must not call into `bp_contracts`, depend on its modal JavaScript or duplicate its authorization logic. Gutenberg administration remains separate and is available only to users with appropriate editing capabilities. There is no end-user direct Material permalink or public read route.

# 11. Future Platform Compatibility

Target platform: WordPress as headless CMS and administration, Laravel for business logic, PostgreSQL, Laravel Reverb, React frontend (Testing System §24).

- Materials is **content**, so it fits the CMS role and stays in WordPress. The Testing System is business logic and is the part expected to move.
- A future React/Laravel frontend may consume Materials through a protected integration endpoint (rendered content or parsed blocks). Stored block markup is already the portable format. **Agreed direction:** the future integration uses the site's existing centralized authentication solution and must apply its authorization rules before returning Material content. Materials will not introduce a separate authentication mechanism. The current Gutenberg REST route remains an editor/admin interface, not a public reader API; the future connector contract is deferred until that integration is implemented.
- The importer stays a WordPress admin tool. The IR is the portable seam: if block building ever moves out of PHP, only BlockBuilder is replaced.
- The importer has no dependency on Ratchet or Reverb. It uses one plain REST request.

# 12. Code Organization and Testing

**Preliminary.** This section is a first outline. Code organization and testing will be described in detail in a separate document.

## 12.1 Layout (Proposed)

```text
bp_materials_for_dealers/
├── bp-materials.php            bootstrap
├── src/                        PHP, PSR-4 autoloaded
│   ├── PostType/ · Taxonomy/
│   ├── Domain/                 MaterialService
│   ├── Importer/               ImportService, IrValidator, BlockBuilder,
│   │                           ImageIngestor, ReportService
│   ├── Rest/                   thin controllers
│   └── Admin/                  menu, importer page
├── assets/importer/            JS source (built with @wordpress/scripts)
│   ├── intake/ · queue/
│   ├── engine/                 scribe-adapter, analysis (layout, lists,
│   │                           tables, code, formulas), ir, report
│   └── ui/                     importer screen (@wordpress/components)
├── assets/vendor/scribe/       WASM and en/ru language data
└── tests/                      PHPUnit, JS unit, end-to-end, corpus
```

## 12.2 Testing strategy

| Level | What is verified |
| --- | --- |
| **Corpus** | Representative PDFs: text-based, scanned, mixed, multi-column, tables, code, English and Russian. Expected IR snapshots per file. |
| **JS unit** | Each recognizer (headings, lists, tables, code), IR assembly and the conservation check, against fixtures. |
| **PHP unit** | IR validation, sanitization, BlockBuilder output, conservation check, status decisions. |
| **Integration** | Real WordPress runtime and database: `DBWorker`/`DBUtility` repositories, schema migrations, CPT/REST permissions, Media Library, account-reader/content-provider boundary and idempotency storage/cleanup/rollback. |
| **Editor validity** | Generated content opens in the real block editor with zero invalid blocks. |
| **Publishing guard** | A Material containing a `material-placeholder` block cannot transition to Published. |
| **End-to-end** | Multi-PDF selection, independent failure, chapter splitting, concurrent duplicate commit, idempotent retry, payload-limit rejection and rollback of a commit. |
| **Acceptance** | The PRD §7.5 criteria, checked against the corpus. |

# 13. Architectural Decision Log

| ID | Decision | Status |  |
| --- | --- | --- | --- |
| AD-01 | One modular plugin `bp_materials_for_dealers`; importer is a module, not a separate plugin. The existing kitchen plugin keeps the directory `bp_materials` | Agreed (2026-12-08) |  |
| AD-02 | Layered architecture with thin REST controllers | Agreed |  |
| AD-03 | A Material is a WordPress post of its own type, `material`. Its content is stored as ordinary Gutenberg blocks, so it is edited in the normal editor | Agreed |  |
| AD-04 | Categories and tags as REST-enabled taxonomies | Agreed |  |
| AD-05 | PDF processing fully in the browser; PDFs are never uploaded | Agreed (implements PRD §6.4) |  |
| AD-06 | Scribe.js is used through a thin wrapper, so it can be replaced without rewriting the rest of the importer | Agreed |  |
| AD-07 | We write our own logic that decides which text is a heading, list, table or code. Scribe.js only supplies the raw text and its positions | Agreed |  |
| AD-08 | The browser sends the recognized document in a versioned intermediate format (IR). Only this format passes between browser and server | Agreed |  |
| AD-09 | The server builds the Gutenberg blocks from the IR with the standard WordPress functions | PRD §6.2 |  |
| AD-10 | Images travel inside the commit request and are saved in the standard WordPress uploads, attached to the Material | Agreed |  |
| AD-11 | No import-history table or server-side report persistence. Statuses/reports live in browser `localStorage`; a separate `idempotency_keys` table stores only retry/commit state, a rollback journal and result identifiers until expiry | Agreed (2026-12-03) |  |
| AD-12 | Before saving, the importer checks that all text extracted from the PDF appears in the result. If text is missing, the import is marked Needs Review, not Completed | Agreed |  |
| AD-13 | The `bp-materials/v1/materials` REST route serves Gutenberg administration for appropriately capable editors; end users read only through the authorized `bp_contracts` account reader and server-side content-provider interface | Agreed (2026-12-03) |  |
| AD-14 | End-user Material access is available only through `bp_contracts`, which applies the existing centralized account authorization checks; `bp_materials_for_dealers` prevents direct front-end and general end-user REST bypass | Agreed (2026-12-03) |  |
| AD-15 | One-way dependency: Testing and `bp_contracts` depend on Materials | Agreed |  |
| AD-16 | All plugin settings live in one small database table of name and value rows, the same way as in the Testing System | Agreed |  |
| AD-17 | End-user Material content is accessible only through the authorized `bp_contracts` account reader; Published does not mean public. Direct image URLs in ordinary uploads remain the accepted exception | Agreed (2026-12-03) |  |
| AD-19 | Materials are excluded from public discovery: search, sitemaps, feeds and oEmbed | Agreed |  |
| AD-33 | No Material-specific page, object or API caching is implemented in V1 because the expected user volume does not justify it. Material page and REST responses send `Cache-Control: private, no-store`; if shared caching is introduced globally later, Material responses must bypass it | Agreed (2026-11-24) |  |
| AD-20 | The browser sends the finished result in one request. The server uses a dedicated `idempotency_keys` table with a unique scoped key to prevent duplicate/concurrent creation. No import data is stored before the commit request | Agreed (2026-12-03) |  |
| AD-21 | Elements that cannot be converted are replaced by placeholder blocks | Agreed |  |
| AD-22 | The importer is limited to administrators. End-user reading is authorized by the existing `bp_contracts` account-access mechanism; Gutenberg editing uses WordPress editing capabilities | Agreed (2026-12-03) |  |
| AD-23 | The Material reader is part of `bp_contracts` and reuses the personal-account layout/styles; no dedicated theme template or direct end-user permalink is introduced | Agreed (2026-12-03) |  |
| AD-24 | Scribe.js is the selected V1 PDF extraction/OCR engine and is isolated behind an adapter; AGPL-3.0 is an acknowledged, not legally cleared, dependency risk | Agreed |  |
| AD-25 | Hierarchical Material categories provide grouping in V1; no separate grouping entity is introduced | Agreed |  |
| AD-26 | Low-confidence OCR is reported; no in-editor highlighting is required in V1 | Agreed |  |
| AD-27 | Minimum platform versions are WordPress 7.1 and PHP 8.3; PHP 8.4+ is preferred | Agreed |  |
| AD-28 | The browser keeps import statuses and conversion reports in localStorage; the server does not persist reports | Agreed |  |
| AD-29 | A Material containing a placeholder block cannot be published | Agreed |  |
| AD-30 | The maximum source PDF size is `wp_max_upload_size()`; the one-request commit payload must fit the configured web-server and PHP limits | Agreed |  |
| AD-31 | The future React/Laravel integration uses the existing centralized authentication solution; Materials adds no separate auth mechanism | Agreed |  |
| AD-32 | Direct URL access to imported images in the ordinary uploads folder is an accepted V1 risk | Agreed |  |
| AD-34 | Plugin-owned custom-table operations use the existing `DBWorker` and `DBUtility` instances supplied by `wordpress_framework`; direct `$wpdb` use is exceptional and isolated | Agreed (2026-12-03) |  |
| AD-35 | Scribe.js is stored as a standalone browser-ready JS asset inside the plugin when that is sufficient; if its package requires npm/dependency installation or multiple runtime files, use the site's root-level vendor/dependency location | Agreed (2026-12-03) |  |

# 14. Open Questions and Risks

The following items are closed, accepted or deliberately deferred after the decisions made on 2026-11-24 and 2026-12-03.

| # | Status | Decision / remaining work |
| --- | --- | --- |
| Q1 | **Closed for planning; technical risk remains** | Scribe.js is selected for V1. Its documented capabilities cover PDF text extraction, OCR, confidence, word coordinates/styles, layout information and table-related helpers. Exact accuracy on our PDFs, embedded-image extraction and page-region rendering remain implementation-test items. If a required capability proves insufficient, replace or supplement the adapter without changing the IR. |
| Q2 | **Accepted risk** | The current `scribe.js-ocr` package is AGPL-3.0. We proceed with it, but this is not legal clearance. Revisit license obligations before wider distribution or a change in deployment model. |
| Q3 | **Closed (2026-12-03)** | The reader is implemented inside `bp_contracts`, reuses existing personal-account styles and authorization checks, and is the only end-user reading path. No theme template, public Material permalink or general end-user read endpoint is introduced. |
| Q4 | **Closed** | Hierarchical categories are sufficient for grouping in V1. |
| Q5 | **Confirmed** | The PDF remains in the browser. Reprocessing requires selecting the file again. Closing the tab/application loses the in-memory PDF, unfinished IR and processing state; the last saved report checkpoint may remain in `localStorage` until expiry. Processing cannot resume from that report; the server has no source PDF to recover. |
| Q6 | **Closed** | An administrator cannot manually change Needs Review to Completed. The status is fixed by the commit result. |
| Q7 | **Closed** | Low-confidence text is surfaced in the conversion report only. No special editor highlighting is required in V1. |
| Q8 | **Closed** | Reports live in browser `localStorage` and are cleared after a successful commit. They are not stored server-side. |
| Q9 | **Closed** | Minimum versions: WordPress 7.1 and PHP 8.3 or later. PHP 8.4+ is preferred for new deployments. Plugin and table naming remain governed by the naming decisions in §2 and the code-architecture document. |
| Q10 | **Deferred** | Browser and hardware support describe the administrator's workstation, not the end-user device. OCR runs locally, so browser engine, CPU and available RAM affect performance. We will set a supported-browser list and practical hardware floor after testing the PDF corpus on representative administrator machines. This does not block the code architecture. |
| Q11 | **Closed** | No caching is used for Materials in V1 because the expected user volume does not justify it. No Material-specific page, object or API cache is introduced, and no cache-layer configuration or inventory is required for this decision. Material page and REST responses use `Cache-Control: private, no-store` as a defensive response header. If shared caching is introduced globally in the future, Material responses must be excluded from it. |
| Q12 | **Direction closed; implementation deferred** | The future React/Laravel integration uses the existing centralized authentication solution and a protected authorization-aware content boundary. The V1 personal-account reader remains in `bp_contracts`; Materials introduces no separate authentication mechanism. The precise connector/credential contract is documented when that integration is built. |
| Q13 | **Closed** | The Architecture report-storage model is confirmed and the PRD has been updated: PHP returns validation findings during commit, but conversion reports and client-side statuses are stored only in browser `localStorage`; no server-side report persistence. |
| Q14 | **Closed** | Publishing is blocked while a Material contains a `material-placeholder` block. Administrators must remove or replace placeholders before publishing. |

**Additional implementation risks:**

- **Idempotency retention:** choose and configure a finite retry-retention period appropriate to the administrator workflow. Completed/retryable records are cleaned after expiry; active and `cleanup_required` records must not be removed prematurely.
- **Framework database API fit:** inspect the actual `DBWorker`/`DBUtility` APIs before implementation to verify atomic unique-key claims and conditional owner updates. Isolate any unsupported low-level operation.

- **Scribe.js recognition quality:** feature availability does not guarantee correct results on every PDF. The representative corpus and acceptance tests remain essential; the selected engine can be replaced behind its adapter.
- **Browser memory and CPU:** local OCR may be resource-intensive, especially for large scanned PDFs. Pages are processed sequentially, workers are bounded and intermediate bitmaps are released.
- **Commit payload size:** the original PDF size is the V1 intake limit, but extracted images and base64 encoding can make the single JSON commit request larger than the PDF. The deployment's request-body and PHP limits must accommodate the actual generated payloads. No chunked-upload mechanism is planned for V1.
- **Gutenberg block validity:** generated content must be tested in the real editor across the supported WordPress baseline.
- **Image URL exposure:** imported images in the standard uploads directory remain accessible to anyone who knows the URL. This is an accepted V1 risk (§9.3).
- **Idempotency and rollback:** the dedicated `gi_new_material_idempotency_keys` table must handle concurrent duplicate requests, interrupted commits, request-fingerprint mismatches, retention expiry and cleanup of database records/files. These cases require explicit integration tests.
