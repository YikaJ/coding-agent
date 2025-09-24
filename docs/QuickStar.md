## 快速接入（Quick Start）

本章节将以最小可行路径，带你从 0 到 1 完成：安装 SDK → 拆解任务 → 编写第一个 MCP 工具 → 使用 Inspector 验证 → 本地调试 → 发布到 npm。

---

### 1. 一分钟了解 Coding Agent SDK

Coding Agent SDK 是“编排/契约层”框架。核心思想：用结构化“契约”驱动多步骤工作流，实现强约束、可审计、可复用。

- **编排范式**：通过 `setDesc` 定义系统角色/目标，通过 `setTaskList` 定义步骤化任务清单。
- **强约束**：每个任务用 Zod 定义 `expected`（期望产出），自动校验；必要时可开启 `needApprove` 审批闸口。
- **统一出参**：`buildDesc()` 输出工具描述，`buildParams()` 输出工具参数 Schema，`execute()` 执行当前步骤并返回结构化结果（JSON 字符串）。
- **动态上下文注入（JIT）**：在“执行当下”才收集/注入上下文，保证信息是最新的（最晚绑定），减少陈旧上下文带来的偏差。

---

### 2. 安装

```bash
# 在你的项目中安装 SDK
pnpm add @tencent/coding-agent-sdk

# 若要实现 MCP 工具，还需安装 MCP SDK
pnpm add @modelcontextprotocol/sdk
```

---

### 3. 用 setDesc / setTaskList 拆解通用任务

下面示例演示两阶段任务：先“分析页面关键点”，再“注入上报 SDK”。

```ts
import { CodingAgent, ACTION_TYPE } from '@tencent/coding-agent-sdk';
import z from 'zod';

const agent = new CodingAgent('report_agent');

agent
  .setDesc(`
    # Role
    埋点/日志上报编排Agent

    # Goal
    在关键业务链路自动注入 Anim 实时日志上报，携带可回溯关键状态

    # Constraints
    - 注入位置低侵入、可回滚、幂等
    - 优先携带关联ID、页面/路由、业务状态摘要
    - 小程序使用 Anim.$logger.reportLog 上报
  `)
  .setTaskList([
    {
      key: 'analyze_page',
      desc: '分析页面结构，定位关键业务逻辑节点',
      actionHit: '读取页面内容，输出关键逻辑点列表供下一步使用',
      needApprove: true,
      expected: z.object({
        targets: z.array(
          z.object({
            desc: z.string(),
            line: z.number(),
          })
        ),
      }),
    },
    {
      key: 'inject_report_sdk',
      desc: '在关键点注入上报代码',
      actionHit: '基于 analyze_page 的结果插入 Anim.$logger.reportLog',
      template: `
        submit() {
          Anim.$logger.reportLog('submit', businessParams)
        }
      `,
      expected: z.object({
        summary: z.string(),
      }),
    },
  ]);

// 执行第一个任务
const analyzeResult = await agent.execute({
  action: ACTION_TYPE.EXECUTE_TASK,
  task: 'analyze_page',
});

// 审批/验收阶段（当 needApprove=true 且定义了 expected 时）
// 这里将上层产出的结构化结果（字符串）回传进行强校验
// await agent.execute({
//   action: ACTION_TYPE.VALIDATE_SUBMIT_RESULT,
//   task: 'analyze_page',
//   result: analyzeResult,
// });

// 第二个任务
// await agent.execute({ action: ACTION_TYPE.EXECUTE_TASK, task: 'inject_report_sdk' });
```

关键信息：
- **actionHit**：给上层 Agent/模型的“行动提示”。
- **expected**：用 Zod 明确产出结构（运行时将转 JSON Schema），确保对齐预期。
- **needApprove**：在验证通过后，进入“等待审批”状态，需上层明确“approve/reject”后再继续。

---

#### 3.1 动态上下文注入（JIT）

理念：上下文不在初始化时静态写死，而是在真正调用某一步时按需收集。常见两种落地方式：

- 上层 Agent JIT：根据 `actionHit` 的指令在运行时读取代码/页面/接口返回，并以 `validate_submit_result` 回传结构化结果。
- MCP 侧 JIT：在工具回调中收集运行时上下文（如 Git 分支、环境变量、最新文件内容），动态重建任务或修改 `actionHit/template` 后再执行。

示例（MCP 侧 JIT，按调用时注入上下文）：

```ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CodingAgent } from '@tencent/coding-agent-sdk';
import z from 'zod';

const server = new McpServer({ name: 'jit-mcp', version: '1.0.0' }, { capabilities: { logging: {} } });
const agent = new CodingAgent('jit_tool').setDesc('带 JIT 上下文的示例');

server.tool(
  agent.name,
  agent.buildDesc(),
  agent.buildParams(),
  async (input) => {
    const runtime = await collectRuntimeContext();
    agent.setTaskList(buildTasksWith(runtime)); // 在“执行当下”重建任务，注入上下文
    return { content: [{ type: 'text', text: await agent.execute(input) }] };
  }
);

function buildTasksWith(rt: { branch: string; ts: number }) {
  return [
    {
      key: 'analyze',
      desc: '按当前分支分析代码',
      actionHit: `请在分支 ${rt.branch}（时间戳 ${rt.ts}）扫描 src/ 下的变更文件，并给出摘要`;
      expected: z.object({ files: z.array(z.string()), summary: z.string() })
    }
  ];
}

async function collectRuntimeContext() {
  // 这里可接入 git / env / fs / http 等，示例为最小化实现
  return { branch: process.env.GIT_BRANCH ?? 'unknown', ts: Date.now() };
}
```

