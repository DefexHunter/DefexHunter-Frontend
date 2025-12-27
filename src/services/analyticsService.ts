import type { AnalyticsStats, ChartData } from '../types';

const MOCK_STATS: AnalyticsStats = {
    totalScans: 5234,
    vulnerabilitiesFound: 128,
    mitigationRate: 84,
    scansTrend: 18,
    vulnerabilitiesTrend: 12,
    mitigationTrend: 4
};

const MOCK_CHART_DATA: ChartData = {
    labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Week 6', 'Week 7', 'Week 8', 'Week 9', 'Week 10', 'Week 11', 'Week 12'],
    values: [40, 65, 45, 80, 55, 90, 70, 85, 60, 75, 50, 65]
};

export const analyticsService = {
    getStats: async (): Promise<AnalyticsStats> => {
        return new Promise((resolve) => {
            setTimeout(() => resolve(MOCK_STATS), 400);
        });
    },

    getChartData: async (): Promise<ChartData> => {
        return new Promise((resolve) => {
            setTimeout(() => resolve(MOCK_CHART_DATA), 500);
        });
    }
};
