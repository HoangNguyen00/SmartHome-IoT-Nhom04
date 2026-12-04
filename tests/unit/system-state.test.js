const test = require('node:test');
const assert = require('node:assert/strict');
const { SystemState } = require('../../node-red/lib/system-state');

function fixture(options = {}) {
  let now = 1000000;
  const state = new SystemState({ clock: () => now, ...options });
  return { state, tick: (ms) => { now += ms; }, now: () => now };
}

function online(state, sessionId = 'session-1', reported = { light: 'OFF', ac: 'OFF' }, revision = 0) {
  state.ingest('connection', 'connected');
  state.ingest('control', { event: 'status', verified: true, sessionId, revision,
    reported, desired: reported, pending: {} });
}

function created(id, device, command, source, issuedAt) {
  return { event: 'command_created', commandId: id, device, command, source,
    sessionId: 'session-1', issuedAt, recovery: false };
}

test('snapshot đồng bộ không khôi phục chất lượng khi telemetry đã mất', () => {
  const { state } = fixture();
  online(state);
  const sample = { sessionId: 'session-1', revision: 0, temperature: 28, humidity: 60, ldr: 1000, pir: 'HIGH' };
  state.ingest('telemetry', sample);
  state.ingest('watchdog', { active: true });
  state.ingest('control', { event: 'status', verified: true, sessionId: 'session-1', revision: 0,
    reported: { light: 'OFF', ac: 'OFF' }, pending: {} });
  let snapshot = state.snapshot();
  assert.equal(snapshot.device.verified, false);
  assert.equal(snapshot.sensor.quality, 'last_known');
  assert.equal(snapshot.devices.light.quality, 'last_known');
  assert.ok(snapshot.alerts.some((a) => a.code === 'telemetry_lost'));
  state.ingest('telemetry', sample);
  snapshot = state.snapshot();
  assert.equal(snapshot.device.verified, true);
  assert.equal(snapshot.sensor.quality, 'verified');
});

test('khởi động không bịa giá trị; kết nối và mất kết nối phân biệt chất lượng dữ liệu', () => {
  const { state } = fixture();
  let snapshot = state.snapshot();
  assert.equal(snapshot.broker, null);
  assert.equal(snapshot.sensor.value, null);
  assert.equal(snapshot.sensor.quality, 'unknown');
  assert.equal(snapshot.devices.light.reported, null);
  assert.equal(snapshot.devices.light.quality, 'unknown');
  assert.equal(state.statistics().confirmationRate, null);
  assert.deepEqual(state.statistics().devices.light, { changes: null, onMs: null, offMs: null });
  online(state);
  snapshot = state.snapshot();
  assert.equal(snapshot.device.verified, true);
  assert.equal(snapshot.devices.light.quality, 'verified');
  state.ingest('connection', 'disconnected');
  snapshot = state.snapshot();
  assert.equal(snapshot.device.verified, false);
  assert.equal(snapshot.devices.light.reported, 'OFF');
  assert.equal(snapshot.devices.light.quality, 'last_known');
  assert.ok(snapshot.alerts.some((alert) => alert.code === 'mqtt_disconnected'));
  state.ingest('control', { event: 'status', verified: true, sessionId: 'session-1', revision: 1,
    reported: { light: 'ON', ac: 'OFF' }, pending: {} });
  assert.equal(state.snapshot().device.verified, false);
  assert.equal(state.snapshot().devices.light.reported, 'OFF');
});

