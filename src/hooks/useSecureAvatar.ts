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

export function useSecureAvatar(avatarUrl: string | null | undefined) {
    const [secureSrc, setSecureSrc] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [hasError, setHasError] = useState<boolean>(false);

    useEffect(() => {
        // Reset state immediately on dependency change to prevent rendering old, revoked URLs
        setSecureSrc(null);
        setHasError(false);

        if (!avatarUrl) {
            setIsLoading(false);
            return;
        }

        if (!isBackendUrl(avatarUrl)) {
            setSecureSrc(avatarUrl);
            setIsLoading(false);
            return;
        }

        let objectUrl = '';
        let isMounted = true;

        const fetchSecureImage = async () => {
            setIsLoading(true);
            setHasError(false);

            const handleError = (message: string) => {
                console.error('Error fetching secure avatar:', message);
                if (isMounted) {
                    setHasError(true);
                    setSecureSrc(null);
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
                addUniqueUrl(urlsToTry, avatarUrl);
                addUniqueUrl(urlsToTry, getCurrentProfilePictureUrl());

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
                        continue;
                    }

                    if (!response.ok) {
                        handleError(`Failed to fetch secure image: ${response.status}`);
                        return;
                    }

                    const blob = await response.blob();
                    if (isMounted) {
                        objectUrl = URL.createObjectURL(blob);
                        setSecureSrc(objectUrl);
                    }
                    return;
                }

                if (isMounted) {
                    setSecureSrc(null);
                }
            } catch (err) {
                console.error('Error fetching secure avatar:', err);
                if (isMounted) {
                    setHasError(true);
                    setSecureSrc(null);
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
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
            setSecureSrc(null);
        };
    }, [avatarUrl]);

    return { secureSrc, isLoading, hasError };
}
