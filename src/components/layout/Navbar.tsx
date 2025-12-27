import './Navbar.css'

import ThemeToggle from '../common/ThemeToggle';
import { useNavigate } from 'react-router-dom';

function Navbar() {
    const navigate = useNavigate();

    return (
        <nav className="navbar">
            <div className="navbar-container">
                {/* Logo Section */}
                <div className="navbar-logo" onClick={() => navigate('/')}>
                    {/* Placeholder for logo - using a simple div for now if img fails, or keep img */}
                    <div className="logo-placeholder" style={{ width: 32, height: 32, background: 'var(--primary)', borderRadius: 8 }}></div>
                    <span className="logo-text">DefexHunter</span>
                </div>

                {/* Navigation Links */}
                <div className="navbar-links">
                    <a href="#features" className="nav-link">Features</a>
                    <a href="#solutions" className="nav-link">Solutions</a>
                    <a href="#docs" className="nav-link">Docs</a>
                </div>

                {/* Action Buttons */}
                <div className="navbar-actions">
                    <ThemeToggle />
                    <button className="btn-login" onClick={() => navigate('/login')}>Login</button>
                    <button className="btn-get-started" onClick={() => navigate('/signup')}>Get Started</button>
                </div>
            </div>
        </nav>
    )
}

export default Navbar
