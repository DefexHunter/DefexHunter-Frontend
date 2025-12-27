import type { Project } from '../types';

// Mock Data
const MOCK_PROJECTS: Project[] = [
    {
        id: 1,
        title: "DefexHunter Web Scanner",
        description: "Automated vulnerability scanner for web applications using advanced heuristics.",
        status: "Active",
        lastUpdated: "2 hours ago",
        icon: "🛡️",
        users: 4
    },
    {
        id: 2,
        title: "Network Monitor Alpha",
        description: "Real-time packet inspection and anomaly detection system for internal networks.",
        status: "In Progress",
        lastUpdated: "5 mins ago",
        icon: "📡",
        users: 8
    },
    {
        id: 3,
        title: "Legacy API Gateway",
        description: "Maintenance project for the old SOAP API endpoints.",
        status: "Archived",
        lastUpdated: "3 weeks ago",
        icon: "📦",
        users: 2
    },
    {
        id: 4,
        title: "Client Portal V2",
        description: "Next-gen dashboard for clients to view their security reports.",
        status: "Active",
        lastUpdated: "1 day ago",
        icon: "💻",
        users: 12
    },
    {
        id: 5,
        title: "Auth Service Microservice",
        description: "Centralized authentication and authorization service with OAuth2 support.",
        status: "In Progress",
        lastUpdated: "4 hours ago",
        icon: "🔐",
        users: 5
    }
];

export const projectService = {
    getProjects: async (): Promise<Project[]> => {
        // Simulate API delay
        return new Promise((resolve) => {
            setTimeout(() => resolve(MOCK_PROJECTS), 500);
        });
    },

    createProject: async (project: Omit<Project, 'id' | 'lastUpdated'>): Promise<Project> => {
        return new Promise((resolve) => {
            const newProject: Project = {
                ...project,
                id: Math.max(...MOCK_PROJECTS.map(p => p.id)) + 1,
                lastUpdated: 'Just now'
            };
            setTimeout(() => resolve(newProject), 800);
        });
    }
};
