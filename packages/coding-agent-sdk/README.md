# Coding Agent SDK

编排/契约层框架，提供工作流程的分阶段约束与驱动能力。

## 核心特性

- **可控性**：通过 JSON Schema 约束每一步的输入/输出
- **可编排**：多步骤任务通过任务表组织，语义清晰
- **可复用**：将角色/目标/约束/步骤/模板沉淀为可移植的系统描述
- **可审计**：每一步都能返回行动提示、期望产出、是否需要审批等信息

## 设计架构

### 两层简洁架构

```
src/
├── CodingAgent.ts          # 主入口（用户API）
└── core/                   # 核心能力（内部实现）
    ├── types.ts            # 基础类型定义
    ├── Task.ts             # 任务管理
    ├── State.ts            # 状态管理  
    ├── PromptBuilder.ts    # 提示词构建
    └── Executor.ts         # 执行引擎
```

### 设计原则

1. **用户极简** - 只需要 `new CodingAgent(name)` 即可开始
2. **两层清晰** - 外层API + core核心能力，最多2层结构
3. **Prompt统一** - 所有用户可见的文本都在 `PromptBuilder` 中统一管理
4. **适度扩展** - core/ 目录为未来功能扩展保留空间
5. **实用导向** - 避免过度抽象，优先简洁实用

## 安装

```bash
pnpm add @tencent/coding-agent-sdk
```

## 使用示例

### 基础用法

```typescript
import { CodingAgent, ACTION_TYPE } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('my_agent');

agent.setDesc('我是一个示例编排 Agent')
  .setTaskList([
    {
      key: 'analyze',
      desc: '分析任务',
      actionHit: '请开始分析...',
      needApprove: true,
      expected: z.object({
        result: z.string()
      })
    }
  ]);

// 执行任务
const result = await agent.execute({
  action: ACTION_TYPE.EXECUTE_TASK,
  task: 'analyze'
});
```

### 高级用法

```typescript
// 可以单独使用 core 组件进行扩展
import { TaskExecutor, StateManager, PromptBuilder } from '@tencent/coding-agent-sdk';

const customExecutor = new TaskExecutor(stateManager, promptBuilder, validationService, taskRepository);
```

## API 文档

### CodingAgent

主要的编排类，提供任务流程控制。

#### 方法

- `setDesc(desc: string)` - 设置系统描述
- `setTaskList(tasks: TaskConfig[])` - 设置任务列表
- `buildDesc()` - 构建工具描述（通过 PromptBuilder 统一管理）
- `buildParams()` - 构建参数 Schema（通过 PromptBuilder 统一管理描述）
- `execute(input: ActionInput)` - 执行任务

### Core 组件

#### Task.ts
- `Task` - 任务实体类
- `TaskRepository` - 任务存储管理

#### State.ts
- `TaskState` - 任务状态实体
- `StateManager` - 状态管理器

#### PromptBuilder.ts
- **统一管理所有 Prompt 内容**
- `buildSystemDesc()` - 系统描述模板
- `build()` - 任务执行模板
- `PARAM_DESCRIPTIONS` - 参数描述文本

#### Executor.ts
- `TaskExecutor` - 任务执行引擎
- `ValidationService` - 验证服务

### 类型定义

- `ACTION_TYPE` - 行为类型枚举
- `TaskStateEnum` - 任务状态枚举
- `TaskConfig` - 任务配置接口
- `ActionInput` - 执行输入接口

## 维护指南

### Prompt 管理

**所有用户可见的文本都应该在 `PromptBuilder` 中统一管理：**

```typescript
// ✅ 正确：在 PromptBuilder 中管理
static readonly PARAM_DESCRIPTIONS = {
    ACTION: 'Current action: execute_task | get_memory | validate_submit_result | get_status'
};

// ❌ 错误：散落在各个文件中
.describe('Current action: execute_task | get_memory | validate_submit_result | get_status')
```

### 扩展指南

1. **添加新功能** - 优先在 core/ 目录中扩展
2. **修改 Prompt** - 统一在 PromptBuilder 中修改
3. **添加新类型** - 在 types.ts 中定义
4. **保持简洁** - 避免过度抽象，优先实用

### 架构约束

- **最多2层目录结构**
- **文件数量控制在10个以内**
- **所有 Prompt 统一管理**
- **保持向后兼容**