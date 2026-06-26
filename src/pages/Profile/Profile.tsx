import { useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import './Profile.css';
import { userService } from '../../services/userService';
import { useAuth } from '../../context/useAuth';
import { validateImageSignature } from '../../utils/fileSignatureValidator';
import { FiUser, FiShield } from 'react-icons/fi';
import { FaUser } from 'react-icons/fa';
import { useSecureAvatar } from '../../hooks/useSecureAvatar';
import { useLocation } from 'react-router-dom';
import { connectGitHub } from '../../services/authService';

function Profile() {
    const { user, refreshUser, login, logout, setUser, avatarCacheBust, bustAvatarCache } = useAuth();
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
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // GitHub Integration States
    const [githubStatus, setGithubStatus] = useState<'idle' | 'processing'>('idle');
    const [githubError, setGithubError] = useState<string | null>(null);
    const [githubSuccess, setGithubSuccess] = useState<string | null>(null);

    const location = useLocation();

    useEffect(() => {
        const state = location.state as { success?: string } | null;
        if (state?.success) {
            setGithubSuccess(state.success);
            // clear state so it doesn't reappear on reload
            window.history.replaceState({}, document.title);
        }
    }, [location.state]);

    const handleConnectGitHub = async () => {
        setGithubStatus('processing');
        setGithubError(null);
        setGithubSuccess(null);
        try {
            await connectGitHub();
        } catch (err: unknown) {
            setGithubStatus('idle');
            setGithubError(err instanceof Error ? err.message : 'Failed to connect GitHub.');
        }
    };



    useEffect(() => {
        if (user?.username) {
            setUsername(user.username);
        }
    }, [user]);

    const avatarUrl = useMemo(
        () => userService.resolveAvatarUrl(user?.profile_picture_url ?? undefined, avatarCacheBust),
        [user?.profile_picture_url, avatarCacheBust]
    );

    const { secureSrc } = useSecureAvatar(avatarUrl);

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

        // Validate magic bytes/signature
        const isValidSignature = await validateImageSignature(file);
        if (!isValidSignature) {
            setAvatarStatus('error');
            setAvatarError('Invalid file content. The file is not a valid image format.');
            return;
        }

        // Optimistic preview
        const previewUrl = URL.createObjectURL(file);
        setAvatarPreview(previewUrl);

        try {
            const updated = await userService.uploadAvatar(file);
            setUser(updated);
            bustAvatarCache();
            await refreshUser();
            setAvatarStatus('idle');
            setAvatarPreview(null);
        } catch (err) {
            setAvatarStatus('error');
            const msg = err instanceof Error ? err.message : 'Failed to upload avatar';
            setAvatarError(msg);
            setAvatarPreview(null);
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

                <div className="content-card profile-hero-card">
                    {/* Background wave decoration */}
                    <div className="profile-hero-waves">
                        <svg viewBox="0 0 1440 200" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">
                            <path d="M0,96 C240,144 480,144 720,96 C960,48 1200,48 1440,96 L1440,200 L0,200 Z" fill="var(--bg-main)" opacity="0.4" />
                            <path d="M0,128 C280,176 560,112 840,144 C1120,176 1280,144 1440,128 L1440,200 L0,200 Z" fill="var(--bg-main)" opacity="0.6" />
                            <path d="M0,160 C320,120 640,180 960,150 C1280,120 1360,170 1440,160 L1440,200 L0,200 Z" fill="var(--bg-main)" opacity="0.9" />
                        </svg>
                    </div>

                    <div className="profile-hero-content">
                        {/* Decorative concentric tilted frames */}
                        <div className="avatar-frame-container">
                            <div className="avatar-frame-tilted frame-1"></div>
                            <div className="avatar-frame-tilted frame-2"></div>
                            <div className="avatar-frame-tilted frame-3"></div>
                            
                            <div className="profile-avatar-square" onClick={handleAvatarClick} title="Click to change avatar">
                                {avatarPreview ? (
                                    <img src={avatarPreview} alt="Preview" />
                                ) : (avatarUrl && secureSrc) ? (
                                    <img src={secureSrc} alt="Avatar" />
                                ) : (
                                    <div className="avatar-placeholder-wrapper">
                                        <FaUser className="avatar-placeholder-icon" />
                                    </div>
                                )}
                                <div className="avatar-hover-overlay">
                                    <span>Upload</span>
                                </div>
                            </div>
                        </div>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/gif,image/webp"
                            style={{ display: 'none' }}
                            onChange={e => { void handleAvatarChange(e); }}
                        />
                        {avatarStatus === 'uploading' && <span className="avatar-upload-status">Uploading...</span>}
                        {avatarError && <span className="error-text">{avatarError}</span>}

                        <h2 className="profile-display-name">{user.username}</h2>
                        {user.email && <p className="profile-display-email">{user.email}</p>}
                        
                        <div className="profile-status-badge-container">
                            <span className="status-badge active">● Active</span>
                        </div>
                    </div>
                </div>

                <div className="profile-forms-grid">
                    {/* Update Username Card */}
                    <div className="content-card profile-form-card">
                        <div className="profile-card-title-row">
                            <FiUser className="profile-card-icon" />
                            <h3>Update Username</h3>
                        </div>
                        
                        <div className="profile-form-group">
                            <label className="profile-form-label">Entry Identifier</label>
                            <div className="profile-input-with-button">
                                <input
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    placeholder="New username"
                                    className="input"
                                />
                                <button 
                                    className="btn-primary" 
                                    onClick={() => void handleUsernameSave()} 
                                    disabled={usernameStatus === 'saving'}
                                >
                                    {usernameStatus === 'saving' ? 'Saving...' : 'Save'}
                                </button>
                            </div>
                            {usernameError && <p className="error-text">{usernameError}</p>}
                            {usernameStatus === 'saved' && <p className="success-text">Username updated</p>}
                        </div>
                    </div>

                    {/* Change Password / Security Protocol Card */}
                    <div className="content-card profile-form-card">
                        <div className="profile-card-title-row">
                            <FiShield className="profile-card-icon" />
                            <h3>Security Protocol</h3>
                        </div>
                        
                        <div className="profile-form-group">
                            <div className="profile-inputs-row">
                                <div className="profile-input-field-wrapper">
                                    <label className="profile-form-label">Current Key</label>
                                    <input
                                        type="password"
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        placeholder="••••••••"
                                        className="input"
                                    />
                                </div>
                                <div className="profile-input-field-wrapper">
                                    <label className="profile-form-label">New Cipher</label>
                                    <input
                                        type="password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="New key"
                                        className="input"
                                    />
                                </div>
                            </div>
                            
                            <button 
                                className="btn-primary btn-full-width" 
                                onClick={() => void handlePasswordSave()} 
                                disabled={passwordStatus === 'saving'}
                            >
                                {passwordStatus === 'saving' ? 'Saving...' : 'Update Password'}
                            </button>
                            
                            {passwordError && <p className="error-text">{passwordError}</p>}
                            {passwordStatus === 'saved' && <p className="success-text">Password updated successfully.</p>}
                        </div>
                    </div>

                    {/* GitHub Integration Card */}
                    <div className="content-card profile-form-card">
                        <div className="profile-card-title-row">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: '8px', verticalAlign: 'middle' }}>
                                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.335-1.755-1.335-1.755-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                            </svg>
                            <h3>GitHub Integration</h3>
                        </div>
                        
                        <div className="profile-form-group">
                            {user.github_id ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.75rem',
                                        background: 'rgba(16, 185, 129, 0.1)',
                                        border: '1px solid rgba(16, 185, 129, 0.2)',
                                        padding: '0.75rem 1rem',
                                        borderRadius: '8px',
                                        color: '#10b981',
                                        fontWeight: '500',
                                    }}>
                                        <span style={{ fontSize: '1.2rem' }}>✓</span>
                                        <span>Linked to GitHub ID: {user.github_id}</span>
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <p className="profile-form-label" style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.4' }}>
                                        Link your GitHub account to directly select and analyze your repositories.
                                    </p>
                                    <button 
                                        className="btn-primary btn-full-width" 
                                        style={{ background: '#24292e' }}
                                        onClick={() => void handleConnectGitHub()}
                                        disabled={githubStatus === 'processing'}
                                    >
                                        {githubStatus === 'processing' ? 'Connecting...' : 'Connect GitHub Account'}
                                    </button>
                                </div>
                            )}
                            
                            {githubError && <p className="error-text" style={{ marginTop: '0.75rem' }}>{githubError}</p>}
                            {githubSuccess && <p className="success-text" style={{ marginTop: '0.75rem' }}>{githubSuccess}</p>}
                        </div>
                    </div>
                </div>

            </main>
        </div>
    );
}

export default Profile;
