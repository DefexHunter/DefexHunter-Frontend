import { useState } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import './Settings.css';

function Settings() {
    const [activeTab, setActiveTab] = useState('Users');

    // Mock Users Data
    const users = [
        { id: 1, name: 'John Smith', email: 'john.smith@company.com', role: 'Developer', dept: 'Engineering', status: 'Active', avatarBg: '#6366f1' },
        { id: 2, name: 'Sarah Johnson', email: 'sarah.johnson@company.com', role: 'Admin', dept: 'Security', status: 'Active', avatarBg: '#6366f1' },
        { id: 3, name: 'Michael Chen', email: 'michael.chen@company.com', role: 'QA', dept: 'Quality', status: 'Active', avatarBg: '#6366f1' },
    ];

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="page-header-row">
                    <div>
                        <h1 className="page-title">Settings & Administration</h1>
                        <p className="page-subtitle">Manage users, roles, permissions, and system configuration</p>
                    </div>
                    <div className="header-controls">
                        <button className="btn-primary-sm" style={{ background: '#6366f1' }}>Save Changes</button>
                        <div className="icon-btn">🔔</div>
                        <div className="user-icon"></div>
                    </div>
                </header>

                {/* Tabs Top Bar */}
                <div className="settings-nav-bar">
                    {['Users', 'Roles & Permissions', 'Fuzzy Rules', 'Notifications'].map(tab => (
                        <button
                            key={tab}
                            className={`settings-tab-btn ${activeTab === tab ? 'active' : ''}`}
                            onClick={() => setActiveTab(tab)}
                        >
                            {tab}
                        </button>
                    ))}
                </div>

                {/* Users Tab Content */}
                {activeTab === 'Users' && (
                    <div className="fade-in">
                        <div className="content-card">
                            <div className="card-header-flex">
                                <h3>User Management</h3>
                                <button className="btn-primary-sm">+ Add User</button>
                            </div>

                            <div className="projects-table-container">
                                <table className="projects-table settings-table">
                                    <thead>
                                        <tr>
                                            <th>User</th>
                                            <th>Role</th>
                                            <th>Department</th>
                                            <th>Status</th>
                                            <th style={{ textAlign: 'right' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {users.map(user => (
                                            <tr key={user.id}>
                                                <td>
                                                    <div className="user-cell">
                                                        <div className="user-avatar-small" style={{ backgroundColor: user.avatarBg }}></div>
                                                        <div className="user-info">
                                                            <span className="user-name">{user.name}</span>
                                                            <span className="user-email">{user.email}</span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className={`role-badge ${user.role.toLowerCase()}`}>{user.role}</span>
                                                </td>
                                                <td>{user.dept}</td>
                                                <td>
                                                    <span className="status-badge active">{user.status}</span>
                                                </td>
                                                <td style={{ textAlign: 'right' }}>
                                                    <button className="btn-text" style={{ marginRight: '1rem', color: '#6366f1' }}>Edit</button>
                                                    <button className="btn-text" style={{ color: '#ef4444' }}>Delete</button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Roles Grid Snapshot (Partial for visual match) */}
                        <div className="roles-grid">
                            <div className="content-card">
                                <div className="card-header-flex">
                                    <h3>Administrator</h3>
                                    <span className="role-count">3 users</span>
                                </div>
                                <div className="perm-row">
                                    <span>Manage Users</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                                <div className="perm-row">
                                    <span>Edit System Settings</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                                <div className="perm-row">
                                    <span>View All Projects</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                            </div>
                            <div className="content-card">
                                <div className="card-header-flex">
                                    <h3>Developer</h3>
                                    <span className="role-count">12 users</span>
                                </div>
                                <div className="perm-row">
                                    <span>Create Projects</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                                <div className="perm-row">
                                    <span>Run Analysis</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                                <div className="perm-row">
                                    <span>Generate Reports</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                            </div>
                            <div className="content-card">
                                <div className="card-header-flex">
                                    <h3>QA Engineer</h3>
                                    <span className="role-count">5 users</span>
                                </div>
                                <div className="perm-row">
                                    <span>View Reports</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                                <div className="perm-row">
                                    <span>Export Data</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                                <div className="perm-row">
                                    <span>View Metrics</span>
                                    <div className="toggle-switch active"></div>
                                </div>
                            </div>
                        </div>

                        {/* Fuzzy Logic Section */}
                        <div className="content-card">
                            <div className="card-header-flex">
                                <h3>Fuzzy Logic Configuration</h3>
                                <button className="btn-primary-sm">+ Add Rule</button>
                            </div>

                            <div className="fuzzy-rule-item">
                                <div className="rule-icon">🟦</div>
                                <div className="rule-content">
                                    <strong>High Risk Threshold</strong>
                                </div>
                                <span className="status-text active">Active</span>
                            </div>
                            <div className="fuzzy-rule-item">
                                <div className="rule-icon">🟦</div>
                                <div className="rule-content">
                                    <strong>Medium Risk Threshold</strong>
                                    <p className="light-text">ML Probability 40-70% OR Cyclomatic Complexity 10-20</p>
                                </div>
                                <span className="status-text active">Active</span>
                            </div>
                            <div className="fuzzy-rule-item">
                                <div className="rule-icon">🟦</div>
                                <div className="rule-content">
                                    <strong>Low Risk Threshold</strong>
                                    <p className="light-text">ML Probability 40% AND Cyclomatic Complexity 10</p>
                                </div>
                                <span className="status-text active">Active</span>
                            </div>
                        </div>

                        {/* Notifications Preview */}
                        <div className="content-card">
                            <h3>Notification Preferences</h3>
                            <div className="notif-row">
                                <div className="notif-info">
                                    <strong>High Risk Module Detected</strong>
                                    <p className="light-text">Receive alerts when high risk modules are identified</p>
                                </div>
                                <div className="toggle-switch active"></div>
                            </div>
                            <div className="notif-row">
                                <div className="notif-info">
                                    <strong>Analysis Complete</strong>
                                    <p className="light-text">Get notified when project analysis finishes</p>
                                </div>
                                <div className="toggle-switch active"></div>
                            </div>
                            <div className="notif-row">
                                <div className="notif-info">
                                    <strong>Weekly Summary Report</strong>
                                    <p className="light-text">Receive weekly summary of all analyzed projects</p>
                                </div>
                                <div className="toggle-switch active"></div>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}

export default Settings;
