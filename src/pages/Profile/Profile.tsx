import { useState } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import './Profile.css';

function Profile() {
    const [filter, setFilter] = useState('All');

    // Mock User Data
    const user = {
        name: 'John Smith',
        email: 'john.smith@company.com',
        role: 'Developer',
        roleClass: 'role-dev',
        department: 'Engineering',
        joined: 'January 15, 2023',
        location: 'San Francisco, CA',
        status: 'Active',
        avatarColor: '#6366f1' // Using color for avatar placeholder
    };

    // Mock Stats
    const stats = [
        { label: 'Projects Analyzed', value: '12', icon: '📁' },
        { label: 'Reports Generated', value: '47', icon: '📄' },
        { label: 'Issues Resolved', value: '342', icon: '✅' },
        { label: 'Prediction Accuracy', value: '94.2%', icon: '🎯' }
    ];

    // Mock Activity
    const activities = [
        { id: 1, type: 'Report', title: 'Generated ML Prediction Report', desc: 'E-Commerce Platform • 247 modules analyzed', time: '2 hours ago', icon: '📊' },
        { id: 2, type: 'Project', title: 'Analyzed New Project', desc: 'Banking App • Connected from GitHub', time: '5 hours ago', icon: '🚀' },
        { id: 3, type: 'Issue', title: 'Resolved High Risk Module', desc: 'authentication.py • Fixed SQL injection vulnerability', time: '1 day ago', icon: '🛡️' },
        { id: 4, type: 'Report', title: 'Downloaded Full Report', desc: 'Healthcare Portal • PDF format', time: '2 days ago', icon: '⬇️' },
        { id: 5, type: 'Analysis', title: 'Updated Fuzzy Logic Rules', desc: 'Modified complexity thresholds for risk assessment', time: '3 days ago', icon: '⚙️' },
    ];

    const filteredActivities = filter === 'All'
        ? activities
        : activities.filter(a => a.type === filter || (filter === 'Projects' && a.type === 'Project') || (filter === 'Reports' && a.type === 'Report'));

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="page-header-row">
                    <div>
                        <h1 className="page-title">Profile</h1>
                        <p className="page-subtitle">Manage your account information and activity</p>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm">Edit Profile</button>
                        <div className="icon-btn">🔔</div>
                        <div className="user-icon"></div>
                    </div>
                </header>

                {/* Profile Header Card */}
                <div className="content-card profile-header-card">
                    <div className="profile-left-col">
                        <div className="profile-avatar-large">
                            <div className="avatar-gradient"></div>
                        </div>
                        <span className="role-tag">Senior Developer</span>
                    </div>

                    <div className="profile-info-main">
                        <div className="profile-top-row">
                            <div className="profile-name-block">
                                <h2>{user.name}</h2>
                                <p className="profile-email">{user.email}</p>
                            </div>
                            <span className="status-badge active">● {user.status}</span>
                        </div>

                        <div className="profile-details-row">
                            <div className="detail-item">
                                <span className="detail-label">ROLE</span>
                                <span className="detail-val">{user.role}</span>
                            </div>
                            <div className="detail-item">
                                <span className="detail-label">DEPARTMENT</span>
                                <span className="detail-val">{user.department}</span>
                            </div>
                            <div className="detail-item">
                                <span className="detail-label">JOINED</span>
                                <span className="detail-val">{user.joined}</span>
                            </div>
                            <div className="detail-item">
                                <span className="detail-label">LOCATION</span>
                                <span className="detail-val">{user.location}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Stats Row */}
                <div className="metrics-grid">
                    {stats.map((stat, i) => (
                        <div className="metric-card" key={i}>
                            <div className="metric-icon-box-design">
                                {stat.icon}
                            </div>
                            <div className="metric-value-large">{stat.value}</div>
                            <div className="metric-label-sm">{stat.label}</div>
                        </div>
                    ))}
                </div>

                {/* Activity Section */}
                <div className="section-header-row">
                    <h3>Recent Activity</h3>
                    <div className="filter-pills">
                        {['All', 'Projects', 'Reports', 'Analysis'].map(f => (
                            <button
                                key={f}
                                className={`pill-btn ${filter === f ? 'active' : ''}`}
                                onClick={() => setFilter(f)}
                            >
                                {f}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="activity-list-container">
                    {filteredActivities.map(activity => (
                        <div className="activity-row-item" key={activity.id}>
                            <div className="activity-icon-box-sm">
                                {activity.icon}
                            </div>
                            <div className="activity-content">
                                <div className="activity-header-line">
                                    <span className="activity-title">{activity.title}</span>
                                    <span className="activity-time">{activity.time}</span>
                                </div>
                                <div className="activity-sub-line">
                                    {activity.desc}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

            </main>
        </div>
    );
}

export default Profile;
