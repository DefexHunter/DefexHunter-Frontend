import { useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import './Profile.css';
import { userService } from '../../services/userService';
import { useAuth } from '../../context/useAuth';

function Profile() {
    const { user, refreshUser, login, logout, setUser } = useAuth();
    const [username, setUsername] = useState('');
    const [usernameStatus, setUsernameStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [usernameError, setUsernameError] = useState<string | null>(null);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [passwordStatus, setPasswordStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [passwordError, setPasswordError] = useState<string | null>(null);

    const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
    const [avatarStatus, setAvatarStatus] = useState<'idle' | 'uploading' | 'error'>('idle');
    const [avatarError, setAvatarError] = useState<string | null>(null);
    const [avatarCacheBust, setAvatarCacheBust] = useState<number>(() => Date.now());
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (user?.username) {
            setUsername(user.username);
        }
        if (user?.profile_picture_url) {
            setAvatarCacheBust(Date.now());
        }
    }, [user]);

    const avatarUrl = useMemo(
        () => userService.resolveAvatarUrl(user?.profile_picture_url ?? undefined, avatarCacheBust),
        [user?.profile_picture_url, avatarCacheBust]
    );

    const handleUsernameSave = async () => {
        if (!username || username === user?.username) return;
        setUsernameStatus('saving');
        setUsernameError(null);
        try {
            const updated = await userService.updateProfile({ username });
            setUser(updated);
            setUsernameStatus('saved');
        } catch (err) {
            setUsernameStatus('error');
            const msg = err instanceof Error ? err.message : 'Failed to update username';
            setUsernameError(msg);
        }
    };

    const handlePasswordSave = async () => {
        if (!currentPassword || !newPassword) return;
        const usernameForReauth = user?.username;

        setPasswordStatus('saving');
        setPasswordError(null);
        try {
            await userService.updatePassword({ current_password: currentPassword, new_password: newPassword });

            if (usernameForReauth) {
                // Password change revokes existing refresh tokens; immediately rotate tokens via login.
                await login(usernameForReauth, newPassword);
            }

            setPasswordStatus('saved');
            setCurrentPassword('');
            setNewPassword('');
        } catch (err) {
            // If password changed but re-auth fails (network/session issue), force clean auth state.
            if (err instanceof Error && err.message === 'Session expired') {
                await logout();
            }
            setPasswordStatus('error');
            const msg = err instanceof Error ? err.message : 'Failed to update password';
            setPasswordError(msg);
        }
    };

    const handleAvatarClick = () => {
        fileInputRef.current?.click();
    };

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
            setAvatarError('Unsupported file type. Use jpg, png, gif, or webp.');
            return;
        }

        // Optional: 5MB size guard
        if (file.size > 5 * 1024 * 1024) {
            setAvatarError('File is too large. Max 5MB.');
            return;
        }

        setAvatarStatus('uploading');
        setAvatarError(null);

        // Optimistic preview
        const previewUrl = URL.createObjectURL(file);
        setAvatarPreview(previewUrl);

        try {
            const updated = await userService.uploadAvatar(file);
            setUser(updated);
            setAvatarCacheBust(Date.now());
            await refreshUser();
            setAvatarStatus('idle');
        } catch (err) {
            setAvatarStatus('error');
            const msg = err instanceof Error ? err.message : 'Failed to upload avatar';
            setAvatarError(msg);
        } finally {
            URL.revokeObjectURL(previewUrl);
        }
    };

    if (!user) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main">
                    <div className="content-card" style={{ padding: '2rem' }}>
                        <h2>You need to log in to view your profile.</h2>
                    </div>
                </main>
            </div>
        );
    }

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="page-header-row">
                    <div>
                        <h1 className="page-title">Profile</h1>
                        <p className="page-subtitle">Manage your account information</p>
                    </div>
                </header>

                <div className="content-card profile-header-card">
                    <div className="profile-left-col">
                        <div className="profile-avatar-large" onClick={handleAvatarClick} style={{ cursor: 'pointer' }}>
                            {avatarPreview ? (
                                <img src={avatarPreview} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : avatarUrl ? (
                                <img src={avatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                                <div className="avatar-gradient"></div>
                            )}
                        </div>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/gif,image/webp"
                            style={{ display: 'none' }}
                            onChange={e => { void handleAvatarChange(e); }}
                        />
                        {avatarStatus === 'uploading' && <span className="mt-2">Uploading...</span>}
                        {avatarError && <span className="error-text">{avatarError}</span>}
                    </div>

                    <div className="profile-info-main">
                        <div className="profile-top-row">
                            <div className="profile-name-block">
                                <h2>{user.username}</h2>
                                {user.email && <p className="profile-email">{user.email}</p>}
                            </div>
                            <span className="status-badge active">● Active</span>
                        </div>

                        <div className="profile-details-row">
                            <div className="detail-item">
                                <span className="detail-label">ROLE</span>
                                <span className="detail-val">{user.role}</span>
                            </div>
                            <div className="detail-item">
                                <span className="detail-label">JOINED</span>
                                <span className="detail-val">{new Date(user.created_at).toLocaleDateString()}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="content-card" style={{ marginTop: '1.5rem', display: 'grid', gap: '1.5rem' }}>
                    <div>
                        <div className="section-header-row" style={{ marginTop: 0 }}>
                            <h3>Update Username</h3>
                        </div>
                        <div className="form-row">
                            <input
                                type="text"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder="New username"
                                className="input"
                            />
                            <button className="btn-primary" onClick={() => void handleUsernameSave()} disabled={usernameStatus === 'saving'}>
                                {usernameStatus === 'saving' ? 'Saving...' : 'Save'}
                            </button>
                        </div>
                        {usernameError && <p className="error-text">{usernameError}</p>}
                        {usernameStatus === 'saved' && <p className="success-text">Username updated</p>}
                    </div>

                    <div>
                        <div className="section-header-row" style={{ marginTop: 0 }}>
                            <h3>Change Password</h3>
                        </div>
                        <div className="form-row">
                            <input
                                type="password"
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                placeholder="Current password"
                                className="input"
                            />
                            <input
                                type="password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="New password"
                                className="input"
                            />
                            <button className="btn-primary" onClick={() => void handlePasswordSave()} disabled={passwordStatus === 'saving'}>
                                {passwordStatus === 'saving' ? 'Saving...' : 'Update Password'}
                            </button>
                        </div>
                        {passwordError && <p className="error-text">{passwordError}</p>}
                        {passwordStatus === 'saved' && <p className="success-text">Password updated successfully.</p>}
                    </div>
                </div>

            </main>
        </div>
    );
}

export default Profile;
