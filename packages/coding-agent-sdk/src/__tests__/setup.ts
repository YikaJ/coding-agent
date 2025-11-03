// 初始化 dayjs 插件
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.tz.setDefault('Asia/Shanghai');

// 静音测试期间的控制台噪声（日志仍可通过 spy 验证调用次数）
const noop = () => {};
// 仅在测试环境覆写，避免影响源码
if (typeof jest !== 'undefined') {
  jest.spyOn(console, 'error').mockImplementation(noop);
  jest.spyOn(console, 'warn').mockImplementation(noop);
}
