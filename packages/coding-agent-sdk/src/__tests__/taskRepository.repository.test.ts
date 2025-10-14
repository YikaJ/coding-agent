import z from 'zod';
import { TaskRepository, Task } from '../core/Task.js';

describe('TaskRepository', () => {
  test('saveAll, findByKey, order navigation', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      { key: 't1', desc: 'task 1' },
      { key: 't2', desc: 'task 2', expected: z.object({ ok: z.boolean() }) },
      { key: 't3', desc: 'task 3' }
    ]);

    expect(repo.findAll().map(t => t.key)).toEqual(['t1', 't2', 't3']);
    expect(repo.getFirstTask()!.key).toBe('t1');
    expect(repo.getNextTask('t1')!.key).toBe('t2');
    expect(repo.getNextTask('t3')).toBeNull();
    expect(repo.findByKey('t2') instanceof Task).toBe(true);
  });

  test('store and read task results including nested access', () => {
    const repo = new TaskRepository();
    repo.saveAll([{ key: 'u', desc: 'user' }]);
    repo.setTaskResult('u', { user: { name: 'Alice', contact: { email: 'a@example.com' } } });

    expect(repo.hasTaskResult('u')).toBe(true);
    expect(repo.getTaskResult('u')).toEqual({ user: { name: 'Alice', contact: { email: 'a@example.com' } } });
    expect(repo.getNestedProperty('u', 'user.name')).toBe('Alice');
    expect(repo.getNestedProperty('u', 'user.contact.email')).toBe('a@example.com');
    expect(repo.getNestedProperty('u', 'user.missing')).toBeUndefined();

    expect(Array.from(repo.getAllTaskResults().keys())).toContain('u');

    repo.clearTaskResults();
    expect(repo.hasTaskResult('u')).toBe(false);
  });

  test('state helpers and first/next with edge cases', () => {
    const repo = new TaskRepository();
    repo.saveAll([{ key: 'a', desc: 'A' }]);

    // getFirstTask returns null when empty
    repo.saveAll([]);
    expect(repo.getFirstTask()).toBeNull();

    // statistics defaults when empty
    const stats = repo.getStatistics();
    expect(stats.total).toBe(0);
    expect(stats.pending).toBe(0);
    expect(stats.running).toBe(0);
    expect(stats.completed).toBe(0);
    expect(stats.failed).toBe(0);

    // next task null when not found or end of list
    repo.saveAll([{ key: 'x', desc: 'X' }]);
    expect(repo.getNextTask('x')).toBeNull();
    expect(repo.getNextTask('missing')).toBeNull();
  });
});

describe('TaskRepository nextTask configuration', () => {
  test('static nextTask string overrides default order', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      { key: 't1', desc: 'Task 1', nextTask: 't3' },
      { key: 't2', desc: 'Task 2' },
      { key: 't3', desc: 'Task 3' }
    ]);

    const next = repo.getNextTask('t1', {});
    expect(next?.key).toBe('t3'); // 跳过 t2
  });

  test('dynamic nextTask function based on params', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      { 
        key: 'classify', 
        desc: 'Classify', 
        nextTask: (params: Record<string, any>) => {
          return params.classify?.type === 'simple' ? 'simple_path' : 'complex_path';
        }
      },
      { key: 'simple_path', desc: 'Simple' },
      { key: 'complex_path', desc: 'Complex' }
    ]);

    repo.setTaskResult('classify', { type: 'simple' });
    const expectedParams = repo.getAllTaskResultsAsRecord();
    
    const next = repo.getNextTask('classify', expectedParams);
    expect(next?.key).toBe('simple_path');
  });

  test('nextTask null ends workflow early', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      { key: 't1', desc: 'Task 1', nextTask: null },
      { key: 't2', desc: 'Task 2' }
    ]);

    const next = repo.getNextTask('t1', {});
    expect(next).toBeNull();
  });

  test('no nextTask config falls back to default order', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      { key: 't1', desc: 'Task 1' },
      { key: 't2', desc: 'Task 2' }
    ]);

    const next = repo.getNextTask('t1', {});
    expect(next?.key).toBe('t2'); // 默认顺序执行
  });
});


