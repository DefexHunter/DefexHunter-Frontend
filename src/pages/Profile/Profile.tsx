import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import './Profile.css';
import { userService } from '../../services/userService';
import { useAuth } from '../../context/useAuth';
import { validateImageSignature } from '../../utils/fileSignatureValidator';
import { FiUser, FiShield } from 'react-icons/fi';
import { FaUser } from 'react-icons/fa';
import { useSecureAvatar } from '../../hooks/useSecureAvatar';
import { getUsernameValidationMessage } from '../../utils/accountValidation';

function Profile() {
    const { user, refreshUser, login, logout, setUser, avatarCacheBust, bustAvatarCache } = useAuth();
    const location = useLocation();
    const routeSuccess = (location.state as { success?: string } | null)?.success;
    const [username, setUsername] = useState('');
    const [usernameTouched, setUsernameTouched] = useState(false);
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
    const usernameValidationMessage = getUsernameValidationMessage(username);
    const isUsernameChanged = username.trim() !== user?.username;
    const canSaveUsername = isUsernameChanged && !usernameValidationMessage && usernameStatus !== 'saving';

    const handleUsernameSave = async () => {
        setUsernameTouched(true);
        if (!canSaveUsername) return;
        setUsernameStatus('saving');
        setUsernameError(null);
        try {
            const updated = await userService.updateProfile({ username: username.trim() });
            setUser({ ...user, ...updated });
            await refreshUser();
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
            const rawMessage = err instanceof Error ? err.message : 'Failed to update password';
            const msg = rawMessage.toLowerCase().includes('github authentication')
                ? 'This account uses GitHub authentication only.'
                : rawMessage;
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

                {routeSuccess && (
                    <div className="content-card profile-route-success" role="status">
                        {routeSuccess}
                    </div>
                )}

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
                            <div className="profile-input-field-wrapper">
                                <label className="profile-form-label">Username</label>
                                <input
                                    type="text"
                                    value={username}
                                    onChange={(e) => {
                                        setUsername(e.target.value);
                                        setUsernameTouched(true);
                                        setUsernameStatus('idle');
                                        setUsernameError(null);
                                    }}
                                    onBlur={() => setUsernameTouched(true)}
                                    placeholder="New username"
                                    className="input"
                                    aria-invalid={Boolean(usernameTouched && usernameValidationMessage)}
                                    aria-describedby="profile-username-warning"
                                />
                            </div>

                            <button
                                className="btn-primary btn-full-width"
                                onClick={() => void handleUsernameSave()}
                                disabled={!canSaveUsername}
                            >
                                {usernameStatus === 'saving' ? 'Saving...' : 'Save Username'}
                            </button>

                            <div className="profile-message-slot">
                                {usernameTouched && usernameValidationMessage && (
                                    <p id="profile-username-warning" className="error-text">{usernameValidationMessage}</p>
                                )}
                                {!usernameValidationMessage && !isUsernameChanged && (
                                    <p id="profile-username-warning" className="profile-field-hint">Enter a different username to save changes.</p>
                                )}
                                {usernameError && <p className="error-text">{usernameError}</p>}
                                {usernameStatus === 'saved' && <p className="success-text">Username updated</p>}
                            </div>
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
                                    <label className="profile-form-label">Current Password</label>
                                    <input
                                        type="password"
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        placeholder="••••••••"
                                        className="input"
                                    />
                                </div>
                                <div className="profile-input-field-wrapper">
                                    <label className="profile-form-label">New Password</label>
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
                            
                            <div className="profile-message-slot">
                                {passwordError && <p className="error-text">{passwordError}</p>}
                                {passwordStatus === 'saved' && <p className="success-text">Password updated successfully.</p>}
                            </div>
                        </div>
                    </div>


                </div>

            </main>
        </div>
    );
}

export default Profile;
