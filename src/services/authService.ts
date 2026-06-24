import type { AuthUser, TokenResponse, RefreshResponse } from '../types';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const API_ORIGIN = viteEnv.VITE_API_BASE_URL || 'http://localhost:8000';
const BASE_URL = `${API_ORIGIN}/api/v1`;

// ── In-memory access token ────────────────────────────────────────
let _accessToken: string | null = null;

export function getAccessToken(): string | null {
    return _accessToken;
}

export function setAccessToken(token: string | null): void {
    _accessToken = token;
}

// ── Helpers ───────────────────────────────────────────────────────
async function parseError(res: Response): Promise<string> {
    if (res.status === 413) {
        return 'File is too large (maximum size 5MB).';
    }
    try {
        const body = await res.json() as { detail?: unknown; error?: unknown; message?: unknown };
        const detail = body.detail ?? body.error ?? body.message;
        if (Array.isArray(detail)) {
            return detail.map((err: unknown) => {
                if (typeof err === 'string') return err;
                if (typeof err === 'number' || typeof err === 'boolean') return String(err);
                if (err && typeof err === 'object') {
                    const e = err as Record<string, unknown>;
                    if (typeof e.msg === 'string') return e.msg;
                    if (typeof e.message === 'string') return e.message;
                    return JSON.stringify(err);
                }
                return 'An error occurred';
            }).join('\n');
        }
        if (typeof detail === 'string') return detail;
        if (detail) return JSON.stringify(detail);
        return `Request failed (${res.status})`;
    } catch {
        return `Request failed (${res.status})`;
    }
}

// ── Signup ────────────────────────────────────────────────────────
export async function signup(username: string, password: string): Promise<TokenResponse> {
    const res = await fetch(`${BASE_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
    });

    if (!res.ok) throw new Error(await parseError(res));

    const data: TokenResponse = await res.json() as TokenResponse;
    setAccessToken(data.access_token);
    localStorage.setItem('refresh_token', data.refresh_token);
    return data;
}

// ── Login ─────────────────────────────────────────────────────────
export async function login(username: string, password: string): Promise<TokenResponse> {
    const res = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
    });

    if (!res.ok) throw new Error(await parseError(res));

    const data: TokenResponse = await res.json() as TokenResponse;
    setAccessToken(data.access_token);
    localStorage.setItem('refresh_token', data.refresh_token);
    return data;
}

// ── Refresh ───────────────────────────────────────────────────────
export async function refreshAccessToken(): Promise<string | null> {
    const refresh_token = localStorage.getItem('refresh_token');
    if (!refresh_token) return null;

    const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token }),
    });

    if (!res.ok) {
        localStorage.removeItem('refresh_token');
        setAccessToken(null);
        return null;
    }

    const data: RefreshResponse = await res.json() as RefreshResponse;
    setAccessToken(data.access_token);
    return data.access_token;
}

// ── Get current user ──────────────────────────────────────────────
export async function fetchCurrentUser(): Promise<AuthUser | null> {
    const token = getAccessToken();
    if (!token) return null;

    const res = await fetch(`${BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 401) {
        // Try to refresh
        const newToken = await refreshAccessToken();
        if (!newToken) return null;

        const retryRes = await fetch(`${BASE_URL}/auth/me`, {
            headers: { Authorization: `Bearer ${newToken}` },
        });
        if (!retryRes.ok) return null;
        return await retryRes.json() as AuthUser;
    }

    if (!res.ok) return null;
    return await res.json() as AuthUser;
}

// ── Logout ────────────────────────────────────────────────────────
export async function logout(): Promise<void> {
    const refresh_token = localStorage.getItem('refresh_token');

    if (refresh_token) {
        try {
            await fetch(`${BASE_URL}/auth/logout`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token }),
            });
        } catch {
            // ignore network errors on logout
        }
    }

    setAccessToken(null);
    localStorage.removeItem('refresh_token');
}

// ── GitHub OAuth ──────────────────────────────────────────────────

// localStorage key the popup writes to so the main window can read it
const GITHUB_CB_KEY = 'github_oauth_result';

// localStorage key for the GitHub connect (link account) popup
export const GITHUB_CONNECT_CB_KEY = 'github_connect_result';

type GitHubAuthUrlResponse = {
    authorization_url: string;
};

/**
 * Opens GitHub OAuth in a popup.
 *
 * Flow:
 * 1. Popup opens → user authorises on GitHub.
 * 2. Backend redirects popup to /auth/callback?access_token=…&refresh_token=…
 * 3. AuthCallback.tsx (in the popup) writes tokens to localStorage under
 *    GITHUB_CB_KEY and closes itself.
 * 4. This function polls localStorage until it sees the key, then resolves.
 */
