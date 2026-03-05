export interface Project {
    id: number;
    title: string;
    description: string;
    status: 'Active' | 'In Progress' | 'Archived';
    lastUpdated: string;
    icon: string;
    users: number;
}

export interface Report {
    id: number;
    name: string;
    type: 'PDF' | 'CSV' | 'JSON' | 'XML';
    date: string;
    size: string;
    status: 'Completed' | 'Processing' | 'Failed';
}

export interface AnalyticsStats {
    totalScans: number;
    vulnerabilitiesFound: number;
    mitigationRate: number;
    scansTrend: number;
    vulnerabilitiesTrend: number;
    mitigationTrend: number;
}

export interface ChartData {
    labels: string[];
    values: number[];
}

export interface User {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
    bio?: string;
}

// ── Authentication ────────────────────────────────────────────────
export interface AuthUser {
    id: string;
    username: string;
    role: string;
    github_id: string | null;
    created_at: string;
}

export interface TokenResponse {
    access_token: string;
    refresh_token: string;
    token_type: string;
}

export interface RefreshResponse {
    access_token: string;
    token_type: string;
}
