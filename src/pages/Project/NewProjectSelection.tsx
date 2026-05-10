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
                            Import your repository from GitHub to start analysis and continuous monitoring.
                        </p>
                    </div>

                    <div className="np-selection-grid">
                        {/* Option: Connect Repository */}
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
