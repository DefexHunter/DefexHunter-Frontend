import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    FaBug,
    FaChartLine,
    FaCodeBranch,
    FaFileAlt,
    FaFolderOpen,
    FaProjectDiagram,
    FaShieldAlt,
    FaTasks,
} from 'react-icons/fa';
import Sidebar from '../../components/layout/Sidebar';
import Loading from '../../components/common/Loading';
import { getDashboardProjects, riskAssessProject } from '../../services/projectService';
import { predictProject } from '../../services/scaMlService';
import type { DashboardProjectSummary, DashboardWorkflowStep, RiskLevel, WorkflowStepStatus } from '../../types';
import './Dashboard.css';

type DashboardRiskState = string;

type StepUiState = 'ready' | 'running' | 'pending' | 'error' | 'stale';

const pipelineLabels: Record<DashboardWorkflowStep, string> = {
    repository: 'Repository',
    metrics: 'Metrics',
    ml: 'ML Prediction',
    sca: 'Static Analysis',
    risk: 'Risk Assessment',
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

const riskPriority: Record<RiskLevel, number> = {
    VERY_HIGH: 5,
    HIGH: 4,
    MEDIUM: 3,
    LOW: 2,
    VERY_LOW: 1,
};

const pipelineSteps: DashboardWorkflowStep[] = ['repository', 'metrics', 'ml', 'sca', 'risk'];
const cascadingWorkflowSteps: DashboardWorkflowStep[] = ['metrics', 'ml', 'sca', 'risk'];
const activeStatuses = new Set<WorkflowStepStatus>(['queued', 'running']);
const mlAutoStartStatuses = new Set<WorkflowStepStatus>(['not_started', 'stale']);
const riskAutoStartStatuses = new Set<WorkflowStepStatus>(['not_started', 'stale']);
const ACTIVE_WORK_QUEUE_LIMIT = 4;
const PRIORITY_PROJECT_LIMIT = 4;
const DASHBOARD_FAST_POLL_MS = 8000;
const DASHBOARD_IDLE_POLL_MS = 60000;
const DASHBOARD_RETRY_BASE_MS = 10000;
const DASHBOARD_RETRY_MAX_MS = 120000;

function statusToUiState(status: WorkflowStepStatus): StepUiState {
    if (status === 'ready') return 'ready';
    if (status === 'queued' || status === 'running' || status === 'stale' || status === 'not_started') return 'running';
    if (status === 'failed') return 'error';
    return 'running';
}

function formatStepStatus(status: WorkflowStepStatus): string {
    if (status === 'queued') return 'Queued';
    if (status === 'running' || status === 'stale' || status === 'not_started') return 'In progress';
    if (status === 'ready') return 'Ready';
    if (status === 'failed') return 'Error';
    return 'In progress';
}

function formatRiskLabel(level: DashboardRiskState): string {
    if (level === 'IN_PROGRESS') return 'In progress';
    if (level === 'STALE') return 'Stale';
    if (level === 'FAILED') return 'Failed';
    return level.replace(/_/g, ' ');
}

function riskClass(level: string): string {
    return `risk-${level.toLowerCase().replace(/_/g, '-')}`;
}

function isKnownRiskLevel(level: string | null): level is RiskLevel {
    return level === 'VERY_HIGH' || level === 'HIGH' || level === 'MEDIUM' || level === 'LOW' || level === 'VERY_LOW';
}

function formatTimeAgo(value: string | number | null | undefined): string {
    if (!value) return 'No activity yet';
    const timestamp = typeof value === 'number' ? value : new Date(value).getTime();
    if (Number.isNaN(timestamp)) return 'No activity yet';
    const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
    const days = Math.floor(hours / 24);
    return `${days} day${days === 1 ? '' : 's'} ago`;
}

function getActivityTime(project: DashboardProjectSummary): string | null {
    return project.project.last_activity_at
        ?? project.project.last_analysis_completed_at
        ?? project.project.last_analysis_started_at
        ?? project.project.updated_at
        ?? project.project.created_at;
}

function getRiskState(project: DashboardProjectSummary): DashboardRiskState {
    const riskLevel = project.summary.risk_level;
    if (riskLevel) return riskLevel;
    if (project.workflow.steps.risk.status === 'failed' || project.workflow.overall_status === 'failed') return 'FAILED';
    return 'IN_PROGRESS';
}

function getNextRoute(project: DashboardProjectSummary): string {
    const nextStep = project.workflow.next_step;
    if (!nextStep) return `/project/${project.project.id}`;
    return pipelineRoutes[nextStep](project.project.id);
}

function hasActiveWorkflow(project: DashboardProjectSummary): boolean {
    if (activeStatuses.has(project.workflow.overall_status)) return true;
    return Object.values(project.workflow.steps).some((step) => activeStatuses.has(step.status));
}

function markDashboardStepFailed(
    project: DashboardProjectSummary,
    step: DashboardWorkflowStep,
    message: string,
): DashboardProjectSummary {
    const currentStep = project.workflow.steps[step];
    if (!currentStep) return project;

    return {
        ...project,
        workflow: {
            ...project.workflow,
            steps: {
                ...project.workflow.steps,
                [step]: {
                    ...currentStep,
                    status: 'failed',
                    label: currentStep.status === 'failed' ? currentStep.label : 'Failed',
                    error_message: currentStep.error_message ?? message,
                    artifact_available: false,
                },
            },
        },
    };
}

function normalizeDashboardProject(project: DashboardProjectSummary): DashboardProjectSummary {
    const failedIndex = cascadingWorkflowSteps.findIndex((step) => project.workflow.steps[step]?.status === 'failed');
    if (failedIndex === -1) return project;

    const failedStep = cascadingWorkflowSteps[failedIndex];
    if (!failedStep) return project;

    const message = project.workflow.steps[failedStep]?.error_message
        ?? 'Analysis could not continue because an earlier step failed.';

    let nextProject = project;
    cascadingWorkflowSteps.slice(failedIndex + 1).forEach((step) => {
        nextProject = markDashboardStepFailed(nextProject, step, message);
    });

    const readyCount = pipelineSteps.filter((step) => nextProject.workflow.steps[step]?.status === 'ready').length;
    return {
        ...nextProject,
        workflow: {
            ...nextProject.workflow,
            overall_status: 'failed',
            progress_percent: Math.round((readyCount / pipelineSteps.length) * 100),
        },
    };
}

function getDashboardRetryDelay(failureCount: number): number {
    const exponent = Math.max(0, failureCount - 1);
    return Math.min(DASHBOARD_RETRY_BASE_MS * (2 ** exponent), DASHBOARD_RETRY_MAX_MS);
}

function getDashboardCommitKey(project: DashboardProjectSummary): string {
    return project.project.current_commit_sha
        ?? project.workflow.steps.metrics.commit_sha
        ?? project.project.updated_at
        ?? 'unknown';
}

function getDashboardRiskRunKey(project: DashboardProjectSummary, scanId: string): string {
    const riskStep = project.workflow.steps.risk;
    const commitKey = project.project.current_commit_sha
        ?? riskStep.current_commit_sha
        ?? riskStep.commit_sha
        ?? project.project.updated_at
        ?? 'unknown';
    return `${project.project.id}:${scanId}:${commitKey}`;
}

function Dashboard() {
    const navigate = useNavigate();
    const autoMlInFlightRef = useRef<Set<string>>(new Set());
    const autoMlAttemptedRef = useRef<Set<string>>(new Set());
    const autoRiskInFlightRef = useRef<Set<string>>(new Set());
    const autoRiskAttemptedRef = useRef<Set<string>>(new Set());
    const pollTimerRef = useRef<ReturnType<typeof window.setTimeout> | null>(null);
    const refreshInFlightRef = useRef(false);
    const refreshFailureCountRef = useRef(0);
    const [dashboardProjects, setDashboardProjects] = useState<DashboardProjectSummary[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadDashboard = useCallback(async (showLoading = false): Promise<boolean> => {
        if (refreshInFlightRef.current) return false;
        refreshInFlightRef.current = true;
        if (showLoading) {
            setIsLoading(true);
        }
        setError(null);
        try {
            const data = await getDashboardProjects();
            setDashboardProjects(data.projects.map(normalizeDashboardProject));
            refreshFailureCountRef.current = 0;
            return true;
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
            refreshFailureCountRef.current += 1;
            return false;
        } finally {
            refreshInFlightRef.current = false;
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadDashboard(true);
    }, [loadDashboard]);

    const shouldPollFast = useMemo(() => dashboardProjects.some(hasActiveWorkflow), [dashboardProjects]);

    useEffect(() => {
        let isActive = true;

        const clearPollTimer = (): void => {
            if (pollTimerRef.current) {
                window.clearTimeout(pollTimerRef.current);
                pollTimerRef.current = null;
            }
        };

        const scheduleNextPoll = (delayMs: number): void => {
            clearPollTimer();
            pollTimerRef.current = window.setTimeout(() => {
                void poll();
            }, delayMs);
        };

        const poll = async (): Promise<void> => {
            const success = await loadDashboard(false);
            if (!isActive) return;

            const delayMs = success
                ? (shouldPollFast ? DASHBOARD_FAST_POLL_MS : DASHBOARD_IDLE_POLL_MS)
                : getDashboardRetryDelay(refreshFailureCountRef.current);
            scheduleNextPoll(delayMs);
        };

        scheduleNextPoll(shouldPollFast ? DASHBOARD_FAST_POLL_MS : DASHBOARD_IDLE_POLL_MS);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                clearPollTimer();
                void poll();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            isActive = false;
            clearPollTimer();
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [loadDashboard, shouldPollFast]);

    useEffect(() => {
        dashboardProjects.forEach((project) => {
            const metricsStep = project.workflow.steps.metrics;
            const mlStep = project.workflow.steps.ml;
            const projectId = project.project.id;
            const runKey = `${projectId}:${getDashboardCommitKey(project)}`;

            if (
                metricsStep.status !== 'ready'
                || !mlAutoStartStatuses.has(mlStep.status)
                || autoMlInFlightRef.current.has(runKey)
                || autoMlAttemptedRef.current.has(runKey)
            ) {
                return;
            }

            autoMlInFlightRef.current.add(runKey);
            autoMlAttemptedRef.current.add(runKey);
            setDashboardProjects((currentProjects) => currentProjects.map((currentProject) => {
                if (currentProject.project.id !== projectId) return currentProject;
                return {
                    ...currentProject,
                    workflow: {
                        ...currentProject.workflow,
                        overall_status: currentProject.workflow.overall_status === 'ready' ? 'running' : currentProject.workflow.overall_status,
                        steps: {
                            ...currentProject.workflow.steps,
                            ml: {
                                ...currentProject.workflow.steps.ml,
                                status: 'running',
                                label: 'In progress',
                            },
                        },
                    },
                };
            }));

            void predictProject(projectId)
                .catch(() => {
                    // Dashboard polling will surface backend failure details.
                })
                .finally(() => {
                    autoMlInFlightRef.current.delete(runKey);
                    void loadDashboard(false);
                });
        });
    }, [dashboardProjects, loadDashboard]);

    useEffect(() => {
        dashboardProjects.forEach((project) => {
            const { steps } = project.workflow;
            const scanId = project.artifacts.latest_sca_scan_id ?? steps.sca.artifact_id;

            if (!scanId) return;

            const runKey = getDashboardRiskRunKey(project, scanId);

            if (
                steps.metrics.status !== 'ready'
                || steps.ml.status !== 'ready'
                || steps.sca.status !== 'ready'
                || !riskAutoStartStatuses.has(steps.risk.status)
                || autoRiskInFlightRef.current.has(runKey)
                || autoRiskAttemptedRef.current.has(runKey)
            ) {
                return;
            }

            autoRiskInFlightRef.current.add(runKey);
            autoRiskAttemptedRef.current.add(runKey);
            setDashboardProjects((currentProjects) => currentProjects.map((currentProject) => {
                if (currentProject.project.id !== project.project.id) return currentProject;
                return {
                    ...currentProject,
                    workflow: {
                        ...currentProject.workflow,
                        overall_status: currentProject.workflow.overall_status === 'ready' ? 'running' : currentProject.workflow.overall_status,
                        steps: {
                            ...currentProject.workflow.steps,
                            risk: {
                                ...currentProject.workflow.steps.risk,
                                status: 'running',
                                label: 'In progress',
                            },
                        },
                    },
                };
            }));

            void riskAssessProject(project.project.id, scanId)
                .catch(() => {
                    // Dashboard polling will surface backend failure details.
                })
                .finally(() => {
                    autoRiskInFlightRef.current.delete(runKey);
                    void loadDashboard(false);
                });
        });
    }, [dashboardProjects, loadDashboard]);

    const activeProjects = dashboardProjects.filter((project) => project.project.status === 'ACTIVE').length;
    const completedProjects = dashboardProjects.filter((project) => project.workflow.overall_status === 'ready').length;
    const projectsNeedingWork = dashboardProjects.filter((project) => project.workflow.overall_status !== 'ready').length;
    const totalScaIssues = dashboardProjects.reduce((sum, project) => sum + (project.summary.sca_issue_count ?? 0), 0);
    const highRiskProjects = dashboardProjects.filter((project) => {
        const level = project.summary.risk_level;
        return isKnownRiskLevel(level) && riskPriority[level] >= riskPriority.HIGH;
    }).length;
    const avgProgress = dashboardProjects.length > 0
        ? Math.round(dashboardProjects.reduce((sum, project) => sum + project.workflow.progress_percent, 0) / dashboardProjects.length)
        : 0;

    const riskDistribution = useMemo(() => {
        const levels: DashboardRiskState[] = ['VERY_HIGH', 'HIGH', 'MEDIUM', 'LOW', 'VERY_LOW', 'STALE', 'FAILED', 'IN_PROGRESS'];
        return levels.map((level) => ({
            level,
            count: dashboardProjects.filter((project) => getRiskState(project) === level).length,
        })).filter((item) => item.count > 0);
    }, [dashboardProjects]);

    const dominantRiskState = riskDistribution.length > 0
        ? [...riskDistribution].sort((a, b) => b.count - a.count)[0]
        : null;
    const assessedRiskProjects = dashboardProjects.filter((project) => project.summary.risk_level !== null).length;
    const assessedRiskScoreProjects = dashboardProjects.filter((project) => project.summary.risk_score !== null).length;

    const topRiskProjects = dashboardProjects
        .filter((project) => project.summary.risk_score !== null)
        .sort((a, b) => (b.summary.risk_score ?? 0) - (a.summary.risk_score ?? 0))
        .slice(0, PRIORITY_PROJECT_LIMIT);

    const latestCreatedProjects = [...dashboardProjects]
        .sort((a, b) => new Date(b.project.created_at).getTime() - new Date(a.project.created_at).getTime())
        .slice(0, ACTIVE_WORK_QUEUE_LIMIT);
    const primaryProject = dashboardProjects[0] ?? null;
    const showInitialLoading = isLoading && dashboardProjects.length === 0;

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className={`dashboard-main dashboard-overview-main ${!isLoading ? 'dashboard-data-ready' : ''}`}>
                {showInitialLoading ? (
                    <div className="dashboard-loading-card">
                        <Loading message="Loading dashboard data..." fullscreen={false} />
                    </div>
                ) : (
                    <>
                <section className="dashboard-hero-card">
                    <div className="dashboard-hero-copy">
                        <span className="dashboard-eyebrow">DefexHunter Command Center</span>
                        <h1>Project health, risk, and analysis workflow in one place.</h1>
                        <p>
                            Track repository onboarding, metrics extraction, ML predictions, static analysis, fuzzy risk assessment, and report readiness across your projects.
                        </p>
                    </div>
                    <div className="dashboard-hero-actions">
                        <button className="btn-primary-sm dashboard-new-project-btn" type="button" onClick={() => { void navigate('/project/new/connect'); }}>
                            <FaFolderOpen aria-hidden="true" />
                            <span>New Project</span>
                        </button>
                        <button className="btn-outline-sm" type="button" onClick={() => { void navigate('/project'); }}>
                            View Projects
                        </button>
                    </div>
                </section>

                {error && <div className="dashboard-alert">{error}</div>}

                <section className="dashboard-kpi-grid" aria-label="Dashboard summary">
                    <div className="dashboard-kpi-card kpi-blue">
                        <div className="dashboard-kpi-icon"><FaFolderOpen /></div>
                        <span>Active Projects</span>
                        <strong>{isLoading ? '-' : activeProjects}</strong>
                        <p>{completedProjects} completed pipeline{completedProjects === 1 ? '' : 's'}</p>
                    </div>
                    <div className="dashboard-kpi-card kpi-green">
                        <div className="dashboard-kpi-icon"><FaTasks /></div>
                        <span>Workflow Progress</span>
                        <strong>{isLoading ? '-' : `${avgProgress}%`}</strong>
                        <p>{projectsNeedingWork} project{projectsNeedingWork === 1 ? '' : 's'} still need work</p>
                    </div>
                    <div className="dashboard-kpi-card kpi-red">
                        <div className="dashboard-kpi-icon"><FaShieldAlt /></div>
                        <span>High Risk Projects</span>
                        <strong>{isLoading ? '-' : highRiskProjects}</strong>
                        <p>Prioritize projects with high fuzzy scores</p>
                    </div>
                    <div className="dashboard-kpi-card kpi-amber">
                        <div className="dashboard-kpi-icon"><FaBug /></div>
                        <span>SCA Issues</span>
                        <strong>{isLoading ? '-' : totalScaIssues}</strong>
                        <p>Current static analysis issue count</p>
                    </div>
                </section>

                <section className="dashboard-grid-primary">
                    <div className="dashboard-panel workflow-panel">
                        <div className="dashboard-panel-header">
                            <div>
                                <h2>Analysis Workflow</h2>
                                <p>Backend-owned status from repository to final report.</p>
                            </div>
                            {primaryProject && <span className="dashboard-chip">Latest: {primaryProject.project.name}</span>}
                        </div>

                        {primaryProject ? (
                            <div className="workflow-steps">
                                {pipelineSteps.map((step, index) => {
                                    const stepStatus = primaryProject.workflow.steps[step];
                                    const state = statusToUiState(stepStatus.status);
                                    return (
                                        <button
                                            className={`workflow-step ${state}`}
                                            key={step}
                                            type="button"
                                            onClick={() => { void navigate(pipelineRoutes[step](primaryProject.project.id)); }}
                                            aria-label={`Open ${pipelineLabels[step]} for ${primaryProject.project.name}`}
                                            title={stepStatus.error_message ?? stepStatus.label}
                                        >
                                            <div className="workflow-step-index">{index + 1}</div>
                                            <div>
                                                <strong>{pipelineLabels[step]}</strong>
                                                <span>{formatStepStatus(stepStatus.status)}</span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="dashboard-empty-state">
                                <FaProjectDiagram />
                                <p>{isLoading ? 'Loading workflow...' : 'No projects yet. Create a project to start the analysis workflow.'}</p>
                            </div>
                        )}
                    </div>

                    <div className="dashboard-panel risk-panel">
                        <div className="dashboard-panel-header">
                            <div>
                                <h2>Risk Overview</h2>
                                <p>Live fuzzy-risk mix across assessed, active, stale, and failed project workflows.</p>
                            </div>
                        </div>
                        {riskDistribution.length === 0 ? (
                            <div className="dashboard-empty-state compact">
                                <FaChartLine />
                                <p>{isLoading ? 'Loading risk posture...' : 'Run risk assessment to populate posture data.'}</p>
                            </div>
                        ) : (
                            <div className="risk-posture-content">
                                <div className="risk-posture-summary" aria-label="Risk overview summary">
                                    <div className="risk-posture-stat">
                                        <span>Dominant state</span>
                                        <strong className={dominantRiskState ? riskClass(dominantRiskState.level) : undefined}>
                                            {dominantRiskState ? formatRiskLabel(dominantRiskState.level) : '-'}
                                        </strong>
                                    </div>
                                    <div className="risk-posture-stat">
                                        <span>Assessed</span>
                                        <strong>{assessedRiskProjects}/{dashboardProjects.length}</strong>
                                    </div>
                                    <div className="risk-posture-stat">
                                        <span>High risk</span>
                                        <strong className={highRiskProjects > 0 ? 'risk-high' : 'risk-very-low'}>{highRiskProjects}</strong>
                                    </div>
                                </div>

                                <div className="risk-distribution-list">
                                    {riskDistribution.map((item) => {
                                        const percent = dashboardProjects.length > 0 ? Math.round((item.count / dashboardProjects.length) * 100) : 0;
                                        const className = riskClass(item.level);
                                        const label = formatRiskLabel(item.level);
                                        return (
                                            <div className={`risk-distribution-item ${className}`} key={item.level}>
                                                <div>
                                                    <span className={`risk-dot ${className}`} />
                                                    <strong>{label}</strong>
                                                    <small>{percent}%</small>
                                                </div>
                                                <div className="risk-track" aria-hidden="true"><span className={className} style={{ width: `${percent}%` }} /></div>
                                                <b>{item.count}</b>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </section>

                <section className="dashboard-grid-secondary">
                    <div className="dashboard-panel projects-panel">
                        <div className="dashboard-panel-header">
                            <div>
                                <h2>Recent Projects</h2>
                                <p>Latest projects by creation time.</p>
                            </div>
                            {dashboardProjects.length > ACTIVE_WORK_QUEUE_LIMIT && (
                                <span className="dashboard-chip">+{dashboardProjects.length - ACTIVE_WORK_QUEUE_LIMIT} more</span>
                            )}
                        </div>
                        {latestCreatedProjects.length === 0 ? (
                            <div className="dashboard-empty-state compact">
                                <FaFolderOpen />
                                <p>{isLoading ? 'Loading projects...' : 'No projects available.'}</p>
                            </div>
                        ) : (
                            <div className="dashboard-project-list">
                                {latestCreatedProjects.map((project) => {
                                    const riskLevel = getRiskState(project);
                                    const activityTime = getActivityTime(project);
                                    return (
                                        <button
                                            className="dashboard-project-row"
                                            key={project.project.id}
                                            type="button"
                                            onClick={() => { void navigate(getNextRoute(project)); }}
                                        >
                                            <div className="project-row-main">
                                                <strong>{project.project.name}</strong>
                                                <span>{project.project.repo_full_name} - {project.project.branch}</span>
                                            </div>
                                            <div className="project-row-progress" aria-label={`${project.workflow.progress_percent}% complete`}>
                                                <span style={{ width: `${project.workflow.progress_percent}%` }} />
                                            </div>
                                            <div className="project-row-meta">
                                                <span className={`risk-pill ${riskClass(riskLevel)}`}>{formatRiskLabel(riskLevel)}</span>
                                                <span>{project.workflow.next_step_label}</span>
                                                <span title={activityTime ? `Last activity ${new Date(activityTime).toLocaleString()}` : 'Activity unavailable'}>
                                                    {formatTimeAgo(activityTime)}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="dashboard-panel priority-panel">
                        <div className="dashboard-panel-header">
                            <div>
                                <h2>Highest Risk Projects</h2>
                                <p>Assessed projects ranked by fuzzy risk score.</p>
                            </div>
                            {assessedRiskScoreProjects > PRIORITY_PROJECT_LIMIT && (
                                <span className="dashboard-chip">
                                    +{assessedRiskScoreProjects - PRIORITY_PROJECT_LIMIT} more
                                </span>
                            )}
                        </div>
                        {topRiskProjects.length === 0 ? (
                            <div className="dashboard-empty-state compact">
                                <FaShieldAlt />
                                <p>No completed risk assessments yet.</p>
                            </div>
                        ) : (
                            <div className="priority-list">
                                {topRiskProjects.map((project) => (
                                    <button
                                        className={`priority-item ${riskClass(getRiskState(project))}`}
                                        key={project.project.id}
                                        type="button"
                                        onClick={() => { void navigate(`/project/${project.project.id}/analysis-result`); }}
                                    >
                                        <div>
                                            <strong>{project.project.name}</strong>
                                            <span>{project.summary.risk_total_files ?? project.summary.total_files ?? 0} files - {project.summary.sca_issue_count ?? 0} SCA issues</span>
                                        </div>
                                        <b>{project.summary.risk_score?.toFixed(1) ?? '-'}</b>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                <section className="dashboard-action-grid">
                    <button className="dashboard-action-card" type="button" onClick={() => { void navigate('/textual-analyzer'); }}>
                        <FaFileAlt />
                        <strong>Requirements Validator</strong>
                        <span>Validate textual requirements for ambiguity, completeness, and issue severity.</span>
                    </button>
                    <button className="dashboard-action-card" type="button" onClick={() => { void navigate('/visual-analyzer'); }}>
                        <FaProjectDiagram />
                        <strong>Diagram Validator</strong>
                        <span>Check architecture and design diagrams without leaving the dashboard flow.</span>
                    </button>
                    <button className="dashboard-action-card" type="button" onClick={() => { void navigate('/project'); }}>
                        <FaCodeBranch />
                        <strong>Repository Analysis</strong>
                        <span>Open projects to continue metrics, ML, SCA, risk assessment, and report export.</span>
                    </button>
                </section>
                    </>
                )}
            </main>
        </div>
    );
}

export default Dashboard;
