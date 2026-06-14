import type { DiagramValidationRequest, DiagramValidationResponse } from '../types';

export const DIAGRAM_VALIDATOR_CACHE_KEY = 'defexhunter:diagram-validator:v1';

export interface DiagramValidatorCache {
    diagramName: string;
    diagramContent: string;
    uploadedFileName: string | null;
    result: DiagramValidationResponse | null;
    validationAttempted: boolean;
    submitError: string | null;
}

let validationPromise: Promise<DiagramValidationResponse> | null = null;
let validationRequestId = 0;

type DiagramValidationRunner = (payload: DiagramValidationRequest) => Promise<DiagramValidationResponse>;

export function readDiagramValidatorCache(): DiagramValidatorCache | null {
    if (typeof window === 'undefined') return null;

    try {
        const raw = window.sessionStorage.getItem(DIAGRAM_VALIDATOR_CACHE_KEY);
        if (!raw) return null;

        const parsed = JSON.parse(raw) as Partial<DiagramValidatorCache>;
        return {
            diagramName: typeof parsed.diagramName === 'string' ? parsed.diagramName : '',
            diagramContent: typeof parsed.diagramContent === 'string' ? parsed.diagramContent : '',
            uploadedFileName: typeof parsed.uploadedFileName === 'string' ? parsed.uploadedFileName : null,
            result: parsed.result ?? null,
            validationAttempted: Boolean(parsed.validationAttempted),
            submitError: typeof parsed.submitError === 'string' ? parsed.submitError : null,
        };
    } catch {
        window.sessionStorage.removeItem(DIAGRAM_VALIDATOR_CACHE_KEY);
        return null;
    }
}

export function writeDiagramValidatorCache(cache: DiagramValidatorCache): void {
    if (typeof window === 'undefined') return;
    window.sessionStorage.setItem(DIAGRAM_VALIDATOR_CACHE_KEY, JSON.stringify(cache));
}

export function isDiagramValidationRunning(): boolean {
    return validationPromise !== null;
}

export function getDiagramValidationPromise(): Promise<DiagramValidationResponse> | null {
    return validationPromise;
}

export function startDiagramValidation(payload: DiagramValidationRequest, runner: DiagramValidationRunner): Promise<DiagramValidationResponse> {
    if (validationPromise !== null) return validationPromise;

    const requestId = ++validationRequestId;
    validationPromise = runner(payload)
        .then((result) => {
            if (requestId === validationRequestId) {
                const current = readDiagramValidatorCache();
                writeDiagramValidatorCache({
                    diagramName: current?.diagramName ?? payload.diagram_name ?? '',
                    diagramContent: current?.diagramContent ?? '',
                    uploadedFileName: current?.uploadedFileName ?? null,
                    result,
                    validationAttempted: true,
                    submitError: null,
                });
            }

            return result;
        })
        .catch((err: unknown) => {
            if (requestId === validationRequestId) {
                const message = err instanceof Error ? err.message : 'Validation request failed.';
                const current = readDiagramValidatorCache();
                writeDiagramValidatorCache({
                    diagramName: current?.diagramName ?? payload.diagram_name ?? '',
                    diagramContent: current?.diagramContent ?? '',
                    uploadedFileName: current?.uploadedFileName ?? null,
                    result: null,
                    validationAttempted: true,
                    submitError: message,
                });
            }

            throw err;
        })
        .finally(() => {
            if (requestId === validationRequestId) validationPromise = null;
        });

    return validationPromise;
}

export function clearDiagramValidatorCache(): void {
    validationRequestId += 1;
    validationPromise = null;
    if (typeof window === 'undefined') return;
    window.sessionStorage.removeItem(DIAGRAM_VALIDATOR_CACHE_KEY);
}
