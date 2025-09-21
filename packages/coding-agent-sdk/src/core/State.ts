import { TaskStateEnum } from './types.js';

/**
 * 任务状态
 */
export class TaskState {
    constructor(
        public readonly taskKey: string,
        public readonly state: TaskStateEnum,
        public readonly metadata: Record<string, any> = {}
    ) {}

    transition(newState: TaskStateEnum): TaskState {
        return new TaskState(this.taskKey, newState, {
            ...this.metadata,
            updatedAt: Date.now()
        });
    }

    isCompleted(): boolean {
        return this.state === TaskStateEnum.COMPLETED;
    }

    isRunning(): boolean {
        return this.state === TaskStateEnum.RUNNING;
    }
}

/**
 * 状态管理器 - 简化版本
 */
export class StateManager {
    private states: Map<string, TaskState> = new Map();

    transitionTo(taskKey: string, newState: TaskStateEnum): void {
        const currentState = this.states.get(taskKey);
        
        const newTaskState = currentState 
            ? currentState.transition(newState)
            : new TaskState(taskKey, newState, { 
                startedAt: newState === TaskStateEnum.RUNNING ? Date.now() : undefined
            });
            
        this.states.set(taskKey, newTaskState);
    }

    getCurrentState(taskKey: string): TaskState | null {
        return this.states.get(taskKey) || null;
    }

    getAllStates(): Map<string, TaskState> {
        return new Map(this.states);
    }

    getStatistics(): {
        total: number;
        pending: number;
        running: number;
        completed: number;
        failed: number;
    } {
        const states = Array.from(this.states.values());
        
        return {
            total: states.length,
            pending: states.filter(s => s.state === TaskStateEnum.PENDING).length,
            running: states.filter(s => s.state === TaskStateEnum.RUNNING).length,
            completed: states.filter(s => s.state === TaskStateEnum.COMPLETED).length,
            failed: states.filter(s => s.state === TaskStateEnum.FAILED).length
        };
    }
}
