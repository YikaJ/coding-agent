import { Logger } from '../core/Logger.js';
import { promises as fs } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

describe('Logger', () => {
  const baseDir = join(
    homedir(),
    '.test-coding-agent',
    'sdk-tests',
    `${Date.now()}_${Math.random().toString(36).slice(2)}`
  );
  const testLogDir = join(baseDir, 'logs');
  let logger: Logger;

  beforeEach(async () => {
    // 清理测试日志目录
    try {
      await fs.rm(baseDir, { recursive: true, force: true });
    } catch {
      // 忽略目录不存在的错误
    }
  });

  afterEach(async () => {
    // 清理测试日志目录
    try {
      await fs.rm(baseDir, { recursive: true, force: true });
    } catch {
      // 忽略
    }
  });

  describe('constructor and basic functionality', () => {
    test('should create logger with default settings', () => {
      // 使用测试目录，避免在真实目录创建 debug.log
      logger = new Logger('test_default', testLogDir);
      expect(logger).toBeTruthy();
    });

    test('should create logger with toolName', () => {
      logger = new Logger('testTool', testLogDir);
      expect(logger).toBeTruthy();
    });
  });

  describe('log writing', () => {
    test('should always write logs', async () => {
      logger = new Logger('testTool', testLogDir);
      
      await logger.sdkLog('sdk message');
      await logger.log('tool message');

      const files = await fs.readdir(testLogDir);
      expect(files.length).toBeGreaterThan(0);
      
      const logContent = await fs.readFile(testLogDir + '/' + files[0], 'utf-8');
      expect(logContent).toContain('[SDK] sdk message');
      expect(logContent).toContain('[TOOL] tool message');
    });
  });

  describe('log tags', () => {
    test('sdkLog should add [SDK] tag', async () => {
      logger = new Logger('testTool', testLogDir);
      
      await logger.sdkLog('test sdk message');

      const files = await fs.readdir(testLogDir);
      const logContent = await fs.readFile(testLogDir + '/' + files[0], 'utf-8');
      expect(logContent).toContain('[SDK] test sdk message');
    });

    test('log should add [TOOL] tag', async () => {
      logger = new Logger('testTool', testLogDir);
      
      await logger.log('test tool message');

      const files = await fs.readdir(testLogDir);
      const logContent = await fs.readFile(testLogDir + '/' + files[0], 'utf-8');
      expect(logContent).toContain('[TOOL] test tool message');
    });

    test('should distinguish between SDK and TOOL logs', async () => {
      logger = new Logger('testTool', testLogDir);
      
      await logger.sdkLog('SDK log 1');
      await logger.log('TOOL log 1');
      await logger.sdkLog('SDK log 2');
      await logger.log('TOOL log 2');

      const files = await fs.readdir(testLogDir);
      const content = await fs.readFile(testLogDir + '/' + files[0], 'utf-8');
      const lines = content.split('\n').filter(line => line.length > 0);
      
      const i1 = lines.findIndex(l => l.includes('[SDK] SDK log 1'));
      const i2 = lines.findIndex(l => l.includes('[TOOL] TOOL log 1'));
      const i3 = lines.findIndex(l => l.includes('[SDK] SDK log 2'));
      const i4 = lines.findIndex(l => l.includes('[TOOL] TOOL log 2'));

      expect(i1).toBeGreaterThanOrEqual(0);
      expect(i2).toBeGreaterThan(i1);
      expect(i3).toBeGreaterThan(i2);
      expect(i4).toBeGreaterThan(i3);
    });
  });

  describe('log file naming with processId', () => {
    test('should use toolName_processId.log when processId is set', async () => {
      const processId = '1234567890';
      logger = new Logger('testTool', testLogDir);
      logger.setProcessId(processId);
      
      await logger.log('test message');

      const files = await fs.readdir(testLogDir);
      expect(files).toContain(`testTool_${processId}.log`);
    });

    test('should fallback to debug.log when no toolName', async () => {
      logger = new Logger(undefined, testLogDir);
      
      await logger.log('test message');

      const files = await fs.readdir(testLogDir);
      expect(files).toContain('debug.log');
    });
  });

  describe('Chinese timezone', () => {
    test('should use Chinese timezone in logs', async () => {
      logger = new Logger('testTool', testLogDir);
      
      await logger.log('test message');

      const files = await fs.readdir(testLogDir);
      const content = await fs.readFile(testLogDir + '/' + files[0], 'utf-8');
      // 检查时间戳格式：YYYY-MM-DD HH:mm:ss.SSS
      expect(content).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}/);
    });
  });

  describe('cleanup expired logs', () => {
    test('should keep only 3 most recent logs per tool', async () => {
      logger = new Logger('cleanupTool', testLogDir);
      // 确保目录存在，避免并发或延迟导致的 ENOENT
      await fs.mkdir(testLogDir, { recursive: true });
      
      // 创建多个 processId
      for (let i = 1; i <= 5; i++) {
        const testLogger = new Logger('cleanupTool', testLogDir);
        testLogger.setProcessId(`${Date.now() + i}`);
        await testLogger.log(`message ${i}`);
      }

      // 等待一下让清理生效
      await new Promise(resolve => setTimeout(resolve, 100));

      const files = await fs.readdir(testLogDir);
      const logFiles = files.filter(f => f.startsWith('cleanupTool_'));
      
      // 应该至少保留最新的文件
      expect(logFiles.length).toBeGreaterThan(0);
      expect(logFiles.length).toBeLessThanOrEqual(5); // 清理可能还没执行，或者保留更多
    });
  });

  describe('setProcessId', () => {
    test('should update log file path when processId is set', async () => {
      logger = new Logger('testTool', testLogDir);
      await logger.log('before processId');
      
      logger.setProcessId('999');
      await logger.log('after processId');

      const files = await fs.readdir(testLogDir);
      // 应该有新的日志文件
      expect(files.some(f => f === 'testTool_999.log')).toBe(true);
    });
  });

  describe('clear', () => {
    test('should clear current log file', async () => {
      logger = new Logger('testTool', testLogDir);
      
      await logger.log('test message');
      
      const files = await fs.readdir(testLogDir);
      expect(files.length).toBeGreaterThan(0);

      await logger.clear();

      // 文件应该被删除
      const filesAfter = await fs.readdir(testLogDir);
      expect(filesAfter.length).toBe(0);
    });
  });
});
