import { REPLY_PREDICTOR_REMOTE_INFO } from './typert.shared.js';
import { PLUGIN_PACKAGE_NAME, PLUGIN_SERVICE_NAME } from './types.js';
export const TYPERT = {
    package: PLUGIN_PACKAGE_NAME,
    face: 'host',
    schemas: [],
    get invocations() {
        return REPLY_PREDICTOR_REMOTE_INFO.descriptors;
    },
    model: {
        services: [
            {
                description: 'Predicts the user next reply after completed assistant turns.',
                summary: 'Predicts the user next reply after completed assistant turns.',
                tags: [],
                jsDoc: '/** Predicts the user next reply after completed assistant turns. */',
                key: PLUGIN_SERVICE_NAME,
                exportName: 'ReplyPredictorService',
                members: [
                    {
                        kind: 'method',
                        name: 'snapshot',
                        signature: '@Remote snapshot(request: SessionRequest): PredictionSnapshot',
                        summary: 'Read the latest reply prediction snapshot for a session.',
                    },
                    {
                        kind: 'method',
                        name: 'follow',
                        signature: "@Remote({ mode: 'stream' }) async *follow(request: SessionRequest, signal: AbortSignal): AsyncIterable<PredictionSnapshot>",
                        summary: 'Stream reply prediction snapshots for one session.',
                    },
                    {
                        kind: 'method',
                        name: 'dismiss',
                        signature: '@Remote dismiss(request: DismissRequest): void',
                        summary: 'Dismiss or accept the active reply prediction for a turn.',
                    },
                    {
                        kind: 'method',
                        name: 'refresh',
                        signature: '@Remote refresh(request: SessionRequest): void',
                        summary: 'Trigger a fresh reply prediction for the latest completed turn.',
                    },
                ],
                types: [
                    {
                        name: 'SessionRequest',
                        declaration: 'export interface SessionRequest { readonly sessionId: string; }',
                    },
                    {
                        name: 'DismissRequest',
                        declaration: 'export interface DismissRequest { readonly sessionId: string; readonly turn: number; }',
                    },
                    {
                        name: 'PredictionSnapshot',
                        declaration: 'export interface PredictionSnapshot { readonly sessionId: string; readonly status: string; readonly turn: number | null; readonly text: string | null; readonly updatedAt: number; }',
                    },
                ],
            },
        ],
        events: [],
        objects: [],
    },
};
export default TYPERT;
