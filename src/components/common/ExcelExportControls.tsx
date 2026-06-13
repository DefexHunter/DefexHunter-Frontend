import { useEffect, useRef, useState } from 'react';
import { FaFileExcel } from 'react-icons/fa';
import * as XLSX from 'xlsx';
import './ExcelExportControls.css';

export type ExcelRow = Record<string, string | number | boolean | null | undefined>;

type DownloadState = 'idle' | 'preparing' | 'done';

type ExcelExportConfig = {
    rows: ExcelRow[];
    sheetName: string;
    fileName: string;
    maxColumnWidth?: number;
};

type ExcelExportButtonProps = {
    buildExport: () => ExcelExportConfig;
    disabled?: boolean;
    title: string;
    toastFileName: string;
    label?: string;
};

function getColumnWidths(rows: ExcelRow[], maxColumnWidth: number): Array<{ wch: number }> {
    const keys = Object.keys(rows[0] ?? {});
    return keys.map((key) => ({
        wch: Math.min(
            maxColumnWidth,
            Math.max(key.length, ...rows.map((row) => String(row[key] ?? '').length)) + 2,
        ),
    }));
}

export function ExcelExportButton({
    buildExport,
    disabled = false,
    title,
    toastFileName,
    label = 'Export to Excel',
}: ExcelExportButtonProps) {
    const [downloadState, setDownloadState] = useState<DownloadState>('idle');
    const timerRef = useRef<number | null>(null);

    useEffect(() => () => {
        if (timerRef.current != null) window.clearTimeout(timerRef.current);
    }, []);

    const handleExport = (): void => {
        if (timerRef.current != null) window.clearTimeout(timerRef.current);
        setDownloadState('preparing');

        window.setTimeout(() => {
            const { rows, sheetName, fileName, maxColumnWidth = 56 } = buildExport();
            const worksheet = XLSX.utils.json_to_sheet(rows);
            worksheet['!cols'] = getColumnWidths(rows, maxColumnWidth);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
            XLSX.writeFile(workbook, fileName);

            setDownloadState('done');
            timerRef.current = window.setTimeout(() => setDownloadState('idle'), 3500);
        }, 60);
    };

    return (
        <>
            <button
                className="btn-outline-sm excel-export-btn"
                type="button"
                onClick={handleExport}
                disabled={disabled}
                title={title}
            >
                <FaFileExcel aria-hidden="true" />
                <span>{label}</span>
            </button>

            {downloadState !== 'idle' && (
                <div className={`download-toast ${downloadState === 'done' ? 'toast-done' : 'toast-preparing'}`}>
                    <div className="download-toast-icon">
                        {downloadState === 'preparing' ? (
                            <div className="toast-spinner" />
                        ) : (
                            <FaFileExcel aria-hidden="true" />
                        )}
                    </div>
                    <div className="download-toast-body">
                        <span className="download-toast-title">
                            {downloadState === 'preparing' ? 'Preparing file...' : 'Download complete'}
                        </span>
                        <span className="download-toast-sub">{toastFileName}</span>
                    </div>
                    {downloadState === 'done' && (
                        <button
                            className="download-toast-close"
                            type="button"
                            onClick={() => setDownloadState('idle')}
                            aria-label="Dismiss"
                        >
                            x
                        </button>
                    )}
                </div>
            )}
        </>
    );
}
