import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { AuthUser } from '../types';
import {
    initAuth,
    login as apiLogin,
    signup as apiSignup,
    logout as apiLogout,
    loginWithGitHub,
    fetchCurrentUser,
    setAccessToken,
} from '../services/authService';
import { clearDiagramValidatorCache } from '../utils/diagramValidatorCache';
import { clearRequirementsAnalyzerCache } from '../utils/requirementsAnalyzerCache';

interface AuthContextType {
    user: AuthUser | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    login: (username: string, password: string) => Promise<void>;
    signup: (username: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    loginWithGitHub: () => void;
    setUserFromTokens: (accessToken: string, refreshToken: string) => Promise<void>;
    refreshUser: () => Promise<void>;
    setUser: (u: AuthUser | null) => void;
    avatarCacheBust: number;
    bustAvatarCache: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const AUTH_BOOTSTRAP_TIMEOUT_MS = 8000;

function withAuthBootstrapTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
    return new Promise((resolve) => {
        const timer = window.setTimeout(() => resolve(fallback), AUTH_BOOTSTRAP_TIMEOUT_MS);
        promise
            .then(resolve)
            .catch(() => resolve(fallback))
            .finally(() => window.clearTimeout(timer));
    });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // On mount: try to restore session from stored refresh token
    useEffect(() => {
        void withAuthBootstrapTimeout(initAuth(), null)
            .then((u) => setUser(u))
            .finally(() => setIsLoading(false));
    }, []);

    const login = useCallback(async (username: string, password: string) => {
        await apiLogin(username, password);
        const u = await fetchCurrentUser();
        setUser(u);
    }, []);

    const signup = useCallback(async (username: string, password: string) => {
        await apiSignup(username, password);
        const u = await fetchCurrentUser();
        setUser(u);
    }, []);

    const logout = useCallback(async () => {
        await apiLogout();
        clearDiagramValidatorCache();
        clearRequirementsAnalyzerCache();
        setUser(null);
    }, []);

    const handleLoginWithGitHub = useCallback(() => {
        loginWithGitHub();
    }, []);

    // Called by AuthCallback in Scenario B (main-tab direct navigation)
    const setUserFromTokens = useCallback(async (accessToken: string, refreshToken: string) => {
        setAccessToken(accessToken);
        localStorage.setItem('refresh_token', refreshToken);
        const u = await fetchCurrentUser();
        setUser(u);
    }, []);

    // Re-fetch the current user profile (e.g. after GitHub integration is linked)
    const refreshUser = useCallback(async () => {
        const u = await fetchCurrentUser();
        setUser(u);
    }, []);

    const setUserDirect = useCallback((u: AuthUser | null) => setUser(u), []);

    const [avatarCacheBust, setAvatarCacheBust] = useState(() => Date.now());
    const bustAvatarCache = useCallback(() => {
        setAvatarCacheBust(Date.now());
    }, []);

    return (
        <AuthContext.Provider
            value={{
                user,
                isLoading,
                isAuthenticated: !!user,
                login,
                signup,
                logout,
                loginWithGitHub: handleLoginWithGitHub,
                setUserFromTokens,
                refreshUser,
                setUser: setUserDirect,
                avatarCacheBust,
                bustAvatarCache,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextType {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
    return ctx;
}
