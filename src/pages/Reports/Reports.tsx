import { useState, useEffect } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import { reportService } from '../../services/reportService';
import type { Report as ReportType } from '../../types';
import './Reports.css';

function Reports() {
    const [reports, setReports] = useState<ReportType[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchReports = async () => {
            setLoading(true);
            try {
                const data = await reportService.getReports();
                setReports(data);
            } catch (error) {
                console.error("Failed to fetch reports:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchReports();
    }, []);

    const handleDownload = async (id: number) => {
        await reportService.downloadReport(id);
        alert(`Downloaded report ${id}`);
    };

    const handleDelete = async (id: number) => {
        try {
            await reportService.deleteReport(id);
            setReports(reports.filter(r => r.id !== id));
        } catch (error) {
            console.error("Failed to delete report:", error);
        }
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="reports-header">
                    <div>
                        <h1 className="page-title">Reports</h1>
                        <p className="page-subtitle">Generated security reports and logs</p>
                    </div>
                    <div className="reports-actions">
                        <button className="btn-secondary">Filtered Export</button>
                        <button className="btn-primary">Generate New Report</button>
                    </div>
                </header>

                <div className="table-container">
                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                            Loading reports...
                        </div>
                    ) : (
                        <>
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>Report Name</th>
                                        <th>Type</th>
                                        <th>Generated Date</th>
                                        <th>Size</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {reports.map((report) => (
                                        <tr key={report.id}>
                                            <td>
                                                <div className="report-name">
                                                    <span className="file-icon">📄</span>
                                                    {report.name}
                                                </div>
                                            </td>
                                            <td>{report.type}</td>
                                            <td className="report-date">{report.date}</td>
                                            <td style={{ fontFamily: 'monospace' }}>{report.size}</td>
                                            <td>
                                                <span className={`report-status status-${report.status.toLowerCase()}`}>
                                                    {report.status}
                                                </span>
                                            </td>
                                            <td>
                                                <button
                                                    className="action-btn"
                                                    title="Download"
                                                    onClick={() => handleDownload(report.id)}
                                                >
                                                    ⬇️
                                                </button>
                                                <button
                                                    className="action-btn"
                                                    title="Delete"
                                                    onClick={() => handleDelete(report.id)}
                                                >
                                                    🗑️
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <div className="pagination">
                                <button className="page-btn" disabled>Previous</button>
                                <button className="page-btn active">1</button>
                                <button className="page-btn">2</button>
                                <button className="page-btn">3</button>
                                <button className="page-btn">Next</button>
                            </div>
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}

export default Reports;
