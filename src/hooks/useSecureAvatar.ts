import { useEffect, useState } from 'react';
import { API_ORIGIN } from '../services/apiClient';
import { getAccessToken, getCurrentProfilePictureUrl, refreshAccessToken } from '../services/authService';

function isBackendUrl(url: string): boolean {
    try {
        return new URL(url).origin === new URL(API_ORIGIN).origin;
    } catch {
        return false;
    }
}

function addUniqueUrl(urls: string[], url: string): void {
    if (!urls.includes(url)) {
        urls.push(url);
    }
}

const secureAvatarCache = new Map<string, string>();
const MAX_CACHED_AVATARS = 4;

function getCachedSecureAvatar(avatarUrl: string | null | undefined): string | null {
    if (!avatarUrl) return null;
    return secureAvatarCache.get(avatarUrl) ?? null;
}

function setCachedSecureAvatar(avatarUrl: string, objectUrl: string): void {
    const previousObjectUrl = secureAvatarCache.get(avatarUrl);
    if (previousObjectUrl && previousObjectUrl !== objectUrl) {
        URL.revokeObjectURL(previousObjectUrl);
    }
    secureAvatarCache.set(avatarUrl, objectUrl);

    while (secureAvatarCache.size > MAX_CACHED_AVATARS) {
        const oldestKey = secureAvatarCache.keys().next().value;
        if (!oldestKey || oldestKey === avatarUrl) return;
        const oldestObjectUrl = secureAvatarCache.get(oldestKey);
        if (oldestObjectUrl) {
            URL.revokeObjectURL(oldestObjectUrl);
        }
        secureAvatarCache.delete(oldestKey);
    }
}

export function useSecureAvatar(avatarUrl: string | null | undefined) {
    const [secureSrc, setSecureSrc] = useState<string | null>(() => getCachedSecureAvatar(avatarUrl));
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [hasError, setHasError] = useState<boolean>(false);

    useEffect(() => {
        setHasError(false);

        if (!avatarUrl) {
            setSecureSrc(null);
            setIsLoading(false);
            return;
        }

        const cachedSrc = getCachedSecureAvatar(avatarUrl);
        if (cachedSrc) {
            setSecureSrc(cachedSrc);
        }

        if (!isBackendUrl(avatarUrl)) {
            setSecureSrc(avatarUrl);
            setIsLoading(false);
            return;
        }

        let isMounted = true;

        const fetchSecureImage = async () => {
            setIsLoading(true);
            setHasError(false);

            const handleError = (message: string) => {
                console.error('Error fetching secure avatar:', message);
                if (isMounted) {
                    setHasError(true);
                    if (!getCachedSecureAvatar(avatarUrl)) {
                        setSecureSrc(null);
                    }
                }
            };

            try {
                let token = getAccessToken();
                if (!token) {
                    token = await refreshAccessToken();
                }

                if (!token) {
                    handleError('No authentication token available');
                    return;
                }

                const headers: HeadersInit = {
                    Authorization: `Bearer ${token}`,
                };

                const urlsToTry: string[] = [];
                addUniqueUrl(urlsToTry, getCurrentProfilePictureUrl());
                addUniqueUrl(urlsToTry, avatarUrl);
                let lastFailureStatus: number | null = null;

                for (const url of urlsToTry) {
                    let response = await fetch(url, { headers, cache: 'no-store' });

                    if (response.status === 401) {
                        token = await refreshAccessToken();
                        if (!token) {
                            handleError('Session is expired');
                            return;
                        }
                        response = await fetch(url, {
                            headers: {
                                Authorization: `Bearer ${token}`,
                            },
                            cache: 'no-store',
                        });
                    }

                    if (response.status === 404) {
                        lastFailureStatus = response.status;
                        continue;
                    }

                    if (!response.ok) {
                        lastFailureStatus = response.status;
                        continue;
                    }

                    const blob = await response.blob();
                    if (isMounted) {
                        const objectUrl = URL.createObjectURL(blob);
                        setCachedSecureAvatar(avatarUrl, objectUrl);
                        setSecureSrc(objectUrl);
                    }
                    return;
                }

                if (isMounted) {
                    if (lastFailureStatus && lastFailureStatus !== 404) {
                        setHasError(true);
                    }
                    if (!getCachedSecureAvatar(avatarUrl)) {
                        setSecureSrc(null);
                    }
                }
            } catch (err) {
                console.error('Error fetching secure avatar:', err);
                if (isMounted) {
                    setHasError(true);
                    if (!getCachedSecureAvatar(avatarUrl)) {
                        setSecureSrc(null);
                    }
                }
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        };

        void fetchSecureImage();

        return () => {
            isMounted = false;
        };
    }, [avatarUrl]);

    return { secureSrc, isLoading, hasError };
}
