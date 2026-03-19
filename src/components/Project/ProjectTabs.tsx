import { useNavigate, useLocation, useParams } from 'react-router-dom';
import './ProjectTabs.css'; // We'll create a specific CSS file or use inline styles if simpler, but specific is better for "professional"

function ProjectTabs() {
    const navigate = useNavigate();
    const location = useLocation();
    const { id } = useParams(); // Get project ID from URL
    const projectId = id || 'ecommerce'; // Default fallback if needed

    // Define tabs with their labels and target paths
    const tabs = [
        { label: 'Repository', path: `/project/${projectId}`, exact: true },
        { label: 'Metrics', path: `/project/${projectId}/metrics` },
        { label: 'ML Predictions', path: `/project/${projectId}/predictions` },
        { label: 'Static Analysis', path: `/project/${projectId}/static-analysis` },
        { label: 'Visual Analysis', path: `/project/${projectId}/visual-analyzer` },
        { label: 'Textual Analysis', path: `/project/${projectId}/textual-analyzer` },
        { label: 'Reports', path: `/reports` }, // Global reports for now, or could be /project/:id/reports
    ];

    const isActive = (path: string, exact: boolean = false) => {
        if (exact) {
            return location.pathname === path;
        }
        return location.pathname.startsWith(path);
    };

    return (
        <div className="project-tabs-container">
            <div className="nav-tabs-scroll">
                {tabs.map((tab) => (
                    <button
                        key={tab.path}
                        className={`nav-tab ${isActive(tab.path, tab.exact) ? 'active' : ''}`}
                        onClick={() => { void navigate(tab.path); }}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

export default ProjectTabs;
