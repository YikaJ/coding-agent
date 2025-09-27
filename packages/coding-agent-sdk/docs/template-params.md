# 模板参数功能

## 概述

模板参数功能允许在任务配置中使用 `${taskKey.variable}` 格式的参数，这些参数会在任务执行时被替换为前置任务的验证结果。这实现了任务间的数据传递和动态内容生成。

## 功能特性

- ✅ 支持 `${taskKey.variable}` 格式的模板参数
- ✅ 自动从已完成任务的验证结果中获取参数值
- ✅ 支持嵌套属性访问（如 `${task1.user.name}`）
- ✅ 参数验证和错误处理
- ✅ 向后兼容，不影响现有功能

## 使用方法

### 1. 基本语法

```typescript
// 在任务配置中使用模板参数
const taskConfig: TaskConfig = {
    key: 'task2',
    desc: '处理用户 ${task1.name} 的数据',
    actionHit: '请处理用户 ${task1.name} 的数据，邮箱是 ${task1.email}',
    template: `# 用户报告

## 用户信息
- 姓名：${task1.name}
- 邮箱：${task1.email}
- 年龄：${task1.age}

请根据以上信息生成报告。`,
    expected: reportSchema,
    needApprove: false
};
```

### 2. 参数格式

- **基本格式**: `${taskKey.variable}`
- **嵌套属性**: `${taskKey.user.name}`
- **支持的数据类型**: 字符串、数字、布尔值、对象、数组

### 3. 参数解析规则

1. **命名空间**: 使用 `taskKey` 作为命名空间，避免参数冲突
2. **属性访问**: 支持点号分隔的嵌套属性访问
3. **错误处理**: 如果参数不存在，保持原样不替换
4. **类型转换**: 自动转换为字符串进行替换

## 实现原理

### 核心组件

1. **TaskRepository**: 管理任务和任务结果
2. **TemplateProcessor**: 处理模板参数替换
3. **Task**: 任务配置和行为的封装
4. **TaskExecutor**: 集成模板参数处理逻辑

### 工作流程

1. `TaskExecutor` 在构造函数中创建 `TemplateProcessor` 和 `PromptBuilder`
2. `PromptBuilder` 在构造函数中接收 `TemplateProcessor` 实例
3. 任务执行时，`PromptBuilder` 使用 `TemplateProcessor` 处理模板参数
4. `TemplateProcessor` 从 `TaskRepository` 中获取参数值
5. 替换模板中的 `${taskKey.variable}` 格式参数
6. 返回处理后的内容

## 示例代码

### 完整示例

```typescript
import { TaskExecutor, StateManager, PromptBuilder, ValidationService, TaskRepository } from '@coding-agent/sdk';
import z from 'zod';

// 定义验证 Schema
const userSchema = z.object({
    name: z.string(),
    email: z.string().email(),
    age: z.number()
});

const projectSchema = z.object({
    projectName: z.string(),
    description: z.string(),
    owner: z.string()
});

// 配置任务
const taskConfigs = [
    {
        key: 'collect_user',
        desc: '收集用户信息',
        actionHit: '请收集用户的基本信息',
        expected: userSchema,
        needApprove: false
    },
    {
        key: 'create_project',
        desc: '为用户 ${collect_user.name} 创建项目',
        actionHit: '请为用户 ${collect_user.name} (${collect_user.email}) 创建项目',
        template: `# 项目创建

## 用户信息
- 姓名：${collect_user.name}
- 邮箱：${collect_user.email}
- 年龄：${collect_user.age}

请根据以上用户信息创建项目。`,
        expected: projectSchema,
        needApprove: true
    }
];

// 初始化执行器
const executor = new TaskExecutor(
    new StateManager(),
    new ValidationService(),
    new TaskRepository()
);

// 保存任务配置
executor.getTaskRepository().saveAll(taskConfigs);

// 执行任务
const result = await executor.executeTask('create_project');
console.log(result);
```

### 参数检查示例

```typescript
// 检查模板参数
const templateProcessor = executor.getTemplateProcessor();
const template = task.getTemplate();
const paramRegex = /\$\{([^}]+)\}/g;
const parameters: string[] = [];
let match;
while ((match = paramRegex.exec(template)) !== null) {
    parameters.push(match[1]);
}

console.log('参数列表:', parameters);
```

## 最佳实践

### 1. 参数命名

- 使用有意义的任务键名
- 保持参数名称简洁明了
- 避免使用特殊字符

### 2. 错误处理

- 总是检查参数是否存在
- 提供默认值或回退逻辑
- 记录参数解析错误

### 3. 性能优化

- 避免在模板中使用复杂的嵌套查询
- 缓存常用的参数值
- 合理使用模板参数，避免过度复杂

### 4. 调试技巧

- 使用正则表达式检查模板中的所有参数
- 查看 `TaskRepository` 中的存储数据
- 检查参数是否存在

## 注意事项

1. **参数依赖**: 确保引用的任务已经完成并验证通过
2. **类型安全**: 模板参数会被转换为字符串，注意类型转换
3. **错误处理**: 参数不存在时不会报错，而是保持原样
4. **性能考虑**: 大量参数可能影响性能，建议合理使用

## 故障排除

### 常见问题

1. **参数未替换**: 检查任务键名是否正确，任务是否已完成
2. **嵌套属性访问失败**: 确保对象结构正确，属性存在
3. **类型转换问题**: 注意参数类型，必要时手动转换

### 调试方法

```typescript
// 查看任务结果数据
const taskRepository = executor.getTaskRepository();
const allResults = taskRepository.getAllTaskResults();
console.log('任务结果数据:', allResults);

// 检查特定参数
const value = taskRepository.getNestedProperty('taskKey', 'user.name');
console.log('参数值:', value);
```

## 更新日志

- **v1.0.0**: 初始版本，支持基本的模板参数功能
- **v1.1.0**: 添加嵌套属性访问支持
- **v1.2.0**: 增强错误处理和参数验证