test('chỉ nhận telemetry phiên đã xác minh và không biến giá trị phiên cũ thành hiện tại', () => {
  const { state } = fixture();
  online(state);
  const sample = { sessionId: 'session-1', revision: 0, temperature: 31, humidity: 40, ldr: 1000, pir: 'HIGH' };
  state.ingest('telemetry', sample);
  state.ingest('telemetry', { ...sample, sessionId: 'old-session', temperature: 40 });
  state.ingest('telemetry', { ...sample, temperature: 81 });
  assert.equal(state.statistics().telemetry, 1);
  assert.equal(state.snapshot().sensor.value.temperature, 31);
  state.ingest('control', { event: 'device_unverified' });
  state.ingest('control', { event: 'status', verified: true, sessionId: 'session-2', revision: 0,
    reported: { light: 'OFF', ac: 'OFF' }, pending: {} });
  assert.equal(state.snapshot().sensor.quality, 'last_known');
  state.ingest('telemetry', { ...sample, sessionId: 'session-2', temperature: 25 });
  assert.equal(state.snapshot().sensor.quality, 'verified');
  assert.equal(state.snapshot().sensor.value.temperature, 25);
  const copy = state.snapshot();
  copy.sensor.value.temperature = -40;
  assert.equal(state.snapshot().sensor.value.temperature, 25, 'Consumer không được sửa state gốc');
});

test('đếm AUTO/MANUAL, ACK đúng hạn, timeout và ACK muộn không lặp command', () => {
  const { state, tick, now } = fixture();
  online(state);
  const auto = created('a', 'ac', 'ON', 'automation', now());
  state.ingest('control', auto);
  state.ingest('control', auto);
  tick(120);
  const confirmed = { ...auto, event: 'command_confirmed', confirmedAt: now(), latencyMs: 120,
    reported: { light: 'OFF', ac: 'ON' }, pending: {}, revision: 1 };
  state.ingest('control', confirmed);
  state.ingest('control', confirmed);
  const manual = created('b', 'light', 'ON', 'manual', now());
  state.ingest('control', manual);
  tick(10000);
  state.ingest('control', { ...manual, event: 'pending_timeout' });
  state.ingest('control', { ...manual, event: 'pending_timeout' });
  tick(500);
  const late = { ...manual, event: 'pending_recovered', confirmedAt: now(), latencyMs: 10500 };
  state.ingest('control', late);
  state.ingest('control', late);
  const stats = state.statistics();
  assert.equal(stats.commands, 2);
  assert.equal(stats.auto, 1);
  assert.equal(stats.manual, 1);
  assert.equal(stats.confirmed, 1);
  assert.equal(stats.timeout, 1);
  assert.equal(stats.lateAck, 1);
  assert.equal(stats.confirmationRate, 0.5);
  assert.deepEqual(stats.latencyMs, { count: 2, average: 5310, min: 120, max: 10500 });
  assert.equal(state.recent({ group: 'command', limit: 20 }).length, 5);
});

test('đếm từ chối và thay thế, timeout bị thay thế không thành lệnh thứ hai', () => {
  const { state, now } = fixture();
  online(state);
  const a = created('a', 'light', 'ON', 'manual', now());
  state.ingest('control', a);
  state.ingest('control', { ...a, event: 'pending_timeout' });
  state.ingest('control', { ...a, event: 'command_superseded' });
  const b = created('b', 'light', 'OFF', 'manual', now());
  state.ingest('control', b);
  state.ingest('control', { ...b, event: 'command_rejected' });
  const c = created('c', 'ac', 'ON', 'automation', now());
  state.ingest('control', c);
  state.ingest('control', { ...c, event: 'command_superseded' });
  assert.equal(state.statistics().commands, 3);
  assert.equal(state.statistics().timeout, 1);
  assert.equal(state.statistics().rejected, 1);
  assert.equal(state.statistics().superseded, 1);
});

test('thời gian thiết bị chỉ tính khi kết nối và trạng thái đã xác minh', () => {
  const { state, tick } = fixture();
  online(state);
  tick(1000);
  state.ingest('control', { event: 'status', verified: true, sessionId: 'session-1', revision: 1,
    reported: { light: 'ON', ac: 'OFF' }, pending: {} });
  tick(2000);
  state.ingest('connection', 'disconnected');
  tick(5000);
  online(state, 'session-2');
  tick(3000);
  const light = state.statistics().devices.light;
  assert.deepEqual(light, { changes: 1, onMs: 2000, offMs: 4000 });
});

