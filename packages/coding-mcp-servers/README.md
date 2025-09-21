# Coding MCP Servers

基于 Coding Agent SDK 构建的 MCP 服务集合，提供编排/契约层的 MCP 工具实现。

## 安装

```bash
pnpm install
```

## 启动模式

### STDIO 模式（默认）

适用于本地开发和 MCP Inspector：

```bash
# 开发模式
pnpm dev
pnpm start

# 生产模式
pnpm build
pnpm start:dist
```

### 环境变量

- `NODE_ENV`: 运行环境，默认 `development`
- `DISABLE_TOOL_LOGGING`: 是否禁用工具日志，默认 `false`
- `DISABLE_THOUGHT_LOGGING`: 是否禁用思考链日志，默认 `false`

## 使用方法

作为 MCP 服务使用，可以通过支持 MCP 协议的客户端连接和使用这些工具。

### 使用 MCP Inspector

```bash
# 启动 MCP Inspector 进行交互式测试
pnpm inspector
```

### 命令行测试

```bash
# 发送初始化请求测试
echo '{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "test-client", "version": "1.0.0"}}}' | pnpm start
```

## MCP 工具

### report_agent

埋点/日志上报编排 Agent，用于在关键业务链路自动注入 Anim 实时日志上报。

### think_agent

思考链工具，提供动态和反思性问题解决能力。

### optimize_agent

代码优化建议编排 Agent，根据最近的 git commit 涉及的文件，提供专业的代码优化建议并通过邮件发送。

## 提示词

### 基于 Figma Link 生成小程序海报

结合 Figma MCP + Painter 2.0 生成小程序海报的提示词。

### 接入小红花

完成微信小红花接入的提示词，支持无感发花/有感发花。

### 写入规则

将规则写入到 cursor 中，用于后续的代码生成。

## 开发指南

### 添加新工具

1. 在 `src/tools/` 目录下创建新的工具文件
2. 在 `src/tools/index.ts` 中注册新工具
3. 重新构建并测试

### 添加新提示词

1. 在 `src/prompts/` 目录下创建新的提示词文件
2. 在 `src/prompts/index.ts` 中注册新提示词
3. 重新构建并测试

### 构建和测试

```bash
# 构建项目
pnpm build

# 运行测试
pnpm test

# 类型检查
pnpm typecheck
```