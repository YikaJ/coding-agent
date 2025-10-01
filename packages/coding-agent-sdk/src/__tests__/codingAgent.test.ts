import z from 'zod';
import { CodingAgent, ACTION_TYPE } from '../index.js';

describe('CodingAgent', () => {
  test('buildDesc and buildParams contain expected content', () => {
    const agent = new CodingAgent('tester');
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
    const agent = new CodingAgent('runner');
    agent.setTaskList([
      { key: 'u', desc: 'User', actionHit: 'Collect', expected: z.object({ name: z.string() }) }
    ]);

    const run = await agent.execute({ action: ACTION_TYPE.EXECUTE_TASK, task: 'u' });
    const runObj = JSON.parse(run);
    expect(runObj.success).toBe(true);

    const bad = await agent.execute({ action: ACTION_TYPE.VALIDATE_SUBMIT_RESULT, task: 'u' });
    const badObj = JSON.parse(bad);
    expect(badObj.success).toBe(false);
    expect(badObj.error).toContain('required');

    const bad2 = await agent.execute({ action: ACTION_TYPE.VALIDATE_SUBMIT_RESULT, result: '{}' });
    const badObj2 = JSON.parse(bad2);
    expect(badObj2.success).toBe(false);
    expect(badObj2.error).toContain('required');
  });
});

describe('CodingAgent extra coverage', () => {
  test('GET_STATUS returns status payload', async () => {
    const agent = new CodingAgent('status');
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
    const agent = new CodingAgent('bad');
    // @ts-expect-error send wrong action
    const res = await agent.execute({ action: 'unknown_action' });
    const obj = JSON.parse(res);
    expect(obj.success).toBe(false);
    expect(String(obj.error)).toContain('Unknown action');
  });

  test('getTaskStats returns totals and keys', async () => {
    const agent = new CodingAgent('stats');
    agent.setTaskList([
      { key: 'x', desc: 'X' },
      { key: 'y', desc: 'Y' }
    ]);

    const stats = await agent.getTaskStats();
    expect(stats.totalTasks).toBe(2);
    expect(stats.taskKeys).toEqual(['x', 'y']);
  });

  test('buildDesc handles repository failure gracefully', () => {
    const agent = new CodingAgent('desc');
    // @ts-ignore access private for test
    const repo = (agent as any).taskRepository;
    const original = repo.findAll.bind(repo);
    repo.findAll = () => { throw new Error('boom'); };
    const desc = agent.buildDesc();
    expect(desc).toContain('- No tasks configured');
    // restore
    repo.findAll = original;
  });
});
