import { useEffect, useState } from 'react';
import { getAccessToken, refreshAccessToken } from '../services/authService';

export function useSecureAvatar(avatarUrl: string | null | undefined) {
    const [secureSrc, setSecureSrc] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [hasError, setHasError] = useState<boolean>(false);

    useEffect(() => {
        if (!avatarUrl) {
            setSecureSrc(null);
            setHasError(false);
            setIsLoading(false);
            return;
        }

        let objectUrl = '';
        let isMounted = true;

        const fetchSecureImage = async () => {
            setIsLoading(true);
            setHasError(false);

            try {
                let token = getAccessToken();
                if (!token) {
                    token = await refreshAccessToken();
                }

                if (!token) {
                    throw new Error('No authentication token available');
                }

                const headers: HeadersInit = {
                    Authorization: `Bearer ${token}`,
                };

                let response = await fetch(avatarUrl, { headers });

                if (response.status === 401) {
                    token = await refreshAccessToken();
                    if (!token) {
                        throw new Error('Session expired');
                    }
                    response = await fetch(avatarUrl, {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    });
                }

                if (!response.ok) {
                    throw new Error(`Failed to fetch secure image: ${response.status}`);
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
        };
    }, [avatarUrl]);

    return { secureSrc, isLoading, hasError };
}
