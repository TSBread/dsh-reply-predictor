/**
 * 浏览器与 Node 双端可用的轻量 Typert RemoteInfo 构造器，
 * 与 `@deepseek-ai/dsh-typert-protocol/remote-info` 保持结构一致，
 * 避免浏览器端因未内置该 subpath 而触发 require 缺失。
 */
interface CodecSpec {
    readonly mode: 'strict';
    readonly typeSymbol: string;
    readonly create: () => unknown;
    readonly description?: string;
    readonly jsonSchema?: Record<string, unknown>;
    readonly jsonSchemaError?: string;
    readonly decode?: (value: unknown) => unknown;
    readonly encode?: (value: unknown) => unknown;
}
interface ParameterSpec {
    readonly name: string;
    readonly wire?: string;
    readonly description?: string;
    readonly source: 'json' | 'lookup';
    readonly lookup?: string;
    readonly acceptsUndefined?: boolean;
    readonly codec: CodecSpec;
    readonly strictCodec?: CodecSpec;
}
interface MethodSpec {
    readonly service: string;
    readonly description?: string;
    readonly mode?: 'stream';
    readonly invocation: {
        readonly kind: 'direct';
    };
    readonly parameters: readonly ParameterSpec[];
    readonly cancellation?: {
        readonly parameter: 'signal';
    };
    readonly result: CodecSpec;
    readonly sourceLocation?: {
        readonly file: string;
        readonly line: number;
        readonly column: number;
    };
}
interface RemoteInfoSpec {
    readonly package: string;
    readonly methods: Readonly<Record<string, MethodSpec>>;
}
export declare function createTypertRemoteInfo(spec: RemoteInfoSpec, zod: unknown): {
    readonly package: string;
    readonly descriptors: readonly Record<string, unknown>[];
    readonly methods: Record<string, unknown>;
};
export {};
