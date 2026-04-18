import { useEffect, useState } from 'react';

export interface ProgressEvent {
  projectId: string;
  phase: 'pending' | 'extracting' | 'scanning' | 'chunking' | 'embedding' | 'storing' | 'ready' | 'error';
  message: string;
  percent?: number;
  done?: number;
  total?: number;
  meta?: { rate?: number; etaSec?: number; elapsedSec?: number; [k: string]: unknown };
  timestamp: number;
}

export function useProgress(projectId: string | null, enabled: boolean = true) {
  const [event, setEvent] = useState<ProgressEvent | null>(null);
  const [events, setEvents] = useState<ProgressEvent[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!projectId || !enabled) return;
    const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';
    const es = new EventSource(`${API_BASE}/api/projects/${projectId}/progress`);
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.addEventListener('progress', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as ProgressEvent;
        setEvent(data);
        setEvents((prev) => [...prev, data]);
        if (data.phase === 'ready' || data.phase === 'error') {
          es.close();
          setConnected(false);
        }
      } catch { /* ignore */ }
    });
    return () => {
      es.close();
    };
  }, [projectId, enabled]);

  return { event, events, connected };
}
