import { z } from 'zod';

/**
 * 验证结果接口
 */
export interface ValidationResult<T = any> {
    isValid: boolean;
    error?: string;
    data?: T;
}

/**
 * 验证器接口
 */
export interface IValidator<T = any> {
    validate(input: unknown): ValidationResult<T>;
}

/**
 * 基于Zod的验证器实现
 * 
 * 使用示例：
 * ```typescript
 * const schema = z.object({
 *   name: z.string(),
 *   age: z.number().min(0)
 * });
 * const validator = new ZodValidator(schema);
 * ```
 */
export class ZodValidator<T> implements IValidator<T> {
    constructor(private schema: z.ZodSchema<T>) {}

    public validate(input: unknown): ValidationResult<T> {
        const result = this.schema.safeParse(input);
        if (result.success) {
            return { isValid: true, data: result.data };
        } else {
            const errorMessages = result.error.errors
                .map(error => `${error.path.join('.')}: ${error.message}`)
                .join('; ');
            return { 
                isValid: false, 
                error: errorMessages
            };
        }
    }
}

/**
 * 常用的Zod Schema工具函数
 */
export const ZodSchemas = {
    /**
     * kebab-case字符串验证
     */
    kebabCase: () => z.string().regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 
        '必须为 kebab-case 格式'
    ),

    /**
     * 枚举验证（带中文错误信息）
     */
    enumWithMessage: <T extends string>(values: readonly T[], name: string) => 
        z.enum(values as [T, ...T[]], {
            errorMap: () => ({ message: `${name} 必须为 ${values.join('、')} 之一` })
        })
};

