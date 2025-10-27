import z from 'zod';
import { CodingAgent, ACTION_TYPE } from '../index.js';
import { join } from 'path';
import { homedir } from 'os';
import { promises as fs } from 'fs';

const testLogsDir = join(homedir(), '.test-coding-agent/logs');
const testSnapshotsDir = join(homedir(), '.test-coding-agent/snapshots');
const testMemoriesDir = join(homedir(), '.test-coding-agent/memories');

// 创建测试用的 CodingAgent
const createTestAgent = (name: string) => {
  return new CodingAgent(name, {
    logDir: testLogsDir,
    memoryDir: testMemoriesDir,
    snapshotDir: testSnapshotsDir
  });
};

beforeAll(async () => {
  // 清理测试目录
  try {
    await fs.rm(testLogsDir, { recursive: true, force: true });
    await fs.rm(testSnapshotsDir, { recursive: true, force: true });
    await fs.rm(testMemoriesDir, { recursive: true, force: true });
  } catch {}
});

afterAll(async () => {
  // 最终清理
  try {
    await fs.rm(join(homedir(), '.test-coding-agent'), { recursive: true, force: true });
  } catch {}
});

describe('CodingAgent', () => {
  test('buildDesc and buildParams contain expected content', () => {
    const agent = createTestAgent('tester');
    agent.setDesc('系统描述').setTaskList([
      { key: 'a', desc: '任务A', actionHit: '执行A' }
    ]);

    const desc = agent.buildDesc();
    expect(desc).toContain('系统描述');
    expect(desc).toContain('Tasks');

    const params = agent.buildParams();
    expect(Object.keys(params)).toEqual(expect.arrayContaining(['action', 'task', 'result']));
  });

  test('execute handles actions and error cases', async () => {
    const agent = createTestAgent('runner');
    agent.setTaskList([
      { key: 'u', desc: 'User', instruction: 'Collect', expected: z.object({ name: z.string() }) }
    ]);

    const run = await agent.execute({ action: ACTION_TYPE.EXECUTE_TASK, task: 'u' });
    const runObj = JSON.parse(run);
    expect(runObj.success).toBe(true);

    const bad = await agent.execute({ action: ACTION_TYPE.SUBMIT_AND_NEXT, task: 'u' });
    const badObj = JSON.parse(bad);
    expect(badObj.success).toBe(false);
    expect(badObj.error).toContain('required');

    const bad2 = await agent.execute({ action: ACTION_TYPE.SUBMIT_AND_NEXT, result: '{}' });
    const badObj2 = JSON.parse(bad2);
    expect(badObj2.success).toBe(false);
    expect(badObj2.error).toContain('required');
  });
});

