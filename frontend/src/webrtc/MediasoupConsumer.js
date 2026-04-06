import { useEffect, useRef } from 'react';
import * as mediasoupClient from 'mediasoup-client';

const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000';

/**
 * MediasoupConsumer — invisible component that:
 * 1. Fetches router RTP capabilities
 * 2. Creates + connects a WebRTC transport
 * 3. Creates a consumer and returns the MediaStream to parent via onStream()
 */
export default function MediasoupConsumer({ token, onStream, onStats }) {
  const deviceRef = useRef(null);
  const statsInterval = useRef(null);

  async function authFetch(path, options = {}) {
    const res = await fetch(`${BACKEND}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    return res;
  }

  useEffect(() => {
    if (!token) return;

    let consumer = null;

    async function setup() {
      try {
        // 1. Load RTP capabilities from router
        const capRes = await authFetch('/rtpCapabilities');
        const { rtpCapabilities: routerRtpCapabilities } = await capRes.json();

        // 2. Create mediasoup Device
        const device = new mediasoupClient.Device();
        await device.load({ routerRtpCapabilities });
        deviceRef.current = device;

        // 3. Create receive transport
        const tRes = await authFetch('/createTransport', { method: 'POST', body: JSON.stringify({}) });
        const transportParams = await tRes.json();
        const { clientId, id, iceParameters, iceCandidates, dtlsParameters: serverDtls } = transportParams;

        const recvTransport = device.createRecvTransport({
          id,
          iceParameters,
          iceCandidates,
          dtlsParameters: serverDtls,
        });

        // 4. Connect transport — send our dtlsParameters to server
        recvTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
          try {
            await authFetch('/connectTransport', {
              method: 'POST',
              body: JSON.stringify({ clientId, dtlsParameters }),
            });
            callback();
          } catch (err) {
            errback(err);
          }
        });

        // 5. Create consumer
        const cRes = await authFetch('/consume', {
          method: 'POST',
          body: JSON.stringify({ clientId, rtpCapabilities: device.rtpCapabilities }),
        });

        if (!cRes.ok) {
          const err = await cRes.json();
          console.warn('[MediasoupConsumer] Consume failed:', err.error);
          return;
        }

        const consumerParams = await cRes.json();
        consumer = await recvTransport.consume(consumerParams);
        await consumer.resume();

        // 6. Build MediaStream and pass to parent
        const stream = new MediaStream([consumer.track]);
        console.log('[DEBUG] consumer.id:', consumer.id);
        console.log('[DEBUG] consumer.kind:', consumer.kind);
        console.log('[DEBUG] consumer.paused:', consumer.paused);
        console.log('[DEBUG] track.readyState:', consumer.track.readyState);
        console.log('[DEBUG] track.enabled:', consumer.track.enabled);
        console.log('[DEBUG] stream.active:', stream.active);
        onStream(stream);
        console.log('[MediasoupConsumer] Stream ready — onStream called');

        // 7. Collect stats every 2s
        statsInterval.current = setInterval(async () => {
          if (!consumer) return;
          const report = await consumer.getStats();
          let fps = 0, bitrate = 0, rtt = 0;
          report.forEach((s) => {
            if (s.type === 'inbound-rtp') { fps = s.framesPerSecond || 0; bitrate = Math.round((s.bytesReceived || 0) * 8 / 1000); }
            if (s.type === 'candidate-pair' && s.state === 'succeeded') rtt = Math.round((s.currentRoundTripTime || 0) * 1000);
          });
          onStats({ fps, bitrate, rtt, activeUsers: 1 });
        }, 2000);

      } catch (err) {
        console.error('[MediasoupConsumer] Setup error:', err.message);
      }
    }

    setup();

    return () => {
      if (statsInterval.current) clearInterval(statsInterval.current);
      if (consumer) consumer.close();
    };
  }, [token]);

  return null; // renders nothing
}
