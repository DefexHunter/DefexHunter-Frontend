import { NavLink } from 'react-router-dom';
import ThemeToggle from '../common/ThemeToggle';
import './Sidebar.css';

/* Add to Sidebar.css content indirectly via view/replace or just assume it works with style prop, 
   but let's update the file if we can. Actually, I'll just use the existing Sidebar.css file if I could.
   Since I can't edit Sidebar.css easily without reading it (I only read Sidebar.tsx), 
   I used inline styles for the NavLink, but let's add a Hover effect if possible or just rely on standard cursor pointer.
   The user-profile usually has hover styles. 
   
   Wait, I am in Sidebar.tsx. I should check if I need to edit Sidebar.css.
   Let's just leave it with the NavLink wrapper which handles the click.
*/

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
                <NavLink to="/profile" className="user-profile-link" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div className="user-profile">
                        <div className="avatar">JD</div>
                        <div className="user-info">
                            <span className="user-name">John Doe</span>
                            <span className="user-role">Security Admin</span>
                        </div>
                    </div>
                </NavLink>
                <ThemeToggle />
            </div>
        </aside>
    );
}

export default Sidebar;
