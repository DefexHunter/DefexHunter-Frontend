const USERNAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const SPECIAL_CHARACTER_PATTERN = /[^A-Za-z0-9]/;

export function getUsernameValidationMessage(username: string): string | null {
    const trimmed = username.trim();
    if (!trimmed) return 'Username is required.';
    if (trimmed.length < 3) return 'Username must be at least 3 characters.';
    if (trimmed.length > 64) return 'Username must be 64 characters or fewer.';
    if (trimmed !== username) return 'Username cannot start or end with spaces.';
    if (!USERNAME_PATTERN.test(trimmed)) return 'Use only letters, digits, underscores, and hyphens.';
    return null;
}

export function getPasswordValidationMessage(password: string): string | null {
    if (!password) return 'Password is required.';
    if (password.length < 8) return 'Password must be at least 8 characters.';
    if (!/[A-Z]/.test(password)) return 'Password needs at least one uppercase letter.';
    if (!/[a-z]/.test(password)) return 'Password needs at least one lowercase letter.';
    if (!/\d/.test(password)) return 'Password needs at least one digit.';
    if (!SPECIAL_CHARACTER_PATTERN.test(password)) return 'Password needs at least one special character.';
    return null;
}
