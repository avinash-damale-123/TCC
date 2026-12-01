# TCC — SAI CRM UI/UX alignment and implementation specification
**Reference source:** \`avinash-damale-123/SAICRM\` \`main\`, inspected 1 December 2026.
**Target:** \`avinash-damale-123/TCC\`, independent Next.js Team Command Center.
**Rule:** Adopt the CRM interaction standard, not CRM-specific business objects, permissions, records, backend logic, or labels.

## 1. Source reference and scope

| Area | SAI CRM source inspected | Applied / planned TCC interpretation |
|---|---|---|
| Branding | \`satguru-brand.css\`, \`sidebar-final.css\`, \`module-header.css\` | White compact sidebar, green #145b3b selected items, green #087b40 primary actions, orange #ed8528 accent, light surface and explicit TCC identity |
| Navigation | \`docs/module-workspace-standard.md\`, \`module-header.css\` | Workspace > Module breadcrumb, compact persistent sidebar, focused module heading, retain existing TCC modules; preserve module on session refresh |
| Shared records | \`docs/records-framework.md\`, \`module-workspace.css\` | Compact sticky header table, visible actions column, horizontal scroll, search, AND filters, sort and pagination |
| Column preferences | \`docs/records-framework.md\`, \`master-table-columns.css\` | Customize Columns, mandatory columns, Default View, per-module visibility and page size |
| Add / Read / Edit | \`docs/business-lines-popup-polish.md\`, \`docs/records-acceptance.md\` | Consistent modal/header, record identity, read-only details, edit shortcut, Back to Records, save/cancel, dirty-state confirmation, validation |
| List context | \`docs/module-workspace-standard.md\` | User/module column/sort/size preferences; module/session search and filters; refresh returns updated records |
| Security | \`docs/records-framework.md\` | UI permission visibility must match backend permission checks; don't treat hiding controls as authorization |

**Not implied by the source or intentionally not copied:** TCC is not a CRM; do not install Business Lines, Country, Region, Global Client, FACTS, CRM lead pipelines, CRM custom field/import mechanisms, deletion semantics, or CRM role hierarchy. TCC retains its task statuses, approvals, audit records, and distinct permissions.

## 2. Design and branding

### TCC-BR-01 Tokens
- Main surface: white; page canvas: #f5f8f6.
- Green primary action: #087b40; selected sidebar: #145b3b; dark header: #174e36.
- Orange #ed8528 used sparingly for selection/keyboard focus accents, not as an error indicator.
- Preserve good contrast, real focus indicators, and responsive layouts.
- The Satguru Travel trademark/logo file itself is **not copied** by this work; approval and a locally bundled asset are required to add its artwork. Text identity: "TCC — TEAM COMMAND CENTER", Satguru Travel Group.

### TCC-NAV-01 Navigation
- Keep existing module names: Overview; My Tasks; Team Tasks; Projects; Tool Directory; Product Feedback; UAT Testing; Delegation Requests; People & Access.
- Top bar: Home > Module breadcrumb with Home navigation; refresh button; New Task; current-user avatar.
- Sidebar: three independently collapsible groups (Work Management; Projects & Tools; People & Access), persistent expanded/collapsed preference and group-state memory; tooltip titles on collapsed navigation; explicit active state.
- Remember current module per browser session, without persisting sensitive record data.

## 3. Table specification

### TCC-TBL-01 Shared table shell
- Implemented as generic \`WorkspaceRecordsTable\`; only renders records already supplied by role-checked APIs.
- Sticky column headers and rightmost Actions column; horizontally scrollable region for narrow widths.
- Column heading click toggles sort; first click ascending, second click descending, stable ID tie-breaker.
- Multi-token, case-insensitive text search is AND across the row's available column values; quick selectors are AND with search.
- Clear Filters resets search and all quick filters; Hide Filters collapses the panel without clearing choices.
- Rows-per-page choices 25/50/75/100; exact **loaded/visible** record counts, first/last row, page navigation.
- Customize Columns: fixed mandatory fields cannot be hidden; optional fields can be included/excluded; Reset Default View restores all known module fields.
- Column/order/sort/size preferences saved per browser and module; query and quick-filter context saved per tab session.
- Limit: existing TCC data APIs cap loaded rows (e.g. tasks 250); the UI deliberately labels filtered results from loaded rows. It is NOT certified server-side pagination, cross-page selection, server-wide export, or CRM-scale data access.

### TCC-TBL-02 Module views
| Module | Initial columns | Filters | Open action |
|---|---|---|---|
| My Tasks / Team Tasks (List) | Task ID, Title, Status, Priority, Assignee, Project, Due Date, Progress, Type, Visibility, Last Modified | Status, Priority, Assignee, Project, Type, Visibility | Existing task drawer with status and checklist actions |
| Projects | Name, Description, Status, URL, Created At | Status | Read/Edit record dialog |
| Tool Directory | Name, Description, Status, URL, Created At | Status | Read/Edit record dialog |
| People & Access: People | Employee, Work email, Role, User ID | Role | Read-only employee details dialog; user management remains controlled by existing API |
| People & Access: Teams | Team Name, Team Lead, Active Members, Created At | Team Lead | Read/Edit record dialog; existing Add member actions remain below |

Board and Calendar task views remain intact and are not forced into the shared list/table widget.

## 4. Create, Read, Edit behavior

### TCC-FORM-01 Create
- Existing Create Task, Add Project, Add Tool, Add Team, Invite Employee, and Feedback forms remain operative.
- Server enforces required fields and actor role irrespective of UI visibility.
- Save is asynchronous; errors stay in the current form. Create Team retains fixed contiguous PostgreSQL placeholder mapping from prior bug fix.

### TCC-FORM-02 Read
- Clicking View or the record name opens a proper Read dialog showing name, status, record ID, created date, and relevant fields.
- Team: lead and active membership count; Project: description; Tool: description and HTTPS link.
- Read route returns to the same list and search position; no implicit writes.
- The dialog closes with explicit Close, Back to Records, or Escape (with edit-dirty confirmation).

### TCC-FORM-03 Edit
- Only role-allowed users see Edit; server independently verifies permission.
- Team: Manager or higher; can change name and select an active team lead.
- Project: Team lead or higher; manager access or project owner/creator restriction enforced server-side.
- Tool: Team lead or higher; HTTPS URL validation.
- Persist updates in PostgreSQL and audit with \`updated\` action; refresh UI after success, then close.
- Cancel and Escape show unsaved-change prompt if values differ from originals; failed save leaves values intact.
- Do not grant editing to employees just because they can read a table row.
- Task edit beyond existing status/progress/deadline controls remains governed by separate task lifecycle rules.

## 5. Acceptance criteria

| ID | Test | Pass condition |
|---|---|---|
| UI-01 | Desktop/mobile sidebar | Selected nav visually distinct; collapsed items have title tooltip; sidebar state persists |
| UI-02 | Breadcrumb | Home returns to Overview; module label matches content |
| UI-03 | Data table | Header stays visible when scrolling; horizontal scroll works; Actions remain on right |
| UI-04 | Quick filters | Two filters combine with text search; Clear resets; Hide retains state |
| UI-05 | Columns | Mandatory fields cannot be hidden; optional selections survive navigation |
| UI-06 | Pagination | 25/50/75/100 pages show accurate loaded-record counts; empty results are clear |
| UI-07 | Read/Edit | Record opens Read, authorized Edit works, Cancel does not modify data |
| UI-08 | Permissions | Non-manager cannot edit Team; server returns 403 even if bypassing UI |
| UI-09 | Team lead | Invalid, inactive, or nonexistent lead cannot be assigned |
| UI-10 | Resource audit | Successful authorized edit produces audit event and UI refresh |
| UI-11 | No regression | Task workflow, delegations, approvals, feedback, UAT, invitation login remain operative |
| UI-12 | Production gate | Preview build/typecheck passes; authenticated UAT and owner confirmation before merge |

## 6. Explicit future phases (not claimed complete)

**Phase 2: CRM-style full table parity.** Server-side filtering/pagination against authorized entire result sets; multi-column sort, resizable/reorderable frozen columns, saved My Views, bulk selection scoped by backend policy, navigation across next/previous records, responsive mobile record cards, structured import/export with guarded jobs.

**Phase 3: Richer TCC edit flows.** Dedicated task Read/Edit sections with role-filtered assignee/reviewer/team changes, history trail, status reason/audit displays, and post-save Last Modified descending resort. Ensure the task lifecycle and independent-approval rules remain authoritative.

**Phase 4: Official Satguru visual assets.** Bundle the authorized official logo/brand file directly inside TCC; avoid hotlinking to SAI CRM or leaking asset URLs.

## 7. Deployment and data-safety notes
- Source UI reviewed from actual SAI CRM repository; no copy of its backend tables or customer data.
- All modifications belong to \`feat/sai-crm-ui-parity\`. No Production database migration required for this release.
- GitHub repository was public when inspected. Make it private before onboarding employees or adding sensitive company information.
- Missing authenticated UAT evidence must remain an open gate. A successful Vercel build does not prove all interactions work.
