import './Home.css'
import Navbar from '../../components/layout/Navbar'
import Features from './Features'
import Footer from '../../components/layout/Footer'
import { useNavigate } from 'react-router-dom';

function Home() {
  const navigate = useNavigate();

  return (
    <div className="home-container">
      <Navbar />

      <main className="main-content">
        <section className="hero-section">
          {/* Background Glow */}
          <div className="hero-bg-glow"></div>

          <div className="hero-content-wrapper">
            {/* Text Content */}
            <div className="hero-text">
              <div className="hero-badge">
                <span>NEW</span> v1.0 Release
              </div>

              <h1 className="hero-title">
                Advanced Threat <br />
                <span className="title-highlight">Detection System</span>
              </h1>

              <p className="hero-description">
                Monitor your infrastructure in real-time. DefexHunter uses advanced ML algorithms to detect anomalies and secure your assets before threats materialize.
              </p>

              <div className="hero-actions">
                <button className="btn-primary" onClick={() => navigate('/signup')}>Start Monitoring</button>
                <button className="btn-secondary">View Demo</button>
              </div>
            </div>

            {/* Radar Visual */}
            <div className="hero-visual">
              <div className="radar-container">
                <div className="radar-circle c1"></div>
                <div className="radar-circle c2"></div>
                <div className="radar-circle c3"></div>
                <div className="radar-circle c4"></div>
                <div className="radar-sweep"></div>

                {/* Radar Blips/Points */}
                <div className="radar-blip blip-1"></div>
                <div className="radar-blip blip-2"></div>
                <div className="radar-blip blip-3"></div>
                <div className="radar-blip blip-4"></div>
                <div className="radar-blip blip-5"></div>
                <div className="radar-blip blip-6"></div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <Features />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  )
}

export default Home;
