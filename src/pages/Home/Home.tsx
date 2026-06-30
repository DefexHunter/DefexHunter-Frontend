import './Home.css'
import Navbar from '../../components/layout/Navbar'
import Features from './Features'
import Footer from '../../components/layout/Footer'
import Loading from '../../components/common/Loading';
import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaArrowRight, FaCheckCircle, FaCodeBranch, FaFileAlt, FaGithub, FaProjectDiagram, FaShieldAlt } from 'react-icons/fa';
import { useAuth } from '../../context/useAuth';

const analysisSteps = [
  {
    title: 'Connect project',
    text: 'Import a GitHub repository, branch, and commit so every result is tied to the exact code snapshot.',
  },
  {
    title: 'Extract metrics',
    text: 'Generate code metrics that expose complexity, size, coupling, and maintainability pressure.',
  },
  {
    title: 'Predict defects',
    text: 'Use ML predictions to rank files by defect probability and reveal risky modules early.',
  },
  {
    title: 'Scan and assess risk',
    text: 'Combine static analysis findings with fuzzy logic scoring for a prioritized remediation view.',
  },
];

const proofItems = [
  { icon: <FaCodeBranch />, label: 'Commit-aware analysis' },
  { icon: <FaShieldAlt />, label: 'SCA risk signals' },
  { icon: <FaFileAlt />, label: 'Export-ready reports' },
];

function Home() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth();
  const startRoute = isAuthenticated ? '/dashboard' : '/signup';
  const connectRoute = isAuthenticated ? '/project/new/connect' : '/login';

  useEffect(() => {
    const revealElements = document.querySelectorAll<HTMLElement>('.home-scroll-reveal');

    if (!('IntersectionObserver' in window)) {
      revealElements.forEach((element) => element.classList.add('home-scroll-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle('home-scroll-visible', entry.isIntersecting);
        });
      },
      {
        threshold: 0.18,
        rootMargin: '0px 0px -10% 0px',
      },
    );

    revealElements.forEach((element) => observer.observe(element));

    return () => observer.disconnect();
  }, []);

  if (isLoading) {
    return <Loading message="Loading content..." />;
  }

  return (
    <div className="home-container">
      <Navbar />

      <main className="home-main-content">
        <section className="home-hero-section">
          <div className="home-hero-bg-glow"></div>
          <div className="home-hero-grid"></div>

          <div className="home-hero-content-wrapper">
            <div className="home-hero-text">
              <div className="home-hero-badge home-scroll-reveal">
                <FaGithub />
                <span>Defect and risk intelligence for GitHub projects</span>
              </div>

              <h1 className="home-hero-title home-scroll-reveal" style={{ '--reveal-delay': '90ms' } as CSSProperties}>
                Find the files that deserve attention before the next release.
              </h1>

              <p className="home-hero-description home-scroll-reveal" style={{ '--reveal-delay': '180ms' } as CSSProperties}>
                DefexHunter brings metrics extraction, ML defect prediction, static code analysis, fuzzy risk assessment,
                and requirements validation into one workflow for engineering teams.
              </p>

              <div className="home-hero-actions home-scroll-reveal" style={{ '--reveal-delay': '270ms' } as CSSProperties}>
                <button className="home-button home-button-primary" disabled={isLoading} onClick={() => { void navigate(startRoute); }}>
                  {isLoading ? 'Checking session' : isAuthenticated ? 'Open Dashboard' : 'Start Analysis'}
                  <FaArrowRight />
                </button>
                <button className="home-button home-button-secondary" disabled={isLoading} onClick={() => { void navigate(connectRoute); }}>
                  {isLoading ? 'Please wait' : isAuthenticated ? 'Connect Repository' : 'Sign In'}
                </button>
              </div>

              <div className="home-proof-strip home-scroll-reveal" style={{ '--reveal-delay': '360ms' } as CSSProperties} aria-label="DefexHunter capabilities">
                {proofItems.map((item) => (
                  <span key={item.label}>{item.icon}{item.label}</span>
                ))}
              </div>
            </div>

            <div className="home-hero-visual home-scroll-reveal" style={{ '--reveal-delay': '180ms' } as CSSProperties} aria-label="DefexHunter product preview">
              <div className="home-radar-shell">
                <div className="home-radar-container">
                  <div className="home-radar-circle home-c1"></div>
                  <div className="home-radar-circle home-c2"></div>
                  <div className="home-radar-circle home-c3"></div>
                  <div className="home-radar-core">
                    <FaShieldAlt />
                  </div>
                  <div className="home-radar-sweep"></div>
                  <div className="home-radar-blip home-blip-1"></div>
                  <div className="home-radar-blip home-blip-2"></div>
                  <div className="home-radar-blip home-blip-3"></div>
                  <div className="home-radar-blip home-blip-4"></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="home-workflow-section">
          <div className="container">
            <div className="home-section-heading home-scroll-reveal">
              <span className="home-section-kicker">Project workflow</span>
              <h2>From repository import to risk-based action.</h2>
              <p>
                The homepage should make the product path obvious: connect code, generate evidence, rank risk, and act on the highest-impact files.
              </p>
            </div>

            <div className="home-workflow-grid">
              {analysisSteps.map((step, index) => (
                <article className="home-workflow-card home-scroll-reveal" style={{ '--reveal-delay': `${index * 100}ms` } as CSSProperties} key={step.title}>
                  <span className="home-workflow-number">0{index + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <Features />

        <section className="home-validators-section">
          <div className="container home-validators-card home-scroll-reveal">
            <div className="home-scroll-reveal">
              <span className="home-section-kicker">Standalone validators</span>
              <h2>Check requirements and diagrams before they become implementation risk.</h2>
              <p>
                Use the textual and visual analyzers independently when you need fast feedback before running a full project analysis.
              </p>
            </div>
            <div className="home-validator-actions home-scroll-reveal" style={{ '--reveal-delay': '140ms' } as CSSProperties}>
              <button className="home-validator-button" onClick={() => { void navigate('/textual-analyzer'); }}>
                <FaCheckCircle /> Requirements validator
              </button>
              <button className="home-validator-button" onClick={() => { void navigate('/visual-analyzer'); }}>
                <FaProjectDiagram /> Diagram validator
              </button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default Home;
