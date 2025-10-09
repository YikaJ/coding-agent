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

### create_mcp

MCP 服务创建编排 Agent，用于初始化 MCP 项目结构。

**功能：**
- 检测项目类型
- 创建 MCP 服务基础结构
- 安装依赖
- 验证服务创建

### create_tool

MCP 工具创建编排 Agent，用于在现有 MCP 服务中注册新工具。

**功能：**
- 收集工具基本信息
- 生成任务列表
- 注册工具到 MCP 服务
- 验证构建

### debug_mcp

MCP 本地调试助手，指导用户通过 npm link 进行本地调试。

**功能：**
- npm link 全局链接
- 开发模式运行
- bin 命令验证
- 输出 MCP 配置

## 提示词

### MCP 服务初始化

指导创建 MCP 服务的完整流程。

### MCP 工具创建

指导在 MCP 服务中创建新工具。

### MCP 本地调试

指导使用 npm link 进行本地调试。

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