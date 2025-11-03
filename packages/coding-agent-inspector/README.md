# Coding Agent Inspector

实时监控 Coding Agent MCP Server 的执行状态、日志和任务事件的运行时监控工具。

## 项目定位

Inspector 是一个**运行时监控工具**，用于实时观察 CodingAgent SDK 编排的工作流执行情况。它不是像 MCP Inspector 那样的交互式测试工具，而是一个**被动监控系统**，监听并展示正在运行的 Agent 工作流状态。

## 核心功能

- ✅ **实时监控任务状态**：pending/running/completed/failed 状态变化
- ✅ **实时查看执行日志**：SDK 和 TOOL 级别的日志流
- ✅ **实时查看任务事件**：任务启动、完成、失败事件
- ✅ **现代化 Web UI**：响应式界面，支持多 SDK 实例切换
- ✅ **全链路 WebSocket 通信**：低延迟、事件驱动的实时推送
- ✅ **后台服务**：纯后台运行，所有展示由 Web UI 承载

## 安装

```bash
pnpm install
```

## 使用方法

### 启动 Inspector

```bash
# 开发模式（同时启动后端+前端）
pnpm dev
# 后端: http://localhost:9977
# 前端: http://localhost:5173

# 分别启动（可选）
pnpm dev:server  # 仅后端服务器
pnpm dev:ui      # 仅前端开发服务器

# 生产模式
pnpm build && pnpm start:dist

# 或使用全局命令（构建后）
coding-agent-inspector
```

### 在 MCP Server 中启用监控

启动 MCP Server 时设置环境变量：

```bash
CODING_AGENT_INSPECTOR=true pnpm start
```

### 访问 Web UI

- **开发模式**: `http://localhost:5173` (Vite 开发服务器)
- **生产模式**: `http://localhost:9977` (内置静态资源)

## 项目架构

### 目录结构

```
coding-agent-inspector/
├── src/                          # 后端服务
│   ├── index.ts                  # 入口文件（后台服务启动）
│   ├── server/                   # HTTP + WebSocket 服务器
│   │   ├── index.ts              # 主服务器（InspectorServer）
│   │   ├── routes.ts             # HTTP 路由处理 + 访问日志
│   │   └── websocket.ts          # WebSocket 服务器（WebSocketManager）
│   ├── storage/                  # 数据存储
│   │   └── index.ts              # Storage 类（事件处理和数据管理）
│   └── types/                    # 类型定义
│       └── index.ts
├── ui/                           # 前端 Web 界面
│   ├── src/
│   │   ├── App.tsx               # 主应用组件（多实例支持）
│   │   ├── components/           # UI 组件
│   │   │   ├── Header.tsx        # 头部状态栏（实例切换）
│   │   │   ├── SdkSelector.tsx   # SDK 实例选择器
│   │   │   ├── TaskList.tsx      # 任务列表（层级展示）
│   │   │   ├── EventTimeline.tsx # 事件时间轴
│   │   │   ├── LogViewer.tsx     # 日志查看器
│   │   │   └── StatusBadge.tsx   # 状态徽章
│   │   ├── hooks/                # React Hooks
│   │   │   ├── useWebSocket.ts   # WebSocket 连接
│   │   │   └── useInspectorData.ts # 数据管理
│   │   └── types/                # 类型定义
│   └── vite.config.ts            # Vite 配置
├── bin/                          # 启动脚本
│   └── inspector.js
├── dist/                         # 构建产物（后端）
├── ui/dist/                      # 构建产物（前端）
└── package.json
```

### 核心模块

#### 1. InspectorServer (src/server/index.ts)

后台服务主类，职责：
- 启动 HTTP 服务器（监听 9977 端口）
- 创建并管理 WebSocket 服务器
- 连接 Storage、Routes、WebSocketManager
- 处理优雅关闭
- 记录服务启动和停止日志

关键方法：
- `start()`: 启动服务器
- `stop()`: 停止服务器
- `getPort()`: 获取端口号
- `getWebSocketManager()`: 获取 WebSocket 管理器

#### 2. WebSocketManager (src/server/websocket.ts)

WebSocket 服务器管理类，职责：
- 管理所有 WebSocket 客户端连接（SDK + UI）
- 自动识别并区分 SDK 客户端和 UI 客户端
- 追踪每个 SDK 的连接状态
- 接收来自 SDK 的事件消息并处理
- 广播状态更新到所有 UI 客户端
- 心跳保持连接（ping/pong）

