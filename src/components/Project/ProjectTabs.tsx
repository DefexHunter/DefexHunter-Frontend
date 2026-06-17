import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { DashboardProjectSummary, DashboardWorkflowStep, WorkflowStepStatus } from '../../types';
import './ProjectTabs.css';

type TabProcessStatus = 'queued' | 'running' | 'finished' | 'error' | 'stale';

type TabItem = {
    label: string;
    path: string;
    exact?: boolean;
    step: DashboardWorkflowStep;
    status: TabProcessStatus;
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
    if (status === 'queued') return 'queued';
    if (status === 'running') return 'running';
    if (status === 'failed') return 'error';
    if (status === 'stale') return 'stale';
    return 'running';
}

function getStatusLabel(status: TabProcessStatus): string {
    if (status === 'finished') return 'Ready';
    if (status === 'queued') return 'Queued';
    if (status === 'running') return 'In progress';
    if (status === 'error') return 'Error';
    if (status === 'stale') return 'Stale';
    return 'In progress';
}

function fallbackStatusForStep(step: DashboardWorkflowStep): TabProcessStatus {
    return step === 'repository' ? 'running' : 'running';
}

function ProjectTabs({ workflowStatus }: ProjectTabsProps) {
    const navigate = useNavigate();
    const location = useLocation();
    const { id } = useParams();
    const projectId = id ?? '';

    const tabs: TabItem[] = visibleSteps.map((step) => {
        const stepState = workflowStatus?.workflow.steps[step] ?? null;
        const status = stepState ? toTabStatus(stepState.status) : fallbackStatusForStep(step);
        return {
            label: pipelineLabels[step],
            path: pipelineRoutes[step](projectId),
            exact: step === 'repository',
            step,
            status,
            title: stepState?.error_message ?? stepState?.label ?? getStatusLabel(status),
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
                        <span className={`nav-tab-status-text ${tab.status}`}>{getStatusLabel(tab.status)}</span>
                    </button>
                ))}
            </div>
            {id && (
                <div className="pipeline-progress-section">
                    <div className="pipeline-progress-track" aria-label="Analysis progress pipeline">
                        <div className="pipeline-progress-fill" style={{ width: `${overallProgress}%` }} />
                    </div>
                </div>
            )}
        </div>
    );
}

export default ProjectTabs;
