import { createStore } from './store.js';
import { createApp } from './app.js';
const { ADMIN_TOKEN, DATA_FILE = 'data.json', PORT = 8080, HOST = '127.0.0.1', TRUST_PROXY, ICE_SERVERS = '[]' } = process.env;
createApp({ store: createStore(DATA_FILE), adminToken: ADMIN_TOKEN, trustProxy: TRUST_PROXY === '1', iceServers: JSON.parse(ICE_SERVERS) })
  .listen(Number(PORT), HOST, () => console.log(`sinalização em ${HOST}:${PORT}`));
