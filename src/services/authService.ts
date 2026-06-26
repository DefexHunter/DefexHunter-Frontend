import type { AuthUser, TokenResponse, RefreshResponse } from '../types';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const API_ORIGIN = viteEnv.VITE_API_BASE_URL || 'http://localhost:8000';
const BASE_URL = `${API_ORIGIN}/api/v1`;

// ── Access token management ────────────────────────────────────────
export function getAccessToken(): string | null {
    return localStorage.getItem('access_token');
}

export function setAccessToken(token: string | null): void {
    if (token) {
        localStorage.setItem('access_token', token);
    } else {
        localStorage.removeItem('access_token');
    }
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

// Kept for backward compatibility if referenced elsewhere
export const GITHUB_CONNECT_CB_KEY = 'github_connect_result';

type GitHubAuthUrlResponse = {
    authorization_url: string;
};

/**
 * Redirects the main window directly to GitHub OAuth login.
 */
export function loginWithGitHub(): void {
    window.location.href = `${BASE_URL}/auth/github`;
}

/**
 * Exchanges a temporary OAuth code for the actual JWT tokens.
 * Makes a secure POST request to the backend exchange-code endpoint.
 */
export async function exchangeGitHubCode(code: string): Promise<TokenResponse> {
    const res = await fetch(`${BASE_URL}/auth/oauth/result`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
        credentials: 'include', // Crucial for receiving secure cookies
    });

    if (!res.ok) throw new Error(await parseError(res));

    return await res.json() as TokenResponse;
}

/**
 * Redirects the main window to the GitHub account-linking flow.
 * Requires the user to already be authenticated.
 */
export async function connectGitHub(): Promise<void> {
    let token = getAccessToken() ?? await refreshAccessToken();
    if (!token) {
        throw new Error('Session expired. Please log in again.');
    }

    let res = await fetch(`${BASE_URL}/auth/github/connect/authorize`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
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
                'Content-Type': 'application/json',
            },
            credentials: 'include',
        });
    }

    if (!res.ok) {
        throw new Error(await parseError(res));
    }

    const data = await res.json() as GitHubAuthUrlResponse;
    window.location.href = data.authorization_url;
}

/**
 * Disconnects/unlinks GitHub from the current authenticated user's profile.
 */
export async function disconnectGitHub(): Promise<AuthUser> {
    let token = getAccessToken() ?? await refreshAccessToken();
    if (!token) {
        throw new Error('Session expired. Please log in again.');
    }

    let res = await fetch(`${BASE_URL}/auth/github/disconnect`, {
        method: 'DELETE',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        credentials: 'include',
    });

    if (res.status === 401) {
        token = await refreshAccessToken();
        if (!token) {
            throw new Error('Session expired. Please log in again.');
        }
        res = await fetch(`${BASE_URL}/auth/github/disconnect`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            credentials: 'include',
        });
    }

    if (!res.ok) {
        throw new Error(await parseError(res));
    }

    return await res.json() as AuthUser;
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
