import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import { useAuth } from '../../context/AuthContext';
import { connectGitHub } from '../../services/authService';
import { getApiErrorMessage } from '../../services/apiClient';
import {
    listGitHubRepos,
    listGitHubBranches,
    createProject,
    runProjectSca,
} from '../../services/projectService';
import type { GitHubRepo, GitHubBranch } from '../../types';
import './NewProject.css';
import Loading from '../../components/common/Loading';


function ConnectRepository() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const isConnected = !!user?.github_id;

    // Step tracking: 'connect' | 'select-repo' | 'select-branch' | 'name' | 'creating'
    const [step, setStep] = useState<'connect' | 'select-repo' | 'select-branch' | 'name' | 'creating'>(
        isConnected ? 'select-repo' : 'connect'
    );

    // GitHub connect
    const [isConnecting, setIsConnecting] = useState(false);
    const [connectError, setConnectError] = useState<string | null>(null);

    // Repos
    const [repos, setRepos] = useState<GitHubRepo[]>([]);
    const [reposLoading, setReposLoading] = useState(false);
    const [reposError, setReposError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);

    // Branches
    const [branches, setBranches] = useState<GitHubBranch[]>([]);
    const [branchesLoading, setBranchesLoading] = useState(false);
    const [branchesError, setBranchesError] = useState<string | null>(null);
    const [selectedBranch, setSelectedBranch] = useState<string>('');
    const [branchDropdownOpen, setBranchDropdownOpen] = useState(false);

    // Project name + create
    const [projectName, setProjectName] = useState('');
    const [createError, setCreateError] = useState<string | null>(null);

    useEffect(() => {
        setCreateError(null);
    }, [selectedRepo?.full_name, selectedBranch, projectName]);

    useEffect(() => {
        if (!branchDropdownOpen) return;

        const handleKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                setBranchDropdownOpen(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [branchDropdownOpen]);

    // Sync step when user becomes connected (e.g. after OAuth popup)
    useEffect(() => {
        if (isConnected && step === 'connect') {
            setStep('select-repo');
        }
    }, [isConnected, step]);

    const loadRepos = useCallback(async () => {
        setReposLoading(true);
        setReposError(null);
        try {
            const data = await listGitHubRepos();
            setRepos(data);
        } catch (err: unknown) {
            setReposError(err instanceof Error ? err.message : 'Failed to load repositories.');
        } finally {
            setReposLoading(false);
        }
    }, []);

    const loadBranches = useCallback(async (fullName: string) => {
        const [owner, repo] = fullName.split('/');
        if (!owner || !repo) {
            setBranches([]);
            setSelectedBranch('');
            return;
        }
        setBranchesLoading(true);
        setBranches([]);
        setSelectedBranch('');
        setBranchesError(null);
        try {
            const data = await listGitHubBranches(owner, repo);
            setBranches(data);
            // Pre-select default branch
            const def = repos.find(r => r.full_name === fullName)?.default_branch;
            if (def && data.some(b => b.name === def)) {
                setSelectedBranch(def);
            } else {
                setSelectedBranch(data[0]?.name ?? '');
            }
        } catch (err: unknown) {
            setBranches([]);
            setBranchesError(getApiErrorMessage(err, 'Failed to load repository branches.', 'github'));
        } finally {
            setBranchesLoading(false);
        }
    }, [repos]);

    // Load repos when step changes to select-repo
    useEffect(() => {
        if (step === 'select-repo') {
            void loadRepos();
        }
    }, [step, loadRepos]);

    // Load branches when a repo is selected
    useEffect(() => {
        if (selectedRepo) {
            void loadBranches(selectedRepo.full_name);
        }
    }, [selectedRepo, loadBranches]);

    const handleConnectGitHub = async () => {
        setIsConnecting(true);
        setConnectError(null);
        try {
            await connectGitHub();
        } catch (err: unknown) {
            setConnectError(getApiErrorMessage(err, 'Connection failed.', 'github'));
        } finally {
            setIsConnecting(false);
        }
    };

    const handleRepoSelect = (repo: GitHubRepo) => {
        setCreateError(null);
        setBranchesError(null);
        setBranchDropdownOpen(false);
        setSelectedRepo(repo);
        setProjectName(repo.full_name.split('/')[1] ?? repo.full_name); // default name = repo name
        setStep('select-branch');
    };

    const handleCreateProject = async () => {
        if (!selectedRepo || !selectedBranch || !projectName.trim()) return;
        setStep('creating');
        setCreateError(null);
        try {
            const project = await createProject({
                name: projectName.trim(),
                repo_full_name: selectedRepo.full_name,
                branch: selectedBranch,
            });
            try {
                await runProjectSca(project.id);
            } catch (scanErr) {
                console.error("Failed to auto-start SCA scan", scanErr);
            }
            void navigate(`/project/${project.id}`);
        } catch (err: unknown) {
            setCreateError(getApiErrorMessage(err, 'Failed to create project.', 'project'));
            setStep('select-branch');
        }
    };

    const filteredRepos = repos.filter(r =>
        r.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.description ?? '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const currentStepNum = step === 'connect' ? 1 : step === 'select-repo' ? 2 : 3;

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <div className="cr-wrapper">

                    {/* Header */}
                    <div className="cr-header">
                        <button className="cr-back-btn" onClick={() => {
                            if (step === 'select-branch' || step === 'name') { setCreateError(null); setStep('select-repo'); setSelectedRepo(null); }
                            else void navigate('/project');
                        }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M19 12H5M12 19l-7-7 7-7" />
                            </svg>
                            Back
                        </button>
                        <div>
                            <h1 className="cr-title">Import from GitHub</h1>
                            <p className="cr-subtitle">Connect your GitHub repository for analysis</p>
                        </div>
                    </div>

                    {/* Step indicator */}
                    <div className="cr-steps">
                        <div className={`cr-step ${currentStepNum > 1 ? 'cr-step-done' : currentStepNum === 1 ? 'cr-step-active' : 'cr-step-idle'}`}>
                            <div className="cr-step-circle">{currentStepNum > 1 ? '✓' : '1'}</div>
                            <span>Connect GitHub</span>
                        </div>
                        <div className="cr-step-line" />
                        <div className={`cr-step ${currentStepNum > 2 ? 'cr-step-done' : currentStepNum === 2 ? 'cr-step-active' : 'cr-step-idle'}`}>
                            <div className="cr-step-circle">{currentStepNum > 2 ? '✓' : '2'}</div>
                            <span>Select Repository</span>
                        </div>
                        <div className="cr-step-line" />
                        <div className={`cr-step ${currentStepNum === 3 ? 'cr-step-active' : 'cr-step-idle'}`}>
                            <div className="cr-step-circle">3</div>
                            <span>Configure Project</span>
                        </div>
                    </div>

                    {/* ── Step 1: Connect GitHub ── */}
                    {step === 'connect' && (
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
                                <div className="cr-feature-item"><span className="cr-feature-icon">🔒</span><span>Secure OAuth 2.0 authentication</span></div>
                                <div className="cr-feature-item"><span className="cr-feature-icon">📂</span><span>Access to all your repositories</span></div>
                                <div className="cr-feature-item"><span className="cr-feature-icon">🔄</span><span>Automated commit scanning</span></div>
                            </div>
                            {connectError && (
                                <div className="cr-integration-failure" role="alert">
                                    <div className="cr-integration-failure-icon">!</div>
                                    <div>
                                        <h3>GitHub integration failed</h3>
                                        <p>{connectError}</p>
                                        <span>Check popup permissions, GitHub authorization, or retry the connection.</span>
                                    </div>
                                </div>
                            )}
                            <button className="cr-github-btn" onClick={() => void handleConnectGitHub()} disabled={isConnecting}>
                                {isConnecting ? (
                                    <><span className="cr-spinner" />Connecting…</>
                                ) : (
                                    <><svg viewBox="0 0 98 96" width="20" height="20" xmlns="http://www.w3.org/2000/svg"><path fillRule="evenodd" clipRule="evenodd" d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6-10.839-1.141-22.243-5.378-22.243-24.283 0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.571 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0z" fill="currentColor" /></svg>
                                    Authenticate with GitHub</>
                                )}
                            </button>
                        </div>
                    )}

                    {/* ── Step 2: Select Repository ── */}
                    {(step === 'select-repo') && (
                        <>
                            <div className="np-card">
                                <div className="cr-repo-header">
                                    <div>
                                        <h3 className="cr-repo-title">Select Repository</h3>
                                        <p className="cr-repo-subtitle">Choose the repository you want to analyze</p>
                                    </div>
                                    {!reposLoading && (
                                        <span className="badge-blue">{filteredRepos.length} repos</span>
                                    )}
                                </div>

                                <input
                                    type="text"
                                    className="np-input"
                                    placeholder="Search repositories…"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />

                                {reposError && (
                                    <div className="cr-integration-failure cr-integration-failure-wide" role="alert">
                                        <div className="cr-integration-failure-icon">!</div>
                                        <div>
                                            <h3>Could not load GitHub repositories</h3>
                                            <p>{reposError}</p>
                                            <span>Confirm GitHub access is still authorized, then retry loading repositories.</span>
                                        </div>
                                        <button className="btn-outline-sm" type="button" onClick={() => { void loadRepos(); }} disabled={reposLoading}>
                                            Retry
                                        </button>
                                    </div>
                                )}

                                {reposLoading ? (
                                    <Loading fullscreen={false} message="Loading repositories…" />
                                ) : (
                                    <div className="repo-list">
                                        {filteredRepos.length === 0 ? (
                                            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                                                {searchQuery ? 'No repos match your search.' : 'No repositories found.'}
                                            </div>
                                        ) : filteredRepos.map(repo => (
                                            <div
                                                key={repo.id}
                                                className="repo-item"
                                                onClick={() => handleRepoSelect(repo)}
                                                style={{ cursor: 'pointer' }}
                                            >
                                                <div className="repo-info">
                                                    <div className="repo-name">{repo.full_name}</div>
                                                    <div className="repo-meta">
                                                        <span className={`repo-visibility ${repo.private ? 'private' : 'public'}`}>
                                                            {repo.private ? 'Private' : 'Public'}
                                                        </span>
                                                        {repo.description && <>&nbsp;•&nbsp;{repo.description}</>}
                                                        &nbsp;•&nbsp;Default branch: <strong>{repo.default_branch}</strong>
                                                    </div>
                                                </div>
                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                    <path d="M9 18l6-6-6-6" />
                                                </svg>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </>
                    )}

                    {/* ── Step 3: Select Branch + Name ── */}
                    {(step === 'select-branch' || step === 'name') && selectedRepo && (
                        <>
                            <div className="np-card">
                                <h3 className="cr-repo-title">Configure Project</h3>
                                <p className="cr-repo-subtitle">Choose a branch and give your project a name</p>

                                <div style={{ marginBottom: '1.2rem' }}>
                                    <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.9rem' }}>
                                        Branch
                                    </label>
                                    {branchesLoading ? (
                                        <Loading fullscreen={false} message="Loading branches…" />
                                    ) : (
                                        <>
                                            {branchesError && (
                                                <div className="cr-error-msg cr-error-msg-wide" role="alert">
                                                    {branchesError}
                                                </div>
                                            )}
                                            <div className="branch-select">
                                                <button
                                                    type="button"
                                                    className={`branch-select-trigger ${branchDropdownOpen ? 'open' : ''}`}
                                                    onClick={() => setBranchDropdownOpen((current) => !current)}
                                                    aria-haspopup="listbox"
                                                    aria-expanded={branchDropdownOpen}
                                                    disabled={branches.length === 0}
                                                >
                                                    <span>{selectedBranch || 'Select branch'}</span>
                                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                        <path d="M6 9l6 6 6-6" />
                                                    </svg>
                                                </button>
                                                {branchDropdownOpen && (
                                                    <div className="branch-select-menu" role="listbox" aria-label="Branches">
                                                        {branches.map((branch) => (
                                                            <button
                                                                key={branch.name}
                                                                type="button"
                                                                className={`branch-option ${selectedBranch === branch.name ? 'selected' : ''}`}
                                                                onClick={() => {
                                                                    setCreateError(null);
                                                                    setSelectedBranch(branch.name);
                                                                    setBranchDropdownOpen(false);
                                                                }}
                                                                role="option"
                                                                aria-selected={selectedBranch === branch.name}
                                                            >
                                                                <span>{branch.name}</span>
                                                                {selectedBranch === branch.name && <span className="branch-option-check">✓</span>}
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>

                                {!branchesLoading && (
                                    <>
                                        <div style={{ marginBottom: '1.5rem' }}>
                                            <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.9rem' }}>
                                                Project Name
                                            </label>
                                            <div className="project-name-info">
                                                {projectName}
                                            </div>
                                        </div>

                                        {createError && (
                                            <div className="cr-error-msg" style={{ marginBottom: '1rem' }}>{createError}</div>
                                        )}

                                        <button
                                            className="btn-primary full-width large-btn"
                                            onClick={() => void handleCreateProject()}
                                            disabled={!selectedBranch || !projectName.trim()}
                                        >
                                            Create Project & Start Analysis
                                        </button>
                                    </>
                                )}
                            </div>
                        </>
                    )}

                    {/* ── Creating spinner ── */}
                    {step === 'creating' && (
                        <div className="np-card">
                            <Loading 
                                fullscreen={false} 
                                message={`Setting up ${projectName} and starting metrics extraction…`} 
                            />
                        </div>
                    )}

                </div>
            </main>
        </div>
    );
}

export default ConnectRepository;
