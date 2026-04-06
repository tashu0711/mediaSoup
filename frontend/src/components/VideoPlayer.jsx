const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000';

export default function VideoPlayer() {
  return (
    <div style={styles.wrap}>
      <img
        src={`${BACKEND}/video-stream`}
        alt="Live Stream"
        style={styles.video}
      />
    </div>
  );
}

const styles = {
  wrap: { position: 'relative', background: '#000', borderRadius: '8px', overflow: 'hidden', aspectRatio: '16/9' },
  video: { width: '100%', height: '100%', objectFit: 'contain', display: 'block' },
};
