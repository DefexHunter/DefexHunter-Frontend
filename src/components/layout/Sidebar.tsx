import { useEffect, useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { FiFolder, FiLogOut, FiPieChart, FiUser } from 'react-icons/fi';
import { TbSitemap } from 'react-icons/tb';
import ThemeToggle from '../common/ThemeToggle';
import { useAuth } from '../../context/AuthContext';
import { userService } from '../../services/userService';
import { useSecureAvatar } from '../../hooks/useSecureAvatar';
import './Sidebar.css';

function SrsIcon() {
    return (
        <span className="srs-nav-icon" aria-hidden="true">
            SRS
        </span>
    );
}

function Sidebar() {
    const { user, logout, avatarCacheBust } = useAuth();
    const navigate = useNavigate();

    const avatarUrl = useMemo(
        () => userService.resolveAvatarUrl(user?.profile_picture_url ?? undefined, avatarCacheBust),
        [user?.profile_picture_url, avatarCacheBust]
    );

    const { secureSrc } = useSecureAvatar(avatarUrl);

    const initials = user?.username
        ? user.username.replace(/[^a-zA-Z]/g, ' ').trim().split(/\s+/).map((w: string) => w[0]?.toUpperCase() ?? '').slice(0, 2).join('')
        : '?';

    const displayName = user?.username ?? 'Guest';

    const [isCollapsed, setIsCollapsed] = useState(() => {
        if (typeof window === 'undefined') return false;
        return window.localStorage.getItem('sidebar-collapsed') === 'true';
    });

    useEffect(() => {
        if (typeof document === 'undefined') return;
        document.body.classList.toggle('sidebar-collapsed', isCollapsed);
        window.localStorage.setItem('sidebar-collapsed', String(isCollapsed));
    }, [isCollapsed]);

    const handleLogout = async (): Promise<void> => {
        await logout();
        // replace: true removes protected pages from history —
        // Back button cannot return to /dashboard after logout
        void navigate('/login', { replace: true });
    };

    return (
        <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}>
            <div className="sidebar-header">
                <button
                    type="button"
                    className="sidebar-toggle"
                    onClick={() => setIsCollapsed((prev) => !prev)}
                    aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                >
                    <span className="toggle-line" />
                    <span className="toggle-line" />
                    <span className="toggle-line" />
                </button>
                <div className="sidebar-logo">
                    <img className="app-logo app-logo-sidebar" src="/logo-circle.svg" alt="DefexHunter logo" />
                    <span className="logo-text-sm">DefexHunter</span>
                </div>
            </div>

            <nav className="sidebar-nav">
                <div className="nav-group">
                    <NavLink to="/dashboard" title="Dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} end>
                        <span className="nav-icon"><FiPieChart aria-hidden="true" /></span>
                        <span className="nav-text">Dashboard</span>
                    </NavLink>
                    <NavLink to="/project" title="Project" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon"><FiFolder aria-hidden="true" /></span>
                        <span className="nav-text">Project</span>
                    </NavLink>
                    <NavLink to="/textual-analyzer" title="Requirements Review" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon"><SrsIcon /></span>
                        <span className="nav-text">Requirements Review</span>
                    </NavLink>
                    <NavLink to="/visual-analyzer" title="UML Diagram Analyzer" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon"><TbSitemap aria-hidden="true" /></span>
                        <span className="nav-text">UML Diagram Analyzer</span>
                    </NavLink>
                    <NavLink to="/profile" title="Profile" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon"><FiUser aria-hidden="true" /></span>
                        <span className="nav-text">Profile</span>
                    </NavLink>
                </div>
            </nav>

            <div className="sidebar-footer">
                <NavLink to="/profile" className="user-profile-link" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div className="user-profile">
                        <div className="avatar">
                            {avatarUrl && secureSrc ? (
                                <img src={secureSrc} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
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
                    className="sidebar-signout"
                    onClick={() => { void handleLogout(); }}
                    title="Sign out"
                    aria-label="Sign out"
                >
                    <FiLogOut aria-hidden="true" />
                </button>
            </div>
        </aside>
    );
}

export default Sidebar;
