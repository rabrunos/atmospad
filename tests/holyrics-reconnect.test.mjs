import assert from 'node:assert/strict';
import test from 'node:test';
import { createHolyricsReturnController } from '../src/ui/holyrics-return-ui.js';
import { HOLYRICS_CONNECTIONS_STORAGE_KEY } from '../src/holyrics/holyrics-api-qr.js';

function createMockEnvironment(host = '192.168.1.34') {
  const globals = ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage'];
  const original = Object.fromEntries(globals.map(name => [name, globalThis[name]]));
  function restore() {
    for (const name of globals) {
      if (original[name] === undefined) delete globalThis[name];
      else globalThis[name] = original[name];
    }
  }

  const events = new Map();
  const timers = new Map();
  let nextTimer = 0;
  const storage = new Map([[HOLYRICS_CONNECTIONS_STORAGE_KEY, JSON.stringify({
    version: 2,
    lastSuccessfulConnectionId: 'saved-holyrics',
    connections: [{
      id: 'saved-holyrics', name: 'Igreja', hosts: [host], lastSuccessfulHost: host,
      port: 8091, token: 'test-token', lastSuccessfulAt: 1
    }]
  })]]);
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key)
  };
  globalThis.window = {
    addEventListener: () => {}, removeEventListener: () => {},
    setTimeout: (callback, delay) => {
      const id = ++nextTimer;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout: id => timers.delete(id)
  };
  globalThis.document = {
    body: { append() {} },
    fonts: { ready: Promise.resolve() },
    createElement: () => ({
      style: {}, classList: { toggle() {} }, setAttribute() {},
      addEventListener() {}, append() {}, remove() {},
      getBoundingClientRect: () => ({ width: 100, height: 40 })
    })
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  const dom = new Proxy({}, {
    get(target, property) {
      if (property in target) return target[property];
      const element = {
        value: '', textContent: '', hidden: false, disabled: false,
        clientWidth: 100, clientHeight: 100,
        classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
        style: { removeProperty() {} },
        append() {}, replaceChildren() {}, setAttribute() {}, focus() {},
        addEventListener(type, callback) { events.set(String(property) + ':' + type, callback); }
      };
      target[property] = element;
      return element;
    }
  });
  return {
    dom,
    timers,
    restore,
    clickMode: () => events.get('holyricsButton:click')({ stopPropagation() {} }),
    getSaved: () => JSON.parse(storage.get(HOLYRICS_CONNECTIONS_STORAGE_KEY))
  };
}

async function until(predicate, reason) {
  for (let i = 0; i < 100; i += 1) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  assert.fail(reason);
}

function makeController({ dom, createClient, discoverConnection }) {
  return createHolyricsReturnController({
    dom,
    closeMenus() {},
    getShowPadsInLyrics: () => true,
    getLyricsFontStep: () => 0,
    onLyricsFontStepChange() {},
    requestPersistentStorage: () => Promise.resolve(true),
    createClient,
    discoverConnection,
    createScanner: () => ({
      support: async () => ({ supported: true, reason: '' }),
      cancel() {}, destroy() {}
    })
  });
}

test('saved connection discovers new DHCP host, persists it and recovers again during polling', async t => {
  const env = createMockEnvironment();
  let availableHost = '192.168.1.57';
  let currentHandlers = {};
  const attempted = [];
  const client = {
    async connect({ host, port }, handlers) {
      attempted.push(host);
      if (host !== availableHost) throw Object.assign(new Error('network'), { kind: 'network' });
      currentHandlers = handlers;
      handlers.onConnectionChange('connected');
      handlers.onPresentation({ empty: false, text: 'Letra', nextLine: '', name: 'Teste' });
      return { host, port };
    },
    disconnect() {}
  };
  const controller = makeController({
    dom: env.dom,
    createClient: () => client,
    discoverConnection: ({ verifyHost }) => verifyHost(availableHost)
  });
  t.after(() => { controller.destroy(); env.restore(); });
  controller.init();
  env.clickMode();
  await until(() => env.getSaved().connections[0].lastSuccessfulHost === '192.168.1.57', 'startup DHCP rediscovery');
  availableHost = '192.168.1.59';
  for (let i = 0; i < 2; i += 1) {
    currentHandlers.onConnectionChange('reconnecting');
    currentHandlers.onTemporaryError(Object.assign(new Error('network'), { kind: 'network' }));
  }
  await until(() => env.getSaved().connections[0].lastSuccessfulHost === '192.168.1.59', 'live DHCP rediscovery');
  const saved = env.getSaved();
  assert.deepEqual(saved.connections[0].hosts, ['192.168.1.34', '192.168.1.57', '192.168.1.59']);
  assert.equal(saved.connections.length, 1);
  assert.equal(saved.connections[0].id, 'saved-holyrics');
  assert.equal(saved.connections[0].token, 'test-token');
  assert.ok(attempted.includes('192.168.1.59'));
});

test('failed discovery schedules bounded retry and leaving Lyrics cancels it', async t => {
  const env = createMockEnvironment();
  let discoveries = 0;
  const controller = makeController({
    dom: env.dom,
    createClient: () => ({
      async connect() { throw Object.assign(new Error('network'), { kind: 'network' }); },
      disconnect() {}
    }),
    discoverConnection: async () => { discoveries += 1; return null; }
  });
  t.after(() => { controller.destroy(); env.restore(); });
  controller.init();
  env.clickMode();
  await until(() => discoveries === 1 && [...env.timers.values()].some(item => item.delay >= 20_000), 'scheduled retry');
  assert.equal(env.getSaved().connections[0].lastSuccessfulHost, '192.168.1.34');
  env.clickMode();
  assert.equal([...env.timers.values()].filter(item => item.delay >= 20_000).length, 0);
});