export function loginWithGitHub(): Promise<{ access_token: string; refresh_token: string }> {
    return new Promise((resolve, reject) => {
        // Clean up any stale result from a previous attempt
        localStorage.removeItem(GITHUB_CB_KEY);

        const width = 600;
        const height = 700;
        const left = window.screenX + (window.outerWidth - width) / 2;
        const top  = window.screenY + (window.outerHeight - height) / 2;

        const popup = window.open(
            '/oauth-loading.html',
            'github-oauth',
            `width=${width},height=${height},left=${left},top=${top}`,
        );

        if (!popup) {
            reject(new Error('Popup was blocked. Please allow popups for this site and try again.'));
            return;
        }

        popup.location.href = `${BASE_URL}/auth/github`;

        let done = false;

        function finish(result: { access_token: string; refresh_token: string } | { error: string }) {
            if (done) return;
            done = true;
            clearInterval(poll);
            localStorage.removeItem(GITHUB_CB_KEY);

            if ('error' in result) {
                reject(new Error(result.error));
            } else {
                setAccessToken(result.access_token);
                localStorage.setItem('refresh_token', result.refresh_token);
                resolve(result);
            }
        }

        // Poll localStorage for the result written by AuthCallback in the popup
        const poll = setInterval(() => {
            // Always check localStorage first — popup may have written and closed in same tick
            const raw = localStorage.getItem(GITHUB_CB_KEY);
            if (raw) {
                try {
                    finish(JSON.parse(raw) as { access_token: string; refresh_token: string } | { error: string });
                } catch {
                    finish({ error: 'Failed to parse OAuth result.' });
                }
                return;
            }

            // Only declare cancellation if popup is closed AND localStorage is still empty
            if (popup.closed) {
                // One final read to avoid a race between the write and the close
                const finalRaw = localStorage.getItem(GITHUB_CB_KEY);
                if (finalRaw) {
                    try {
                        finish(JSON.parse(finalRaw) as { access_token: string; refresh_token: string } | { error: string });
                    } catch {
                        finish({ error: 'Failed to parse OAuth result.' });
                    }
                } else {
                    finish({ error: 'GitHub sign-in was cancelled.' });
                }
            }
        }, 300);
    });
}

/**
 * Exchanges a temporary OAuth code for the actual JWT tokens.
 * Makes a secure POST request to the backend exchange-code endpoint.
 */
