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

# 显式指定 STDIO 模式
pnpm start:stdio

# 生产模式
pnpm build
pnpm start:dist
pnpm start:stdio:dist
```

### Streamable HTTP 模式

适用于 HTTP API 和 Docker 部署：

```bash
# 开发模式
pnpm dev:http
pnpm start:http

# 生产模式
pnpm build
pnpm start:http:dist
```

### 环境变量

- `MCP_MODE`: 启动模式，可选值：`stdio`（默认）、`http`、`streamable`
- `PORT`: HTTP 模式下的端口号，默认 3000
- `NODE_ENV`: 运行环境，默认 `development`
- `DISABLE_TOOL_LOGGING`: 是否禁用工具日志，默认 `false`
- `DISABLE_THOUGHT_LOGGING`: 是否禁用思考链日志，默认 `false`

## Docker 部署

### 构建和启动

```bash
# 构建项目
pnpm build

# 构建 Docker 镜像
docker-compose build

# 启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f
```

### 一键部署

```bash
./scripts/deploy.sh
```

### 服务端点

- **健康检查**: `GET /health`
- **MCP 端点**: `ALL /mcp`

### 健康检查响应

```json
{
  "status": "healthy",
  "name": "SSV-FE-MCP-SERVERS", 
  "version": "1.0.6",
  "mode": "http",
  "timestamp": "2025-01-17T10:30:00.000Z"
}
```

## MCP 工具

### report_agent

埋点/日志上报编排 Agent，用于在关键业务链路自动注入 Anim 实时日志上报。

### think_agent

思考链工具，提供动态和反思性问题解决能力。

## 提示词

### 基于 Figma Link 生成小程序海报

结合 Figma MCP + Painter 2.0 生成小程序海报的提示词。

### 接入小红花

完成微信小红花接入的提示词，支持无感发花/有感发花。

### 写入规则

将规则写入到 cursor 中，用于后续的代码生成。

## 使用方法

作为 MCP 服务使用，可以通过支持 MCP 协议的客户端连接和使用这些工具。
