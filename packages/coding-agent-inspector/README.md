# Coding Agent Inspector

实时监控 Coding Agent MCP Server 的执行状态、日志和任务事件。

## 功能

- ✅ 实时监控任务状态变化
- ✅ 实时查看执行日志
- ✅ 实时查看任务执行事件
- ✅ 优雅的 CLI 界面展示

## 安装

```bash
pnpm install
```

## 使用方法

### 启动 Inspector

```bash
# 开发模式
pnpm dev

# 或构建后运行
pnpm build
pnpm start:dist

# 或使用全局命令（构建后）
coding-agent-inspector
```

### 启用 MCP Server 连接

在启动 MCP Server 时设置环境变量：

```bash
CODING_AGENT_INSPECTOR=true pnpm start
```

## 架构

- **HTTP Server**: 监听 9977 端口，接收来自 MCP Server 的事件
- **Storage**: 内存存储所有监控数据
- **Display**: CLI 界面实时展示数据

## 事件类型

1. **任务状态变化** (`task_state_change`): 任务状态从 pending/running/completed/failed 切换
2. **日志** (`log`): SDK 和 TOOL 日志
3. **执行事件** (`task_execution_event`): 任务开始、完成、失败事件

