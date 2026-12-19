import { z } from 'zod';
import { createTypertRemoteInfo } from './remote-info.js';
import { PLUGIN_PACKAGE_NAME, PLUGIN_SERVICE_NAME } from './types.js';
let _sessionReqSchema;
const sessionReqSchema = () => (_sessionReqSchema ??= z.object({
    sessionId: z.string().min(1).describe('Target session id.'),
}));
let _sessionReqStrictSchema;
const sessionReqStrictSchema = () => (_sessionReqStrictSchema ??= z.strictObject({
    sessionId: z.string().min(1).describe('Target session id.'),
}));
let _dismissReqSchema;
const dismissReqSchema = () => (_dismissReqSchema ??= z.object({
    sessionId: z.string().min(1).describe('Target session id.'),
    turn: z.number().int().nonnegative().describe('Turn number to dismiss.'),
}));
let _dismissReqStrictSchema;
const dismissReqStrictSchema = () => (_dismissReqStrictSchema ??= z.strictObject({
    sessionId: z.string().min(1).describe('Target session id.'),
    turn: z.number().int().nonnegative().describe('Turn number to dismiss.'),
}));
let _snapshotSchema;
const snapshotSchema = () => (_snapshotSchema ??= z.object({
    sessionId: z.string().readonly(),
    status: z.union([
        z.literal('idle'),
        z.literal('pending'),
        z.literal('ready'),
        z.literal('dismissed'),
        z.literal('error'),
    ]).readonly(),
    turn: z.number().int().nullable().readonly(),
    text: z.string().nullable().readonly(),
    updatedAt: z.number().readonly(),
    route: z
        .object({
        provider: z.string().readonly(),
        model: z.string().readonly(),
    })
        .readonly()
        .optional(),
    error: z.string().readonly().optional(),
}));
let _voidSchema;
const voidSchema = () => (_voidSchema ??= z.void());
const sessionReqJsonSchema = {
    type: 'object',
    properties: {
        sessionId: { type: 'string', description: 'Target session id.' },
    },
    required: ['sessionId'],
    additionalProperties: true,
};
const sessionReqStrictJsonSchema = {
    ...sessionReqJsonSchema,
    additionalProperties: false,
};
const dismissReqJsonSchema = {
    type: 'object',
    properties: {
        sessionId: { type: 'string', description: 'Target session id.' },
        turn: { type: 'number', description: 'Turn number to dismiss.' },
    },
    required: ['sessionId', 'turn'],
    additionalProperties: true,
};
const dismissReqStrictJsonSchema = {
    ...dismissReqJsonSchema,
    additionalProperties: false,
};
const snapshotJsonSchema = {
    type: 'object',
    properties: {
        sessionId: { type: 'string' },
        status: { type: 'string', enum: ['idle', 'pending', 'ready', 'dismissed', 'error'] },
        turn: { type: ['number', 'null'] },
        text: { type: ['string', 'null'] },
        updatedAt: { type: 'number' },
        route: {
            type: 'object',
            properties: {
                provider: { type: 'string' },
                model: { type: 'string' },
            },
            required: ['provider', 'model'],
            additionalProperties: true,
        },
        error: { type: 'string' },
    },
    required: ['sessionId', 'status', 'turn', 'text', 'updatedAt'],
    additionalProperties: true,
};
export const REPLY_PREDICTOR_REMOTE_INFO = createTypertRemoteInfo({
    package: PLUGIN_PACKAGE_NAME,
    methods: {
        [`${PLUGIN_SERVICE_NAME}/snapshot`]: {
            service: PLUGIN_SERVICE_NAME,
            description: 'Read the latest reply prediction snapshot for a session.',
            invocation: { kind: 'direct' },
            parameters: [
                {
                    name: 'request',
                    description: 'Target session request.',
                    source: 'json',
                    codec: {
                        mode: 'strict',
                        typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
                        create: sessionReqSchema,
                        jsonSchema: sessionReqJsonSchema,
                    },
                    strictCodec: {
                        mode: 'strict',
                        typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
                        create: sessionReqStrictSchema,
                        jsonSchema: sessionReqStrictJsonSchema,
                    },
                },
            ],
            result: {
                mode: 'strict',
                typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#PredictionSnapshot`,
                create: snapshotSchema,
                description: 'Current prediction snapshot.',
                jsonSchema: snapshotJsonSchema,
            },
            sourceLocation: { file: 'src/index.ts', line: 1, column: 1 },
        },
        [`${PLUGIN_SERVICE_NAME}/follow`]: {
            service: PLUGIN_SERVICE_NAME,
            description: 'Stream reply prediction snapshots for one session.',
            mode: 'stream',
            invocation: { kind: 'direct' },
            parameters: [
                {
                    name: 'request',
                    description: 'Target session request.',
                    source: 'json',
                    codec: {
                        mode: 'strict',
                        typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
                        create: sessionReqSchema,
                        jsonSchema: sessionReqJsonSchema,
                    },
                    strictCodec: {
                        mode: 'strict',
                        typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
                        create: sessionReqStrictSchema,
                        jsonSchema: sessionReqStrictJsonSchema,
                    },
                },
            ],
            cancellation: { parameter: 'signal' },
            result: {
                mode: 'strict',
                typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#PredictionSnapshot`,
                create: snapshotSchema,
                description: 'Initial and subsequent prediction snapshots.',
                jsonSchema: snapshotJsonSchema,
            },
            sourceLocation: { file: 'src/index.ts', line: 1, column: 1 },
        },
        [`${PLUGIN_SERVICE_NAME}/dismiss`]: {
            service: PLUGIN_SERVICE_NAME,
            description: 'Dismiss or accept the active reply prediction for a turn.',
            invocation: { kind: 'direct' },
            parameters: [
                {
                    name: 'request',
                    description: 'Session and turn to dismiss.',
                    source: 'json',
                    codec: {
                        mode: 'strict',
                        typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#DismissRequest`,
                        create: dismissReqSchema,
                        jsonSchema: dismissReqJsonSchema,
                    },
                    strictCodec: {
                        mode: 'strict',
                        typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#DismissRequest`,
                        create: dismissReqStrictSchema,
                        jsonSchema: dismissReqStrictJsonSchema,
                    },
                },
            ],
            result: {
                mode: 'strict',
                typeSymbol: `${PLUGIN_PACKAGE_NAME}#${PLUGIN_SERVICE_NAME}/dismiss:result`,
                create: voidSchema,
                description: 'Dismissed acknowledgement.',
                jsonSchema: { type: 'null' },
            },
            sourceLocation: { file: 'src/index.ts', line: 1, column: 1 },
        },
        [`${PLUGIN_SERVICE_NAME}/refresh`]: {
            service: PLUGIN_SERVICE_NAME,
            description: 'Trigger a fresh reply prediction for the latest completed turn.',
            invocation: { kind: 'direct' },
            parameters: [
                {
                    name: 'request',
                    description: 'Target session request.',
                    source: 'json',
                    codec: {
                        mode: 'strict',
                        typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
                        create: sessionReqSchema,
                        jsonSchema: sessionReqJsonSchema,
                    },
                    strictCodec: {
                        mode: 'strict',
                        typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
                        create: sessionReqStrictSchema,
                        jsonSchema: sessionReqStrictJsonSchema,
                    },
                },
            ],
            result: {
                mode: 'strict',
                typeSymbol: `${PLUGIN_PACKAGE_NAME}#${PLUGIN_SERVICE_NAME}/refresh:result`,
                create: voidSchema,
                description: 'Refresh scheduled.',
                jsonSchema: { type: 'null' },
            },
            sourceLocation: { file: 'src/index.ts', line: 1, column: 1 },
        },
    },
}, z);
