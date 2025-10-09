# 函数式动态配置

## 概述

函数式动态配置允许在任务配置中使用函数形式定义 `desc`、`actionHit`、`template` 和 `action`，这些函数在运行时接收前置任务的验证结果作为参数，实现任务间的数据传递和动态内容生成。

## 功能特性

- ✅ 支持函数式配置：`desc`、`actionHit`、`template`、`action`
- ✅ 自动传递前置任务验证结果 `expectedParams`
- ✅ 支持嵌套属性访问（如 `params.task1.user.name`）
- ✅ 函数中可包含复杂业务逻辑
- ✅ 类型安全，基于 Zod Schema 验证

## TaskConfig 类型定义

```typescript
export interface TaskConfig {
    key: string;
    desc: string | ((expectedParams: Record<string, any>) => string);
    inputParams?: z.ZodTypeAny;
    actionHit?: string | ((expectedParams: Record<string, any>) => string);
    action?: (expectedParams: Record<string, any>) => Promise<any> | any;
    needApprove?: boolean;
    template?: string | ((expectedParams: Record<string, any>) => string);
    expected?: z.ZodTypeAny;
    tools?: string[];
}
```

## 使用方法

### 1. 基础用法 - 字符串形式

对于不需要前置任务数据的任务，可以直接使用字符串：

```typescript
{
    key: 'collect_user',
    desc: '收集用户信息',
    actionHit: '请收集用户的基本信息（姓名、邮箱、角色）',
    expected: z.object({
        name: z.string(),
        email: z.string().email(),
        role: z.string()
    })
}
```

### 2. 函数式配置 - 简单场景

当需要使用前置任务数据时，使用函数形式：

```typescript
{
    key: 'create_project',
    desc: (params) => `为用户 ${params.collect_user.name} 创建项目`,
    actionHit: (params) => `请为用户 ${params.collect_user.name} (${params.collect_user.email}) 创建项目`,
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
```

### 3. 函数式配置 - 复杂逻辑

函数中可以包含复杂的业务逻辑：

```typescript
{
    key: 'generate_report',
    desc: (params) => {
        const user = params.collect_user;
        const project = params.create_project;
        const isAdmin = user.role === 'admin';
        
        return isAdmin 
            ? `为管理员 ${user.name} 的项目 ${project.projectName} 生成完整报告`
            : `为用户 ${user.name} 的项目 ${project.projectName} 生成基础报告`;
    },
    actionHit: (params) => {
        const user = params.collect_user;
        const project = params.create_project;
        
        // 根据用户角色生成不同的指令
        if (user.role === 'admin') {
            return `请为管理员生成详细报告，包含：
- 项目统计数据
- 用户活动分析
- 系统性能指标`;
        } else {
            return `请生成基础报告，包含：
- 项目概况
- 最近更新`;
        }
    },
    template: (params) => {
        const user = params.collect_user;
        const project = params.create_project;
        
        return `# 项目报告
        
## 用户信息
- 姓名：${user.name}
- 邮箱：${user.email}
- 角色：${user.role}

## 项目信息
- 项目名：${project.projectName}
- 描述：${project.description}

${user.role === 'admin' ? '## 详细统计数据\n（待生成）' : ''}

请生成完整的项目报告。`;
    },
    expected: z.object({
        report: z.string()
    })
}
```

### 4. action 函数 - 执行自定义逻辑

`action` 函数可以执行自定义逻辑，支持异步操作：

```typescript
{
    key: 'send_notification',
    desc: (params) => `发送通知给 ${params.collect_user.name}`,
    actionHit: (params) => `准备发送项目创建通知`,
    action: async (params) => {
        const user = params.collect_user;
        const project = params.create_project;
        
        // 执行实际的通知发送逻辑
        await sendEmail({
            to: user.email,
            subject: `项目 ${project.projectName} 已创建`,
            body: `您好 ${user.name}，您的项目已成功创建。`
        });
        
        return {
            sent: true,
            timestamp: new Date().toISOString()
        };
    }
}
```

## expectedParams 数据结构

`expectedParams` 是一个对象，以任务 key 为命名空间，存储所有已完成任务的验证结果：

```typescript
// 结构示例
{
    collect_user: {
        name: "张三",
        email: "zhangsan@example.com",
        role: "admin"
    },
    create_project: {
        projectName: "新项目",
        description: "这是一个新项目"
    }
}
```

### 访问数据

```typescript
// 直接访问
params.collect_user.name

// 使用解构
const { name, email } = params.collect_user;

// 嵌套访问
params.collect_user.profile?.avatar
```

## 完整示例

