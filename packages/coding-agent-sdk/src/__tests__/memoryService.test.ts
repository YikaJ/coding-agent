import { MemoryService } from '../core/MemoryService.js';
import { MemoryContent } from '../core/types.js';
import { promises as fs } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { Logger } from '../core/Logger.js';

describe('MemoryService', () => {
  const baseDir = join(
    homedir(),
    '.test-coding-agent',
    'sdk-tests',
    `${Date.now()}_${Math.random().toString(36).slice(2)}`
  );
  const testMemoryDir = join(baseDir, 'memories');
  const testLogDir = join(baseDir, 'logs');
  let memoryService: MemoryService;

  beforeEach(() => {
    const testLogger = new Logger('test_memory_service', testLogDir);
    memoryService = new MemoryService(testMemoryDir, testLogger);
  });

  afterEach(async () => {
    // 清理测试目录
    try {
      await fs.rm(baseDir, { recursive: true, force: true });
    } catch (error) {
      // 忽略错误
    }
  });

  describe('writeMemory', () => {
    test('should write memory file with correct structure', async () => {
      const memoryContent: MemoryContent = {
        taskKey: 'test_task',
        description: 'Test task description',
        executedAt: '2025-10-10T10:00:00.000Z',
        status: 'completed',
        context: { prevTask: { data: 'test' } },
        instruction: 'Do something',
        template: 'Test template',
        result: { success: true, value: 42 },
        validationSchema: { type: 'object' },
        prompt: 'Test prompt'
      };

      await memoryService.writeMemory(memoryContent, '123');

      // 验证文件是否创建
      const filename = 'test_task_123.md';
      const filepath = join(testMemoryDir, filename);
      const exists = await fs.access(filepath).then(() => true).catch(() => false);
      
      expect(exists).toBe(true);

      // 读取并验证内容
      const content = await fs.readFile(filepath, 'utf-8');
      expect(content).toContain('# Task Memory: test_task');
      expect(content).toContain('Test task description');
      expect(content).toContain('"success": true');
      expect(content).toContain('"value": 42');
    });

    test('should create directory if it does not exist', async () => {
      const memoryContent: MemoryContent = {
        taskKey: 'test_task',
        description: 'Test',
        executedAt: '2025-10-10T10:00:00.000Z',
        status: 'completed',
        context: {},
        instruction: 'Do something',
        result: { data: 'test' }
      };

      await memoryService.writeMemory(memoryContent, '456');

      const dirExists = await fs.access(testMemoryDir).then(() => true).catch(() => false);
      expect(dirExists).toBe(true);
    });
  });

  describe('loadMemories', () => {
    test('should load and parse memory files', async () => {
      // 先写入一个 memory
      const memoryContent: MemoryContent = {
        taskKey: 'task1',
        description: 'Task 1',
        executedAt: '2025-10-10T10:00:00.000Z',
        status: 'completed',
        context: { prev: { id: 1 } },
        instruction: 'Execute task 1',
        result: { output: 'result1' }
      };

      await memoryService.writeMemory(memoryContent, '789');

      // 加载 memory
      const memories = await memoryService.loadMemories(['task1'], '789');

      expect(memories).toHaveProperty('task1');
      expect(memories.task1.taskKey).toBe('task1');
      expect(memories.task1.description).toBe('Task 1');
      expect(memories.task1.result).toEqual({ output: 'result1' });
    });

    test('should load multiple memories', async () => {
      const memory1: MemoryContent = {
        taskKey: 'task1',
        description: 'Task 1',
        executedAt: '2025-10-10T10:00:00.000Z',
        status: 'completed',
        context: {},
        instruction: 'Do 1',
        result: { value: 1 }
      };

      const memory2: MemoryContent = {
        taskKey: 'task2',
        description: 'Task 2',
        executedAt: '2025-10-10T10:05:00.000Z',
        status: 'completed',
        context: {},
        instruction: 'Do 2',
        result: { value: 2 }
      };

      await memoryService.writeMemory(memory1, '111');
      await memoryService.writeMemory(memory2, '111');

      const memories = await memoryService.loadMemories(['task1', 'task2'], '111');

      expect(Object.keys(memories)).toHaveLength(2);
      expect(memories.task1.result.value).toBe(1);
      expect(memories.task2.result.value).toBe(2);
    });

    test('should return empty object for non-existent memory', async () => {
      const memories = await memoryService.loadMemories(['nonexistent'], '999');

      expect(memories).toEqual({});
    });

    test('should skip failed memory loads and continue with others', async () => {
      const memory1: MemoryContent = {
        taskKey: 'task1',
        description: 'Task 1',
        executedAt: '2025-10-10T10:00:00.000Z',
        status: 'completed',
        context: {},
        instruction: 'Do 1',
        result: { value: 1 }
      };

      await memoryService.writeMemory(memory1, '222');

      // 请求存在和不存在的 memory
      const memories = await memoryService.loadMemories(['task1', 'nonexistent'], '222');

      expect(memories).toHaveProperty('task1');
      expect(memories).not.toHaveProperty('nonexistent');
    });
  });

  describe('runId isolation', () => {
    test('should isolate memories by runId', async () => {
      const memory1: MemoryContent = {
        taskKey: 'task1',
        description: 'Run 1',
        executedAt: '2025-10-10T10:00:00.000Z',
        status: 'completed',
        context: {},
        instruction: 'Do 1',
        result: { runId: 'aaa' }
      };

      const memory2: MemoryContent = {
        taskKey: 'task1',
        description: 'Run 2',
        executedAt: '2025-10-10T11:00:00.000Z',
        status: 'completed',
        context: {},
        instruction: 'Do 1',
        result: { runId: 'bbb' }
      };

      await memoryService.writeMemory(memory1, 'aaa');
      await memoryService.writeMemory(memory2, 'bbb');

      // 等待文件系统稳定
      await new Promise(resolve => setTimeout(resolve, 50));

      // 加载 aaa 的 memory
      const memoriesA = await memoryService.loadMemories(['task1'], 'aaa');
      expect(memoriesA.task1.result.runId).toBe('aaa');

      // 加载 bbb 的 memory
      const memoriesB = await memoryService.loadMemories(['task1'], 'bbb');
      expect(memoriesB.task1.result.runId).toBe('bbb');
    });
  });

  describe('getMemoryDir', () => {
    test('should return configured memory directory as absolute path', () => {
      const dir = memoryService.getMemoryDir();
      expect(dir).toContain('.test-coding-agent');
      expect(dir.endsWith('memories')).toBe(true);
      expect(dir.startsWith('/')).toBe(true); // 应该是绝对路径
    });
  });
});

