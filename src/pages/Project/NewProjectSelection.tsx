import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import './NewProject.css';

function NewProjectSelection() {
    const navigate = useNavigate();

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <div className="np-selection-wrapper">

                    <div className="np-selection-header">
                        <h1 className="np-selection-title">Start a New Project</h1>
                        <p className="np-selection-subtitle">
                            Choose how you want to import your code for analysis.
                            We support both local uploads and remote repository integrations.
                        </p>
                    </div>

                    <div className="np-selection-grid">
                        {/* Option 1: Upload Local Project */}
                        <div
                            className="np-selection-card interactive-card"
                            onClick={() => { void navigate('/project/new/upload'); }}
                        >
                            <div className="np-card-body">
                                <div className="icon-box large">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M17 8L12 3L7 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M12 3V15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </div>
                                <h2 className="np-card-title">Upload Local Project</h2>
                                <p className="np-card-desc">
                                    Manually upload your project files or folders. Ideal for one-off scans or local development testing without connecting a git provider.
                                </p>
                            </div>
                            <button className="btn-primary full-width np-card-btn">Select Files</button>
                        </div>

                        {/* Option 2: Connect Repository */}
                        <div
                            className="np-selection-card interactive-card"
                            onClick={() => { void navigate('/project/new/connect'); }}
                        >
                            <div className="np-card-body">
                                <div className="icon-box large">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M10 13C10.5523 13 11 12.5523 11 12C11 11.4477 10.5523 11 10 11C9.44772 11 9 11.4477 9 12C9 12.5523 9.44772 13 10 13Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M10 6C10.5523 6 11 5.55228 11 5C11 4.44772 10.5523 4 10 4C9.44772 4 9 4.44772 9 5C9 5.55228 9.44772 6 10 6Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M13 13V18C13 18.5523 13.4477 19 14 19C14.5523 19 15 18.5523 15 18V15.5C15 14.1193 13.8807 13 12.5 13H10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M14 6V5C14 3.34315 12.6569 2 11 2C9.34315 2 8 3.34315 8 5V7C8 8.10457 7.10457 9 6 9H4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M4 11C4.55228 11 5 10.5523 5 10C5 9.44772 4.55228 9 4 9C3.44772 9 3 9.44772 3 10C3 10.5523 3.44772 11 4 11Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </div>
                                <h2 className="np-card-title">Import from GitHub</h2>
                                <p className="np-card-desc">
                                    Import directly from GitHub. Enable continuous monitoring and automated commit scanning.
                                </p>
                            </div>
                            <button className="btn-outline full-width np-card-btn">Import from GitHub</button>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

export default NewProjectSelection;
