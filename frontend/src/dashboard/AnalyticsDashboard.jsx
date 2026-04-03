import React, { useState, useEffect } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer
} from 'recharts';

const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000';

export default function AnalyticsDashboard({ stats }) {
  const [history, setHistory] = useState([]);

  // Push latest stats into rolling history (max 30 points)
  useEffect(() => {
    if (!stats) return;
    setHistory((prev) => {
      const entry = {
        time: new Date().toLocaleTimeString(),
        fps: stats.fps || 0,
        bitrate: stats.bitrate || 0,
        rtt: stats.rtt || 0,
      };
      const next = [...prev, entry];
      return next.length > 30 ? next.slice(-30) : next;
    });
  }, [stats]);

  return (
    <div style={styles.panel}>
      <h3 style={styles.title}>Analytics</h3>

      {/* Live stat cards */}
      <div style={styles.cards}>
        <StatCard label="FPS" value={stats?.fps ?? 0} unit="" color="#4361ee" />
        <StatCard label="Bitrate" value={stats?.bitrate ?? 0} unit="kbps" color="#2a9d8f" />
        <StatCard label="RTT" value={stats?.rtt ?? 0} unit="ms" color="#e9c46a" />
        <StatCard label="Users" value={stats?.activeUsers ?? 0} unit="" color="#e76f51" />
      </div>

      {/* FPS chart */}
      <ChartBlock title="FPS" dataKey="fps" color="#4361ee" data={history} />

      {/* Bitrate chart */}
      <ChartBlock title="Bitrate (kbps)" dataKey="bitrate" color="#2a9d8f" data={history} />

      {/* RTT chart */}
      <ChartBlock title="RTT (ms)" dataKey="rtt" color="#e9c46a" data={history} />
    </div>
  );
}

function StatCard({ label, value, unit, color }) {
  return (
    <div style={{ ...styles.card, borderTop: `3px solid ${color}` }}>
      <div style={{ fontSize: '22px', fontWeight: 'bold', color }}>{value}{unit}</div>
      <div style={{ fontSize: '11px', color: '#888', marginTop: '2px' }}>{label}</div>
    </div>
  );
}

function ChartBlock({ title, dataKey, color, data }) {
  return (
    <div style={styles.chartWrap}>
      <p style={styles.chartTitle}>{title}</p>
      <ResponsiveContainer width="100%" height={120}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2a2a3e" />
          <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#555' }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 9, fill: '#555' }} />
          <Tooltip
            contentStyle={{ background: '#1a1a2e', border: '1px solid #333', fontSize: '11px' }}
            labelStyle={{ color: '#aaa' }}
          />
          <Line
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

const styles = {
  panel: { background: '#1a1a2e', borderRadius: '8px', padding: '16px', height: '100%' },
  title: { margin: '0 0 12px', fontSize: '14px', color: '#aaa', textTransform: 'uppercase', letterSpacing: 1 },
  cards: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' },
  card: { background: '#0f0f1a', borderRadius: '6px', padding: '10px 12px' },
  chartWrap: { marginBottom: '14px' },
  chartTitle: { fontSize: '11px', color: '#666', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: 0.5 },
};
