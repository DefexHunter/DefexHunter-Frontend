import type { AuthUser } from '../types';
import {
    fetchCurrentUser,
    updateUsername,
    changePassword,
    uploadProfilePicture,
    getProfilePictureUrl,
} from './authService';

export interface UpdatePasswordPayload {
    current_password: string;
    new_password: string;
}

export interface UpdateProfilePayload {
    username: string;
}

export const userService = {
    getCurrentUser: async (): Promise<AuthUser | null> => fetchCurrentUser(),

    updateProfile: async ({ username }: UpdateProfilePayload): Promise<AuthUser> => updateUsername(username),

    updatePassword: async ({ current_password, new_password }: UpdatePasswordPayload): Promise<void> =>
        changePassword(current_password, new_password),

    uploadAvatar: async (file: File): Promise<AuthUser> => uploadProfilePicture(file),

    resolveAvatarUrl: (relativeUrl?: string | null, cacheBust?: number | string): string | null => {
        const baseUrl = getProfilePictureUrl(relativeUrl);
        if (!baseUrl) return null;
        if (cacheBust === undefined) return baseUrl;
        const joiner = baseUrl.includes('?') ? '&' : '?';
        return `${baseUrl}${joiner}v=${cacheBust}`;
    },
};