```typescript
import { CodingAgent } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('user_management');

agent.setDesc('用户和项目管理工作流')
    .setTaskList([
        // 任务 1: 收集用户信息
        {
            key: 'collect_user',
            desc: '收集用户信息',
            actionHit: '请收集用户的基本信息',
            expected: z.object({
                name: z.string(),
                email: z.string().email(),
                role: z.enum(['admin', 'user', 'guest'])
            })
        },
        
        // 任务 2: 创建项目（使用任务 1 的数据）
        {
            key: 'create_project',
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
                description: z.string(),
                createdAt: z.string()
            }),
            needApprove: true
        },
        
        // 任务 3: 分配权限（使用任务 1 和 2 的数据）
        {
            key: 'assign_permissions',
            desc: (params) => {
                const user = params.collect_user;
                const project = params.create_project;
                return `为 ${user.name} 分配项目 ${project.projectName} 的权限`;
            },
            actionHit: (params) => {
                const user = params.collect_user;
                const project = params.create_project;
                
                const permissions = user.role === 'admin' 
                    ? '管理员权限（读写删）' 
                    : '普通权限（读写）';
                    
                return `请为用户分配${permissions}`;
            },
            action: async (params) => {
                // 执行权限分配逻辑
                const user = params.collect_user;
                const project = params.create_project;
                
                const permissions = user.role === 'admin' 
                    ? ['read', 'write', 'delete'] 
                    : ['read', 'write'];
                
                return {
                    userId: user.email,
                    projectId: project.projectName,
                    permissions,
                    assignedAt: new Date().toISOString()
                };
            },
            expected: z.object({
                userId: z.string(),
                projectId: z.string(),
                permissions: z.array(z.string()),
                assignedAt: z.string()
            })
        },
        
        // 任务 4: 生成报告（使用所有前置任务的数据）
        {
            key: 'generate_report',
            desc: (params) => `生成完整的操作报告`,
            actionHit: (params) => `请生成包含所有操作的完整报告`,
            template: (params) => {
                const user = params.collect_user;
                const project = params.create_project;
                const perms = params.assign_permissions;
                
                return `# 操作报告

## 用户信息
- 姓名：${user.name}
- 邮箱：${user.email}
- 角色：${user.role}

## 项目信息
- 项目名：${project.projectName}
- 描述：${project.description}
- 创建时间：${project.createdAt}

## 权限分配
- 权限列表：${perms.permissions.join(', ')}
- 分配时间：${perms.assignedAt}

请根据以上信息生成完整的操作报告。`;
            },
            expected: z.object({
                summary: z.string(),
                report: z.string()
            })
        }
    ]);
```

## 最佳实践

### 1. 函数命名和结构

```typescript
// ✅ 好的做法：清晰的变量命名
desc: (params) => {
    const user = params.collect_user;
    const project = params.create_project;
    return `为 ${user.name} 的项目 ${project.projectName} 生成报告`;
}

// ❌ 避免：直接使用长链式访问
desc: (params) => `为 ${params.collect_user.name} 的项目 ${params.create_project.projectName} 生成报告`
```

### 2. 错误处理

```typescript
desc: (params) => {
    const user = params.collect_user;
    if (!user) {
        return '用户信息缺失，请先完成用户收集任务';
    }
    return `为用户 ${user.name} 创建项目`;
}
```

### 3. 类型安全

```typescript
// 虽然 expectedParams 是 Record<string, any>，但可以在函数内部进行类型检查
action: async (params) => {
    const user = params.collect_user;
    
    // 验证数据结构
    if (!user?.email || !user?.name) {
        throw new Error('用户信息不完整');
    }
    
    // 执行操作
    await processUser(user);
}
```

### 4. 异步操作

```typescript
// action 支持异步操作
action: async (params) => {
    const user = params.collect_user;
    
    // 可以调用外部 API
    const result = await fetch('/api/users', {
        method: 'POST',
        body: JSON.stringify(user)
    });
    
    return await result.json();
}
```

## 注意事项

1. **参数依赖**: 确保引用的任务已经完成并验证通过，否则 `params` 中不会包含对应数据
2. **函数纯度**: `desc`、`actionHit`、`template` 函数应该是纯函数，不要有副作用
3. **action 副作用**: 只有 `action` 函数应该包含副作用（如 API 调用、文件操作等）
4. **错误处理**: 在函数中进行适当的空值检查和错误处理
5. **性能考虑**: 避免在函数中进行耗时操作，特别是 `desc`、`actionHit`、`template` 函数

## 实现原理

### 数据流

```
任务 1 执行 → 验证结果 → 存储到 TaskRepository
                                    ↓
任务 2 执行 ← expectedParams ← TaskRepository.getAllTaskResultsAsRecord()
       ↓
    函数调用 (desc/actionHit/template/action)
       ↓
    返回动态生成的内容
```

### 核心代码

```typescript
// Task.ts - 任务类处理函数调用
getDescription(expectedParams: Record<string, any>): string {
    const desc = this.config.desc;
    if (typeof desc === 'function') {
        return desc(expectedParams);
    }
    return desc;
}

// PromptBuilder.ts - 构建提示词
build(task: Task, expectedParams: Record<string, any>): string {
    const taskDesc = task.getDescription(expectedParams);
    // ... 构建提示词
}

// Executor.ts - 执行任务
async executeTask(taskKey?: string): Promise<string> {
    const task = this.getCurrentTask(taskKey);
    const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();
    const prompt = this.promptBuilder.build(task, expectedParams);
    // ...
}
```

## 故障排除

### 常见问题

1. **参数未定义**: 检查前置任务是否已完成，任务 key 是否正确
2. **函数报错**: 在函数中添加错误处理和空值检查
3. **类型错误**: 确保 Zod Schema 定义正确，验证通过后才能获取数据

### 调试方法

```typescript
desc: (params) => {
    // 打印所有可用参数
    console.log('Available params:', Object.keys(params));
    console.log('Full params:', params);
    
    // 检查特定参数
    if (!params.collect_user) {
        console.warn('collect_user not available yet');
    }
    
    // 返回描述
    return `任务描述`;
}
```

## 更新日志

- **v1.2.0**: 初始版本，支持函数式动态配置

