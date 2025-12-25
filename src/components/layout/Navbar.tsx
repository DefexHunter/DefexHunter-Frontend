import './Navbar.css'

function Navbar() {
    return (
        <nav className="navbar">
            <div className="navbar-container">
                {/* Logo Section */}
                <div className="navbar-logo">
                    <img src="/logo.png" alt="DefexHunter Logo" className="logo-icon" />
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
                    <button className="btn-login">Login</button>
                    <button className="btn-get-started">Get Started</button>
                </div>
            </div>
        </nav>
    )
}

export default Navbar
