import { TaskRepository } from './Task.js';

/**
 * 模板处理器 - 处理 ${taskKey.variable} 格式的模板参数
 */
export class TemplateProcessor {
    constructor(private taskRepository: TaskRepository) {}

    /**
     * 处理模板字符串，替换所有 ${taskKey.variable} 格式的参数
     * @param template 模板字符串
     * @returns 处理后的字符串
     */
    processTemplate(template: string): string {
        if (!template || typeof template !== 'string') {
            return template;
        }

        // 匹配 ${taskKey.variable} 格式的参数
        const paramRegex = /\$\{([^}]+)\}/g;
        
        return template.replace(paramRegex, (match, paramPath) => {
            const value = this.taskRepository.getNestedProperty(
                paramPath.split('.')[0], 
                paramPath.split('.').slice(1).join('.')
            );
            return value !== undefined ? String(value) : match;
        });
    }
}
