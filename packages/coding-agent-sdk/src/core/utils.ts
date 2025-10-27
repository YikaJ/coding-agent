import { homedir } from 'os';
import { resolve } from 'path';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * 获取安全的工作目录
 * 始终使用用户目录作为基准目录
 * 
 * @param subPath 子路径（相对于用户目录）
 * @returns 完整路径
 */
export function getSafeWorkingDir(subPath: string): string {
    // 直接使用用户目录
    const userDir = homedir();
    return resolve(userDir, subPath);
}

/**
 * 生成 processId
 * 格式: YYYYMMDDHHmmss_xxx
 * - 前14位为可读的时间戳
 * - 后3位为随机字母，避免并发冲突
 * 
 * @returns 格式化的 processId
 */
export function generateProcessId(): string {
    // 使用中国时区生成时间戳
    const timestamp = dayjs().tz('Asia/Shanghai').format('YYYYMMDDHHmmss');
    
    // 生成3位随机字母后缀
    const randomChars = 'abcdefghijklmnopqrstuvwxyz';
    const suffix = Array.from({ length: 3 }, () => 
        randomChars[Math.floor(Math.random() * randomChars.length)]
    ).join('');
    
    return `${timestamp}_${suffix}`;
}

/**
 * 格式化时间戳
 * 将 Date 对象格式化为 YYYYMMDDHHmmss 格式
 * 
 * @param date 可选的 Date 对象，默认为当前时间
 * @returns 格式化的时间戳字符串
 */
export function formatTimestamp(date?: Date): string {
    return dayjs(date).tz('Asia/Shanghai').format('YYYYMMDDHHmmss');
}

/**
 * 从 processId 中提取时间戳部分
 * 用于文件排序和过期判断
 * 
 * @param processId processId 字符串
 * @returns 提取的时间戳字符串，如果格式不合法返回空字符串
 */
export function parseTimestampFromProcessId(processId: string): string {
    // processId 格式: YYYYMMDDHHmmss_xxx
    // 提取前14位
    const match = processId.match(/^(\d{14})_/);
    return match ? match[1] : '';
}

