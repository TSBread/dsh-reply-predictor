# dsh-reply-predictor

为 **DeepSeek Harness**（桌面端 Desktop App & Web UI `dsh web`）提供仿 **Codex** 体验的对话框下一句回复预测插件。

![dsh-reply-predictor 效果演示](./assets/demo.gif)

## 功能特性

- **纯 Codex 风格 Ghost Text**：仅在空输入框中显示灰色幽灵文本与极简 `Tab` 键帽提示，自动隐藏原生占位符避免重叠。
- **克制且不冲突的快捷键**：
  - `Tab`：填入预测文本并将光标移至末尾（**不自动发送**，可编辑后再回车）。
  - `Esc`：忽略本轮预测。
  - 直接打字（含中文 IME 输入法组字）、`/` 与 `@` 命令菜单打开时自动隐藏/放行。
- **打开历史会话自动补预测**：支持 `predictOnOpen` 开关；切换到已有已完成回复的历史会话时，自动通过 `sessionQuery` 冷读取并补生成一次预测。
- **低延迟与省钱保护**：
  - **Pro 模型自动降级 Flash**：内置 `preferFastModel` 开关（默认开启）。未手动指定覆盖模型且当前会话使用 Pro 模型时，自动改用同提供商的 Flash 模型（如 `deepseek-flash`）。
  - 自动选用最低/关闭推理档位。
  - 紧凑默认参数：`maxContextMessages: 4`、`maxInputChars: 2500`、`maxOutputTokens: 128`。
  - 自动跳过子代理会话，新消息 / 新 Turn 立即中止在途预测。
- **插件设置页**：可在「插件 → 对话框回复预测」中实时开启/关闭、控制 `preferFastModel` 与 `predictOnOpen`、覆盖模型提供商与模型名称、调整上下文条数/字符数/Token 上限/超时时间与风格偏好。

## 安装

### 方式一：从 GitHub 安装（推荐）

1. 打开 DeepSeek Harness 桌面端，进入 **「插件」** 页面；
2. 点击 **「添加插件」**；
3. 填入以下任一地址：
   ```text
   github:TSBread/dsh-reply-predictor
   ```
   或：
   ```text
   https://github.com/TSBread/dsh-reply-predictor
   ```
4. 点击 **「安装」**，完成后建议彻底退出并重启桌面端（确保模块表与 Typert 清单刷新）。

也可以使用命令行安装：

```powershell
dsh plugin --profile desktop add github:TSBread/dsh-reply-predictor
```

### 方式二：本地开发安装

1. 克隆仓库并进入目录，在 DSH 桌面端「插件 → 添加插件」中填入本地绝对路径（如 `d:\Project\AI\AILab\dsh-reply-predictor`）并安装；
2. 或退出桌面端后执行：
   ```powershell
   dsh.cmd plugin --profile desktop add d:\Project\AI\AILab\dsh-reply-predictor
   ```

> 仓库已内置最新编译产物 `lib/`，从 GitHub 安装时无需手动执行构建脚本。

## 更新插件与排障

### 更新插件

由于 DSH 桌面端启动时会缓存前端模块表与 Typert 清单，更新插件版本时请按顺序操作：

1. 在「插件」页面**卸载**旧版本；
2. 重新通过 GitHub 地址或本地路径**安装**；
3. **彻底退出并重启桌面端**（留意系统托盘后台进程）。

### 排障

如果重启后输入框仍未出现预测提示，可打开 DevTools（`Ctrl+Shift+I`）Console，检查诊断句柄：

```js
window.__DSH_REPLY_PREDICTOR__
await window.__DSH_REPLY_PREDICTOR__.snapshot('<你的sessionId>')
```

可重点查看 `mounted`、`settingsMounted`、`sessions` 与 `lastError` 字段，以及 Console 中以 `[reply-predictor]` 开头的警告日志。

## 开发与测试

```powershell
pnpm run typecheck
pnpm run build
pnpm run test
```

## License

[MIT](./LICENSE) © 2026 TSBread
