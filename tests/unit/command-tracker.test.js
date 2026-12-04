const test = require('node:test');
const assert = require('node:assert/strict');
const { CommandTracker } = require('../../node-red/lib/command-tracker');

function setup() {
  let now = 1000;
  let counter = 0;
  const tracker = new CommandTracker({ clock: () => now, randomId: () => `id-${++counter}` });
  const sync = tracker.beginSync();
  const snapshot = { type: 'snapshot', requestId: sync.requestId, sessionId: 'session-1', revision: 0, light: 'OFF', ac: 'OFF' };
  assert.equal(tracker.snapshot(snapshot), true);
  return { tracker, tick: (ms) => { now += ms; }, snapshot };
}

const ack = (command, revision, states = { light: 'OFF', ac: 'OFF' }) => ({
  type: 'ack', ...command, result: 'applied', revision, ...states, [command.device]: command.command
});

test('commandId khác nhau dù hai lệnh cùng mili giây', () => {
  const { tracker } = setup();
  const a = tracker.issue('light', 'ON', 'manual');
  const b = tracker.issue('light', 'OFF', 'manual');
  assert.notEqual(a.commandId, b.commandId);
  assert.equal(tracker.events.at(-2).type, 'command_superseded');
});

test('ACK phải khớp ID, phiên, thiết bị, lệnh và trạng thái', () => {
  const { tracker } = setup();
  const cmd = tracker.issue('light', 'ON', 'manual');
  for (const invalid of [
    { ...ack(cmd, 1), commandId: 'wrong' }, { ...ack(cmd, 1), sessionId: 'other' },
    { ...ack(cmd, 1), device: 'ac' }, { ...ack(cmd, 1), light: 'OFF' },
    { ...ack(cmd, 1), result: 'unknown' }
  ]) assert.equal(tracker.acknowledge(invalid), false);
  assert.equal(tracker.pending.light.commandId, cmd.commandId);
  assert.equal(tracker.acknowledge(ack(cmd, 1)), true);
  assert.equal(tracker.acknowledge(ack(cmd, 1)), false);
  assert.equal(tracker.events.filter((event) => event.type === 'command_confirmed').length, 1);
});

test('ACK rejected kết thúc pending và không báo thành công', () => {
  const { tracker } = setup();
  const cmd = tracker.issue('light', 'ON', 'manual');
  assert.equal(tracker.acknowledge({ ...ack(cmd, 1), result: 'rejected', light: 'OFF' }), true);
  assert.equal(tracker.pending.light, null);
  assert.equal(tracker.events.at(-1).type, 'command_rejected');
  assert.equal(tracker.events.filter((event) => event.type === 'command_confirmed').length, 0);
});

test('snapshot retained hoặc không có challenge không xác nhận lệnh', () => {
  const { tracker, snapshot } = setup();
  const cmd = tracker.issue('light', 'ON', 'manual');
  assert.equal(tracker.snapshot({ ...snapshot, light: 'ON' }, true), false);
  assert.equal(tracker.snapshot({ ...snapshot, light: 'ON' }), false);
  assert.equal(tracker.pending.light.commandId, cmd.commandId);
});

test('timeout đúng 10 giây; ACK cũ không xóa lệnh mới', () => {
  const { tracker, tick } = setup();
  const old = tracker.issue('light', 'ON', 'manual');
  tick(9999); tracker.expire(); assert.ok(tracker.pending.light);
  tick(1); tracker.expire(); tracker.expire();
  assert.equal(tracker.pending.light, null);
  assert.equal(tracker.events.filter((event) => event.type === 'command_timeout').length, 1);
  const next = tracker.issue('light', 'OFF', 'manual');
  assert.equal(tracker.acknowledge(ack(old, 1)), false);
  assert.equal(tracker.pending.light.commandId, next.commandId);
  assert.equal(tracker.acknowledge(ack(next, 2)), true);
  assert.equal(tracker.acknowledge(ack(old, 3)), false);
  assert.equal(tracker.reported.light, 'OFF');
});

test('hai thiết bị pending độc lập và ACK cũ không đảo reported', () => {
  const { tracker } = setup();
  const light = tracker.issue('light', 'ON', 'manual');
  const ac = tracker.issue('ac', 'ON', 'manual');
  assert.equal(tracker.acknowledge(ack(ac, 2, { light: 'ON', ac: 'OFF' })), true);
  assert.equal(tracker.acknowledge(ack(light, 1)), true);
  assert.equal(tracker.reported.ac, 'ON');
  assert.equal(tracker.pending.light, null);
});

test('reconnect hủy pending và chờ snapshot mới đúng challenge', () => {
  const { tracker } = setup();
  tracker.issue('light', 'ON', 'manual');
  const sync = tracker.beginSync();
  assert.equal(tracker.pending.light, null);
  assert.equal(tracker.issue('ac', 'ON', 'manual'), null);
  assert.equal(tracker.snapshot({ type: 'snapshot', sessionId: 'session-2', revision: 0, light: 'OFF', ac: 'OFF' }, false), false);
  assert.equal(tracker.snapshot({ type: 'snapshot', requestId: sync.requestId, sessionId: 'session-2', revision: 0, light: 'OFF', ac: 'OFF' }), true);
});

