const config = require('../config/mediasoup.config');
const { getRouter } = require('./worker');

// Stores active transports and producers
const transports = new Map();
const producers = new Map();
const consumers = new Map();

// Create a WebRTC transport (for each client consumer)
async function createWebRtcTransport(clientId) {
  const router = getRouter();
  const transport = await router.createWebRtcTransport(config.webRtcTransport);

  transport.on('dtlsstatechange', (dtlsState) => {
    if (dtlsState === 'closed') transport.close();
  });

  transport.on('close', () => {
    console.log(`[transport] closed — clientId: ${clientId}`);
    transports.delete(clientId);
  });

  transports.set(clientId, transport);
  console.log(`[transport] created — clientId: ${clientId}, id: ${transport.id}`);

  return {
    id: transport.id,
    iceParameters: transport.iceParameters,
    iceCandidates: transport.iceCandidates,
    dtlsParameters: transport.dtlsParameters,
  };
}

// Connect transport after client sends dtlsParameters
async function connectTransport(clientId, dtlsParameters) {
  const transport = transports.get(clientId);
  if (!transport) throw new Error(`Transport not found for clientId: ${clientId}`);
  await transport.connect({ dtlsParameters });
  console.log(`[transport] connected — clientId: ${clientId}`);
}

// Create a consumer so client can receive the video stream
async function createConsumer(clientId, producerId, rtpCapabilities) {
  const router = getRouter();

  if (!router.canConsume({ producerId, rtpCapabilities })) {
    throw new Error(`Client ${clientId} cannot consume producer ${producerId}`);
  }

  const transport = transports.get(clientId);
  if (!transport) throw new Error(`Transport not found for clientId: ${clientId}`);

  const consumer = await transport.consume({
    producerId,
    rtpCapabilities,
    paused: false,
  });

  consumers.set(clientId, consumer);

  consumer.on('transportclose', () => {
    console.log(`[consumer] transport closed — clientId: ${clientId}`);
    consumers.delete(clientId);
  });

  console.log(`[consumer] created — clientId: ${clientId}, consumerId: ${consumer.id}`);

  return {
    id: consumer.id,
    producerId: consumer.producerId,
    kind: consumer.kind,
    rtpParameters: consumer.rtpParameters,
  };
}

// Store producer reference (set by loopEngine when it creates the plain transport producer)
function setProducer(id, producer) {
  producers.set(id, producer);
}

function getProducer(id) {
  return producers.get(id);
}

function getTransport(clientId) {
  return transports.get(clientId);
}

module.exports = {
  createWebRtcTransport,
  connectTransport,
  createConsumer,
  setProducer,
  getProducer,
  getTransport,
};
