import type { User } from '../types';

const MOCK_USER: User = {
    id: "u123",
    firstName: "John",
    lastName: "Doe",
    email: "john.doe@defexhunter.com",
    role: "Senior Security Engineer",
    bio: "Passionate about securing web applications and automated threat detection."
};

export const userService = {
    getCurrentUser: async (): Promise<User> => {
        return new Promise((resolve) => {
            setTimeout(() => resolve(MOCK_USER), 300);
        });
    },

    updateProfile: async (user: Partial<User>): Promise<User> => {
        return new Promise((resolve) => {
            console.log("Simulating profile update:", user);
            const updatedUser = { ...MOCK_USER, ...user };
            setTimeout(() => resolve(updatedUser), 600);
        });
    },

    updateNotifications: async (settings: unknown): Promise<void> => {
        return new Promise((resolve) => {
            console.log("Simulating notification settings update:", settings);
            setTimeout(() => resolve(), 400);
        });
    }
};
