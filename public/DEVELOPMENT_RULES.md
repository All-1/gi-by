# Development Rules (GeoS Ideal WordPress `public/`)

**Version**: 2.13 | **Last Updated**: 2026-12-08

Global rules — security baseline, precedence, GRASP, SOLID, composition, documentation principles, CHANGELOG format, debugging workflow, code size limits, git/PR conduct — live in **Cursor Settings → Rules** only. **This file is not a copy of Settings**; it adds WordPress and this repository.

| Document | Role |
|----------|------|
| **Cursor User Rules** | All cross-project rules (see Settings) |
| **This file** | `public/` portal: `bp_*`, `gi_*`, WebSocket, legacy, PROJECT_CONTEXT paths |
| **[PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md)** | Site map and risks — not rule text |
| **[CHANGELOG.md](./CHANGELOG.md)** | Significant changes (format in User Rules) |

---

## 0. Before you change code here

1. Follow **User Rules** (including reading this file and relevant `PROJECT_CONTEXT.md` before edits under `public/`).
2. Apply global GRASP, SOLID, composition, and code-size rules to new/refactored code here.
3. Follow **§1–§2** and **§7** in this file.

| § | Topic (this repo) |
|---|-------------------|
| **§1** | Uploads, `security_hook`, high-risk endpoints |
| **§2** | Plugins, framework, DB, legacy, new-plugin bootstrap (§2.8–§2.10), tests for every feature (§2.11) |
| **§3** | PROJECT_CONTEXT hierarchy |
| **§4** | WP workflow, GitHub checks, WebSocket server |
| **§5** | WS debugging addendum |

---

## 1. Security (WordPress / this repo)

> [!CAUTION]
> `scripts/security_hook.php` **blocks** restricted access. Attempts are logged and rejected.

Global restricted files and forbidden commands apply via User Rules. Additionally:

### 1.1 Safe file uploads

- **NEVER** use raw `move_uploaded_file` without validation.
- **ALWAYS** use `wp_handle_upload` or a strict whitelist (e.g. `.jpg`, `.png`, `.pdf` only).
- **NEVER** allow `.php`, `.sh`, `.exe`, or other executables as uploads.

### 1.2 High-risk endpoints (document before touching)

Known issues are in [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md). **Do not weaken** auth on:

- `bp_contracts/connector_for_UP.php` (unauthenticated ERP trigger)
- `bp_contracts/sender/*.php` (legacy mail endpoints)
- WebSocket input in `bp_contracts/src/Chat.php` (validate and rate-limit when extending)

---

## 2. Architecture and code standards

### 2.1 Subsystems and patterns

| Subsystem | Location | Pattern |
|-----------|----------|---------|
| **Catalog / admin plugins** | `wp-content/plugins/bp_kitchen_*`, `bp_wardrobe_*`, … | Legacy `index.php` + gradual extraction |
| **Shared framework** | `wp-content/plugins/wordpress_framework` | `ServiceContainer`, Workers, `WPFramework` / shared utilities |
| **Personal account (core)** | `wp-content/plugins/bp_contracts` | `SystemConstructor` + `Container`, Workers, `InteractionInterface`, WebSocket `Chat.php` |
| **Real-time** | `public/websocket_server.php` | Separate PHP process; not a normal WP request |

**New features**

- Prefer classes in `wordpress_framework` or plugin `src/` over new procedural blocks in giant `index.php` files.
- In **bp_contracts**, route behavior through `InteractionInterface` / user traits / Workers — not new branches in `Chat.php` without documenting WS titles in [bp_contracts/src/PROJECT_CONTEXT.md](./wp-content/plugins/bp_contracts/src/PROJECT_CONTEXT.md).

### 2.2 Database integrity

- **NO NEW TABLES** without documenting columns and purpose in the relevant plugin (or site) `PROJECT_CONTEXT.md`.
- **Schema changes** (`ALTER TABLE`, new indexes on `gi_*`) — document in the same change (or immediately after) in that plugin’s `PROJECT_CONTEXT.md`.
- **FORBIDDEN for new work**: per-user temporary tables (e.g. `bp_zakazi` `temporary_$userId`). New data uses unified tables + `user_id` (or domain keys).
- **SQL**: `$wpdb->prepare()` or framework Workers. No concatenated user input in SQL.
- **ERP / PDO**: `UPWorker` uses PDO via `db_connect.php` — treat as sensitive; never expose connection details in docs or commits.

### 2.3 Legacy code handling

