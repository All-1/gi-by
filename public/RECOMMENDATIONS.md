# Recommendations: Next Steps for Project Improvement

> [!NOTE]
> This document outlines recommended improvements based on the analysis of the current project state. Items are prioritized by impact and urgency.

## High Priority (Security & Stability)

### 1. Automated Test Suite
- **Status**: Partially implemented — `bp_knowledge_tests` has CLI scripts wired into GitHub CI ([DEVELOPMENT_RULES.md](./DEVELOPMENT_RULES.md) §2.11, §4.2).
- **Why**: Risk #8 in PROJECT_CONTEXT.md — refactoring is high-risk without tests.
- **Scope** (extend the existing CLI harness, not PHPUnit):
  - `bp_contracts` WS titles: start from `KnowledgeTestsWsWorker` flows (start → answer → finish), in-memory session, no `wp-load.php`
  - `bp_contracts` contract creation WebSocket events
  - `bp_zakazi` order sync against `temporary_*` tables (read-only characterization tests before any change there)
  - `wordpress_framework` Workers
- **Tooling**: CLI scripts per §2.11. PHPUnit + WP Test Framework stays deferred until a step needs a real WordPress/database boundary.
- **Estimate**: 1-2 Weeks for critical paths

### 2. ERP Integration Documentation

- **Status**: Undocumented
- **Why**: Risk #9 — `UPWorker` syncs with external ERP silently; failures go unnoticed.
- **Deliverable**: `ERP_INTEGRATION.md` documenting:
  - API endpoints and authentication
  - Data flow diagrams
  - Error handling and monitoring
- **Estimate**: 2-3 Days

### 3. Database Schema ERD
- **Status**: Not documented
- **Why**: Risk #2 — 40+ `gi_*` tables with no visual representation.
- **Deliverable**: `DATABASE_SCHEMA.md` with:
  - Mermaid ERD diagrams
  - Table relationships
  - Key indexes and constraints
- **Estimate**: 3-5 Days

---

## Medium Priority (Documentation)

### 4. Deployment & Operations Guide
- **Status**: Not documented
- **Why**: WebSocket process supervision, backup procedures, and server requirements are unclear.
- **Deliverable**: `OPERATIONS.md` covering:
  - WebSocket process management (supervisor config)
  - Backup and restore procedures
  - Monitoring and alerting setup
- **Estimate**: 1-2 Days

### 5. Authentication Flow Documentation
- **Status**: Not documented
- **Why**: Risk #5 — dual auth systems (`gi_new_users` vs WP Users) create confusion.
- **Deliverable**: Flowchart in `AUTH_FLOW.md` showing:
  - Login flows for dealers vs admins
  - Session handling
  - Token/cookie management
- **Estimate**: 1 Day

### 6. API Endpoints Inventory
- **Status**: Not documented
- **Why**: `bp_contracts` and other plugins expose AJAX/REST endpoints with unknown security posture.
- **Deliverable**: `API_INVENTORY.md` listing:
  - All AJAX actions
  - Required capabilities/permissions
  - Input validation status
- **Estimate**: 2-3 Days

---

## Nice to Have (Enhancements)

### 7. Plugin Dependency Graph
- **Why**: Clarifies which plugins depend on `wordpress_framework` and each other.
- **Deliverable**: Mermaid diagram in PROJECT_CONTEXT.md or separate file.
- **Estimate**: 2-4 Hours

### 8. CHANGELOG Integration
- **Why**: Link existing CHANGELOG.md to PROJECT_CONTEXT.md for complete documentation loop.
- **Estimate**: 30 Minutes

---

## Implementation Order

```mermaid
graph TD
    A[Database Schema ERD] --> B[Automated Test Suite]
    A --> C[ERP Integration Doc]
    B --> D[Deployment Guide]
    C --> D
    D --> E[Auth Flow Doc]
    E --> F[API Inventory]
```

> [!IMPORTANT]
> **Recommended Starting Point**: Database Schema ERD — it unblocks understanding for tests, ERP docs, and auth flows.
