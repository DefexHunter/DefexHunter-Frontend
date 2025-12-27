import { useState, useEffect } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import { userService } from '../../services/userService';
import type { User } from '../../types';
import './Settings.css';

function Settings() {
    const [activeTab, setActiveTab] = useState('profile');
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchUser = async () => {
            setLoading(true);
            try {
                const userData = await userService.getCurrentUser();
                setUser(userData);
            } catch (error) {
                console.error("Failed to fetch user settings:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchUser();
    }, []);

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;

        try {
            // In a real app, collect form data here
            const updated = await userService.updateProfile({
                firstName: user.firstName,
                lastName: user.lastName
            });
            setUser(updated);
            alert("Profile updated successfully!");
        } catch (error) {
            console.error("Failed to update profile:", error);
        }
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="dashboard-header">
                    <h1 className="page-title">Settings</h1>
                </header>

                <div className="settings-container">
                    {/* Settings Sidebar */}
                    <aside className="settings-tabs">
                        <button
                            className={`tab-btn ${activeTab === 'profile' ? 'active' : ''}`}
                            onClick={() => setActiveTab('profile')}
                        >
                            Profile Settings
                        </button>
                        <button
                            className={`tab-btn ${activeTab === 'notifications' ? 'active' : ''}`}
                            onClick={() => setActiveTab('notifications')}
                        >
                            Notifications
                        </button>
                        <button
                            className={`tab-btn ${activeTab === 'security' ? 'active' : ''}`}
                            onClick={() => setActiveTab('security')}
                        >
                            Security & API
                        </button>
                        <button
                            className={`tab-btn ${activeTab === 'billing' ? 'active' : ''}`}
                            onClick={() => setActiveTab('billing')}
                        >
                            Billing & Plans
                        </button>
                    </aside>

                    {/* Content Panel */}
                    <div className="settings-panel">
                        {loading ? (
                            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading settings...</div>
                        ) : (
                            <>
                                {activeTab === 'profile' && user && (
                                    <div className="fade-in">
                                        <h2 className="section-title">Profile Information</h2>
                                        <form className="settings-form" onSubmit={handleSaveProfile}>
                                            <div className="form-row">
                                                <div className="input-group">
                                                    <label className="input-label">First Name</label>
                                                    <input
                                                        type="text"
                                                        className="input-field"
                                                        value={user.firstName}
                                                        onChange={(e) => setUser({ ...user, firstName: e.target.value })}
                                                    />
                                                </div>
                                                <div className="input-group">
                                                    <label className="input-label">Last Name</label>
                                                    <input
                                                        type="text"
                                                        className="input-field"
                                                        value={user.lastName}
                                                        onChange={(e) => setUser({ ...user, lastName: e.target.value })}
                                                    />
                                                </div>
                                            </div>

                                            <div className="input-group full-width">
                                                <label className="input-label">Email Address</label>
                                                <input type="email" className="input-field" value={user.email} disabled />
                                                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                                                    Email changes require verification.
                                                </p>
                                            </div>

                                            <div className="input-group full-width">
                                                <label className="input-label">Bio / Role Description</label>
                                                <textarea
                                                    className="input-field"
                                                    value={user.bio || ''}
                                                    onChange={(e) => setUser({ ...user, bio: e.target.value })}
                                                ></textarea>
                                            </div>

                                            <div className="settings-actions">
                                                <button type="button" className="btn-secondary">Cancel</button>
                                                <button type="submit" className="btn-primary">Save Changes</button>
                                            </div>
                                        </form>
                                    </div>
                                )}

                                {activeTab === 'notifications' && (
                                    <div className="fade-in">
                                        <h2 className="section-title">Notification Preferences</h2>
                                        <div className="settings-form">
                                            <div className="toggle-group">
                                                <div className="toggle-info">
                                                    <h4>Email Alerts</h4>
                                                    <p>Receive email updates for critical threats</p>
                                                </div>
                                                <label className="switch">
                                                    <input type="checkbox" defaultChecked />
                                                    <span className="slider"></span>
                                                </label>
                                            </div>

                                            <div className="toggle-group">
                                                <div className="toggle-info">
                                                    <h4>Weekly Reports</h4>
                                                    <p>Get a weekly summary of system health</p>
                                                </div>
                                                <label className="switch">
                                                    <input type="checkbox" defaultChecked />
                                                    <span className="slider"></span>
                                                </label>
                                            </div>

                                            <div className="toggle-group">
                                                <div className="toggle-info">
                                                    <h4>Browser Push Notifications</h4>
                                                    <p>Real-time alerts in your browser</p>
                                                </div>
                                                <label className="switch">
                                                    <input type="checkbox" />
                                                    <span className="slider"></span>
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {activeTab === 'security' && (
                                    <div className="fade-in">
                                        <h2 className="section-title">Security & API Keys</h2>
                                        <div className="settings-form">
                                            <div className="input-group full-width">
                                                <label className="input-label">Current Password</label>
                                                <input type="password" class className="input-field" placeholder="••••••••" />
                                            </div>

                                            <div className="form-row">
                                                <div className="input-group">
                                                    <label className="input-label">New Password</label>
                                                    <input type="password" class className="input-field" placeholder="••••••••" />
                                                </div>
                                                <div className="input-group">
                                                    <label className="input-label">Confirm New Password</label>
                                                    <input type="password" class className="input-field" placeholder="••••••••" />
                                                </div>
                                            </div>

                                            <div className="content-card" style={{ marginTop: '1rem', background: 'var(--bg-muted)', border: 'none' }}>
                                                <h4>API Key</h4>
                                                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                                                    <input type="text" className="input-field" value="defex_live_8392msk200s..." readOnly style={{ flex: 1, fontFamily: 'monospace' }} />
                                                    <button className="btn-secondary">Copy</button>
                                                </div>
                                                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                                                    Keep this key secret. It provides full access to your account.
                                                </p>
                                            </div>

                                            <div className="settings-actions">
                                                <button type="button" className="btn-primary">Update Security Settings</button>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {activeTab === 'billing' && (
                                    <div className="fade-in">
                                        <h2 className="section-title">Billing</h2>
                                        <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-muted)' }}>
                                            <span style={{ fontSize: '3rem', display: 'block', marginBottom: '1rem' }}>💳</span>
                                            <h3>Free Plan</h3>
                                            <p>You are currently on the free tier.</p>
                                            <button className="btn-primary" style={{ marginTop: '1rem' }}>Upgrade to Pro</button>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}

export default Settings;
