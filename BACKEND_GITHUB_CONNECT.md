# GitHub Connect — Root Cause & Fix (Resolved)

## Status: ✅ Fixed (both frontend and backend)

---

## Root Cause

The `/auth/github/connect` endpoint used `Depends(get_current_user)` which
requires an `Authorization: Bearer <token>` **request header**.

However, this endpoint is opened via a **browser popup window** — not a
`fetch()` / `XMLHttpRequest` call. A browser redirect (popup navigation) cannot
set custom headers. So every popup open hit the endpoint with no Authorization
header and FastAPI's `HTTPBearer` dependency immediately returned:

```json
{"detail": "Not authenticated"}
```

---

## What Was Changed in the Backend

### `GET /auth/github/connect`

| Before | After |
|---|---|
| `Depends(get_current_user)` — reads `Authorization: Bearer` header | Removed entirely |
| `Request` parameter | Removed entirely |
| ❌ Failed for popup navigation | ✅ Works for popup navigation |

**New behaviour:**
1. Accepts `access_token: str = Query(...)` — the frontend passes it as `?access_token=eyJ...`
2. Manually validates the JWT, checks token type, loads the user from DB
3. Checks if GitHub is already linked
4. Embeds the token in a signed HMAC state: `connect:<token>`
5. Redirects to GitHub OAuth using `GITHUB_CONNECT_REDIRECT_URI`

### `GET /auth/github/connect/callback`

**No changes needed.** This endpoint was already correct:
- Extracts the token from the HMAC state
- Decodes it to get the user
- Calls `connect_github()` to link the GitHub identity
- Redirects popup to `http://localhost:5173/auth/callback?connected=true`

---

## What Was Changed in the Frontend

### `AuthCallback.tsx`

Updated to handle **two distinct popup types** by checking `window.name`:

| `window.name` | Set by | Expects from backend | Writes to localStorage |
|---|---|---|---|
| `github-oauth` | Login/Signup popup | `?access_token=...&refresh_token=...` | `github_oauth_result` |
| `github-connect` | Connect popup | `?connected=true` or `?error=...` | `github_connect_result` |

Previously the callback only handled the `github-oauth` case. The `github-connect`
case was added so the connect popup correctly signals success/failure to the main
window.

---

## Complete Flow (Final)

```
User clicks "Connect to GitHub"
    │
    ▼
Frontend opens popup:
    GET /api/v1/auth/github/connect?access_token=eyJ...
    (window.name = 'github-connect')
    │
    ▼
Backend: validates JWT from query param, loads user,
         builds state = HMAC("connect:eyJ..."),
         redirects → GitHub OAuth
    │
    ▼
GitHub: user authorises
    │
    ▼
Backend callback:
    GET /api/v1/auth/github/connect/callback?code=...&state=...
    validates HMAC state, extracts token, loads user,
    links github_id to user in DB
    │
    ▼
Backend redirects popup to:
    http://localhost:5173/auth/callback?connected=true
    │
    ▼
AuthCallback.tsx (in popup):
    window.name === 'github-connect' → detected
    writes { connected: true } to localStorage["github_connect_result"]
    closes popup
    │
    ▼
Main window (ConnectRepository.tsx):
    polls localStorage → sees github_connect_result
    calls refreshUser() → user.github_id is now populated
    UI transitions to Step 2 "Select Repository"
```

---

## Environment Variables Used

```env
GITHUB_CLIENT_ID=Ov23lifdasi2WGcWZ2hJ
GITHUB_CLIENT_SECRET=4a276ce87c8e941ea96f0261d5fc0e802d35d4dd
GITHUB_REDIRECT_URI=http://localhost:8000/api/v1/auth/github/callback
GITHUB_CONNECT_REDIRECT_URI=http://localhost:8000/api/v1/auth/github/connect/callback
```

`GITHUB_CONNECT_REDIRECT_URI` is used for the connect flow (not `GITHUB_REDIRECT_URI`).
