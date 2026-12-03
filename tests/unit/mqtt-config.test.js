const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { validate, header, checkBuild } = require('../../scripts/mqtt-config');

const base = { host: 'broker.hivemq.com', port: 1883, namespace: 'iot/nhom04-test-a' };

test('cấu hình hợp lệ tạo đúng broker, port và ba topic', () => {
  const config = validate(base);
  assert.equal(config.host, base.host);
  assert.equal(config.port, base.port);
  for (const topic of ['telemetry', 'command', 'status']) assert.equal(config[topic], `${base.namespace}/${topic}`);
  assert.match(header(config), /#define MQTT_PORT 1883/);
  assert.match(header(config), /iot\/nhom04-test-a\/command/);
});

test('cấu hình lỗi bị từ chối, không fallback về namespace dùng chung', () => {
  for (const change of [
    { host: '' }, { host: '.bad' }, { host: 'bad host' }, { host: null },
    { port: 0 }, { port: 65536 }, { port: '1883' },
    { namespace: '' }, { namespace: 'iot/+/test' }, { namespace: 'iot/#' },
    { namespace: 'iot//test' }, { namespace: 'iot/nhom04' },
    { namespace: 'x'.repeat(119) }
  ]) assert.throws(() => validate({ ...base, ...change }));
});

test('hai namespace độc lập tạo topic khác nhau', () => {
  const first = validate(base);
  const second = validate({ ...base, namespace: 'iot/nhom04-test-b' });
  for (const name of ['telemetry', 'status', 'command']) assert.notEqual(first[name], second[name]);
});

test('init tạo namespace riêng một lần và không ghi đè cấu hình hiện có', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iot-config-init-'));
  try {
    const file = path.join(dir, 'mqtt.json');
    const env = { ...process.env, SMART_HOME_MQTT_CONFIG: file };
    const args = [path.resolve(__dirname, '../../scripts/mqtt-config.js'), 'init'];
    const first = spawnSync(process.execPath, args, { env, encoding: 'utf8' });
    assert.equal(first.status, 0, first.stderr);
    const content = fs.readFileSync(file, 'utf8');
    assert.match(validate(JSON.parse(content)).namespace, /^iot\/nhom04-[0-9a-f]{16}$/);
    const second = spawnSync(process.execPath, args, { env, encoding: 'utf8' });
    assert.notEqual(second.status, 0);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
  } finally {
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('phát hiện cấu hình khác firmware build hoặc thiếu artifact', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iot-config-test-'));
  try {
    const cfg = validate(base);
    assert.throws(() => checkBuild(cfg, dir), /cần build lại/);
    fs.mkdirSync(path.join(dir, 'generated'));
    fs.writeFileSync(path.join(dir, 'generated', 'mqtt_config.h'), header(cfg));
    fs.writeFileSync(path.join(dir, 'firmware.bin'), 'test');
    assert.doesNotThrow(() => checkBuild(cfg, dir));
    assert.throws(() => checkBuild(validate({ ...base, namespace: 'iot/test-other' }), dir), /cần build lại/);
  } finally {
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('thiếu file cấu hình khiến Node-RED và bước tạo header dừng', () => {
  const missing = path.join(os.tmpdir(), `iot-missing-${process.pid}-${Date.now()}.json`);
  const env = { ...process.env, SMART_HOME_MQTT_CONFIG: missing };
  for (const args of [
    [path.resolve(__dirname, '../../scripts/mqtt-config.js'), 'header', path.join(os.tmpdir(), 'ignored-header.h')],
    ['-e', 'require(process.argv[1])', path.resolve(__dirname, '../../node-red/settings.js')]
  ]) {
    const result = spawnSync(process.execPath, args, { env, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /cấu hình MQTT/i);
  }
});

test('cấu hình namespace sai làm Node-RED dừng thay vì dùng cấu hình mặc định', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iot-config-invalid-'));
  try {
    const file = path.join(dir, 'mqtt.json');
    fs.writeFileSync(file, JSON.stringify({ ...base, namespace: 'iot/#' }));
    const result = spawnSync(process.execPath, ['-e', 'require(process.argv[1])', path.resolve(__dirname, '../../node-red/settings.js')], {
      env: { ...process.env, SMART_HOME_MQTT_CONFIG: file }, encoding: 'utf8'
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /namespace/i);
  } finally {
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('đọc cấu hình và sinh header trong đường dẫn có dấu cách và tiếng Việt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iot cấu hình '));
  try {
    const file = path.join(dir, 'cấu hình.json');
    const output = path.join(dir, 'kết quả', 'mqtt_config.h');
    fs.writeFileSync(file, JSON.stringify(base));
    const result = spawnSync(process.execPath, [path.resolve(__dirname, '../../scripts/mqtt-config.js'), 'header', output], {
      env: { ...process.env, SMART_HOME_MQTT_CONFIG: file }, encoding: 'utf8'
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(output, 'utf8'), header(validate(base)));
  } finally {
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
