import z from 'zod';
import { PromptBuilder } from '../core/PromptBuilder.js';
import { Task } from '../core/Task.js';

describe('PromptBuilder', () => {
  test('build default prompt (no template, no approval)', () => {
    const builder = new PromptBuilder();
    const task = new Task({ key: 't0', desc: 'Default task', actionHit: 'Do it' });
    const prompt = builder.build(task, {});

    expect(prompt).toContain('# TASK EXECUTION');
    expect(prompt).toContain('Response Data Structure');
    expect(prompt).toContain('Action Instructions');
    expect(prompt).not.toContain('Template Reference');
    expect(prompt).not.toContain('APPROVAL REQUIRED');
  });

  test('build prompt with template', () => {
    const builder = new PromptBuilder();
    const task = new Task({ key: 't1', desc: 'Has template', template: 'Hello ${x}', actionHit: 'Use template' });
    const prompt = builder.build(task, {});

    expect(prompt).toContain('TASK EXECUTION WITH TEMPLATE');
    expect(prompt).toContain('Template Reference');
  });

  test('build prompt requiring approval and validation', () => {
    const builder = new PromptBuilder();
    const task = new Task({ key: 't2', desc: 'Needs approval', needApprove: true, expected: z.object({ name: z.string() }) });
    const prompt = builder.build(task, {});

    expect(prompt).toContain('TASK EXECUTION (APPROVAL REQUIRED)');
    expect(prompt).toContain('MUST call action=validate_submit_result');
    expect(prompt).toContain('requires user approval');
  });
 
  // approval only (no validation) branch
  test('approval-only branch adds immediate approval steps', () => {
    const builder = new PromptBuilder();
    const task = new Task({ key: 'ap', desc: 'approval only', needApprove: true });
    const prompt = builder.build(task, {});
    expect(prompt).toContain('APPROVAL REQUIRED');
    expect(prompt).toContain('immediate approval');
  });

  test('guidance reflects executed action when actionResult is present', () => {
    const builder = new PromptBuilder();
    const task = new Task({ key: 't3', desc: 'Has action result', actionHit: 'Describe what was done' });
    const prompt = builder.build(task, {}, { success: true, filePath: 'src/Chat.tsx' });

    // 指引中应明确 action 已执行完毕
    expect(prompt).toContain('The action function has been automatically executed');
    expect(prompt).toContain('actionResult');
  });
});


