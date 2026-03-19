import { useState, useEffect } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import { analyticsService } from '../../services/analyticsService';
import type { AnalyticsStats, ChartData } from '../../types';
import './Analytics.css';

function Analytics() {
    const [stats, setStats] = useState<AnalyticsStats | null>(null);
    const [chartData, setChartData] = useState<ChartData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchAnalytics = async () => {
            setLoading(true);
            try {
                const [statsData, chartData] = await Promise.all([
                    analyticsService.getStats(),
                    analyticsService.getChartData()
                ]);
                setStats(statsData);
                setChartData(chartData);
            } catch (error) {
                console.error("Failed to fetch analytics:", error);
            } finally {
                setLoading(false);
            }
        };

        void fetchAnalytics();
    }, []);

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="analytics-header">
                    <div>
                        <h1 className="page-title">Analytics</h1>
                        <p className="page-subtitle">Visual insights into your security data</p>
                    </div>
                    <div className="date-range-picker">
                        <span>📅</span>
                        <span>Last 30 Days</span>
                    </div>
                </header>

                {loading ? (
                    <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                        Loading analytics...
                    </div>
                ) : (
                    <>
                        {stats && (
                            <div className="stats-grid">
                                <div className="stat-card">
                                    <div className="stat-header">
                                        <span className="stat-label">Total Scans</span>
                                        <span className="stat-icon info">📡</span>
                                    </div>
                                    <div className="stat-value">{stats.totalScans.toLocaleString()}</div>
                                    <div className="stat-trend positive">
                                        <span>↑ {stats.scansTrend}%</span> vs last month
                                    </div>
                                </div>
                                <div className="stat-card">
                                    <div className="stat-header">
                                        <span className="stat-label">Vulnerabilities Found</span>
                                        <span className="stat-icon danger">🐛</span>
                                    </div>
                                    <div className="stat-value">{stats.vulnerabilitiesFound}</div>
                                    <div className="stat-trend negative">
                                        <span>↑ {stats.vulnerabilitiesTrend}%</span> vs last month
                                    </div>
                                </div>
                                <div className="stat-card">
                                    <div className="stat-header">
                                        <span className="stat-label">Mitigation Rate</span>
                                        <span className="stat-icon success">🛡️</span>
                                    </div>
                                    <div className="stat-value">{stats.mitigationRate}%</div>
                                    <div className="stat-trend positive">
                                        <span>↑ {stats.mitigationTrend}%</span> vs last month
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="chart-grid">
                            <div className="chart-card full-width">
                                <div className="chart-header">
                                    <span className="chart-title">Threat Detections Over Time</span>
                                </div>
                                <div className="chart-canvas">
                                    {/* Simulated Bars based on dynamic data */}
                                    {chartData && chartData.values.map((value, i) => (
                                        <div
                                            key={i}
                                            className="chart-bar"
                                            style={{ height: `${value * 3}px` }}
                                            data-value={value}
                                        ></div>
                                    ))}
                                </div>
                                <div className="chart-legend" style={{ justifyContent: 'space-between', padding: '0 20px', fontSize: '0.8rem' }}>
                                    {/* Just showing first few labels for layout simplicity in this mock */}
                                    <span>Week 1</span>
                                    <span>Week 2</span>
                                    <span>Week 3</span>
                                    <span>Week 4</span>
                                </div>
                            </div>

                            <div className="chart-card">
                                <div className="chart-header">
                                    <span className="chart-title">Vulnerability Distribution</span>
                                </div>
                                <div className="donut-chart-wrapper">
                                    <div className="donut-chart">
                                        <div className="donut-center">
                                            <span className="total-label">100%</span>
                                            <span className="total-text">Coverage</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="chart-legend">
                                    <div className="legend-item">
                                        <div className="legend-color" style={{ background: 'var(--primary)' }}></div>
                                        <span>High (65%)</span>
                                    </div>
                                    <div className="legend-item">
                                        <div className="legend-color" style={{ background: 'var(--secondary)' }}></div>
                                        <span>Medium (20%)</span>
                                    </div>
                                    <div className="legend-item">
                                        <div className="legend-color" style={{ background: 'var(--accent)' }}></div>
                                        <span>Low (15%)</span>
                                    </div>
                                </div>
                            </div>

                            <div className="chart-card">
                                <div className="chart-header">
                                    <span className="chart-title">System Health</span>
                                </div>
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '1.5rem' }}>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                                            <span>Server Load</span>
                                            <span>45%</span>
                                        </div>
                                        <div style={{ width: '100%', height: '8px', background: 'var(--bg-muted)', borderRadius: '4px', overflow: 'hidden' }}>
                                            <div style={{ width: '45%', height: '100%', background: 'var(--success, #22c55e)' }}></div>
                                        </div>
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                                            <span>Database Usage</span>
                                            <span>72%</span>
                                        </div>
                                        <div style={{ width: '100%', height: '8px', background: 'var(--bg-muted)', borderRadius: '4px', overflow: 'hidden' }}>
                                            <div style={{ width: '72%', height: '100%', background: 'var(--warning, #f59e0b)' }}></div>
                                        </div>
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                                            <span>API Latency</span>
                                            <span>98ms</span>
                                        </div>
                                        <div style={{ width: '100%', height: '8px', background: 'var(--bg-muted)', borderRadius: '4px', overflow: 'hidden' }}>
                                            <div style={{ width: '25%', height: '100%', background: 'var(--primary)' }}></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}

export default Analytics;
