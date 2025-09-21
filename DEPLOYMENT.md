# 部署指南

## 项目重构完成

✅ **已完成的工作**：

1. **pnpm workspace 重构**：
   - 拆分为 `packages/coding-agent-sdk` 和 `packages/coding-mcp-servers`
   - SDK 作为独立包，可被其他项目使用
   - 统一的构建和测试流程

2. **STDIO 模式支持**：
   - 适用于本地开发和 MCP Inspector
   - 支持有状态的内存变量功能

## 快速启动

### 本地开发（STDIO 模式）

```bash
# 安装依赖
pnpm install

# 构建项目
pnpm build

# 启动 STDIO 模式（默认）
pnpm start
```

## 环境变量

- `NODE_ENV`: 运行环境
- `DISABLE_TOOL_LOGGING`: 禁用工具日志
- `DISABLE_THOUGHT_LOGGING`: 禁用思考链日志

## 验证部署

### STDIO 模式测试

```bash
echo '{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "test-client", "version": "1.0.0"}}}' | pnpm start
```

## 使用 MCP Inspector

```bash
# 启动 MCP Inspector 进行交互式测试
pnpm inspector
```

## 项目结构

```
.
├── packages/
│   ├── coding-agent-sdk/     # 编排/契约层 SDK
│   └── coding-mcp-servers/   # MCP 服务实现
├── pnpm-workspace.yaml       # pnpm 工作空间配置
└── package.json              # 根配置文件
```

## 开发指南

### 添加新工具

1. 在 `packages/coding-mcp-servers/src/tools/` 目录下创建新的工具文件
2. 在 `packages/coding-mcp-servers/src/tools/index.ts` 中注册新工具
3. 重新构建并测试

### 添加新提示词

1. 在 `packages/coding-mcp-servers/src/prompts/` 目录下创建新的提示词文件
2. 在 `packages/coding-mcp-servers/src/prompts/index.ts` 中注册新提示词
3. 重新构建并测试