import { useEffect, useState } from 'react';
import { getAccessToken, refreshAccessToken } from '../services/authService';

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

                let response = await fetch(avatarUrl, { headers });

                if (response.status === 401) {
                    token = await refreshAccessToken();
                    if (!token) {
                        handleError('Session is expired');
                        return;
                    }
                    response = await fetch(avatarUrl, {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    });
                }

                if (response.status === 404) {
                    if (isMounted) {
                        setSecureSrc(null);
                    }
                    return;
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