| Rule | Meaning |
|------|---------|
| **Containment** | Do not add **new business logic** (≈30+ lines) to a legacy monolith without an extraction plan in CHANGELOG or ticket. |
| **Extract** | New logic → framework or plugin `src/` class; legacy file only wires hooks/shortcodes/WS titles. |
| **bp_contracts** | Trait-heavy user model is legacy; new cross-cutting behavior → injected Workers/Services when practical. |
| **Scope** | A bug fix touches the failing file plus its test. A refactor of an untouched neighbor is a separate change with its own CHANGELOG entry. |

**Legacy monolith list** (no `etc.`; update when a file is extracted):

| File | Lines (2026-12) |
|------|-----------------|
| `bp_shortcodes/index.php` | ~2160 |
| `bp_kitchen_add/index.php` | ~1790 |
| `bp_add_salon/index.php` | ~1750 |
| `bp_samples/index.php` | ~1340 |
| `bp_kitchen_print/index.php` | ~1260 |
| `bp_wardrobe_add/index.php` | ~1140 |
| `bp_dealer_files/index.php` | ~1080 |
| `bp_contracts/index.php` | ~1000 |
| `bp_contracts/src/Controler/UserControler.php` | ~1090 |
| `bp_contracts/src/Chat.php` | ~930 |
| `bp_contracts/js/modal_window.js` | large, shared |

### 2.4 Code duplication

- **DRY**: `bp_kitchen_*` and `bp_wardrobe_*` share large duplicated surfaces.
- **Do not** copy-paste between product plugins.
- **Do** abstract into `wordpress_framework` (services; new traits only per User Rules).

### 2.5 Known legacy exceptions (do not extend)

| Pattern | Where | Rule |
|---------|-------|------|
| Per-user temp tables | `bp_zakazi` | No new features on temp tables |
| Custom auth table | `gi_new_users` vs WP users | Do not add a third user store |
| Unbundled global JS | `bp_contracts/js/*` | New UI: isolate globals; document in [js/PROJECT_CONTEXT.md](./wp-content/plugins/bp_contracts/js/PROJECT_CONTEXT.md) |
| **`communication_server.js`** | Shared WS client for every PA page | Owns **`socket`** lifecycle and **`onWebSocketSessionReady` / `onWebSocketSessionClosed`** (calls page `setDefaultState(where)` and optional feature globals). **Do not** monkey-patch `openConnection` or `socket.onopen` from other files. New inbound titles → page `handler*`; new outbound commands → page JS. Extend session hooks only via optional `window` callbacks invoked from `onWebSocketSessionReady` (document in [js/PROJECT_CONTEXT.md](./wp-content/plugins/bp_contracts/js/PROJECT_CONTEXT.md)). Unrelated refactors: avoid; record **why** in [CHANGELOG.md](./CHANGELOG.md). |

### 2.6 Design patterns (local examples)

Apply global GRASP/SOLID from User Rules using these illustrations:

| Pattern | Local example |
|---------|----------------|
| Information Expert | Analytics on `ManageAnalytics` + `AnalyticsWorker`, not ad hoc SQL in `Chat.php` |
| Controller | `InteractionInterface` → `UserControler` / COR |
| Low Coupling | Register in `SystemConstructor` or `ServiceContainer` |
| Polymorphism | `Dealer` / `FactoryWorker` / `Admin` vs giant `if ($role)` |
| Protected Variations | ERP sync behind `UPWorker` |

### 2.7 Composition (this codebase)

- Existing **bp_contracts** capability traits (`WorkWithContracts`, …) stay; do not add large new traits — prefer Worker + thin delegation.
- **Do not** copy `ManageContractors`-scale traits into other plugins without a decomposition plan.

See [RECOMMENDATIONS.md](./RECOMMENDATIONS.md) for staged refactors.

### 2.8 New `bp_*` plugin bootstrap (greenfield / early phase)

User Rules cover YAGNI, minimal diffs, and when to add tests. **This repo’s default** for a new or early-phase plugin:

| Topic | Rule |
|-------|------|
| **Entry** | `index.php`: autoload, construct bootstrap with `$wpdb`, register hooks only. |
| **Hooks** | Use instance callables: `register_activation_hook(__FILE__, [$bootstrap, 'activate'])`, `add_action('plugins_loaded', [$plugin, 'boot'])`. |
| **Activation** | Versioned steps in **one visible place** (e.g. `PluginBootstrap::activate()` calling `SchemaDefiner` + `Seeder` in order). |
| **Schema** | DDL/FKs in a dedicated class (e.g. `SchemaDefiner`); seed data in `Seeder`; track version via a WP option (e.g. `*_schema_version`). Reference SQL in `migrations/` when useful. |
| **Layers** | Add **Domain**, **Repository**, DTOs, and test runners only when the **current phase** or task needs call sites—not at “plugin activates” milestone. Test shape: §2.11. |
| **Scale** | Do **not** copy `bp_contracts` `SystemConstructor` / deep DI until integration requires it. Small plugins stay simpler than the personal account. |
| **Docs** | Plugin `PROJECT_CONTEXT.md` **status** must match what is actually in the tree (no listed folders for deleted or not-yet-built code). |

