import './Home.css'
import Navbar from '../../components/layout/Navbar'

function Home() {
  return (
    <div className="app">
      <Navbar />
      <main className="main-content">
        <section className="hero-section">
          <div className="hero-content">
            <h1 className="hero-title">Detect. Analyze. Protect.</h1>
            <p className="hero-description">
              Monitor vulnerabilities in real-time with ML-powered risk scoring and comprehensive asset management for your entire infrastructure.
            </p>
            <div className="hero-actions">
              <button className="btn-primary">Start Monitoring</button>
              <button className="btn-secondary">Learn More</button>
            </div>
          </div>
          <div className="hero-visual">
            <img src="/logo.png" alt="DefexHunter Radar" className="hero-logo" />
          </div>
        </section>
      </main>
    </div>
  )
}

export default Home
