import type { ScaScanResult } from '../types';

export function isScaScanDisplayReady(scan?: ScaScanResult | null): boolean {
    return scan?.status === 'completed';
}
