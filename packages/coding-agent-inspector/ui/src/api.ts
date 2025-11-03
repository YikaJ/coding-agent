export interface SnapshotTool {
  toolName: string
  processId: string
  tasks: Array<{ taskKey: string; description: string; state: string; metadata?: any }>
  logs: Array<{ timestamp: number; tag: string; message: string }>
  events: Array<{ timestamp: number; event: string; taskKey: string; description?: string }>
}

export async function fetchState(): Promise<SnapshotTool[]> {
  const res = await fetch('/api/state')
  if (!res.ok) throw new Error('failed to fetch state')
  return res.json()
}

export function connectSSE(onMessage: (msg: any) => void): EventSource {
  const es = new EventSource('/api/stream')
  es.onmessage = (ev) => {
    try {
      const data = JSON.parse(ev.data)
      onMessage(data)
    } catch {}
  }
  return es
}