describe('CodingAgent extra coverage', () => {
  test('GET_STATUS returns status payload', async () => {
    const agent = createTestAgent('status');
    agent.setTaskList([
      { key: 'a', desc: 'A' },
      { key: 'b', desc: 'B' }
    ]);

    const res = await agent.execute({ action: ACTION_TYPE.GET_STATUS });
    const obj = JSON.parse(res);
    expect(obj.statistics.total).toBe(2);
    expect(Array.isArray(obj.tasks)).toBe(true);
  });

  test('unknown action path returns formatted error', async () => {
    const agent = createTestAgent('bad');
    // @ts-expect-error send wrong action
    const res = await agent.execute({ action: 'unknown_action' });
    const obj = JSON.parse(res);
    expect(obj.success).toBe(false);
    expect(String(obj.error)).toContain('Unknown action');
  });

  test('getTaskStats returns totals and keys', async () => {
    const agent = createTestAgent('stats');
    agent.setTaskList([
      { key: 'x', desc: 'X' },
      { key: 'y', desc: 'Y' }
    ]);

    const stats = await agent.getTaskStats();
    expect(stats.totalTasks).toBe(2);
    expect(stats.taskKeys).toEqual(['x', 'y']);
  });

  test('buildDesc handles repository failure gracefully', () => {
    const agent = createTestAgent('desc');
    // @ts-ignore access private for test
    const repo = (agent as any).taskRepository;
    const original = repo.findAll.bind(repo);
    repo.findAll = () => { throw new Error('boom'); };
    const desc = agent.buildDesc();
    expect(desc).toContain('- No tasks configured');
    // restore
    repo.findAll = original;
  });

  test('no expected task with dynamic nextTask: executeTask does not advance, submit_and_advance does', async () => {
    const agent = createTestAgent('dynamic_next');
    agent.setTaskList([
      {
        key: 'classify',
        desc: 'Classify task type',
        instruction: 'Classify the task',
        nextTask: (params) => params.classify?.type === 'urgent' ? 'urgent_task' : 'normal_task'
      },
      {
        key: 'urgent_task',
        desc: 'Urgent task'
      },
      {
        key: 'normal_task',
        desc: 'Normal task'
      }
    ]);

    // Execute task - should not advance automatically
    const executeResult = await agent.execute({ action: ACTION_TYPE.EXECUTE_TASK, task: 'classify' });
    const executeObj = JSON.parse(executeResult);
    expect(executeObj.success).toBe(true);
    expect(executeObj.data.nextTask).toBeUndefined(); // No nextTask in execute

    // Submit and next - should return nextTask
    const submitResult = await agent.execute({ 
      action: ACTION_TYPE.SUBMIT_AND_NEXT, 
      task: 'classify', 
      result: JSON.stringify({ type: 'urgent' })
    });
    const submitObj = JSON.parse(submitResult);
    expect(submitObj.success).toBe(true);
    expect(submitObj.nextTask.key).toBe('urgent_task');
  });

  test('no expected task: submit_and_next accepts empty result and advances', async () => {
    const agent = createTestAgent('no_expected');
    agent.setTaskList([
      {
        key: 'simple_task',
        desc: 'Simple task without expected',
        actionHit: 'Do something simple'
      }
    ]);

    // Submit empty result - should be accepted
    const result = await agent.execute({ 
      action: ACTION_TYPE.SUBMIT_AND_NEXT, 
      task: 'simple_task', 
      result: '{}'
    });
    const obj = JSON.parse(result);
    expect(obj.success).toBe(true);
    expect(obj.validation.isValid).toBe(true);
  });

  test('action with no approval: executeTask keeps running, submit_and_next completes', async () => {
    const agent = createTestAgent('action_no_approval');
    agent.setTaskList([
      {
        key: 'action_task',
        desc: 'Task with action',
        instruction: 'Execute action',
        action: () => ({ result: 'action executed' }),
        expected: z.object({ result: z.string() })
      }
    ]);

    // Execute task - should stay in running state
    const executeResult = await agent.execute({ action: ACTION_TYPE.EXECUTE_TASK, task: 'action_task' });
    const executeObj = JSON.parse(executeResult);
    expect(executeObj.success).toBe(true);
    
    // Check status - task should be running
    const statusResult = await agent.execute({ action: ACTION_TYPE.GET_STATUS });
    const statusObj = JSON.parse(statusResult);
    expect(statusObj.tasks.find((t: any) => t.taskKey === 'action_task').state.state).toBe('running');

    // Submit and next - should complete the task
    const submitResult = await agent.execute({ 
      action: ACTION_TYPE.SUBMIT_AND_NEXT, 
      task: 'action_task', 
      result: JSON.stringify({ result: 'action executed' })
    });
    const submitObj = JSON.parse(submitResult);
    expect(submitObj.success).toBe(true);
  });

  test('backward compatibility: actionHit field still works', () => {
    const agent = createTestAgent('compatibility_test');
    agent.setTaskList([
      {
        key: 'compat_test',
        desc: '测试向后兼容性',
        actionHit: '这是使用 actionHit 字段的测试',
        expected: z.object({
          message: z.string()
        })
      }
    ]);

    const task = agent.getTask('compat_test');
    expect(task).toBeTruthy();
    
    // 测试 getInstruction 方法能正确处理 actionHit
    const instruction = task!.getInstruction({});
    expect(instruction).toBe('这是使用 actionHit 字段的测试');
    
    // 测试 getActionHit 方法仍然工作
    const actionHit = task!.getActionHit({});
    expect(actionHit).toBe('这是使用 actionHit 字段的测试');
  });

  test('priority handling: instruction takes precedence over actionHit', () => {
    const agent = createTestAgent('priority_test');
    agent.setTaskList([
      {
        key: 'priority_test',
        desc: '测试优先级处理',
        instruction: '这是 instruction 的内容',
        actionHit: '这是 actionHit 的内容',
        expected: z.object({
          message: z.string()
        })
      }
    ]);

    const task = agent.getTask('priority_test');
    expect(task).toBeTruthy();
    
    // 应该优先使用 instruction
    const instruction = task!.getInstruction({});
    expect(instruction).toBe('这是 instruction 的内容');
  });
});
