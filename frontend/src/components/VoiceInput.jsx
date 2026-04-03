import React, { useState, useRef } from 'react';
import { WebTransportClient, ACTIONS } from '../stcp/WebTransportClient';

const STCP_URL = import.meta.env.VITE_STCP_URL || 'https://localhost:3000/webtransport';

/**
 * VoiceInput — Bonus feature
 * Voice → STT (Web Speech API) → simple LLM-like keyword parser → binary command
 *
 * In a full implementation, the transcript would be sent to an LLM API
 * which returns a structured command. Here we do local keyword matching as placeholder.
 */
export default function VoiceInput({ token }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [lastCommand, setLastCommand] = useState('');
  const recognitionRef = useRef(null);
  const clientRef = useRef(null);

  function getClient() {
    if (!clientRef.current) {
      clientRef.current = new WebTransportClient(STCP_URL, token);
      clientRef.current.connect();
    }
    return clientRef.current;
  }

  // Simple keyword → command mapping (replace with LLM call for bonus)
  function parseTranscript(text) {
    const t = text.toLowerCase();
    if (t.includes('play')) return { action: ACTIONS.PLAY, videoId: 0, value: 0 };
    if (t.includes('pause')) return { action: ACTIONS.PAUSE, videoId: 0, value: 0 };
    if (t.includes('resume')) return { action: ACTIONS.RESUME, videoId: 0, value: 0 };
    if (t.includes('switch to a') || t.includes('video a')) return { action: ACTIONS.SWITCH, videoId: 0, value: 0 };
    if (t.includes('switch to b') || t.includes('video b')) return { action: ACTIONS.SWITCH, videoId: 1, value: 0 };
    if (t.includes('switch to c') || t.includes('video c')) return { action: ACTIONS.SWITCH, videoId: 2, value: 0 };
    if (t.includes('faster') || t.includes('speed up')) return { action: ACTIONS.SET_SPEED, videoId: 0, value: 1.5 };
    if (t.includes('slower') || t.includes('slow down')) return { action: ACTIONS.SET_SPEED, videoId: 0, value: 0.5 };
    if (t.includes('normal speed')) return { action: ACTIONS.SET_SPEED, videoId: 0, value: 1.0 };
    return null;
  }

  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech Recognition not supported in this browser. Use Chrome.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = async (event) => {
      const text = event.results[0][0].transcript;
      setTranscript(text);

      const cmd = parseTranscript(text);
      if (cmd) {
        await getClient().sendCommand(cmd.action, cmd.videoId, cmd.value);
        setLastCommand(`Sent: action=${cmd.action} videoId=${cmd.videoId} value=${cmd.value}`);
      } else {
        setLastCommand('No command recognized from: "' + text + '"');
      }
    };

    recognition.onerror = (e) => {
      console.error('[VoiceInput] Error:', e.error);
      setListening(false);
    };

    recognition.onend = () => setListening(false);

    recognition.start();
    recognitionRef.current = recognition;
    setListening(true);
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  return (
    <div style={styles.panel}>
      <h3 style={styles.title}>Voice Control (Bonus)</h3>
      <div style={styles.row}>
        <button
          onClick={listening ? stopListening : startListening}
          style={{ ...styles.btn, background: listening ? '#e63946' : '#2a9d8f' }}
        >
          {listening ? '⏹ Stop' : '🎤 Speak'}
        </button>
        {transcript && <span style={styles.text}>"{transcript}"</span>}
      </div>
      {lastCommand && <p style={styles.cmd}>{lastCommand}</p>}
      <p style={styles.hint}>Say: "play", "pause", "switch to B", "faster", "slower"</p>
    </div>
  );
}

const styles = {
  panel: { background: '#1a1a2e', borderRadius: '8px', padding: '16px' },
  title: { margin: '0 0 12px', fontSize: '14px', color: '#aaa', textTransform: 'uppercase', letterSpacing: 1 },
  row: { display: 'flex', gap: '10px', alignItems: 'center' },
  btn: { padding: '8px 16px', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '14px' },
  text: { fontSize: '13px', color: '#ccc', fontStyle: 'italic' },
  cmd: { fontSize: '12px', color: '#4361ee', margin: '8px 0 0' },
  hint: { fontSize: '11px', color: '#555', margin: '8px 0 0' },
};