export async function exchangeGitHubCode(code: string): Promise<TokenResponse> {
    const res = await fetch(`${BASE_URL}/auth/github/exchange-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
    });

    if (!res.ok) throw new Error(await parseError(res));

    return await res.json() as TokenResponse;
}

/**
 * Opens the GitHub account-linking flow in a popup.
 * Requires the user to already be authenticated.
 * The backend endpoint /auth/github/connect links GitHub to the existing account.
 *
 * Flow:
 * 1. Popup opens → user authorises on GitHub.
 * 2. Backend redirects popup to /auth/callback?connected=true  (or ?error=…)
 * 3. AuthCallback.tsx detects window.name === 'github-connect', writes result
 *    to localStorage under GITHUB_CONNECT_CB_KEY, then closes the popup.
 * 4. This function polls localStorage until it sees the key, then resolves.
 */
export function connectGitHub(): Promise<void> {
    return new Promise((resolve, reject) => {
        localStorage.removeItem(GITHUB_CONNECT_CB_KEY);

        const width = 600;
        const height = 700;
        const left = window.screenX + (window.outerWidth - width) / 2;
        const top  = window.screenY + (window.outerHeight - height) / 2;

        const popup = window.open(
            '/oauth-loading.html',
            'github-connect',
            `width=${width},height=${height},left=${left},top=${top}`,
        );

        if (!popup) {
            reject(new Error('Popup was blocked. Please allow popups for this site and try again.'));
            return;
        }

        const startPopup = async (): Promise<void> => {
            let token = getAccessToken() ?? await refreshAccessToken();
            if (!token) {
                throw new Error('Session expired. Please log in again.');
            }

            let res = await fetch(`${BASE_URL}/auth/github/connect/authorize`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
                credentials: 'include',
            });

            if (res.status === 401) {
                token = await refreshAccessToken();
                if (!token) {
                    throw new Error('Session expired. Please log in again.');
                }
                res = await fetch(`${BASE_URL}/auth/github/connect/authorize`, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    credentials: 'include',
                });
            }

            if (!res.ok) {
                throw new Error(await parseError(res));
            }

            const data = await res.json() as GitHubAuthUrlResponse;
            popup.location.href = data.authorization_url;
        };

        void startPopup().catch((err: unknown) => {
            popup.close();
            reject(err instanceof Error ? err : new Error('GitHub connection failed.'));
        });

        let done = false;

        function finish(result: { connected: true } | { error: string }) {
            if (done) return;
            done = true;
            clearInterval(poll);
            localStorage.removeItem(GITHUB_CONNECT_CB_KEY);

            if ('error' in result) {
                reject(new Error(result.error));
            } else {
                resolve();
            }
        }

        const poll = setInterval(() => {
            const raw = localStorage.getItem(GITHUB_CONNECT_CB_KEY);
            if (raw) {
                try {
                    finish(JSON.parse(raw) as { connected: true } | { error: string });
                } catch {
                    finish({ error: 'Failed to parse connect result.' });
                }
                return;
            }

            if (popup?.closed) {
                const finalRaw = localStorage.getItem(GITHUB_CONNECT_CB_KEY);
                if (finalRaw) {
                    try {
                        finish(JSON.parse(finalRaw) as { connected: true } | { error: string });
                    } catch {
                        finish({ error: 'Failed to parse connect result.' });
                    }
                } else {
                    finish({ error: 'GitHub connection was cancelled.' });
                }
            }
        }, 300);
    });
}

// ── Init / restore session on page load ──────────────────────────
export async function initAuth(): Promise<AuthUser | null> {
    const refresh_token = localStorage.getItem('refresh_token');
    if (!refresh_token) return null;

    const newToken = await refreshAccessToken();
    if (!newToken) return null;

    return fetchCurrentUser();
}

/**
 * Updates the authenticated user's username.
 * @param username New username
 */
export async function updateUsername(username: string): Promise<AuthUser> {
    const token = getAccessToken();
    if (!token) throw new Error('Not authenticated');

    const res = await fetch(`${BASE_URL}/auth/me`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username }),
    });

    if (res.status === 401) {
        const newToken = await refreshAccessToken();
        if (!newToken) throw new Error('Session expired');
        const retry = await fetch(`${BASE_URL}/auth/me`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${newToken}`,
            },
            body: JSON.stringify({ username }),
        });
        if (!retry.ok) throw new Error(await parseError(retry));
        return await retry.json() as AuthUser;
    }

    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as AuthUser;
}

/**
 * Changes the authenticated user's password.
 * @param current_password Current password
 * @param new_password New password
 */
export async function changePassword(current_password: string, new_password: string): Promise<void> {
    const token = getAccessToken();
    if (!token) throw new Error('Not authenticated');

    const res = await fetch(`${BASE_URL}/auth/me/password`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ current_password, new_password }),
    });

    if (res.status === 401) {
        const newToken = await refreshAccessToken();
        if (!newToken) throw new Error('Session expired');
        const retry = await fetch(`${BASE_URL}/auth/me/password`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${newToken}`,
            },
            body: JSON.stringify({ current_password, new_password }),
        });
        if (!retry.ok) throw new Error(await parseError(retry));
        return;
    }

    if (!res.ok) throw new Error(await parseError(res));
}

/**
 * Uploads a new profile picture for the authenticated user.
 * @param file Image file
 */
export async function uploadProfilePicture(file: File): Promise<AuthUser> {
    const token = getAccessToken();
    if (!token) throw new Error('Not authenticated');

    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`${BASE_URL}/auth/me/profile-picture`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
    });

    if (res.status === 401) {
        const newToken = await refreshAccessToken();
        if (!newToken) throw new Error('Session expired');
        const retry = await fetch(`${BASE_URL}/auth/me/profile-picture`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${newToken}` },
            body: formData,
        });
        if (!retry.ok) throw new Error(await parseError(retry));
        return await retry.json() as AuthUser;
    }

    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as AuthUser;
}

/**
 * Returns the full URL for a profile picture, given its relative URL.
 * @param relativeUrl Relative URL of the profile picture
 */
export function getProfilePictureUrl(relativeUrl?: string | null): string | null {
    if (!relativeUrl) return null;
    // If relative (starts with /), prepend origin of backend
    if (relativeUrl.startsWith('http')) return relativeUrl;
    const base = BASE_URL.replace(/\/api\/v1$/, '');
    return `${base}${relativeUrl}`;
}
