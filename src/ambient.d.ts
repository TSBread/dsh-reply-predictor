declare module '@deepseek-ai/cordis' {
  export interface Context {
    readonly fiber: { readonly uid: number | null };
    readonly reflect: {
      provide(name: string, value: unknown, check?: unknown): () => void;
    };
    readonly logger: {
      debug: (...args: unknown[]) => void;
      info: (...args: unknown[]) => void;
      warn: (...args: unknown[]) => void;
      error: (...args: unknown[]) => void;
    };
    readonly sessions: {
      get(sessionId: string): DshSessionLike | undefined;
    };
    readonly llm: {
      listModels?(provider: string): Promise<ReadonlyArray<{ readonly id: string }>>;
      prepareCall(
        config: {
          readonly provider: string;
          readonly model: string;
          readonly maxTokens?: number;
        },
        signal?: AbortSignal,
        configure?: (
          controls: Record<string, unknown>,
          model: { readonly reasoning?: { readonly efforts?: ReadonlyArray<{ readonly id: string }> } },
        ) => Record<string, unknown>,
      ): Promise<{
        readonly config: Record<string, unknown>;
        stream(options: Record<string, unknown>): AsyncIterable<Record<string, unknown>>;
      }>;
    };
    get(serviceName: string): any;
    on(event: string, listener: (...args: any[]) => any, options?: Record<string, unknown>): () => void;
    effect(callback: () => void | (() => void | Promise<void>), label?: string): () => void;
    inject(deps: string[], callback: (child: Context) => unknown): { dispose(): Promise<void> } & Promise<void>;
    readonly settings?: {
      configure(options: { auto: boolean }, fiber: unknown): () => void;
    };
  }
}

interface DshSessionLike {
  readonly id: string;
  readonly header?: {
    readonly parentSession?: string;
  };
  snapshotEvents(): ReadonlyArray<DshSessionEventLike>;
  requestHeader(): {
    readonly config?: {
      readonly provider?: string;
      readonly model?: string;
    };
  } | undefined;
}

interface DshSessionEventLike {
  readonly seq?: number;
  readonly time?: number;
  readonly type: string;
  readonly data?: Record<string, any>;
}

declare module '@deepseek-ai/schemastery' {
  export interface SchemaNode<T = any> {
    default(value: T): SchemaNode<T>;
    min(value: number): SchemaNode<T>;
    max(value: number): SchemaNode<T>;
    step(value: number): SchemaNode<T>;
    volatile(): SchemaNode<T>;
    description(text: string): SchemaNode<T>;
  }

  interface SchemasteryFn {
    object<T extends Record<string, SchemaNode<any>>>(shape: T): SchemaNode<any>;
    boolean(): SchemaNode<boolean>;
    string(): SchemaNode<string>;
    number(): SchemaNode<number>;
  }

  const z: SchemasteryFn;
  export default z;
}
