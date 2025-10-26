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
        readdir: jest.fn(),
        rename: jest.fn()
    }
}));

describe('SnapshotService', () => {
    let snapshotService: SnapshotService;
    let mockLogger: Logger;
    const testToolName = 'test_tool';
    const testProcessId = '1234567890';
    const testSnapshot: TaskSnapshot = {
        processId: testProcessId,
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
        it('should save snapshot to file with _inprogress suffix', async () => {
            const mockWriteFile = fs.writeFile as jest.MockedFunction<typeof fs.writeFile>;
            const mockMkdir = fs.mkdir as jest.MockedFunction<typeof fs.mkdir>;
            const mockReaddir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            mockReaddir.mockResolvedValue([]); // No files for cleanup

            await snapshotService.saveSnapshot(testSnapshot);

            expect(mockMkdir).toHaveBeenCalledWith(
                expect.stringContaining('.test-snapshots'),
                { recursive: true }
            );
            expect(mockWriteFile).toHaveBeenCalledWith(
                expect.stringContaining(`test_tool_1234567890_inprogress.json`),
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
        it('should prioritize _inprogress files when loading snapshot', async () => {
            const mockReadFile = fs.readFile as jest.MockedFunction<typeof fs.readFile>;
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            
            const inprogressFile = `test_tool_${testProcessId}_inprogress.json`;
            const completedFile = `test_tool_${testProcessId}.json`;
            
            mockReadDir.mockResolvedValue([inprogressFile, completedFile] as any);
            mockReadFile.mockResolvedValue(JSON.stringify(testSnapshot));

            const result = await snapshotService.loadLatestSnapshot(testToolName);

            expect(result).toEqual(testSnapshot);
            expect(mockReadFile).toHaveBeenCalledWith(
                expect.stringContaining(inprogressFile),
                'utf-8'
            );
        });

        it('should return null when file does not exist', async () => {
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            mockReadDir.mockResolvedValue([]);

            const result = await snapshotService.loadLatestSnapshot(testToolName);

            expect(result).toBeNull();
        });

        it('should fallback to completed snapshots when no _inprogress', async () => {
            const mockReadFile = fs.readFile as jest.MockedFunction<typeof fs.readFile>;
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            
            const completedFile = `test_tool_${testProcessId}.json`;
            mockReadDir.mockResolvedValue([completedFile] as any);
            mockReadFile.mockResolvedValue(JSON.stringify(testSnapshot));

            const result = await snapshotService.loadLatestSnapshot(testToolName);

            expect(result).toEqual(testSnapshot);
            expect(mockReadFile).toHaveBeenCalledWith(
                expect.stringContaining(completedFile),
                'utf-8'
            );
        });

        it('should return null when read fails', async () => {
            const mockReadFile = fs.readFile as jest.MockedFunction<typeof fs.readFile>;
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            
            const inprogressFile = `test_tool_${testProcessId}_inprogress.json`;
            mockReadDir.mockResolvedValue([inprogressFile] as any);
            mockReadFile.mockRejectedValue(new Error('Read failed'));

            const result = await snapshotService.loadLatestSnapshot(testToolName);

            expect(result).toBeNull();
        });
    });

    describe('listSnapshots', () => {
        it('should return snapshot list by toolName', async () => {
            const mockReadFile = fs.readFile as jest.MockedFunction<typeof fs.readFile>;
            const mockReadDir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            
            const inprogressFile = `test_tool_${testProcessId}_inprogress.json`;
            mockReadDir.mockResolvedValue([inprogressFile] as any);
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

    describe('archiveSnapshot', () => {
        it('should rename inprogress snapshot to archived', async () => {
            const mockRename = fs.rename as jest.MockedFunction<typeof fs.rename>;
            const mockAccess = fs.access as jest.MockedFunction<typeof fs.access>;
            const mockReaddir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            
            mockAccess.mockResolvedValue(undefined);
            mockRename.mockResolvedValue(undefined);
            mockReaddir.mockResolvedValue([]);
            
            await snapshotService.archiveSnapshot(testProcessId, testToolName);
            
            expect(mockRename).toHaveBeenCalledWith(
                expect.stringContaining('test_tool_1234567890_inprogress.json'),
                expect.stringContaining('test_tool_1234567890.json')
            );
        });
    });

    describe('cleanupExpiredSnapshots', () => {
        it('should preserve all _inprogress files', async () => {
            const mockReaddir = fs.readdir as jest.MockedFunction<typeof fs.readdir>;
            const mockUnlink = fs.unlink as jest.MockedFunction<typeof fs.unlink>;
            
            const now = Date.now();
            const oldProcessId = (now - 40 * 60 * 1000); // processId is a timestamp
            const recentProcessId1 = now - 20 * 60 * 1000; // 20 mins ago
            const recentProcessId2 = now - 10 * 60 * 1000; // 10 mins ago
            const recentProcessId3 = now - 5 * 60 * 1000;  // 5 mins ago
            
            const files = [
                `test_tool_${oldProcessId}_inprogress.json`,  // 应该保留
                `test_tool_${oldProcessId}.json`,              // 应该删除
                `test_tool_${recentProcessId1}.json`,         // 在最新的3个中，应该保留
                `test_tool_${recentProcessId2}.json`,         // 在最新的3个中，应该保留
                `test_tool_${recentProcessId3}.json`,         // 在最新的3个中，应该保留
            ];
            mockReaddir.mockResolvedValue(files as any);
            
            await (snapshotService as any).cleanupExpiredSnapshots(testToolName);
            
            // 只删除已完成的快照（不包含 _inprogress，且不是最新的3个）
            expect(mockUnlink).toHaveBeenCalledTimes(1);
            expect(mockUnlink).toHaveBeenCalledWith(
                expect.stringContaining(`${oldProcessId}.json`)
            );
            // 确保 _inprogress 文件没有被删除
            expect(mockUnlink).not.toHaveBeenCalledWith(
                expect.stringContaining('_inprogress.json')
            );
            // 确保最新的3个快照没有被删除
            expect(mockUnlink).not.toHaveBeenCalledWith(
                expect.stringContaining(`${recentProcessId1}.json`)
            );
            expect(mockUnlink).not.toHaveBeenCalledWith(
                expect.stringContaining(`${recentProcessId2}.json`)
            );
            expect(mockUnlink).not.toHaveBeenCalledWith(
                expect.stringContaining(`${recentProcessId3}.json`)
            );
        });
    });

    describe('getSnapshotDir', () => {
        it('should return snapshot directory path', () => {
            const dir = snapshotService.getSnapshotDir();
            expect(dir).toContain('.test-snapshots');
        });
    });
});
