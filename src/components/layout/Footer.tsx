import './Footer.css';


function Footer() {
    return (
        <footer className="footer">
            <div className="container footer-bottom">
                <div className="footer-logo">
                    <div className="logo-placeholder-sm" style={{ background: 'var(--primary)' }}></div>
                    <span className="logo-text">DefexHunter</span>
                </div>
                <p>&copy; {new Date().getFullYear()} DefexHunter. All rights reserved.</p>
            </div>
        </footer>
    );
}

export default Footer;
