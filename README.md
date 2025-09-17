# SSV 前端 MCP 工作空间

基于 pnpm workspace 的 MCP 编排/契约层项目，采用大仓架构模式。

## 项目架构

```
.
├── packages/
│   ├── coding-agent-sdk/     # 编排/契约层 SDK
│   └── coding-mcp-servers/   # MCP 服务实现
├── pnpm-workspace.yaml       # pnpm 工作空间配置
└── package.json              # 根配置文件
```

## 核心理念

将 MCP 定位为"编排/契约层（Orchestration & Contract Layer）"，不直接执行编程任务，而是输出行动指令（actionHit）、期望产出 Schema（expected，zod→JSON Schema）、可选模板（template）、审批开关（needApprove）。上层 Agent/模型根据契约实际生成代码/结果。[[memory:8983332]]

## 快速开始

### 安装依赖

```bash
pnpm install
```

### 构建项目

```bash
# 构建所有包
pnpm build

# 构建特定包
pnpm -F coding-agent-sdk build
pnpm -F coding-mcp-servers build
```

### 启动服务

项目支持两种启动模式：**STDIO 模式** 和 **Streamable HTTP 模式**。

#### STDIO 模式（默认）

适用于通过标准输入输出与 MCP 客户端通信，通常用于本地开发和 MCP Inspector。

```bash
# 开发模式 (默认 STDIO)
pnpm start
pnpm dev

# 显式指定 STDIO 模式
pnpm start:stdio

# 启动构建后的服务
pnpm start:dist
pnpm start:stdio:dist
```

#### Streamable HTTP 模式

适用于通过 HTTP API 提供 MCP 服务，支持 Docker 部署和远程访问。

```bash
# HTTP 模式开发
pnpm start:http
pnpm dev:http

# 启动构建后的 HTTP 服务
pnpm start:http:dist
```

HTTP 模式提供以下端点：
- **健康检查**: `http://localhost:3000/health`
- **MCP 端点**: `http://localhost:3000/mcp`

### Docker 部署

#### 方式一：使用部署脚本（推荐）

```bash
# 一键部署
pnpm docker:deploy
```

#### 方式二：手动部署

```bash
# 构建项目
pnpm build

# 进入服务目录
cd packages/coding-mcp-servers

# 构建 Docker 镜像
docker-compose build

# 启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

#### 方式三：使用根目录脚本

```bash
# 构建镜像
pnpm docker:build

# 启动服务
pnpm docker:up

# 查看日志
pnpm docker:logs

# 停止服务
pnpm docker:down
```

### 验证部署

```bash
# 检查服务健康状态
curl http://localhost:3000/health

# 测试 MCP 端点
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "test-client", "version": "1.0.0"}}}'
```

## 包说明

### @tencent/coding-agent-sdk

编排/契约层框架，提供工作流程的分阶段约束与驱动能力。

**核心特性：**
- **可控性**：通过 JSON Schema 约束每一步的输入/输出
- **可编排**：多步骤任务通过任务表组织，语义清晰
- **可复用**：将角色/目标/约束/步骤/模板沉淀为可移植的系统描述
- **可审计**：每一步都能返回行动提示、期望产出、是否需要审批等信息

**主要 API：**
- `CodingAgent` - 主要的编排类
- `ACTION_TYPE` - 行为类型枚举
- `TaskState` - 任务状态枚举
- `Task` - 任务定义接口

### @tencent/coding-mcp-servers

基于 Coding Agent SDK 构建的 MCP 服务集合。

**包含工具：**
- `report_agent` - 埋点/日志上报编排 Agent
- `think_agent` - 思考链工具
- `writeRules` - 规则写入工具

**包含提示词：**
- 基于 Figma Link 生成小程序海报
- 接入小红花
- 写入规则

## 开发指南

### 添加新的 MCP 工具

1. 在 `packages/coding-mcp-servers/src/tools/` 下创建新工具
2. 使用 `CodingAgent` 定义工作流程
3. 在 `packages/coding-mcp-servers/src/tools/index.ts` 中注册

示例：
```typescript
import { CodingAgent } from '@tencent/coding-agent-sdk';
import z from 'zod';

export default (server: McpServer) => {
    const agent = new CodingAgent('my_agent');
    
    agent.setDesc('我的自定义 Agent')
        .setTaskList([
            {
                key: 'task1',
                desc: '任务描述',
                actionHit: '执行指令',
                expected: z.object({
                    result: z.string()
                })
            }
        ]);

    server.tool(
        agent.name,
        agent.buildDesc(),
        agent.buildParams(),
        async (input) => ({
            content: [{ type: "text", text: agent.execute(input) }]
        })
    );
};
```

### 扩展 SDK 功能

1. 在 `packages/coding-agent-sdk/src/` 下添加新功能
2. 在 `packages/coding-agent-sdk/src/index.ts` 中导出
3. 更新类型定义和文档

## 测试

```bash
# 运行所有测试
pnpm test

# 运行特定包的测试
pnpm -F coding-agent-sdk test
pnpm -F coding-mcp-servers test

# 类型检查
pnpm typecheck
```

## 部署

### 本地开发

```bash
# MCP Inspector 调试
pnpm dev
```

### 生产部署

```bash
# 构建
pnpm build

# 启动服务
pnpm start:dist
```

### 作为 NPM 包使用

```bash
# 发布 SDK 包
cd packages/coding-agent-sdk
pnpm publish

# 安装使用
pnpm add @tencent/coding-agent-sdk
```

## 架构优势

### 1. 模块化设计
- SDK 和服务分离，便于独立发布和版本管理
- 清晰的依赖关系，SDK 作为服务的基础

### 2. 可扩展性
- 基于工作空间的架构便于添加新的包
- 统一的构建和测试流程

### 3. 类型安全
- 全面的 TypeScript 支持
- 基于 Zod 的运行时类型验证

### 4. 开发体验
- 统一的脚本命令
- 热重载开发模式
- 完整的 linting 和格式化

## 贡献指南

1. Fork 项目
2. 创建功能分支
3. 提交变更
4. 创建 Pull Request

## 许可证

ISC

## 更多信息

- [Coding Agent SDK 文档](./packages/coding-agent-sdk/README.md)
- [MCP Servers 文档](./packages/coding-mcp-servers/README.md)
- [MCP 协议文档](https://modelcontextprotocol.io/)