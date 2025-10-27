import { homedir } from 'os';
import { resolve } from 'path';

/**
 * 获取安全的工作目录
 * 当 process.cwd() 为系统根目录时，使用用户目录作为回退
 * 
 * @param subPath 子路径（相对于工作目录）
 * @returns 完整路径
 */
export function getSafeWorkingDir(subPath: string): string {
    const cwd = process.cwd();
    
    // 检查是否为系统根目录（Mac/Linux 的 / 或 Windows 的 C:\）
    const isRootDir = cwd === '/' || /^[A-Z]:\\?$/.test(cwd);
    
    if (isRootDir) {
        // 使用用户目录
        const userDir = homedir();
        return resolve(userDir, subPath);
    }
    
    return resolve(cwd, subPath);
}

