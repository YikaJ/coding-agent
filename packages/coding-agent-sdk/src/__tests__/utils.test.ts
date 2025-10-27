import { getSafeWorkingDir } from '../core/utils.js';
import { homedir } from 'os';

// Mock process.cwd
const originalCwd = process.cwd;

describe('getSafeWorkingDir', () => {
    afterEach(() => {
        // 恢复原始的 process.cwd
        process.cwd = originalCwd;
    });

    it('should use normal cwd when not root directory', () => {
        const mockCwd = '/some/normal/path';
        process.cwd = jest.fn().mockReturnValue(mockCwd);

        const result = getSafeWorkingDir('.coding-agent/snapshots');
        expect(result).toBe('/some/normal/path/.coding-agent/snapshots');
    });

    it('should use home directory when cwd is root (/)', () => {
        const mockCwd = '/';
        process.cwd = jest.fn().mockReturnValue(mockCwd);

        const result = getSafeWorkingDir('.coding-agent/snapshots');
        const expected = `${homedir()}/.coding-agent/snapshots`;
        expect(result).toBe(expected);
    });

    it('should use home directory when cwd is Windows root (C:\\)', () => {
        const mockCwd = 'C:\\';
        process.cwd = jest.fn().mockReturnValue(mockCwd);

        const result = getSafeWorkingDir('.coding-agent/snapshots');
        const expected = `${homedir()}/.coding-agent/snapshots`;
        expect(result).toBe(expected);
    });

    it('should use home directory when cwd is Windows root without backslash (C:)', () => {
        const mockCwd = 'C:';
        process.cwd = jest.fn().mockReturnValue(mockCwd);

        const result = getSafeWorkingDir('.coding-agent/snapshots');
        const expected = `${homedir()}/.coding-agent/snapshots`;
        expect(result).toBe(expected);
    });

    it('should handle different sub paths correctly', () => {
        const mockCwd = '/';
        process.cwd = jest.fn().mockReturnValue(mockCwd);

        const result1 = getSafeWorkingDir('.coding-agent/memories');
        const expected1 = `${homedir()}/.coding-agent/memories`;
        expect(result1).toBe(expected1);

        const result2 = getSafeWorkingDir('.coding-agent/debug.log');
        const expected2 = `${homedir()}/.coding-agent/debug.log`;
        expect(result2).toBe(expected2);
    });
});