test('vòng đời cảnh báo và lịch sử có giới hạn, truy xuất theo thời gian', () => {
  const { state, tick } = fixture({ historyLimit: 3 });
  online(state);
  state.ingest('watchdog', { active: true });
  state.ingest('watchdog', { active: true });
  state.ingest('watchdog', { active: false });
  assert.equal(state.snapshot().alerts.some((alert) => alert.code === 'telemetry_lost'), false);
  for (let i = 0; i < 5; i++) {
    tick(1000);
    state.ingest('telemetry', { sessionId: 'session-1', revision: 0,
      temperature: 25 + i, humidity: 40, ldr: 1000, pir: 'HIGH' });
  }
  assert.equal(state.recent({ group: 'sensor', limit: 100 }).length, 3);
  const records = state.recent({ group: 'sensor', from: new Date(1004000).toISOString(), limit: 1 });
  assert.equal(records.length, 1);
  assert.match(records[0].timestamp, /Z$/);
  assert.throws(() => state.recent({ from: 'bad' }), /không hợp lệ/);
});

test('cảnh báo telemetry lỗi, nhiệt độ cao và có người trong môi trường tối được giải quyết', () => {
  const { state } = fixture();
  online(state);
  state.ingest('invalid_telemetry', 'invalid');
  assert.ok(state.snapshot().alerts.some((alert) => alert.code === 'invalid_telemetry'));
  state.ingest('telemetry', { sessionId: 'session-1', revision: 0,
    temperature: 31, humidity: 40, ldr: 2001, pir: 'HIGH' });
  assert.ok(!state.snapshot().alerts.some((alert) => alert.code === 'invalid_telemetry'));
  assert.ok(state.snapshot().alerts.some((alert) => alert.code === 'temperature_high'));
  assert.ok(state.snapshot().alerts.some((alert) => alert.code === 'occupied_dark'));
  state.ingest('telemetry', { sessionId: 'session-1', revision: 0,
    temperature: 30, humidity: 40, ldr: 2000, pir: 'HIGH' });
  assert.ok(!state.snapshot().alerts.some((alert) => ['temperature_high', 'occupied_dark'].includes(alert.code)));
  assert.ok(state.recent({ group: 'system' }).some((event) => event.event === 'alert_resolved'));
});

test('lịch sử cùng mili giây trả bản ghi mới nhất trước', () => {
  const { state } = fixture();
  online(state);
  for (const temperature of [20, 21, 22]) state.ingest('telemetry', {
    sessionId: 'session-1', revision: 0, temperature, humidity: 40, ldr: 1000, pir: 'HIGH'
  });
  assert.equal(state.recent({ group: 'sensor', limit: 1 })[0].temperature, 22);
});

test('ACK revision cũ không làm mới thời điểm reported đã đối chiếu', () => {
  const { state, tick, now } = fixture();
  online(state, 'session-1', { light: 'OFF', ac: 'OFF' }, 5);
  const statusAt = state.snapshot().device.statusAt;
  const cmd = created('older-ack', 'light', 'ON', 'manual', now());
  state.ingest('control', cmd);
  tick(500);
  state.ingest('control', { ...cmd, event: 'command_confirmed', revision: 4, reportedRevision: 5,
    confirmedAt: now(), latencyMs: 500, reported: { light: 'OFF', ac: 'OFF' }, pending: {} });
  assert.equal(state.snapshot().device.statusAt, statusAt);
  assert.equal(state.snapshot().devices.light.reported, 'OFF');
  assert.equal(state.statistics().confirmed, 1);
});

test('sự kiện chế độ được ghi một lần dù hai nhánh tới khác thứ tự', () => {
  const { state } = fixture();
  state.ingest('control', { event: 'control_mode_changed', mode: 'MANUAL' });
  state.ingest('mode', 'MANUAL');
  assert.equal(state.snapshot().mode, 'MANUAL');
  assert.equal(state.recent({ group: 'system' }).filter((item) => item.event === 'mode_changed').length, 1);
});
