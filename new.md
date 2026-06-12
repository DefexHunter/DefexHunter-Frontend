# SCA APIs To Use Without Null Project Data

This document lists the SCA-related APIs the frontend should use to avoid scans with:

```json
{
  "project_id": null,
  "branch": null,
  "commit_sha": null
}
```

The frontend rule is simple:

```text
Never start normal SCA scans directly with POST /api/v1/sca/scan.
Always start scans through a project endpoint.
```

## Required Data Integrity

Every normal project SCA scan should have:

```json
{
  "project_id": "existing project uuid",
  "branch": "selected project branch",
  "commit_sha": "latest commit sha for that branch",
  "source": "owner/repo",
  "source_type": "github"
}
```

If any of `project_id`, `branch`, or `commit_sha` is `null`, the scan was probably created from the wrong endpoint or with incomplete payload data.

## Safe Frontend SCA Flow

Use this sequence:

1. Create or select a project.
2. Start project analysis.
3. Poll project status endpoints.
4. Load the latest project-linked SCA scan.
5. Use direct scan lookup only for an already known `scan_id`.

## APIs Frontend Should Use

### 1. Start Project Analysis

```http
POST /api/v1/projects/{project_id}/analyze
```

Use this to start SCA for a project.

This endpoint is preferred because the backend already knows:

- Project ID
- Repository full name
- Branch
- Latest commit SHA
- Current authenticated user
- GitHub token, if connected

Example:

```ts
await authRequest(`/projects/${projectId}/analyze`, {
  method: 'POST',
});
```

Response example:

```json
{
  "project_id": "b08cdc26-31bb-48d0-aaad-530f14954696",
  "message": "Metrics extraction and SCA scan started.",
  "scan_id": "27569681-aed9-4251-8561-3b61ea435b63"
}
```

Frontend behavior:

- Save `scan_id` under the same `project_id`.
- Start polling statuses.
- Do not immediately expect `issues` to exist.

### 2. Get Latest Project SCA Scan

```http
GET /api/v1/projects/{project_id}/sca/latest
```

Use this to load SCA results for a project page.

Example:

```ts
const scan = await authJsonRequest(`/projects/${projectId}/sca/latest`);
```

Response example:

```json
{
  "scan_id": "27569681-aed9-4251-8561-3b61ea435b63",
  "project_id": "b08cdc26-31bb-48d0-aaad-530f14954696",
  "status": "completed",
  "progress": "Done",
  "language": "java",
  "total_issues": 22,
  "statistics": {},
  "fuzzy_inputs": {},
  "issues": [],
  "error_message": null,
  "branch": "main",
  "commit_sha": "fea85a3f7398e60310d71ff2850dcf08f19d5361",
  "cache_hit": true,
  "db_source": "local_cache",
  "timings": {},
  "llm_status": "completed",
  "created_at": "2026-06-07T13:28:30.170787Z",
  "started_at": "2026-06-07T13:28:30.179275Z",
  "completed_at": "2026-06-07T13:28:31.538482Z"
}
```

Use this endpoint with a `project_id`, not a `scan_id`.

Correct:

```text
/projects/b08cdc26-31bb-48d0-aaad-530f14954696/sca/latest
```

Wrong:

```text
/projects/27569681-aed9-4251-8561-3b61ea435b63/sca/latest
```

### 3. Get SCA Status For Project

```http
GET /api/v1/projects/{project_id}/status/sca
```

Use this for project status cards and polling.

Response example:

```json
{
  "status": "Ready",
  "commit_sha": "fea85a3f7398e60310d71ff2850dcf08f19d5361"
}
```

Possible frontend statuses:

```text
Not Started
In Progress
Ready
Failed
```

Frontend behavior:

- `Not Started`: show start button or pending state.
- `In Progress`: continue polling.
- `Ready`: call `/projects/{project_id}/sca/latest`.
- `Failed`: show failure message and optionally fetch latest scan for `error_message`.

Recommended polling interval:

```text
3-5 seconds
```

### 4. Get Exact Scan By Scan ID

```http
GET /api/v1/sca/scan/{scan_id}
```

