/**
 * 通用状态管理器
 * 用于管理工具的步骤、上下文和完成状态
 */
export interface IState {
    stepIndex: number;
    totalSteps: number;
    context: Record<string, any>;
    isCompleted?: boolean;
    lastError?: string;
    [key: string]: any; // 允许扩展字段
}

export class StateManager {
    private state: IState;

    constructor(initialState?: Partial<IState>) {
        this.state = {
            stepIndex: 1,
            totalSteps: 1,
            context: {},
            ...initialState
        };
    }

    /**
     * 初始化状态
     */
    public init(totalSteps: number, additionalState?: Partial<IState>): void {
        this.state = {
            ...this.state,
            stepIndex: 1,
            totalSteps: Math.max(1, totalSteps),
            isCompleted: false,
            lastError: undefined,
            ...additionalState
        };
    }

    /**
     * 更新状态
     */
    public update(partial: Partial<IState>): void {
        this.state = { ...this.state, ...partial };
    }

    /**
     * 获取状态快照
     */
    public snapshot(): IState {
        return JSON.parse(JSON.stringify(this.state));
    }

    /**
     * 获取当前状态
     */
    public getState(): IState {
        return this.state;
    }

    /**
     * 重置状态
     */
    public reset(): void {
        this.state = {
            stepIndex: 1,
            totalSteps: 1,
            context: {}
        };
    }

    /**
     * 标记为完成
     */
    public markCompleted(): void {
        this.update({ isCompleted: true });
    }

    /**
     * 标记错误
     */
    public markError(error: string): void {
        this.update({ lastError: error, isCompleted: false });
    }

    /**
     * 进入下一步
     */
    public nextStep(): void {
        this.update({ stepIndex: this.state.stepIndex + 1 });
    }

    /**
     * 更新上下文
     */
    public updateContext(context: Record<string, any>): void {
        this.update({ 
            context: { ...this.state.context, ...context } 
        });
    }
}