关键方法：
- `broadcastState()`: 广播完整状态到所有 UI 客户端
- `broadcastEvent()`: 广播单个事件
- `broadcastLog()`: 广播单条日志
- `setStorage()`: 设置 Storage 引用
- `close()`: 关闭服务器
- `getClientCount()`: 获取 UI 连接数
- `getSdkClientCount()`: 获取 SDK 连接数
- `hasSdkConnection()`: 检查特定 SDK 是否连接

#### 3. Routes (src/server/routes.ts)

HTTP 路由处理类，职责：
- 处理 `/health` 健康检查
- 处理 `/api/state` 状态快照
- 处理 `/api/stream` SSE 连接（降级方案）
- 处理 `/events` POST 事件（降级方案）
- 提供静态文件服务（Web UI）
- 记录所有请求的访问日志（IP、Method、URL、状态码）

#### 4. Storage (src/storage/index.ts)

数据存储类，职责：
- 内存存储所有监控数据（按 toolName + processId 分组）
- 追踪每个 SDK 的 WebSocket 连接状态
- 处理五种事件类型：SDK 初始化、任务链路初始化、任务状态变化、日志、执行事件
- 自动限制数据量（日志 1000 条，事件 500 条）
- 清理过期数据（1 小时未更新）

关键方法：
- `handleEvent()`: 处理事件（自动标记连接为 active）
- `handleSdkInit()`: 处理 SDK 初始化事件
- `handleTaskChainInit()`: 处理任务链路初始化事件
- `getAllTaskInfo()`: 获取所有任务信息（包含连接状态）
- `getTaskInfo()`: 获取指定任务信息
- `updateConnectionStatus()`: 更新连接状态
- `cleanup()`: 清理过期数据

#### 5. InspectorClient (在 coding-agent-sdk 中)

SDK 端的 WebSocket 客户端，职责：
- 检查 `CODING_AGENT_INSPECTOR` 环境变量
- 建立 WebSocket 连接到 ws://localhost:9977
- 自动重连（指数退避，最多 5 次）
- 事件队列（连接断开时缓存事件）
- 发送三种类型的事件到 Inspector Server

## 通信架构

### 全链路 WebSocket

```
┌──────────────────┐
│ CodingAgent SDK  │
│                  │
│ InspectorClient  │  WebSocket (ws://localhost:9977)
│ ┌──────────────┐ │         ▲
│ │  Auto Reconnect│ │         │
│ │  Event Queue  │ │         │
│ └──────────────┘ │         │
└────────┬─────────┘         │
         │                    │
         │ send event         │
         ▼                    │
┌─────────────────────────────────────────────┐
│     Inspector Server (Port 9977)            │
│                                             │
│  ┌──────────────────────────────────────┐  │
│  │   WebSocketManager                   │  │
│  │   - 接收 SDK 消息                    │  │
│  │   - 处理事件 → Storage               │  │
│  │   - Broadcast 到所有客户端          │  │
│  └──────────────────────────────────────┘  │
│                                             │
│  ┌──────────────────────────────────────┐  │
│  │   Storage                            │  │
│  │   - 内存数据存储                     │  │
│  │   - 自动清理过期数据                 │  │
│  └──────────────────────────────────────┘  │
└─────────────────────────────────────────────┘
         │
         │ broadcast (WebSocket)
         ▼
┌──────────────────────────────────────────┐
│   Web UI (React)                         │
│                                          │
│  - 多实例切换                             │
│  - 任务层级展示                           │
│  - 实时状态更新                           │
│  - useInspectorData + WebSocket          │
└──────────────────────────────────────────┘
```

### 通信协议

#### SDK → Server (WebSocket)

SDK 发送的事件格式：

```json
{
  "type": "sdk_init" | "task_chain_init" | "task_state_change" | "log" | "task_execution_event",
  "toolName": "create_mcp",
  "processId": "20241103-123456-abc",
  "timestamp": 1699001234567,
  "data": {
    // 根据事件类型不同
  }
}
```

事件类型说明：
- `sdk_init`: SDK 初始化事件（连接建立时发送）
- `task_chain_init`: 任务链路初始化事件（setTaskList 后发送，包含完整任务结构）
- `task_state_change`: 任务状态变化事件
- `log`: 日志事件
- `task_execution_event`: 任务执行事件

#### Server → UI (WebSocket)

Server 广播的消息格式：

```json
{
  "type": "state" | "event" | "log",
  "payload": {
    // state: 完整状态快照（数组）
    // event: 单个事件对象
    // log: 单条日志对象
  }
}
```

### 降级方案

