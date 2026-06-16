import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { getExtractionStatus, getProjectModuleStatus, getSavedRiskAssessment, listProjects } from '../../services/projectService';
import { getLatestScan } from '../../services/scaMlService';
import type { ApiProject, ExtractionStatus, ProjectAnalysisModuleStatus, RiskLevel } from '../../types';
import { useProjectFlow, type ProjectFlowEntry } from '../../context/ProjectFlowContext';
import './Dashboard.css';

type PipelineStep = 'repository' | 'metrics' | 'ml' | 'sca' | 'risk';
type StepState = 'ready' | 'running' | 'pending' | 'error';
type DashboardRiskState = RiskLevel | 'IN_PROGRESS';

type DashboardLiveStatus = {
    metrics: ProjectAnalysisModuleStatus | null;
    ml: ProjectAnalysisModuleStatus | null;
    sca: ProjectAnalysisModuleStatus | null;
    analysis: ProjectAnalysisModuleStatus | null;
    extractionStatus: ExtractionStatus | null;
    updatedAt: number;
};

type DashboardProject = ApiProject & {
    entry: ProjectFlowEntry | null;
    liveStatus: DashboardLiveStatus | null;
    progress: number;
    nextStep: PipelineStep;
    nextStepLabel: string;
    riskLevel: DashboardRiskState;
    riskScore: number | null;
    scaIssues: number;
    defectiveFiles: number;
    analyzedFiles: number;
    createdTime: number;
};

const pipelineLabels: Record<PipelineStep, string> = {
    repository: 'Repository',
    metrics: 'Metrics',
    ml: 'ML Prediction',
    sca: 'Static Analysis',
    risk: 'Risk Assessment',
};

const pipelineRoutes: Record<PipelineStep, (projectId: string) => string> = {
    repository: (projectId) => `/project/${projectId}`,
    metrics: (projectId) => `/project/${projectId}/metrics`,
    ml: (projectId) => `/project/${projectId}/predictions`,
    sca: (projectId) => `/project/${projectId}/static-analysis`,
    risk: (projectId) => `/project/${projectId}/analysis-result`,
};

const riskPriority: Record<RiskLevel, number> = {
    VERY_HIGH: 5,
    HIGH: 4,
    MEDIUM: 3,
    LOW: 2,
    VERY_LOW: 1,
};

function isMetricsReady(entry: ProjectFlowEntry | null, liveStatus?: DashboardLiveStatus | null): boolean {
    if (liveStatus?.metrics === 'Ready') return true;
    // If risk assessment exists, all prior steps including metrics are confirmed complete
    if (entry?.riskAssessment?.project_summary) return true;
    const status = liveStatus?.extractionStatus ?? entry?.extractionStatus;
    const hasRows = (entry?.metrics?.length ?? 0) > 0;
    if (hasRows) return true;
    return Boolean(status && status.total > 0 && (status.pending === 0 || status.completed + status.failed >= status.total));
}

function isMlReady(entry: ProjectFlowEntry | null, liveStatus?: DashboardLiveStatus | null): boolean {
    if (liveStatus?.ml === 'Ready') return true;
    if (entry?.mlPrediction?.predictions?.length) return true;
    // If risk assessment exists, ML must have been completed (it's a prerequisite)
    if (entry?.riskAssessment?.project_summary) return true;
    return false;
}

function isScaReady(entry: ProjectFlowEntry | null, liveStatus?: DashboardLiveStatus | null): boolean {
    if (liveStatus?.sca === 'Ready') return true;
    if (entry?.scaStatus === 'completed' || entry?.scaScan?.status === 'completed') return true;
    // If risk assessment exists, SCA must have been completed (it's a prerequisite)
    if (entry?.riskAssessment?.project_summary) return true;
    return false;
}

function isRiskReady(entry: ProjectFlowEntry | null, liveStatus?: DashboardLiveStatus | null): boolean {
    if (liveStatus?.analysis === 'Ready') return true;
    if (entry?.riskAssessmentStatus === 'completed' && Boolean(entry?.riskAssessment)) return true;
    // Direct data check — if the assessment object is present, it's ready regardless of status field
    if (entry?.riskAssessment?.project_summary) return true;
    return false;
}

