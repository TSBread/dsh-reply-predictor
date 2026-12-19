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
  readonly invocation: { readonly kind: 'direct' };
  readonly parameters: readonly ParameterSpec[];
  readonly cancellation?: { readonly parameter: 'signal' };
  readonly result: CodecSpec;
  readonly sourceLocation?: { readonly file: string; readonly line: number; readonly column: number };
}

interface RemoteInfoSpec {
  readonly package: string;
  readonly methods: Readonly<Record<string, MethodSpec>>;
}

interface ZodLike {
  strictObject(shape: Record<string, unknown>): unknown;
}

class NamedInput {
  private readonly parameters: readonly ParameterSpec[];
  private readonly strict: boolean;
  private readonly zod: ZodLike;
  private schema: unknown;
  private projection: { jsonSchema?: Record<string, unknown>; jsonSchemaError?: string } | undefined;

  constructor(parameters: readonly ParameterSpec[], strict: boolean, zod: ZodLike) {
    this.parameters = parameters;
    this.strict = strict;
    this.zod = zod;
  }

  private codec(parameter: ParameterSpec): CodecSpec {
    return (this.strict ? parameter.strictCodec : undefined) ?? parameter.codec;
  }

  create = (): unknown => {
    if (this.schema !== undefined) return this.schema;
    const shape: Record<string, unknown> = {};
    for (const parameter of this.parameters) {
      const value = this.codec(parameter).create() as {
        optional?: () => unknown;
        nonoptional?: () => unknown;
      };
      const isOptional = parameter.source === 'json' && parameter.acceptsUndefined === true;
      shape[parameter.wire ?? parameter.name] = isOptional
        ? value.optional?.() ?? value
        : value.nonoptional?.() ?? value;
    }
    this.schema = this.zod.strictObject(shape);
    return this.schema;
  };

  get jsonSchema(): Record<string, unknown> | undefined {
    return this.project().jsonSchema;
  }

  get jsonSchemaError(): string | undefined {
    return this.project().jsonSchemaError;
  }

  private project(): { jsonSchema?: Record<string, unknown>; jsonSchemaError?: string } {
    if (this.projection !== undefined) return this.projection;
    const unavailable = this.parameters.find((p) => this.codec(p).jsonSchema === undefined);
    if (unavailable !== undefined) {
      this.projection = {
        jsonSchemaError:
          this.codec(unavailable).jsonSchemaError ??
          `No JSON Schema for parameter ${unavailable.wire ?? unavailable.name}`,
      };
      return this.projection;
    }
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const parameter of this.parameters) {
      const wire = parameter.wire ?? parameter.name;
      const codec = this.codec(parameter);
      properties[wire] = {
        ...codec.jsonSchema,
        ...(parameter.description === undefined ? {} : { description: parameter.description }),
      };
      if (!(parameter.source === 'json' && parameter.acceptsUndefined === true)) {
        required.push(wire);
      }
    }
    this.projection = {
      jsonSchema: {
        type: 'object',
        properties,
        required,
        additionalProperties: false,
      },
    };
    return this.projection;
  }
}

export function createTypertRemoteInfo(spec: RemoteInfoSpec, zod: unknown) {
  let index:
    | {
        readonly descriptors: readonly Record<string, unknown>[];
        readonly methods: Record<string, unknown>;
      }
    | undefined;

  const resolve = () => {
    if (index !== undefined) return index;
    const descriptors: Record<string, unknown>[] = [];
    const methods: Record<string, unknown> = Object.create(null);

    for (const [endpoint, definition] of Object.entries(spec.methods)) {
      const sep = endpoint.indexOf('/');
      const namespace = endpoint.slice(0, sep);
      const method = endpoint.slice(sep + 1);
      const parameters = definition.parameters.map((parameter) => ({
        ...parameter,
        wire: parameter.wire ?? parameter.name,
      }));
      const descriptor: Record<string, unknown> = {
        ...definition,
        id: `${spec.package}#${endpoint}`,
        namespace,
        method,
        parameters,
        result: { ...definition.result },
      };
      if (definition.invocation.kind === 'direct') {
        const inputs: [NamedInput?, NamedInput?] = [];
        methods[endpoint] = Object.assign(descriptor, {
          input(options?: { readonly strict?: boolean }) {
            const strict = options?.strict === true;
            const slot = strict ? 1 : 0;
            inputs[slot] ??= new NamedInput(parameters, strict, zod as ZodLike);
            return inputs[slot];
          },
          invoke(remote: Record<string, unknown>, input: Record<string, unknown>, signal?: AbortSignal) {
            const values = parameters.map((p) => input[p.wire]);
            if (definition.cancellation !== undefined) values.push(signal);
            const receiver = Reflect.get(remote, namespace) as Record<string, unknown>;
            const fn = Reflect.get(receiver, method) as (...args: unknown[]) => unknown;
            return fn.apply(receiver, values);
          },
        });
      }
      descriptors.push(descriptor);
    }

    index = { descriptors, methods };
    return index;
  };

  return {
    get package() {
      return spec.package;
    },
    get descriptors() {
      return resolve().descriptors;
    },
    get methods() {
      return resolve().methods;
    },
  };
}