**Avoid** (unless the user or an approved plan explicitly requires them):

- Static **application** entry points (`Class::install()`, `Class::boot()` on services).
- Wrapper types that only forward one call (`Composed*`, `*Step` that only delegates, extra factories).
- Deep chains: factory → installer → step → composed result, when a short bootstrap method suffices.

Large **DDL/FK catalog** classes may exceed the usual line cap; note in CHANGELOG when intentional (User Rules §11).

### 2.9 WordPress boundary vs application code

| Layer | Allowed |
|-------|---------|
| **`index.php`** | Procedural wiring, `global $wpdb`, hook registration. |
| **Plugin `src/`** | Instance methods, constructor injection where needed; no static service facades. |

`static function` on **hook closures** is not the same as static domain APIs; prefer `[$object, 'method']` when `$wpdb` or services live on the bootstrap instance.

**Cross-plugin domain** (example: knowledge tests): business rules stay in the owning plugin (`bp_knowledge_tests`); `bp_contracts` remains shell + transport—see that plugin’s spec / `PROJECT_CONTEXT.md`.

### 2.10 `bp_materials_for_dealers`

Educational Materials specs live in [bp_materials_for_dealers/spec/](./wp-content/plugins/bp_materials_for_dealers/spec/PROJECT_CONTEXT.md).

| Topic | Rule |
|-------|------|
| **Directory** | `wp-content/plugins/bp_materials_for_dealers`. `bp_materials` is the kitchen accessories plugin and stays untouched. |
| **Precedence** | User Rules and this file win on bootstrap and class size. §2.11 wins on tests. The Materials spec wins on product behavior, the account-access boundary, and the data model. |
| **Entry** | `index.php`, as in §2.8. The spec’s `bp-materials.php` is a proposal. |
| **Ownership** | This plugin owns the `material` type, the importer, and the server-side content provider. `bp_contracts` owns the reader and the existing account check. This plugin must not call into `bp_contracts`. |
| **Step size** | A step’s 800–1,000 line budget is a review limit. It does not raise the method and class limits in User Rules §11. |

### 2.11 Tests for every feature

User Rules §8.3 decide **when** a test is required. This section decides **how**, for every feature under `public/`.

Add one CLI script per behavior group in the owning plugin’s `tests/` folder: `php tests/run_<name>_tests.php`, non-zero exit on failure. Tests live next to the code they protect — a class in `plugin/src/` gets its test in that same plugin’s `tests/`, not a shared root folder. Follow [bp_knowledge_tests/tests](./wp-content/plugins/bp_knowledge_tests/tests/PROJECT_CONTEXT.md). Domain and service tests do not load `wp-load.php`.

