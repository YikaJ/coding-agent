import { InspectorServer } from './server/index.js';
import { Storage } from './storage/index.js';

/**
 * 启动 Inspector Server
 * 
 * 这是一个后台服务，只负责：
 * 1. 接收来自 SDK 的事件
 * 2. 存储和管理数据
 * 3. 通过 WebSocket 向 UI 广播更新
 * 4. 记录访问日志
 * 
 * 所有展示功能由 Web UI 承载
 */
async function main() {
  const storage = new Storage();
  const server = new InspectorServer(storage);

  // 定时器引用
  let cleanupInterval: NodeJS.Timeout;
  let isShuttingDown = false;

  // 处理退出信号
  const shutdown = async () => {
    // 防止重复执行
    if (isShuttingDown) return;
    isShuttingDown = true;
    
    // 立即移除事件监听器，避免重复触发
    process.off('SIGINT', shutdown);
    process.off('SIGTERM', shutdown);
    
    // 清理定时器
    if (cleanupInterval) clearInterval(cleanupInterval);
    
    console.log('[Inspector] Shutting down...');
    try {
      await server.stop();
      console.log('[Inspector] Server stopped.');
    } catch (error) {
      console.error('[Inspector] Error during shutdown:', error);
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  try {
    // 启动服务器
    await server.start();
    const port = server.getPort();
    
    console.log(`[Inspector] ✓ Server started successfully`);
    console.log(`[Inspector] Port: ${port}`);
    console.log(`[Inspector] Web UI: http://localhost:${port}`);
    console.log(`[Inspector] Waiting for SDK connections...`);
    console.log(`[Inspector] To enable: Set environment variable CODING_AGENT_INSPECTOR=true`);
    console.log('');

    // 定期清理过期数据
    cleanupInterval = setInterval(() => {
      storage.cleanup();
    }, 60000); // 每分钟清理一次
  } catch (error) {
    console.error('[Inspector] Failed to start server:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('[Inspector] Unhandled error:', error);
  process.exit(1);
});