function getStepState(project: DashboardProject, step: PipelineStep): StepState {
    const entry = project.entry;
    const liveStatus = project.liveStatus;
    if (step === 'repository') return 'ready';
    if (step === 'metrics') {
        if (isMetricsReady(entry, liveStatus)) return 'ready';
        if (liveStatus?.metrics === 'Failed') return 'error';
        if (liveStatus?.metrics === 'In Progress' || liveStatus?.extractionStatus || entry?.extractionStatus) return 'running';
        return 'pending';
    }
    if (step === 'ml') {
        if (isMlReady(entry, liveStatus)) return 'ready';
        if (liveStatus?.ml === 'Failed') return 'error';
        return isMetricsReady(entry, liveStatus) ? 'running' : 'pending';
    }
    if (step === 'sca') {
        if (isScaReady(entry, liveStatus)) return 'ready';
        if (liveStatus?.sca === 'Failed' || entry?.scaStatus === 'failed') return 'error';
        return liveStatus?.sca === 'In Progress' || entry?.scaStatus ? 'running' : 'pending';
    }
    if (liveStatus?.analysis === 'Failed' || entry?.riskAssessmentStatus === 'error') return 'error';
    if (isRiskReady(entry, liveStatus)) return 'ready';
    if (liveStatus?.analysis === 'In Progress' || entry?.riskAssessmentStatus === 'running') return 'running';
    return isMetricsReady(entry, liveStatus) && isMlReady(entry, liveStatus) && isScaReady(entry, liveStatus) ? 'running' : 'pending';
}

function formatRiskLabel(level: DashboardRiskState): string {
    if (level === 'IN_PROGRESS') return 'In progress';
    return level.replace('_', ' ');
}

function riskClass(level: DashboardRiskState): string {
    return level.toLowerCase().replace('_', '-');
}

