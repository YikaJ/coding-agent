# Coding Agent SDK

编排/契约层框架，提供工作流程的分阶段约束与驱动能力。

## 核心特性

- **可控性**：通过 JSON Schema 约束每一步的输入/输出
- **可编排**：多步骤任务通过任务表组织，语义清晰
- **可复用**：将角色/目标/约束/步骤/模板沉淀为可移植的系统描述
- **可审计**：每一步都能返回行动提示、期望产出、是否需要审批等信息

## 安装

```bash
pnpm add @tencent/coding-agent-sdk
```

## 使用示例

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
      expected: z.object({
        result: z.string()
      })
    }
  ]);

// 执行任务
const result = agent.execute({
  action: ACTION_TYPE.EXECUTE_TASK,
  task: 'analyze'
});
```

## API 文档

### CodingAgent

主要的编排类，提供任务流程控制。

#### 方法

- `setDesc(desc: string)` - 设置系统描述
- `setTaskList(tasks: Task[])` - 设置任务列表
- `buildDesc()` - 构建工具描述
- `buildParams()` - 构建参数 Schema
- `execute(input)` - 执行任务

### 类型定义

- `ACTION_TYPE` - 行为类型枚举
- `TaskState` - 任务状态枚举
- `Task` - 任务定义接口
- `SystemGuide` - 系统指引接口
