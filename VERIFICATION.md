# Coding Agent Inspector 验证指南

## 验证步骤

### 1. 启动 Inspector

在终端 1 中：

```bash
cd /Users/yikazhu/code/ssv/mcp-servers
pnpm inspector
```

或者后台运行：

```bash
cd packages/coding-agent-inspector
node dist/index.js
```

Inspector 会在 http://localhost:9977 启动，你会看到：
```
✓ Inspector Server started successfully!
  Listening on http://localhost:9977
  Waiting for MCP Server connections...
```

### 2. 启动 MCP Server（启用 Inspector）

在终端 2 中：

```bash
cd /Users/yikazhu/code/ssv/mcp-servers
CODING_AGENT_INSPECTOR=true pnpm dev:mcp
```

或者使用构建后的版本：

```bash
CODING_AGENT_INSPECTOR=true pnpm -F coding-agent-mcp-servers start:dist
```

### 3. 验证 Inspector 功能

在 Inspector 终端中，你应该能看到：

1. **任务状态变化** - 当任务状态改变时，会实时显示
2. **实时日志** - SDK 和 TOOL 日志会实时显示
3. **执行事件** - 任务开始、完成、失败事件会实时显示

### 4. 测试事件发送（可选）

使用 curl 手动测试事件接收：

```bash
# 测试任务状态变化事件
curl -X POST http://localhost:9977/events \
  -H "Content-Type: application/json" \
  -d '{
    "type": "task_state_change",
    "toolName": "test_tool",
    "processId": "test_123",
    "timestamp": '$(date +%s000)',
    "data": {
      "taskKey": "test_task",
      "oldState": "pending",
      "newState": "running",
      "description": "测试任务"
    }
  }'

# 测试日志事件
curl -X POST http://localhost:9977/events \
  -H "Content-Type: application/json" \
  -d '{
    "type": "log",
    "toolName": "test_tool",
    "processId": "test_123",
    "timestamp": '$(date +%s000)',
    "data": {
      "tag": "SDK",
      "message": "这是一条测试日志",
      "timestamp": "'$(date -Iseconds)'"
    }
  }'

# 测试执行事件
curl -X POST http://localhost:9977/events \
  -H "Content-Type: application/json" \
  -d '{
    "type": "task_execution_event",
    "toolName": "test_tool",
    "processId": "test_123",
    "timestamp": '$(date +%s000)',
    "data": {
      "event": "task_started",
      "taskKey": "test_task",
      "description": "测试任务",
      "timestamp": '$(date +%s000)'
    }
  }'
```

### 5. 健康检查

```bash
curl http://localhost:9977/health
```

应该返回：
```json
{
  "status": "ok",
  "timestamp": 1762141785069
}
```

## 验证清单

- [x] Inspector 能够正常启动
- [x] Inspector 监听 9977 端口
- [x] 健康检查端点正常工作
- [x] 能够接收任务状态变化事件
- [x] 能够接收日志事件
- [x] 能够接收执行事件
- [ ] 实时展示任务状态（需要 MCP Server 运行）
- [ ] 实时展示日志（需要 MCP Server 运行）
- [ ] 实时展示执行事件（需要 MCP Server 运行）

## 故障排除

### Inspector 无法启动

检查端口是否被占用：
```bash
lsof -ti:9977
```

如果被占用，关闭占用的进程或修改端口。

### MCP Server 无法连接 Inspector

1. 确认环境变量已设置：`CODING_AGENT_INSPECTOR=true`
2. 确认 Inspector 正在运行
3. 检查防火墙设置

### 看不到实时数据

1. 确认 MCP Server 已启用 Inspector（环境变量）
2. 确认 MCP Server 正在执行任务
3. 查看 Inspector 的实时输出

## 下一步

1. 运行实际的 MCP Server 工具（如 create_mcp、create_tool）
2. 观察 Inspector 中的实时数据更新
3. 验证任务状态、日志和事件的正确显示

