## Unreleased

## 1.5.2

### Patch Changes

- feat: 补充完整日志内容

## 1.5.1

### Patch Changes

- feat: 优化日志/快照/记忆文件的产生地址,并加上文件生命周期管理机制

## 1.5.0

### Minor Changes

- feat: 支持快照能力

## 1.4.0

### Minor Changes

- instruction 指令

## 1.3.1

### Patch Changes

- feat: 对 Action 执行后的结果 ActionResult 信息提供到 Prompt 里,方便模型理解 Action 行为

### Changed

- Executor：调整执行顺序为“先执行 action，再构建 prompt”，并将 `actionResult` 传递给 PromptBuilder。
- PromptBuilder：
  - `build(task, expectedParams, actionResult?)` 新增第三个参数。
  - 当存在 `actionResult` 时，执行指引明确提示“action 已自动执行”，并引导基于产出继续处理。

### Added

- 增加关键日志（Executor/Task），便于排查 action 是否执行、返回值是否包含与是否写入响应。

# @tencent/coding-agent-sdk

## 1.3.0

### Minor Changes

- 增加多分支任务功能,支持指定 nextTask 和 subTaskList 能力

## 1.2.0

### Minor Changes

- feat: 添加 Task Memory 功能

  - 支持将重要任务的执行过程持久化为 Markdown 文件
  - 新增 `saveMemory` 配置（支持字符串快捷方式和对象配置）
  - 新增 `useMemory` 配置（支持静态数组/动态函数），召回指定任务的记忆
  - 引入 runId 机制，确保不同执行会话的 memory 隔离
  - Memory 文件存储在 `.coding-agent/memories/{taskKey}_{runId}.md`
  - Memory 内容包含任务信息、执行上下文、结果和 Schema
  - Memory 自动注入到 prompt 和 `params._memory` 中
  - 预留扩展性：支持 file/database/rag 等多种存储方式（目前仅实现 file）

- feat: 添加 Verbose 调试模式
  - 支持通过环境变量 `CODING_AGENT_VERBOSE=true` 开启调试日志
  - 支持通过构造函数 `new CodingAgent(name, { verbose: true })` 开启
  - 日志输出到 `.coding-agent/debug.log` 文件
  - 记录 runId 生成、action 执行、memory 读写等详细信息

## 1.1.1

### Patch Changes

- docs: 更新 README 文档

## 1.1.0

### Minor Changes

- feat: 增加 expected 动态参数收集能力,模版参数化方案

## 1.0.9

### Patch Changes

- fix: 补充 action 环境下支持 actionHit 输出.

## 1.0.8

### Patch Changes

- fix template 重复的问题

## 1.0.7

### Patch Changes

- changeset support
