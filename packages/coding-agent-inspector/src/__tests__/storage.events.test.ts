import { Storage } from '../storage/index.js';
import { InspectorEventType } from '../types/index.js';

describe('Storage - event handling', () => {
  const toolName = 'generate_ppt';
  const processId = 'proc_123';

  const baseEvent = (type: InspectorEventType, data: any = {}) => ({
    type,
    toolName,
    processId,
    timestamp: Date.now(),
    data,
  });

  test('TASK_IO_DATA followed by TASK_STATE_CHANGE keeps ioData', () => {
    const storage = new Storage();

    // 初始化任务链
    storage.handleEvent(baseEvent(InspectorEventType.TASK_CHAIN_INIT, {
      tasks: [
        { key: 't1', description: 'task1', state: 'pending', level: 0, parentKey: null },
      ],
      totalCount: 1,
    }));

    // 先到 IO 数据
    storage.handleEvent(baseEvent(InspectorEventType.TASK_IO_DATA, {
      taskKey: 't1',
      expectedResult: { ok: true },
    }));

    // 再到状态变更
    storage.handleEvent(baseEvent(InspectorEventType.TASK_STATE_CHANGE, {
      taskKey: 't1',
      newState: 'completed',
    }));

    const info = storage.getTaskInfo(toolName, processId)!;
    const t1 = info.tasks.get('t1');
    expect(t1?.ioData?.expectedResult).toEqual({ ok: true });
    expect(t1?.state).toBe('completed');
  });

  test('updateConnectionStatus removes disconnected instance immediately', () => {
    const storage = new Storage();

    storage.handleEvent(baseEvent(InspectorEventType.SDK_INIT, { timestamp: Date.now() }));
    expect(storage.getTaskInfo(toolName, processId)).toBeTruthy();

    storage.updateConnectionStatus(toolName, processId, false);
    expect(storage.getTaskInfo(toolName, processId)).toBeUndefined();
  });
});
