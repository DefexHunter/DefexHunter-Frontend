import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import { useAuth } from '../../context/AuthContext';
import './NewProject.css';

const BASE_URL = 'http://localhost:8000/api/v1';
const GITHUB_CB_KEY = 'github_oauth_result';

function openGitHubIntegrationPopup(): Promise<void> {
    return new Promise((resolve, reject) => {
        localStorage.removeItem(GITHUB_CB_KEY);

        const width = 600;
        const height = 700;
        const left = window.screenX + (window.outerWidth - width) / 2;
        const top = window.screenY + (window.outerHeight - height) / 2;

        const popup = window.open(
            `${BASE_URL}/auth/github`,
            'github-integration',
            `width=${width},height=${height},left=${left},top=${top}`,
        );

        if (!popup) {
            reject(new Error('Popup was blocked. Please allow popups for this site.'));
            return;
        }

        let done = false;

        function finish(success: boolean, error?: string) {
            if (done) return;
            done = true;
            clearInterval(poll);
            localStorage.removeItem(GITHUB_CB_KEY);
            if (success) resolve();
            else reject(new Error(error ?? 'GitHub connection was cancelled.'));
        }

        const poll = setInterval(() => {
            const raw = localStorage.getItem(GITHUB_CB_KEY);
            if (raw) {
                try {
                    const parsed = JSON.parse(raw);
                    if ('error' in parsed) finish(false, parsed.error);
                    else finish(true);
                } catch {
                    finish(false, 'Failed to parse OAuth result.');
                }
                return;
            }
            if (popup.closed) {
                const finalRaw = localStorage.getItem(GITHUB_CB_KEY);
                if (finalRaw) {
                    try {
                        const parsed = JSON.parse(finalRaw);
                        if ('error' in parsed) finish(false, parsed.error);
                        else finish(true);
                    } catch {
                        finish(false, 'Failed to parse OAuth result.');
                    }
                } else {
                    finish(false, 'GitHub connection was cancelled.');
                }
            }
        }, 300);
    });
}

