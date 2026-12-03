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
const localRequire = createRequire(path.join(root, 'node-red/package.json'));
const aedes = localRequire('aedes');
const mqtt = localRequire('mqtt');

for (const loggingFailure of [false, true]) test(
  `MQTT cô lập: AUTO, status, MANUAL; ${loggingFailure ? 'lỗi ghi log' : 'ghi log bình thường'}`,
  { timeout: 55000 }, async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nhom04-mqtt-'));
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
      const parent = path.resolve(os.tmpdir());
      const target = path.resolve(temp);
      if (path.dirname(target) !== parent || !path.basename(target).startsWith('nhom04-mqtt-')) {
        throw new Error('Đường dẫn thư mục kiểm thử tạm không hợp lệ');
      }
      fs.rmSync(target, { recursive: true, force: true });
      assert.equal(fs.existsSync(target), false, 'Thư mục runtime tạm phải được dọn sau test');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const mqttPort = server.address().port;
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const uiPort = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const ns = `integration/${process.pid}/${Date.now()}`;
  const observedCommands = [];
  broker.on('publish', (packet) => {
    if (packet.topic === `${ns}/command`) observedCommands.push(packet.payload.toString());
  });
  await new Promise((resolve, reject) => broker.publish({
    cmd: 'publish', qos: 0, retain: true, topic: `${ns}/telemetry`,
    payload: Buffer.from(JSON.stringify({ temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH' }))
  }, (error) => error ? reject(error) : resolve()));
  const flow = JSON.parse(fs.readFileSync(path.join(root, 'node-red/flows.json'), 'utf8'));
  for (const node of flow) {
    if (node.type === 'mqtt-broker') { node.broker = '127.0.0.1'; node.port = mqttPort; }
    if (typeof node.topic === 'string') node.topic = node.topic.replaceAll('iot/nhom04/', `${ns}/`);
    if (typeof node.func === 'string') node.func = node.func.replaceAll('iot/nhom04/', `${ns}/`);
  }
  flow.push({ id: 'aa00000000000001', type: 'mqtt in', z: '1704257105cf8767', name: 'Test manual',
    topic: `${ns}/manual-test`, qos: '0', datatype: 'json', broker: 'a0955b0931ed821c',
    wires: [['08a1000000000001']] });
  flow.push({ id: 'aa00000000000002', type: 'mqtt out', z: '1704257105cf8767', name: 'Test events',
    topic: `${ns}/events`, qos: '0', retain: 'false', broker: 'a0955b0931ed821c', wires: [] });
  flow.push({ id: 'aa00000000000003', type: 'mqtt out', z: '1704257105cf8767', name: 'Test watchdog',
    topic: `${ns}/watchdog`, qos: '0', retain: 'false', broker: 'a0955b0931ed821c', wires: [] });
  flow.find((node) => node.id === 'df0d60a617943a88').wires[1].push('aa00000000000002');
  flow.find((node) => node.id === '67df5960b937c0cb').wires[0].push('aa00000000000003');
  const flowFile = path.join(temp, 'flows.json');
  fs.writeFileSync(flowFile, JSON.stringify(flow));
  const logDir = path.join(temp, 'logs');
  if (loggingFailure) fs.writeFileSync(logDir, 'Đường dẫn là file, không phải thư mục');
  child = spawn(process.execPath, [localRequire.resolve('node-red/red.js'), '--userDir', temp,
    '--settings', path.join(root, 'node-red/settings.js'), flowFile], {
    env: { ...process.env, PORT: String(uiPort), SMART_HOME_LOG_DIR: logDir },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  for (let i = 0; i < 100 && !output.includes('Started flows'); i++) {
    if (child.exitCode !== null) throw new Error(output);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.match(output, /Started flows/);
  const dashboard = await fetch(`http://127.0.0.1:${uiPort}/dashboard/smart-home`);
  assert.equal(dashboard.status, 200);
  client = mqtt.connect(`mqtt://127.0.0.1:${mqttPort}`);
  await once(client, 'connect');
  const received = [];
  client.on('message', (topic, payload) => received.push({ topic,
    payload: topic === `${ns}/watchdog` ? payload.toString() : JSON.parse(payload.toString()) }));
  await new Promise((resolve, reject) => client.subscribe([`${ns}/command`, `${ns}/events`, `${ns}/watchdog`], (error) => error ? reject(error) : resolve()));
  await new Promise((resolve) => setTimeout(resolve, 500));
  const publish = (topic, payload) => new Promise((resolve, reject) => client.publish(topic, JSON.stringify(payload), (error) => error ? reject(error) : resolve()));
  assert.deepEqual(observedCommands, [], 'Telemetry retained không được tạo lệnh AUTO');
  await publish(`${ns}/telemetry`, { device: 'light', command: 'ON' });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.deepEqual(observedCommands, [], 'Telemetry lỗi không được tạo lệnh');
  await publish(`${ns}/status`, { light: 'OFF', ac: 'OFF' });
  await publish(`${ns}/telemetry`, { temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH' });
  const commands = () => received.filter((entry) => entry.topic === `${ns}/command`);
  for (let i = 0; i < 50 && !commands().length; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(commands()[0]?.payload, { device: 'ac', command: 'ON' });
  await publish(`${ns}/status`, { light: 'OFF', ac: 'ON' });
  const confirmed = () => received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'status' && entry.payload.reported?.ac === 'ON' && !entry.payload.pending?.ac);
  for (let i = 0; i < 50 && !confirmed(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(confirmed(), 'Node-RED phải xử lý status từ client giả lập');
  await publish(`${ns}/manual-test`, { device: 'light', command: 'ON' });
  for (let i = 0; i < 50 && commands().length < 2; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(commands()[1]?.payload, { device: 'light', command: 'ON' });
  if (loggingFailure) {
    assert.match(output, /ENOTDIR|EEXIST|mkdir|not a directory/i);
  } else {
    const sensorLog = path.join(logDir, 'sensor_history.jsonl');
    for (let i = 0; i < 50 && !fs.existsSync(sensorLog); i++) await new Promise((resolve) => setTimeout(resolve, 100));
    const record = JSON.parse(fs.readFileSync(sensorLog, 'utf8').trim().split(/\r?\n/)[0]);
    assert.equal(record.temperature, 31);
    assert.match(record.timestamp, /^\d{4}-\d\d-\d\dT.*Z$/);
    await new Promise((resolve) => setTimeout(resolve, 8000));
    await publish(`${ns}/telemetry`, { temperature: 'lỗi' });
    const lost = () => received.some((entry) => entry.topic === `${ns}/watchdog` && /Mất telemetry/.test(entry.payload));
    const deadline = Date.now() + 27000;
    while (!lost() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.ok(lost(), 'Telemetry lỗi không được kéo dài thời hạn watchdog 30 giây');
    await publish(`${ns}/telemetry`, { temperature: 28, humidity: 40, ldr: 1000, pir: 'HIGH' });
    const recovered = () => received.some((entry) => entry.topic === `${ns}/watchdog` && /đã phục hồi/.test(entry.payload));
    for (let i = 0; i < 50 && !recovered(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.ok(recovered(), 'Watchdog phải báo phục hồi khi nhận telemetry hợp lệ');
  }
});
