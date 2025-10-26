import { promises as fs } from 'fs';
import { join, resolve } from 'path';
import { SnapshotService } from '../core/SnapshotService.js';
import { TaskSnapshot, TaskStateEnum } from '../core/types.js';
import { Logger } from '../core/Logger.js';

// Mock fs module
jest.mock('fs', () => ({
    promises: {
        writeFile: jest.fn(),
        readFile: jest.fn(),
        access: jest.fn(),
        unlink: jest.fn(),
        mkdir: jest.fn(),
        readdir: jest.fn()
    }
}));

describe('SnapshotService', () => {
    let snapshotService: SnapshotService;
    let mockLogger: Logger;
    const testRunId = 'test-run-123';
    const testToolName = 'test_tool';
    const testSnapshot: TaskSnapshot = {
        runId: testRunId,
        timestamp: Date.now(),
        currentTaskKey: 'test-task',
        toolName: testToolName,
        taskStates: {
            'test-task': TaskStateEnum.COMPLETED
        },
        taskResults: {
            'test-task': {
                expectedResult: { result: 'test' },
                actionResult: { action: 'completed' }
            }
        }
    };

    beforeEach(() => {
        mockLogger = new Logger();
        snapshotService = new SnapshotService('.test-snapshots', mockLogger);
        jest.clearAllMocks();
    });

    describe('saveSnapshot', () => {
        it('should save snapshot to file', async () => {
            const mockWriteFile = fs.writeFile as jest.MockedFunction<typeof fs.writeFile>;
            const mockMkdir = fs.mkdir as jest.MockedFunction<typeof fs.mkdir>;

            await snapshotService.saveSnapshot(testSnapshot);

            expect(mockMkdir).toHaveBeenCalledWith(
                expect.stringContaining('.test-snapshots'),
                { recursive: true }
            );
            expect(mockWriteFile).toHaveBeenCalledWith(
                expect.stringContaining(`test_tool.json`),
                JSON.stringify(testSnapshot, null, 2),
                'utf-8'
            );
        });

        it('should throw error when save fails', async () => {
            const mockWriteFile = fs.writeFile as jest.MockedFunction<typeof fs.writeFile>;
            mockWriteFile.mockRejectedValue(new Error('Write failed'));

            await expect(snapshotService.saveSnapshot(testSnapshot))
                .rejects.toThrow('Failed to save snapshot: Write failed');
        });
    });

    describe('loadLatestSnapshot', () => {
        it('should load snapshot from file by toolName', async () => {
            const mockReadFile = fs.readFile as jest.MockedFunction<typeof fs.readFile>;
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            
            mockReadDir.mockResolvedValue(['20251026143000_test_tool.json'] as any);
            mockReadFile.mockResolvedValue(JSON.stringify(testSnapshot));

            const result = await snapshotService.loadLatestSnapshot(testToolName);

            expect(mockReadDir).toHaveBeenCalled();
            expect(result).toEqual(testSnapshot);
        });

        it('should return null when file does not exist', async () => {
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            mockReadDir.mockResolvedValue([]);

            const result = await snapshotService.loadLatestSnapshot(testToolName);

            expect(result).toBeNull();
        });

        it('should return null when read fails', async () => {
            const mockReadFile = fs.readFile as jest.MockedFunction<typeof fs.readFile>;
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            
            mockReadDir.mockResolvedValue(['20251026143000_test_tool.json'] as any);
            mockReadFile.mockRejectedValue(new Error('Read failed'));

            const result = await snapshotService.loadLatestSnapshot(testToolName);

            expect(result).toBeNull();
        });
    });

    describe('listSnapshots', () => {
        it('should return snapshot list by toolName', async () => {
            const mockReadFile = fs.readFile as jest.MockedFunction<typeof fs.readFile>;
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            
            mockReadDir.mockResolvedValue(['20251026143000_test_tool.json'] as any);
            mockReadFile.mockResolvedValue(JSON.stringify(testSnapshot));

            const result = await snapshotService.listSnapshots(testToolName);

            expect(result).toEqual([testSnapshot]);
        });

        it('should return empty array when no snapshot exists', async () => {
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            mockReadDir.mockResolvedValue([]);

            const result = await snapshotService.listSnapshots(testToolName);

            expect(result).toEqual([]);
        });
    });

    describe('getSnapshotDir', () => {
        it('should return snapshot directory path', () => {
            const dir = snapshotService.getSnapshotDir();
            expect(dir).toContain('.test-snapshots');
        });
    });
});
