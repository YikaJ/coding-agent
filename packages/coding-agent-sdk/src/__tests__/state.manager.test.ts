import { Task, TaskRepository, TaskState } from '../core/Task.js';
import { TaskStateEnum } from '../core/types.js';

describe('Task & TaskRepository (core)', () => {
  test('TaskState transition preserves metadata and updates updatedAt', () => {
    const initial = new TaskState(TaskStateEnum.PENDING, { foo: 1 });
    const running = initial.transition(TaskStateEnum.RUNNING);
    const completed = running.transition(TaskStateEnum.COMPLETED);

    expect(running.state).toBe(TaskStateEnum.RUNNING);
    expect(running.metadata.foo).toBe(1);
    expect(typeof running.metadata.updatedAt).toBe('number');

    expect(completed.state).toBe(TaskStateEnum.COMPLETED);
    expect(completed.metadata.foo).toBe(1);
    expect(typeof completed.metadata.updatedAt).toBe('number');

    expect(completed.isCompleted()).toBe(true);
    expect(completed.isRunning()).toBe(false);
  });

  test('Task state management and transitions', () => {
    const task = new Task({
      key: 'test-task',
      desc: 'Test task'
    });

    expect(task.isPending()).toBe(true);
    expect(task.getCurrentState().state).toBe(TaskStateEnum.PENDING);

    task.transitionTo(TaskStateEnum.RUNNING);
    expect(task.isRunning()).toBe(true);
    expect(task.getCurrentState().state).toBe(TaskStateEnum.RUNNING);

    task.transitionTo(TaskStateEnum.COMPLETED);
    expect(task.isCompleted()).toBe(true);
    expect(task.getCurrentState().state).toBe(TaskStateEnum.COMPLETED);
  });

  test('TaskRepository state management and statistics', () => {
    const repo = new TaskRepository();
    repo.saveAll([
      { key: 'A', desc: 'Task A' },
      { key: 'B', desc: 'Task B' }
    ]);

    // initial - all pending
    let stats = repo.getStatistics();
    expect(stats.total).toBe(2);
    expect(stats.pending).toBe(2);

    // transition A -> RUNNING
    repo.transitionTaskTo('A', TaskStateEnum.RUNNING);
    let taskA = repo.findByKey('A')!;
    expect(taskA.isRunning()).toBe(true);

    // transition A -> COMPLETED
    repo.transitionTaskTo('A', TaskStateEnum.COMPLETED);
    taskA = repo.findByKey('A')!;
    expect(taskA.isCompleted()).toBe(true);

    // transition B -> FAILED
    repo.transitionTaskTo('B', TaskStateEnum.FAILED);
    const taskB = repo.findByKey('B')!;
    expect(taskB.isFailed()).toBe(true);

    stats = repo.getStatistics();
    expect(stats.total).toBe(2);
    expect(stats.completed).toBe(1);
    expect(stats.failed).toBe(1);
    expect(stats.running).toBe(0);

    const allStates = repo.getAllTaskStates();
    expect(allStates.get('A')!.state).toBe(TaskStateEnum.COMPLETED);
    expect(allStates.get('B')!.state).toBe(TaskStateEnum.FAILED);
  });
});


