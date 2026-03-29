import { useEffect, useRef, useCallback } from 'react';

export function useWebSocket(onMessage) {
  const ws = useRef(null);
  const reconnectTimer = useRef(null);
  const delay = useRef(1000); // start at 1s, cap at 30s

  const connect = useCallback(() => {
    const wsUrl = (process.env.REACT_APP_WS_URL || 'ws://localhost:5000') + '/ws';
    ws.current = new WebSocket(wsUrl);

    ws.current.onopen = () => {
      delay.current = 1000; // reset backoff on successful connect
    };

    ws.current.onmessage = (e) => {
      try { onMessage(JSON.parse(e.data)); } catch { /* malformed frame */ }
    };

    ws.current.onclose = () => {
      // Exponential backoff: 1s → 2s → 4s → … → 30s max
      reconnectTimer.current = setTimeout(() => {
        delay.current = Math.min(30000, delay.current * 2);
        connect();
      }, delay.current);
    };

    ws.current.onerror = () => ws.current?.close();
  }, [onMessage]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      ws.current?.close();
    };
  }, [connect]);
}
