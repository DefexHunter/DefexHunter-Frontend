import { useOutletContext } from 'react-router-dom';
import type { ProjectOutletContext } from './ProjectLayout';
import './Project.css';

function ProjectDetails() {
    const { project, extractionStatus } = useOutletContext<ProjectOutletContext>();

    return (
        <div className="metrics-grid">
            <div className="metric-card">
                <div className="metric-icon blue">📁</div>
                <div className="metric-value">{extractionStatus?.total ?? '—'}</div>
                <div className="metric-label">Files Analyzed</div>
                <div className="metric-trend neutral">
                    {extractionStatus ? `${extractionStatus.completed} completed` : 'No extraction yet'}
                </div>
            </div>
            <div className="metric-card">
                <div className="metric-icon blue">🌿</div>
                <div className="metric-value">{project.branch}</div>
                <div className="metric-label">Branch</div>
                <div className="metric-trend neutral">Tracked branch</div>
            </div>
            <div className="metric-card">
                <div className="metric-icon blue">🔒</div>
                <div className="metric-value" style={{ fontSize: '0.75rem', wordBreak: 'break-all' }}>
                    {project.last_commit_sha ? `${project.last_commit_sha.substring(0, 10)}…` : '—'}
                </div>
                <div className="metric-label">Latest Commit SHA</div>
                <div className="metric-trend neutral">At project creation</div>
            </div>
            <div className="metric-card">
                <div className="metric-icon blue">📅</div>
                <div className="metric-value" style={{ fontSize: '1rem' }}>
                    {new Date(project.created_at).toLocaleDateString()}
                </div>
                <div className="metric-label">Created</div>
                <div className="metric-trend neutral">Updated {new Date(project.updated_at).toLocaleDateString()}</div>
            </div>
        </div>
    );
}

export default ProjectDetails;
