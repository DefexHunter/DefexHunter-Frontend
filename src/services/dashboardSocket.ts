import type { DashboardProjectSummary } from '../types';
import { API_BASE_URL, getAccessToken, refreshAccessToken } from './apiClient';

const CLOSE_UNAUTHORIZED = 4401;
const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 10000;
// The server sends something at least every 25 seconds.
const SILENCE_LIMIT_MS = 60000;
const CONNECT_LIMIT_MS = 10000;

type DashboardMessage =
    | { type: 'snapshot'; projects: DashboardProjectSummary[] }
    | { type: 'project_updated'; project: DashboardProjectSummary }
    | { type: 'project_deleted'; project_id: string }
    | { type: 'ping' };

export interface DashboardSocketHandlers {
    onSnapshot: (projects: DashboardProjectSummary[]) => void;
    onProjectUpdated: (project: DashboardProjectSummary) => void;
    onProjectDeleted: (projectId: string) => void;
    onDisconnected: () => void;
}

/**
 * Keeps a live connection open, reconnecting when it drops. Returns a stop function.
 * With a projectId, only that project is sent.
 */
export function openDashboardSocket(handlers: DashboardSocketHandlers, projectId?: string): () => void {
    let socket: WebSocket | null = null;
    let timer: number | undefined;
    let failures = 0;
    let stopped = false;
    let refreshToken = false;
    let gettingToken = false;

    const scheduleReconnect = (): void => {
        if (stopped) return;
        const delay = Math.min(RETRY_BASE_MS * (2 ** failures), RETRY_MAX_MS);
        failures += 1;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void connect(), delay);
    };

    const connect = async (): Promise<void> => {
        if (gettingToken) return;
        window.clearTimeout(timer);
        let token: string | null;
        gettingToken = true;
        try {
            token = (refreshToken ? null : getAccessToken()) ?? await refreshAccessToken();
        } catch {
            // The API is unreachable; the sign-in itself may still be valid.
            if (stopped) return;
            handlers.onDisconnected();
            scheduleReconnect();
            return;
        } finally {
            gettingToken = false;
        }
        // Without a token the session is over, and refreshAccessToken has announced it.
        if (stopped || !token) return;
        refreshToken = false;

        const current = new WebSocket(`${API_BASE_URL.replace(/^http/, 'ws')}/dashboard/ws`);
        socket = current;
        let receivedSnapshot = false;

        const disconnect = (code?: number): void => {
            if (socket !== current) return;
            socket = null;
            window.clearTimeout(timer);
            current.close();
            if (code === CLOSE_UNAUTHORIZED) {
                refreshToken = true;
                if (receivedSnapshot) {
                    // Routine access token expiry: reconnect at once.
                    void connect();
                    return;
                }
            }
            handlers.onDisconnected();
            scheduleReconnect();
        };
        const expectMessageWithin = (limitMs: number): void => {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => disconnect(), limitMs);
        };

        expectMessageWithin(CONNECT_LIMIT_MS);
        current.onopen = () => current.send(JSON.stringify({ type: 'auth', token, project_id: projectId }));
        current.onclose = (event) => disconnect(event.code);
        current.onmessage = (event: MessageEvent<string>) => {
            if (socket !== current) return;
            expectMessageWithin(SILENCE_LIMIT_MS);
            const message = JSON.parse(event.data) as DashboardMessage;
            if (message.type === 'snapshot') {
                receivedSnapshot = true;
                failures = 0;
                handlers.onSnapshot(message.projects);
            } else if (message.type === 'project_updated') {
                handlers.onProjectUpdated(message.project);
            } else if (message.type === 'project_deleted') {
                handlers.onProjectDeleted(message.project_id);
            }
        };
    };

    const reconnectNow = (): void => {
        if (!stopped && !socket && document.visibilityState === 'visible') {
            failures = 0;
            void connect();
        }
    };

    document.addEventListener('visibilitychange', reconnectNow);
    window.addEventListener('online', reconnectNow);
    void connect();

    return () => {
        stopped = true;
        window.clearTimeout(timer);
        document.removeEventListener('visibilitychange', reconnectNow);
        window.removeEventListener('online', reconnectNow);
        const current = socket;
        socket = null;
        current?.close();
    };
}
