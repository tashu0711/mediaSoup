import React, { useEffect, useRef } from 'react';

export default function VideoPlayer({ stream }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream]);

  return (
    <div style={styles.wrap}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={styles.video}
      />
      {!stream && (
        <div style={styles.placeholder}>
          <p>Waiting for stream...</p>
        </div>
      )}
    </div>
  );
}

const styles = {
  wrap: { position: 'relative', background: '#000', borderRadius: '8px', overflow: 'hidden', aspectRatio: '16/9' },
  video: { width: '100%', height: '100%', objectFit: 'contain', display: 'block' },
  placeholder: { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666' },
};
