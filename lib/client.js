window.__ModuleLoader__.load({
	id: "dsh-reply-predictor",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		var __defProp = Object.defineProperty;
		var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
		var __getOwnPropNames = Object.getOwnPropertyNames;
		var __hasOwnProp = Object.prototype.hasOwnProperty;
		var __export = (target, all) => {
		  for (var name in all)
		    __defProp(target, name, { get: all[name], enumerable: true });
		};
		var __copyProps = (to, from, except, desc) => {
		  if (from && typeof from === "object" || typeof from === "function") {
		    for (let key of __getOwnPropNames(from))
		      if (!__hasOwnProp.call(to, key) && key !== except)
		        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
		  }
		  return to;
		};
		var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

		// src/client/index.ts
		var index_exports = {};
		__export(index_exports, {
		  apply: () => apply,
		  inject: () => inject
		});
		module.exports = __toCommonJS(index_exports);

		// src/typert.shared.ts
		var import_zod = require("zod");

		// src/remote-info.ts
		var NamedInput = class {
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
		    return (this.strict ? parameter.strictCodec : void 0) ?? parameter.codec;
		  }
		  create = () => {
		    if (this.schema !== void 0) return this.schema;
		    const shape = {};
		    for (const parameter of this.parameters) {
		      const value = this.codec(parameter).create();
		      const isOptional = parameter.source === "json" && parameter.acceptsUndefined === true;
		      shape[parameter.wire ?? parameter.name] = isOptional ? value.optional?.() ?? value : value.nonoptional?.() ?? value;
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
		    if (this.projection !== void 0) return this.projection;
		    const unavailable = this.parameters.find((p) => this.codec(p).jsonSchema === void 0);
		    if (unavailable !== void 0) {
		      this.projection = {
		        jsonSchemaError: this.codec(unavailable).jsonSchemaError ?? `No JSON Schema for parameter ${unavailable.wire ?? unavailable.name}`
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
		        ...parameter.description === void 0 ? {} : { description: parameter.description }
		      };
		      if (!(parameter.source === "json" && parameter.acceptsUndefined === true)) {
		        required.push(wire);
		      }
		    }
		    this.projection = {
		      jsonSchema: {
		        type: "object",
		        properties,
		        required,
		        additionalProperties: false
		      }
		    };
		    return this.projection;
		  }
		};
		function createTypertRemoteInfo(spec, zod) {
		  let index;
		  const resolve = () => {
		    if (index !== void 0) return index;
		    const descriptors = [];
		    const methods = /* @__PURE__ */ Object.create(null);
		    for (const [endpoint, definition] of Object.entries(spec.methods)) {
		      const sep = endpoint.indexOf("/");
		      const namespace = endpoint.slice(0, sep);
		      const method = endpoint.slice(sep + 1);
		      const parameters = definition.parameters.map((parameter) => ({
		        ...parameter,
		        wire: parameter.wire ?? parameter.name
		      }));
		      const descriptor = {
		        ...definition,
		        id: `${spec.package}#${endpoint}`,
		        namespace,
		        method,
		        parameters,
		        result: { ...definition.result }
		      };
		      if (definition.invocation.kind === "direct") {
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
		            if (definition.cancellation !== void 0) values.push(signal);
		            const receiver = Reflect.get(remote, namespace);
		            const fn = Reflect.get(receiver, method);
		            return fn.apply(receiver, values);
		          }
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
		    }
		  };
		}

		// src/types.ts
		var PLUGIN_PACKAGE_NAME = "dsh-reply-predictor";
		var PLUGIN_SERVICE_NAME = "replyPredictor";
		var PLUGIN_ENTRY_ID = "reply-predictor";
		var LOCALE_NAMESPACE = "replyPredictor";
		function createIdleSnapshot(sessionId, status = "idle", turn = null) {
		  return {
		    sessionId,
		    status,
		    turn,
		    text: null,
		    updatedAt: Date.now()
		  };
		}

		// src/typert.shared.ts
		var _sessionReqSchema;
		var sessionReqSchema = () => _sessionReqSchema ??= import_zod.z.object({
		  sessionId: import_zod.z.string().min(1).describe("Target session id.")
		});
		var _sessionReqStrictSchema;
		var sessionReqStrictSchema = () => _sessionReqStrictSchema ??= import_zod.z.strictObject({
		  sessionId: import_zod.z.string().min(1).describe("Target session id.")
		});
		var _dismissReqSchema;
		var dismissReqSchema = () => _dismissReqSchema ??= import_zod.z.object({
		  sessionId: import_zod.z.string().min(1).describe("Target session id."),
		  turn: import_zod.z.number().int().nonnegative().describe("Turn number to dismiss.")
		});
		var _dismissReqStrictSchema;
		var dismissReqStrictSchema = () => _dismissReqStrictSchema ??= import_zod.z.strictObject({
		  sessionId: import_zod.z.string().min(1).describe("Target session id."),
		  turn: import_zod.z.number().int().nonnegative().describe("Turn number to dismiss.")
		});
		var _snapshotSchema;
		var snapshotSchema = () => _snapshotSchema ??= import_zod.z.object({
		  sessionId: import_zod.z.string().readonly(),
		  status: import_zod.z.union([
		    import_zod.z.literal("idle"),
		    import_zod.z.literal("pending"),
		    import_zod.z.literal("ready"),
		    import_zod.z.literal("dismissed"),
		    import_zod.z.literal("error")
		  ]).readonly(),
		  turn: import_zod.z.number().int().nullable().readonly(),
		  text: import_zod.z.string().nullable().readonly(),
		  updatedAt: import_zod.z.number().readonly(),
		  route: import_zod.z.object({
		    provider: import_zod.z.string().readonly(),
		    model: import_zod.z.string().readonly()
		  }).readonly().optional(),
		  error: import_zod.z.string().readonly().optional()
		});
		var _voidSchema;
		var voidSchema = () => _voidSchema ??= import_zod.z.void();
		var sessionReqJsonSchema = {
		  type: "object",
		  properties: {
		    sessionId: { type: "string", description: "Target session id." }
		  },
		  required: ["sessionId"],
		  additionalProperties: true
		};
		var sessionReqStrictJsonSchema = {
		  ...sessionReqJsonSchema,
		  additionalProperties: false
		};
		var dismissReqJsonSchema = {
		  type: "object",
		  properties: {
		    sessionId: { type: "string", description: "Target session id." },
		    turn: { type: "number", description: "Turn number to dismiss." }
		  },
		  required: ["sessionId", "turn"],
		  additionalProperties: true
		};
		var dismissReqStrictJsonSchema = {
		  ...dismissReqJsonSchema,
		  additionalProperties: false
		};
		var snapshotJsonSchema = {
		  type: "object",
		  properties: {
		    sessionId: { type: "string" },
		    status: { type: "string", enum: ["idle", "pending", "ready", "dismissed", "error"] },
		    turn: { type: ["number", "null"] },
		    text: { type: ["string", "null"] },
		    updatedAt: { type: "number" },
		    route: {
		      type: "object",
		      properties: {
		        provider: { type: "string" },
		        model: { type: "string" }
		      },
		      required: ["provider", "model"],
		      additionalProperties: true
		    },
		    error: { type: "string" }
		  },
		  required: ["sessionId", "status", "turn", "text", "updatedAt"],
		  additionalProperties: true
		};
		var REPLY_PREDICTOR_REMOTE_INFO = createTypertRemoteInfo(
		  {
		    package: PLUGIN_PACKAGE_NAME,
		    methods: {
		      [`${PLUGIN_SERVICE_NAME}/snapshot`]: {
		        service: PLUGIN_SERVICE_NAME,
		        description: "Read the latest reply prediction snapshot for a session.",
		        invocation: { kind: "direct" },
		        parameters: [
		          {
		            name: "request",
		            description: "Target session request.",
		            source: "json",
		            codec: {
		              mode: "strict",
		              typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
		              create: sessionReqSchema,
		              jsonSchema: sessionReqJsonSchema
		            },
		            strictCodec: {
		              mode: "strict",
		              typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
		              create: sessionReqStrictSchema,
		              jsonSchema: sessionReqStrictJsonSchema
		            }
		          }
		        ],
		        result: {
		          mode: "strict",
		          typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#PredictionSnapshot`,
		          create: snapshotSchema,
		          description: "Current prediction snapshot.",
		          jsonSchema: snapshotJsonSchema
		        },
		        sourceLocation: { file: "src/index.ts", line: 1, column: 1 }
		      },
		      [`${PLUGIN_SERVICE_NAME}/follow`]: {
		        service: PLUGIN_SERVICE_NAME,
		        description: "Stream reply prediction snapshots for one session.",
		        mode: "stream",
		        invocation: { kind: "direct" },
		        parameters: [
		          {
		            name: "request",
		            description: "Target session request.",
		            source: "json",
		            codec: {
		              mode: "strict",
		              typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
		              create: sessionReqSchema,
		              jsonSchema: sessionReqJsonSchema
		            },
		            strictCodec: {
		              mode: "strict",
		              typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
		              create: sessionReqStrictSchema,
		              jsonSchema: sessionReqStrictJsonSchema
		            }
		          }
		        ],
		        cancellation: { parameter: "signal" },
		        result: {
		          mode: "strict",
		          typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#PredictionSnapshot`,
		          create: snapshotSchema,
		          description: "Initial and subsequent prediction snapshots.",
		          jsonSchema: snapshotJsonSchema
		        },
		        sourceLocation: { file: "src/index.ts", line: 1, column: 1 }
		      },
		      [`${PLUGIN_SERVICE_NAME}/dismiss`]: {
		        service: PLUGIN_SERVICE_NAME,
		        description: "Dismiss or accept the active reply prediction for a turn.",
		        invocation: { kind: "direct" },
		        parameters: [
		          {
		            name: "request",
		            description: "Session and turn to dismiss.",
		            source: "json",
		            codec: {
		              mode: "strict",
		              typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#DismissRequest`,
		              create: dismissReqSchema,
		              jsonSchema: dismissReqJsonSchema
		            },
		            strictCodec: {
		              mode: "strict",
		              typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#DismissRequest`,
		              create: dismissReqStrictSchema,
		              jsonSchema: dismissReqStrictJsonSchema
		            }
		          }
		        ],
		        result: {
		          mode: "strict",
		          typeSymbol: `${PLUGIN_PACKAGE_NAME}#${PLUGIN_SERVICE_NAME}/dismiss:result`,
		          create: voidSchema,
		          description: "Dismissed acknowledgement.",
		          jsonSchema: { type: "null" }
		        },
		        sourceLocation: { file: "src/index.ts", line: 1, column: 1 }
		      },
		      [`${PLUGIN_SERVICE_NAME}/refresh`]: {
		        service: PLUGIN_SERVICE_NAME,
		        description: "Trigger a fresh reply prediction for the latest completed turn.",
		        invocation: { kind: "direct" },
		        parameters: [
		          {
		            name: "request",
		            description: "Target session request.",
		            source: "json",
		            codec: {
		              mode: "strict",
		              typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
		              create: sessionReqSchema,
		              jsonSchema: sessionReqJsonSchema
		            },
		            strictCodec: {
		              mode: "strict",
		              typeSymbol: `${PLUGIN_PACKAGE_NAME}/types#SessionRequest`,
		              create: sessionReqStrictSchema,
		              jsonSchema: sessionReqStrictJsonSchema
		            }
		          }
		        ],
		        result: {
		          mode: "strict",
		          typeSymbol: `${PLUGIN_PACKAGE_NAME}#${PLUGIN_SERVICE_NAME}/refresh:result`,
		          create: voidSchema,
		          description: "Refresh scheduled.",
		          jsonSchema: { type: "null" }
		        },
		        sourceLocation: { file: "src/index.ts", line: 1, column: 1 }
		      }
		    }
		  },
		  import_zod.z
		);

		// src/typert.remote-client.ts
		var TYPERT_REMOTE = REPLY_PREDICTOR_REMOTE_INFO;

		// src/client/locales.ts
		var NS = LOCALE_NAMESPACE;
		var zh = {
		  "ghost.tabHint": "Tab",
		  "ghost.pending": "\u6B63\u5728\u9884\u6D4B\u56DE\u590D\u2026",
		  "ghost.ariaLabel": "\u9884\u6D4B\u7684\u4E0B\u4E00\u53E5\u56DE\u590D\uFF1A{text}\uFF0C\u6309 Tab \u586B\u5165\uFF0C\u6309 Esc \u5FFD\u7565",
		  "settings.save": "\u4FDD\u5B58",
		  "settings.discard": "\u653E\u5F03\u66F4\u6539",
		  "settings.saving": "\u4FDD\u5B58\u4E2D\u2026",
		  "settings.readOnly": "\u5F53\u524D\u914D\u7F6E\u4E3A\u53EA\u8BFB\u3002",
		  "settings.saveFailed": "\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u914D\u7F6E\u503C\u3002",
		  "settings.overridden": "\u5DF2\u81EA\u5B9A\u4E49",
		  "settings.reset": "\u6062\u590D\u9ED8\u8BA4",
		  "settings.invalid": "\u8F93\u5165\u503C\u4E0D\u5408\u6CD5",
		  "settings.notice": "\u6BCF\u6B21\u4E3B\u4F1A\u8BDD AI \u56DE\u590D\u5B8C\u6210\u540E\uFF0C\u63D2\u4EF6\u4F1A\u5728\u540E\u53F0\u53D1\u9001\u4E00\u6B21\u77ED\u8F93\u51FA\u8BF7\u6C42\u4EE5\u9884\u6D4B\u4F60\u7684\u4E0B\u4E00\u53E5\u56DE\u590D\uFF08\u81EA\u52A8\u5173\u95ED/\u9009\u7528\u6700\u4F4E\u63A8\u7406\u6863\u4F4D\uFF09\u3002",
		  "settings.enabled": "\u542F\u7528\u5BF9\u8BDD\u6846\u9884\u6D4B",
		  "settings.enabledHint": "\u5173\u95ED\u540E\u4E0D\u518D\u81EA\u52A8\u89E6\u53D1\u540E\u53F0\u9884\u6D4B\u8BF7\u6C42\u3002",
		  "settings.preferFastModel": "Pro \u6A21\u578B\u81EA\u52A8\u964D\u7EA7\u4E3A Flash",
		  "settings.preferFastModelHint": "\u672A\u624B\u52A8\u6307\u5B9A\u6A21\u578B\u4E14\u5F53\u524D\u4F1A\u8BDD\u4F7F\u7528 Pro \u6A21\u578B\u65F6\uFF0C\u81EA\u52A8\u6539\u7528\u540C\u63D0\u4F9B\u5546\u7684 Flash \u6A21\u578B\u4EE5\u8282\u7701\u6D88\u8017\u3002",
		  "settings.predictOnOpen": "\u6253\u5F00\u5386\u53F2\u4F1A\u8BDD\u65F6\u81EA\u52A8\u8865\u9884\u6D4B",
		  "settings.predictOnOpenHint": "\u5207\u6362\u5230\u5DF2\u6709\u5DF2\u5B8C\u6210\u56DE\u590D\u7684\u5386\u53F2\u4F1A\u8BDD\u65F6\uFF0C\u7ACB\u5373\u5728\u540E\u53F0\u8865\u751F\u6210\u4E00\u6B21\u9884\u6D4B\uFF08\u5173\u95ED\u53EF\u8FDB\u4E00\u6B65\u7701\u94B1\uFF09\u3002",
		  "settings.provider": "\u8986\u76D6\u6A21\u578B\u63D0\u4F9B\u5546\uFF08\u53EF\u9009\uFF09",
		  "settings.providerHint": "\u7559\u7A7A\u5219\u81EA\u52A8\u590D\u7528\u5F53\u524D\u4F1A\u8BDD\u4F7F\u7528\u7684\u63D0\u4F9B\u5546\uFF08\u4F8B\u5982 deepseek-official\uFF09\u3002",
		  "settings.providerPlaceholder": "\u7559\u7A7A\u590D\u7528\u5F53\u524D\u4F1A\u8BDD",
		  "settings.model": "\u8986\u76D6\u6A21\u578B\u540D\u79F0\uFF08\u53EF\u9009\uFF09",
		  "settings.modelHint": "\u7559\u7A7A\u5219\u81EA\u52A8\u590D\u7528\u5F53\u524D\u4F1A\u8BDD\u6A21\u578B\uFF1B\u53EF\u586B\u5199\u66F4\u8F7B\u91CF\u7684\u6A21\u578B\u4EE5\u964D\u4F4E\u5EF6\u8FDF\uFF08\u4F8B\u5982 deepseek-flash\uFF09\u3002",
		  "settings.modelPlaceholder": "\u7559\u7A7A\u590D\u7528\u5F53\u524D\u4F1A\u8BDD",
		  "settings.maxContextMessages": "\u4E0A\u4E0B\u6587\u6D88\u606F\u6761\u6570",
		  "settings.maxContextMessagesHint": "\u53D1\u9001\u7ED9\u9884\u6D4B\u5668\u7684\u6700\u8FD1\u5BF9\u8BDD\u6761\u6570\uFF082 ~ 20\uFF09\u3002",
		  "settings.maxInputChars": "\u4E0A\u4E0B\u6587\u6700\u5927\u5B57\u7B26\u6570",
		  "settings.maxInputCharsHint": "\u8D85\u51FA\u65F6\u4F18\u5148\u4FDD\u7559\u6700\u540E\u4E00\u6761 AI \u56DE\u590D\u7684\u7ED3\u5C3E\u90E8\u5206\uFF08500 ~ 24000\uFF09\u3002",
		  "settings.maxOutputTokens": "\u9884\u6D4B\u6700\u5927\u8F93\u51FA Token",
		  "settings.maxOutputTokensHint": "\u9650\u5236\u9884\u6D4B\u56DE\u590D\u957F\u5EA6\u4EE5\u63A7\u5236\u8017\u65F6\u548C\u8D39\u7528\uFF0816 ~ 512\uFF09\u3002",
		  "settings.timeoutMs": "\u8BF7\u6C42\u8D85\u65F6\uFF08\u6BEB\u79D2\uFF09",
		  "settings.timeoutMsHint": "\u8D85\u65F6\u81EA\u52A8\u53D6\u6D88\uFF0C\u4E0D\u5F71\u54CD\u4E3B\u5BF9\u8BDD\uFF082000 ~ 60000\uFF09\u3002",
		  "settings.styleHint": "\u98CE\u683C\u504F\u597D\u63D0\u793A\uFF08\u53EF\u9009\uFF09",
		  "settings.styleHintDesc": "\u9644\u52A0\u5230\u9884\u6D4B\u7CFB\u7EDF\u63D0\u793A\u8BCD\u4E2D\u7684\u989D\u5916\u8981\u6C42\uFF0C\u4F8B\u5982\u201C\u66F4\u7B80\u77ED\u53E3\u8BED\u5316\u201D\u6216\u201C\u4F18\u5148\u7ED9\u51FA\u786E\u8BA4/\u8FFD\u95EE\u201D\u3002",
		  "settings.styleHintPlaceholder": "\u4F8B\u5982\uFF1A\u7B80\u6D01\u76F4\u63A5\u3001\u5C11\u5BA2\u5957"
		};
		var en = {
		  "ghost.tabHint": "Tab",
		  "ghost.pending": "Predicting reply\u2026",
		  "ghost.ariaLabel": "Predicted next reply: {text}. Press Tab to insert, Esc to dismiss.",
		  "settings.save": "Save",
		  "settings.discard": "Discard",
		  "settings.saving": "Saving\u2026",
		  "settings.readOnly": "This configuration is read-only.",
		  "settings.saveFailed": "Failed to save settings.",
		  "settings.overridden": "Custom",
		  "settings.reset": "Reset",
		  "settings.invalid": "Invalid value",
		  "settings.notice": "After each completed assistant turn in a main session, the plugin runs one short background request (with minimum reasoning effort) to predict your next reply.",
		  "settings.enabled": "Enable reply prediction",
		  "settings.enabledHint": "Turn off to stop automatic background prediction requests.",
		  "settings.preferFastModel": "Auto-downgrade Pro to Flash",
		  "settings.preferFastModelHint": "When no model override is set and the session uses a Pro model, switch to a Flash model from the same provider to save cost.",
		  "settings.predictOnOpen": "Predict when opening history",
		  "settings.predictOnOpenHint": "Generate a prediction when opening a historical session whose last turn is completed (turn off to save cost).",
		  "settings.provider": "Override provider (optional)",
		  "settings.providerHint": "Leave blank to reuse the current session provider.",
		  "settings.providerPlaceholder": "Reuse current session",
		  "settings.model": "Override model (optional)",
		  "settings.modelHint": "Leave blank to reuse the current session model, or specify a faster model.",
		  "settings.modelPlaceholder": "Reuse current session",
		  "settings.maxContextMessages": "Context messages",
		  "settings.maxContextMessagesHint": "Number of recent messages sent to the predictor (2 \u2013 20).",
		  "settings.maxInputChars": "Max context characters",
		  "settings.maxInputCharsHint": "Keeps the tail of the latest assistant reply when truncated (500 \u2013 24000).",
		  "settings.maxOutputTokens": "Max output tokens",
		  "settings.maxOutputTokensHint": "Caps prediction length and latency (16 \u2013 512).",
		  "settings.timeoutMs": "Timeout (ms)",
		  "settings.timeoutMsHint": "Aborts slow predictions automatically (2000 \u2013 60000).",
		  "settings.styleHint": "Style hint (optional)",
		  "settings.styleHintDesc": 'Extra guidance appended to the predictor prompt, e.g. "keep it short and casual".',
		  "settings.styleHintPlaceholder": "e.g. concise and direct"
		};

		// src/client/observer.ts
		var import_dsh_client_store = require("@deepseek-ai/dsh-client-store");
		var import_client = require("@deepseek-ai/dsh-api-gateway/client");
		var PredictionObserverPool = class {
		  remote;
		  onError;
		  entries = /* @__PURE__ */ new Map();
		  disposed = false;
		  constructor(remote, onError) {
		    this.remote = remote;
		    this.onError = onError;
		  }
		  acquire(sessionId) {
		    let entry = this.entries.get(sessionId);
		    if (entry === void 0) {
		      entry = this.createEntry(sessionId);
		      this.entries.set(sessionId, entry);
		    }
		    entry.refs += 1;
		    let released = false;
		    return {
		      store: entry.store,
		      release: () => {
		        if (released) return;
		        released = true;
		        const current = this.entries.get(sessionId);
		        if (current !== entry) return;
		        current.refs -= 1;
		        if (current.refs <= 0) {
		          this.entries.delete(sessionId);
		          void current.stop();
		        }
		      }
		    };
		  }
		  dismissLocal(sessionId, turn) {
		    const entry = this.entries.get(sessionId);
		    if (entry === void 0) return;
		    const snap = entry.store.getSnapshot();
		    if (snap.turn === turn && snap.status === "ready") {
		      entry.store.set({
		        sessionId,
		        status: "dismissed",
		        turn,
		        text: null,
		        updatedAt: Date.now()
		      });
		    }
		  }
		  async dismiss(sessionId, turn) {
		    this.dismissLocal(sessionId, turn);
		    try {
		      await this.remote.replyPredictor.dismiss({ sessionId, turn });
		    } catch {
		    }
		  }
		  async dispose() {
		    this.disposed = true;
		    const pending = [...this.entries.values()].map((entry) => entry.stop());
		    this.entries.clear();
		    await Promise.allSettled(pending);
		  }
		  createEntry(sessionId) {
		    const store = (0, import_dsh_client_store.createSnapshotStore)(createIdleSnapshot(sessionId));
		    let stopped = false;
		    const reportError = (error) => {
		      const message = error instanceof Error ? error.message : String(error);
		      this.onError?.(sessionId, message);
		      console.warn("[reply-predictor]", sessionId, message);
		    };
		    const stream = this.remote.$stream({
		      name: `reply-predictor:${sessionId}`,
		      open: (signal) => this.remote.replyPredictor.follow({ sessionId }, signal),
		      ended: () => new import_client.RemoteStreamCarrierError("Reply prediction stream ended"),
		      carrierFailed: (error) => {
		        reportError(error);
		      }
		    });
		    const loop = (async () => {
		      try {
		        for await (const item of stream) {
		          if (stopped || this.disposed) break;
		          store.set(item.value);
		          item.accept();
		        }
		      } catch (err) {
		        if (!stopped && !this.disposed) {
		          reportError(err);
		        }
		      }
		    })();
		    const entry = {
		      store,
		      refs: 0,
		      disposed: false,
		      stop: async () => {
		        if (entry.disposed) return;
		        entry.disposed = true;
		        stopped = true;
		        await stream.dispose();
		        await loop;
		      }
		    };
		    return entry;
		  }
		};

		// src/client/ReplyPredictionOverlay.tsx
		var import_react = require("react");
		var import_react_dom = require("react-dom");
		var import_jsx_runtime = require("react/jsx-runtime");
		function moveCaretToEnd(inputEl) {
		  try {
		    inputEl.focus({ preventScroll: true });
		    const selection = window.getSelection();
		    if (selection === null) return;
		    const range = document.createRange();
		    range.selectNodeContents(inputEl);
		    range.collapse(false);
		    selection.removeAllRanges();
		    selection.addRange(range);
		  } catch {
		  }
		}
		function ReplyPredictionOverlay({
		  sessionId,
		  useInput,
		  inputActions,
		  useSession,
		  acquirePrediction,
		  dismiss,
		  t
		}) {
		  const anchorRef = (0, import_react.useRef)(null);
		  const [targets, setTargets] = (0, import_react.useState)(null);
		  const [composing, setComposing] = (0, import_react.useState)(false);
		  const [dismissedTurn, setDismissedTurn] = (0, import_react.useState)(null);
		  const [store, setStore] = (0, import_react.useState)(null);
		  const acquireRef = (0, import_react.useRef)(acquirePrediction);
		  acquireRef.current = acquirePrediction;
		  (0, import_react.useEffect)(() => {
		    const lease = acquireRef.current();
		    setStore(lease.store);
		    return () => {
		      lease.release();
		    };
		  }, [sessionId]);
		  const fallbackSnapshot = (0, import_react.useRef)(createIdleSnapshot(sessionId));
		  (0, import_react.useEffect)(() => {
		    fallbackSnapshot.current = createIdleSnapshot(sessionId);
		  }, [sessionId]);
		  const prediction = (0, import_react.useSyncExternalStore)(
		    (listener) => store === null ? () => {
		    } : store.subscribe(listener),
		    () => store === null ? fallbackSnapshot.current : store.getSnapshot(),
		    () => fallbackSnapshot.current
		  );
		  const draft = useInput((s) => s.draft);
		  const attachmentCount = useInput((s) => s.attachmentIds.length);
		  const phase = useInput((s) => s.phase);
		  const running = useSession((s) => s.running ?? false);
		  const removed = useSession((s) => s.removed ?? false);
		  (0, import_react.useEffect)(() => {
		    const g = globalThis;
		    if (g.__DSH_REPLY_PREDICTOR__?.sessions) {
		      g.__DSH_REPLY_PREDICTOR__.sessions[sessionId] = prediction;
		    }
		  }, [sessionId, prediction]);
		  (0, import_react.useEffect)(() => {
		    setDismissedTurn(null);
		    setComposing(false);
		  }, [sessionId]);
		  (0, import_react.useLayoutEffect)(() => {
		    let rafId = null;
		    const locate = () => {
		      const anchor = anchorRef.current;
		      if (anchor === null) return false;
		      const card = anchor.closest("[data-composer-card]");
		      const inputEl = card?.querySelector("[data-composer-input]") ?? null;
		      const growEl = card?.querySelector("[data-input-scroll] > div") ?? null;
		      if (card !== null && inputEl !== null && growEl !== null) {
		        setTargets(
		          (prev) => prev && prev.card === card && prev.inputEl === inputEl && prev.growEl === growEl ? prev : { card, inputEl, growEl }
		        );
		        return true;
		      }
		      setTargets(null);
		      return false;
		    };
		    if (!locate() && typeof requestAnimationFrame === "function") {
		      rafId = requestAnimationFrame(() => {
		        locate();
		      });
		    }
		    return () => {
		      if (rafId !== null && typeof cancelAnimationFrame === "function") {
		        cancelAnimationFrame(rafId);
		      }
		    };
		  }, [sessionId, prediction.status, draft]);
		  (0, import_react.useEffect)(() => {
		    const inputEl = targets?.inputEl;
		    if (inputEl === void 0) return;
		    const onStart = () => setComposing(true);
		    const onEnd = () => setComposing(false);
		    inputEl.addEventListener("compositionstart", onStart);
		    inputEl.addEventListener("compositionend", onEnd);
		    return () => {
		      inputEl.removeEventListener("compositionstart", onStart);
		      inputEl.removeEventListener("compositionend", onEnd);
		    };
		  }, [targets?.inputEl]);
		  const predictedText = prediction.status === "ready" ? prediction.text : null;
		  const predictedTurn = prediction.turn;
		  const visible = targets !== null && predictedText !== null && predictedText.length > 0 && predictedTurn !== null && draft === "" && attachmentCount === 0 && phase === "plain" && !running && !removed && !composing && dismissedTurn !== predictedTurn;
		  (0, import_react.useLayoutEffect)(() => {
		    const card = targets?.card;
		    if (card === void 0) return;
		    if (visible) {
		      card.setAttribute("data-reply-prediction-active", "true");
		      return () => {
		        card.removeAttribute("data-reply-prediction-active");
		      };
		    }
		    card.removeAttribute("data-reply-prediction-active");
		    return void 0;
		  }, [targets?.card, visible]);
		  const liveRef = (0, import_react.useRef)({
		    visible,
		    predictedText,
		    predictedTurn,
		    sessionId,
		    inputActions,
		    dismiss
		  });
		  liveRef.current = {
		    visible,
		    predictedText,
		    predictedTurn,
		    sessionId,
		    inputActions,
		    dismiss
		  };
		  (0, import_react.useEffect)(() => {
		    const inputEl = targets?.inputEl;
		    const card = targets?.card;
		    if (inputEl === void 0 || card === void 0) return;
		    const onKeyDown = (event) => {
		      const current = liveRef.current;
		      if (!current.visible || current.predictedText === null || current.predictedTurn === null) {
		        return;
		      }
		      if (event.isComposing || event.keyCode === 229) return;
		      if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
		      if (card.querySelector('[role="listbox"]') !== null) return;
		      if (event.key === "Tab") {
		        event.preventDefault();
		        event.stopPropagation();
		        const textToInsert = current.predictedText;
		        const turnToDismiss = current.predictedTurn;
		        setDismissedTurn(turnToDismiss);
		        current.inputActions.setDraft(textToInsert);
		        current.dismiss(current.sessionId, turnToDismiss);
		        requestAnimationFrame(() => {
		          moveCaretToEnd(inputEl);
		        });
		        return;
		      }
		      if (event.key === "Escape") {
		        event.preventDefault();
		        event.stopPropagation();
		        const turnToDismiss = current.predictedTurn;
		        setDismissedTurn(turnToDismiss);
		        current.dismiss(current.sessionId, turnToDismiss);
		      }
		    };
		    inputEl.addEventListener("keydown", onKeyDown, true);
		    return () => {
		      inputEl.removeEventListener("keydown", onKeyDown, true);
		    };
		  }, [targets?.inputEl, targets?.card]);
		  const pendingIndicator = targets !== null && prediction.status === "pending" && draft === "" && attachmentCount === 0 && phase === "plain" && !running && !removed && !composing;
		  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { ref: anchorRef, hidden: true }),
		    pendingIndicator && targets !== null && (0, import_react_dom.createPortal)(
		      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
		        "span",
		        {
		          className: "dsh-rp-pending-dot",
		          "data-reply-prediction-pending": "true",
		          title: t("ghost.pending"),
		          "aria-hidden": "true"
		        }
		      ),
		      targets.card
		    ),
		    visible && targets !== null && predictedText !== null && (0, import_react_dom.createPortal)(
		      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
		        "div",
		        {
		          className: "dsh-rp-ghost",
		          "data-reply-prediction-ghost": "true",
		          "aria-hidden": "true",
		          title: t("ghost.ariaLabel", { text: predictedText }),
		          children: [
		            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-rp-ghost-text", children: predictedText }),
		            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", { className: "dsh-rp-tab-badge", children: t("ghost.tabHint") })
		          ]
		        }
		      ),
		      targets.growEl
		    )
		  ] });
		}

		// src/client/ReplyPredictionSettings.tsx
		var import_react2 = require("react");
		var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		var import_jsx_runtime2 = require("react/jsx-runtime");
		function createBooleanField(key) {
		  return {
		    ...(0, import_dsh_client_ui_primitives.settingsTextField)(key),
		    format: (value) => value === false ? "false" : "true",
		    parse: (text) => {
		      const normalized = text.trim().toLowerCase();
		      if (normalized === "true") return { kind: "set", value: true };
		      if (normalized === "false") return { kind: "set", value: false };
		      return void 0;
		    }
		  };
		}
		function createBoundedIntField(key, min, max) {
		  return {
		    ...(0, import_dsh_client_ui_primitives.settingsTextField)(key),
		    format: (value) => value === void 0 || value === null ? "" : String(value),
		    parse: (text) => {
		      const trimmed = text.trim();
		      if (trimmed === "") return { kind: "clear" };
		      if (!/^\d+$/u.test(trimmed)) return void 0;
		      const num = Number(trimmed);
		      if (!Number.isInteger(num) || num < min || num > max) return void 0;
		      return { kind: "set", value: num };
		    }
		  };
		}
		var PredictorSettingsForm = class {
		  form;
		  state;
		  constructor(scope) {
		    this.form = new import_dsh_client_ui_primitives.SettingsFormModel(scope, [
		      createBooleanField("enabled"),
		      createBooleanField("preferFastModel"),
		      createBooleanField("predictOnOpen"),
		      {
		        ...(0, import_dsh_client_ui_primitives.settingsTextField)("provider"),
		        format: (value) => typeof value === "string" ? value : "",
		        parse: (text) => {
		          const trimmed = text.trim();
		          return trimmed === "" ? { kind: "set", value: "" } : { kind: "set", value: trimmed };
		        }
		      },
		      {
		        ...(0, import_dsh_client_ui_primitives.settingsTextField)("model"),
		        format: (value) => typeof value === "string" ? value : "",
		        parse: (text) => {
		          const trimmed = text.trim();
		          return trimmed === "" ? { kind: "set", value: "" } : { kind: "set", value: trimmed };
		        }
		      },
		      createBoundedIntField("maxContextMessages", 2, 20),
		      createBoundedIntField("maxInputChars", 500, 24e3),
		      createBoundedIntField("maxOutputTokens", 16, 512),
		      createBoundedIntField("timeoutMs", 2e3, 6e4),
		      {
		        ...(0, import_dsh_client_ui_primitives.settingsTextField)("styleHint"),
		        format: (value) => typeof value === "string" ? value : "",
		        parse: (text) => ({ kind: "set", value: text.trim() })
		      }
		    ]);
		    this.state = this.form.bind(() => ({
		      ...this.form.shell(),
		      enabled: this.form.field("enabled"),
		      preferFastModel: this.form.field("preferFastModel"),
		      predictOnOpen: this.form.field("predictOnOpen"),
		      provider: this.form.field("provider"),
		      model: this.form.field("model"),
		      maxContextMessages: this.form.field("maxContextMessages"),
		      maxInputChars: this.form.field("maxInputChars"),
		      maxOutputTokens: this.form.field("maxOutputTokens"),
		      timeoutMs: this.form.field("timeoutMs"),
		      styleHint: this.form.field("styleHint")
		    }));
		  }
		  inject() {
		    return {
		      hooks: {
		        predictorForm: this.state
		      },
		      ...this.form.actions()
		    };
		  }
		  dispose() {
		    this.form.dispose();
		  }
		};
		function ReplyPredictionSettings(props) {
		  const { t } = props;
		  const providerId = (0, import_react2.useId)();
		  const modelId = (0, import_react2.useId)();
		  const maxMsgsId = (0, import_react2.useId)();
		  const maxCharsId = (0, import_react2.useId)();
		  const maxTokensId = (0, import_react2.useId)();
		  const timeoutId = (0, import_react2.useId)();
		  const styleHintId = (0, import_react2.useId)();
		  const state = props.usePredictorForm((v) => v);
		  const disabled = !state.writable || state.saving;
		  const enabledChecked = state.enabled.text !== "false";
		  const preferFastModelChecked = state.preferFastModel.text !== "false";
		  const predictOnOpenChecked = state.predictOnOpen.text !== "false";
		  const labels = {
		    save: t("settings.save"),
		    discard: t("settings.discard"),
		    saving: t("settings.saving"),
		    readOnly: t("settings.readOnly"),
		    saveFailed: t("settings.saveFailed")
		  };
		  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_dsh_client_ui_primitives.SettingsForm, { labels, state, onSave: props.save, onDiscard: props.discard, children: [
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "dsh-rp-settings-notice", children: t("settings.notice") }),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-row", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-copy", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-label-row", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("settings.enabled") }),
		          state.enabled.overridden && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
		            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "neutral", children: t("settings.overridden") }),
		            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		              import_dsh_client_ui_primitives.Button,
		              {
		                size: "sm",
		                variant: "ghost",
		                disabled,
		                onClick: () => props.resetField("enabled"),
		                children: t("settings.reset")
		              }
		            )
		          ] })
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-rp-switch-hint", children: t("settings.enabledHint") })
		      ] }),
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		        import_dsh_client_ui_primitives.Switch,
		        {
		          checked: enabledChecked,
		          disabled,
		          label: t("settings.enabled"),
		          onChange: (checked) => props.edit("enabled", checked ? "true" : "false")
		        }
		      )
		    ] }),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-row", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-copy", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-label-row", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("settings.preferFastModel") }),
		          state.preferFastModel.overridden && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
		            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "neutral", children: t("settings.overridden") }),
		            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		              import_dsh_client_ui_primitives.Button,
		              {
		                size: "sm",
		                variant: "ghost",
		                disabled,
		                onClick: () => props.resetField("preferFastModel"),
		                children: t("settings.reset")
		              }
		            )
		          ] })
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-rp-switch-hint", children: t("settings.preferFastModelHint") })
		      ] }),
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		        import_dsh_client_ui_primitives.Switch,
		        {
		          checked: preferFastModelChecked,
		          disabled,
		          label: t("settings.preferFastModel"),
		          onChange: (checked) => props.edit("preferFastModel", checked ? "true" : "false")
		        }
		      )
		    ] }),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-row", children: [
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-copy", children: [
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsh-rp-switch-label-row", children: [
		          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("settings.predictOnOpen") }),
		          state.predictOnOpen.overridden && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
		            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "neutral", children: t("settings.overridden") }),
		            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		              import_dsh_client_ui_primitives.Button,
		              {
		                size: "sm",
		                variant: "ghost",
		                disabled,
		                onClick: () => props.resetField("predictOnOpen"),
		                children: t("settings.reset")
		              }
		            )
		          ] })
		        ] }),
		        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-rp-switch-hint", children: t("settings.predictOnOpenHint") })
		      ] }),
		      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		        import_dsh_client_ui_primitives.Switch,
		        {
		          checked: predictOnOpenChecked,
		          disabled,
		          label: t("settings.predictOnOpen"),
		          onChange: (checked) => props.edit("predictOnOpen", checked ? "true" : "false")
		        }
		      )
		    ] }),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		      import_dsh_client_ui_primitives.SettingsValueField,
		      {
		        id: providerId,
		        label: t("settings.provider"),
		        hint: t("settings.providerHint"),
		        placeholder: t("settings.providerPlaceholder"),
		        ...state.provider,
		        overriddenLabel: t("settings.overridden"),
		        resetLabel: t("settings.reset"),
		        invalidLabel: t("settings.invalid"),
		        disabled,
		        onEdit: (v) => props.edit("provider", v),
		        onReset: () => props.resetField("provider")
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		      import_dsh_client_ui_primitives.SettingsValueField,
		      {
		        id: modelId,
		        label: t("settings.model"),
		        hint: t("settings.modelHint"),
		        placeholder: t("settings.modelPlaceholder"),
		        ...state.model,
		        overriddenLabel: t("settings.overridden"),
		        resetLabel: t("settings.reset"),
		        invalidLabel: t("settings.invalid"),
		        disabled,
		        onEdit: (v) => props.edit("model", v),
		        onReset: () => props.resetField("model")
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		      import_dsh_client_ui_primitives.SettingsValueField,
		      {
		        id: maxMsgsId,
		        label: t("settings.maxContextMessages"),
		        hint: t("settings.maxContextMessagesHint"),
		        ...state.maxContextMessages,
		        overriddenLabel: t("settings.overridden"),
		        resetLabel: t("settings.reset"),
		        invalidLabel: t("settings.invalid"),
		        disabled,
		        onEdit: (v) => props.edit("maxContextMessages", v),
		        onReset: () => props.resetField("maxContextMessages")
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		      import_dsh_client_ui_primitives.SettingsValueField,
		      {
		        id: maxCharsId,
		        label: t("settings.maxInputChars"),
		        hint: t("settings.maxInputCharsHint"),
		        ...state.maxInputChars,
		        overriddenLabel: t("settings.overridden"),
		        resetLabel: t("settings.reset"),
		        invalidLabel: t("settings.invalid"),
		        disabled,
		        onEdit: (v) => props.edit("maxInputChars", v),
		        onReset: () => props.resetField("maxInputChars")
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		      import_dsh_client_ui_primitives.SettingsValueField,
		      {
		        id: maxTokensId,
		        label: t("settings.maxOutputTokens"),
		        hint: t("settings.maxOutputTokensHint"),
		        ...state.maxOutputTokens,
		        overriddenLabel: t("settings.overridden"),
		        resetLabel: t("settings.reset"),
		        invalidLabel: t("settings.invalid"),
		        disabled,
		        onEdit: (v) => props.edit("maxOutputTokens", v),
		        onReset: () => props.resetField("maxOutputTokens")
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		      import_dsh_client_ui_primitives.SettingsValueField,
		      {
		        id: timeoutId,
		        label: t("settings.timeoutMs"),
		        hint: t("settings.timeoutMsHint"),
		        ...state.timeoutMs,
		        overriddenLabel: t("settings.overridden"),
		        resetLabel: t("settings.reset"),
		        invalidLabel: t("settings.invalid"),
		        disabled,
		        onEdit: (v) => props.edit("timeoutMs", v),
		        onReset: () => props.resetField("timeoutMs")
		      }
		    ),
		    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
		      import_dsh_client_ui_primitives.SettingsValueField,
		      {
		        id: styleHintId,
		        label: t("settings.styleHint"),
		        hint: t("settings.styleHintDesc"),
		        placeholder: t("settings.styleHintPlaceholder"),
		        ...state.styleHint,
		        overriddenLabel: t("settings.overridden"),
		        resetLabel: t("settings.reset"),
		        invalidLabel: t("settings.invalid"),
		        disabled,
		        onEdit: (v) => props.edit("styleHint", v),
		        onReset: () => props.resetField("styleHint")
		      }
		    )
		  ] });
		}

		// src/client/styles.ts
		var STYLE_ID = `${PLUGIN_PACKAGE_NAME}/styles.css`;
		var CSS = `
		[data-composer-card][data-reply-prediction-active="true"] [data-composer-placeholder] {
		  visibility: hidden !important;
		}

		.dsh-rp-ghost {
		  position: absolute;
		  inset: 4px 8px auto 14px;
		  pointer-events: none;
		  user-select: none;
		  color: var(--dsw-alias-label-caption, #9ca3af);
		  font: inherit;
		  line-height: inherit;
		  display: flex;
		  align-items: center;
		  gap: 8px;
		  overflow: hidden;
		  max-width: calc(100% - 22px);
		}

		.dsh-rp-ghost-text {
		  white-space: nowrap;
		  overflow: hidden;
		  text-overflow: ellipsis;
		  min-width: 0;
		  flex: 0 1 auto;
		}

		.dsh-rp-tab-badge {
		  flex: none;
		  display: inline-flex;
		  align-items: center;
		  justify-content: center;
		  font-size: 11px;
		  line-height: 16px;
		  font-weight: 500;
		  padding: 0 5px;
		  border-radius: var(--dsw-radius-sm, 4px);
		  border: 1px solid var(--dsw-alias-border-l2, rgba(148, 163, 184, 0.35));
		  background: var(--dsw-alias-interactive-bg-hover, rgba(148, 163, 184, 0.12));
		  color: var(--dsw-alias-label-tertiary, #9ca3af);
		  letter-spacing: 0.01em;
		}

		.dsh-rp-pending-dot {
		  position: absolute;
		  top: 10px;
		  right: 12px;
		  width: 6px;
		  height: 6px;
		  border-radius: 999px;
		  background: var(--dsw-alias-label-caption, #9ca3af);
		  opacity: 0.45;
		  pointer-events: none;
		  animation: dsh-rp-pulse 1.2s ease-in-out infinite;
		}

		@keyframes dsh-rp-pulse {
		  0%, 100% { opacity: 0.25; transform: scale(0.9); }
		  50% { opacity: 0.7; transform: scale(1.1); }
		}

		.dsh-rp-settings-notice {
		  font-size: 12px;
		  line-height: 18px;
		  color: var(--dsw-alias-label-secondary, #6b7280);
		  margin: 0 0 12px;
		}

		.dsh-rp-switch-row {
		  display: flex;
		  align-items: center;
		  justify-content: space-between;
		  gap: 12px;
		  padding: 8px 0 12px;
		  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(148, 163, 184, 0.18));
		  margin-bottom: 12px;
		}

		.dsh-rp-switch-copy {
		  display: flex;
		  flex-direction: column;
		  gap: 2px;
		  min-width: 0;
		}

		.dsh-rp-switch-label-row {
		  display: flex;
		  align-items: center;
		  gap: 8px;
		  font-size: 13px;
		  font-weight: 500;
		  color: var(--dsw-alias-label-primary, inherit);
		}

		.dsh-rp-switch-hint {
		  font-size: 12px;
		  line-height: 17px;
		  color: var(--dsw-alias-label-tertiary, #6b7280);
		}
		`;
		function ensureStyles() {
		  if (typeof document === "undefined") return;
		  const selector = `style[data-plugin-css=${JSON.stringify(STYLE_ID)}]`;
		  if (document.querySelector(selector) !== null) return;
		  const tag = document.createElement("style");
		  tag.dataset.plugin = PLUGIN_PACKAGE_NAME;
		  tag.dataset.pluginCss = STYLE_ID;
		  tag.textContent = CSS;
		  document.head.appendChild(tag);
		}

		// src/client/index.ts
		function getDiagHandle(pool, remote) {
		  const g = globalThis;
		  const existing = g.__DSH_REPLY_PREDICTOR__;
		  const handle = existing ?? {
		    mounted: false,
		    mountedAt: Date.now(),
		    settingsMounted: false,
		    sessions: {},
		    snapshot: async () => void 0,
		    refresh: async () => void 0
		  };
		  if (remote !== void 0) {
		    handle.snapshot = async (sessionId) => {
		      try {
		        return await remote.replyPredictor.snapshot({ sessionId });
		      } catch (err) {
		        handle.lastError = err instanceof Error ? err.message : String(err);
		        return { ok: false, error: handle.lastError };
		      }
		    };
		    handle.refresh = async (sessionId) => {
		      try {
		        return await remote.replyPredictor.refresh({ sessionId });
		      } catch (err) {
		        handle.lastError = err instanceof Error ? err.message : String(err);
		        return { ok: false, error: handle.lastError };
		      }
		    };
		  }
		  void pool;
		  g.__DSH_REPLY_PREDICTOR__ = handle;
		  return handle;
		}
		var inject = ["remote", "slots", "locale"];
		function registerUi(ctx) {
		  ensureStyles();
		  ctx.effect(() => ctx.locale.register(NS, { zh, en }), "reply-predictor: locale");
		  const diag = getDiagHandle(void 0, ctx.remote);
		  const pool = new PredictionObserverPool(ctx.remote, (sessionId, message) => {
		    diag.lastError = `[${sessionId}] ${message}`;
		  });
		  diag.mounted = true;
		  diag.mountedAt = Date.now();
		  ctx.effect(() => async () => {
		    diag.mounted = false;
		    await pool.dispose();
		  }, "reply-predictor: streams");
		  ctx.slots.inject(
		    "conversation.input.overlay",
		    () => ctx.slots.register(
		      {
		        name: "conversation.input.overlay",
		        id: PLUGIN_ENTRY_ID,
		        order: 10,
		        locale: NS,
		        inject: (sessionId) => ({
		          acquirePrediction: () => pool.acquire(sessionId),
		          dismiss: (id, turn) => {
		            void pool.dismiss(id, turn);
		          }
		        })
		      },
		      ReplyPredictionOverlay
		    )
		  );
		  try {
		    const settingsFiber = ctx.inject(["configForms", "slots", "locale"], (child) => {
		      const scope = child.configForms.get(PLUGIN_ENTRY_ID);
		      const form = new PredictorSettingsForm(scope);
		      child.effect(() => () => {
		        form.dispose();
		      }, "reply-predictor: settings form");
		      child.slots.inject(
		        "plugins.bundle.config",
		        () => child.slots.register(
		          {
		            name: "plugins.bundle.config",
		            key: PLUGIN_PACKAGE_NAME,
		            locale: NS,
		            inject: () => form.inject()
		          },
		          ReplyPredictionSettings
		        )
		      );
		      diag.settingsMounted = true;
		    });
		    ctx.effect(() => async () => {
		      diag.settingsMounted = false;
		      await settingsFiber.dispose();
		    }, "reply-predictor: settings fiber");
		  } catch (err) {
		    diag.lastError = err instanceof Error ? err.message : String(err);
		  }
		}
		async function apply(ctx) {
		  const disposeRemote = await ctx.remote.$mount(TYPERT_REMOTE);
		  const ui = ctx.inject(["remote.replyPredictor", "slots", "locale"], registerUi);
		  try {
		    await ui;
		  } catch (error) {
		    const diag = getDiagHandle();
		    diag.lastError = error instanceof Error ? error.message : String(error);
		    await ui.dispose();
		    await disposeRemote();
		    throw error;
		  }
		  return async () => {
		    await ui.dispose();
		    await disposeRemote();
		  };
		}

		return module.exports;
	}
});
