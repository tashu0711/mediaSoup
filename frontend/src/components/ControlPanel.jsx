import React, { useState, useEffect, useRef } from 'react';
import { WebTransportClient, ACTIONS } from '../stcp/WebTransportClient';

const STCP_URL = import.meta.env.VITE_STCP_URL || 'https://localhost:3000/webtransport';

export default function ControlPanel({ token }) {
  const clientRef = useRef(null);
  const [activeVideo, setActiveVideo] = useState('A');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1.0);

  useEffect(() => {
    if (!token) return;
    const client = new WebTransportClient(STCP_URL, token);
    client.connect().then(() => { clientRef.current = client; });
    return () => client.close();
  }, [token]);

  async function send(action, videoId = 0, value = 0) {
    if (clientRef.current) {
      await clientRef.current.sendCommand(action, videoId, value);
    }
  }

  async function handlePlay() {
    await send(ACTIONS.PLAY);
    setPlaying(true);
  }

  async function handlePause() {
    await send(ACTIONS.PAUSE);
    setPlaying(false);
  }

  async function handleResume() {
    await send(ACTIONS.RESUME);
    setPlaying(true);
  }

  async function handleSwitch(name) {
    const id = { A: 0, B: 1, C: 2 }[name];
    await send(ACTIONS.SWITCH, id);
    setActiveVideo(name);
  }

  async function handleSpeed(val) {
    const s = parseFloat(val);
    setSpeed(s);
    await send(ACTIONS.SET_SPEED, 0, s);
  }

  return (
    <div style={styles.panel}>
      <h3 style={styles.title}>Controls</h3>

      <div style={styles.row}>
        <button onClick={handlePlay} style={styles.btn}>▶ Play</button>
        <button onClick={handlePause} style={styles.btn}>⏸ Pause</button>
        <button onClick={handleResume} style={styles.btn}>⏯ Resume</button>
      </div>

      <div style={styles.row}>
        <span style={styles.label}>Switch Video:</span>
        {['A', 'B', 'C'].map((v) => (
          <button
            key={v}
            onClick={() => handleSwitch(v)}
            style={{ ...styles.btn, background: activeVideo === v ? '#4361ee' : '#2a2a3e' }}
          >
            {v}
          </button>
        ))}
      </div>

      <div style={styles.row}>
        <span style={styles.label}>Speed: {speed}x</span>
        <input
          type="range"
          min="0.25"
          max="3"
          step="0.25"
          value={speed}
          onChange={(e) => handleSpeed(e.target.value)}
          style={{ flex: 1 }}
        />
      </div>
    </div>
  );
}

const styles = {
  panel: { background: '#1a1a2e', borderRadius: '8px', padding: '16px' },
  title: { margin: '0 0 12px', fontSize: '14px', color: '#aaa', textTransform: 'uppercase', letterSpacing: 1 },
  row: { display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap' },
  btn: { padding: '8px 14px', background: '#2a2a3e', color: '#eee', border: '1px solid #444', borderRadius: '4px', cursor: 'pointer', fontSize: '13px' },
  label: { fontSize: '13px', color: '#aaa', minWidth: '90px' },
};
