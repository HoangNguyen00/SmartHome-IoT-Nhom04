const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const defaultPath = path.join(root, 'config', 'mqtt.json');
const configPath = () => process.env.SMART_HOME_MQTT_CONFIG
  ? path.resolve(process.env.SMART_HOME_MQTT_CONFIG) : defaultPath;

function validate(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw Error('Cấu hình MQTT phải là object');
  const { host, port, namespace } = config;
  if (typeof host !== 'string' || !host || host.length > 253 ||
      !host.split('.').every((label) => label.length <= 63 && /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label)))
    throw Error('MQTT host không hợp lệ');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('MQTT port phải từ 1 đến 65535');
  if (typeof namespace !== 'string' || !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(namespace))
    throw Error('MQTT namespace không hợp lệ hoặc chứa wildcard');
  if (namespace.endsWith('CHANGE-ME') || namespace === 'iot/nhom04')
    throw Error('Hãy cấu hình namespace riêng, không dùng mẫu hoặc namespace chung');
  if (Buffer.byteLength(`${namespace}/telemetry`, 'utf8') > 128) throw Error('MQTT topic dài quá 128 byte');
  return { host, port, namespace, telemetry: `${namespace}/telemetry`, command: `${namespace}/command`, status: `${namespace}/status` };
}

function load() {
  const file = configPath();
  try { return validate(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch (error) { throw Error(`Không thể đọc cấu hình MQTT ${file}: ${error.message}`); }
}

function init() {
  const file = configPath();
  const example = JSON.parse(fs.readFileSync(path.join(root, 'config', 'mqtt.example.json'), 'utf8'));
  example.namespace = `iot/nhom04-${crypto.randomBytes(8).toString('hex')}`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(example, null, 2) + '\n', { flag: 'wx' });
  return file;
}

function header(config) {
  return `#pragma once\n#define MQTT_HOST ${JSON.stringify(config.host)}\n#define MQTT_PORT ${config.port}\n#define TOPIC_TELEMETRY ${JSON.stringify(config.telemetry)}\n#define TOPIC_COMMAND ${JSON.stringify(config.command)}\n#define TOPIC_STATUS ${JSON.stringify(config.status)}\n`;
}

function checkBuild(config, buildDir = path.join(root, 'firmware', 'esp32', '.pio', 'build', 'esp32dev')) {
  const generated = path.join(buildDir, 'generated', 'mqtt_config.h');
  const binary = path.join(buildDir, 'firmware.bin');
  try {
    if (fs.readFileSync(generated, 'utf8') !== header(config) ||
        fs.statSync(binary).mtimeMs < fs.statSync(generated).mtimeMs) throw Error('cấu hình đã đổi hoặc build chưa hoàn tất');
  } catch (error) { throw Error(`Firmware cần build lại: ${error.message}`); }
}

if (require.main === module) {
  try {
    if (process.argv[2] === 'init') console.log(`Đã tạo cấu hình: ${init()}`);
    else if (process.argv[2] === 'header' && process.argv[3]) {
      const output = path.resolve(process.argv[3]);
      const content = header(load());
      fs.mkdirSync(path.dirname(output), { recursive: true });
      if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== content) fs.writeFileSync(output, content);
    } else if (process.argv[2] === 'check') {
      checkBuild(load());
      console.log('Cấu hình build trên máy khớp cấu hình hiện tại. Chưa xác minh firmware đang chạy.');
    } else throw Error('Dùng: node scripts/mqtt-config.js init | check | header <đường dẫn>');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { validate, load, init, header, checkBuild, configPath };
