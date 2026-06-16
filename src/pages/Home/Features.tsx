import './Features.css';
import type { CSSProperties } from 'react';
import { FaChartLine, FaFileAlt, FaRobot, FaShieldAlt } from 'react-icons/fa';

const features = [
    {
        icon: <FaChartLine />,
        title: 'Metrics with engineering context',
        description: 'Understand complexity, size, coupling, and maintainability patterns before reviewing individual files.'
    },
    {
        icon: <FaRobot />,
        title: 'ML defect prediction',
        description: 'Rank files by defect probability so reviews start where defects are most likely to appear.'
    },
    {
        icon: <FaShieldAlt />,
        title: 'Static code analysis signals',
        description: 'Use CodeQL severity and security findings as part of the same risk picture instead of a separate queue.'
    },
    {
        icon: <FaFileAlt />,
        title: 'Downloadable project reports',
        description: 'Export a full report that summarizes ML results, static findings, and fuzzy logic risk assessment.'
    }
];

function Features() {
    return (
        <section className="home-features-section" id="features">
            <div className="container">
                <div className="home-features-header home-scroll-reveal">
                    <span className="home-section-kicker">Core capabilities</span>
                    <h2 className="home-features-title">A cleaner path from analysis output to engineering decisions.</h2>
                    <p className="home-features-subtitle">
                        DefexHunter is not just another report screen. It is organized around prioritization, traceability, and explainable risk.
                    </p>
                </div>

                <div className="home-features-grid">
                    {features.map((feature, index) => (
                        <article
                            key={feature.title}
                            className="home-feature-card home-scroll-reveal"
                            style={{ '--reveal-delay': `${index * 100}ms` } as CSSProperties}
                        >
                            <div className="home-feature-icon">{feature.icon}</div>
                            <h3 className="home-feature-card-title">{feature.title}</h3>
                            <p className="home-feature-card-desc">{feature.description}</p>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}

export default Features;
