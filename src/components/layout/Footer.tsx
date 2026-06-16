import './Footer.css';


function Footer() {
    return (
        <footer className="footer">
            <div className="container footer-bottom">
                <div className="footer-logo">
                    <img className="app-logo app-logo-footer" src="/logo-circle.svg" alt="DefexHunter logo" />
                    <span className="logo-text">DefexHunter</span>
                </div>
                <p>&copy; {new Date().getFullYear()} DefexHunter. All rights reserved.</p>
            </div>
        </footer>
    );
}

export default Footer;
