const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const flow = JSON.parse(fs.readFileSync(path.join(__dirname, '../../node-red/flows.json'), 'utf8'));
const byName = (name) => {
  const node = flow.find((item) => item.name === name);
  assert.ok(node, `Thiếu node ${name}`);
  return node;
};
const env = { get: (name) => ({ MQTT_TELEMETRY_TOPIC: 'iot/test-02b/telemetry', MQTT_STATUS_TOPIC: 'iot/test-02b/status' })[name] };
const run = (node, msg, flow = { get: () => null }) => new Function('msg', 'node', 'env', 'flow', node.func)(
  { topic: node.name === 'Kiểm tra telemetry' ? 'iot/test-02b/telemetry' : 'iot/test-02b/status', ...msg },
  { warn() {} }, env, flow
);

test('telemetry chỉ được phân phối sau khi kiểm tra', () => {
  const input = byName('Telemetry');
  const validator = byName('Kiểm tra telemetry');
  const verified = byName('Chỉ telemetry phiên đã xác minh');
  assert.deepEqual(input.wires[0], [validator.id]);
  assert.ok(validator.wires[0].includes(verified.id));
  assert.ok(verified.wires[0].includes(byName('AUTO / MANUAL Gate').id));
  assert.ok(verified.wires[0].includes(byName('Giám sát timeout telemetry').id));
  assert.ok(verified.wires[0].includes(byName('Watchdog - Mất telemetry').id));
  assert.ok(!validator.wires[0].includes(byName('Giám sát timeout telemetry').id));
  assert.ok(!validator.wires[1].includes(byName('Giám sát timeout telemetry').id));
  assert.ok(!validator.wires[1].includes(byName('Watchdog - Mất telemetry').id));
  assert.ok(validator.wires[1].length > 0, 'Dữ liệu lỗi phải được đưa đến cảnh báo');
});

test('ghi log dùng thư mục runtime project, không phụ thuộc thư mục người dùng', () => {
  for (const name of ['Sensor Logging', 'Status Logging', 'Automation Event Logging',
    'Status Change Detector']) {
    const func = byName(name).func;
    assert.match(func, /SMART_HOME_LOG_DIR/);
    assert.doesNotMatch(func, /env\.get\("(?:HOME|USERPROFILE)"\)/);
  }
});

test('telemetry lỗi, retained và giả dạng command không đi vào luồng hợp lệ', () => {
  const validator = byName('Kiểm tra telemetry');
  const good = { temperature: 31, humidity: 40, ldr: 2001, pir: 'HIGH', sessionId: 'session-1', revision: 0 };
  for (const payload of ['{', {}, { ...good, temperature: -41 },
    { ...good, temperature: 81 }, { ...good, humidity: 101 },
    { ...good, ldr: 1.2 }, { ...good, pir: 'YES' }]) {
    assert.equal(run(validator, { payload })[0], null);
  }
  assert.equal(run(validator, { retain: true, payload: good })[0], null);
  assert.equal(run(validator, { topic: 'iot/test-02b/status', payload: good })[0], null);
  const valid = run(validator, { payload: { ...good, device: 'light', command: 'ON' } })[0];
  assert.deepEqual(valid.payload, good);
});

test('status sai cấu trúc không được chuyển tới state hoặc Dashboard', () => {
  const input = byName('Status');
  const validator = byName('Kiểm tra status');
  assert.deepEqual(input.wires[0], [validator.id]);
  assert.equal(run(validator, { payload: { light: 'ON', ac: 'BAD' } }), null);
  assert.equal(run(validator, { payload: '{' }), null);
  assert.equal(run(validator, { topic: 'iot/test-02b/telemetry', payload: { light: 'ON', ac: 'OFF' } }), null);
  assert.equal(run(validator, { payload: { light: 'ON', ac: 'OFF' } }), null);
  assert.deepEqual(run(validator, { payload: '{"type":"snapshot","light":"ON","ac":"OFF","sessionId":"session-1","revision":0}' }).payload,
    { type: 'snapshot', light: 'ON', ac: 'OFF', sessionId: 'session-1', revision: 0 });
});

test('telemetry phiên cũ không đi tới Dashboard, logging hay watchdog', () => {
  const gate = byName('Chỉ telemetry phiên đã xác minh');
  const execute = new Function('msg', 'flow', gate.func);
  const flowContext = { get: (key) => key === 'verifiedDeviceSession' ? 'current-session' : null };
  assert.equal(execute({ payload: { sessionId: 'old-session' } }, flowContext), null);
  assert.ok(execute({ payload: { sessionId: 'current-session' } }, flowContext));
  const validator = byName('Kiểm tra telemetry');
  assert.deepEqual(run(validator, { payload: { sessionId: 'old-session', temperature: 'invalid' } },
    { get: () => ['old-session'] }), [null, null]);
  for (const name of ['Sensor Logging', 'Giám sát timeout telemetry', 'Watchdog - Mất telemetry'])
    assert.ok(gate.wires[0].includes(byName(name).id));
});
