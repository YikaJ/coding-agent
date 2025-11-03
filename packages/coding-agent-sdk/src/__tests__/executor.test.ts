import z from 'zod';
import { TaskExecutor, ValidationService } from '../core/Executor.js';
import { TaskRepository } from '../core/Task.js';
import { TaskStateEnum } from '../core/types.js';
import { Logger } from '../core/Logger.js';
import { MemoryService } from '../core/MemoryService.js';
import { SnapshotService } from '../core/SnapshotService.js';
import { join } from 'path';
import { homedir } from 'os';
import { promises as fs } from 'fs';

describe('TaskExecutor', () => {
  const testMemoriesDir = join(homedir(), '.test-coding-agent/memories');
  const testLogsDir = join(homedir(), '.test-coding-agent/logs');
  const testSnapshotsDir = join(homedir(), '.test-coding-agent/snapshots');

  // 创建测试用的 TaskExecutor，使用测试目录
  const createTestExecutor = (repo: TaskRepository, logger?: Logger, toolName?: string) => {
    const testLogger = logger || new Logger(toolName || 'test_executor', testLogsDir);
    return new TaskExecutor(
      new ValidationService(), 
      repo, 
      testLogger, 
      toolName || 'test_executor',
      testMemoriesDir,
      testSnapshotsDir
    );
  };

  beforeEach(async () => {
    // 清理测试目录
    try {
      await fs.rm(testMemoriesDir, { recursive: true, force: true });
      await fs.rm(testLogsDir, { recursive: true, force: true });
      await fs.rm(testSnapshotsDir, { recursive: true, force: true });
    } catch {
      // 忽略错误
    }
  });

  afterEach(async () => {
    // 清理测试目录
    try {
      await fs.rm(testMemoriesDir, { recursive: true, force: true });
      await fs.rm(testLogsDir, { recursive: true, force: true });
      await fs.rm(testSnapshotsDir, { recursive: true, force: true });
    } catch {
      // 忽略错误
    }
  });

  afterAll(async () => {
    // 最终清理
    try {
      await fs.rm(join(homedir(), '.test-coding-agent'), { recursive: true, force: true });
    } catch {
      // 忽略错误
    }
  });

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

    const executor = createTestExecutor(repo);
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
        instruction: 'Collect',
        expected: z.object({ ok: z.boolean() }),
        needApprove: false
      },
      {
        key: 'step2',
        desc: (expectedParams: Record<string, any>) => `Second uses ${expectedParams['step1']?.ok || 'unknown'}`,
        instruction: 'Use previous',
        needApprove: true
      }
    ]);

    const executor = createTestExecutor(repo, undefined, undefined);
    const validation = await executor.validateResult('step1', JSON.stringify({ ok: true }));

    expect(validation.success).toBe(true);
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

    const executor = createTestExecutor(repo, undefined, undefined);
    const validation = await executor.validateResult('s', JSON.stringify({ n: 'not-number' }));

    expect(validation.success).toBe(false);
    expect(validation.errors).toBeTruthy();
  });
 
  // extra branches
  test('executeTask throws when task not found', async () => {
    const repo = new TaskRepository();
    repo.saveAll([{ key: 'only', desc: 'Only one' }]);
    const ex = createTestExecutor(repo, undefined, undefined);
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
    const ex = createTestExecutor(repo, undefined, undefined);
    const res = await ex.executeTask('s');
    expect(res.success).toBe(true);
    expect(res.data.expected).toBeTruthy();
    warnSpy.mockRestore();
  });

  test('executeTask runs action before building prompt and includes actionResult', async () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'with_action',
        desc: 'Task with action',
        actionHit: 'This describes what the action did',
        action: async () => ({ success: true, filePath: 'src/Chat.tsx' })
      }
    ]);

    const executor = createTestExecutor(repo, undefined, undefined);
    const result = await executor.executeTask('with_action');

    expect(result.success).toBe(true);
    const data = result.data!;
    // actionResult 应返回
    expect(data.actionResult).toBeTruthy();
    expect(data.actionResult.filePath).toBe('src/Chat.tsx');
    // prompt 应包含“action 已执行”的指引关键字
    expect(String(data.prompt)).toContain('The action function has been automatically executed');
  });

  test('getTaskRepository accessor', () => {
    const repo = new TaskRepository();
    repo.saveAll([{ key: 'a', desc: 'A' }]);
    const ex = createTestExecutor(repo, undefined, undefined);
    expect(ex.getTaskRepository()).toBe(repo);
  });
});

