# Coding Agent SDK

编排/契约层框架，提供工作流程的分阶段约束与驱动能力。

> **反向控制**：通过 MCP 反向控制 Agent 行为，将领域经验固化为可复用的流程编排服务。

## 核心特性

- **反向控制**：MCP 主动控制 Agent 执行流程，而非传统的主从调用关系
- **可控性**：通过 JSON Schema 约束每一步的输入/输出
- **可编排**：多步骤任务通过任务表组织，语义清晰
- **可复用**：将角色/目标/约束/步骤/模板沉淀为可移植的系统描述
- **可审计**：每一步都能返回行动提示、期望产出、是否需要审批等信息
- **动态配置**：支持函数式配置，实现任务间数据传递和动态内容生成
- **持久化记忆**：Task Memory 功能，将重要任务持久化为 Markdown 文件
- **任务快照与恢复**：自动保存任务状态，支持断点续传，应对网络中断、系统崩溃等场景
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
      key: 'collect',
      desc: '收集数据',
      instruction: '请收集必要的数据',
      expected: z.object({
        data: z.string()
      })
    },
    {
      key: 'analyze',
      desc: '分析数据',
      instruction: '请分析收集的数据',
      expected: z.object({
        result: z.string(),
        confidence: z.number()
      }),
      needApprove: true  // 分析结果需要审批
    }
  ]);

