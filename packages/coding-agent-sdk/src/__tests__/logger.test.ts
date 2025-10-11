import { Logger } from '../core/Logger.js';
import { promises as fs } from 'fs';

describe('Logger', () => {
  const testLogFile = '.test-coding-agent/test.log';
  let logger: Logger;

  beforeEach(async () => {
    // 清理测试日志文件
    try {
      await fs.unlink(testLogFile);
    } catch {
      // 忽略文件不存在的错误
    }
  });

  afterEach(async () => {
    // 清理测试日志文件
    try {
      await fs.unlink(testLogFile);
    } catch {
      // 忽略
    }
  });

  describe('verbose mode', () => {
    test('should not write logs when verbose is false', async () => {
      logger = new Logger(testLogFile, false);
      
      await logger.sdkLog('test message');
      await logger.log('tool message');

      // 文件不应该存在
      const exists = await fs.access(testLogFile).then(() => true).catch(() => false);
      expect(exists).toBe(false);
    });

    test('should write logs when verbose is true', async () => {
      logger = new Logger(testLogFile, true);
      
      await logger.sdkLog('sdk message');
      await logger.log('tool message');

      // 文件应该存在
      const exists = await fs.access(testLogFile).then(() => true).catch(() => false);
      expect(exists).toBe(true);

      // 读取内容
      const content = await fs.readFile(testLogFile, 'utf-8');
      expect(content).toContain('[SDK] sdk message');
      expect(content).toContain('[TOOL] tool message');
    });
  });

  describe('log tags', () => {
    test('sdkLog should add [SDK] tag', async () => {
      logger = new Logger(testLogFile, true);
      
      await logger.sdkLog('test sdk message');

      const content = await fs.readFile(testLogFile, 'utf-8');
      expect(content).toContain('[SDK] test sdk message');
      expect(content).not.toContain('[TOOL]');
    });

    test('log should add [TOOL] tag', async () => {
      logger = new Logger(testLogFile, true);
      
      await logger.log('test tool message');

      const content = await fs.readFile(testLogFile, 'utf-8');
      expect(content).toContain('[TOOL] test tool message');
      expect(content).not.toContain('[SDK]');
    });

    test('should distinguish between SDK and TOOL logs', async () => {
      logger = new Logger(testLogFile, true);
      
      await logger.sdkLog('SDK log 1');
      await logger.log('TOOL log 1');
      await logger.sdkLog('SDK log 2');
      await logger.log('TOOL log 2');

      const content = await fs.readFile(testLogFile, 'utf-8');
      const lines = content.split('\n').filter(line => line.length > 0);
      
      expect(lines[0]).toContain('[SDK] SDK log 1');
      expect(lines[1]).toContain('[TOOL] TOOL log 1');
      expect(lines[2]).toContain('[SDK] SDK log 2');
      expect(lines[3]).toContain('[TOOL] TOOL log 2');
    });
  });

  describe('clear', () => {
    test('should clear log file', async () => {
      logger = new Logger(testLogFile, true);
      
      await logger.log('test message');
      
      const existsBefore = await fs.access(testLogFile).then(() => true).catch(() => false);
      expect(existsBefore).toBe(true);

      await logger.clear();

      const existsAfter = await fs.access(testLogFile).then(() => true).catch(() => false);
      expect(existsAfter).toBe(false);
    });
  });
});


