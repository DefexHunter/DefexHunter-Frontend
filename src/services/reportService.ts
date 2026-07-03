import type { ReportExportFormat } from '../types';
import { authenticatedApiFetch, throwApiError } from './apiClient';

function getFilenameFromDisposition(disposition: string | null, fallback: string): string {
    if (!disposition) return fallback;
    const quoted = disposition.match(/filename="([^"]+)"/);
    if (quoted?.[1]) return quoted[1];
    const unquoted = disposition.match(/filename=([^;]+)/);
    return unquoted?.[1]?.trim() || fallback;
}

function getReportFilenameFallback(format: ReportExportFormat, projectName?: string | null): string {
    const rawName = projectName?.trim() || 'combined';
    const withoutUrl = rawName.replace(/^https?:\/\//i, '').replace(/^github\.com\//i, '');
    const repoName = withoutUrl.split('/').filter(Boolean).pop()?.replace(/\.git$/i, '') || withoutUrl;
    const filename = repoName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'project';

    return `${filename}-report.${format}`;
}

export async function downloadCombinedReport(
    projectId: string,
    format: ReportExportFormat,
    projectName?: string | null,
): Promise<string> {
    const response = await authenticatedApiFetch(`/reports/projects/${encodeURIComponent(projectId)}/combined/export?format=${encodeURIComponent(format)}`, {}, {
        defaultJsonContentType: false,
    });
    if (!response.ok) await throwApiError(response);

    const blob = await response.blob();
    const filename = getFilenameFromDisposition(
        response.headers.get('Content-Disposition'),
        getReportFilenameFallback(format, projectName),
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    return filename;
}
