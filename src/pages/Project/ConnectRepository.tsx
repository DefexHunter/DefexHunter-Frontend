import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../../components/layout/Navbar';
import './NewProject.css';

function ConnectRepository() {
    const navigate = useNavigate();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedRepo, setSelectedRepo] = useState<string | null>(null);

    // Mock Repositories
    const repositories = [
        { id: '1', name: 'company/ecommerce-platform', visibility: 'Private', updated: '2 hours ago', commits: '1,247 commits' },
        { id: '2', name: 'company/mobile-banking-app', visibility: 'Private', updated: '5 hours ago', commits: '892 commits' },
        { id: '3', name: 'company/analytics-dashboard', visibility: 'Public', updated: '1 day ago', commits: '654 commits' },
    ];

    const validationSteps = [
        { label: 'OAuth Authentication', status: 'success', message: 'Successfully authenticated' },
        { label: 'Repository Access', status: 'success', message: 'Access granted' },
        { label: 'Permissions Verified', status: 'success', message: 'All permissions validated' },
    ];

    const handleConnect = () => {
        if (!selectedRepo) return;
        // Simulate connection
        navigate('/project');
    };

    return (
        <div className="page-container">
            <Navbar />
            <div className="new-project-container no-padding-top">
                <div className="content-wrapper">
                    {/* Header */}
                    <header className="np-header">
                        <div className="np-breadcrumb">
                            <span className="back-arrow" onClick={() => navigate('/project/new')}>←</span>
                            <div>
                                <h1 className="np-title">Connect Repository</h1>
                                <p className="np-subtitle">Link your code repository for analysis</p>
                            </div>
                        </div>
                    </header>

                    {/* Main Card: Intro */}
                    <div className="np-card highlight-card centered">
                        <div className="icon-box large">🔗</div>
                        <h2>Connect Your GitHub Repository</h2>
                        <p>Authenticate with GitHub to start analyzing your code repositories</p>
                    </div>

                    {/* GitHub Platform */}
                    <div className="np-section">
                        <div className="platform-single-container">
                            <div className="platform-card-single active">
                                <div className="platform-icon github">
                                    <svg viewBox="0 0 98 96" width="64" height="64" xmlns="http://www.w3.org/2000/svg"><path fillRule="evenodd" clipRule="evenodd" d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6-10.839-1.141-22.243-5.378-22.243-24.283 0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.571 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0z" fill="#181717" /></svg>
                                </div>
                                <h3>GitHub</h3>
                                <p>Connect your GitHub account to import and analyze your repositories</p>
                                <button className="btn-primary full-width large-btn" style={{ marginTop: '1.5rem' }}>Authenticate with GitHub</button>
                            </div>
                        </div>
                    </div>

                    {/* Repository Selection */}
                    <div className="np-card">
                        <h3>Select Repository</h3>
                        <p className="section-label">Search Repositories</p>
                        <input
                            type="text"
                            className="np-input"
                            placeholder="Search by name or organization..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />

                        <div className="repo-list">
                            {repositories.map(repo => (
                                <div
                                    key={repo.id}
                                    className={`repo-item ${selectedRepo === repo.id ? 'selected' : ''}`}
                                    onClick={() => setSelectedRepo(repo.id)}
                                >
                                    <div className="repo-info">
                                        <div className="repo-name">{repo.name}</div>
                                        <div className="repo-meta">
                                            {repo.visibility} • Updated {repo.updated} • {repo.commits}
                                        </div>
                                    </div>
                                    <div className={`checkbox ${selectedRepo === repo.id ? 'checked' : ''}`}></div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Validation */}
                    {selectedRepo && (
                        <div className="np-card">
                            <h3>Connection Validation</h3>
                            <div className="validation-list">
                                {validationSteps.map((step, index) => (
                                    <div key={index} className="validation-item success">
                                        <div className="status-icon">✓</div>
                                        <div className="step-content">
                                            <div className="step-label">{step.label}</div>
                                            <div className="step-message">{step.message}</div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <button
                                className="btn-primary full-width large-btn"
                                onClick={handleConnect}
                            >
                                Connect Repository
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default ConnectRepository;