为保持兼容性，保留以下降级方案：
- **SSE** (`/api/stream`): Server-Sent Events，用于不支持 WebSocket 的客户端
- **HTTP POST** (`/events`): 传统的 POST 请求，用于旧的 SDK 版本

## 数据模型

### 事件类型（InspectorEventType）

```typescript
enum InspectorEventType {
  TASK_STATE_CHANGE = 'task_state_change',      // 任务状态变化
  LOG = 'log',                                   // 日志
  TASK_EXECUTION_EVENT = 'task_execution_event' // 任务执行事件
}
```

### 数据结构

#### InspectorEvent

```typescript
interface InspectorEvent {
  type: InspectorEventType;
  toolName: string;      // 工具名称（如 "create_mcp"）
  processId: string;     // 进程 ID（如 "20241103-123456-abc"）
  timestamp: number;
  data: any;             // 事件负载
}
```

#### StoredTaskInfo

```typescript
interface StoredTaskInfo {
  toolName: string;
  processId: string;
  tasks: Map<string, TaskStateInfo>;  // 任务映射
  logs: LogEntry[];                    // 日志数组
  events: ExecutionEvent[];            // 事件数组
  lastUpdated: number;                 // 最后更新时间
  connected?: boolean;                 // MCP ↔ Server 连接状态
}
```

#### TaskStateInfo

```typescript
interface TaskStateInfo {
  taskKey: string;
  description: string;
  state: 'pending' | 'running' | 'completed' | 'failed';
  metadata?: Record<string, any>;
}
```

## 使用场景

### 典型工作流

1. **启动 Inspector**:
   ```bash
   cd packages/coding-agent-inspector
   pnpm dev  # 同时启动后端+前端
   ```

2. **启动 MCP Server**:
   ```bash
   cd packages/coding-agent-mcp-servers
   CODING_AGENT_INSPECTOR=true pnpm start
   ```

3. **使用 MCP 工具**（通过 Agent）:
   ```bash
   # Agent 调用 MCP 工具（如 create_mcp）
   # Inspector 实时显示执行过程和日志
   ```

4. **查看监控数据**:
   - 浏览器访问 http://localhost:9977
   - 开发模式：http://localhost:5173（前端开发服务器）

### 监控指标

- **任务状态**：实时展示所有任务的当前状态（包含层级结构）
- **任务链路**：从初始化就显示完整的任务结构
- **执行日志**：TOOL 级别的日志流（SDK 日志不显示）
- **事件时间轴**：任务开始、完成、失败事件的时间线
- **连接状态**：双重连接状态指示
  - **SDK ↔ Server**：SDK 与 Inspector Server 的 WebSocket 连接状态
  - **UI ↔ Server**：Web UI 与 Inspector Server 的 WebSocket 连接状态
- **多实例支持**：支持同时监控多个 SDK 实例，可在 UI 中切换查看

## 开发指南

### 添加新功能

#### 扩展 UI 组件

1. 在 `ui/src/components/` 创建新组件
2. 从 `useInspectorData` hook 获取数据
3. 在 `App.tsx` 中使用组件

#### 添加新的监控指标

1. 在 SDK 的 `InspectorClient.sendEvent()` 发送新事件类型
2. 在 `Storage.handleEvent()` 处理新事件
3. 在 UI 组件中展示新指标

### 调试

- **Web UI**：浏览器开发者工具查看 WebSocket 消息和网络请求
- **服务器日志**：终端显示访问日志和 WebSocket 连接状态
- **SDK 日志**：SDK 会记录所有 Inspector 相关的操作到日志文件

### 性能优化

- **限制数据量**：日志 1000 条，事件 500 条
- **自动清理**：1 小时未更新自动删除
- **事件驱动**：WebSocket 推送替代轮询
- **内存存储**：无数据库依赖，极快响应

## 与 MCP Inspector 的对比

| 维度 | MCP Inspector | Coding Agent Inspector |
|------|--------------|------------------------|
| **定位** | 交互式测试工具（类 Postman） | 运行时监控工具 |
| **使用方式** | 手动点击按钮测试 | 自动监听运行中的流程 |
| **交互模式** | 用户主动触发 | Agent 被动监控 |
| **数据来源** | 单次请求/响应 | 持续的任务流 |
| **适用场景** | 开发调试时测试接口 | 运行时观察执行过程 |
| **通信方式** | HTTP + SSE | 全链路 WebSocket |

## 技术栈

- **后端**: Node.js + TypeScript + ws (WebSocket)
- **前端**: React + Vite + TailwindCSS
- **构建**: tsup (后端) + Vite (前端)
- **通信**: 全链路 WebSocket（低延迟实时推送）

## License

ISC
