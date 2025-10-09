# Coding Agent SDK

编排/契约层框架，提供工作流程的分阶段约束与驱动能力。

## 核心特性

- **可控性**：通过 JSON Schema 约束每一步的输入/输出
- **可编排**：多步骤任务通过任务表组织，语义清晰
- **可复用**：将角色/目标/约束/步骤/模板沉淀为可移植的系统描述
- **可审计**：每一步都能返回行动提示、期望产出、是否需要审批等信息
- **动态配置**：支持函数式配置，实现任务间数据传递和动态内容生成
- **测试完备**：完整的单元测试覆盖，确保代码质量

## 设计架构

### 两层简洁架构

```
src/
├── CodingAgent.ts          # 主入口（用户API）
└── core/                   # 核心能力（内部实现）
    ├── types.ts            # 基础类型定义
    ├── Task.ts             # 任务聚合根（包含状态管理）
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

### 函数式动态配置

支持使用函数形式的配置，实现任务间数据传递：

```typescript
import { CodingAgent, ACTION_TYPE } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('user_project_flow');

agent.setDesc('用户项目管理流程')
  .setTaskList([
    {
      key: 'collect_user',
      desc: '收集用户信息',
      actionHit: '请收集用户的基本信息',
      expected: z.object({
        name: z.string(),
        email: z.string().email(),
        role: z.string()
      })
    },
    {
      key: 'create_project',
      // 使用函数形式 - 动态生成配置
      desc: (params) => `为用户 ${params.collect_user.name} 创建项目`,
      actionHit: (params) => {
        const user = params.collect_user;
        return `请为用户 ${user.name} (${user.email}) 创建项目`;
      },
      template: (params) => `# 项目创建

用户信息：
- 姓名：${params.collect_user.name}
- 邮箱：${params.collect_user.email}
- 角色：${params.collect_user.role}

请根据以上信息创建项目。`,
      expected: z.object({
        projectName: z.string(),
        description: z.string()
      }),
      needApprove: true
    }
  ]);

// 执行任务
const result = await agent.execute({
  action: ACTION_TYPE.EXECUTE_TASK
});
```

详见：[函数式动态配置文档](./docs/dynamic-config.md)

### 使用 action 执行自定义逻辑

`action` 是任务配置中的可选函数，用于执行自定义业务逻辑。它会在任务执行时自动调用，并接收前置任务的验证结果作为参数。

**适用场景：**
- 调用外部 API
- 执行文件操作
- 数据处理和转换
- 发送通知/消息
- 与第三方服务集成

**示例：**

```typescript
import { CodingAgent, ACTION_TYPE } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('notification_flow');

agent.setDesc('通知发送流程')
  .setTaskList([
    {
      key: 'collect_info',
      desc: '收集通知信息',
      actionHit: '请提供收件人和消息内容',
      expected: z.object({
        recipient: z.string().email(),
        subject: z.string(),
        message: z.string()
      })
    },
    {
      key: 'send_notification',
      desc: (params) => `发送通知给 ${params.collect_info.recipient}`,
      actionHit: (params) => '准备发送通知...',
      // action 执行实际的发送逻辑
      action: async (params) => {
        const { recipient, subject, message } = params.collect_info;
        
        // 调用邮件服务
        const response = await fetch('https://api.emailservice.com/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recipient, subject, message })
        });
        
        const result = await response.json();
        
        // 返回执行结果
        return {
          sent: true,
          messageId: result.id,
          timestamp: new Date().toISOString()
        };
      },
      // 如果配置了 expected，action 的返回值会被验证
      expected: z.object({
        sent: z.boolean(),
        messageId: z.string(),
        timestamp: z.string()
      })
    }
  ]);

