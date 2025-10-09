# MCP Servers

基于 pnpm workspace 的 MCP 编排/契约层项目。

## 项目说明

这是一个 Monorepo 项目，包含：

- **coding-agent-sdk**: 编排/契约层框架，提供工作流程的分阶段约束与驱动能力
- **coding-agent-mcp-servers**: 基于 SDK 构建的 MCP 服务集合

将 MCP 定位为"编排/契约层（Orchestration & Contract Layer）"，不直接执行编程任务，而是输出行动指令、期望产出 Schema、可选模板、审批开关等。上层 Agent/模型根据契约实际生成代码/结果。

## 快速开始

```bash
# 安装依赖
pnpm install

# 构建项目
pnpm build

# 启动开发
pnpm dev

# 运行测试
pnpm test
```

## 包文档

详细文档请查看各包的 README：

- [Coding Agent SDK](./packages/coding-agent-sdk/README.md) - 编排/契约层框架
- [Coding MCP Servers](./packages/coding-agent-mcp-servers/README.md) - MCP 服务集合