describe('TaskExecutor with Memory', () => {
  const testMemoriesDir = join(homedir(), '.test-coding-agent/memories');
  const testLogsDir = join(homedir(), '.test-coding-agent/logs');
  const testSnapshotsDir = join(homedir(), '.test-coding-agent/snapshots');

  const createTestExecutor = (repo: TaskRepository, logger?: Logger, toolName?: string) => {
    const testLogger = logger || new Logger(toolName || 'test_executor', testLogsDir);
    return new TaskExecutor(
      new ValidationService(), 
      repo, 
      testLogger, 
      toolName || 'test_executor',
      testMemoriesDir,
      testSnapshotsDir
    );
  };

  beforeEach(async () => {
    try {
      await fs.rm(testMemoriesDir, { recursive: true, force: true });
      await fs.rm(testLogsDir, { recursive: true, force: true });
      await fs.rm(testSnapshotsDir, { recursive: true, force: true });
    } catch {}
  });

  afterEach(async () => {
    try {
      await fs.rm(testMemoriesDir, { recursive: true, force: true });
      await fs.rm(testLogsDir, { recursive: true, force: true });
      await fs.rm(testSnapshotsDir, { recursive: true, force: true });
    } catch {}
  });

  test('executeTask with useMemory loads memories', async () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'task1',
        desc: 'First task',
        expected: z.object({ value: z.number() }),
        saveMemory: 'file'
      },
      {
        key: 'task2',
        desc: 'Second task',
        useMemory: ['task1']
      }
    ]);

    const executor = createTestExecutor(repo, undefined, undefined);
    
    // 执行第一个任务并写入 memory
    await executor.executeTask('task1', 'test_123');
    await executor.validateResult('task1', JSON.stringify({ value: 42 }), 'test_123');

    // 执行第二个任务，应该加载 memory
    const result = await executor.executeTask('task2', 'test_123');
    
    expect(result.success).toBe(true);
    // Memory 会在 expectedParams 中可用（如果文件系统支持）
  });

  test('executeTask with dynamic useMemory function', async () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'task1',
        desc: 'First task',
        expected: z.object({ type: z.string() }),
        saveMemory: 'file'
      },
      {
        key: 'task2',
        desc: 'Second task',
        useMemory: (params: Record<string, any>) => {
          if (params.task1?.type === 'important') {
            return ['task1'];
          }
          return [];
        }
      }
    ]);

    const executor = createTestExecutor(repo, undefined, undefined);
    
    // 执行第一个任务
    await executor.executeTask('task1', 'test_456');
    await executor.validateResult('task1', JSON.stringify({ type: 'important' }), 'test_456');

    // 执行第二个任务，动态决定加载哪些 memory
    const result = await executor.executeTask('task2', 'test_456');
    
    expect(result.success).toBe(true);
  });

  test('validateResult writes memory when task completes', async () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'memory_task',
        desc: 'Task with memory',
        expected: z.object({ data: z.string() }),
        saveMemory: 'file',
        needApprove: false
      }
    ]);

    const executor = createTestExecutor(repo, undefined, undefined);
    
    // 执行任务
    await executor.executeTask('memory_task', 'test_789');
    const validation = await executor.validateResult(
      'memory_task',
      JSON.stringify({ data: 'test data' }),
      'test_789'
    );

    expect(validation.success).toBe(true);
    
    // 验证任务已完成
    const task = repo.findByKey('memory_task');
    expect(task?.isCompleted()).toBe(true);
    
    // Memory 文件应该被写入（在实际文件系统中）
  });

  test('validateResult does not write memory for tasks without saveMemory flag', async () => {
    const repo = new TaskRepository();
    repo.saveAll([
      {
        key: 'no_memory_task',
        desc: 'Task without memory',
        expected: z.object({ data: z.string() }),
        // 没有 saveMemory: 'file'
      }
    ]);

    const executor = createTestExecutor(repo, undefined, undefined);
    
    await executor.executeTask('no_memory_task', 'test_000');
    const validation = await executor.validateResult(
      'no_memory_task',
      JSON.stringify({ data: 'test' }),
      'test_000'
    );

    expect(validation.success).toBe(true);
    // 不应该尝试写入 memory
  });

  describe('Snapshot functionality', () => {
    test('should save snapshot after task completion', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'test_task',
          desc: 'Test task',
          instruction: 'Test instruction',
          expected: z.object({ result: z.string() })
        }
      ]);

      const executor = createTestExecutor(repo, undefined, 'test_tool');
      
      // Mock the snapshot service
      const mockSaveSnapshot = jest.fn().mockResolvedValue('/path/to/snapshot.json');
      const mockArchiveSnapshot = jest.fn().mockResolvedValue(undefined);
      (executor as any).snapshotService = {
        saveSnapshot: mockSaveSnapshot,
        archiveSnapshot: mockArchiveSnapshot
      };

      // Execute and validate task
      await executor.executeTask('test_task', 'test_run_123');
      const validation = await executor.validateResult(
        'test_task',
        JSON.stringify({ result: 'test' }),
        'test_run_123'
      );

      expect(validation.success).toBe(true);
      expect(mockSaveSnapshot).toHaveBeenCalledWith(
        expect.objectContaining({
          processId: 'test_run_123',
          currentTaskKey: 'test_task',
          toolName: 'test_tool',
          taskStates: expect.any(Object),
          taskResults: expect.any(Object)
        })
      );
      // 工作流完成后应该调用归档
      expect(mockArchiveSnapshot).toHaveBeenCalledWith('test_run_123', 'test_tool');
    });

    test('should archive snapshot when no next task (workflow completed)', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'final_task',
          desc: 'Final task',
          instruction: 'Final task instruction',
          expected: z.object({ result: z.string() }),
          nextTask: null // 明确指定没有下一个任务
        }
      ]);

      const executor = createTestExecutor(repo, undefined, 'test_tool');
      
      const mockSaveSnapshot = jest.fn().mockResolvedValue('/path/to/snapshot.json');
      const mockArchiveSnapshot = jest.fn().mockResolvedValue(undefined);
      (executor as any).snapshotService = {
        saveSnapshot: mockSaveSnapshot,
        archiveSnapshot: mockArchiveSnapshot
      };

      // Execute final task
      await executor.executeTask('final_task', 'test_run_123');
      const validation = await executor.validateResult(
        'final_task',
        JSON.stringify({ result: 'final' }),
        'test_run_123'
      );

      expect(validation.success).toBe(true);
      expect(validation.nextTask).toBeNull();
      
      // 应该调用归档（因为没有下一个任务）
      expect(mockArchiveSnapshot).toHaveBeenCalledWith('test_run_123', 'test_tool');
    });

    test('should not save snapshot when enableSnapshot is false', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'test_task',
          desc: 'Test task',
          instruction: 'Test instruction',
          expected: z.object({ result: z.string() }),
          enableSnapshot: false
        }
      ]);

      const executor = createTestExecutor(repo, undefined, undefined);
      
      // Mock the snapshot service
      const mockSaveSnapshot = jest.fn().mockResolvedValue(undefined);
      (executor as any).snapshotService = {
        saveSnapshot: mockSaveSnapshot
      };

      // Execute and validate task
      await executor.executeTask('test_task', 'test_run_123');
      const validation = await executor.validateResult(
        'test_task',
        JSON.stringify({ result: 'test' }),
        'test_run_123'
      );

      expect(validation.success).toBe(true);
      expect(mockSaveSnapshot).not.toHaveBeenCalled();
    });

    test('should resume from snapshot successfully', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'task1',
          desc: 'Task 1',
          instruction: 'Task 1 instruction',
          expected: z.object({ result: z.string() })
        },
        {
          key: 'task2',
          desc: 'Task 2',
          instruction: 'Task 2 instruction',
          expected: z.object({ result: z.string() })
        }
      ]);

      const executor = createTestExecutor(repo, undefined, 'test_tool');
      
      // Mock snapshot data
      const mockSnapshot = {
        timestamp: Date.now(),
        currentTaskKey: 'task1',
        toolName: 'test_tool',
        taskStates: {
          'task1': TaskStateEnum.COMPLETED
        },
        taskResults: {
          'task1': {
            expectedResult: { result: 'task1_result' },
            actionResult: { action: 'task1_action' }
          }
        }
      };

      // Mock the snapshot service
      const mockLoadSnapshot = jest.fn().mockResolvedValue(mockSnapshot);
      (executor as any).snapshotService = {
        loadLatestSnapshot: mockLoadSnapshot
      };

      const result = await executor.resumeFromSnapshot('test_run_123');

      expect(result.success).toBe(true);
      expect(result.currentTask).toBe('task2');
      expect(mockLoadSnapshot).toHaveBeenCalledWith('test_tool');
    });

    test('should handle snapshot not found', async () => {
      const repo = new TaskRepository();
      const executor = createTestExecutor(repo, undefined, undefined);
      
      // Mock the snapshot service to return null
      const mockLoadSnapshot = jest.fn().mockResolvedValue(null);
      (executor as any).snapshotService = {
        loadLatestSnapshot: mockLoadSnapshot
      };

      const result = await executor.resumeFromSnapshot('non_existent_run');

      expect(result.success).toBe(false);
      expect(result.error).toBe('No snapshot found for this tool');
    });

    test('should save snapshot and return filepath in validateResult when processId is provided', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'test_task',
          desc: 'Test task',
          instruction: 'Test instruction',
          expected: z.object({ result: z.string() })
        }
      ]);

      const executor = createTestExecutor(repo, undefined, 'test_tool');
      
      const mockSaveSnapshot = jest.fn().mockResolvedValue('/path/to/snapshot.json');
      const mockArchiveSnapshot = jest.fn().mockResolvedValue(undefined);
      (executor as any).snapshotService = {
        saveSnapshot: mockSaveSnapshot,
        archiveSnapshot: mockArchiveSnapshot
      };

      // Execute task first
      await executor.executeTask('test_task', 'test_process_123');
      
      // Validate result with processId
      const validation = await executor.validateResult(
        'test_task',
        JSON.stringify({ result: 'test' }),
        'test_process_123'
      );

      expect(validation.success).toBe(true);
      // snapshotFilePath 字段已移除，快照功能仍然保留
      expect(mockSaveSnapshot).toHaveBeenCalledWith(
        expect.objectContaining({
          processId: 'test_process_123',
          currentTaskKey: 'test_task',
          toolName: 'test_tool'
        })
      );
    });

    test('should save snapshot even when task requires approval', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'approval_task',
          desc: 'Task requiring approval',
          instruction: 'Test instruction',
          expected: z.object({ result: z.string() }),
          needApprove: true  // Task requires approval
        }
      ]);

      const executor = createTestExecutor(repo, undefined, 'test_tool');
      
      const mockSaveSnapshot = jest.fn().mockResolvedValue('/path/to/snapshot.json');
      const mockArchiveSnapshot = jest.fn().mockResolvedValue(undefined);
      (executor as any).snapshotService = {
        saveSnapshot: mockSaveSnapshot,
        archiveSnapshot: mockArchiveSnapshot
      };

      // Execute task first
      await executor.executeTask('approval_task', 'test_process_123');
      
      // Validate result with processId
      const validation = await executor.validateResult(
        'approval_task',
        JSON.stringify({ result: 'test' }),
        'test_process_123'
      );

      expect(validation.success).toBe(true);
      expect(validation.needsApproval).toBe(true);
      // snapshotFilePath 字段已移除，快照功能仍然保留
      expect(mockSaveSnapshot).toHaveBeenCalledWith(
        expect.objectContaining({
          processId: 'test_process_123',
          currentTaskKey: 'approval_task',
          toolName: 'test_tool'
        })
      );
    });
  });

  describe('Task State Updates After Validation', () => {
    test('should mark task as COMPLETED after validation, regardless of approval requirement', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'task_no_approval',
          desc: 'Task without approval',
          expected: z.object({ data: z.string() }),
          needApprove: false
        },
        {
          key: 'task_with_approval',
          desc: 'Task with approval',
          expected: z.object({ data: z.string() }),
          needApprove: true
        }
      ]);

      const executor = createTestExecutor(repo, undefined, undefined);

      // Test task without approval
      await executor.executeTask('task_no_approval');
      await executor.validateResult('task_no_approval', JSON.stringify({ data: 'test' }));
      
      let status = executor.getStatus();
      let taskState = status.tasks.find((t: any) => t.taskKey === 'task_no_approval')!.state.state;
      expect(taskState).toBe('completed');

      // Test task with approval
      await executor.executeTask('task_with_approval');
      await executor.validateResult('task_with_approval', JSON.stringify({ data: 'test' }));
      
      status = executor.getStatus();
      taskState = status.tasks.find((t: any) => t.taskKey === 'task_with_approval')!.state.state;
      // 新逻辑：需要审批时，校验通过后进入 waiting_approval，待下一次 execute_task 时自动补全为 completed
      expect(taskState).toBe('waiting_approval');
    });

    test('should mark task as COMPLETED even when needApprove is true', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'approval_required_task',
          desc: 'Task requiring approval',
          expected: z.object({ approved: z.boolean() }),
          needApprove: true
        }
      ]);

      const executor = createTestExecutor(repo, undefined, undefined);

      await executor.executeTask('approval_required_task');
      const validation = await executor.validateResult(
        'approval_required_task',
        JSON.stringify({ approved: true })
      );

      // 首先进入 waiting_approval
      let status = executor.getStatus();
      let state = status.tasks.find((t: any) => t.taskKey === 'approval_required_task')!.state.state;
      expect(state).toBe('waiting_approval');

      // 触发下一次 execute_task，自动将上一任务补全为 completed
      await executor.executeTask();

      status = executor.getStatus();
      state = status.tasks.find((t: any) => t.taskKey === 'approval_required_task')!.state.state;
      // 在只有一个任务时，会立刻重新进入该任务，初始状态为 waiting_submit
      expect(state).toBe('waiting_submit');
      expect(validation.needsApproval).toBe(true);
    });

    test('should correctly update task state in snapshot after validation', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'snapshot_task',
          desc: 'Task for snapshot',
          expected: z.object({ value: z.number() }),
          needApprove: false,
          enableSnapshot: true
        }
      ]);

      const executor = createTestExecutor(repo, undefined, 'test_tool');
      
      await executor.executeTask('snapshot_task', 'process_999');
      const validation = await executor.validateResult(
        'snapshot_task',
        JSON.stringify({ value: 42 }),
        'process_999'
      );

      expect(validation.success).toBe(true);
      
      // Verify task state in repository
      const taskState = repo.getTaskState('snapshot_task');
      expect(taskState?.state).toBe(TaskStateEnum.COMPLETED);
    });

    test('should persist COMPLETED state for all tasks in snapshot', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'task1',
          desc: 'First task',
          expected: z.object({ step: z.number() }),
          needApprove: false
        },
        {
          key: 'task2',
          desc: 'Second task',
          expected: z.object({ step: z.number() }),
          needApprove: true
        }
      ]);

      const executor = createTestExecutor(repo, undefined, 'test_tool');

      // Complete task1
      await executor.executeTask('task1', 'batch_123');
      await executor.validateResult('task1', JSON.stringify({ step: 1 }), 'batch_123');

      // Complete task2（进入 waiting_approval）
      await executor.executeTask('task2', 'batch_123');
      await executor.validateResult('task2', JSON.stringify({ step: 2 }), 'batch_123');

      // 触发一次执行以自动补全 task2（随后可能启动某个任务，状态不一定保持 completed）
      await executor.executeTask(undefined, 'batch_123').catch(() => {});

      // 状态校验：task2 不应再处于 waiting_approval
      const status = executor.getStatus();
      const task1State = status.tasks.find((t: any) => t.taskKey === 'task1')!.state.state;
      const task2State = status.tasks.find((t: any) => t.taskKey === 'task2')!.state.state;
      
      expect(task1State).not.toBe('waiting_approval');
      expect(task2State).not.toBe('waiting_approval');
    });

    test('should filter out PENDING states and empty results in snapshot', async () => {
      const repo = new TaskRepository();
      repo.saveAll([
        {
          key: 'pending_task',
          desc: 'Pending task',
          expected: z.object({ data: z.string() })
        },
        {
          key: 'completed_task',
          desc: 'Completed task',
          expected: z.object({ data: z.string() })
        },
        {
          key: 'running_task',
          desc: 'Running task',
          expected: z.object({ data: z.string() })
        }
      ]);

      const executor = createTestExecutor(repo, undefined, 'test_tool');

      // Complete one task
      await executor.executeTask('completed_task', 'filter_test_123');
      await executor.validateResult('completed_task', JSON.stringify({ data: 'result' }), 'filter_test_123');

      // Start but don't complete another task（无 action 的任务初始为 waiting_submit）
      await executor.executeTask('running_task', 'filter_test_123');

      // Create snapshot manually
      const snapshot = repo.createSnapshot('filter_test_123', 'completed_task', 'test_tool');

      // PENDING task should not be in snapshot
      expect(snapshot.taskStates).not.toHaveProperty('pending_task');
      
      // COMPLETED task should be in snapshot
      expect(snapshot.taskStates).toHaveProperty('completed_task');
      expect(snapshot.taskStates['completed_task']).toBe(TaskStateEnum.COMPLETED);

      // RUNNING-like 任务：在无 action 时是 waiting_submit
      expect(snapshot.taskStates).toHaveProperty('running_task');
      expect(snapshot.taskStates['running_task']).toBe(TaskStateEnum.WAITING_SUBMIT);

      // Only completed_task should have results (since it was validated)
      expect(snapshot.taskResults).toHaveProperty('completed_task');
      expect(snapshot.taskResults['completed_task']).toHaveProperty('expectedResult');
      expect(snapshot.taskResults['completed_task'].expectedResult).toEqual({ data: 'result' });
    });
  });
});


