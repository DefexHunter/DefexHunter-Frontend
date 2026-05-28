export type PipelineProcessStatus = 'pending' | 'running' | 'finished' | 'error';

const PROJECT_FLOW_CACHE_KEY = 'defexhunter:project-flow-cache:v1';
const SCA_SCAN_CACHE_KEY = 'defexhunter:sca:last-scan:v1';
const ML_STATUS_CACHE_KEY = 'defexhunter:ml:last-status:v1';
const RISK_RESULT_CACHE_KEY = 'defexhunter:risk-assess:last-result:v2';
const SCA_SCAN_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const ML_STATUS_RUNNING_TTL_MS = 1000 * 60 * 20;

type CachedScanEntry = {
    scanId: string;
    updatedAt: number;
};

type CachedScanMap = Record<string, CachedScanEntry>;

type CachedMlEntry = {
    status: PipelineProcessStatus;
    updatedAt: number;
};

type CachedMlMap = Record<string, CachedMlEntry>;

function readJsonCache<T>(key: string): T | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

function writeJsonCache<T>(key: string, value: T): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Storage is best-effort for UI status hints.
    }
}

export function getCachedScaScanId(projectId: string): string | null {
    const cache = readJsonCache<CachedScanMap>(SCA_SCAN_CACHE_KEY);
    if (!cache) return null;
    const entry = cache[projectId];
    if (!entry) return null;

    if (Date.now() - entry.updatedAt > SCA_SCAN_CACHE_TTL_MS) {
        delete cache[projectId];
        writeJsonCache(SCA_SCAN_CACHE_KEY, cache);
        return null;
    }

    return entry.scanId;
}

export function saveCachedScaScanId(projectId: string, scanId: string): void {
    const cache = readJsonCache<CachedScanMap>(SCA_SCAN_CACHE_KEY) ?? {};
    cache[projectId] = { scanId, updatedAt: Date.now() };
    writeJsonCache(SCA_SCAN_CACHE_KEY, cache);
}

export function clearCachedScaScanId(projectId: string): void {
    const cache = readJsonCache<CachedScanMap>(SCA_SCAN_CACHE_KEY);
    if (!cache || !cache[projectId]) return;
    delete cache[projectId];
    writeJsonCache(SCA_SCAN_CACHE_KEY, cache);
}

export function getCachedMlStatus(projectId: string): PipelineProcessStatus {
    const cache = readJsonCache<CachedMlMap>(ML_STATUS_CACHE_KEY);
    if (!cache) return 'pending';

    const entry = cache[projectId];
    if (!entry) return 'pending';

    if (entry.status === 'running' && Date.now() - entry.updatedAt > ML_STATUS_RUNNING_TTL_MS) {
        return 'pending';
    }

    return entry.status;
}

export function writeCachedMlStatus(projectId: string, status: PipelineProcessStatus): void {
    const cache = readJsonCache<CachedMlMap>(ML_STATUS_CACHE_KEY) ?? {};
    cache[projectId] = { status, updatedAt: Date.now() };
    writeJsonCache(ML_STATUS_CACHE_KEY, cache);
}

function clearMapEntry(key: string, projectId: string): void {
    const cache = readJsonCache<Record<string, unknown>>(key);
    if (!cache || !(projectId in cache)) return;
    delete cache[projectId];
    writeJsonCache(key, cache);
}

export function clearProjectFlowArtifacts(projectId: string): void {
    clearMapEntry(PROJECT_FLOW_CACHE_KEY, projectId);
    clearMapEntry(SCA_SCAN_CACHE_KEY, projectId);
    clearMapEntry(ML_STATUS_CACHE_KEY, projectId);
    clearMapEntry(RISK_RESULT_CACHE_KEY, projectId);
}
