import type { RequirementsAnalysisReport } from '../types';

export const REQUIREMENTS_ANALYZER_CACHE_KEY = 'defexhunter:requirements-analyzer:v1';
export const REQUIREMENTS_ANALYZER_FILTERS = ['all', 'critical', 'warning', 'info'] as const;

export type RequirementsAnalyzerFilter = typeof REQUIREMENTS_ANALYZER_FILTERS[number];

function isRequirementsAnalyzerFilter(value: unknown): value is RequirementsAnalyzerFilter {
    return typeof value === 'string' && REQUIREMENTS_ANALYZER_FILTERS.some((filter) => filter === value);
}

export interface RequirementsAnalyzerCache {
    result: RequirementsAnalysisReport | null;
    showRequirements: boolean;
    activeFilter: RequirementsAnalyzerFilter;
    submitError: string | null;
}

let cachedSelectedFile: File | null = null;
let cachedAnalysisPromise: Promise<RequirementsAnalysisReport> | null = null;
let analysisRequestId = 0;

type RequirementsAnalysisRunner = (file: File) => Promise<RequirementsAnalysisReport>;

export function getCachedRequirementsFile(): File | null {
    return cachedSelectedFile;
}

export function setCachedRequirementsFile(file: File | null): void {
    cachedSelectedFile = file;
}

export function readRequirementsAnalyzerCache(): RequirementsAnalyzerCache | null {
    if (typeof window === 'undefined') return null;

    try {
        const raw = window.sessionStorage.getItem(REQUIREMENTS_ANALYZER_CACHE_KEY);
        if (!raw) return null;

        const parsed = JSON.parse(raw) as Partial<RequirementsAnalyzerCache>;
        const activeFilter = isRequirementsAnalyzerFilter(parsed.activeFilter)
            ? parsed.activeFilter
            : 'all';

        return {
            result: parsed.result ?? null,
            showRequirements: Boolean(parsed.showRequirements),
            activeFilter,
            submitError: typeof parsed.submitError === 'string' ? parsed.submitError : null,
        };
    } catch {
        window.sessionStorage.removeItem(REQUIREMENTS_ANALYZER_CACHE_KEY);
        return null;
    }
}

export function writeRequirementsAnalyzerCache(cache: RequirementsAnalyzerCache): void {
    if (typeof window === 'undefined') return;

    if (!cache.result && !cache.submitError && !cache.showRequirements && cache.activeFilter === 'all' && cachedSelectedFile === null && cachedAnalysisPromise === null) {
        window.sessionStorage.removeItem(REQUIREMENTS_ANALYZER_CACHE_KEY);
        return;
    }

    window.sessionStorage.setItem(REQUIREMENTS_ANALYZER_CACHE_KEY, JSON.stringify(cache));
}

export function isRequirementsAnalysisRunning(): boolean {
    return cachedAnalysisPromise !== null;
}

export function getRequirementsAnalysisPromise(): Promise<RequirementsAnalysisReport> | null {
    return cachedAnalysisPromise;
}

export function startRequirementsAnalysis(file: File, runner: RequirementsAnalysisRunner): Promise<RequirementsAnalysisReport> {
    if (cachedAnalysisPromise !== null) return cachedAnalysisPromise;

    const requestId = ++analysisRequestId;
    cachedSelectedFile = file;
    cachedAnalysisPromise = runner(file)
        .then((result) => {
            if (requestId === analysisRequestId) {
                const current = readRequirementsAnalyzerCache();
                writeRequirementsAnalyzerCache({
                    result,
                    showRequirements: current?.showRequirements ?? false,
                    activeFilter: 'all',
                    submitError: null,
                });
            }

            return result;
        })
        .catch((err: unknown) => {
            if (requestId === analysisRequestId) {
                const message = err instanceof Error ? err.message : 'Analysis request failed.';
                const current = readRequirementsAnalyzerCache();
                writeRequirementsAnalyzerCache({
                    result: null,
                    showRequirements: current?.showRequirements ?? false,
                    activeFilter: current?.activeFilter ?? 'all',
                    submitError: message,
                });
            }

            throw err;
        })
        .finally(() => {
            if (requestId === analysisRequestId) cachedAnalysisPromise = null;
        });

    return cachedAnalysisPromise;
}

export function clearRequirementsAnalyzerCache(): void {
    analysisRequestId += 1;
    cachedAnalysisPromise = null;
    cachedSelectedFile = null;
    if (typeof window === 'undefined') return;
    window.sessionStorage.removeItem(REQUIREMENTS_ANALYZER_CACHE_KEY);
}
