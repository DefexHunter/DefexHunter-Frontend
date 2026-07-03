import type { AuthUser } from '../types';
import {
    updateUsername,
    changePassword,
    uploadProfilePicture,
    getCurrentProfilePictureUrl,
    getProfilePictureUrl,
} from './authService';

export interface UpdatePasswordPayload {
    current_password: string;
    new_password: string;
}

export interface UpdateProfilePayload {
    username: string;
}

interface UserService {
    updateProfile: (payload: UpdateProfilePayload) => Promise<AuthUser>;
    updatePassword: (payload: UpdatePasswordPayload) => Promise<void>;
    uploadAvatar: (file: File) => Promise<AuthUser>;
    resolveAvatarUrl: (relativeUrl?: string | null, cacheBust?: number | string) => string | null;
}

function resolveAvatarUrl(relativeUrl?: string | null, cacheBust?: number | string): string | null {
    const configuredUrl = getProfilePictureUrl(relativeUrl);
    const baseUrl: string = configuredUrl ?? getCurrentProfilePictureUrl();
    if (cacheBust === undefined) return baseUrl;
    const joiner = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${joiner}v=${cacheBust}`;
}

export const userService: UserService = {

    updateProfile: async ({ username }: UpdateProfilePayload): Promise<AuthUser> => updateUsername(username),

    updatePassword: async ({ current_password, new_password }: UpdatePasswordPayload): Promise<void> =>
        changePassword(current_password, new_password),

    uploadAvatar: async (file: File): Promise<AuthUser> => uploadProfilePicture(file),

    resolveAvatarUrl,
};
