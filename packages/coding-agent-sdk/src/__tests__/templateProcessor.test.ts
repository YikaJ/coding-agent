import { TemplateProcessor } from '../core/TemplateProcessor.js';
import { TaskRepository } from '../core/Task.js';

describe('TemplateProcessor', () => {
  test('replaces ${taskKey.variable} with values from TaskRepository', () => {
    const repo = new TaskRepository();
    // Mock task results
    repo.setTaskResult('user', { name: 'Alice', profile: { email: 'a@example.com' } });

    const processor = new TemplateProcessor(repo);
    const template = 'Name: ${user.name}, Email: ${user.profile.email}.';
    const output = processor.processTemplate(template);

    expect(output).toBe('Name: Alice, Email: a@example.com.');
  });

  test('keeps placeholder when value missing', () => {
    const repo = new TaskRepository();
    repo.setTaskResult('user', { name: 'Bob' });

    const processor = new TemplateProcessor(repo);
    const template = 'City: ${user.address.city}';
    const output = processor.processTemplate(template);

    expect(output).toBe('City: ${user.address.city}');
  });

  test('returns input when template is not a string', () => {
    const repo = new TaskRepository();
    const processor = new TemplateProcessor(repo);
    // @ts-expect-error testing non-string input
    const output = processor.processTemplate(undefined);
    // @ts-expect-error testing non-string input
    const output2 = processor.processTemplate(null);
    expect(output).toBeUndefined();
    expect(output2).toBeNull();
  });
});


