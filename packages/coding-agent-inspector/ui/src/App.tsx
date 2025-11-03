import { useState, useMemo } from 'react';
import { Header, TaskList, EventTimeline, LogViewer } from './components';
import { useInspectorData } from './hooks/useInspectorData';

export default function App() {
  const { data, connected } = useInspectorData();
  const [selectedIndex, setSelectedIndex] = useState(0);
  
  // 当有新的实例连接时，自动选择最后一个
  useMemo(() => {
    if (data.length > 0 && selectedIndex >= data.length) {
      setSelectedIndex(data.length - 1);
    }
  }, [data.length, selectedIndex]);

  const currentSnapshot = data[selectedIndex];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header 
        connected={connected} 
        snapshot={currentSnapshot}
        allSnapshots={data}
        selectedIndex={selectedIndex}
        onSelectSnapshot={setSelectedIndex}
      />

      <main className="p-6 grid gap-6 lg:grid-cols-3">
        <TaskList snapshot={currentSnapshot} />
        <EventTimeline snapshot={currentSnapshot} />
        <LogViewer snapshot={currentSnapshot} />
      </main>
    </div>
  );
}

