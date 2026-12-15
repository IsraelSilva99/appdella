import { useEffect, useRef } from 'react';
import axios from 'axios';

type EventCallback = (data: any) => void;

class RealtimeClient {
  private static instance: RealtimeClient | null = null;
  private es: EventSource | null = null;
  private listeners = new Map<string, Set<EventCallback>>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isConnecting = false;
  private subscriberCount = 0;

  static getInstance(): RealtimeClient {
    if (!RealtimeClient.instance) {
      RealtimeClient.instance = new RealtimeClient();
    }
    return RealtimeClient.instance;
  }

  subscribe(handlers: Record<string, EventCallback>): () => void {
    this.subscriberCount++;

    Object.entries(handlers).forEach(([event, callback]) => {
      if (!this.listeners.has(event)) {
        this.listeners.set(event, new Set());
      }
      this.listeners.get(event)!.add(callback);
    });

    this.ensureConnected();

    return () => {
      this.subscriberCount = Math.max(0, this.subscriberCount - 1);
      Object.entries(handlers).forEach(([event, callback]) => {
        const set = this.listeners.get(event);
        if (set) {
          set.delete(callback);
          if (set.size === 0) {
            this.listeners.delete(event);
          }
        }
      });

      if (this.subscriberCount === 0) {
        this.disconnect();
      }
    };
  }

  private async ensureConnected() {
    if (this.es || this.isConnecting) return;
    const token = localStorage.getItem('token');
    if (!token) return;

    this.isConnecting = true;
    try {
      const response = await axios.get('/api/realtime/token', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const sseToken = response.data?.sseToken;
      if (!sseToken) throw new Error('No SSE token');

      const es = new EventSource(`/api/realtime/events?sse_token=${sseToken}`);
      this.es = es;

      const registeredEvents = ['notification', 'order_created', 'order_updated', 'stock_alert', 'community_message'];
      registeredEvents.forEach(evt => {
        es.addEventListener(evt, (e: MessageEvent) => {
          try {
            const data = JSON.parse(e.data);
            const callbacks = this.listeners.get(evt);
            callbacks?.forEach(cb => {
              try { cb(data); } catch (err) { console.error('SSE callback error:', err); }
            });
          } catch {
            // Ignorar mensagens malformadas
          }
        });
      });

      es.onerror = () => {
        this.disconnect();
        this.scheduleReconnect();
      };
    } catch {
      this.disconnect();
      this.scheduleReconnect();
    } finally {
      this.isConnecting = false;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.subscriberCount === 0) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureConnected();
    }, 5000);
  }

  private disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.es) {
      this.es.close();
      this.es = null;
    }
    this.isConnecting = false;
  }
}

export function useRealtime(handlers: Record<string, EventCallback>) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const client = RealtimeClient.getInstance();
    const proxiedHandlers: Record<string, EventCallback> = {};
    Object.keys(handlers).forEach(key => {
      proxiedHandlers[key] = (data) => handlersRef.current[key]?.(data);
    });

    return client.subscribe(proxiedHandlers);
  }, []);
}
