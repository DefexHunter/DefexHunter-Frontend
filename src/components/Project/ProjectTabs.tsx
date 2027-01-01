import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { DashboardProjectSummary, DashboardStepStatus, DashboardWorkflowStep, WorkflowStepStatus } from '../../types';
import './ProjectTabs.css';

type TabProcessStatus = 'queued' | 'running' | 'finished' | 'error' | 'stale';

type TabItem = {
    label: string;
    path: string;
    exact?: boolean;
    step: DashboardWorkflowStep;
    status: TabProcessStatus;
    statusLabel: string;
    title: string;
};

type ProjectTabsProps = {
    workflowStatus: DashboardProjectSummary | null;
};

const pipelineLabels: Record<DashboardWorkflowStep, string> = {
    repository: 'Repository',
    metrics: 'Metrics',
    ml: 'ML Predictions',
    sca: 'Static Analysis',
    risk: 'Analysis Result',
    report: 'Report',
};

const pipelineRoutes: Record<DashboardWorkflowStep, (projectId: string) => string> = {
    repository: (projectId) => `/project/${projectId}`,
    metrics: (projectId) => `/project/${projectId}/metrics`,
    ml: (projectId) => `/project/${projectId}/predictions`,
    sca: (projectId) => `/project/${projectId}/static-analysis`,
    risk: (projectId) => `/project/${projectId}/analysis-result`,
    report: (projectId) => `/project/${projectId}/analysis-result`,
};

const visibleSteps: DashboardWorkflowStep[] = ['repository', 'metrics', 'ml', 'sca', 'risk'];

function toTabStatus(status?: WorkflowStepStatus): TabProcessStatus {
    if (status === 'ready') return 'finished';
    if (status === 'failed') return 'error';
    if (status === 'running') return 'running';
    return 'queued';
}

function getStatusLabel(step: DashboardStepStatus | null): string {
    if (!step) return 'Loading';
    if (step.status === 'ready') return 'Ready';
    if (step.status === 'queued') return 'Queued';
    if (step.status === 'failed') return 'Error';
    if (step.status === 'running') {
        const percent = step.progress_percent ?? 0;
        return percent > 0 && percent < 100 ? `In progress ${percent}%` : 'In progress';
    }
    return 'Waiting';
}

function ProjectTabs({ workflowStatus }: ProjectTabsProps) {
    const navigate = useNavigate();
    const location = useLocation();
    const { id } = useParams();
    const projectId = id ?? '';

    const tabs: TabItem[] = visibleSteps.map((step) => {
        const stepState = workflowStatus?.workflow.steps[step] ?? null;
        const status = toTabStatus(stepState?.status);
        const statusLabel = getStatusLabel(stepState);
        return {
            label: pipelineLabels[step],
            path: pipelineRoutes[step](projectId),
            exact: step === 'repository',
            step,
            status,
            statusLabel,
            title: stepState?.error_message ?? stepState?.label ?? statusLabel,
        };
    });

    const overallProgress = Math.max(0, Math.min(100, Math.round(workflowStatus?.workflow.progress_percent ?? 0)));

    const isActive = (path: string, exact: boolean = false) => {
        if (exact) return location.pathname === path;
        return location.pathname.startsWith(path);
    };

    return (
        <div className="project-tabs-container">
            <div className="nav-tabs-scroll">
                {tabs.map((tab) => (
                    <button
                        key={tab.path}
                        className={`nav-tab ${isActive(tab.path, tab.exact) ? 'active' : ''} status-${tab.status}`}
                        onClick={() => { void navigate(tab.path); }}
                        title={tab.title}
                        type="button"
                    >
                        <span className={`nav-tab-status-dot ${tab.status}`} aria-hidden="true" />
                        <span className="nav-tab-label">{tab.label}</span>
                        <span className={`nav-tab-status-text ${tab.status}`}>{tab.statusLabel}</span>
                    </button>
                ))}
            </div>
            {id && (
                <div className="pipeline-progress-section">
                    <div
                        className="pipeline-progress-track"
                        role="progressbar"
                        aria-label="Analysis progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={overallProgress}
                    >
                        <div className="pipeline-progress-fill" style={{ width: `${overallProgress}%` }} />
                    </div>
                    <span className="pipeline-progress-value">{overallProgress}%</span>
                </div>
            )}
        </div>
    );
}

export default ProjectTabs;
