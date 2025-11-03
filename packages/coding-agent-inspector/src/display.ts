import chalk from 'chalk';
import { StoredTaskInfo } from './types.js';

/**
 * CLI 展示 - 实时展示任务状态、日志和执行事件
 */
export class Display {
  private lastDisplayTime: number = 0;
  private readonly refreshInterval: number = 200; // 200ms 刷新一次

  /**
   * 更新展示
   */
  update(taskInfos: StoredTaskInfo[]): void {
    const now = Date.now();
    if (now - this.lastDisplayTime < this.refreshInterval) {
      return;
    }
    this.lastDisplayTime = now;

    // 清屏
    this.clearScreen();

    // 显示标题
    this.showHeader();

    if (taskInfos.length === 0) {
      console.log(chalk.gray('  等待 MCP Server 连接...'));
      console.log(chalk.gray(`  请在启动 MCP Server 时设置环境变量: ${chalk.yellow('CODING_AGENT_INSPECTOR=true')}`));
      return;
    }

    // 显示每个工具的任务信息
    for (const taskInfo of taskInfos) {
      this.showTaskInfo(taskInfo);
      console.log('');
    }
  }

  /**
   * 显示头部
   */
  private showHeader(): void {
    console.log(chalk.bold.cyan('╔═══════════════════════════════════════════════════════════════╗'));
    console.log(chalk.bold.cyan('║') + chalk.bold.white('  Coding Agent Inspector') + chalk.bold.cyan('                                    ║'));
    console.log(chalk.bold.cyan('╚═══════════════════════════════════════════════════════════════╝'));
    console.log('');
  }

  /**
   * 显示任务信息
   */
  private showTaskInfo(taskInfo: StoredTaskInfo): void {
    const { toolName, processId, tasks, logs, events } = taskInfo;

    // 工具标题
    console.log(chalk.bold.magenta(`📦 ${toolName}`) + chalk.gray(` (${processId})`));

    // 任务列表
    if (tasks.size > 0) {
      console.log(chalk.bold('  Tasks:'));
      const taskArray = Array.from(tasks.values());
      for (const task of taskArray) {
        const stateColor = this.getStateColor(task.state);
        const stateSymbol = this.getStateSymbol(task.state);
        console.log(
          `    ${stateSymbol} ${chalk.bold(task.taskKey)}: ${chalk.gray(task.description)} ` +
          `[${stateColor(task.state.toUpperCase())}]`
        );
      }
    }

    // 最近的事件
    if (events.length > 0) {
      console.log(chalk.bold('  Recent Events:'));
      const recentEvents = events.slice(-5).reverse();
      for (const event of recentEvents) {
        const timeStr = new Date(event.timestamp).toLocaleTimeString('zh-CN');
        const eventColor = this.getEventColor(event.event);
        const eventSymbol = this.getEventSymbol(event.event);
        console.log(
          `    ${eventSymbol} ${chalk.gray(`[${timeStr}]`)} ${eventColor(event.event)} ` +
          `${chalk.bold(event.taskKey)}`
        );
        if (event.error) {
          console.log(chalk.red(`      Error: ${event.error.message}`));
        }
      }
    }

    // 最近的日志
    if (logs.length > 0) {
      console.log(chalk.bold('  Recent Logs:'));
      const recentLogs = logs.slice(-10).reverse();
      for (const log of recentLogs) {
        const timeStr = new Date(log.timestamp).toLocaleTimeString('zh-CN');
        const tagColor = this.getTagColor(log.tag);
        console.log(
          `    ${chalk.gray(`[${timeStr}]`)} ${tagColor(`[${log.tag}]`)} ${log.message}`
        );
      }
    }
  }

  /**
   * 获取状态颜色
   */
  private getStateColor(state: string): (text: string) => string {
    switch (state) {
      case 'pending':
        return chalk.gray;
      case 'running':
        return chalk.yellow;
      case 'completed':
        return chalk.green;
      case 'failed':
        return chalk.red;
      default:
        return chalk.white;
    }
  }

  /**
   * 获取状态符号
   */
  private getStateSymbol(state: string): string {
    switch (state) {
      case 'pending':
        return '⏸';
      case 'running':
        return '▶';
      case 'completed':
        return '✓';
      case 'failed':
        return '✗';
      default:
        return '○';
    }
  }

  /**
   * 获取事件颜色
   */
  private getEventColor(event: string): (text: string) => string {
    switch (event) {
      case 'task_started':
        return chalk.yellow;
      case 'task_completed':
        return chalk.green;
      case 'task_failed':
        return chalk.red;
      default:
        return chalk.white;
    }
  }

  /**
   * 获取事件符号
   */
  private getEventSymbol(event: string): string {
    switch (event) {
      case 'task_started':
        return '▶';
      case 'task_completed':
        return '✓';
      case 'task_failed':
        return '✗';
      default:
        return '•';
    }
  }

  /**
   * 获取标签颜色
   */
  private getTagColor(tag: string): (text: string) => string {
    switch (tag) {
      case 'SDK':
        return chalk.blue;
      case 'TOOL':
        return chalk.cyan;
      case 'INFO':
        return chalk.green;
      case 'ERROR':
        return chalk.red;
      default:
        return chalk.gray;
    }
  }

  /**
   * 清屏
   */
  private clearScreen(): void {
    // 使用 ANSI 转义序列清屏并移动光标到顶部
    process.stdout.write('\x1B[2J\x1B[0f');
  }

  /**
   * 显示启动信息
   */
  showStartupMessage(port: number): void {
    this.clearScreen();
    console.log(chalk.bold.green('✓ Inspector Server started successfully!'));
    console.log(chalk.gray(`  Listening on http://localhost:${port}`));
    console.log(chalk.gray(`  Waiting for MCP Server connections...`));
    console.log('');
    console.log(chalk.gray(`  To enable inspector in MCP Server:`));
    console.log(chalk.yellow(`    CODING_AGENT_INSPECTOR=true`));
    console.log('');
  }

  /**
   * 显示退出信息
   */
  showExitMessage(): void {
    console.log('');
    console.log(chalk.yellow('Inspector Server stopped.'));
  }
}