function ConnectRepository() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const [isConnected, setIsConnected] = useState(() => !!user?.github_id);
    const [isConnecting, setIsConnecting] = useState(false);
    const [connectError, setConnectError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedRepo, setSelectedRepo] = useState<string | null>(null);

    const repositories = [
        { id: '1', name: 'company/ecommerce-platform', visibility: 'Private', updated: '2 hours ago', commits: '1,247 commits' },
        { id: '2', name: 'company/mobile-banking-app', visibility: 'Private', updated: '5 hours ago', commits: '892 commits' },
        { id: '3', name: 'company/analytics-dashboard', visibility: 'Public', updated: '1 day ago', commits: '654 commits' },
    ];

    const filteredRepos = repositories.filter(r =>
        r.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const validationSteps = [
        { label: 'OAuth Authentication', message: 'Successfully authenticated' },
        { label: 'Repository Access', message: 'Access granted' },
        { label: 'Permissions Verified', message: 'All permissions validated' },
    ];

    const handleConnectGitHub = async () => {
        setIsConnecting(true);
        setConnectError(null);
        try {
            await openGitHubIntegrationPopup();
            setIsConnected(true);
        } catch (err: unknown) {
            setConnectError(err instanceof Error ? err.message : 'Connection failed.');
        } finally {
            setIsConnecting(false);
        }
    };

    const handleConnect = () => {
        if (!selectedRepo) return;
        navigate('/project');
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <div className="cr-wrapper">

                    {/* Header */}
                    <div className="cr-header">
                        <button className="cr-back-btn" onClick={() => navigate('/project/new')}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M19 12H5M12 19l-7-7 7-7" />
                            </svg>
                            Back
                        </button>
                        <div>
                            <h1 className="cr-title">Connect Repository</h1>
                            <p className="cr-subtitle">Link your GitHub repository for analysis</p>
                        </div>
                    </div>

                    {/* Step indicator */}
                    <div className="cr-steps">
                        <div className={`cr-step ${isConnected ? 'cr-step-done' : 'cr-step-active'}`}>
                            <div className="cr-step-circle">{isConnected ? '✓' : '1'}</div>
                            <span>Connect GitHub</span>
                        </div>
                        <div className="cr-step-line" />
                        <div className={`cr-step ${isConnected ? 'cr-step-active' : 'cr-step-idle'}`}>
                            <div className="cr-step-circle">2</div>
                            <span>Select Repository</span>
                        </div>
                    </div>

                    {/* ── Step 1: Connect GitHub ── */}
                    {!isConnected && (
                        <div className="cr-connect-card">
                            <div className="cr-github-icon">
                                <svg viewBox="0 0 98 96" width="52" height="52" xmlns="http://www.w3.org/2000/svg">
                                    <path fillRule="evenodd" clipRule="evenodd" d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6-10.839-1.141-22.243-5.378-22.243-24.283 0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.571 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0z" fill="currentColor" />
                                </svg>
                            </div>
                            <h2 className="cr-connect-title">Connect Your GitHub Account</h2>
                            <p className="cr-connect-desc">
                                Authenticate with GitHub to import your repositories and enable continuous monitoring and automated commit scanning.
                            </p>

                            <div className="cr-connect-features">
                                <div className="cr-feature-item">
                                    <span className="cr-feature-icon">🔒</span>
                                    <span>Secure OAuth 2.0 authentication</span>
                                </div>
                                <div className="cr-feature-item">
                                    <span className="cr-feature-icon">📂</span>
                                    <span>Access to all your repositories</span>
                                </div>
                                <div className="cr-feature-item">
                                    <span className="cr-feature-icon">🔄</span>
                                    <span>Automated commit scanning</span>
                                </div>
                            </div>

                            {connectError && (
                                <div className="cr-error-msg">{connectError}</div>
                            )}

                            <button
                                className="cr-github-btn"
                                onClick={handleConnectGitHub}
                                disabled={isConnecting}
                            >
                                {isConnecting ? (
                                    <>
                                        <span className="cr-spinner" />
                                        Connecting…
                                    </>
                                ) : (
                                    <>
                                        <svg viewBox="0 0 98 96" width="20" height="20" xmlns="http://www.w3.org/2000/svg">
                                            <path fillRule="evenodd" clipRule="evenodd" d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6-10.839-1.141-22.243-5.378-22.243-24.283 0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.571 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0z" fill="currentColor" />
                                        </svg>
                                        Authenticate with GitHub
                                    </>
                                )}
                            </button>
                        </div>
                    )}

                    {/* ── Step 2: Select Repository ── */}
                    {isConnected && (
                        <>
                            {/* Connected badge */}
                            <div className="cr-connected-badge">
                                <span className="cr-connected-dot" />
                                <svg viewBox="0 0 98 96" width="18" height="18" xmlns="http://www.w3.org/2000/svg">
                                    <path fillRule="evenodd" clipRule="evenodd" d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6-10.839-1.141-22.243-5.378-22.243-24.283 0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.571 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0z" fill="currentColor" />
                                </svg>
                                GitHub connected successfully
                            </div>

                            {/* Repo selection card */}
                            <div className="np-card">
                                <div className="cr-repo-header">
                                    <div>
                                        <h3 className="cr-repo-title">Select Repository</h3>
                                        <p className="cr-repo-subtitle">Choose the repository you want to analyze</p>
                                    </div>
                                    <span className="badge-blue">{filteredRepos.length} repos</span>
                                </div>

                                <input
                                    type="text"
                                    className="np-input"
                                    placeholder="Search by name or organization..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />

                                <div className="repo-list">
                                    {filteredRepos.map(repo => (
                                        <div
                                            key={repo.id}
                                            className={`repo-item ${selectedRepo === repo.id ? 'selected' : ''}`}
                                            onClick={() => setSelectedRepo(repo.id)}
                                        >
                                            <div className="repo-info">
                                                <div className="repo-name">{repo.name}</div>
                                                <div className="repo-meta">
                                                    <span className={`repo-visibility ${repo.visibility.toLowerCase()}`}>
                                                        {repo.visibility}
                                                    </span>
                                                    &nbsp;•&nbsp;Updated {repo.updated}&nbsp;•&nbsp;{repo.commits}
                                                </div>
                                            </div>
                                            <div className={`cr-radio ${selectedRepo === repo.id ? 'cr-radio-checked' : ''}`}>
                                                {selectedRepo === repo.id && <div className="cr-radio-dot" />}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Validation */}
                            {selectedRepo && (
                                <div className="np-card">
                                    <h3 className="cr-repo-title" style={{ marginBottom: '1rem' }}>Connection Validation</h3>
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
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}

export default ConnectRepository;

