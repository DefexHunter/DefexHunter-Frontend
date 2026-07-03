import type {
    MlPredictionResponse,
    ScaScanResult,
} from '../types';
import {
    ApiRequestError,
    authenticatedApiFetch,
    throwApiError,
} from './apiClient';


export { ApiRequestError };

export async function getLatestScan(projectId: string): Promise<ScaScanResult | null> {
    const res = await authenticatedApiFetch(`/projects/${encodeURIComponent(projectId)}/sca/latest`);
    if (res.status === 404) return null;
    if (!res.ok) await throwApiError(res);
    return await res.json() as ScaScanResult;
}
export async function predictProject(projectId: string): Promise<MlPredictionResponse> {
    const res = await authenticatedApiFetch(`/projects/${encodeURIComponent(projectId)}/predict`, {
        method: 'POST',
    });

    if (!res.ok) await throwApiError(res);
    return await res.json() as MlPredictionResponse;
}