function formatTimeAgo(value: string | number | undefined): string {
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

function parseTimestamp(value: string | undefined): number {
    if (!value) return 0;
    const timestamp = new Date(value).getTime();
    return Number.isNaN(timestamp) ? 0 : timestamp;
}

function getNextStep(entry: ProjectFlowEntry | null, liveStatus?: DashboardLiveStatus | null): PipelineStep {
    if (!isMetricsReady(entry, liveStatus)) return 'metrics';
    if (!isMlReady(entry, liveStatus)) return 'ml';
    if (!isScaReady(entry, liveStatus)) return 'sca';
    if (!isRiskReady(entry, liveStatus)) return 'risk';
    return 'risk';
}

function getProgress(entry: ProjectFlowEntry | null, liveStatus?: DashboardLiveStatus | null): number {
    const completed = [
        true,
        isMetricsReady(entry, liveStatus),
        isMlReady(entry, liveStatus),
        isScaReady(entry, liveStatus),
        isRiskReady(entry, liveStatus),
    ].filter(Boolean).length;
    return Math.round((completed / 5) * 100);
}

function Dashboard() {
    const navigate = useNavigate();
    const { cache, setProjectEntry, getProjectEntry } = useProjectFlow();
    const [projects, setProjects] = useState<ApiProject[]>([]);
    const [liveStatuses, setLiveStatuses] = useState<Record<string, DashboardLiveStatus>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadProjects = useCallback(async (showLoading = false): Promise<void> => {
        if (showLoading) {
            setIsLoading(true);
        }
        setError(null);
        try {
            const data = await listProjects();
            setProjects(data);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
        } finally {
            if (showLoading) {
                setIsLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        let active = true;
        void loadProjects(true).finally(() => {
            if (!active) return;
        });
        const intervalId = window.setInterval(() => {
            void loadProjects(false);
        }, 30000);
        return () => {
            active = false;
            window.clearInterval(intervalId);
        };
    }, [loadProjects]);

    // One-time data hydration: fetch actual result data directly from the API
    // for projects with a cold cache. This is the ground truth — the /status/* endpoints
    // only track the *current* operation state and will return 'Not Started' for analyses
    // that were completed in a prior session, causing false "incomplete" display.
    const hydrateProjectData = useCallback(async (): Promise<void> => {
        if (projects.length === 0) return;

        await Promise.all(projects.map(async (project) => {
            const existing = getProjectEntry(project.id);
            const patch: ProjectFlowEntry = {};
            let hasPatch = false;

            // Fetch SCA if not cached
            if (existing?.scaScan === undefined) {
                const scaData = await getLatestScan(project.id).catch(() => null);
                patch.scaScan = scaData;
                if (scaData?.status === 'completed') {
                    patch.scaStatus = 'completed';
                }
                hasPatch = true;
            }

            // Fetch risk assessment if not cached — this is the richest single source:
            // it confirms metrics+ML+SCA+risk are all done, and provides risk level/score/counts.
            if (existing?.riskAssessment === undefined) {
                const riskData = await getSavedRiskAssessment(project.id).catch(() => null);
                patch.riskAssessment = riskData;
                if (riskData?.project_summary) {
                    patch.riskAssessmentStatus = 'completed';
                }
                hasPatch = true;
            }

            if (hasPatch) {
                setProjectEntry(project.id, patch);
            }
        }));
    }, [projects, getProjectEntry, setProjectEntry]);

    // Run hydration whenever the projects list changes (on load and refresh)
    useEffect(() => {
        void hydrateProjectData();
    }, [hydrateProjectData]);

    const refreshLiveStatuses = useCallback(async (): Promise<void> => {
        if (projects.length === 0) return;

        const updates = await Promise.all(projects.map(async (project) => {
            const [metrics, ml, sca, analysis, extractionStatus] = await Promise.all([
                getProjectModuleStatus(project.id, 'metrics').catch(() => null),
                getProjectModuleStatus(project.id, 'ml').catch(() => null),
                getProjectModuleStatus(project.id, 'sca').catch(() => null),
                getProjectModuleStatus(project.id, 'analysis').catch(() => null),
                getExtractionStatus(project.id).catch(() => null),
            ]);

            // Proactively hydrate the cache using safe GET-only endpoints.
            // ML is intentionally excluded — no GET endpoint for saved predictions exists.
            const patch: ProjectFlowEntry = {};
            let hasPatch = false;

            const existing = getProjectEntry(project.id);

            if (extractionStatus) {
                const currentStr = JSON.stringify(existing?.extractionStatus);
                const nextStr = JSON.stringify(extractionStatus);
                if (currentStr !== nextStr) {
                    patch.extractionStatus = extractionStatus;
                    hasPatch = true;
                }
            }

            if (sca?.status === 'Ready' && existing?.scaScan === undefined) {
                const scaData = await getLatestScan(project.id).catch(() => null);
                patch.scaScan = scaData;
                if (scaData) {
                    patch.scaStatus = 'completed';
                }
                hasPatch = true;
            }

            if (analysis?.status === 'Ready' && existing?.riskAssessment === undefined) {
                const riskData = await getSavedRiskAssessment(project.id).catch(() => null);
                patch.riskAssessment = riskData;
                if (riskData) {
                    patch.riskAssessmentStatus = 'completed';
                }
                hasPatch = true;
            }

            if (hasPatch) {
                setProjectEntry(project.id, patch);
            }

            return {
                projectId: project.id,
                status: {
                    metrics: metrics?.status ?? null,
                    ml: ml?.status ?? null,
                    sca: sca?.status ?? null,
                    analysis: analysis?.status ?? null,
                    extractionStatus,
                    updatedAt: Date.now(),
                } satisfies DashboardLiveStatus,
            };
        }));

        setLiveStatuses((prev) => {
            const next = { ...prev };
            updates.forEach(({ projectId, status }) => {
                next[projectId] = status;
            });
            return next;
        });
    }, [projects, getProjectEntry, setProjectEntry]);

    useEffect(() => {
        void refreshLiveStatuses();
        const intervalId = window.setInterval(() => {
            void refreshLiveStatuses();
        }, 8000);
        return () => window.clearInterval(intervalId);
    }, [refreshLiveStatuses]);

    const dashboardProjects = useMemo<DashboardProject[]>(() => projects.map((project) => {
        const entry = cache[project.id] ?? null;
        const liveStatus = liveStatuses[project.id] ?? null;
        const riskLevel: DashboardRiskState = entry?.riskAssessment?.project_summary?.overall_risk_level ?? 'IN_PROGRESS';
        const riskScore = entry?.riskAssessment?.project_summary?.overall_risk_score ?? null;
        const nextStep = getNextStep(entry, liveStatus);
        const createdTime = parseTimestamp(project.created_at);
        return {
            ...project,
            entry,
            liveStatus,
            progress: getProgress(entry, liveStatus),
            nextStep,
            nextStepLabel: isRiskReady(entry, liveStatus) ? 'Review report' : pipelineLabels[nextStep],
            riskLevel,
            riskScore,
            scaIssues: entry?.scaScan?.issues?.length ?? 0,
            defectiveFiles: entry?.mlPrediction?.defective_files ?? 0,
            analyzedFiles: entry?.riskAssessment?.project_summary?.total_files ?? entry?.mlPrediction?.total_files ?? entry?.extractionStatus?.total ?? 0,
            createdTime,
        };
    }).sort((a, b) => b.createdTime - a.createdTime), [cache, liveStatuses, projects]);

    const activeProjects = dashboardProjects.filter((project) => project.status === 'ACTIVE').length;
    const completedProjects = dashboardProjects.filter((project) => project.progress === 100).length;
    const projectsNeedingWork = dashboardProjects.filter((project) => project.progress < 100).length;
    const totalScaIssues = dashboardProjects.reduce((sum, project) => sum + project.scaIssues, 0);
    const highRiskProjects = dashboardProjects.filter((project) => (
        project.riskLevel !== 'IN_PROGRESS' && riskPriority[project.riskLevel] >= riskPriority.HIGH
    )).length;
    const avgProgress = dashboardProjects.length > 0
        ? Math.round(dashboardProjects.reduce((sum, project) => sum + project.progress, 0) / dashboardProjects.length)
        : 0;

    const riskDistribution = useMemo(() => {
        const levels: DashboardRiskState[] = ['VERY_HIGH', 'HIGH', 'MEDIUM', 'LOW', 'VERY_LOW', 'IN_PROGRESS'];
        return levels.map((level) => ({
            level,
            count: dashboardProjects.filter((project) => project.riskLevel === level).length,
        })).filter((item) => item.count > 0);
    }, [dashboardProjects]);

    const topRiskProjects = dashboardProjects
        .filter((project) => project.riskLevel !== 'IN_PROGRESS')
        .sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0))
        .slice(0, 4);

    const recentProjects = dashboardProjects.slice(0, 5);
    const pipelineSteps: PipelineStep[] = ['repository', 'metrics', 'ml', 'sca', 'risk'];
    const primaryProject = dashboardProjects[0] ?? null;

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main dashboard-overview-main">
                <section className="dashboard-hero-card">
                    <div className="dashboard-hero-copy">
                        <span className="dashboard-eyebrow">DefexHunter Command Center</span>
                        <h1>Project health, risk, and analysis workflow in one place.</h1>
                        <p>
                            Track repository onboarding, metrics extraction, ML predictions, static analysis, fuzzy risk assessment, and report readiness across your projects.
                        </p>
                    </div>
                    <div className="dashboard-hero-actions">
                        <button className="btn-primary-sm" type="button" onClick={() => { void navigate('/project/new/connect'); }}>
                            New Project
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
                        <p>Detected in cached static analysis scans</p>
                    </div>
                </section>

                <section className="dashboard-grid-primary">
                    <div className="dashboard-panel workflow-panel">
                        <div className="dashboard-panel-header">
                            <div>
                                <h2>Analysis Workflow</h2>
                                <p>Best-practice path from repository to final report.</p>
                            </div>
                            {primaryProject && <span className="dashboard-chip">Latest: {primaryProject.name}</span>}
                        </div>

                        {primaryProject ? (
                            <div className="workflow-steps">
                                {pipelineSteps.map((step, index) => {
                                    const state = getStepState(primaryProject, step);
                                    return (
                                        <button
                                            className={`workflow-step ${state}`}
                                            key={step}
                                            type="button"
                                            onClick={() => { void navigate(pipelineRoutes[step](primaryProject.id)); }}
                                            aria-label={`Open ${pipelineLabels[step]} for ${primaryProject.name}`}
                                        >
                                            <div className="workflow-step-index">{index + 1}</div>
                                            <div>
                                                <strong>{pipelineLabels[step]}</strong>
                                                <span>{state === 'ready' ? 'Ready' : state === 'running' ? 'In progress' : state === 'error' ? 'Needs attention' : 'Pending'}</span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="dashboard-empty-state">
                                <FaProjectDiagram />
                                <p>No projects yet. Create a project to start the analysis workflow.</p>
                            </div>
                        )}
                    </div>

                    <div className="dashboard-panel risk-panel">
                        <div className="dashboard-panel-header">
                            <div>
                                <h2>Risk Posture</h2>
                                <p>Current project-level fuzzy risk distribution.</p>
                            </div>
                        </div>
                        {riskDistribution.length === 0 ? (
                            <div className="dashboard-empty-state compact">
                                <FaChartLine />
                                <p>Run risk assessment to populate posture data.</p>
                            </div>
                        ) : (
                            <div className="risk-distribution-list">
                                {riskDistribution.map((item) => {
                                    const percent = dashboardProjects.length > 0 ? Math.round((item.count / dashboardProjects.length) * 100) : 0;
                                    const className = riskClass(item.level);
                                    const label = formatRiskLabel(item.level);
                                    return (
                                        <div className="risk-distribution-item" key={item.level}>
                                            <div>
                                                <span className={`risk-dot ${className}`} />
                                                <strong>{label}</strong>
                                            </div>
                                            <div className="risk-track"><span className={className} style={{ width: `${percent}%` }} /></div>
                                            <b>{item.count}</b>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>

                <section className="dashboard-grid-secondary">
                    <div className="dashboard-panel projects-panel">
                        <div className="dashboard-panel-header">
                            <div>
                                <h2>Projects Needing Attention</h2>
                                <p>Open the next project and continue from the latest incomplete step.</p>
                            </div>
                        </div>
                        {recentProjects.length === 0 ? (
                            <div className="dashboard-empty-state compact">
                                <FaFolderOpen />
                                <p>{isLoading ? 'Loading projects...' : 'No projects available.'}</p>
                            </div>
                        ) : (
                            <div className="dashboard-project-list">
                                {recentProjects.map((project) => (
                                    <button
                                        className="dashboard-project-row"
                                        key={project.id}
                                        type="button"
                                        onClick={() => { void navigate(`/project/${project.id}`); }}
                                    >
                                        <div className="project-row-main">
                                            <strong>{project.name}</strong>
                                            <span>{project.repo_full_name} · {project.branch}</span>
                                        </div>
                                        <div className="project-row-progress" aria-label={`${project.progress}% complete`}>
                                            <span style={{ width: `${project.progress}%` }} />
                                        </div>
                                        <div className="project-row-meta">
                                            <span className={`risk-pill ${riskClass(project.riskLevel)}`}>{formatRiskLabel(project.riskLevel)}</span>
                                            <span>{project.nextStepLabel}</span>
                                            <span title={project.createdTime ? `Created ${new Date(project.createdTime).toLocaleString()}` : 'Creation date unavailable'}>
                                                Created {formatTimeAgo(project.createdTime)}
                                            </span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="dashboard-panel priority-panel">
                        <div className="dashboard-panel-header">
                            <div>
                                <h2>Priority Queue</h2>
                                <p>Highest project risk scores from completed assessments.</p>
                            </div>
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
                                        className={`priority-item ${riskClass(project.riskLevel)}`}
                                        key={project.id}
                                        type="button"
                                        onClick={() => { void navigate(`/project/${project.id}/analysis-result`); }}
                                    >
                                        <div>
                                            <strong>{project.name}</strong>
                                            <span>{project.analyzedFiles} files · {project.defectiveFiles} ML defects · {project.scaIssues} SCA issues</span>
                                        </div>
                                        <b>{project.riskScore?.toFixed(1) ?? '-'}</b>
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
            </main>
        </div>
    );
}

export default Dashboard;
