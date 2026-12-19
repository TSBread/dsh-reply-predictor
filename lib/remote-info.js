/**
 * 浏览器与 Node 双端可用的轻量 Typert RemoteInfo 构造器，
 * 与 `@deepseek-ai/dsh-typert-protocol/remote-info` 保持结构一致，
 * 避免浏览器端因未内置该 subpath 而触发 require 缺失。
 */
class NamedInput {
    parameters;
    strict;
    zod;
    schema;
    projection;
    constructor(parameters, strict, zod) {
        this.parameters = parameters;
        this.strict = strict;
        this.zod = zod;
    }
    codec(parameter) {
        return (this.strict ? parameter.strictCodec : undefined) ?? parameter.codec;
    }
    create = () => {
        if (this.schema !== undefined)
            return this.schema;
        const shape = {};
        for (const parameter of this.parameters) {
            const value = this.codec(parameter).create();
            const isOptional = parameter.source === 'json' && parameter.acceptsUndefined === true;
            shape[parameter.wire ?? parameter.name] = isOptional
                ? value.optional?.() ?? value
                : value.nonoptional?.() ?? value;
        }
        this.schema = this.zod.strictObject(shape);
        return this.schema;
    };
    get jsonSchema() {
        return this.project().jsonSchema;
    }
    get jsonSchemaError() {
        return this.project().jsonSchemaError;
    }
    project() {
        if (this.projection !== undefined)
            return this.projection;
        const unavailable = this.parameters.find((p) => this.codec(p).jsonSchema === undefined);
        if (unavailable !== undefined) {
            this.projection = {
                jsonSchemaError: this.codec(unavailable).jsonSchemaError ??
                    `No JSON Schema for parameter ${unavailable.wire ?? unavailable.name}`,
            };
            return this.projection;
        }
        const properties = {};
        const required = [];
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
export function createTypertRemoteInfo(spec, zod) {
    let index;
    const resolve = () => {
        if (index !== undefined)
            return index;
        const descriptors = [];
        const methods = Object.create(null);
        for (const [endpoint, definition] of Object.entries(spec.methods)) {
            const sep = endpoint.indexOf('/');
            const namespace = endpoint.slice(0, sep);
            const method = endpoint.slice(sep + 1);
            const parameters = definition.parameters.map((parameter) => ({
                ...parameter,
                wire: parameter.wire ?? parameter.name,
            }));
            const descriptor = {
                ...definition,
                id: `${spec.package}#${endpoint}`,
                namespace,
                method,
                parameters,
                result: { ...definition.result },
            };
            if (definition.invocation.kind === 'direct') {
                const inputs = [];
                methods[endpoint] = Object.assign(descriptor, {
                    input(options) {
                        const strict = options?.strict === true;
                        const slot = strict ? 1 : 0;
                        inputs[slot] ??= new NamedInput(parameters, strict, zod);
                        return inputs[slot];
                    },
                    invoke(remote, input, signal) {
                        const values = parameters.map((p) => input[p.wire]);
                        if (definition.cancellation !== undefined)
                            values.push(signal);
                        const receiver = Reflect.get(remote, namespace);
                        const fn = Reflect.get(receiver, method);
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
