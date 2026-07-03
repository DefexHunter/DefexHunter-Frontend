const EMPTY_REPOSITORY_PATTERNS = [
    'no analyzable source files found',
    'no supported programming language was detected',
    'could not auto-detect language from source',
    'no completed metric rows',
    'no completed metrics',
    '__extraction_error__',
];

export const EMPTY_REPOSITORY_ANALYSIS_MESSAGE = 'No supported source files were found in this repository. Add source files in a supported programming language, then check for new commits to run the analysis again.';

export function isEmptyRepositoryAnalysisFailure(...messages: Array<string | null | undefined>): boolean {
    const combined = messages.filter(Boolean).join(' ').toLowerCase();
    return EMPTY_REPOSITORY_PATTERNS.some((pattern) => combined.includes(pattern));
}

export function getAnalysisFailureMessage(
    fallback: string,
    ...messages: Array<string | null | undefined>
): string {
    if (isEmptyRepositoryAnalysisFailure(...messages)) {
        return EMPTY_REPOSITORY_ANALYSIS_MESSAGE;
    }

    return messages.find((message) => Boolean(message?.trim()))?.trim() ?? fallback;
}
