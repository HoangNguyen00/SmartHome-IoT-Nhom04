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
const mqtt = req('mqtt');
const aedes = req('aedes');

test('runtime Node-RED phục hồi AUTO tối đa một lần sau timeout', { timeout: 65000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nhom04-recovery-'));
  const broker = aedes();
  const server = net.createServer(broker.handle);
  let child;
  let client;
  t.after(async () => {
    try {
      if (client) await new Promise((resolve) => client.end(true, resolve));
      if (child && child.exitCode === null && child.signalCode === null) {
        const exited = once(child, 'exit');
        child.kill();
        await exited;
      }
      if (server.listening) await new Promise((resolve) => server.close(resolve));
      await new Promise((resolve) => broker.close(resolve));
    } finally {
      assert.equal(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()));
      assert.ok(path.basename(dir).startsWith('nhom04-recovery-'));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const namespace = `recovery/${process.pid}/${Date.now()}`;
  const config = path.join(dir, 'mqtt.json');
  fs.writeFileSync(config, JSON.stringify({ host: '127.0.0.1', port: server.address().port, namespace }));
  const securityFile=path.join(dir,'security.json'),bcrypt=req('bcryptjs');fs.writeFileSync(securityFile,JSON.stringify({admin:{user:'test-admin',hash:bcrypt.hashSync('different-admin-password',10)},user:{user:'test-user',hash:bcrypt.hashSync('isolated-test-password',10)}}));
  const flow = path.join(dir, 'flows.json');
  fs.copyFileSync(path.join(root, 'node-red/flows.json'), flow);
  child = spawn(process.execPath, [req.resolve('node-red/red.js'), '--userDir', dir,
    '--settings', path.join(root, 'node-red/settings.js'), flow], {
    env: { ...process.env, PORT: '0', SMART_HOME_MQTT_CONFIG: config, SMART_HOME_LOG_DIR: path.join(dir, 'logs'), SMART_HOME_SECURITY_CONFIG:securityFile },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  for (let i = 0; i < 200 && !output.includes('Started flows'); i++) {
    if (child.exitCode !== null) throw Error(output);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.match(output, /Started flows/);
  client = mqtt.connect(`mqtt://127.0.0.1:${server.address().port}`);
  await once(client, 'connect');
  const commands = [];
  client.on('message', (topic, data) => {
    const message = JSON.parse(data.toString());
    if (message.type === 'sync') {
      client.publish(`${namespace}/status`, JSON.stringify({
        type: 'snapshot', requestId: message.requestId, sessionId: 'recovery-session',
        revision: 0, light: 'OFF', ac: 'OFF'
      }));
    } else if (message.commandId) commands.push(message);
  });
  await new Promise((resolve, reject) => client.subscribe(`${namespace}/command`,
    (error) => error ? reject(error) : resolve()));
  const telemetry = () => client.publish(`${namespace}/telemetry`, JSON.stringify({
    temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH', sessionId: 'recovery-session', revision: 0
  }));
  for (let i = 0; i < 80 && commands.length === 0; i++) {
    if (i % 10 === 0) telemetry();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(commands.length, 1);
  assert.equal(commands[0].device, 'ac');
  assert.equal(commands[0].command, 'ON');
  await new Promise((resolve) => setTimeout(resolve, 10300));
  telemetry();
  for (let i = 0; i < 30 && commands.length < 2; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(commands.length, 2, 'AUTO phải phục hồi một lần khi điều kiện còn hiệu lực');
  assert.equal(commands[1].sessionId, 'recovery-session');
  assert.equal(commands[1].command, 'ON');
  assert.notEqual(commands[0].commandId, commands[1].commandId);
  await new Promise((resolve) => setTimeout(resolve, 10300));
  telemetry();
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(commands.length, 2, 'Không được retry vô hạn');
});