// 执行任务
const result = await agent.execute({
  action: ACTION_TYPE.EXECUTE_TASK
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
      instruction: '请收集用户的基本信息',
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
      instruction: (params) => {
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
      instruction: '请提供收件人和消息内容',
      expected: z.object({
        recipient: z.string().email(),
        subject: z.string(),
        message: z.string()
      })
    },
    {
      key: 'send_notification',
      desc: (params) => `发送通知给 ${params.collect_info.recipient}`,
      instruction: (params) => '准备发送通知...',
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


#### Action 执行顺序与 actionResult

为确保 Agent 基于已完成的外部操作继续工作，SDK 的执行顺序为：

1. 先执行当前任务的 `action(expectedParams)`（若存在）
2. 收集 `actionResult`（如有返回值）
3. 再构建该任务的提示词 `prompt`（当存在 `actionResult` 时，指引会明确提示“action 已执行完毕，应基于产出继续处理”）
4. 返回数据包含 `prompt`、`instruction` 与（如存在）`actionResult`

建议你的 `action` 返回结构化结果，便于后续步骤使用。例如：

```ts
async action(params) {
  // 例如：下载模板后返回关键文件
  const filePath = 'src/Chat.tsx';
  const fileContent = await fs.readFile(filePath, 'utf-8');
  return {
    success: true,
    filePath,
    fileContent,
    message: `模板已写入 ${filePath}`
  };
}
```

当存在 `actionResult` 时，执行指引会：

- 说明"action 已执行完毕，`instruction` 描述已完成的操作，`actionResult` 包含执行结果"
- 引导先审阅 `actionResult` 再继续生成符合 `expected` 的结构化结果

这样可以有效避免 Agent 忽略已生成的模板、在同一文件重复创建内容等问题。


### 使用审批机制控制流程

`needApprove` 用于在关键节点暂停工作流，等待用户确认后再继续。这在需要人工审核、风险控制、成本确认等场景非常有用。

**适用场景：**
- 重要操作前的确认（如删除、发布）
- 需要人工审核的内容
- 成本较高的操作
- 敏感数据处理
- 多方协作确认

**工作机制：**

1. **有验证的审批**：任务有 `expected` 和 `needApprove`
   - 执行任务 → 提交结果 → 验证通过 → 等待审批 → 继续下一任务

2. **无验证的审批**：任务只有 `needApprove`
   - 执行任务 → 等待审批 → 继续下一任务

**示例：发布流程**

```typescript
import { CodingAgent, ACTION_TYPE } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('publish_flow');

agent.setDesc('代码发布流程')
  .setTaskList([
    {
      key: 'review_changes',
      desc: '审查代码变更',
      instruction: '请检查本次要发布的代码变更',
      expected: z.object({
        files: z.array(z.string()),
        description: z.string(),
        impact: z.enum(['low', 'medium', 'high'])
      }),
      // 需要审批：确认代码变更
      needApprove: true
    },
    {
      key: 'run_tests',
      desc: '运行测试',
      instruction: '执行完整的测试套件',
      expected: z.object({
        passed: z.number(),
        failed: z.number(),
        coverage: z.number()
      })
    },
    {
      key: 'deploy_staging',
      desc: '部署到预发布环境',
      instruction: '将代码部署到 staging 环境',
      action: async (params) => {
        // 执行部署逻辑
        const result = await deployToStaging(params.review_changes);
        return result;
      },
      expected: z.object({
        environment: z.string(),
        url: z.string(),
        deployedAt: z.string()
      }),
      // 需要审批：确认预发布部署
      needApprove: true
    },
    {
      key: 'deploy_production',
      desc: '部署到生产环境',
      instruction: '将代码部署到生产环境',
      action: async (params) => {
        const result = await deployToProduction(params.review_changes);
        return result;
      },
      expected: z.object({
        environment: z.string(),
        url: z.string(),
        deployedAt: z.string()
      }),
      // 需要审批：确认生产部署（最关键）
      needApprove: true
    }
  ]);
```

**审批响应：**

用户需要通过以下方式响应审批请求：

- ✅ **批准**：`通过` / `继续` / `好的` / `同意` / `OK` / `Yes` / `approve` / `confirm`
- ❌ **拒绝**：`拒绝` / `reject` / `no` / `cancel`

**示例：内容审核流程**

```typescript
const agent = new CodingAgent('content_review');

agent.setDesc('内容发布审核流程')
  .setTaskList([
    {
      key: 'generate_content',
      desc: '生成内容',
      instruction: '请生成营销文案',
      expected: z.object({
        title: z.string(),
        content: z.string(),
        tags: z.array(z.string())
      })
    },
    {
      key: 'review_content',
      desc: (params) => `审核内容：${params.generate_content.title}`,
      instruction: (params) => `请审核以下内容：

标题：${params.generate_content.title}
正文：${params.generate_content.content}
标签：${params.generate_content.tags.join(', ')}

请确认内容是否符合发布标准。`,
      // 只需要审批，不需要额外的验证
      needApprove: true
    },
    {
      key: 'publish_content',
      desc: '发布内容',
      instruction: '发布到线上',
      action: async (params) => {
        const content = params.generate_content;
        const result = await publishContent(content);
        return result;
      },
      expected: z.object({
        published: z.boolean(),
        url: z.string(),
        publishedAt: z.string()
      })
    }
  ]);
```

**示例：危险操作确认**

```typescript
const agent = new CodingAgent('dangerous_operation');

agent.setDesc('数据删除操作')
  .setTaskList([
    {
      key: 'check_data',
      desc: '检查要删除的数据',
      instruction: '列出将要删除的数据',
      expected: z.object({
        count: z.number(),
        items: z.array(z.object({
          id: z.string(),
          name: z.string()
        }))
      })
    },
    {
      key: 'confirm_deletion',
      desc: (params) => `确认删除 ${params.check_data.count} 条数据`,
      instruction: (params) => `⚠️ 警告：即将删除 ${params.check_data.count} 条数据

${params.check_data.items.map(item => `- ${item.id}: ${item.name}`).join('\n')}

此操作不可恢复，请确认是否继续。`,
      // 危险操作必须审批
      needApprove: true
    },
    {
      key: 'execute_deletion',
      desc: '执行删除',
      instruction: '删除数据',
      action: async (params) => {
        const items = params.check_data.items;
        const results = await batchDelete(items);
        return results;
      },
      expected: z.object({
        deleted: z.number(),
        failed: z.number()
      })
    }
  ]);
```

**审批的特点：**

1. **流程控制**：在关键节点暂停，等待确认
2. **灵活组合**：可与 `expected` 验证、`action` 执行组合使用
3. **明确响应**：需要用户明确批准或拒绝
4. **安全保障**：防止自动化流程中的误操作
5. **可追溯**：审批节点可记录决策过程

### 使用 expected 实现 AI 流程的强校验

在 AI 工作流编排中，`expected` 是确保上下文参数传递质量的核心机制。它对 AI 生成的结果进行强校验，只有通过验证的数据才能作为后续任务的输入参数。

**核心价值：**
- **质量保证**：确保 AI 生成的数据符合预期格式，防止后续任务因数据问题失败
- **类型安全**：运行时强校验，避免 AI 返回不符合预期的数据结构
- **上下文传递**：验证通过的数据自动存储为 `expectedParams`，供后续任务使用
- **错误提前暴露**：在数据生成环节就发现问题，而不是在使用时才报错

**工作流程：**

```
AI Agent 执行任务 
    ↓
生成结果（JSON）
    ↓
expected 强校验 ← 这里是质量控制关键点
    ↓
✓ 验证通过 → 存储到 TaskRepository → 作为后续任务的 expectedParams
✗ 验证失败 → 返回错误信息 → AI 重新生成
```

**示例：多任务 AI 流程的参数传递**

```typescript
import { CodingAgent, ACTION_TYPE } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('content_generation_flow');

agent.setDesc('内容生成与发布流程')
  .setTaskList([
    {
      key: 'analyze_topic',
      desc: '分析主题',
      instruction: '分析给定的主题，提取关键信息',
      // AI 必须返回符合这个结构的数据
      expected: z.object({
        topic: z.string(),
        keywords: z.array(z.string()).min(3).max(10),
        targetAudience: z.enum(['developer', 'business', 'general']),
        tone: z.enum(['formal', 'casual', 'technical'])
      })
    },
    {
      key: 'generate_content',
      // 使用上一步 AI 生成并验证的数据
      desc: (params) => `为"${params.analyze_topic.topic}"生成内容`,
      instruction: (params) => {
        const { topic, keywords, targetAudience, tone } = params.analyze_topic;
        return `基于以下信息生成内容：
- 主题：${topic}
- 关键词：${keywords.join(', ')}
- 目标受众：${targetAudience}
- 语气：${tone}

请生成一篇完整的文章。`;
      },
      // AI 生成的内容也必须经过强校验
      expected: z.object({
        title: z.string().min(10).max(100),
        content: z.string().min(500).max(5000),
        summary: z.string().min(50).max(300),
        tags: z.array(z.string()),
        estimatedReadTime: z.number().int().positive()
      })
    },
    {
      key: 'review_quality',
      desc: '内容质量评估',
      instruction: (params) => {
        const content = params.generate_content;
        return `评估以下内容的质量：
        
标题：${content.title}
摘要：${content.summary}
字数：${content.content.length}

请评估内容的质量并给出评分。`;
      },
      // 质量评估结果也需要强校验
      expected: z.object({
        score: z.number().min(0).max(100),
        qualityLevel: z.enum(['excellent', 'good', 'fair', 'poor']),
        issues: z.array(z.string()),
        suggestions: z.array(z.string())
      }),
      needApprove: true  // 质量评估后需要人工审批
    },
    {
      key: 'publish',
      desc: '发布内容',
      instruction: (params) => {
        const content = params.generate_content;
        const quality = params.review_quality;
        return `发布内容到平台：
- 标题：${content.title}
- 质量评分：${quality.score}
- 质量等级：${quality.qualityLevel}

请确认发布信息。`;
      },
      expected: z.object({
        published: z.boolean(),
        url: z.string().url(),
        publishedAt: z.string().datetime()
      })
    }
  ]);
```

**为什么需要强校验？**

在 AI 工作流中，没有 `expected` 强校验可能导致：

```typescript
// ❌ 没有 expected 的问题
{
  key: 'analyze_topic',
  desc: '分析主题',
  instruction: '分析主题...'
  // 没有 expected，AI 可能返回任意格式：
  // - { result: "分析完成" }  ← 后续任务无法使用
  // - { topic: "xxx", keyword: "..." }  ← 字段名错误
  // - 直接返回字符串  ← 类型错误
}

// ✓ 有 expected 的保障
{
  key: 'analyze_topic',
  desc: '分析主题',
  instruction: '分析主题...',
  expected: z.object({
    topic: z.string(),
    keywords: z.array(z.string()),
    // ... 
  })
  // AI 必须返回完全符合这个结构的数据
  // 否则验证失败，提示 AI 重新生成
}
```

**验证失败的处理**

当 AI 生成的数据不符合 `expected` 时：

```typescript
// AI 第一次生成的数据（不符合预期）
{
  "topic": "TypeScript",
  "keyword": "类型安全",  // ❌ 字段名错误（应该是 keywords）
  "audience": "开发者"    // ❌ 字段名错误（应该是 targetAudience）
}

// 框架返回验证错误
{
  "isValid": false,
  "errors": [
    {
      "path": "keywords",
      "message": "Required"
    },
    {
      "path": "targetAudience", 
      "message": "Required"
    }
  ]
}

// AI 根据错误信息重新生成（符合预期）
{
  "topic": "TypeScript",
  "keywords": ["类型安全", "静态检查", "开发体验"],
  "targetAudience": "developer",
  "tone": "technical"
}
// ✓ 验证通过，存储为 expectedParams
```

**复杂场景：多层级数据传递**

```typescript
const agent = new CodingAgent('project_creation_flow');

agent.setDesc('项目创建完整流程')
  .setTaskList([
    {
      key: 'gather_requirements',
      desc: '收集项目需求',
      instruction: '请描述要创建的项目',
      expected: z.object({
        projectName: z.string(),
        projectType: z.enum(['web', 'mobile', 'api', 'cli']),
        features: z.array(z.object({
          name: z.string(),
          description: z.string(),
          priority: z.enum(['high', 'medium', 'low'])
        })).min(1),
        techStack: z.object({
          language: z.string(),
          framework: z.string().optional(),
          database: z.string().optional()
        })
      })
    },
    {
      key: 'design_architecture',
      desc: (params) => `设计 ${params.gather_requirements.projectName} 的架构`,
      instruction: (params) => {
        const req = params.gather_requirements;
        return `基于以下需求设计架构：
- 项目类型：${req.projectType}
- 技术栈：${req.techStack.language}
- 功能数量：${req.features.length}

请设计系统架构。`;
      },
      expected: z.object({
        modules: z.array(z.object({
          name: z.string(),
          responsibility: z.string(),
          dependencies: z.array(z.string())
        })),
        dataFlow: z.string(),
        deployment: z.string()
      })
    },
    {
      key: 'generate_code_structure',
      desc: '生成代码结构',
      instruction: (params) => {
        const req = params.gather_requirements;
        const arch = params.design_architecture;
        return `生成代码结构：
- 项目：${req.projectName}
- 模块：${arch.modules.map(m => m.name).join(', ')}

请生成目录结构和主要文件列表。`;
      },
      expected: z.object({
        directories: z.array(z.string()),
        files: z.array(z.object({
          path: z.string(),
          type: z.enum(['code', 'config', 'doc']),
          description: z.string()
        }))
      })
    }
  ]);
```

**核心要点：**

1. **每个任务的输出都是下一个任务的输入** - `expected` 确保这个传递链条的质量
2. **AI 的输出不可预测** - 必须通过强校验来约束
3. **越早发现问题越好** - 在生成环节就验证，而不是在使用时才报错
4. **类型即文档** - `expected` 定义了清晰的数据契约

### 使用 instruction 指导 AI 生成符合预期的数据

`instruction` 是给 AI Agent 的执行指令，告诉 AI "应该做什么"和"如何输出数据"。配合前置任务的验证结果，动态生成精确的提示词，引导 AI 生成符合 `expected` 的数据。

**核心作用：**
- **明确指令**：告诉 AI 当前任务要完成什么
- **动态提示**：基于前置任务结果，生成上下文相关的指令
- **格式引导**：指导 AI 按照 `expected` 定义的格式输出
- **减少重试**：清晰的指令减少 AI 输出错误的概率

**基础用法：静态指令**

```typescript
const agent = new CodingAgent('simple_flow');

agent.setTaskList([
  {
    key: 'analyze',
    desc: '分析需求',
    // 静态 instruction - 固定的指令
    instruction: '请分析用户需求，提取关键信息并以 JSON 格式返回，包含：topic、priority、estimatedHours',
    expected: z.object({
      topic: z.string(),
      priority: z.enum(['high', 'medium', 'low']),
      estimatedHours: z.number()
    })
  }
]);
```

**进阶用法：动态指令**

基于前置任务结果，动态生成提示词：

```typescript
const agent = new CodingAgent('code_review_flow');

agent.setDesc('代码审查流程')
  .setTaskList([
    {
      key: 'fetch_changes',
      desc: '获取代码变更',
      instruction: '列出最近的代码变更，包括文件列表和修改行数',
      expected: z.object({
        files: z.array(z.object({
          path: z.string(),
          linesAdded: z.number(),
          linesDeleted: z.number()
        })),
        totalFiles: z.number(),
        totalLines: z.number()
      })
    },
    {
      key: 'analyze_changes',
      desc: '分析代码变更',
      // 动态 instruction - 基于前置任务结果
      instruction: (params) => {
        const changes = params.fetch_changes;
        return `请分析以下代码变更：

变更概况：
- 文件数量：${changes.totalFiles}
- 修改行数：${changes.totalLines}

文件列表：
${changes.files.map(f => `- ${f.path} (+${f.linesAdded}/-${f.linesDeleted})`).join('\n')}

请评估：
1. 变更的复杂度（simple/medium/complex）
2. 潜在的风险点
3. 需要重点审查的文件

返回 JSON 格式，包含 complexity、risks（数组）、focusFiles（数组）`;
      },
      expected: z.object({
        complexity: z.enum(['simple', 'medium', 'complex']),
        risks: z.array(z.string()),
        focusFiles: z.array(z.string())
      })
    },
    {
      key: 'generate_review_plan',
      desc: '生成审查计划',
      instruction: (params) => {
        const changes = params.fetch_changes;
        const analysis = params.analyze_changes;
        
        // 根据复杂度调整审查策略
        const strategy = analysis.complexity === 'complex' 
          ? '需要详细审查，建议多人参与'
          : analysis.complexity === 'medium'
          ? '需要标准审查流程'
          : '快速审查即可';
          
        return `基于以下信息生成审查计划：

代码变更：${changes.totalFiles} 个文件，${changes.totalLines} 行
复杂度：${analysis.complexity}
风险点：${analysis.risks.length} 个
审查策略：${strategy}

重点文件：
${analysis.focusFiles.map(f => `- ${f}`).join('\n')}

请生成审查计划，包含：
- reviewers：审查人员列表（数组）
- estimatedTime：预计审查时间（分钟）
- checkpoints：审查检查点（数组，每项包含 area 和 description）
- priority：优先级

返回 JSON 格式`;
      },
      expected: z.object({
        reviewers: z.array(z.string()),
        estimatedTime: z.number(),
        checkpoints: z.array(z.object({
          area: z.string(),
          description: z.string()
        })),
        priority: z.enum(['high', 'medium', 'low'])
      })
    }
  ]);
```

**指导 AI 输出格式**

在 `instruction` 中明确说明输出格式，提高首次生成成功率：

```typescript
const agent = new CodingAgent('api_design_flow');

agent.setTaskList([
  {
    key: 'design_api',
    desc: '设计 API 接口',
    instruction: (params) => {
      const requirements = params.gather_requirements;
      return `请为以下功能设计 RESTful API：

功能：${requirements.features.map(f => f.name).join(', ')}

设计要求：
1. 遵循 RESTful 规范
2. 使用合适的 HTTP 方法
3. 定义清晰的路径
4. 包含请求参数和响应格式

**重要：必须返回 JSON 格式，结构如下：**
{
  "endpoints": [
    {
      "path": "/api/xxx",
      "method": "GET|POST|PUT|DELETE",
      "description": "接口说明",
      "params": ["参数1", "参数2"],
      "response": "响应格式说明"
    }
  ]
}

请开始设计。`;
    },
    expected: z.object({
      endpoints: z.array(z.object({
        path: z.string(),
        method: z.enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']),
        description: z.string(),
        params: z.array(z.string()),
        response: z.string()
      }))
    })
  }
]);
```

**条件性指令**

根据前置任务的不同结果，给出不同的指令：

```typescript
const agent = new CodingAgent('content_optimization_flow');

agent.setTaskList([
  {
    key: 'check_content',
    desc: '检查内容质量',
    instruction: '分析内容的可读性、SEO 友好度和用户体验',
    expected: z.object({
      readabilityScore: z.number().min(0).max(100),
      seoScore: z.number().min(0).max(100),
      uxScore: z.number().min(0).max(100),
      issues: z.array(z.string())
    })
  },
  {
    key: 'optimize',
    desc: '优化内容',
    instruction: (params) => {
      const check = params.check_content;
      const lowScores = [];
      
      if (check.readabilityScore < 60) lowScores.push('可读性');
      if (check.seoScore < 60) lowScores.push('SEO');
      if (check.uxScore < 60) lowScores.push('用户体验');
      
      if (lowScores.length === 0) {
        return `内容质量良好，无需大幅优化。请提供细节优化建议，返回 JSON：
{
  "optimizationType": "minor",
  "suggestions": ["建议1", "建议2"]
}`;
      }
      
      return `内容存在以下问题需要优化：
- ${lowScores.join('、')} 评分较低
- 具体问题：${check.issues.join('；')}

请提供详细的优化方案，返回 JSON：
{
  "optimizationType": "major",
  "suggestions": ["优化建议1", "优化建议2", ...],
  "rewriteAreas": ["需要重写的部分1", "需要重写的部分2", ...]
}`;
    },
    expected: z.object({
      optimizationType: z.enum(['minor', 'major']),
      suggestions: z.array(z.string()),
      rewriteAreas: z.array(z.string()).optional()
    })
  }
]);
```

**多数据源整合**

从多个前置任务获取数据，整合到指令中：

```typescript
const agent = new CodingAgent('project_planning_flow');

agent.setTaskList([
  {
    key: 'analyze_requirements',
    desc: '分析需求',
    instruction: '分析项目需求',
    expected: z.object({
      features: z.array(z.string()),
      complexity: z.enum(['low', 'medium', 'high'])
    })
  },
  {
    key: 'assess_resources',
    desc: '评估资源',
    instruction: '评估团队资源',
    expected: z.object({
      developers: z.number(),
      designers: z.number(),
      availableHours: z.number()
    })
  },
  {
    key: 'create_plan',
    desc: '创建项目计划',
    instruction: (params) => {
      const req = params.analyze_requirements;
      const res = params.assess_resources;
      
      // 整合多个任务的数据
      const teamSize = res.developers + res.designers;
      const avgHoursPerPerson = res.availableHours / teamSize;
      
      return `基于以下信息创建项目计划：

需求分析：
- 功能数量：${req.features.length}
- 项目复杂度：${req.complexity}
- 功能列表：${req.features.join('、')}

团队资源：
- 开发人员：${res.developers} 人
- 设计师：${res.designers} 人
- 总可用工时：${res.availableHours} 小时
- 人均工时：${avgHoursPerPerson.toFixed(1)} 小时

请制定详细计划，返回 JSON：
{
  "phases": [
    {
      "name": "阶段名称",
      "duration": "天数",
      "tasks": ["任务1", "任务2"],
      "assignees": ["负责人1", "负责人2"]
    }
  ],
  "totalDuration": "总天数",
  "milestones": ["里程碑1", "里程碑2"]
}`;
    },
    expected: z.object({
      phases: z.array(z.object({
        name: z.string(),
        duration: z.number(),
        tasks: z.array(z.string()),
        assignees: z.array(z.string())
      })),
      totalDuration: z.number(),
      milestones: z.array(z.string())
    })
  }
]);
```

**instruction 最佳实践：**

1. **明确输出格式**：在指令中说明期望的 JSON 结构
2. **提供上下文**：充分利用前置任务的数据
3. **结构化信息**：使用清晰的格式（列表、分点）呈现数据
4. **引导思考**：告诉 AI 需要考虑哪些方面
5. **避免歧义**：使用明确的术语，避免模糊描述

**错误示例 vs 正确示例：**

```typescript
// ❌ 错误：指令模糊，AI 不知道输出什么格式
instruction: '分析一下这个项目'

// ✓ 正确：明确指令，清晰的输出要求
instruction: `分析项目的可行性，评估以下方面：
1. 技术难度（返回 low/medium/high）
2. 时间估算（返回小时数）
3. 风险点（返回数组）

返回 JSON 格式：{ "difficulty": "...", "hours": ..., "risks": [...] }`

// ❌ 错误：没有利用前置任务数据
instruction: '生成测试用例'

// ✓ 正确：基于前置任务数据生成动态指令
instruction: (params) => {
  const api = params.design_api;
  return `为以下 ${api.endpoints.length} 个 API 接口生成测试用例：
${api.endpoints.map(e => `- ${e.method} ${e.path}`).join('\n')}

每个接口至少包含：正常流程、异常处理、边界情况`;
}
```

**核心要点：**

1. **instruction 是 AI 的行动指南** - 清晰的指令 = 更准确的输出
2. **动态生成指令** - 利用 `expectedParams` 提供上下文
3. **格式即约束** - 在指令中明确说明 expected 的格式要求
4. **减少验证失败** - 好的 instruction 能显著提高首次生成成功率

### 使用 setTaskList 编排 AI 工作流

`setTaskList` 是定义整个 AI 工作流的核心方法。它接收一个任务配置数组，将复杂的 AI 流程分解为多个有序的任务步骤，每个任务负责一个明确的职责，形成完整的数据处理链条。

**核心作用：**
- **流程编排**：将复杂流程分解为多个可管理的任务
- **顺序执行**：任务按照数组顺序依次执行
- **数据传递**：前一个任务的验证结果自动传递给后续任务
- **质量控制**：每个任务都有独立的验证和审批机制

**基本结构：**

```typescript
import { CodingAgent } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('my_workflow');

agent.setTaskList([
  {
    key: 'task1',              // 任务唯一标识
    desc: '任务描述',           // 任务说明
    instruction: '执行指令',      // AI 的行动指令
    expected: z.object({...}), // 输出验证规则
    needApprove: false,        // 是否需要审批
    template: '...',           // 可选的模板
    action: async (params) => {...} // 可选的自定义逻辑
  },
  // 更多任务...
]);
```

**单任务流程（最简单）：**

```typescript
const agent = new CodingAgent('simple_analyzer');

agent.setDesc('简单分析器')
  .setTaskList([
    {
      key: 'analyze',
      desc: '分析数据',
      instruction: '请分析输入的数据并提取关键信息',
      expected: z.object({
        summary: z.string(),
        keyPoints: z.array(z.string())
      })
    }
  ]);
```

**多任务流程（线性链条）：**

```typescript
const agent = new CodingAgent('content_pipeline');

agent.setDesc('内容生成流水线')
  .setTaskList([
    // 任务 1：收集需求
    {
      key: 'gather_requirements',
      desc: '收集内容需求',
      instruction: '请描述你想要生成的内容',
      expected: z.object({
        topic: z.string(),
        style: z.enum(['formal', 'casual']),
        length: z.number()
      })
    },
    // 任务 2：生成大纲（依赖任务 1）
    {
      key: 'create_outline',
      desc: (params) => `为"${params.gather_requirements.topic}"创建大纲`,
      instruction: (params) => {
        const req = params.gather_requirements;
        return `创建 ${req.style} 风格的文章大纲，目标长度 ${req.length} 字`;
      },
      expected: z.object({
        title: z.string(),
        sections: z.array(z.object({
          heading: z.string(),
          points: z.array(z.string())
        }))
      })
    },
    // 任务 3：生成内容（依赖任务 1 和 2）
    {
      key: 'generate_content',
      desc: '生成完整内容',
      instruction: (params) => {
        const req = params.gather_requirements;
        const outline = params.create_outline;
        return `根据大纲"${outline.title}"生成完整内容，风格：${req.style}`;
      },
      expected: z.object({
        content: z.string(),
        wordCount: z.number()
      })
    },
    // 任务 4：质量检查（依赖所有前置任务）
    {
      key: 'quality_check',
      desc: '内容质量检查',
      instruction: (params) => {
        const req = params.gather_requirements;
        const content = params.generate_content;
        return `检查内容质量：
- 要求长度：${req.length}
- 实际长度：${content.wordCount}
- 是否达标：${content.wordCount >= req.length * 0.9 ? '是' : '否'}

请评估内容质量。`;
      },
      expected: z.object({
        passed: z.boolean(),
        score: z.number(),
        issues: z.array(z.string())
      }),
      needApprove: true  // 质量检查后需要审批
    }
  ]);
```

**分支流程（条件执行）：**

虽然任务是线性执行的，但可以通过条件逻辑实现分支效果：

```typescript
const agent = new CodingAgent('adaptive_workflow');

agent.setTaskList([
  {
    key: 'classify',
    desc: '分类任务',
    instruction: '判断任务类型',
    expected: z.object({
      type: z.enum(['simple', 'complex']),
      confidence: z.number()
    })
  },
  {
    key: 'process',
    desc: '处理任务',
    instruction: (params) => {
      const type = params.classify.type;
      
      // 根据类型给出不同的处理指令
      if (type === 'simple') {
        return '这是简单任务，使用快速处理流程';
      } else {
        return '这是复杂任务，使用详细分析流程';
      }
    },
    action: async (params) => {
      const type = params.classify.type;
      
      // 根据类型执行不同的逻辑
      if (type === 'simple') {
        return await simpleProcess(params);
      } else {
        return await complexProcess(params);
      }
    },
    expected: z.object({
      result: z.string(),
      processingTime: z.number()
    })
  }
]);
```

**并行数据收集（多个独立任务）：**

```typescript
const agent = new CodingAgent('data_aggregator');

agent.setTaskList([
  // 独立任务 1
  {
    key: 'fetch_user_data',
    desc: '获取用户数据',
    instruction: '获取用户的基本信息',
    expected: z.object({
      userId: z.string(),
      name: z.string(),
      email: z.string()
    })
  },
  // 独立任务 2
  {
    key: 'fetch_system_data',
    desc: '获取系统数据',
    instruction: '获取系统的运行状态',
    expected: z.object({
      status: z.string(),
      uptime: z.number(),
      version: z.string()
    })
  },
  // 聚合任务（依赖前面所有任务）
  {
    key: 'generate_report',
    desc: '生成报告',
    instruction: (params) => {
      const user = params.fetch_user_data;
      const system = params.fetch_system_data;
      
      return `生成综合报告：
用户：${user.name} (${user.email})
系统：${system.version}，运行时间 ${system.uptime} 小时

请生成完整报告。`;
    },
    expected: z.object({
      report: z.string(),
      timestamp: z.string()
    })
  }
]);
```

**复杂业务流程示例：**

```typescript
const agent = new CodingAgent('feature_development_flow');

agent.setDesc('功能开发完整流程')
  .setTaskList([
    // 阶段 1：需求分析
    {
      key: 'analyze_requirements',
      desc: '分析功能需求',
      instruction: '详细分析要开发的功能',
      expected: z.object({
        feature: z.string(),
        userStories: z.array(z.string()),
        acceptance: z.array(z.string())
      })
    },
    // 阶段 2：技术设计
    {
      key: 'design_architecture',
      desc: '设计技术架构',
      instruction: (params) => {
        const req = params.analyze_requirements;
        return `为功能"${req.feature}"设计技术架构，需要实现 ${req.userStories.length} 个用户故事`;
      },
      expected: z.object({
        components: z.array(z.string()),
        apis: z.array(z.string()),
        database: z.string()
      }),
      needApprove: true  // 架构设计需要审批
    },
    // 阶段 3：生成代码框架
    {
      key: 'generate_scaffold',
      desc: '生成代码框架',
      instruction: (params) => {
        const arch = params.design_architecture;
        return `生成代码框架，包含 ${arch.components.length} 个组件`;
      },
      expected: z.object({
        files: z.array(z.object({
          path: z.string(),
          type: z.string()
        })),
        dependencies: z.array(z.string())
      })
    },
    // 阶段 4：生成测试用例
    {
      key: 'generate_tests',
      desc: '生成测试用例',
      instruction: (params) => {
        const req = params.analyze_requirements;
        return `为每个验收标准生成测试用例：\n${req.acceptance.join('\n')}`;
      },
      expected: z.object({
        testCases: z.array(z.object({
          name: z.string(),
          scenario: z.string(),
          expected: z.string()
        }))
      })
    },
    // 阶段 5：生成文档
    {
      key: 'generate_documentation',
      desc: '生成开发文档',
      instruction: (params) => {
        const req = params.analyze_requirements;
        const arch = params.design_architecture;
        const scaffold = params.generate_scaffold;
        const tests = params.generate_tests;
        
        return `生成完整的开发文档：
- 功能：${req.feature}
- 组件：${arch.components.length} 个
- 文件：${scaffold.files.length} 个
- 测试：${tests.testCases.length} 个

请生成包含所有细节的开发文档。`;
      },
      expected: z.object({
        readme: z.string(),
        apiDoc: z.string(),
        devGuide: z.string()
      })
    }
  ]);
```

**setTaskList 的设计原则：**

1. **单一职责**：每个任务只做一件事，职责清晰
2. **顺序合理**：任务顺序符合业务逻辑，依赖关系明确
3. **数据完整**：确保每个任务的 `expected` 包含后续任务需要的所有数据
4. **可测试**：每个任务都可以独立测试
5. **可维护**：任务数量适中，不要过度拆分或合并

**常见模式：**

| 模式 | 任务数量 | 特点 | 适用场景 |
|------|---------|------|---------|
| 单任务 | 1 | 简单直接 | 独立分析、单一转换 |
| 线性流水线 | 2-5 | 顺序依赖 | 内容生成、数据处理 |
| 收集-处理-输出 | 3 | 经典三段式 | 大部分业务场景 |
| 分析-设计-实施-验证 | 4+ | 完整生命周期 | 复杂项目流程 |

**核心要点：**

1. **任务顺序很重要** - 后面的任务可以访问所有前面任务的验证结果
2. **合理拆分任务** - 既不要太细碎，也不要太臃肿
3. **每个任务都应该有 expected** - 确保数据质量传递
4. **善用函数式配置** - 让任务配置动态化
5. **考虑审批节点** - 在关键决策点设置 `needApprove`

### 使用 nextTask 实现多流程控制

`nextTask` 允许你精确控制任务的执行流程，实现条件分支、动态跳转和提前结束。未配置时自动按照数组顺序执行（向后兼容）。

**核心作用：**
- **条件分支**：根据任务结果决定执行哪个分支
- **动态跳转**：跳过某些任务或跳转到指定任务
- **提前结束**：返回 `null` 直接结束整个流程
- **向后兼容**：不配置时保持默认的顺序执行

**基础用法：静态跳转**

```typescript
const agent = new CodingAgent('workflow_with_jump');

agent.setTaskList([
  {
    key: 'check_user',
    desc: '检查用户',
    expected: z.object({ isPremium: z.boolean() }),
    nextTask: 'final'  // 🎯 跳过中间任务，直接到 final
  },
  {
    key: 'middle_task',
    desc: '中间任务'
    // 这个任务会被跳过
  },
  {
    key: 'final',
    desc: '最终任务'
  }
]);
```

**高级用法：条件分支**

根据任务结果动态决定下一个任务：

```typescript
const agent = new CodingAgent('conditional_workflow');

agent.setTaskList([
  {
    key: 'classify',
    desc: '分类任务',
    instruction: '判断任务类型',
    expected: z.object({
      type: z.enum(['simple', 'complex']),
      confidence: z.number()
    }),
    // 🎯 根据分类结果选择不同的处理路径
    nextTask: (params) => {
      if (params.classify.type === 'simple') {
        return 'simple_process';
      } else {
        return 'complex_process';
      }
    }
  },
  {
    key: 'simple_process',
    desc: '简单处理',
    instruction: '使用简单流程处理',
    nextTask: 'final'  // 处理完跳到最终任务
  },
  {
    key: 'complex_process',
    desc: '复杂处理',
    instruction: '使用复杂流程处理'
    // 不配置 nextTask，默认顺序执行到下一个任务
  },
  {
    key: 'final',
    desc: '最终汇总',
    instruction: (params) => {
      // 可以访问执行过的任务结果
      const type = params.classify.type;
      const result = params[type === 'simple' ? 'simple_process' : 'complex_process'];
      return `汇总 ${type} 类型的处理结果`;
    }
  }
]);
```

**提前结束流程**

返回 `null` 可以直接结束整个流程：

```typescript
const agent = new CodingAgent('early_termination');

agent.setTaskList([
  {
    key: 'validate',
    desc: '验证输入',
    expected: z.object({ valid: z.boolean() }),
    nextTask: (params) => {
      // 如果验证失败，直接结束流程
      if (!params.validate.valid) {
        return null;  // 🎯 结束流程
      }
      return 'process';  // 继续执行
    }
  },
  {
    key: 'process',
    desc: '处理数据',
    // 只有验证通过才会执行到这里
  }
]);
```

**复杂分支示例：多路径工作流**

```typescript
const agent = new CodingAgent('multi_branch_workflow');

agent.setTaskList([
  {
    key: 'analyze_requirement',
    desc: '分析需求',
    expected: z.object({
      category: z.enum(['bug_fix', 'feature', 'refactor']),
      priority: z.enum(['high', 'medium', 'low'])
    }),
    nextTask: (params) => {
      const { category, priority } = params.analyze_requirement;
      
      // 高优先级bug直接修复
      if (category === 'bug_fix' && priority === 'high') {
        return 'emergency_fix';
      }
      
      // 新功能需要设计
      if (category === 'feature') {
        return 'design_feature';
      }
      
      // 重构需要评估
      if (category === 'refactor') {
        return 'assess_impact';
      }
      
      // 其他情况走标准流程
      return 'standard_process';
    }
  },
  {
    key: 'emergency_fix',
    desc: '紧急修复',
    nextTask: 'deploy'
  },
  {
    key: 'design_feature',
    desc: '设计新功能',
    nextTask: 'implement'
  },
  {
    key: 'assess_impact',
    desc: '评估重构影响',
    nextTask: (params) => {
      const impact = params.assess_impact?.impact;
      return impact === 'high' ? 'review' : 'implement';
    }
  },
  {
    key: 'standard_process',
    desc: '标准处理流程'
    // 默认顺序执行
  },
  {
    key: 'implement',
    desc: '实施变更'
  },
  {
    key: 'review',
    desc: '代码审查',
    needApprove: true
  },
  {
    key: 'deploy',
    desc: '部署上线'
  }
]);
```

**nextTask 的特性：**

1. **支持三种形式**：
   - 字符串：静态跳转到指定任务
   - 函数：动态决定下一个任务
   - null：提前结束流程

2. **函数参数**：
   - 接收 `expectedParams`：所有已完成任务的验证结果
   - 可以访问任何前置任务的数据

3. **向后兼容**：
   - 不配置 `nextTask` 时，自动按数组顺序执行
   - 现有代码无需修改

4. **错误处理**：
   - 如果 `nextTask` 指向不存在的任务，返回 `null`
   - 流程会优雅终止

**最佳实践：**

```typescript
// ✅ 好的做法：清晰的条件逻辑
nextTask: (params) => {
  const result = params.previous_task;
  
  if (result.needsReview) return 'review';
  if (result.isComplete) return 'finalize';
  return 'continue_processing';
}

// ✅ 好的做法：有默认分支
nextTask: (params) => {
  switch (params.classify.type) {
    case 'A': return 'process_a';
    case 'B': return 'process_b';
    default: return 'process_default';  // 总是有默认
  }
}

// ❌ 避免：过于复杂的嵌套逻辑
nextTask: (params) => {
  if (params.a.x) {
    if (params.b.y) {
      if (params.c.z) {
        // 太复杂了！
      }
    }
  }
  // 建议：拆分成多个任务，每个任务有简单的 nextTask
}
```

**核心要点：**

1. **nextTask 优先级最高** - 配置了 nextTask 就会忽略默认顺序
2. **支持动态决策** - 通过函数形式实现复杂的流程控制
3. **向后兼容** - 不配置时保持原有的线性执行
4. **灵活控制流程** - 跳过、分支、循环、提前结束都可以实现

### 使用 subTaskList 实现任务组嵌套

`subTaskList` 允许你将复杂任务分解为多个子任务，形成树状的任务结构，支持最大 5 层嵌套。

**核心作用：**
- **任务分组**：将相关任务组织在一起
- **层级结构**：清晰表达任务的从属关系
- **自动执行**：子任务按顺序自动执行
- **参数收集**：父任务可以收集全局参数供子任务使用
- **失败传播**：子任务失败会导致父任务失败

**执行顺序（重要）：**

父任务本身也是可执行的任务：
1. 先执行父任务（可以有 instruction、expected、action）
2. 父任务完成后，自动执行第一个子任务
3. 所有子任务按顺序执行完毕
4. 执行父任务的 nextTask（如果有）

```
执行流程：
parent (执行并收集参数)
  → child1 (使用 parent 的参数)
  → child2 (使用 parent 的参数)
  → (所有子任务完成)
→ parent.nextTask
```

**基础用法：简单分组**

```typescript
const agent = new CodingAgent('scaffold_generator');

agent.setTaskList([
  {
    key: 'setup_project',
    desc: '设置项目',
    // 父任务没有自己的逻辑，纯粹作为分组
    subTaskList: [
      {
        key: 'create_structure',
        desc: '创建目录结构',
        instruction: '创建 src、public 等目录',
        expected: z.object({ created: z.boolean() })
      },
      {
        key: 'init_git',
        desc: '初始化 Git',
        instruction: '执行 git init',
        expected: z.object({ initialized: z.boolean() })
      }
    ],
    nextTask: 'install_deps'
  },
  {
    key: 'install_deps',
    desc: '安装依赖'
  }
]);

// 执行顺序：
// setup_project → create_structure → init_git → install_deps
```

**高级用法：父任务收集参数**

父任务可以先收集全局参数，子任务使用这些参数执行具体步骤：

```typescript
const agent = new CodingAgent('project_creator');

agent.setTaskList([
  {
    key: 'setup_react_project',
    desc: '设置 React 项目',
    // 🎯 父任务先收集配置
    instruction: '询问用户项目配置：项目名称、端口号、是否使用 TypeScript',
    expected: z.object({
      projectName: z.string(),
      port: z.number(),
      useTypeScript: z.boolean()
    }),
    // 🎯 子任务使用父任务收集的参数
    subTaskList: [
      {
        key: 'create_structure',
        desc: '创建项目结构',
        instruction: (params) => {
          const config = params.setup_react_project;
          return `创建项目 "${config.projectName}" 的目录结构，` +
                 `${config.useTypeScript ? '使用 TypeScript' : '使用 JavaScript'}`;
        },
        expected: z.object({ created: z.boolean() })
      },
      {
        key: 'config_webpack',
        desc: '配置 Webpack',
        instruction: (params) => {
          const config = params.setup_react_project;
          return `配置 Webpack，开发服务器端口：${config.port}`;
        },
        expected: z.object({ configured: z.boolean() })
      },
      {
        key: 'create_entry',
        desc: '创建入口文件',
        instruction: (params) => {
          const config = params.setup_react_project;
          const ext = config.useTypeScript ? 'tsx' : 'jsx';
          return `创建 src/index.${ext} 入口文件`;
        },
        expected: z.object({ created: z.boolean() })
      }
    ],
    nextTask: 'install_deps'
  },
  {
    key: 'install_deps',
    desc: '安装依赖',
    instruction: (params) => {
      const deps = params.setup_react_project.useTypeScript 
        ? 'react react-dom typescript @types/react @types/react-dom'
        : 'react react-dom';
      return `安装依赖：${deps}`;
    }
  }
]);

// 执行顺序：
// 1. setup_react_project (收集：projectName="my-app", port=3000, useTypeScript=true)
// 2. create_structure (使用 parent 参数)
// 3. config_webpack (使用 parent 参数)
// 4. create_entry (使用 parent 参数)
// 5. install_deps (使用 parent 参数)
```

**多层嵌套（最大 5 层）**

```typescript
agent.setTaskList([
  {
    key: 'create_react_app',
    desc: '创建 React 应用',
    subTaskList: [
      {
        key: 'basic_setup',
        desc: '基础设置',
        subTaskList: [
          { key: 'create_dirs', desc: '创建目录' },
          { key: 'init_package', desc: '初始化 package.json' }
        ]
      },
      {
        key: 'advanced_config',
        desc: '高级配置',
        subTaskList: [
          {
            key: 'webpack_config',
            desc: '配置 Webpack',
            subTaskList: [
              { key: 'webpack_entry', desc: '配置入口' },
              { key: 'webpack_output', desc: '配置输出' }
            ]
          },
          { key: 'eslint_config', desc: '配置 ESLint' }
        ]
      }
    ]
  }
]);

// 执行顺序（深度优先）：
// create_react_app → basic_setup → create_dirs → init_package 
// → advanced_config → webpack_config → webpack_entry → webpack_output
// → eslint_config
```

**与 nextTask 配合使用**

```typescript
agent.setTaskList([
  {
    key: 'select_framework',
    desc: '选择框架',
    expected: z.object({ framework: z.enum(['react', 'vue']) }),
    nextTask: (params) => `create_${params.select_framework.framework}`
  },
  {
    key: 'create_react',
    desc: '创建 React 项目',
    subTaskList: [
      { 
        key: 'react_step1', 
        desc: '步骤 1',
        expected: z.object({ done: z.boolean() })
      },
      { 
        key: 'react_step2', 
        desc: '步骤 2', 
        nextTask: 'final'  // 子任务可以跳到根任务
      },
      { 
        key: 'react_step3', 
        desc: '步骤 3'  // 会被跳过
      }
    ]
  },
  {
    key: 'final',
    desc: '最终任务'
  }
]);
```

**参数传递（扁平存储）**

子任务可以访问所有已完成任务的结果（扁平存储）：

```typescript
agent.setTaskList([
  {
    key: 'parent',
    desc: '父任务',
    subTaskList: [
      {
        key: 'child1',
        desc: '子任务 1',
        expected: z.object({ value: z.number() })
      },
      {
        key: 'child2',
        desc: '子任务 2',
        instruction: (params) => {
          // 可以直接访问 child1 的结果
          const value = params.child1.value;
          return `使用 child1 的值：${value}`;
        }
      }
    ]
  }
]);
```

**nextTask 作用域规则**

为了保持流程清晰，nextTask 有作用域限制：

- ✅ **允许**：跳到同层的兄弟任务
- ✅ **允许**：跳到根任务
- ❌ **禁止**：跨越不同父任务的子任务

```typescript
// ✅ 允许的跳转
{
  key: 'parent',
  subTaskList: [
    { key: 'child1', nextTask: 'child3' },  // ✅ 跳到兄弟
    { key: 'child2' },
    { key: 'child3', nextTask: 'root_task' }  // ✅ 跳到根任务
  ]
}

// ❌ 禁止的跳转
{
  key: 'parent1',
  subTaskList: [
    { key: 'child1', nextTask: 'child_of_parent2' }  // ❌ 跨父任务
  ]
},
{
  key: 'parent2',
  subTaskList: [
    { key: 'child_of_parent2' }
  ]
}
```

**失败传播机制**

子任务失败会自动导致所有祖先任务失败：

```typescript
// 任务结构：
// create_app
//   ├─ setup
//   │   ├─ step1
//   │   └─ step2  ← 失败
//   └─ config

// 如果 step2 失败：
// step2 (FAILED)
//   → setup (FAILED)
//     → create_app (FAILED)
```

**使用场景示例：脚手架生成器**

```typescript
const agent = new CodingAgent('project_scaffold');

agent.setTaskList([
  {
    key: 'select_type',
    desc: '选择项目类型',
    expected: z.object({ 
      type: z.enum(['web', 'mobile', 'api']) 
    }),
    nextTask: (params) => `create_${params.select_type.type}_project`
  },
  
  // Web 项目脚手架
  {
    key: 'create_web_project',
    desc: '创建 Web 项目',
    subTaskList: [
      {
        key: 'web_frontend',
        desc: '前端设置',
        subTaskList: [
          { key: 'create_react_app', desc: '创建 React 应用' },
          { key: 'setup_routing', desc: '设置路由' },
          { key: 'add_ui_library', desc: '添加 UI 库' }
        ]
      },
      {
        key: 'web_backend',
        desc: '后端设置',
        subTaskList: [
          { key: 'create_express', desc: '创建 Express 服务' },
          { key: 'setup_database', desc: '设置数据库' },
          { key: 'add_auth', desc: '添加认证' }
        ]
      }
    ],
    nextTask: 'finalize'
  },
  
  // API 项目脚手架
  {
    key: 'create_api_project',
    desc: '创建 API 项目',
    subTaskList: [
      { key: 'create_fastify', desc: '创建 Fastify 应用' },
      { key: 'setup_swagger', desc: '设置 Swagger 文档' }
    ],
    nextTask: 'finalize'
  },
  
  {
    key: 'finalize',
    desc: '最终设置',
    subTaskList: [
      { key: 'install_deps', desc: '安装依赖' },
      { key: 'run_tests', desc: '运行测试' },
      { key: 'generate_readme', desc: '生成 README' }
    ]
  }
]);
```

**限制和注意事项**

1. **最大嵌套深度**：5 层（level 0-4）
2. **全局唯一 key**：所有任务的 key 必须全局唯一，包括子任务
3. **作用域限制**：nextTask 只能跳到同层或根任务
4. **失败传播**：子任务失败会导致父任务失败

**核心要点：**

1. **subTaskList 是树状结构** - 天然表达任务的层级关系
2. **自动顺序执行** - 子任务按数组顺序依次执行，深度优先
3. **失败向上传播** - 保证数据完整性和流程可靠性
4. **可与 nextTask 组合** - 实现复杂的流程控制

### nextTask vs subTaskList：如何选择？

两个功能看起来都在控制"下一步执行什么"，但解决的问题不同：

| 对比维度 | nextTask | subTaskList |
|---------|----------|-------------|
| **本质** | 横向流程控制（跳转） | 纵向结构组织（分解） |
| **解决的问题** | 条件分支、跳过任务 | 任务分组、逻辑分解 |
| **执行方式** | 跳转到指定任务 | 顺序执行所有子任务 |
| **是否可选** | 某些任务可能不执行 | 所有子任务都会执行 |
| **典型场景** | if-else 分支 | 脚手架生成 |

**使用 nextTask 的场景：**

✅ 需要**条件分支**（根据结果选择不同路径）
```typescript
{
  key: 'check_type',
  nextTask: (params) => params.check_type.type === 'A' ? 'process_a' : 'process_b'
}
```

✅ 需要**跳过某些任务**
```typescript
{
  key: 'validate',
  nextTask: (params) => params.validate.ok ? 'deploy' : 'fix'  // 跳过中间步骤
}
```

✅ 需要**提前结束流程**
```typescript
{
  key: 'check',
  nextTask: (params) => params.check.valid ? 'continue' : null  // 失败直接结束
}
```

**使用 subTaskList 的场景：**

✅ 需要**逻辑分组**（把相关步骤组织在一起）
```typescript
{
  key: 'setup_frontend',  // 前端相关的步骤放在一起
  subTaskList: [
    { key: 'install_react' },
    { key: 'config_webpack' },
    { key: 'setup_routing' }
  ]
}
```

✅ 需要**收集参数并分发**（父任务收集，子任务使用）
```typescript
{
  key: 'setup_project',
  instruction: '询问项目配置',  // 父任务收集
  expected: z.object({ projectName: z.string() }),
  subTaskList: [
    {
      key: 'create_dirs',
      instruction: (params) => `为 ${params.setup_project.projectName} 创建目录`  // 子任务使用
    }
  ]
}
```

✅ 需要**表达从属关系**（这些任务都属于某个大任务）
```typescript
{
  key: 'deploy_production',  // 生产部署包含多个步骤
  subTaskList: [
    { key: 'run_tests' },
    { key: 'build_assets' },
    { key: 'upload_cdn' }
  ]
}
```

**组合使用（最强大）：**

```typescript
agent.setTaskList([
  {
    key: 'select_framework',
    expected: z.object({ framework: z.enum(['react', 'vue']) }),
    // 🎯 nextTask 实现分支
    nextTask: (params) => `create_${params.select_framework.framework}_app`
  },
  
  // React 分支
  {
    key: 'create_react_app',
    instruction: '询问 React 项目配置',
    expected: z.object({ projectName: z.string() }),
    // 🎯 subTaskList 实现分解
    subTaskList: [
      { key: 'react_structure', desc: '创建结构' },
      { key: 'react_webpack', desc: '配置 Webpack' }
    ],
    nextTask: 'finalize'
  },
  
  // Vue 分支
  {
    key: 'create_vue_app',
    instruction: '询问 Vue 项目配置',
    expected: z.object({ projectName: z.string() }),
    subTaskList: [
      { key: 'vue_structure', desc: '创建结构' },
      { key: 'vue_vite', desc: '配置 Vite' }
    ],
    nextTask: 'finalize'
  },
  
  { key: 'finalize', desc: '最终设置' }
]);
```

**决策指南：**

问自己这些问题：
- ❓ 这些任务是**一定都要执行**的吗？ → 是 = subTaskList
- ❓ 需要根据**条件选择路径**吗？ → 是 = nextTask
- ❓ 这些任务逻辑上**属于同一个大任务**吗？ → 是 = subTaskList
- ❓ 需要**跳过或提前结束**吗？ → 是 = nextTask

**核心区别：**
- `subTaskList` = "这个任务**包含**哪些步骤"（分解）
- `nextTask` = "这个任务完成后**去哪里**"（跳转）

### 使用 template 提供 Few-Shot 示例

`template` 就是给 AI 的 **Few-Shot 示例**，通过具体的代码或内容示例，让 AI 直观理解要输出什么样的格式。

**核心作用：Few-Shot 学习**
- 给 AI 看一个具体的输出示例
- AI 根据示例理解期望的格式和风格
- 比纯文字描述更直观、更准确

**示例：**

```typescript
const agent = new CodingAgent('component_generator');

agent.setDesc('React 组件生成器')
  .setTaskList([
    {
      key: 'generate_component',
      desc: '生成 React 组件',
      instruction: '生成一个 Button 组件',
      // template 就是 Few-Shot 示例 - 给 AI 看一个代码模板
      template: `import React from 'react';

interface ButtonProps {
  label: string;
  onClick: () => void;
}

export const Button: React.FC<ButtonProps> = ({ label, onClick }) => {
  return (
    <button onClick={onClick}>
      {label}
    </button>
  );
};`,
      expected: z.object({
        code: z.string()
      })
    }
  ]);
```

**核心要点：**

- **template 是 Few-Shot 示例** - 让 AI 通过示例学习输出格式
- **支持动态生成** - 可以用函数根据前置任务数据生成 template
- **配合 expected 使用** - template 引导格式，expected 验证结果

### 使用 Task Memory 持久化重要任务

Task Memory 允许将重要任务的执行过程和结果持久化为 Markdown 文件，供后续任务召回使用。

**适用场景：**
- 多步骤分析流程，需要保存中间结果
- 记录关键决策过程，便于追溯和审计
- 为 AI 提供历史上下文，增强决策质量

**基础用法：**

```typescript
import { CodingAgent } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('analysis_workflow');

agent.setTaskList([
  {
    key: 'important_analysis',
    desc: '执行重要的数据分析',
    instruction: '分析用户行为数据',
    expected: z.object({
      totalUsers: z.number(),
      activeRate: z.number()
    }),
    saveMemory: 'file'  // 👈 保存记忆到文件
  },
  {
    key: 'generate_report',
    desc: '生成分析报告',
    useMemory: ['important_analysis'],  // 👈 召回之前的分析结果
    instruction: (params) => {
      const analysis = params._memory.important_analysis;
      return `基于分析结果（活跃率：${analysis.result.activeRate}%），生成报告`;
    }
  }
]);
```

**动态召回：**

根据前置任务的结果动态决定召回哪些 memory：

```typescript
agent.setTaskList([
  {
    key: 'analyze_complexity',
    desc: '分析任务复杂度',
    expected: z.object({
      complexity: z.enum(['simple', 'complex']),
      needsContext: z.boolean()
    }),
    saveMemory: 'file'
  },
  {
    key: 'execute_task',
    desc: '执行任务',
    // 动态召回：复杂任务需要历史上下文
    useMemory: (params) => {
      if (params.analyze_complexity.needsContext) {
        return ['analyze_complexity'];
      }
      return [];
    },
    instruction: (params) => {
      const hasMemory = params._memory?.analyze_complexity;
      return hasMemory 
        ? `基于历史分析结果执行任务` 
        : `直接执行任务`;
    }
  }
]);
```

**核心特性：**
- `saveMemory` 支持简单字符串（如 `'file'`）和对象配置（如 `{ type: 'rag', endpoint: '...' }`）
- 预留扩展性：`'file'` | `'database'` | `'rag'`（目前仅实现 file）
- Memory 文件存储在 `.coding-agent/memories/{taskKey}_{timestamp}.md`
- Memory 自动注入到 `params._memory` 和 prompt 中
- 每次执行有独立的 runId，确保会话隔离
- Memory 不存在时优雅降级，不影响任务执行

**扩展示例（未来）：**

```typescript
// 简单方式
saveMemory: 'file'

// 复杂配置
saveMemory: { 
  type: 'rag', 
  endpoint: 'https://rag.example.com',
  collection: 'task-memories'
}
```

## 调试日志系统

### 为什么需要本地日志？

MCP 服务运行在 STDIO 模式下，**无法通过 `console.log` 查看输出**。所有的标准输出（stdout）都被 MCP 协议占用，用于客户端和服务端的通信。这导致：

- ❌ `console.log()` 不会显示在终端
- ❌ 无法看到程序运行过程
- ❌ 难以排查问题和调试

因此，CodingAgent SDK 提供了**文件日志系统**，将日志写入本地文件（`.coding-agent/logs/{toolName}_{processId}.log`），这是调试 MCP 工具的唯一有效方式。

### 日志系统设计

CodingAgent SDK 提供完整的文件日志系统，用于调试和问题排查。日志系统包含两个日志来源：
- **[SDK]** - SDK 框架内部日志（自动记录）
- **[TOOL]** - MCP 工具业务日志（开发者主动记录）

**日志文件命名规则：**
- 有 `processId` 时：`.coding-agent/logs/{toolName}_{processId}.log`
- 没有 `processId` 时：`.coding-agent/logs/debug.log`

### 开启日志

**开发者场景（调试 MCP 工具）：**

```typescript
// 在代码中开启 verbose
const agent = new CodingAgent('my_mcp', { verbose: true });
```

**用户场景（问题排查）：**

当最终用户遇到问题时，引导他们修改 MCP 配置文件（如 `.cursor/mcp.json`），添加 `--verbose` 参数：

```json
{
  "mcpServers": {
    "your-mcp-server": {
      "command": "npx",
      "args": ["-y", "your-package", "--verbose"]
    }
  }
}
```

重新加载 MCP 后，日志会自动记录到 `.coding-agent/logs/{toolName}_{processId}.log`。

**检测优先级：**
1. 构造函数 `verbose: true`（开发者显式配置）
2. 命令行参数 `--verbose` 或 `-v`（用户添加）
3. 环境变量 `CODING_AGENT_VERBOSE=true`（备选）

### 记录工具业务日志

MCP 开发者可以获取 Logger 实例，在 action 中记录自己的业务日志：

```typescript
const agent = new CodingAgent('my_mcp', { verbose: true });
const logger = agent.getLogger();  // 获取 Logger 实例

agent.setTaskList([
  {
    key: 'npm_link',
    desc: '执行 npm link',
    action: async (params) => {
      // 记录业务日志（自动添加 [TOOL] 标签）
      await logger.log('开始执行 npm link');
      
      const result = await runNpmLink();
      
      if (result.success) {
        await logger.log(`npm link 执行成功: ${result.packageName}`);
      } else {
        await logger.log(`npm link 执行失败: ${result.error}`);
      }
      
      return result;
    }
  }
]);
```

### 日志格式

日志文件（`.coding-agent/logs/{toolName}_{processId}.log`）使用标签自动区分日志来源：

```
[2025-10-10T11:15:38.239Z] [SDK] Generated new runId: 1760094919115
[2025-10-10T11:15:38.240Z] [SDK] Executing action: execute_task
[2025-10-10T11:15:40.123Z] [TOOL] 开始执行 npm link
[2025-10-10T11:15:41.456Z] [TOOL] npm link 执行成功: @my/package
[2025-10-10T11:15:41.457Z] [SDK] Writing memory for task npm_link
[2025-10-10T11:15:41.458Z] [SDK] Memory file written: .../npm_link_1760094919115.md
```

**标签说明：**
- `[SDK]` - SDK 框架自动记录的日志（runId、action、memory、状态等）
- `[TOOL]` - MCP 开发者主动记录的业务日志（命令执行、错误处理等）

### 查看和分析日志

```bash
# 查看完整日志（需要替换 {toolName} 和 {processId} 为实际值）
cat .coding-agent/logs/{toolName}_{processId}.log

# 实时监控（开发调试时）
tail -f .coding-agent/logs/{toolName}_{processId}.log

# 只看 SDK 日志
grep "\[SDK\]" .coding-agent/logs/{toolName}_{processId}.log

# 只看业务日志
grep "\[TOOL\]" .coding-agent/logs/{toolName}_{processId}.log

# 查找错误
grep -i "error\|failed" .coding-agent/logs/{toolName}_{processId}.log

# 或者查看最新日志（最新的一条）
ls -t .coding-agent/logs/*.log | head -1 | xargs tail -f
```

### 日志内容

**SDK 自动记录：**
- RunId 生成和管理
- Action 执行（execute_task、validate_submit_result、get_status）
- Memory 读写（文件路径、读写状态、加载结果）
- 任务状态转换（pending → running → completed）
- 错误信息和堆栈

**开发者可记录：**
- 业务逻辑执行过程
- 外部命令调用（npm、git 等）
- API 请求和响应
- 文件操作
- 自定义错误和调试信息

## 任务快照与恢复

### 为什么需要任务快照？

在复杂的 AI 工作流中，任务执行可能会因为各种原因中断：
- 网络问题导致连接断开
- 系统资源不足导致进程被杀死
- 用户主动停止执行
- 程序异常崩溃
- 长时间运行的任务被超时
- 服务重启或部署更新

**任务快照的核心价值：**
- 🎯 **断点续传**：在任务中断后从最近完成的检查点恢复，避免重新开始整个流程
- 💾 **状态保存**：自动保存已验证的任务结果，无需担心数据丢失
- 🔄 **无缝恢复**：恢复后可以继续执行剩余任务，工作流状态保持一致
- ⚡ **提升效率**：已完成的复杂任务结果会被保留，节省重新执行的时间
- 🛡️ **可靠性**：应对不可预期的中断，保证长时间运行的工作流能够完成

任务快照功能在每次任务验证通过后自动保存，包含所有已完成任务的验证结果和 action 结果，确保恢复时能完整地继续执行。

### 快照的自动保存机制

SDK 会在以下时机自动保存快照：
- ✅ 任务完成并验证通过后（`submit_and_next` 成功时自动保存）
- ✅ 无论是否需要审批，只要验证通过就会保存快照
- ✅ 默认所有任务都启用快照（可通过 `enableSnapshot: false` 禁用）

**快照保存条件：**
- 任务有 `expected` 且验证通过
- 任务配置了 `action` 且执行成功
- 工作流有有效的 `processId`（进程 ID）

**快照包含的完整信息：**
- 所有任务的状态（pending/running/completed/failed）
- 所有已完成任务的 `expected` 验证结果
- 所有已完成任务的 `action` 执行结果  
- 当前执行到的任务位置（下一个要执行的任务）
- 执行会话 ID（runId）
- 工具名称（toolName）
- 进程 ID（processId）

**自动清理机制：**
- 进行中的快照（`_inprogress`）：永久保留，直到工作流完成或手动删除
- 已完成的快照：自动保留最近 3 个，超过 30 分钟的会自动清理


### 如何从快照恢复任务

当任务中断后，可以通过 `RESUME_FROM_SNAPSHOT` action 恢复执行：

```typescript
// 恢复执行
const result = await agent.execute({
  action: ACTION_TYPE.RESUME_FROM_SNAPSHOT,
  processId: 'your_process_id'  // 可选：指定具体的工作流进程 ID
});

// 返回结果
{
  "success": true,
  "currentTask": "next_task_key",  // 下一个要执行的任务
  "error": null,
  "status": {
    // 恢复的任务状态，包括所有已完成任务的结果
  }
}
```

**恢复方式：**
1. **指定文件路径**：明确指定要恢复的工作流文件

**重要提示：**
- 优先使用 `_inprogress` 快照（进行中的工作流）

### 获取快照文件路径

每次任务完成后，SDK 会在 `submit_and_next` 的返回值中包含快照文件路径：

```typescript
// 执行任务并提交结果
const result = await agent.execute({
  action: ACTION_TYPE.SUBMIT_AND_NEXT,
  task: 'task_key',
  result: JSON.stringify({ data: 'result' })
});

// 返回结果包含快照文件路径
{
  "success": true,
  "currentTask": "task_key",
  "validation": { ... },
  "nextTask": { ... },
  "needsApproval": false,
  "snapshotFilePath": "/path/to/.coding-agent/snapshots/toolName_1234567890_inprogress.json"  // 快照文件路径
}
```

**字段说明：**
- `snapshotFilePath`: 快照文件的完整路径，用于记录任务状态，以便在中断后恢复
- 路径格式：`.coding-agent/snapshots/{toolName}_{processId}_inprogress.json`
- 工作流完成后，文件名会自动移除 `_inprogress` 后缀

**使用场景：**
- 记录快照位置，方便后续恢复
- 手动查看快照内容
- 备份快照文件
- **关键用途**：任务中断恢复时使用此路径查找快照

### 快照文件的存储位置和命名

快照文件存储在项目根目录的 `.coding-agent/snapshots/` 目录下：

```
.coding-agent/
├── snapshots/
│   ├── toolName_1234567890_inprogress.json  # 进行中的工作流
│   ├── toolName_1234567891_inprogress.json  # 另一个进行中的工作流
│   ├── toolName_1234567888.json             # 已完成的工作流
│   └── toolName_1234567887.json
├── memories/                                # 任务记忆文件
│   └── taskKey_1234567890.md
└── logs/                                    # 调试日志目录
    ├── toolName_1234567890.log             # 工具日志（包含 processId）
    ├── toolName_1234567891.log
    └── debug.log                            # 降级日志（无 processId）
```

### 快照文件命名规则

**进行中的工作流**：
- 文件名：`{toolName}_{processId}_inprogress.json`
- 工作流期间持续更新此文件

**已完成的工作流**：
- 文件名：`{toolName}_{processId}.json`
- 工作流完成时自动归档（移除 `_inprogress` 后缀）

**参数说明**：
- `toolName`: 工具名称（从 `CodingAgent` 构造函数的 `name` 参数获取）
- `processId`: 工作流进程 ID（工作流开始时生成的时间戳）

### 快照清理机制

SDK 自动管理快照文件：

**进行中的快照（`_inprogress`）**：
- 永久保留，不会被自动清理
- 即使中断，也可以通过快照恢复工作流

**已完成的快照**：
- 保留最近 3 个快照（即使超过 30 分钟也会保留）
- 删除超过 30 分钟的旧快照
- 按工具名称分组清理（只清理同一工具的快照）

**清理时机**：
- 每次保存快照时自动触发清理
- 工作流完成归档快照后也会触发清理

### 快照恢复的完整示例

快照功能主要用于任务中断后的恢复。当工作流因为网络问题、系统崩溃或用户操作而中断时，可以通过快照恢复执行状态，从最近的检查点继续执行，避免重新开始整个流程。

```typescript
import { CodingAgent, ACTION_TYPE } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('resumable_workflow');

agent.setTaskList([
  {
    key: 'collect_data',
    desc: '收集数据',
    instruction: '收集用户数据',
    action: async () => {
      // 模拟可能失败的操作
      const data = await fetchUserData();
      return { users: data };
    },
    expected: z.object({
      users: z.array(z.object({
        id: z.string(),
        name: z.string()
      }))
    })
  },
  {
    key: 'process_data',
    desc: '处理数据',
    instruction: '处理收集的数据',
    expected: z.object({
      processed: z.number(),
      summary: z.string()
    })
  },
  {
    key: 'generate_report',
    desc: '生成报告',
    instruction: '生成最终报告',
    expected: z.object({
      report: z.string(),
      generatedAt: z.string()
    })
  }
]);

// 正常执行流程
try {
  // 开始执行第一个任务
  let result = await agent.execute({
    action: ACTION_TYPE.EXECUTE_TASK
  });
  
  // 提交第一个任务的结果（会自动保存快照）
  result = await agent.execute({
    action: ACTION_TYPE.SUBMIT_AND_NEXT,
    task: 'collect_data',
    result: JSON.stringify({
      users: [
        { id: '1', name: 'Alice' },
        { id: '2', name: 'Bob' }
      ]
    })
  });
  
  // 保存快照路径，以便中断后恢复
  const snapshotPath = result.snapshotFilePath;
  console.log('快照已保存到:', snapshotPath);
  
  // 继续执行下一个任务
  result = await agent.execute({
    action: ACTION_TYPE.EXECUTE_TASK,
    task: result.nextTask?.key
  });
  
  // 如果在这里因为网络问题、系统崩溃等原因中断了...
  
} catch (error) {
  console.log('执行中断，准备从快照恢复...');
  
  // 方法 1: 从快照恢复（推荐）
  const resumeResult = await agent.execute({
    action: ACTION_TYPE.RESUME_FROM_SNAPSHOT
    // 不指定 runId，自动查找最新的 inprogress 快照
  });
  
  if (resumeResult.success) {
    console.log(`恢复成功，继续执行任务: ${resumeResult.currentTask}`);
    
    // 继续执行剩余任务...
    const nextResult = await agent.execute({
      action: ACTION_TYPE.EXECUTE_TASK,
      task: resumeResult.currentTask
    });
  } else {
    console.error('恢复失败:', resumeResult.error);
  }
}
```

**恢复流程说明：**
1. SDK 在每次任务完成后自动保存快照（包含已验证的任务结果）
2. 中断后调用 `RESUME_FROM_SNAPSHOT` action
3. SDK 自动加载最新的 `_inprogress` 快照文件
4. 恢复所有已完成任务的验证结果
5. 返回下一个要执行的任务
6. 从下一个任务继续执行

### 快照功能的最佳实践

1. **合理的快照频率**：
   - 每个任务完成后自动保存（默认行为）
   - 长时间任务可以手动保存中间结果
   - 避免在敏感操作前保存快照（使用 `enableSnapshot: false` 禁用）

2. **恢复逻辑的处理**：
   - 总是检查 `resumeResult.success` 判断恢复是否成功
   - 验证恢复后的任务状态（通过 `getStatus()` 查看）
   - 处理恢复失败的情况（提供降级方案或重新开始）

3. **快照路径管理**：
   - 保存 `snapshotFilePath` 到数据库或配置，方便后续恢复
   - 定期查看 `.coding-agent/snapshots/` 目录确认快照文件
   - 根据业务需求设置快照保存数量（默认保留最近 3 个）

4. **监控和维护**：
   - 通过日志（`.coding-agent/logs/{toolName}_{processId}.log`）监控快照保存和恢复过程
   - 记录快照相关的错误信息用于问题排查
   - 定期检查磁盘空间，避免快照文件占用过多空间

5. **生产环境建议**：
   - 配置快照自动清理策略（已实现：30 分钟后自动清理）
   - 对于关键工作流，考虑手动备份快照文件
   - 监控快照恢复成功率，及时发现问题

### 快照与 Memory 的区别

| 功能 | 快照 (Snapshot) | 记忆 (Memory) |
|------|----------------|---------------|
| **目的** | 任务中断恢复 | 跨任务信息传递 |
| **内容** | 完整执行状态 | 任务执行过程 |
| **时机** | 任务完成后 | 任务完成后 |
| **使用** | 恢复执行 | 后续任务召回 |
| **存储** | `.coding-agent/snapshots/` | `.coding-agent/memories/` |

### 扩展性考虑

快照服务采用可扩展的设计，未来可以支持：
- 数据库存储（PostgreSQL、MongoDB 等）
- 云存储（AWS S3、阿里云 OSS 等）
- 分布式快照（Redis、Memcached 等）

```typescript
// 未来可能的扩展配置
const agent = new CodingAgent('my_agent', {
  snapshotConfig: {
    type: 'database',
    connection: 'postgresql://...',
    table: 'task_snapshots'
  }
});
```