test('AUTO chỉ phục hồi một lần khi điều kiện và dữ liệu còn mới', () => {
  const { tracker, tick } = setup();
  const first = tracker.issue('ac', 'ON', 'automation');
  assert.equal(tracker.issue('ac', 'ON', 'automation'), null);
  tick(10000); tracker.expire();
  assert.equal(tracker.issue('ac', 'ON', 'automation'), null);
  assert.equal(tracker.recoverAuto('ac', 'ON', { mode: 'MANUAL', telemetryAt: 11000, reportedAt: 11000 }), null);
  assert.equal(tracker.recoverAuto('ac', 'OFF', { mode: 'AUTO', telemetryAt: 11000, reportedAt: 11000 }), null);
  assert.equal(tracker.recoverAuto('ac', 'ON', { mode: 'AUTO', telemetryAt: -20000, reportedAt: 11000 }), null);
  const retry = tracker.recoverAuto('ac', 'ON', { mode: 'AUTO', telemetryAt: 11000, reportedAt: 11000 });
  assert.ok(retry);
  assert.notEqual(retry.commandId, first.commandId);
  tick(10000); tracker.expire();
  assert.equal(tracker.recoverAuto('ac', 'ON', { mode: 'AUTO', telemetryAt: 21000, reportedAt: 21000 }), null);
  assert.equal(tracker.issue('ac', 'ON', 'automation'), null);
});

test('ACK muộn chỉ xác nhận chính lệnh đã timeout và không lặp sự kiện', () => {
  const { tracker, tick } = setup();
  const cmd = tracker.issue('light', 'ON', 'manual');
  tick(10000);
  assert.equal(tracker.acknowledge(ack(cmd, 1)), true);
  assert.equal(tracker.acknowledge(ack(cmd, 1)), false);
  assert.equal(tracker.events.filter((event) => event.type === 'command_timeout').length, 1);
  assert.equal(tracker.events.filter((event) => event.type === 'late_ack').length, 1);
});

test('định danh mặc định không trùng giữa các instance và được giới hạn độ dài', () => {
  const first = new CommandTracker();
  const second = new CommandTracker();
  const firstSync = first.beginSync();
  const secondSync = second.beginSync();
  assert.notEqual(firstSync.requestId, secondSync.requestId);
  assert.ok(firstSync.requestId.length <= 64);
  assert.ok(secondSync.requestId.length <= 64);
  const tooLong = new CommandTracker({ randomId: () => 'x'.repeat(65) });
  assert.throws(() => tooLong.beginSync(), /không hợp lệ/);
});

test('reported không bị bản tin cùng phiên có revision cũ hơn ghi đè', () => {
  const { tracker } = setup();
  const cmd = tracker.issue('light', 'ON', 'manual');
  assert.equal(tracker.acknowledge(ack(cmd, 5)), true);
  const sync = tracker.beginSync();
  assert.equal(tracker.snapshot({ type: 'snapshot', requestId: sync.requestId, sessionId: 'session-1',
    revision: 4, light: 'OFF', ac: 'OFF' }), false);
  assert.equal(tracker.reported.light, 'ON');
  assert.equal(tracker.verified, false);
});

test('ACK lỗi định dạng, retained và revision sai không xác nhận', () => {
  const { tracker } = setup();
  const cmd = tracker.issue('light', 'ON', 'manual');
  assert.equal(tracker.acknowledge(ack(cmd, 1), true), false);
  assert.equal(tracker.acknowledge({ ...ack(cmd, 1), commandId: 'x'.repeat(65) }), false);
  assert.equal(tracker.acknowledge({ ...ack(cmd, 1), revision: -1 }), false);
  assert.equal(tracker.acknowledge({ ...ack(cmd, 1), revision: 1.2 }), false);
  assert.equal(tracker.pending.light.commandId, cmd.commandId);
});

test('đồng bộ chỉ nhận phiên mong đợi, không quay về phiên đã thay thế', () => {
  const { tracker } = setup();
  const request = tracker.beginSync('session-2');
  const snapshot = { type: 'snapshot', requestId: request.requestId, sessionId: 'session-2',
    revision: 0, light: 'OFF', ac: 'OFF' };
  assert.equal(tracker.snapshot({ ...snapshot, sessionId: 'session-1' }), false);
  assert.equal(tracker.snapshot(snapshot, true), false);
  assert.equal(tracker.snapshot(snapshot), true);
  const next = tracker.beginSync('session-1');
  assert.equal(tracker.snapshot({ ...snapshot, requestId: next.requestId, sessionId: 'session-1' }), false);
});

test('snapshot cùng revision nhưng mâu thuẫn không ghi đè reported', () => {
  const { tracker } = setup();
  const request = tracker.beginSync('session-1');
  assert.equal(tracker.snapshot({ type: 'snapshot', requestId: request.requestId,
    sessionId: 'session-1', revision: 0, light: 'ON', ac: 'OFF' }), false);
  assert.equal(tracker.reported.light, 'OFF');
});
