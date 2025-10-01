import z from 'zod';
import { TaskExecutor, ValidationService } from '../core/Executor.js';
import { TaskRepository } from '../core/Task.js';

describe('TaskExecutor', () => {
  test('executeTask builds data with schema and flags', async () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'collect',
        desc: 'Collect user',
        actionHit: 'Please collect user info',
        expected: z.object({ name: z.string() }),
        needApprove: false,
        template: 'User: ${collect.name}'
      }
    ]);

    const executor = new TaskExecutor(new ValidationService(), repo);
    const result = await executor.executeTask();

    expect(result.success).toBe(true);
    const data = result.data!;
    expect(data.currentTask).toBe('collect');
    expect(typeof data.prompt).toBe('string');
    expect(data.needApprove).toBe(false);
    expect(data.expected).toBeTruthy();
  });

  test('validateResult stores data and provides nextTask', async () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'step1',
        desc: 'First',
        actionHit: 'Collect',
        expected: z.object({ ok: z.boolean() }),
        needApprove: false
      },
      {
        key: 'step2',
        desc: 'Second uses ${step1.ok}',
        actionHit: 'Use previous',
        needApprove: true
      }
    ]);

    const executor = new TaskExecutor(new ValidationService(), repo);
    const validation = await executor.validateResult('step1', JSON.stringify({ ok: true }));

    expect(validation.ok).toBe(true);
    expect(validation.currentTask).toBe('step1');
    expect(validation.nextTask).toEqual({ key: 'step2', desc: 'Second uses true' });

    const status = executor.getStatus();
    const step1State = status.tasks.find((t: any) => t.taskKey === 'step1')!.state.state;
    expect(step1State).toBe('completed');
  });

  test('validateResult returns errors when schema mismatch', async () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 's',
        desc: 'Schema task',
        expected: z.object({ n: z.number() })
      }
    ]);

    const executor = new TaskExecutor(new ValidationService(), repo);
    const validation = await executor.validateResult('s', JSON.stringify({ n: 'not-number' }));

    expect(validation.ok).toBe(false);
    expect(validation.errors).toBeTruthy();
  });
 
  // extra branches
  test('executeTask throws when task not found', async () => {
    const repo = new TaskRepository();
    repo.saveAll([{ key: 'only', desc: 'Only one' }]);
    const ex = new TaskExecutor(new ValidationService(), repo);
    const res = await ex.executeTask('missing');
    expect(res.success).toBe(false);
    expect(String(res.error)).toContain('Task not found');
  });

  test('schemaToJson error path via invalid schema object', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const repo = new TaskRepository();
    const badSchema: any = { notZod: true };
    repo.saveAll([
      { key: 's', desc: 'bad schema', expected: badSchema }
    ]);
    const ex = new TaskExecutor(new ValidationService(), repo);
    const res = await ex.executeTask('s');
    expect(res.success).toBe(true);
    expect(res.data.expected).toBeTruthy();
    warnSpy.mockRestore();
  });

  test('getTemplateProcessor/getTaskRepository accessors', () => {
    const repo = new TaskRepository();
    repo.saveAll([{ key: 'a', desc: 'A' }]);
    const ex = new TaskExecutor(new ValidationService(), repo);
    expect(ex.getTemplateProcessor()).toBeTruthy();
    expect(ex.getTaskRepository()).toBe(repo);
  });
});


