import { useEffect, useState, useRef } from 'react';
import type { Snapshot } from '../types';

export function useInspectorData() {
  const [data, setData] = useState<Snapshot[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const isCleaningUpRef = useRef(false); // 防止 Strict Mode 重复连接

  useEffect(() => {
    // 初始加载
    fetch('/api/state')
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});

    // 建立 WebSocket 连接
    // 开发环境下直接连接到 Inspector Server (9977)
    // 生产环境下连接到当前页面的 host
    const isDev = import.meta.env.DEV;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = isDev ? 'localhost:9977' : window.location.host;
    const wsUrl = `${protocol}//${host}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    isCleaningUpRef.current = false;

    ws.onopen = () => {
      if (!isCleaningUpRef.current) {
        console.log('WebSocket connected');
        setConnected(true);
      }
    };

    ws.onclose = () => {
      if (!isCleaningUpRef.current) {
        console.log('WebSocket disconnected');
        setConnected(false);
      }
    };

    ws.onerror = (error) => {
      // 仅在非清理状态下记录错误（避免 React Strict Mode 的清理警告）
      if (!isCleaningUpRef.current) {
        console.error('WebSocket error:', error);
        setConnected(false);
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'state') {
          setData(msg.payload);
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    };

    return () => {
      isCleaningUpRef.current = true;
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return { data, connected };
}

