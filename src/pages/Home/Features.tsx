import './Features.css';

function Features() {
    const features = [
        {
            icon: '🛡️',
            title: 'Real-time Detection',
            description: 'Continuous monitoring of your digital assets to identify vulnerabilities the moment they appear.'
        },
        {
            icon: '🧠',
            title: 'ML-Powered Analysis',
            description: 'Advanced machine learning algorithms that adapt to new threat patterns and reduce false positives.'
        },
        {
            icon: '📊',
            title: 'Comprehensive Reporting',
            description: 'Detailed insights and actionable reports to help your team prioritize and remediation risks.'
        },
        {
            icon: '🌐',
            title: 'Global Threat Intel',
            description: 'Integrated with global threat feeds to stay ahead of emerging vulnerabilities worldwide.'
        }
    ];

    return (
        <section className="features-section" id="features">
            <div className="container">
                <div className="features-header">
                    <h2 className="features-title">Why DefexHunter?</h2>
                    <p className="features-subtitle">
                        Enterprise-grade security simplified for your organization.
                    </p>
                </div>

                <div className="features-grid">
                    {features.map((feature, index) => (
                        <div key={index} className="feature-card">
                            <div className="feature-icon">{feature.icon}</div>
                            <h3 className="feature-card-title">{feature.title}</h3>
                            <p className="feature-card-desc">{feature.description}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

export default Features;
