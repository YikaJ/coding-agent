// 状态管理
export { StateManager, type IState } from './StateManager.js';

// 日志系统
export { 
    type ILogger, 
    ConsoleLogger, 
    BoxLogger, 
    ThoughtLogger 
} from './Logger.js';

// 验证系统
export { 
    type IValidator, 
    type ValidationResult, 
    ZodValidator,
    ZodSchemas
} from './Validator.js';

// 响应构建
export { 
    type IResponseBuilder, 
    JsonResponseBuilder, 
    StatefulResponseBuilder 
} from './ResponseBuilder.js';

// 导入类型和类以供内部使用
import { StateManager, type IState } from './StateManager.js';
import { type ILogger, ConsoleLogger } from './Logger.js';
import { type IValidator } from './Validator.js';
import { type IResponseBuilder, StatefulResponseBuilder } from './ResponseBuilder.js';

/**
 * 工具上下文 - 组合所有基础设施服务
 */
export class ToolContext {
    constructor(
        public stateManager: StateManager,
        public logger: ILogger,
        public validator: IValidator,
        public responseBuilder: IResponseBuilder
    ) {}

    /**
     * 创建默认的工具上下文
     */
    static createDefault(): ToolContext {
        const stateManager = new StateManager();
        const logger = new ConsoleLogger();
        const responseBuilder = new StatefulResponseBuilder(() => stateManager.snapshot());
        
        return new ToolContext(
            stateManager,
            logger,
            {} as IValidator, // 需要在具体工具中注入验证器
            responseBuilder
        );
    }
}
