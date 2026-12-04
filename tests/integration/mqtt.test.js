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
  { timeout: 75000 }, async (t) => {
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
  let sessionId = 'integration-session';
  let revision = 0;
  const observedCommands = [];
  broker.on('publish', (packet) => {
    if (packet.topic === `${ns}/command`) {
      const message = JSON.parse(packet.payload.toString());
      if (message.commandId) observedCommands.push(message);
    }
  });
  await new Promise((resolve, reject) => broker.publish({
    cmd: 'publish', qos: 0, retain: true, topic: `${ns}/telemetry`,
    payload: Buffer.from(JSON.stringify({ temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH' }))
  }, (error) => error ? reject(error) : resolve()));
  await new Promise((resolve, reject) => broker.publish({
    cmd: 'publish', qos: 0, retain: true, topic: `${ns}/status`,
    payload: Buffer.from(JSON.stringify({ type: 'snapshot', sessionId: 'old-retained',
      requestId: 'old-request', revision: 999, light: 'ON', ac: 'ON' }))
  }, (error) => error ? reject(error) : resolve()));
  const flow = JSON.parse(fs.readFileSync(path.join(root, 'node-red/flows.json'), 'utf8'));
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
  const configFile = path.join(temp, 'mqtt.json');
  fs.writeFileSync(configFile, JSON.stringify({ host: '127.0.0.1', port: mqttPort, namespace: ns }));
  const bcrypt=localRequire('bcryptjs');const securityFile=path.join(temp,'security.json');const testPassword='isolated-test-password';
  fs.writeFileSync(securityFile,JSON.stringify({admin:{user:'test-admin',hash:bcrypt.hashSync('different-admin-password',10)},user:{user:'test-user',hash:bcrypt.hashSync(testPassword,10)}}));
  const authorization='Basic '+Buffer.from('test-user:'+testPassword).toString('base64');
  const authFetch=(url,options={})=>fetch(url,{...options,headers:{...options.headers,Authorization:authorization}});
  const logDir = path.join(temp, 'logs');
  if (loggingFailure) fs.writeFileSync(logDir, 'Đường dẫn là file, không phải thư mục');
  child = spawn(process.execPath, [localRequire.resolve('node-red/red.js'), '--userDir', temp,
    '--settings', path.join(root, 'node-red/settings.js'), flowFile], {
    env: { ...process.env, PORT: String(uiPort), SMART_HOME_LOG_DIR: logDir, SMART_HOME_MQTT_CONFIG: configFile, SMART_HOME_SECURITY_CONFIG:securityFile },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  for (let i = 0; i < 200 && !output.includes('Started flows'); i++) {
    if (child.exitCode !== null) throw new Error(output);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.match(output, /Started flows/);
  const baseUrl=`http://127.0.0.1:${uiPort}`;
  for(const route of ['/smart-home/','/smart-home/app.js','/smart-home/vendor/vue.esm-browser.prod.js','/smart-home/data/snapshot','/smart-home/data/statistics','/smart-home/data/history','/smart-home/control/device']){
    assert.equal((await fetch(baseUrl+route,{method:route.endsWith('/device')?'POST':'GET'})).status,401,route);
    assert.equal((await fetch(baseUrl+route,{method:route.endsWith('/device')?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from('test-user:wrong-password').toString('base64')}})).status,401,route);
  }
  assert.equal((await fetch(baseUrl+'/flows')).status,401,'Admin API yêu cầu xác thực quản trị');
  if (!loggingFailure) {
    const login = (username,password) => fetch(baseUrl+'/auth/token', {
      method:'POST', headers:{'content-type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:'node-red-admin',grant_type:'password',scope:'*',username,password})
    });
    assert.equal((await login('test-admin','wrong')).status,403);
    assert.equal((await login('test-user',testPassword)).status,403);
    const acceptedAdmin=await login('test-admin','different-admin-password');
    assert.equal(acceptedAdmin.status,200);
    const token=(await acceptedAdmin.json()).access_token;
    assert.equal((await fetch(baseUrl+'/flows',{headers:{Authorization:'Bearer '+token}})).status,200);
    assert.equal((await authFetch(baseUrl+'/flows')).status,401);
  }
  for(const route of ['/dashboard/control','/dashboard/socket.io/?EIO=4&transport=polling'])assert.equal((await authFetch(baseUrl+route)).status,404,route+' đã loại bỏ');
  if (!loggingFailure) {
    for (const auth of [false, true]) {
      const result = await new Promise((resolve, reject) => {
        const socket = net.createConnection({host:'127.0.0.1',port:uiPort});
        let response = '';
        socket.setTimeout(1500, () => { socket.destroy(); resolve(response || 'closed-or-timeout'); });
        socket.on('connect', () => socket.write(
          'GET /dashboard/socket.io/?EIO=4&transport=websocket HTTP/1.1\r\n' +
          `Host: localhost:${uiPort}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
          'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n' +
          (auth ? `Authorization: ${authorization}\r\n` : '') + '\r\n'));
        socket.on('data', chunk => { response += chunk; if(response.includes('\r\n\r\n')){socket.destroy();resolve(response);} });
        socket.on('end', () => resolve(response || 'closed-or-timeout'));
        socket.on('error', reject);
      });
      assert.doesNotMatch(result, /^HTTP\/1\.1 101\b/, 'Không được nâng cấp WebSocket Dashboard cũ');
    }
  }
  const dashboard = await authFetch(`http://127.0.0.1:${uiPort}/smart-home/`);
  assert.equal(dashboard.status, 200);
  const dataUrl = `http://127.0.0.1:${uiPort}/smart-home/data`;
  const readData = async (path) => {
    const response = await authFetch(dataUrl + path);
    assert.equal(response.status, 200);
    return response.json();
  };
  const initial = await readData('/snapshot');
  assert.equal(initial.sensor.value, null);
  assert.equal(initial.devices.light.reported, null);
  assert.match(await dashboard.text(),/id="app"/);
  for(const file of ['app.js','state.js','api.js','pages.js','room.js','components.js','register.js','styles.css','vendor/vue.esm-browser.prod.js'])
    assert.equal((await authFetch(`http://127.0.0.1:${uiPort}/smart-home/${file}`)).status,200);
  const control = async (kind,body,expected,headers={}) => {
    const response=await authFetch(`http://127.0.0.1:${uiPort}/smart-home/control/${kind}`,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
    assert.equal(response.status,expected);return response.json();
  };
  await control('device',{device:'fan',command:'ON'},400);
  await control('device',{device:'light',command:'ON'},403,{Origin:'http://evil.test'});
  await control('device',{device:'light',command:'ON'},415,{'Content-Type':'text/plain'});
  const malformed=await authFetch(`http://127.0.0.1:${uiPort}/smart-home/control/device`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{broken'});
  assert.equal(malformed.status,400);
  client = mqtt.connect(`mqtt://127.0.0.1:${mqttPort}`);
  await once(client, 'connect');
  const received = [];
  client.on('message', (topic, payload) => {
    const value = topic === `${ns}/watchdog` ? payload.toString() : JSON.parse(payload.toString());
    received.push({ topic, payload: value });
    if (topic === `${ns}/command` && value.type === 'sync') {
      client.publish(`${ns}/status`, JSON.stringify({ type: 'snapshot', requestId: value.requestId,
        sessionId, revision, light: 'OFF', ac: 'OFF' }));
    }
  });
  await new Promise((resolve, reject) => client.subscribe([`${ns}/command`, `${ns}/events`, `${ns}/watchdog`], (error) => error ? reject(error) : resolve()));
  await new Promise((resolve) => setTimeout(resolve, 500));
  const publish = (topic, payload) => new Promise((resolve, reject) => client.publish(topic,
    JSON.stringify(topic.endsWith('/status') || topic.endsWith('/telemetry') ?
      { sessionId, revision, ...payload } : payload), (error) => error ? reject(error) : resolve()));
  assert.deepEqual(observedCommands, [], 'Telemetry retained không được tạo lệnh AUTO');
  await control('device',{device:'light',command:'ON'},409);
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.deepEqual(observedCommands, [], 'Dashboard không được gửi command khi ESP32 chưa xác minh');
  assert.ok(!received.some((entry) => entry.topic === `${ns}/events` && entry.payload.verified === true),
    'Snapshot retained không được xác minh thiết bị');
  await publish(`${ns}/telemetry`, { device: 'light', command: 'ON' });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.deepEqual(observedCommands, [], 'Telemetry lỗi không được tạo lệnh');
  await publish(`${ns}/telemetry`, { temperature: 28, humidity: 40, ldr: 1000, pir: 'HIGH' });
  const synced = () => received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'status' && entry.payload.verified === true);
  for (let i = 0; i < 80 && !synced(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(synced(), `Runtime phải đồng bộ bằng requestId: ${JSON.stringify(received)} | ${output}`);
  await publish(`${ns}/telemetry`, { temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH' });
  const commands = () => received.filter((entry) => entry.topic === `${ns}/command` && entry.payload.commandId);
  for (let i = 0; i < 50 && !commands().length; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  const auto = commands()[0]?.payload;
  assert.equal(auto.device, 'ac'); assert.equal(auto.command, 'ON');
  assert.match(auto.commandId, /^[A-Za-z0-9_-]{1,64}$/);
  await publish(`${ns}/status`, { type: 'snapshot', light: 'OFF', ac: 'ON' });
  const ack = (command, extra = {}) => ({ type: 'ack', ...command, result: 'applied', revision: ++revision,
    light: 'OFF', ac: 'ON', [command.device]: command.command, ...extra });
  await publish(`${ns}/status`, ack(auto, { commandId: 'wrong-id' }));
  await publish(`${ns}/status`, ack(auto, { sessionId: 'wrong-session' }));
  await new Promise((resolve) => setTimeout(resolve, 200));
  const confirmed = () => received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'command_confirmed' && entry.payload.commandId === auto.commandId);
  assert.equal(confirmed(), false, 'Snapshot và ACK sai ID không được xác nhận');
  assert.ok(received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.pending?.ac === 'ON'));
  await publish(`${ns}/status`, ack(auto));
  for (let i = 0; i < 50 && !confirmed(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(confirmed(), 'Node-RED phải xử lý status từ client giả lập');
  const confirmation = received.find((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'command_confirmed' && entry.payload.commandId === auto.commandId).payload;
  assert.equal(confirmation.source, 'automation');
  assert.equal(confirmation.sessionId, sessionId);
  assert.equal(confirmation.result, 'confirmed');
  assert.ok(Number.isFinite(confirmation.issuedAt));
  assert.ok(Number.isFinite(confirmation.confirmedAt));
  assert.ok(Number.isFinite(confirmation.latencyMs) && confirmation.latencyMs >= 0);
  let liveStats = await readData('/statistics');
  for (let i = 0; i < 50 && (liveStats.commands < 1 || liveStats.confirmed < 1); i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    liveStats = await readData('/statistics');
  }
  assert.equal(liveStats.commands, 1);
  assert.equal(liveStats.auto, 1);
  assert.equal(liveStats.confirmed, 1);
  assert.ok(liveStats.telemetry >= 1, JSON.stringify({ liveStats, snapshot: await readData('/snapshot') }));
  const liveSnapshot = await readData('/snapshot');
  assert.equal(liveSnapshot.device.sessionId, sessionId);
  assert.equal(liveSnapshot.sensor.value.temperature, 31);
  const recent = await readData('/history?group=command&limit=1');
  assert.equal(recent.length, 1);
  assert.equal(recent[0].commandId, auto.commandId);
  const accepted = await control('device',{device:'light',command:'ON'},202);
  assert.equal(accepted.confirmed,false);
  for (let i = 0; i < 50 && commands().length < 2; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  const manual = commands()[1]?.payload;
  assert.equal(manual.device, 'light'); assert.equal(manual.command, 'ON');
  assert.match(manual.commandId, /^[A-Za-z0-9_-]{1,64}$/);
  assert.notEqual(manual.commandId, auto.commandId);
  await control('device',{device:'light',command:'OFF'},409);
  await control('mode',{mode:'MANUAL'},202);
  await publish(`${ns}/manual-test`, { device: 'light', command: 'OFF' });
  for (let i = 0; i < 50 && commands().length < 3; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  const replacement = commands()[2]?.payload;
  assert.equal(replacement.command, 'OFF');
  assert.notEqual(replacement.commandId, manual.commandId);
  await publish(`${ns}/status`, ack(manual));
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.ok(!received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'command_confirmed' && entry.payload.commandId === manual.commandId));
  await publish(`${ns}/status`, ack(replacement));
  const replacementConfirmed = () => received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'command_confirmed' && entry.payload.commandId === replacement.commandId);
  for (let i = 0; i < 50 && !replacementConfirmed(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(replacementConfirmed());
  for(const mode of ['AUTO','MANUAL']) {
    await control('mode',{mode},202);
    let current;
    for(let i=0;i<20;i++) {current=await readData('/snapshot');if(current.mode===mode)break;await new Promise(resolve=>setTimeout(resolve,50));}
    assert.equal(current.mode,mode,'HTTP mode phải đi qua bộ quản lý và cập nhật SystemState');
  }
  await publish(`${ns}/status`, ack(replacement));
  await publish(`${ns}/manual-test`, { device: 'light', command: 'ON' });
  for (let i = 0; i < 50 && commands().length < 4; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  const timeoutCommand = commands()[3]?.payload;
  const timedOut = () => received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'pending_timeout' && entry.payload.commandId === timeoutCommand.commandId);
  for (let i = 0; i < 120 && !timedOut(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(timedOut(), 'Lệnh không ACK phải timeout sau 10 giây');
  assert.equal(received.filter((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'command_confirmed' && entry.payload.commandId === replacement.commandId).length, 1);
  const countBeforeReconnect = commands().length;
  const oldSession = sessionId;
  sessionId = 'integration-session-after-reboot';
  revision = 0;
  await publish(`${ns}/telemetry`, { temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH' });
  const resynced = () => received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'status' && entry.payload.verified === true && entry.payload.sessionId === sessionId);
  for (let i = 0; i < 80 && !resynced(); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(resynced(), 'Phiên mới phải được xác minh bằng sync');
  await publish(`${ns}/status`, { type: 'ack', ...timeoutCommand, sessionId: oldSession,
    revision: 99, result: 'applied', light: 'ON', ac: 'OFF' });
  await publish(`${ns}/telemetry`, { temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH' });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const beforeOld = await readData('/statistics');
  await publish(`${ns}/telemetry`, { sessionId: oldSession, revision: 0,
    temperature: 70, humidity: 40, ldr: 1000, pir: 'HIGH' });
  await publish(`${ns}/telemetry`, { sessionId: oldSession, revision: 0,
    temperature: 'invalid', humidity: 40, ldr: 1000, pir: 'HIGH' });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const afterOld = await readData('/statistics');
  assert.equal(afterOld.telemetry, beforeOld.telemetry, 'Telemetry phiên đã loại bỏ không được cập nhật dữ liệu');
  const afterOldSnapshot = await readData('/snapshot');
  assert.notEqual(afterOldSnapshot.sensor.value?.temperature, 70);
  assert.ok(!afterOldSnapshot.alerts.some((alert) => alert.code === 'invalid_telemetry'),
    'Telemetry sai từ phiên đã loại bỏ không được tạo cảnh báo mới');
  assert.equal(commands().length, countBeforeReconnect, 'Không phát lại lệnh MANUAL sau reconnect');
  assert.ok(!received.some((entry) => entry.topic === `${ns}/events` &&
    entry.payload.event === 'command_confirmed' && entry.payload.commandId === timeoutCommand.commandId));
  if (loggingFailure) {
    assert.match(output, /ENOTDIR|EEXIST|mkdir|not a directory/i);
  } else {
    const sensorLog = path.join(logDir, 'sensor_history.jsonl');
    for (let i = 0; i < 50 && !fs.existsSync(sensorLog); i++) await new Promise((resolve) => setTimeout(resolve, 100));
    const records = fs.readFileSync(sensorLog, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line));
    const record = records.find((entry) => entry.temperature === 31);
    assert.ok(record, 'Telemetry hợp lệ phải được ghi vào log');
    assert.match(record.timestamp, /^\d{4}-\d\d-\d\dT.*Z$/);
    const eventLog = path.join(logDir, 'automation_history.jsonl');
    for (let i = 0; i < 50 && (!fs.existsSync(eventLog) ||
      !fs.readFileSync(eventLog, 'utf8').includes(auto.commandId)); i++)
      await new Promise((resolve) => setTimeout(resolve, 100));
    const logged = fs.readFileSync(eventLog, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line));
    assert.ok(logged.some((entry) => entry.event === 'command_confirmed' &&
      entry.commandId === auto.commandId && Number.isFinite(entry.latencyMs)));
    const v2Command = path.join(logDir, 'v2_command_history.jsonl');
    assert.ok(fs.existsSync(v2Command));
    const normalized = fs.readFileSync(v2Command, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line));
    assert.ok(normalized.some((entry) => entry.event === 'command_created' && entry.commandId === auto.commandId));
    assert.ok(normalized.some((entry) => entry.event === 'command_created' && entry.commandId === manual.commandId));
    await new Promise((resolve) => setTimeout(resolve, 8000));
    await publish(`${ns}/telemetry`, { temperature: 'lỗi' });
    const lost = () => received.some((entry) => entry.topic === `${ns}/watchdog` && /Mất telemetry/.test(entry.payload));
    const deadline = Date.now() + 27000;
    while (!lost() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.ok(lost(), 'Telemetry lỗi không được kéo dài thời hạn watchdog 30 giây');
    await publish(`${ns}/telemetry`, { temperature: 28, humidity: 40, ldr: 1000, pir: 'HIGH' });
    const recovered = () => received.some((entry) => entry.topic === `${ns}/watchdog` && /đã phục hồi/.test(entry.payload));
    for (let i = 0; i < 80 && !recovered(); i++) {
      if (i % 10 === 9) await publish(`${ns}/telemetry`, { temperature: 28, humidity: 40, ldr: 1000, pir: 'HIGH' });
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(recovered(), 'Watchdog phải báo phục hồi khi nhận telemetry hợp lệ');
  }
});
