import { InspectorServer } from './server.js';
import { Storage } from './storage.js';
import { Display } from './display.js';

/**
 * 启动 Inspector
 */
async function main() {
  const storage = new Storage();
  const display = new Display();
  const server = new InspectorServer(storage, display);

  // 处理退出信号
  process.on('SIGINT', async () => {
    display.showExitMessage();
    await server.stop();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    display.showExitMessage();
    await server.stop();
    process.exit(0);
  });

  try {
    // 启动服务器
    await server.start();
    display.showStartupMessage(server.getPort());

    // 定期清理过期数据
    setInterval(() => {
      storage.cleanup();
    }, 60000); // 每分钟清理一次

    // 定期更新展示
    setInterval(() => {
      display.update(storage.getAllTaskInfo());
    }, 500); // 每 500ms 更新一次

    // 初始更新
    display.update(storage.getAllTaskInfo());
  } catch (error) {
    console.error('Failed to start Inspector Server:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Unhandled error:', error);
  process.exit(1);
});

