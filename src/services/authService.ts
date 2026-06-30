import type { AuthUser, TokenResponse } from '../types';
import {
    API_ORIGIN,
    apiFetch,
    apiJson,
    authenticatedApiFetch,
    authenticatedApiJson,
    getAccessToken,
    getApiUrl,
    getRefreshToken,
    refreshAccessToken,
    setAccessToken,
    setRefreshToken,
    throwApiError,
} from './apiClient';

export { getAccessToken, refreshAccessToken, setAccessToken };

// ── Signup ────────────────────────────────────────────────────────
export async function signup(username: string, password: string): Promise<TokenResponse> {
    const data = await apiJson<TokenResponse>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
    });

    setAccessToken(data.access_token);
    setRefreshToken(data.refresh_token);
    return data;
}

// ── Login ─────────────────────────────────────────────────────────
export async function login(username: string, password: string): Promise<TokenResponse> {
    const data = await apiJson<TokenResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
    });

    setAccessToken(data.access_token);
    setRefreshToken(data.refresh_token);
    return data;
}

// ── Get current user ──────────────────────────────────────────────
export async function fetchCurrentUser(): Promise<AuthUser | null> {
    try {
        const res = await authenticatedApiFetch('/auth/me');
        if (!res.ok) return null;
        return await res.json() as AuthUser;
    } catch {
        return null;
    }
}

// ── Logout ────────────────────────────────────────────────────────
export async function logout(): Promise<void> {
    const refresh_token = getRefreshToken();

    if (refresh_token) {
        try {
            await apiFetch('/auth/logout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token }),
            });
        } catch {
            // ignore network errors on logout
        }
    }

    setAccessToken(null);
    setRefreshToken(null);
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
    window.location.href = getApiUrl('/auth/github');
}

/**
 * Exchanges a temporary OAuth code for the actual JWT tokens.
 * Makes a secure POST request to the backend exchange-code endpoint.
 */
export async function exchangeGitHubCode(code: string): Promise<TokenResponse> {
    return apiJson<TokenResponse>('/auth/oauth/result', {
        method: 'POST',
        body: JSON.stringify({ code }),
        credentials: 'include', // Crucial for receiving secure cookies
    });
}

/**
 * Redirects the main window to the GitHub account-linking flow.
 * Requires the user to already be authenticated.
 */
export async function connectGitHub(): Promise<never> {
    const data = await authenticatedApiJson<GitHubAuthUrlResponse>('/auth/github/connect/authorize', {
        method: 'POST',
        credentials: 'include',
    });

    window.location.href = data.authorization_url;
    return new Promise<never>(() => {
        // Keep the promise pending until the browser leaves the page.
    });
}

/**
 * Disconnects/unlinks GitHub from the current authenticated user's profile.
 */
export async function disconnectGitHub(): Promise<AuthUser> {
    return authenticatedApiJson<AuthUser>('/auth/github/disconnect', {
        method: 'DELETE',
        credentials: 'include',
    });
}

// ── Init / restore session on page load ──────────────────────────
export async function initAuth(): Promise<AuthUser | null> {
    const refresh_token = getRefreshToken();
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
    return authenticatedApiJson<AuthUser>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ username }),
    });
}

/**
 * Changes the authenticated user's password.
 * @param current_password Current password
 * @param new_password New password
 */
export async function changePassword(current_password: string, new_password: string): Promise<void> {
    const res = await authenticatedApiFetch('/auth/me/password', {
        method: 'PUT',
        body: JSON.stringify({ current_password, new_password }),
    });

    if (!res.ok) await throwApiError(res);
}

/**
 * Uploads a new profile picture for the authenticated user.
 * @param file Image file
 */
export async function uploadProfilePicture(file: File): Promise<AuthUser> {
    const formData = new FormData();
    formData.append('file', file);

    return authenticatedApiJson<AuthUser>('/auth/me/profile-picture', {
        method: 'POST',
        body: formData,
    }, { defaultJsonContentType: false });
}

/**
 * Returns the full URL for a profile picture, given its relative URL.
 * @param relativeUrl Relative URL of the profile picture
 */
export function getProfilePictureUrl(relativeUrl?: string | null): string | null {
    if (!relativeUrl) return null;
    // If relative (starts with /), prepend origin of backend
    if (relativeUrl.startsWith('http')) return relativeUrl;
    return `${API_ORIGIN}${relativeUrl}`;
}