进阶（扩展点）：`PromptBuilder.build(task, context)` 已预留 `context` 入参，如需更强的上下文透传，可在你的工程中扩展 `TaskExecutor` 在构建 prompt 时传入自定义 context。

---

### 4. 基于 @modelcontextprotocol/sdk 编写第一个 MCP 工具（参考 coding-mcp-servers）

创建一个最小可运行的 STDIO MCP 服务器并注册你的 `agent`：

```ts
// src/index.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CodingAgent } from '@tencent/coding-agent-sdk';
import z from 'zod';

const server = new McpServer({ name: 'my-mcp-server', version: '1.0.0' }, { capabilities: { logging: {} } });

const agent = new CodingAgent('my_first_tool')
  .setDesc('示例工具：两阶段任务编排')
  .setTaskList([
    { key: 'step1', desc: '阶段一', actionHit: '开始执行', expected: z.object({ result: z.string() }) },
  ]);

server.tool(
  agent.name,
  agent.buildDesc(),
  agent.buildParams(),
  async (input) => ({ content: [{ type: 'text', text: await agent.execute(input) }] })
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.log('MCP Server started (STDIO)');
}

main().catch(console.error);
```

若需查看完整实现，可参考本仓库 `packages/coding-mcp-servers/src/index.ts` 与 `packages/coding-mcp-servers/src/tools/report.ts` 的组织方式（`server.tool` + `agent.buildDesc/Params/execute`）。

---

### 5. 使用 MCP Inspector 验证

在本仓库根目录，已提供一键脚本：

```bash
# 终端 A：启动服务（开发模式）
pnpm start

# 终端 B：启动 Inspector
pnpm inspector
```

也可命令行直连 STDIO 做最小验证（示例来自本仓库现有 README）：

```bash
echo '{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "test-client", "version": "1.0.0"}}}' | pnpm start
```

Inspector 中选择你的工具名（即 `agent.name`），传入参数：

```json
{
  "action": "execute_task",
  "task": "step1"
}
```

---

### 6. 本地调试建议

```bash
# 根目录同时跑 SDK 与 MCP Servers 的开发模式
pnpm dev

# 仅运行 MCP Servers（watch）
pnpm -F coding-mcp-servers dev

# 生产构建并以产物启动
pnpm build
pnpm start:dist
```

可选环境变量（参考 `coding-mcp-servers`）：
- `NODE_ENV`：默认 `development`
- `DISABLE_TOOL_LOGGING`：禁用工具日志（`false`）
- `DISABLE_THOUGHT_LOGGING`：禁用思考链日志（`false`）

---

### 7. 发布到 npm（或私有源）

本仓库已集成 Changesets 流程，推荐步骤：

```bash
# 1）创建变更集（选择需要发布的包与版本）
pnpm version:create

# 2）根据变更集更新版本与依赖
pnpm version:update

# 3）构建
pnpm build

# 4）发布（二选一）
pnpm publish:tencent   # 镜像源（mirrors.tencent.com）
pnpm publish:coding    # 私有源（coding.net）
```

如需发布单包，可进入包目录后执行 `npm publish --registry=...`，但推荐使用工作区统一流程确保版本一致性与依赖对齐。

---

### 8. 常见问题（FAQ）

- **Inspector 看不到我的工具？**
  - 确认 `server.tool` 注册的名称与 `agent.name` 一致；确认 STDIO 进程已启动；重启 Inspector。
- **Schema 校验失败？**
  - 按 `expected` 的 Zod 结构返回数据；必要时先仅返回最小字段逐步拓展。
- **何时需要审批（needApprove）？**
  - 当 `needApprove=true` 且定义了 `expected` 时，执行成功会要求上层发起 `validate_submit_result`，通过校验并收到“approve”后再进入下一步。
- **支持 HTTP/WebSocket 吗？**
  - 本示例基于 MCP 的 STDIO 传输；若需网络协议，请自行封装传输层保持契约不变。

---

### 9. 你现在就可以（Checklist）

- [ ] 安装依赖：`pnpm add @tencent/coding-agent-sdk @modelcontextprotocol/sdk`
- [ ] 用 `setDesc`/`setTaskList` 定义 1-2 个任务（含 `expected`）
- [ ] 用 `server.tool` 注册并启动 STDIO 服务器
- [ ] 用 `pnpm inspector` 在 UI 中调用 `execute_task`
- [ ] 按需进行 `validate_submit_result` 与下一阶段任务
- [ ] `pnpm build && pnpm start:dist` 验证产物
- [ ] 按 Changesets 流程发布到目标 Registry

> 参考实现：本仓库 `packages/coding-mcp-servers`（含 `report_agent`、`think_agent`、`optimize_agent` 示例）。