A class file path is the namespace with `\` turned into `/`, including case. `Tests\Support` is `tests/Support/File.php`. Linux treats `support` and `Support` as different directories, so a Windows pass does not prove the path. `bp_knowledge_tests/tests/support/` is the existing lowercase directory, and its two scripts already fall back to that spelling. New classes match the namespace case.

PHPUnit, a WordPress test library, browser end-to-end, and corpus fixtures are added in the same step as the feature that needs them. A new plugin activation does not add a test runner (§2.8).

### 2.12 Accepted over-cap files (track, do not ignore)

New code respects User Rules §11. These existing files exceed the 120-line class cap with a recorded reason; they must not grow further without a decomposition note in CHANGELOG:

| File | Lines | Disposition |
|------|-------|-------------|
| `bp_knowledge_tests/src/Infrastructure/SchemaDefiner.php` | ~259 | DDL catalog — §2.8 exception |
| `bp_knowledge_tests/src/Services/Attempt/CompleteAttempt.php` | ~229 | Accepted; extraction candidate ([RECOMMENDATIONS.md](./RECOMMENDATIONS.md)) |
| `bp_knowledge_tests/src/Infrastructure/Repository/AnswerRepository.php` | ~193 | Accepted; split by read/write next touch |

---

## 3. Documentation architecture (this repository)

Global documentation principles are in User Rules. **Paths and canonical files here**:

| Level | Location | Content |
|-------|----------|---------|
| **Site** | [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) | Portal map, WebSocket, cross-plugin issues, remediation |
| **Project rules** | This file | WordPress / GeoS Ideal only |
| **Strategy** | [ARCHITECTURE_PROPOSAL.md](./ARCHITECTURE_PROPOSAL.md), [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), [REBUILD_ESTIMATE_AND_RISKS.md](./REBUILD_ESTIMATE_AND_RISKS.md) | Roadmap and estimates (not duplicated in plugins) |
| **Component** | `wp-content/plugins/<plugin>/PROJECT_CONTEXT.md` | Plugin-specific design |
| **Nested** | e.g. `bp_contracts/src/Workers/Analytics/PROJECT_CONTEXT.md` | Deep dives |
| **Product spec** | `bp_knowledge_tests/spec/*.md`, `bp_materials_for_dealers/spec/*.md` | Requirements and engineering plans |

**Rules**

- Site **PROJECT_CONTEXT** does **not** duplicate User Rules or this file.
- Full WebSocket command list: **[bp_contracts/src/PROJECT_CONTEXT.md](./wp-content/plugins/bp_contracts/src/PROJECT_CONTEXT.md)** only — not duplicated at site root.

### 3.1 Link conventions (from nested plugin paths)

| From | To site root doc |
|------|------------------|
| `public/` | `./PROJECT_CONTEXT.md` |
| `public/wp-content/plugins/bp_contracts/` | `../../../PROJECT_CONTEXT.md` |
| `public/wp-content/plugins/bp_contracts/src/Workers/` | `../../../../PROJECT_CONTEXT.md` |

### 3.2 Deduplication (this repo)

- **Estimates** → [REBUILD_ESTIMATE_AND_RISKS.md](./REBUILD_ESTIMATE_AND_RISKS.md)
- **Strategy** → [ARCHITECTURE_PROPOSAL.md](./ARCHITECTURE_PROPOSAL.md)
- **Plugin behavior** → that plugin’s `PROJECT_CONTEXT.md`

Record ongoing debt in [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) (Critical Issues) or [RECOMMENDATIONS.md](./RECOMMENDATIONS.md).

---

## 4. Workflow and file operations (WordPress)

- **Documentation sync**: Logic change → matching `PROJECT_CONTEXT.md` (§3).
- **File system**: Prefer `WP_Filesystem` over raw `mkdir` / `unlink` / `file_put_contents` where WP APIs exist.
- **WebSocket server**: After protocol or bootstrap changes, update [bp_contracts/src/PROJECT_CONTEXT.md](./wp-content/plugins/bp_contracts/src/PROJECT_CONTEXT.md) and note **restart** in [CHANGELOG.md](./CHANGELOG.md).
- **Composer / vendor**: Do not commit secrets; document new PHP dependencies in plugin `PROJECT_CONTEXT` or CHANGELOG.

### 4.1 Pull request checklist (this repo)

- [ ] §1–§2 respected (including §2.8–§2.12, and class paths match namespace case)
- [ ] Bug fix touched only the failing file plus its test (§2.3 scope rule)
- [ ] New tables / WS commands / shortcodes documented in PROJECT_CONTEXT
- [ ] `public/CHANGELOG.md` updated when significant (User Rules CHANGELOG section)
- [ ] Global PR checklist (User Rules) satisfied

### 4.2 GitHub checks

[`.github/workflows/tests.yml`](../.github/workflows/tests.yml) runs on push and pull request:

| Stage | This repository |
|-------|-----------------|
| Trigger | Push or pull request |
| Checkout | `actions/checkout@v5` |
| Setup | PHP 8.3 |
| Static checks | `php -l` on `bp_*`, `wordpress_framework`, and `public/websocket_server.php`; `git diff --check` on the change; gitleaks on those plugins and `.github` ([`.gitleaks.toml`](../.gitleaks.toml)) |
| Test | Every `tests/run_*_tests.php` (§2.11) |

It does not deploy. Publishing to a server stays a manual step.

---

## 5. Debugging (WebSocket / personal account)

Use the global debugging workflow (User Rules) with [CHANGELOG.md](./CHANGELOG.md).

**WebSocket addendum**: Compare client `handler*` names with server `Title:::` in `Chat.php` and [src/PROJECT_CONTEXT.md](./wp-content/plugins/bp_contracts/src/PROJECT_CONTEXT.md).

**Code size**: Global §11 in User Rules applies to **PHP classes under `public/`**.

---

## Related documentation

| Document | Purpose |
|----------|---------|
| [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) | Site architecture and plugin index |
| [ARCHITECTURE_PROPOSAL.md](./ARCHITECTURE_PROPOSAL.md) | Modernization strategy |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | Roadmap |
| [REBUILD_ESTIMATE_AND_RISKS.md](./REBUILD_ESTIMATE_AND_RISKS.md) | Effort and risk |
| [RECOMMENDATIONS.md](./RECOMMENDATIONS.md) | Improvement backlog |
| [CHANGELOG.md](./CHANGELOG.md) | Change history |
| [bp_contracts/PROJECT_CONTEXT.md](./wp-content/plugins/bp_contracts/PROJECT_CONTEXT.md) | Personal account and WebSocket core |
