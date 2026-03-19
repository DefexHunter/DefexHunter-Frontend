import './Navbar.css'

import ThemeToggle from '../common/ThemeToggle';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';

function Navbar() {
    const navigate = useNavigate();
    const { isAuthenticated } = useAuth();

    return (
        <nav className="navbar">
            <div className="navbar-container">
                {/* Logo Section */}
                <div className="navbar-logo" onClick={() => { void navigate('/'); }}>
                    <div className="logo-placeholder" style={{ width: 32, height: 32, background: 'var(--primary)', borderRadius: 8 }}></div>
                    <span className="logo-text">DefexHunter</span>
                </div>

                {/* Action Buttons */}
                <div className="navbar-actions">
                    <ThemeToggle />
                    {!isAuthenticated && (
                        <>
                            <button className="btn-login" onClick={() => { void navigate('/login'); }}>Login</button>
                            <button className="btn-get-started" onClick={() => { void navigate('/signup'); }}>Get Started</button>
                        </>
                    )}
                </div>
            </div>
        </nav>
    )
}

export default Navbar
