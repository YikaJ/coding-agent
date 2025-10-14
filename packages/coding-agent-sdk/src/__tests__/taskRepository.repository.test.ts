import z from 'zod';
import { TaskRepository, Task } from '../core/Task.js';
import { TaskStateEnum } from '../core/types.js';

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

describe('TaskRepository with subTaskList', () => {
  test('executes sub-tasks in order', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'parent',
        desc: 'Parent task',
        subTaskList: [
          { key: 'child1', desc: 'Child 1' },
          { key: 'child2', desc: 'Child 2' }
        ]
      }
    ]);
    
    const next1 = repo.getNextTask('parent', {});
    expect(next1?.key).toBe('child1');
    
    const next2 = repo.getNextTask('child1', {});
    expect(next2?.key).toBe('child2');
    
    const next3 = repo.getNextTask('child2', {});
    expect(next3).toBeNull();
  });
  
  test('supports multi-level nesting up to 5 levels', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'l0', desc: 'Level 0',
        subTaskList: [{
          key: 'l1', desc: 'Level 1',
          subTaskList: [{
            key: 'l2', desc: 'Level 2',
            subTaskList: [{
              key: 'l3', desc: 'Level 3',
              subTaskList: [{
                key: 'l4', desc: 'Level 4'
              }]
            }]
          }]
        }]
      }
    ]);
    
    expect(repo.getNextTask('l0', {})?.key).toBe('l1');
    expect(repo.getNextTask('l1', {})?.key).toBe('l2');
    expect(repo.getNextTask('l2', {})?.key).toBe('l3');
    expect(repo.getNextTask('l3', {})?.key).toBe('l4');
  });
  
  test('throws error when nesting exceeds 5 levels', () => {
    expect(() => {
      new TaskRepository().saveAll([
        {
          key: 'l0', desc: 'Level 0',
          subTaskList: [{
            key: 'l1', desc: 'Level 1',
            subTaskList: [{
              key: 'l2', desc: 'Level 2',
              subTaskList: [{
                key: 'l3', desc: 'Level 3',
                subTaskList: [{
                  key: 'l4', desc: 'Level 4',
                  subTaskList: [{
                    key: 'l5', desc: 'Level 5'
                  }]
                }]
              }]
            }]
          }]
        }
      ]);
    }).toThrow(/nesting level exceeds maximum/);
  });
  
  test('nextTask can jump to sibling task', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'parent', desc: 'Parent',
        subTaskList: [
          { key: 'child1', desc: 'Child 1', nextTask: 'child3' },
          { key: 'child2', desc: 'Child 2' },
          { key: 'child3', desc: 'Child 3' }
        ]
      }
    ]);
    
    const next = repo.getNextTask('child1', {});
    expect(next?.key).toBe('child3');
  });
  
  test('nextTask can jump to root task', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'task1', desc: 'Task 1',
        subTaskList: [
          { key: 'sub1', desc: 'Sub 1', nextTask: 'task2' }
        ]
      },
      { key: 'task2', desc: 'Task 2' }
    ]);
    
    const next = repo.getNextTask('sub1', {});
    expect(next?.key).toBe('task2');
  });
  
  test('throws error when nextTask jumps across different parent tasks', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'parent1', desc: 'Parent 1',
        subTaskList: [
          { key: 'child1', desc: 'Child 1', nextTask: 'child2' }
        ]
      },
      {
        key: 'parent2', desc: 'Parent 2',
        subTaskList: [
          { key: 'child2', desc: 'Child 2' }
        ]
      }
    ]);
    
    expect(() => {
      repo.getNextTask('child1', {});
    }).toThrow(/Invalid nextTask.*cannot jump/);
  });
  
  test('throws error on duplicate task keys across levels', () => {
    expect(() => {
      new TaskRepository().saveAll([
        { key: 'task1', desc: 'Task 1' },
        {
          key: 'parent', desc: 'Parent',
          subTaskList: [
            { key: 'task1', desc: 'Duplicate' }
          ]
        }
      ]);
    }).toThrow(/Duplicate task key/);
  });
  
  test('sub-task failure propagates to parent', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'parent', desc: 'Parent',
        subTaskList: [
          { key: 'child', desc: 'Child' }
        ]
      }
    ]);
    
    repo.transitionTaskTo('child', TaskStateEnum.FAILED);
    
    const parent = repo.findByKey('parent');
    expect(parent?.isFailed()).toBe(true);
  });
});


