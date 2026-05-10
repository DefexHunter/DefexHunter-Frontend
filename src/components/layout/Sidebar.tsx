import { useMemo } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import ThemeToggle from '../common/ThemeToggle';
import { useAuth } from '../../context/AuthContext';
import { userService } from '../../services/userService';
import './Sidebar.css';

function Sidebar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const avatarCacheKey = user?.profile_picture_url ?? undefined;
    const avatarUrl = useMemo(
        () => userService.resolveAvatarUrl(user?.profile_picture_url ?? undefined, avatarCacheKey),
        [user?.profile_picture_url, avatarCacheKey]
    );

    // Generate initials from username (e.g. "ahmed_yosry" → "AY", "john" → "JO")
    const initials = user?.username
        ? user.username.replace(/[^a-zA-Z]/g, ' ').trim().split(/\s+/).map((w: string) => w[0]?.toUpperCase() ?? '').slice(0, 2).join('')
        : '?';

    const displayName = user?.username ?? 'Guest';

    const handleLogout = async (): Promise<void> => {
        await logout();
        // replace: true removes protected pages from history —
        // Back button cannot return to /dashboard after logout
        void navigate('/login', { replace: true });
    };

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <div className="sidebar-logo">
                    <div className="logo-placeholder-sm"></div>
                    <span className="logo-text-sm">DefexHunter</span>
                </div>
            </div>

            <nav className="sidebar-nav">
                <div className="nav-group">
                    <span className="nav-label">Menu</span>
                    <NavLink to="/dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} end>
                        <span className="nav-icon">📊</span>
                        Dashboard
                    </NavLink>
                    <NavLink to="/project" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon">📁</span>
                        Project
                    </NavLink>
                    <NavLink to="/analytics" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon">📈</span>
                        Analytics
                    </NavLink>
                    <NavLink to="/reports" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon">📄</span>
                        Reports
                    </NavLink>
                    <NavLink to="/visual-analyzer" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon">🖼️</span>
                        UML Diagram Analyzer
                    </NavLink>
                    <NavLink to="/textual-analyzer" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon">📝</span>
                        Requirements Review
                    </NavLink>
                </div>
            </nav>

            <div className="sidebar-footer">
                <NavLink to="/profile" className="user-profile-link" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div className="user-profile">
                        <div className="avatar">
                            {avatarUrl ? (
                                <img src={avatarUrl} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                            ) : (
                                initials
                            )}
                        </div>
                        <div className="user-info">
                            <span className="user-name">{displayName}</span>
                        </div>
                    </div>
                </NavLink>
                <ThemeToggle />
                <button
                    onClick={() => { void handleLogout(); }}
                    title="Sign out"
                    style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--text-muted)',
                        fontSize: '1.1rem',
                        padding: '4px 6px',
                        borderRadius: '6px',
                        transition: 'color 0.2s, background 0.2s',
                    }}
                    onMouseEnter={e => {
                        const target = e.currentTarget as HTMLButtonElement;
                        target.style.color = '#ef4444';
                        target.style.background = 'rgba(239,68,68,0.1)';
                    }}
                    onMouseLeave={e => {
                        const target = e.currentTarget as HTMLButtonElement;
                        target.style.color = 'var(--text-muted)';
                        target.style.background = 'none';
                    }}
                >
                    🚪
                </button>
            </div>
        </aside>
    );
}

export default Sidebar;
