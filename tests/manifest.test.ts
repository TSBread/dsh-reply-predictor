import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const createSnapshotStore = <T>(initial: T) => {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => value,
    set: (next: T) => {
      value = next;
      for (const l of listeners) l();
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
};

const rootDir = resolve(import.meta.dirname, '..');

describe('bundle manifest and artifacts', () => {
  it('package.json 与 cordis.patch.yml 符合 DSH 单包 Bundle 规范', () => {
    const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
    expect(pkg.name).toBe('dsh-reply-predictor');
    expect(pkg.dsh?.bundle?.patch).toBe('./cordis.patch.yml');
    expect(pkg.dsh?.client?.platform).toBe('web');
    expect(pkg.exports?.['./client']?.default).toBe('./lib/client.js');
    expect(pkg.exports?.['./typert']?.default).toBe('./lib/typert.host.js');

    const patch = yaml.load(readFileSync(join(rootDir, 'cordis.patch.yml'), 'utf8')) as Array<{
      insert?: Array<{ id: string; name: string; config?: Record<string, unknown> }>;
    }>;
    expect(Array.isArray(patch)).toBe(true);
    expect(patch[0].insert?.[0].id).toBe('reply-predictor');
    expect(patch[0].insert?.[0].name).toBe('dsh-reply-predictor');
    expect(patch[0].insert?.[0].config?.enabled).toBe(true);
  });

  it('lib/index.js 可通过真实 Node ESM 导入并导出函数式插件与 Remote 元数据', async () => {
    const mod = await import('../lib/index.js');
    expect(mod.name).toBe('reply-predictor');
    expect(mod.inject).toEqual(['sessions', 'llm', 'typert']);
    expect(mod.Config).toBeDefined();
    expect(typeof mod.apply).toBe('function');
    expect(typeof mod.ReplyPredictorService).toBe('function');
    const desc = Object.getOwnPropertyDescriptor(
      mod.ReplyPredictorService.prototype,
      '@deepseek-ai/dsh-typert-protocol/remote-methods',
    );
    expect(desc?.value?.version).toBe(1);
    expect(desc?.value?.methods?.map((m: { method: string; mode?: string }) => m.method + (m.mode ? `:${m.mode}` : ''))).toEqual([
      'snapshot',
      'follow:stream',
      'dismiss',
      'refresh',
    ]);
  });

  it('lib/typert.host.js 通过 dsh-typert-loader 关键字段校验', async () => {
    const mod = await import('../lib/typert.host.js');
    const manifest = mod.TYPERT;
    expect(manifest.package).toBe('dsh-reply-predictor');
    expect(manifest.face).toBe('host');
    expect(Array.isArray(manifest.schemas)).toBe(true);
    expect(Array.isArray(manifest.model.services)).toBe(true);
    expect(manifest.model.services[0].key).toBe('replyPredictor');
    expect(manifest.invocations.length).toBe(4);

    for (const inv of manifest.invocations) {
      expect(typeof inv.id).toBe('string');
      expect(inv.service).toBe('replyPredictor');
      expect(inv.namespace).toBe('replyPredictor');
      expect(inv.invocation.kind).toBe('direct');
      expect(inv.result.mode).toBe('strict');
      expect(typeof inv.result.create).toBe('function');
      if (inv.method === 'follow') {
        expect(inv.mode).toBe('stream');
        expect(inv.cancellation?.parameter).toBe('signal');
      }
      for (const param of inv.parameters) {
        expect(param.source).toBe('json');
        expect(param.codec.mode).toBe('strict');
        expect(typeof param.codec.create).toBe('function');
        expect(typeof param.wire).toBe('string');
      }
    }
  });

  it('lib/client.js 符合 window.__ModuleLoader__.load 格式并可正常实例化导出 apply/inject', () => {
    const code = readFileSync(join(rootDir, 'lib', 'client.js'), 'utf8');
    let registered: { id: string; factory: (req: (id: string) => unknown) => Record<string, unknown> } | undefined;

    const sandbox = {
      window: {
        __ModuleLoader__: {
          load(entry: typeof registered) {
            registered = entry;
          },
        },
      },
      console,
      setTimeout,
      clearTimeout,
      AbortController,
      Date,
      Object,
      Reflect,
      Map,
      Set,
      Promise,
      Symbol,
      Error,
      document: undefined,
    };

    vm.runInNewContext(code, sandbox);
    expect(registered).toBeDefined();
    expect(registered!.id).toBe('dsh-reply-predictor');

    const fakeModules: Record<string, unknown> = {
      zod: { z },
      react: {
        useEffect: () => {},
        useLayoutEffect: () => {},
        useRef: (v: unknown) => ({ current: v }),
        useState: (v: unknown) => [typeof v === 'function' ? v() : v, () => {}],
        useSyncExternalStore: (_s: unknown, g: () => unknown) => g(),
        useId: () => 'id-1',
      },
      'react/jsx-runtime': {
        jsx: () => null,
        jsxs: () => null,
        Fragment: Symbol('Fragment'),
      },
      'react-dom': {
        createPortal: () => null,
      },
      '@deepseek-ai/dsh-client-store': {
        createSnapshotStore,
      },
      '@deepseek-ai/dsh-api-gateway/client': {
        RemoteStreamCarrierError: class extends Error {},
      },
      '@deepseek-ai/dsh-client-ui-primitives': {
        Button: () => null,
        SettingsForm: () => null,
        SettingsFormModel: class {},
        SettingsValueField: () => null,
        Switch: () => null,
        Tag: () => null,
        settingsTextField: (key: string) => ({ key, parse: (v: string) => ({ kind: 'set', value: v }) }),
      },
    };

    const exports = registered!.factory((id) => {
      if (!(id in fakeModules)) {
        throw new Error(`Unexpected external require: ${id}`);
      }
      return fakeModules[id];
    });

    expect(typeof exports.apply).toBe('function');
    expect(Array.isArray(exports.inject)).toBe(true);
    expect(exports.inject).toContain('remote');
    expect(exports.inject).toContain('slots');
    expect(exports.inject).toContain('locale');
    expect(exports.inject).not.toContain('configForms');
  });
});