This is allowed for reading an existing scan.

Use it only when you already have a valid `scan_id` from:

- `POST /projects/{project_id}/analyze`
- `GET /projects/{project_id}/sca/latest`
- frontend cache linked to the same project

Example:

```ts
const scan = await scaJsonRequest(`/sca/scan/${scanId}`);
```

Important:

This endpoint does not prove the scan belongs to the currently viewed project. For project result pages, prefer:

```http
GET /api/v1/projects/{project_id}/sca/latest
```

### 5. Get Supported SCA Languages

```http
GET /api/v1/sca/languages
```

Use this only if the frontend needs a language selector or supported-language display.

Example response:

```json
{
  "languages": [
    {
      "key": "java",
      "name": "Java",
      "extensions": [".java"]
    }
  ]
}
```

## APIs Frontend Should Avoid

### Avoid Direct SCA Scan Creation

```http
POST /api/v1/sca/scan
```

Do not use this for normal frontend project analysis.

This endpoint accepts optional fields, so it can create scans like:

```json
{
  "scan_id": "9ad86fd6-030f-486f-8193-91a17c13370c",
  "project_id": null,
  "branch": null,
  "commit_sha": null,
  "status": "db_creating"
}
```

That causes these problems:

- `/projects/{project_id}/sca/latest` may not find the scan.
- Risk assessment may not match the correct project commit.
- Frontend cache can point to a scan that is not project-owned.
- Status pages can show inconsistent results.

Only use this endpoint for backend/admin debugging.

If it must be used, it must include:

```json
{
  "source": "owner/repo",
  "source_type": "github",
  "language": "java",
  "enable_llm": true,
  "branch": "main",
  "commit_sha": "actual commit sha",
  "project_id": "actual project id"
}
```

But the preferred endpoint is still:

```http
POST /api/v1/projects/{project_id}/analyze
```

### Avoid Direct Scan Delete

```http
DELETE /api/v1/sca/scan/{scan_id}
```

Do not expose this in normal frontend flows unless the backend adds strict ownership checks and the UI intentionally supports cancel/delete.

## Project-Safe Endpoint Summary

Use these:

```text
POST /api/v1/projects/{project_id}/analyze
GET  /api/v1/projects/{project_id}/status/sca
GET  /api/v1/projects/{project_id}/sca/latest
GET  /api/v1/sca/scan/{scan_id}
GET  /api/v1/sca/languages
```

Avoid these:

```text
POST   /api/v1/sca/scan
DELETE /api/v1/sca/scan/{scan_id}
```

## Frontend Implementation Pattern

### Start Analysis

```ts
async function startScaForProject(projectId: string) {
  const res = await authRequest(`/projects/${encodeURIComponent(projectId)}/analyze`, {
    method: 'POST',
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }

  const body = await res.json();
  saveCachedScaScanId(projectId, body.scan_id ?? null);
  return body;
}
```

### Poll SCA Status

```ts
async function getProjectScaStatus(projectId: string) {
  const res = await authRequest(`/projects/${encodeURIComponent(projectId)}/status/sca`);

  if (!res.ok) {
    throw await parseApiError(res);
  }

  return await res.json();
}
```

### Load Latest SCA Result

```ts
async function getLatestProjectSca(projectId: string) {
  const res = await authRequest(`/projects/${encodeURIComponent(projectId)}/sca/latest`);

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw await parseApiError(res);
  }

  return await res.json();
}
```

### Optional Exact Scan Polling

```ts
async function getScaScan(scanId: string) {
  const res = await authRequest(`/sca/scan/${encodeURIComponent(scanId)}`);

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw await parseApiError(res);
  }

  return await res.json();
}
```

## Recommended Page Load Algorithm

```ts
async function loadScaSection(projectId: string) {
  const status = await getProjectScaStatus(projectId);

  if (status.status === 'Not Started') {
    return { view: 'not-started', scan: null };
  }

  if (status.status === 'In Progress') {
    const scan = await getLatestProjectSca(projectId).catch(() => null);
    return { view: 'running', scan };
  }

  if (status.status === 'Failed') {
    const scan = await getLatestProjectSca(projectId).catch(() => null);
    return { view: 'failed', scan };
  }

  const scan = await getLatestProjectSca(projectId);
  return { view: 'ready', scan };
}
```

