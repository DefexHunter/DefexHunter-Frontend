import type { ScaIssue, ScaScanResult } from '../types';

function hasText(value: unknown): boolean {
    return typeof value === 'string' && value.trim().length > 0;
}

function isIssueDisplayReady(issue: ScaIssue): boolean {
    if (!hasText(issue.file) || !hasText(issue.severity) || !hasText(issue.message)) {
        return false;
    }

    if (issue.code === undefined) {
        return false;
    }

    if (issue.llm_analysis == null) {
        return false;
    }

    return hasText(issue.llm_analysis.summary)
        || hasText(issue.llm_analysis.fix)
        || hasText(issue.llm_analysis.classification);
}

export function isScaScanDisplayReady(scan?: ScaScanResult | null): boolean {
    if (!scan || scan.status !== 'completed') {
        return false;
    }

    if (!Array.isArray(scan.issues)) {
        return scan.total_issues === 0;
    }

    if (scan.issues.length === 0) {
        return !scan.total_issues || scan.total_issues === 0;
    }

    if (typeof scan.total_issues === 'number' && scan.total_issues > scan.issues.length) {
        return false;
    }

    return scan.issues.every(isIssueDisplayReady);
}