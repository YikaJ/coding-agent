import z from 'zod';
import { CodingAgent } from '../CodingAgent.js';
import { InspectorEventType, TaskStateEnum } from '../core/types.js';

// Mock InspectorClient used by CodingAgent so we don't need a real WebSocket
const sendEventMock = jest.fn().mockResolvedValue(undefined);
const sendInitEventMock = jest.fn().mockResolvedValue(undefined);

jest.mock('../core/InspectorClient.js', () => {
  return {
    InspectorClient: jest.fn().mockImplementation(() => ({
      isEnabled: () => true,
      sendEvent: sendEventMock,
      sendInitEvent: sendInitEventMock,
      // other methods are no-ops for tests
      close: () => {},
      healthCheck: async () => true,
    })),
  };
});

/**
 * Helper to get the single mock instance of InspectorClient
 */
const getInspectorInstance = () => {
  const { InspectorClient } = jest.requireMock('../core/InspectorClient.js');
  const instances = (InspectorClient as jest.Mock).mock.instances;
  return instances[0];
};

describe('CodingAgent → Inspector events', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Ensure inspector feature is considered enabled
    process.env.CODING_AGENT_INSPECTOR = 'true';
  });

  test('constructor sends SDK_INIT via sendInitEvent', async () => {
    // When
    const agent = new CodingAgent('generate_ppt');

    // Then
    expect(sendInitEventMock).toHaveBeenCalledTimes(1);
    // processId 不易直接拿到，这里只校验被调用一次即可
    expect(getInspectorInstance()).toBeDefined();

    // avoid unused var lint
    expect(agent).toBeTruthy();
  });

  test('setTaskList emits TASK_CHAIN_INIT with flattened task states', async () => {
    const agent = new CodingAgent('generate_ppt');

    const tasks = [
      { key: 'collect', desc: 'Collect', expected: z.object({ title: z.string() }) },
      { key: 'outline', desc: 'Outline', parent: 'collect' } as any,
    ];

    // Act
    agent.setTaskList(tasks);

    // Assert: should have called sendEvent with TASK_CHAIN_INIT
    expect(sendEventMock).toHaveBeenCalled();
    const calls = sendEventMock.mock.calls as any[];
    const initCall = calls.find((c) => c[0] === InspectorEventType.TASK_CHAIN_INIT);
    expect(initCall).toBeTruthy();

    const payload = initCall[2];
    expect(Array.isArray(payload.tasks)).toBe(true);
    // 每个任务都应该包含 key/description/state 等字段
    const keys = payload.tasks.map((t: any) => t.key);
    expect(keys).toEqual(expect.arrayContaining(['collect', 'outline']));
    // 初始 state 来自仓库，必须是枚举之一
    payload.tasks.forEach((t: any) => {
      expect([
        'pending', 'running', 'action_executing', 'waiting_submit', 'validating', 'waiting_approval', 'completed', 'failed',
      ] as TaskStateEnum[]).toContain(t.state);
    });
  });
});
