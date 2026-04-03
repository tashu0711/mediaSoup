import { encode, decode } from '@msgpack/msgpack';

// Action codes matching backend binary protocol
export const ACTIONS = {
  PLAY: 1,
  PAUSE: 2,
  RESUME: 3,
  SWITCH: 4,
  SEEK: 5,
  SET_SPEED: 6,
};

/**
 * WebTransportClient — sends binary commands to backend via WebTransport.
 *
 * NOTE: WebTransport requires HTTPS. In development on localhost:
 *   - Chrome allows it on localhost without HTTPS via flag
 *   - Enable chrome://flags/#webtransport-developer-mode
 *
 * Fallback: if WebTransport unavailable, uses fetch POST as fallback.
 */
export class WebTransportClient {
  constructor(url, token) {
    this.url = url;
    this.token = token;
    this.transport = null;
    this.writer = null;
    this._useWebTransport = typeof WebTransport !== 'undefined';
  }

  async connect() {
    if (!this._useWebTransport) {
      console.warn('[WebTransportClient] WebTransport not available — using HTTP fallback');
      return;
    }
    try {
      this.transport = new WebTransport(this.url);
      await this.transport.ready;
      const stream = await this.transport.createUnidirectionalStream();
      this.writer = stream.getWriter();
      console.log('[WebTransportClient] Connected via WebTransport');
    } catch (err) {
      console.warn('[WebTransportClient] WebTransport connection failed, using HTTP fallback:', err.message);
      this._useWebTransport = false;
    }
  }

  // Build framed msgpack binary: 4-byte big-endian length + msgpack payload
  _frame(payload) {
    const encoded = encode(payload);
    const frame = new Uint8Array(4 + encoded.length);
    const view = new DataView(frame.buffer);
    view.setUint32(0, encoded.length, false); // big-endian
    frame.set(encoded, 4);
    return frame;
  }

  async sendCommand(action, videoId = 0, value = 0) {
    const payload = {
      action,
      videoId,
      value,
      timestamp: Date.now() / 1000,
    };

    if (this._useWebTransport && this.writer) {
      try {
        await this.writer.write(this._frame(payload));
        return;
      } catch (err) {
        console.error('[WebTransportClient] Send failed:', err.message);
      }
    }

    // HTTP fallback — POST encoded binary to /stcp endpoint
    try {
      const body = encode(payload);
      await fetch('/stcp/command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          Authorization: `Bearer ${this.token}`,
        },
        body,
      });
    } catch (err) {
      console.error('[WebTransportClient] HTTP fallback failed:', err.message);
    }
  }

  async close() {
    if (this.writer) await this.writer.close().catch(() => {});
    if (this.transport) this.transport.close();
  }
}
