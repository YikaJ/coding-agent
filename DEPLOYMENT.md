# 部署指南

## 项目重构完成

✅ **已完成的工作**：

1. **pnpm workspace 重构**：
   - 拆分为 `packages/coding-agent-sdk` 和 `packages/coding-mcp-servers`
   - SDK 作为独立包，可被其他项目使用
   - 统一的构建和测试流程

2. **双模式支持**：
   - **STDIO 模式**：适用于本地开发和 MCP Inspector
   - **Streamable HTTP 模式**：适用于 HTTP API 和 Docker 部署

3. **Docker 部署支持**：
   - 完整的 Dockerfile 和 docker-compose.yml
   - 健康检查和优雅关闭
   - 一键部署脚本

## 快速启动

### 本地开发（STDIO 模式）

```bash
# 安装依赖
pnpm install

# 构建项目
pnpm build

# 启动 STDIO 模式（默认）
pnpm start

# 或显式指定
pnpm start:stdio
```

### HTTP API 模式

```bash
# 启动 HTTP 模式
pnpm start:http

# 或启动构建后的版本
pnpm start:http:dist
```

访问：
- 健康检查: http://localhost:3000/health
- MCP 端点: http://localhost:3000/mcp

### Docker 部署

```bash
# 一键部署（推荐）
pnpm docker:deploy

# 或手动部署
pnpm build
cd packages/coding-mcp-servers
docker-compose up -d
```

## 环境变量

- `MCP_MODE`: 启动模式 (`stdio` | `http` | `streamable`)
- `PORT`: HTTP 端口，默认 3000
- `NODE_ENV`: 运行环境
- `DISABLE_TOOL_LOGGING`: 禁用工具日志
- `DISABLE_THOUGHT_LOGGING`: 禁用思考链日志

## 验证部署

### STDIO 模式测试

```bash
echo '{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "test-client", "version": "1.0.0"}}}' | pnpm start:stdio
```

### HTTP 模式测试

```bash
# 健康检查
curl http://localhost:3000/health

# MCP 初始化
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "test-client", "version": "1.0.0"}}}'
```

## 架构说明

```
.
├── packages/
│   ├── coding-agent-sdk/          # 编排/契约层 SDK
│   │   ├── src/
│   │   │   ├── CodingAgent.ts     # 核心编排类
│   │   │   └── index.ts           # 导出
│   │   ├── dist/                  # 构建产物
│   │   └── package.json
│   └── coding-mcp-servers/        # MCP 服务实现
│       ├── src/
│       │   ├── index.ts           # 双模式启动入口
│       │   ├── tools/             # MCP 工具
│       │   └── prompts/           # MCP 提示词
│       ├── Dockerfile             # Docker 配置
│       ├── docker-compose.yml     # Docker Compose
│       └── scripts/deploy.sh      # 部署脚本
├── pnpm-workspace.yaml            # workspace 配置
└── package.json                   # 根配置
```

## MCP 工具

- **report_agent**: 埋点/日志上报编排 Agent
- **think_agent**: 思考链工具，支持动态和反思性问题解决
- **writeRules**: 规则写入工具

## 提示词

- **基于 Figma Link 生成小程序海报**: Figma MCP + Painter 2.0
- **接入小红花**: 微信小红花接入，支持无感/有感发花
- **写入规则**: 将规则写入到 cursor 中

## 后续优化

⚠️ **当前问题**：
- Streamable HTTP 传输实现需要进一步调试
- 需要添加更完整的错误处理和日志记录

🔄 **计划改进**：
- 完善 HTTP 传输的会话管理
- 添加认证和授权支持
- 增强监控和可观测性
- 支持集群部署和负载均衡
