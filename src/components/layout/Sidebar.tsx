import { NavLink } from 'react-router-dom';
import ThemeToggle from '../common/ThemeToggle';
import './Sidebar.css';

function Sidebar() {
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
                    <NavLink to="/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                        <span className="nav-icon">⚙️</span>
                        Settings
                    </NavLink>
                </div>
            </nav>

            <div className="sidebar-footer">
                <ThemeToggle />
                <div className="user-profile">
                    <div className="avatar">JD</div>
                    <div className="user-info">
                        <span className="user-name">John Doe</span>
                        <span className="user-role">Security Admin</span>
                    </div>
                </div>
            </div>
        </aside>
    );
}

export default Sidebar;
