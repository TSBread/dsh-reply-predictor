export declare const TYPERT: {
    package: string;
    face: "host";
    schemas: readonly Record<string, unknown>[];
    readonly invocations: readonly Record<string, unknown>[];
    model: {
        services: {
            description: string;
            summary: string;
            tags: readonly string[];
            jsDoc: string;
            key: string;
            exportName: string;
            members: {
                kind: "method";
                name: string;
                signature: string;
                summary: string;
            }[];
            types: {
                name: string;
                declaration: string;
            }[];
        }[];
        events: readonly Record<string, unknown>[];
        objects: readonly Record<string, unknown>[];
    };
};
export default TYPERT;
