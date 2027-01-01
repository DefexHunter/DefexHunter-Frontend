import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ExtractionStatus, FileMetrics, MlModelInfo, MlPredictionResponse, RiskAssessmentResponse, ScaScanResult, ScaStatus } from '../types';
import { riskAssessProject } from '../services/projectService';

const CACHE_KEY = 'defexhunter:project-flow-cache:v1';

type RiskAssessmentStatus = 'idle' | 'running' | 'completed' | 'error';

export type ProjectFlowEntry = {
    /** Commit the cached results belong to. */
    commitSha?: string;
    metrics?: FileMetrics[] | null;
    extractionStatus?: ExtractionStatus | null;
    mlPrediction?: MlPredictionResponse | null;
    mlModelInfo?: MlModelInfo | null;
    scaScanId?: string | null;
    scaStatus?: ScaStatus | null;
    scaScan?: ScaScanResult | null;
    riskAssessment?: RiskAssessmentResponse | null;
    riskAssessmentStatus?: RiskAssessmentStatus;
    riskAssessmentError?: string | null;
    updatedAt?: number;
};

type ProjectFlowCache = Record<string, ProjectFlowEntry>;

type ProjectFlowContextValue = {
    cache: ProjectFlowCache;
    getProjectEntry: (projectId: string) => ProjectFlowEntry | null;
    setProjectEntry: (projectId: string, patch: ProjectFlowEntry) => void;
    clearProjectEntry: (projectId: string) => void;
    ensureRiskAssessment: (projectId: string) => Promise<void>;
};

const ProjectFlowContext = createContext<ProjectFlowContextValue | undefined>(undefined);

function readCache(): ProjectFlowCache {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return {};
        return JSON.parse(raw) as ProjectFlowCache;
    } catch {
        return {};
    }
}

function writeCache(cache: ProjectFlowCache): void {
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
        // Cache is best-effort only.
    }
}

function isMetricsReady(status?: ExtractionStatus | null): boolean {
    if (!status) return false;
    if (typeof status.total !== 'number') return false;
    if (status.total === 0) return false;
    return status.pending === 0 || (status.completed + status.failed >= status.total);
}

function isScaReady(status?: ScaStatus | null): boolean {
    return status === 'completed';
}

export function ProjectFlowProvider({ children }: { children: React.ReactNode }) {
    const [cache, setCache] = useState<ProjectFlowCache>(() => readCache());
    const cacheRef = useRef<ProjectFlowCache>(cache);
    const inFlightRef = useRef<Set<string>>(new Set());
    const writeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        cacheRef.current = cache;
    }, [cache]);

    const scheduleCacheWrite = useCallback((nextCache: ProjectFlowCache) => {
        cacheRef.current = nextCache;
        if (writeTimerRef.current) {
            clearTimeout(writeTimerRef.current);
        }
        writeTimerRef.current = setTimeout(() => {
            writeTimerRef.current = null;
            writeCache(cacheRef.current);
        }, 180);
    }, []);

    useEffect(() => {
        const flushCache = () => {
            if (writeTimerRef.current) {
                clearTimeout(writeTimerRef.current);
                writeTimerRef.current = null;
            }
            writeCache(cacheRef.current);
        };

        window.addEventListener('beforeunload', flushCache);
        return () => {
            window.removeEventListener('beforeunload', flushCache);
            flushCache();
        };
    }, []);

    const setProjectEntry = useCallback((projectId: string, patch: ProjectFlowEntry) => {
        setCache((prev) => {
            const previousEntry = prev[projectId] ?? {};
            const patchChanged = Object.entries(patch).some(([key, value]) => (
                !Object.is(previousEntry[key as keyof ProjectFlowEntry], value)
            ));

            if (!patchChanged) {
                return prev;
            }

            const next: ProjectFlowCache = {
                ...prev,
                [projectId]: {
                    ...previousEntry,
                    ...patch,
                    updatedAt: Date.now(),
                },
            };
            scheduleCacheWrite(next);
            return next;
        });
    }, [scheduleCacheWrite]);

    const clearProjectEntry = useCallback((projectId: string) => {
        setCache((prev) => {
            if (!prev[projectId]) {
                return prev;
            }

            const next = { ...prev };
            delete next[projectId];
            scheduleCacheWrite(next);
            return next;
        });
    }, [scheduleCacheWrite]);

    const getProjectEntry = useCallback((projectId: string) => cacheRef.current[projectId] ?? null, []);

    const ensureRiskAssessment = useCallback(async (projectId: string) => {
        const entry = cacheRef.current[projectId];
        if (!entry) return;
        if (entry.riskAssessmentStatus === 'running') return;
        if (!isMetricsReady(entry.extractionStatus) || !isScaReady(entry.scaStatus)) return;
        if (!entry.scaScanId) return;
        if (!entry.mlPrediction) return;
        if (entry.riskAssessmentStatus === 'completed' && entry.riskAssessment) return;
        if (inFlightRef.current.has(projectId)) return;

        inFlightRef.current.add(projectId);
        setProjectEntry(projectId, { riskAssessmentStatus: 'running', riskAssessmentError: null });
        try {
            const result = await riskAssessProject(projectId, entry.scaScanId);
            setProjectEntry(projectId, {
                riskAssessment: result,
                riskAssessmentStatus: 'completed',
            });
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Failed to run risk assessment.';
            setProjectEntry(projectId, { riskAssessmentStatus: 'error', riskAssessmentError: message });
        } finally {
            inFlightRef.current.delete(projectId);
        }
    }, [setProjectEntry]);

    const value = useMemo<ProjectFlowContextValue>(() => ({
        cache,
        getProjectEntry,
        setProjectEntry,
        clearProjectEntry,
        ensureRiskAssessment,
    }), [cache, clearProjectEntry, ensureRiskAssessment, getProjectEntry, setProjectEntry]);

    return (
        <ProjectFlowContext.Provider value={value}>
            {children}
        </ProjectFlowContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProjectFlow(): ProjectFlowContextValue {
    const ctx = useContext(ProjectFlowContext);
    if (!ctx) {
        throw new Error('useProjectFlow must be used within ProjectFlowProvider');
    }
    return ctx;
}
