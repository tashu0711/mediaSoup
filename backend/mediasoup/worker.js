const mediasoup = require('mediasoup');
const config = require('../config/mediasoup.config');

let worker = null;
let router = null;

async function createWorker() {
  worker = await mediasoup.createWorker({
    rtcMinPort: config.worker.rtcMinPort,
    rtcMaxPort: config.worker.rtcMaxPort,
    logLevel: config.worker.logLevel,
    logTags: config.worker.logTags,
  });

  worker.on('died', (error) => {
    console.error('mediasoup worker died, exiting:', error);
    process.exit(1);
  });

  console.log(`[mediasoup] Worker created — PID: ${worker.pid}`);
  return worker;
}

async function createRouter() {
  if (!worker) throw new Error('Worker not initialized — call createWorker() first');

  router = await worker.createRouter({ mediaCodecs: config.router.mediaCodecs });
  console.log(`[mediasoup] Router created — ID: ${router.id}`);
  return router;
}

function getRouter() {
  if (!router) throw new Error('Router not initialized');
  return router;
}

function getWorker() {
  if (!worker) throw new Error('Worker not initialized');
  return worker;
}

module.exports = { createWorker, createRouter, getRouter, getWorker };
