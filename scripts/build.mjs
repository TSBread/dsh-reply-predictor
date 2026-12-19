import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const libDir = join(rootDir, 'lib');
const pkgName = 'dsh-reply-predictor';

// 清理旧产物
if (existsSync(libDir)) {
  rmSync(libDir, { recursive: true, force: true });
}
mkdirSync(libDir, { recursive: true });

// 1. 使用 tsc 编译服务端 ESM 与类型定义（保持 TC39 Stage 3 标准装饰器语义）
const tscBin = join(rootDir, 'node_modules', 'typescript', 'bin', 'tsc');
execFileSync(process.execPath, [tscBin, '-p', 'tsconfig.server.json'], {
  cwd: rootDir,
  stdio: 'inherit',
});

// 2. 使用 esbuild 将客户端打包为 DSH 浏览器懒加载模块格式
const result = await esbuild.build({
  entryPoints: [join(rootDir, 'src', 'client', 'index.ts')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  external: [
    'react',
    'react/jsx-runtime',
    'react-dom',
    'react-dom/client',
    'zod',
    '@deepseek-ai/cordis',
    '@deepseek-ai/dsh-client-store',
    '@deepseek-ai/dsh-client-ui-slots',
    '@deepseek-ai/dsh-client-ui-primitives',
    '@deepseek-ai/dsh-api-gateway/client',
  ],
  logLevel: 'info',
});

const rawBundle = result.outputFiles[0].text;
const indented = rawBundle
  .split('\n')
  .map((line) => (line.length === 0 ? '' : `\t\t${line}`))
  .join('\n');

const wrapped = [
  'window.__ModuleLoader__.load({',
  `\tid: ${JSON.stringify(pkgName)},`,
  '\tfactory: (require) => {',
  '\t\tvar module = { exports: {} };',
  '\t\tvar exports = module.exports;',
  '\t\tObject.defineProperty(exports, Symbol.toStringTag, { value: "Module" });',
  indented,
  '\t\treturn module.exports;',
  '\t}',
  '});',
  '',
].join('\n');

writeFileSync(join(libDir, 'client.js'), wrapped, 'utf8');

// 3. 为 ./client 生成最小类型声明占位
const clientTypesDir = join(libDir, 'types', 'client');
mkdirSync(clientTypesDir, { recursive: true });
writeFileSync(
  join(clientTypesDir, 'index.d.ts'),
  [
    'export declare const inject: readonly string[];',
    'export declare function apply(ctx: unknown): Promise<() => Promise<void>>;',
    '',
  ].join('\n'),
  'utf8',
);

console.log(`[build] built ${pkgName} -> lib/index.js, lib/typert.host.js, lib/typert.remote-client.js, lib/client.js`);
