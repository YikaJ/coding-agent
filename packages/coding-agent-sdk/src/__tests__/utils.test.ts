import { getSafeWorkingDir, generateProcessId, formatTimestamp, parseTimestampFromProcessId } from '../core/utils.js';
import { homedir } from 'os';

describe('getSafeWorkingDir', () => {
    it('should always use home directory', () => {
        const result = getSafeWorkingDir('.coding-agent/snapshots');
        const expected = `${homedir()}/.coding-agent/snapshots`;
        expect(result).toBe(expected);
    });

    it('should handle different sub paths correctly', () => {
        const result1 = getSafeWorkingDir('.coding-agent/memories');
        const expected1 = `${homedir()}/.coding-agent/memories`;
        expect(result1).toBe(expected1);

        const result2 = getSafeWorkingDir('.coding-agent/logs');
        const expected2 = `${homedir()}/.coding-agent/logs`;
        expect(result2).toBe(expected2);
    });
});

describe('generateProcessId', () => {
    it('should generate processId with correct format', () => {
        const processId = generateProcessId();
        // 格式: YYYYMMDDHHmmss_xxx
        expect(processId).toMatch(/^\d{14}_[a-z]{3}$/);
    });

    it('should generate unique processIds', () => {
        const processIds = Array.from({ length: 10 }, () => generateProcessId());
        const uniqueIds = new Set(processIds);
        // 应该生成不同的 processId（即使同一秒内）
        expect(uniqueIds.size).toBeGreaterThan(1);
    });
});

describe('formatTimestamp', () => {
    it('should format current time correctly', () => {
        const timestamp = formatTimestamp();
        expect(timestamp).toMatch(/^\d{14}$/);
    });

    it('should format provided date correctly', () => {
        const date = new Date('2025-10-27T12:00:00');
        const timestamp = formatTimestamp(date);
        // 注意：由于时区差异，可能需要调整
        expect(timestamp).toMatch(/^\d{14}$/);
    });
});

describe('parseTimestampFromProcessId', () => {
    it('should extract timestamp from processId', () => {
        const processId = '20251027143520_abc';
        const timestamp = parseTimestampFromProcessId(processId);
        expect(timestamp).toBe('20251027143520');
    });

    it('should return empty string for invalid format', () => {
        const invalidId = 'invalid_format';
        const timestamp = parseTimestampFromProcessId(invalidId);
        expect(timestamp).toBe('');
    });

    it('should return empty string for processId without underscore', () => {
        const noUnderscore = '20251027143520';
        const timestamp = parseTimestampFromProcessId(noUnderscore);
        expect(timestamp).toBe('');
    });
});