// 执行流程
const result = await agent.execute({
  action: ACTION_TYPE.EXECUTE_TASK
});
```

**action 的特点：**

1. **自动执行**：在任务执行时自动调用，无需手动触发
2. **接收参数**：获取所有前置任务的验证结果 `expectedParams`
3. **支持异步**：可以是同步或异步函数
4. **返回验证**：如果配置了 `expected`，返回值会自动验证
5. **存储结果**：验证通过的返回值会存储到 TaskRepository，供后续任务使用

**同步 action 示例：**

```typescript
{
  key: 'calculate',
  desc: '计算总价',
  action: (params) => {
    const { price, quantity } = params.get_info;
    return {
      total: price * quantity,
      currency: 'CNY'
    };
  },
  expected: z.object({
    total: z.number(),
    currency: z.string()
  })
}
```

**异步 action 示例：**

```typescript
{
  key: 'fetch_data',
  desc: '获取远程数据',
  action: async (params) => {
    const { userId } = params.collect_user;
    const response = await fetch(`https://api.example.com/users/${userId}`);
    const data = await response.json();
    return data;
  },
  expected: z.object({
    id: z.string(),
    name: z.string(),
    profile: z.object({
      avatar: z.string(),
      bio: z.string()
    })
  })
}
```


### 高级用法

```typescript
// 可以单独使用 core 组件进行扩展
import { TaskExecutor, PromptBuilder, ValidationService, TaskRepository } from '@tencent/coding-agent-sdk';

const executor = new TaskExecutor(
  new StateManager(),
  new ValidationService(),
  new TaskRepository()
);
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
- `Task` - 任务聚合根（包含配置和状态管理）
- `TaskState` - 任务状态值对象
- `TaskRepository` - 任务和结果仓储

**核心方法：**
- `getDescription(expectedParams)` - 获取任务描述（支持函数式配置）
- `getActionHit(expectedParams)` - 获取执行指令（支持函数式配置）
- `getTemplate(expectedParams)` - 获取模板内容（支持函数式配置）
- `executeAction(expectedParams)` - 执行自定义操作（调用 action 函数）
- `getAction()` - 获取 action 函数
- `transitionTo(state)` - 状态转换
- `isCompleted()` / `isRunning()` / `isPending()` / `isFailed()` - 状态判断

#### PromptBuilder.ts
- **统一管理所有 Prompt 内容**
- `buildSystemDesc()` - 系统描述模板
- `build(task, expectedParams)` - 任务执行模板
- `PARAM_DESCRIPTIONS` - 参数描述文本

#### Executor.ts
- `TaskExecutor` - 任务执行引擎
- `ValidationService` - 验证服务
- `StateManager` - 全局状态管理器

### 类型定义

- `ACTION_TYPE` - 行为类型枚举
- `TaskStateEnum` - 任务状态枚举（PENDING, RUNNING, COMPLETED, FAILED）
- `TaskConfig` - 任务配置接口（支持字符串或函数形式）
- `ActionInput` - 执行输入接口

**TaskConfig 支持的函数式配置：**
```typescript
interface TaskConfig {
    key: string;
    desc: string | ((expectedParams: Record<string, any>) => string);
    actionHit?: string | ((expectedParams: Record<string, any>) => string);
    template?: string | ((expectedParams: Record<string, any>) => string);
    action?: (expectedParams: Record<string, any>) => Promise<any> | any;
    expected?: z.ZodTypeAny;
    needApprove?: boolean;
}
```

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

## 测试

项目包含完整的单元测试覆盖：

```bash
# 运行测试
pnpm test

# 查看覆盖率
pnpm test:coverage
```

**测试文件：**
- `codingAgent.test.ts` - CodingAgent 核心功能测试
- `executor.test.ts` - TaskExecutor 执行器测试
- `promptBuilder.test.ts` - PromptBuilder 提示构建测试
- `task.entity.test.ts` - Task 实体和状态管理测试
- `taskRepository.repository.test.ts` - TaskRepository 仓储测试
- `state.manager.test.ts` - StateManager 全局状态管理测试

## 最近更新

### v1.2.0 (2025-10-01)

**🎯 函数式动态配置**
- ✨ `desc`/`template`/`actionHit`/`action` 支持函数形式
- ✨ 函数接收 `expectedParams` 参数，包含所有前置任务的验证结果
- ✨ 支持基于前置任务结果动态生成配置内容
- ✨ `action` 可执行自定义业务逻辑（API 调用、数据处理等）

**🏗️ 架构优化**
- 🔄 合并任务状态管理到 Task 聚合根
- 🗑️ 删除独立的 State.ts，简化架构
- 📦 TaskRepository 增强任务和结果管理能力
- 🔧 优化 Executor 和 PromptBuilder 的依赖关系

**✅ 测试完备性**
- ✅ 新增 6 个完整的单元测试文件
- ✅ 覆盖所有核心组件
- ✅ 确保代码质量和稳定性

## 文档

- [函数式动态配置文档](./docs/dynamic-config.md)