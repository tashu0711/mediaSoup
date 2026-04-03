import React, { useState, useEffect } from 'react';
import VideoPlayer from './components/VideoPlayer';
import ControlPanel from './components/ControlPanel';
import VoiceInput from './components/VoiceInput';
import AnalyticsDashboard from './dashboard/AnalyticsDashboard';
import MediasoupConsumer from './webrtc/MediasoupConsumer';

const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('jwt') || '');
  const [loggedIn, setLoggedIn] = useState(!!localStorage.getItem('jwt'));
  const [mediaStream, setMediaStream] = useState(null);
  const [stats, setStats] = useState({ fps: 0, bitrate: 0, rtt: 0, activeUsers: 1 });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    try {
      const res = await fetch(`${BACKEND}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (data.token) {
        localStorage.setItem('jwt', data.token);
        setToken(data.token);
        setLoggedIn(true);
      } else {
        setLoginError(data.error || 'Login failed');
      }
    } catch (err) {
      setLoginError('Cannot reach backend: ' + err.message);
    }
  }

  function handleLogout() {
    localStorage.removeItem('jwt');
    setToken('');
    setLoggedIn(false);
    setMediaStream(null);
  }

  if (!loggedIn) {
    return (
      <div style={styles.loginWrap}>
        <h2>MediaSoup Stream — Login</h2>
        <form onSubmit={handleLogin} style={styles.form}>
          <input
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            style={styles.input}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={styles.input}
          />
          <button type="submit" style={styles.btn}>Login</button>
          {loginError && <p style={{ color: 'red' }}>{loginError}</p>}
        </form>
      </div>
    );
  }

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <h2 style={{ margin: 0 }}>MediaSoup Binary Stream</h2>
        <button onClick={handleLogout} style={styles.logoutBtn}>Logout</button>
      </header>

      <main style={styles.main}>
        <div style={styles.left}>
          <VideoPlayer stream={mediaStream} />
          <ControlPanel token={token} />
          <VoiceInput token={token} />
        </div>
        <div style={styles.right}>
          <AnalyticsDashboard stats={stats} />
        </div>
      </main>

      {/* Hidden component that handles WebRTC setup */}
      <MediasoupConsumer
        token={token}
        onStream={setMediaStream}
        onStats={setStats}
      />
    </div>
  );
}

const styles = {
  app: { fontFamily: 'sans-serif', background: '#0f0f0f', color: '#eee', minHeight: '100vh' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 24px', background: '#1a1a2e' },
  main: { display: 'flex', gap: '24px', padding: '24px' },
  left: { flex: 2, display: 'flex', flexDirection: 'column', gap: '16px' },
  right: { flex: 1 },
  loginWrap: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#0f0f0f', color: '#eee' },
  form: { display: 'flex', flexDirection: 'column', gap: '12px', width: '300px' },
  input: { padding: '8px 12px', borderRadius: '4px', border: '1px solid #444', background: '#1a1a1a', color: '#eee', fontSize: '14px' },
  btn: { padding: '10px', background: '#4361ee', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '14px' },
  logoutBtn: { padding: '6px 14px', background: '#e63946', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' },
};
