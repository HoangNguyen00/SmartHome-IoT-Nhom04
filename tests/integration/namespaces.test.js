const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '../..');
const req = createRequire(path.join(root, 'node-red/package.json'));
const aedes = req('aedes');
const mqtt = req('mqtt');

test('hai runtime dùng cấu hình chính thức không nhận chéo command', { timeout: 50000 }, async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nhom04-namespaces-'));
  const broker = aedes();
  const server = net.createServer(broker.handle);
  const children = [];
  let client;
  t.after(async () => {
    try {
      if (client) await new Promise((resolve) => client.end(true, resolve));
      for (const child of children) {
        if (child.exitCode === null && child.signalCode === null) {
          const exited = once(child, 'exit'); child.kill(); await exited;
        }
      }
      if (server.listening) await new Promise((resolve) => server.close(resolve));
      await new Promise((resolve) => broker.close(resolve));
    } finally {
      assert.equal(path.dirname(path.resolve(temp)), path.resolve(os.tmpdir()));
      assert.ok(path.basename(temp).startsWith('nhom04-namespaces-'));
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const namespaces = [`isolated/a-${process.pid}`, `isolated/b-${process.pid}`];
  const securityFile=path.join(temp,'security.json'),bcrypt=req('bcryptjs');fs.writeFileSync(securityFile,JSON.stringify({admin:{user:'test-admin',hash:bcrypt.hashSync('different-admin-password',10)},user:{user:'test-user',hash:bcrypt.hashSync('isolated-test-password',10)}}));
  for (let index = 0; index < 2; index++) {
    const dir = path.join(temp, String(index)); fs.mkdirSync(dir);
    const config = path.join(dir, 'mqtt.json');
    fs.writeFileSync(config, JSON.stringify({ host: '127.0.0.1', port, namespace: namespaces[index] }));
    const flow = path.join(dir, 'flows.json'); fs.copyFileSync(path.join(root, 'node-red/flows.json'), flow);
    const child = spawn(process.execPath, [req.resolve('node-red/red.js'), '--userDir', dir,
      '--settings', path.join(root, 'node-red/settings.js'), flow], {
      env: { ...process.env, PORT: '0', SMART_HOME_MQTT_CONFIG: config, SMART_HOME_LOG_DIR: path.join(dir, 'logs'), SMART_HOME_SECURITY_CONFIG:securityFile },
      stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
    });
    children.push(child);
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    for (let i = 0; i < 150 && !output.includes('Started flows'); i++) {
      if (child.exitCode !== null) throw Error(output);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.match(output, /Started flows/);
  }
  client = mqtt.connect(`mqtt://127.0.0.1:${port}`);
  await once(client, 'connect');
  const received = [];
  client.on('message', (topic, data) => {
    const payload = JSON.parse(data.toString());
    const index = namespaces.findIndex((ns) => topic === `${ns}/command`);
    if (index >= 0 && payload.type === 'sync') {
      client.publish(`${namespaces[index]}/status`, JSON.stringify({
        type: 'snapshot', requestId: payload.requestId, sessionId: `session-${index}`,
        revision: 0, light: 'OFF', ac: 'OFF'
      }));
    } else if (payload.commandId) received.push({ topic, payload });
  });
  await new Promise((resolve, reject) => client.subscribe(namespaces.map((ns) => `${ns}/command`), (error) => error ? reject(error) : resolve()));
  await new Promise((resolve) => setTimeout(resolve, 500));
  const publish = (topic, payload) => new Promise((resolve, reject) => client.publish(topic, JSON.stringify(payload), (error) => error ? reject(error) : resolve()));
  for (let i = 0; i < namespaces.length; i++) await publish(`${namespaces[i]}/telemetry`,
    { temperature: 28, humidity: 40, ldr: 1000, pir: 'HIGH', sessionId: `session-${i}`, revision: 0 });
  await new Promise((resolve) => setTimeout(resolve, 1000));
  await publish(`${namespaces[0]}/telemetry`, { temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH', sessionId: 'session-0', revision: 0 });
  for (let i = 0; i < 50 && !received.length; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(received.length, 1);
  assert.equal(received[0].topic, `${namespaces[0]}/command`);
  assert.equal(received[0].payload.device, 'ac');
  assert.equal(received[0].payload.command, 'ON');
  assert.match(received[0].payload.commandId, /^[A-Za-z0-9_-]{1,64}$/);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(received.length, 1, 'Runtime thứ hai không được phản ứng với telemetry của runtime thứ nhất');
  await publish(`${namespaces[1]}/telemetry`, { temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH', sessionId: 'session-1', revision: 0 });
  for (let i = 0; i < 50 && received.length < 2; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(received[1].topic, `${namespaces[1]}/command`);
  assert.equal(received[1].payload.device, 'ac');
  assert.equal(received[1].payload.command, 'ON');
  assert.match(received[1].payload.commandId, /^[A-Za-z0-9_-]{1,64}$/);
  assert.notEqual(received[0].payload.commandId, received[1].payload.commandId);
});
