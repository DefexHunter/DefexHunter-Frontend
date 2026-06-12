import { useOutletContext } from 'react-router-dom';
import { FaFolder, FaCodeBranch, FaFingerprint, FaCalendarAlt } from 'react-icons/fa';
import type { ProjectOutletContext } from './ProjectLayout';
import './Project.css';

function ProjectDetails() {
    const { project, extractionStatus } = useOutletContext<ProjectOutletContext>();

    return (
        <div className="metrics-grid metrics-grid-6">
            <div className="metric-card mcard-indigo">
                <div className="mcard-icon-row">
                    <div className="mcard-icon"><FaFolder /></div>
                    <span className="mcard-tag">Files</span>
                </div>
                <div className="metric-value">{extractionStatus?.total ?? '—'}</div>
                <div className="metric-label">Total Files</div>
            </div>
            <div className="metric-card mcard-violet">
                <div className="mcard-icon-row">
                    <div className="mcard-icon"><FaCodeBranch /></div>
                    <span className="mcard-tag">Branch</span>
                </div>
                <div className="metric-value" style={{ fontSize: '1.1rem', wordBreak: 'break-all' }}>{project.branch}</div>
                <div className="metric-label">Tracked Branch</div>
            </div>
            <div className="metric-card mcard-emerald">
                <div className="mcard-icon-row">
                    <div className="mcard-icon"><FaFingerprint /></div>
                    <span className="mcard-tag">Commit</span>
                </div>
                <div className="metric-value" style={{ fontSize: '0.95rem', wordBreak: 'break-all', fontFamily: 'monospace' }}>
                    {project.last_commit_sha ? project.last_commit_sha.substring(0, 10) : '—'}
                </div>
                <div className="metric-label">Latest Commit SHA</div>
            </div>
            <div className="metric-card mcard-amber">
                <div className="mcard-icon-row">
                    <div className="mcard-icon"><FaCalendarAlt /></div>
                    <span className="mcard-tag">Created</span>
                </div>
                <div className="metric-value" style={{ fontSize: '1.05rem' }}>
                    {new Date(project.created_at).toLocaleDateString()}
                </div>
                <div className="metric-label">Last updated {new Date(project.updated_at).toLocaleDateString()}</div>
            </div>
        </div>
    );
}

export default ProjectDetails;

