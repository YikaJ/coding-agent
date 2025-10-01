import z from 'zod';
import { Task } from '../core/Task.js';

describe('Task (core)', () => {
  test('constructs with full config and exposes getters/flags', () => {
    const schema = z.object({ id: z.string(), ok: z.boolean() });
    const action = jest.fn(() => Promise.resolve('done'));
    const task = new Task({
      key: 't-full',
      desc: 'Full featured task',
      actionHit: 'Do something',
      action,
      needApprove: true,
      template: 'Hello ${prev.name}',
      expected: schema,
      tools: ['x']
    });

    const mockExpectedParams = {};
    
    expect(task.key).toBe('t-full');
    expect(task.getDescription(mockExpectedParams)).toBe('Full featured task');

    // flags
    expect(task.isValidationRequired()).toBe(true);
    expect(task.requiresApproval()).toBe(true);
    expect(task.hasTemplate()).toBe(true);

    // getters
    expect(task.getValidationSchema()).toBe(schema);
    expect(task.getActionHit(mockExpectedParams)).toBe('Do something');
    expect(task.getAction()).toBe(action);
    expect(task.getTemplate(mockExpectedParams)).toBe('Hello ${prev.name}');
  });

  test('constructs with minimal config and defaults behave correctly', () => {
    const task = new Task({ key: 't-min', desc: 'Minimal' });
    const mockExpectedParams = {};

    expect(task.key).toBe('t-min');
    expect(task.getDescription(mockExpectedParams)).toBe('Minimal');

    expect(task.isValidationRequired()).toBe(false);
    expect(task.requiresApproval()).toBe(false);
    expect(task.hasTemplate()).toBe(false);

    expect(task.getValidationSchema()).toBeNull();
    expect(task.getActionHit(mockExpectedParams)).toBe('');
    expect(task.getAction()).toBeNull();
    expect(task.getTemplate(mockExpectedParams)).toBe('');
  });
});