## Scan Status Values

Detailed scan status can be one of:

```text
queued
fetching
detecting
db_resolving
db_creating
analyzing
parsing
risk_ready
llm_enriching
completed
failed
```

Frontend grouping:

```ts
const running = new Set([
  'queued',
  'fetching',
  'detecting',
  'db_resolving',
  'db_creating',
  'analyzing',
  'parsing',
  'risk_ready',
  'llm_enriching',
]);

const ready = new Set(['completed']);
const failed = new Set(['failed']);
```

Notes:

- `risk_ready` means SCA risk inputs are ready, but LLM enrichment may still be running.
- `llm_enriching` means issue explanations are being generated.
- `completed` means results and LLM analysis are done.
- `failed` means check `error_message`.

## LLM Fields

SCA issue explanations are stored in:

```text
scan.issues[].llm_analysis
```

Shape:

```ts
type LlmAnalysis = {
  summary: string;
  classification: string;
  fix: string;
};
```

Do not read LLM results from the top-level scan object.

## Code Snippet Fields

Code snippets are stored in:

```text
scan.issues[].code
```

There is no top-level `scan.code` field.

## Null Handling Rules

### `issues: null`

Means results are not ready yet.

Frontend should show loading/progress.

### `issues: []`

Means the scan completed and found no issues.

Frontend should show empty state.

### `project_id: null`

Means the scan was not created through the correct project flow.

Frontend should not use that scan as the main project result.

### `branch: null` or `commit_sha: null`

Means the scan cannot be reliably matched to a project commit.

Frontend should avoid using it for project result pages or risk assessment.

## Common Bugs To Avoid

### Bug: Using Scan ID As Project ID

Wrong:

```text
GET /api/v1/projects/{scan_id}/sca/latest
```

Correct:

```text
GET /api/v1/projects/{project_id}/sca/latest
```

### Bug: Using Stale Project ID From Local Storage

If the backend returns `404 Project not found`, refresh project list and clear cached state for that project.

### Bug: Starting Direct Scan From Frontend

Wrong:

```text
POST /api/v1/sca/scan
```

Correct:

```text
POST /api/v1/projects/{project_id}/analyze
```

### Bug: Treating 404 Latest Scan As Fatal Immediately

If analysis just started, `/sca/latest` may briefly return 404 before the scan row is visible.

Better behavior:

- Poll `/status/sca`.
- Retry `/sca/latest` after a short delay.
- Show progress state.

## Debug Database Queries

List all SCA scans:

```bash
docker exec defexhunter_postgres psql -U postgres -d defexhunter_db -c "select id as scan_id, project_id, source, source_type, branch, commit_sha, status, created_at from scan_analyses order by created_at desc;"
```

List all projects:

```bash
docker exec defexhunter_postgres psql -U postgres -d defexhunter_db -c "select id, user_id, name, repo_full_name, branch, last_commit_sha, created_at from projects order by created_at desc;"
```

Find scans with null project metadata:

```bash
docker exec defexhunter_postgres psql -U postgres -d defexhunter_db -c "select id as scan_id, project_id, source, branch, commit_sha, status, created_at from scan_analyses where project_id is null or branch is null or commit_sha is null order by created_at desc;"
```

Find scans for one project:

```bash
docker exec defexhunter_postgres psql -U postgres -d defexhunter_db -c "select id as scan_id, project_id, source, branch, commit_sha, status, created_at from scan_analyses where project_id = '<project_id>' order by created_at desc;"
```

## Final Frontend Rule

For the graduation project UI, use only project-owned SCA flow:

```text
POST /projects/{project_id}/analyze
GET  /projects/{project_id}/status/sca
GET  /projects/{project_id}/sca/latest
```

Use this only as a supporting read endpoint:

```text
GET /sca/scan/{scan_id}
```

Do not use this for normal UI scan creation:

```text
POST /sca/scan
```
