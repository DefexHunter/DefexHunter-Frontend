import type { Report } from '../types';

const MOCK_REPORTS: Report[] = [
    { id: 1, name: "Weekly Vulnerability Scan", type: "PDF", date: "Oct 24, 2023", size: "2.4 MB", status: "Completed" },
    { id: 2, name: "Q3 Security Audit", type: "PDF", date: "Oct 15, 2023", size: "14.2 MB", status: "Completed" },
    { id: 3, name: "Network Penetration Test", type: "CSV", date: "Oct 10, 2023", size: "450 KB", status: "Completed" },
    { id: 4, name: "Compliance Check - ISO 27001", type: "PDF", date: "Oct 05, 2023", size: "5.1 MB", status: "Failed" },
    { id: 5, name: "System Health Summary", type: "JSON", date: "Sep 30, 2023", size: "120 KB", status: "Completed" },
    { id: 6, name: "User Activity Log", type: "CSV", date: "Sep 28, 2023", size: "8.5 MB", status: "Processing" },
];

export const reportService = {
    getReports: async (): Promise<Report[]> => {
        return new Promise((resolve) => {
            setTimeout(() => resolve(MOCK_REPORTS), 600);
        });
    },

    downloadReport: async (id: number): Promise<void> => {
        return new Promise((resolve) => {
            console.log(`Simulating download for report ${id}...`);
            setTimeout(() => resolve(), 1000);
        });
    },

    deleteReport: async (id: number): Promise<void> => {
        return new Promise((resolve) => {
            console.log(`Simulating delete for report ${id}...`);
            setTimeout(() => resolve(), 500);
        });
    }
};
