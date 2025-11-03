import { Storage } from '../storage/index.js';
import { Routes } from '../server/routes.js';
import { InspectorEventType } from '../types/index.js';

// Helper to build events
const evt = (toolName: string, processId: string, type: InspectorEventType, data: any = {}) => ({
  type,
  toolName,
  processId,
  timestamp: Date.now(),
  data,
});

describe('Serialization - Routes', () => {
  const tool = 'toolA';
  const pid = 'run_1';

  test('Routes.serializeTaskInfos includes ioData and connection fields', () => {
    const storage = new Storage();

    // 先记录 SDK 初始化，提供 connectedAt
    storage.handleEvent(evt(tool, pid, InspectorEventType.SDK_INIT, { timestamp: Date.now() }));

    // seed tasks
    storage.handleEvent(evt(tool, pid, InspectorEventType.TASK_CHAIN_INIT, {
      tasks: [ { key: 'k1', description: 'd1', state: 'pending', level: 0, parentKey: null } ],
      totalCount: 1,
    }));

    // add io data and mark completed
    storage.handleEvent(evt(tool, pid, InspectorEventType.TASK_IO_DATA, {
      taskKey: 'k1', expectedResult: { v: 1 }
    }));
    storage.handleEvent(evt(tool, pid, InspectorEventType.TASK_STATE_CHANGE, {
      taskKey: 'k1', newState: 'completed'
    }));

    const routes = new Routes(storage);
    // 通过 any 访问私有方法用于单测
    const serialized = (routes as any).serializeTaskInfos(storage.getAllTaskInfo());

    expect(Array.isArray(serialized)).toBe(true);
    expect(serialized[0].toolName).toBe(tool);
    expect(serialized[0].processId).toBe(pid);
    expect(serialized[0].connected).toBe(true);
    expect(serialized[0].connectedAt).toBeDefined();

    const task = serialized[0].tasks.find((t: any) => t.taskKey === 'k1');
    expect(task.ioData.expectedResult).toEqual({ v: 1 });
  });
});
