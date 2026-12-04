const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { CommandTracker } = require("../../node-red/lib/command-tracker");

const flowPath = path.resolve(__dirname, "..", "..", "node-red", "flows.json");
const flow = JSON.parse(fs.readFileSync(flowPath, "utf8"));
const firmware = ["include/config.h", "src/main.cpp", "src/sensors.cpp", "src/devices.cpp", "src/mqtt_client.cpp"]
  .map((file) => fs.readFileSync(path.resolve(__dirname, "../../firmware/esp32", file), "utf8")).join("\n");
const testEnv = { MQTT_TELEMETRY_TOPIC: "iot/test-02b/telemetry", MQTT_STATUS_TOPIC: "iot/test-02b/status", MQTT_COMMAND_TOPIC: "iot/test-02b/command" };
const byId = new Map(flow.map((node) => [node.id, node]));

function find(name) {
  const found = flow.find((node) => node.name === name);
  assert.ok(found, `Thiếu node: ${name}`);
  return found;
}

function store(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    get: (key) => values.get(key),
    set: (key, value) => values.set(key, value),
    values
  };
}

function fakeClock(start = 1_000_000) {
  let now = start;
  let nextId = 1;
  const timers = [];
  return {
    now: () => now,
    setTimeout(callback, delay) {
      const timer = { id: nextId++, callback, delay, at: now + delay, fired: false };
      timers.push(timer);
      return timer.id;
    },
    tick(ms) {
      now += ms;
      let fired;
      do {
        fired = false;
        for (const timer of timers) {
          if (!timer.fired && timer.at <= now) {
            timer.fired = true;
            timer.callback();
            fired = true;
          }
        }
      } while (fired);
    },
    timers
  };
}

function runFunction(functionNode, msg, options = {}) {
  const context = options.context || store();
  const flowContext = options.flow || store();
  const sent = [];
  const created = [];
  const timers = [];
  const clock = options.clock;
  if (functionNode.name === "Automation + State - Week 08" && context.get("automation") &&
      !context.get("commandTracker") && !options.unverified) {
    const tracker = new CommandTracker({ clock: clock ? clock.now : () => Date.now() });
    const state = context.get("automation");
    tracker.sessionId = "test-session";
    tracker.verified = true;
    tracker.revision = 0;
    tracker.reported = { ...state.reported };
    tracker.desired = { light: state.light, ac: state.ac };
    context.set("commandTracker", tracker);
  }
  const runtimeNode = {
    warn: () => {},
    status: () => {},
    send: (messages) => {
      if (messages?.[1]?.payload?.event === "command_created") created.push(messages);
      else sent.push(messages);
    }
  };
  const fakeSetTimeout = (callback, delay) => {
    if (clock) return clock.setTimeout(callback, delay);
    timers.push({ callback, delay });
    return timers.length;
  };
  const execute = new Function(
    "msg", "context", "flow", "node", "env", "setTimeout", "global",
    functionNode.func
  );
  const originalNow = Date.now;
  if (clock) Date.now = clock.now;
  let result;
  try {
    const globalContext = { get: () => class extends CommandTracker {
      constructor(options) { super({ ...options, clock: clock ? clock.now : () => Date.now() }); }
    } };
    result = execute(msg, context, flowContext, runtimeNode, store(testEnv), fakeSetTimeout, globalContext);
  } finally {
    Date.now = originalNow;
  }
  return { result, context, flow: flowContext, sent, created, timers: clock ? clock.timers : timers, clock };
}

function automationState(overrides = {}) {
  return {
    light: "OFF",
    ac: "OFF",
    reported: { light: "OFF", ac: "OFF" },
    pending: {},
    pendingSince: {},
    pendingTimedOut: {},
    lastValidTelemetryAt: null,
    lightCandidate: null,
    lightCandidateSince: null,
    lastAcChangeAt: 0,
    ...overrides
  };
}

function telemetry(overrides = {}) {
  return {
    topic: "iot/test-02b/telemetry",
    retain: false,
    payload: {
      temperature: 28,
      humidity: 60,
      ldr: 1000,
      pir: "HIGH",
      ...overrides
    }
  };
}

function commands(result) {
  return result?.[0] ? result[0].map((msg) => {
    assert.match(msg.payload.commandId, /^[A-Za-z0-9_-]{1,64}$/);
    return { device: msg.payload.device, command: msg.payload.command };
  }) : [];
}

test("JSON có ID duy nhất và mọi dây nối đều hợp lệ", () => {
  assert.equal(byId.size, flow.length, "Có node ID trùng lặp");
  for (const node of flow) {
    for (const port of node.wires || []) {
      for (const target of port) {
        assert.ok(byId.has(target), `${node.name || node.id} nối tới ID không tồn tại: ${target}`);
      }
    }
  }
});

test("các Function node đều biên dịch được", () => {
  for (const node of flow.filter((item) => item.type === "function")) {
    assert.doesNotThrow(
      () => new Function("msg", "context", "flow", "node", "env", "setTimeout", node.func),
      `Function lỗi cú pháp: ${node.name}`
    );
    if (node.initialize) {
      assert.doesNotThrow(
        () => new Function("context", "flow", "node", "env", node.initialize),
        `Initialize lỗi cú pháp: ${node.name}`
      );
    }
  }
});

test("broker và topic MQTT dùng biến cấu hình chung", () => {
  const broker = flow.find((node) => node.type === "mqtt-broker");
  assert.equal(broker.broker, "${MQTT_HOST}");
  assert.equal(broker.port, "${MQTT_PORT}");
  assert.equal(flow.find((node) => node.type === "mqtt in" && node.name === "Telemetry").topic,
    "${MQTT_TELEMETRY_TOPIC}");
  assert.equal(flow.find((node) => node.type === "mqtt in" && node.name === "Status").topic,
    "${MQTT_STATUS_TOPIC}");
  assert.equal(flow.find((node) => node.type === "mqtt out" && node.name === "Command").topic,
    "${MQTT_COMMAND_TOPIC}");
});

test("trạng thái broker nhận cả nhãn đã dịch và khóa trạng thái Node-RED", () => {
  const normalizer = find("Chuẩn hóa kết nối MQTT");
  for (const text of ["connected", "node-red:common.status.connected"])
    assert.equal(runFunction(normalizer, { status: { fill: "green", text } }).result.payload, "connected");
  for (const text of ["disconnected", "node-red:common.status.disconnected"])
    assert.equal(runFunction(normalizer, { status: { fill: "red", text } }).result.payload, "disconnected");
});

test("chỉ AUTO gate đưa telemetry vào state machine", () => {
  const telemetry = find("Telemetry");
  const validator = find("Kiểm tra telemetry");
  const verified = find("Chỉ telemetry phiên đã xác minh");
  const gate = find("AUTO / MANUAL Gate");
  const automation = find("Automation + State - Week 08");
  assert.deepEqual(telemetry.wires[0], [validator.id]);
  assert.ok(validator.wires[0].includes(verified.id));
  assert.ok(verified.wires[0].includes(gate.id));
  assert.ok(gate.wires[0].includes(automation.id));
  assert.ok(!telemetry.wires[0].includes(automation.id));
  const mqttOut = find("Command");
  assert.deepEqual(mqttOut.wires, []);
});

test("AUTO là mặc định và MANUAL chặn nhánh tự động", () => {
  const manager = find("Quản lý chế độ AUTO / MANUAL");
  const gate = find("AUTO / MANUAL Gate");
  const flowContext = store();

  const refreshed = runFunction(manager, { topic: "control/mode/refresh", payload: "" },
    { flow: flowContext }).result;
  assert.equal(refreshed[0].payload, "AUTO");
  assert.equal(refreshed[1], null, "Đồng bộ UI không được giả thành sự kiện đổi mode");
  assert.equal(flowContext.get("controlMode"), "AUTO");
  assert.ok(runFunction(gate, { payload: { temperature: 25 } }, { flow: flowContext }).result);

  const changed = runFunction(manager, { topic: "control/mode", payload: "MANUAL" },
    { flow: flowContext }).result;
  assert.equal(changed[1].payload, "MANUAL");
  assert.equal(flowContext.get("controlMode"), "MANUAL");
  assert.equal(runFunction(gate, { payload: { temperature: 25 } }, { flow: flowContext }).result, null);
});

test("lệnh thủ công chuyển MANUAL trước và vẫn đi qua state manager", () => {
  const coordinator = find("Lệnh thủ công → MANUAL");
  const flowContext = store({ controlMode: "AUTO" });
  const { result } = runFunction(coordinator,
    { payload: { device: "light", command: "ON" } }, { flow: flowContext });
  assert.equal(flowContext.get("controlMode"), "MANUAL");
  assert.equal(result[0].payload, "MANUAL");
  assert.deepEqual(result[1].payload, { device: "light", command: "ON" });
  assert.deepEqual(coordinator.wires[1], [find("Automation + State - Week 08").id]);
});

test("AUTO giữ BR1 6 giây và phát command khi điều kiện đã ổn định", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const telemetry = {
    topic: "iot/test-02b/telemetry",
    retain: false,
    payload: { temperature: 31, humidity: 60, ldr: 2500, pir: "HIGH" }
  };

  const first = runFunction(automation, telemetry, { context });
  assert.equal(first.created.length, 1);
  assert.equal(first.created[0][1].payload.event, "command_created");
  assert.equal(first.created[0][1].payload.commandId, first.result[0][0].payload.commandId);
  assert.deepEqual(commands(first.result), [{ device: "ac", command: "ON" }]);
  const state = context.get("automation");
  state.lightCandidateSince = Date.now() - 7000;
  state.pending = {};
  state.pendingSince = {};
  state.ac = "ON";

  const second = runFunction(automation, telemetry, { context });
  assert.deepEqual(commands(second.result), [{ device: "light", command: "ON" }]);
});

test("BR2 chặn đảo AC trong 10 giây và cho phép sau cooldown", () => {
  const automation = find("Automation + State - Week 08");
  const state = automationState({
    ac: "ON",
    reported: { light: "OFF", ac: "ON" },
    lastAcChangeAt: Date.now()
  });
  const context = store({ automation: state });
  const telemetry = {
    topic: "iot/test-02b/telemetry",
    retain: false,
    payload: { temperature: 25, humidity: 60, ldr: 1000, pir: "HIGH" }
  };

  assert.equal(runFunction(automation, telemetry, { context }).result[0], null);
  state.lastAcChangeAt = Date.now() - 11000;
  const afterCooldown = runFunction(automation, telemetry, { context }).result;
  assert.deepEqual(commands(afterCooldown), [{ device: "ac", command: "OFF" }]);
});

test("snapshot retained hoặc mới không ACK pending; ACK đúng mới xác nhận", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const command = runFunction(automation, { topic: "control/manual",
    payload: { device: "light", command: "ON" } }, { context }).result[0][0].payload;
  const tracker = context.get("commandTracker");
  tracker.challenge = "request-1";
  const status = { topic: "iot/test-02b/status", payload: { type: "snapshot", requestId: "request-1",
    sessionId: "test-session", revision: 0, light: "ON", ac: "OFF" } };

  runFunction(automation, { ...status, retain: true }, { context });
  assert.equal(context.get("automation").pending.light, "ON");
  runFunction(automation, { ...status, retain: false }, { context });
  assert.equal(context.get("automation").pending.light, "ON");
  runFunction(automation, { ...status, retain: false, payload: {
    type: "ack", ...command, result: "applied", revision: 1, light: "ON", ac: "OFF"
  } }, { context });
  assert.equal(context.get("automation").pending.light, undefined);
  assert.equal(context.get("automation").reported.light, "ON");
});

test("pending timeout đúng 10 giây và không phát cảnh báo trùng", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const clock = fakeClock();
  const execution = runFunction(automation, {
    topic: "control/manual",
    payload: { device: "light", command: "ON" }
  }, { context, clock });

  assert.equal(execution.timers.length, 1);
  assert.equal(execution.timers[0].delay, 10000);
  clock.tick(10000);
  assert.equal(execution.sent.length, 1);
  assert.equal(execution.sent[0][1].payload.event, "pending_timeout");
  assert.equal(execution.sent[0][1].payload.device, "light");
  clock.tick(10000);
  assert.equal(execution.sent.length, 1, "Không được lặp cảnh báo cho cùng một command");
});

test("telemetry lỗi không sinh AUTO command", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const result = runFunction(automation, {
    topic: "iot/test-02b/telemetry",
    retain: false,
    payload: { temperature: "31", humidity: 60, ldr: 5000, pir: "MAYBE" }
  }, { context }).result;
  assert.equal(result, null);

  const invalidHumidity = runFunction(automation, {
    topic: "iot/test-02b/telemetry",
    retain: false,
    payload: { temperature: 31, humidity: 120, ldr: 2500, pir: "HIGH" }
  }, { context }).result;
  assert.equal(invalidHumidity, null);
});

test("telemetry giả dạng command không kích hoạt nhánh MANUAL", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const result = runFunction(automation, {
    topic: "iot/test-02b/telemetry",
    payload: { device: "light", command: "ON" }
  }, { context }).result;
  assert.equal(result, null);
  assert.equal(context.get("automation").light, "OFF");
  assert.equal(runFunction(automation, {
    topic: "unexpected/topic",
    payload: { temperature: 31, humidity: 40, ldr: 2500, pir: "HIGH" }
  }, { context }).result, null);
  assert.equal(context.get("automation").ac, "OFF");
});

test("mẫu telemetry lỗi xóa candidate BR1 mà không gửi command", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState({
    lightCandidate: "ON", lightCandidateSince: Date.now() - 5000
  }) });
  assert.equal(runFunction(automation, {
    topic: "control/invalid-telemetry", payload: "Telemetry không hợp lệ"
  }, { context }).result, null);
  assert.equal(context.get("automation").lightCandidate, null);
});

test("chuyển mode xóa candidate và buộc chờ telemetry mới", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState({
    lightCandidate: "ON",
    lightCandidateSince: Date.now() - 5000,
    lastValidTelemetryAt: Date.now()
  }) });
  runFunction(automation, { topic: "control/mode", payload: "AUTO" }, { context });
  const state = context.get("automation");
  assert.equal(state.lightCandidate, null);
  assert.equal(state.lightCandidateSince, null);
  assert.equal(state.lastValidTelemetryAt, null);
});

test("Dashboard có đủ dữ liệu, mode, điều khiển, cảnh báo và pending", () => {
  const labels = new Set(flow.filter((node) => node.type === "ui-text").map((node) => node.label));
  for (const label of [
    "Nhiệt độ", "Độ ẩm", "LDR", "PIR", "Đèn", "Máy lạnh",
    "Chế độ hiện tại", "Cảnh báo", "Xác nhận lệnh"
  ]) assert.ok(labels.has(label), `Thiếu trường Dashboard: ${label}`);
  for (const name of ["UI Light ON", "UI Light OFF", "UI AC ON", "UI AC OFF"]) find(name);
  find("Dashboard kết nối / mở lại");
});

test("firmware giữ đúng GPIO, MQTT contract và không có AUTO cục bộ", () => {
  for (const [name, pin] of Object.entries({
    DHTPIN: 4, LDRPIN: 34, PIRPIN: 13, RELAY_LIGHT: 18, RELAY_AC: 19
  })) assert.match(firmware, new RegExp(`#define\\s+${name}\\s+${pin}\\b`));
  assert.match(firmware, /mqtt\.setServer\(MQTT_HOST, MQTT_PORT\)/);
  assert.match(firmware, /#include <mqtt_config\.h>/);
  assert.match(firmware, /READ_INTERVAL\s*=\s*3000/);
  assert.match(firmware, /RELAY_ON_LEVEL\s*=\s*HIGH/);
  assert.match(firmware, /RELAY_OFF_LEVEL\s*=\s*LOW/);
  assert.match(firmware, /sample\.temperature\s*>=\s*-40\s*&&\s*sample\.temperature\s*<=\s*80/);
  assert.match(firmware, /sample\.humidity\s*>=\s*0\s*&&\s*sample\.humidity\s*<=\s*100/);
  assert.equal(fs.existsSync(path.resolve(__dirname, "../../firmware/esp32/src/sketch.ino")), false);
  assert.match(firmware, /publishMessage\(TOPIC_TELEMETRY, payload, false\)/);
  assert.match(firmware, /publishMessage\(TOPIC_STATUS, payload, true\)/);
  assert.match(firmware, /publishMessage\(TOPIC_STATUS, ack, false\)/);
  assert.match(firmware, /mqtt\.setBufferSize\(768\)/);
  // Topic is capped at 128 bytes; include maximal IDs, revision and MQTT framing.
  const maxAck = JSON.stringify({ type: "ack", commandId: "x".repeat(64),
    sessionId: "s".repeat(64), device: "light", command: "OFF",
    result: "rejected", revision: 4294967295, light: "OFF", ac: "OFF" });
  const maxSnapshot = JSON.stringify({ type: "snapshot", requestId: "r".repeat(64),
    sessionId: "s".repeat(64), revision: 4294967295, light: "OFF", ac: "OFF" });
  assert.ok(Buffer.byteLength(maxAck) + 1 <= 384);
  assert.ok(Buffer.byteLength(maxSnapshot) + 1 <= 320);
  for (const payload of [maxAck, maxSnapshot]) assert.ok(Buffer.byteLength(payload) + 128 + 7 < 768);
  assert.match(firmware, /mqtt\.subscribe\(TOPIC_COMMAND\)/);
  assert.match(firmware, /strcmp\(device, "light"\)/);
  assert.match(firmware, /strcmp\(device, "ac"\)/);
  assert.doesNotMatch(firmware, /lightState\s*=\s*hasPerson/);
  assert.doesNotMatch(firmware, /temperature\s*>\s*30[^;]*acState/s);
  const diagram = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../firmware/esp32/diagram.json"), "utf8"));
  for (const [part, pin] of [["dht:SDA", "esp:D4"], ["ldr:AO", "esp:D34"], ["pir:OUT", "esp:D13"],
    ["relay_light:IN", "esp:D18"], ["relay_ac:IN", "esp:D19"]]) {
    assert.ok(diagram.connections.some(([a, b]) => (a === part && b === pin) || (a === pin && b === part)), `${part} phải nối ${pin}`);
  }
});

test("R1: PIR HIGH và LDR 2001 bật đèn sau BR1", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  assert.deepEqual(commands(runFunction(automation, telemetry({ ldr: 2001 }), { context, clock }).result), []);
  clock.tick(6000);
  assert.deepEqual(commands(runFunction(automation, telemetry({ ldr: 2001 }), { context, clock }).result),
    [{ device: "light", command: "ON" }]);
});

test("R2: LDR 2000 là sáng và tắt đèn sau BR1", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState({
    light: "ON", reported: { light: "ON", ac: "OFF" }
  }) });
  assert.deepEqual(commands(runFunction(automation, telemetry({ ldr: 2000 }), { context, clock }).result), []);
  clock.tick(6000);
  assert.deepEqual(commands(runFunction(automation, telemetry({ ldr: 2000 }), { context, clock }).result),
    [{ device: "light", command: "OFF" }]);
});

test("R3/R4 và hysteresis đúng tại 26, 30 và 31°C", () => {
  const automation = find("Automation + State - Week 08");

  let context = store({ automation: automationState() });
  assert.deepEqual(commands(runFunction(automation, telemetry({ temperature: 31 }), { context }).result),
    [{ device: "ac", command: "ON" }]);

  context = store({ automation: automationState({ ac: "ON", reported: { light: "OFF", ac: "ON" } }) });
  assert.deepEqual(commands(runFunction(automation, telemetry({ temperature: 30 }), { context }).result), []);
  assert.deepEqual(commands(runFunction(automation, telemetry({ temperature: 27 }), { context }).result), []);

  context = store({ automation: automationState({ ac: "ON", reported: { light: "OFF", ac: "ON" } }) });
  assert.deepEqual(commands(runFunction(automation, telemetry({ temperature: 26 }), { context }).result),
    [{ device: "ac", command: "OFF" }]);

  context = store({ automation: automationState() });
  assert.deepEqual(commands(runFunction(automation, telemetry({ temperature: 30 }), { context }).result), []);
});

test("R5: PIR LOW yêu cầu AC OFF ngay và Light OFF theo BR1", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState({
    light: "ON", ac: "ON", reported: { light: "ON", ac: "ON" }
  }) });
  const sample = telemetry({ pir: "LOW", ldr: 2500, temperature: 31 });
  assert.deepEqual(commands(runFunction(automation, sample, { context, clock }).result),
    [{ device: "ac", command: "OFF" }]);
  context.get("automation").pending = {};
  context.get("automation").pendingSince = {};
  clock.tick(6000);
  assert.deepEqual(commands(runFunction(automation, sample, { context, clock }).result),
    [{ device: "light", command: "OFF" }]);
});

test("BR1 chưa đủ 6 giây không đổi, đúng 6 giây mới đổi", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const dark = telemetry({ ldr: 2001 });
  runFunction(automation, dark, { context, clock });
  clock.tick(5999);
  assert.deepEqual(commands(runFunction(automation, dark, { context, clock }).result), []);
  clock.tick(1);
  assert.deepEqual(commands(runFunction(automation, dark, { context, clock }).result),
    [{ device: "light", command: "ON" }]);
});

test("BR1 đặt lại candidate khi điều kiện dao động", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  runFunction(automation, telemetry({ ldr: 2001 }), { context, clock });
  clock.tick(3000);
  runFunction(automation, telemetry({ ldr: 2000 }), { context, clock });
  assert.equal(context.get("automation").lightCandidate, null);
  clock.tick(3000);
  runFunction(automation, telemetry({ ldr: 2001 }), { context, clock });
  clock.tick(5999);
  assert.deepEqual(commands(runFunction(automation, telemetry({ ldr: 2001 }), { context, clock }).result), []);
  clock.tick(1);
  assert.deepEqual(commands(runFunction(automation, telemetry({ ldr: 2001 }), { context, clock }).result),
    [{ device: "light", command: "ON" }]);
});

test("gián đoạn telemetry đúng 30 giây làm BR1 đếm lại", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const dark = telemetry({ ldr: 2001 });
  runFunction(automation, dark, { context, clock });
  clock.tick(30000);
  assert.deepEqual(commands(runFunction(automation, dark, { context, clock }).result), []);
  clock.tick(5999);
  assert.deepEqual(commands(runFunction(automation, dark, { context, clock }).result), []);
  clock.tick(1);
  assert.deepEqual(commands(runFunction(automation, dark, { context, clock }).result),
    [{ device: "light", command: "ON" }]);
});

test("BR2 kiểm tra trước, đúng và sau mốc 10 giây bằng fake clock", () => {
  const automation = find("Automation + State - Week 08");
  const offRequest = telemetry({ temperature: 26 });

  for (const [elapsed, shouldSwitch] of [[9999, false], [10000, true], [10001, true]]) {
    const clock = fakeClock();
    const context = store({ automation: automationState({
      ac: "ON",
      reported: { light: "OFF", ac: "ON" },
      lastAcChangeAt: clock.now()
    }) });
    clock.tick(elapsed);
    const output = commands(runFunction(automation, offRequest, { context, clock }).result);
    assert.deepEqual(output, shouldSwitch ? [{ device: "ac", command: "OFF" }] : [],
      `Sai tại ${elapsed} ms`);
  }
});

test("MANUAL không bị telemetry AUTO ghi đè và quay lại AUTO cần mẫu mới", () => {
  const manager = find("Quản lý chế độ AUTO / MANUAL");
  const coordinator = find("Lệnh thủ công → MANUAL");
  const gate = find("AUTO / MANUAL Gate");
  const automation = find("Automation + State - Week 08");
  const flowContext = store({ controlMode: "AUTO" });
  const context = store({ automation: automationState() });

  const manual = runFunction(coordinator,
    { payload: { device: "light", command: "ON" } }, { flow: flowContext }).result;
  runFunction(manager, manual[0], { flow: flowContext });
  runFunction(automation, manual[1], { context });
  assert.equal(flowContext.get("controlMode"), "MANUAL");
  assert.equal(runFunction(gate, telemetry({ ldr: 1000 }), { flow: flowContext }).result, null);
  assert.equal(context.get("automation").light, "ON");

  const modeChange = runFunction(manager,
    { topic: "control/mode", payload: "AUTO" }, { flow: flowContext }).result[1];
  runFunction(automation, modeChange, { context });
  assert.equal(context.get("automation").lastValidTelemetryAt, null);
  assert.ok(runFunction(gate, telemetry({ ldr: 1000 }), { flow: flowContext }).result);
});

test("Dashboard reconnect chỉ đồng bộ mode, không tạo sự kiện đổi mode", () => {
  const manager = find("Quản lý chế độ AUTO / MANUAL");
  const flowContext = store({ controlMode: "MANUAL" });
  for (const payload of ["connect", "lost", "client-reconnected", "change"]) {
    const result = runFunction(manager, { payload }, { flow: flowContext }).result;
    assert.equal(result[0].payload, "MANUAL");
    assert.equal(result[1], null);
    assert.equal(flowContext.get("controlMode"), "MANUAL");
  }
});

test("AUTO không phát lại command khi desired đã giống nhau hoặc đang pending", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const hot = telemetry({ temperature: 31 });
  assert.deepEqual(commands(runFunction(automation, hot, { context }).result),
    [{ device: "ac", command: "ON" }]);
  assert.deepEqual(commands(runFunction(automation, hot, { context }).result), []);
  assert.equal(context.get("automation").pending.ac, "ON");
});

test("status sai thứ tự hoặc không khớp không được xóa pending", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState({
    light: "ON",
    pending: { light: "ON" },
    pendingSince: { light: 1000 }
  }) });
  runFunction(automation, {
    topic: "iot/test-02b/status", retain: false,
    payload: { light: "OFF", ac: "OFF" }
  }, { context });
  assert.equal(context.get("automation").pending.light, "ON");
  assert.equal(context.get("automation").reported.light, "OFF");
  assert.equal(context.get("automation").light, "ON");
});

test("timeout đúng 10 giây, ACK trễ tạo recovered và không lặp", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const execution = runFunction(automation, {
    topic: "control/manual", payload: { device: "light", command: "ON" }
  }, { context, clock });
  clock.tick(9999);
  assert.equal(execution.sent.length, 0);
  clock.tick(1);
  assert.equal(execution.sent.length, 1);
  clock.tick(10000);
  assert.equal(execution.sent.length, 1);

  const ack = runFunction(automation, {
    topic: "iot/test-02b/status", retain: false,
    payload: { type: "ack", ...execution.result[0][0].payload, result: "applied", revision: 1, light: "ON", ac: "OFF" }
  }, { context, clock }).result;
  assert.equal(ack[1].payload.event, "pending_recovered");
  assert.equal(context.get("automation").pending.light, undefined);
});

test("command mới thay command cũ và timer cũ không phát cảnh báo", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const first = runFunction(automation, {
    topic: "control/manual", payload: { device: "light", command: "ON" }
  }, { context, clock });
  clock.tick(1000);
  const second = runFunction(automation, {
    topic: "control/manual", payload: { device: "light", command: "OFF" }
  }, { context, clock });
  assert.equal(second.sent.length, 1);
  assert.equal(second.sent[0][1].payload.event, "command_superseded");
  assert.equal(second.sent[0][1].payload.commandId, first.result[0][0].payload.commandId);
  clock.tick(9000);
  assert.equal(first.sent.length, 0);
  assert.equal(second.sent.length, 1);
  clock.tick(1000);
  assert.equal(first.sent.length, 0);
  assert.equal(second.sent.length, 2);
  assert.equal(second.sent[1][1].payload.command, "OFF");
  assert.equal(second.sent[1][1].payload.event, "pending_timeout");
});

test("hai lệnh cùng hạn vẫn phát timeout riêng theo commandId", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const light = runFunction(automation, { topic: "control/manual",
    payload: { device: "light", command: "ON" } }, { context, clock });
  const ac = runFunction(automation, { topic: "control/manual",
    payload: { device: "ac", command: "ON" } }, { context, clock });
  clock.tick(10000);
  assert.equal(light.sent[0][1].payload.commandId, light.result[0][0].payload.commandId);
  assert.equal(ac.sent[0][1].payload.commandId, ac.result[0][0].payload.commandId);
  assert.deepEqual(context.get("automation").pending, {});
});

test("AUTO chỉ phục hồi một lần khi telemetry và reported còn mới", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const flowContext = store({ controlMode: "AUTO" });
  const first = runFunction(automation, telemetry({ temperature: 31 }), { context, clock, flow: flowContext });
  assert.equal(first.result[0][0].payload.device, "ac");
  clock.tick(10000);
  runFunction(automation, { topic: "control/session",
    payload: { sessionId: "test-session", revision: 0 } }, { context, clock, flow: flowContext });
  const retry = runFunction(automation, telemetry({ temperature: 31 }), { context, clock, flow: flowContext });
  assert.equal(retry.result[0][0].payload.device, "ac");
  assert.notEqual(retry.result[0][0].payload.commandId, first.result[0][0].payload.commandId);
  clock.tick(10000);
  runFunction(automation, { topic: "control/session",
    payload: { sessionId: "test-session", revision: 0 } }, { context, clock, flow: flowContext });
  assert.equal(runFunction(automation, telemetry({ temperature: 31 }), { context, clock, flow: flowContext }).result[0], null);
});

test("không phục hồi AUTO sau khi chuyển MANUAL hoặc trạng thái đã cũ", () => {
  const automation = find("Automation + State - Week 08");
  for (const mode of ["MANUAL", "AUTO"]) {
    const clock = fakeClock();
    const context = store({ automation: automationState() });
    const flowContext = store({ controlMode: "AUTO" });
    runFunction(automation, telemetry({ temperature: 31 }), { context, clock, flow: flowContext });
    clock.tick(10000);
    flowContext.set("controlMode", mode);
    if (mode === "MANUAL") runFunction(automation, { topic: "control/session",
      payload: { sessionId: "test-session", revision: 0 } }, { context, clock, flow: flowContext });
    else context.get("automation").lastReportedAt = clock.now() - 30000;
    assert.equal(runFunction(automation, telemetry({ temperature: 31 }), { context, clock, flow: flowContext }).result[0], null);
  }
});

test("MANUAL không được xếp hàng khi chưa xác minh; chỉ sync đúng request mới sẵn sàng", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const flowContext = store({ controlMode: "MANUAL" });
  const options = { context, clock, flow: flowContext, unverified: true };
  const manual = runFunction(automation, { topic: "control/manual",
    payload: { device: "light", command: "ON" } }, options);
  assert.equal(manual.result[0], null);
  assert.equal(manual.sent[0][1].payload.event, "command_rejected");
  const sync = runFunction(automation, { topic: "control/mqtt", payload: "connected" }, options).result;
  const requestId = sync[0][0].payload.requestId;
  const snapshot = { type: "snapshot", requestId, sessionId: "live-session", revision: 0, light: "OFF", ac: "OFF" };
  const status = { topic: testEnv.MQTT_STATUS_TOPIC, payload: snapshot };
  assert.equal(runFunction(automation, { ...status, retain: true }, options).result, null);
  const wrong = runFunction(automation, { ...status, payload: { ...snapshot, requestId: "wrong" } }, options).result;
  assert.equal(context.get("commandTracker").verified, false);
  if (wrong) assert.equal(wrong[0][0].payload.type, "sync");
  const currentRequestId = context.get("commandTracker").challenge;
  const accepted = runFunction(automation, { ...status, payload: { ...snapshot, requestId: currentRequestId } }, options).result;
  assert.equal(accepted[0], null, "Không được phát lại MANUAL cũ khi sync xong");
  assert.equal(accepted[1].payload.verified, true);
  assert.equal(flowContext.get("verifiedDeviceSession"), "live-session");
  assert.equal(context.get("commandTracker").pending.light, null);
});

test("lệnh AUTO cũ không được phục hồi sau khi đã chuyển MANUAL", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const flowContext = store({ controlMode: "AUTO" });
  const options = { context, clock, flow: flowContext };
  runFunction(automation, telemetry({ temperature: 31 }), options);
  flowContext.set("controlMode", "MANUAL");
  runFunction(automation, { topic: "control/mode", payload: "MANUAL" }, options);
  clock.tick(10000);
  assert.equal(context.get("commandTracker").lastTimedOut.ac.recoverable, false);
  flowContext.set("controlMode", "AUTO");
  runFunction(automation, { topic: "control/mode", payload: "AUTO" }, options);
  assert.equal(context.get("commandTracker").lastTimedOut.ac.recoverable, false);
  assert.equal(context.get("automation").ac, "OFF");
});

test("khi quay AUTO trước timeout, lệnh mới phải dựa trên telemetry mới", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const flowContext = store({ controlMode: "AUTO" });
  const options = { context, clock, flow: flowContext };
  const first = runFunction(automation, telemetry({ temperature: 31 }), options).result[0][0].payload;
  flowContext.set("controlMode", "MANUAL");
  runFunction(automation, { topic: "control/mode", payload: "MANUAL" }, options);
  flowContext.set("controlMode", "AUTO");
  runFunction(automation, { topic: "control/mode", payload: "AUTO" }, options);
  clock.tick(10000);
  assert.equal(context.get("automation").ac, "OFF");
  const fresh = runFunction(automation, telemetry({ temperature: 31 }), options).result[0][0].payload;
  assert.notEqual(fresh.commandId, first.commandId);
  assert.equal(fresh.command, "ON");
});

test("snapshot đã xác minh đồng bộ desired của tracker và state machine", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const flowContext = store({ controlMode: "AUTO" });
  runFunction(automation, { topic: "control/invalid-telemetry", payload: "bad" }, { context, flow: flowContext });
  const tracker = context.get("commandTracker");
  const sync = tracker.beginSync("test-session");
  runFunction(automation, { topic: testEnv.MQTT_STATUS_TOPIC, payload: {
    type: "snapshot", requestId: sync.requestId, sessionId: "test-session",
    revision: 1, light: "ON", ac: "OFF"
  } }, { context, flow: flowContext });
  assert.equal(context.get("automation").light, "ON");
  assert.equal(tracker.desired.light, "ON");
});

test("snapshot không làm mới telemetry và không kéo dài thời hạn khi chưa có mẫu", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const options = { context, clock, flow: store({ controlMode: "MANUAL" }), unverified: true };
  const sync = runFunction(automation, { topic: "control/mqtt", payload: "connected" }, options).result;
  const snapshot = { type: "snapshot", requestId: sync[0][0].payload.requestId,
    sessionId: "live-session", revision: 0, light: "OFF", ac: "OFF" };
  runFunction(automation, { topic: testEnv.MQTT_STATUS_TOPIC, payload: snapshot }, options);
  assert.equal(context.get("lastSessionTelemetryAt"), null);
  clock.tick(30000);
  const manual = runFunction(automation, { topic: "control/manual",
    payload: { device: "light", command: "ON" } }, options);
  assert.equal(manual.result[0], null);
  assert.equal(context.get("commandTracker").verified, false);
});

test("mất MQTT hủy pending; ACK và timer phiên cũ không tác động phiên mới", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const flowContext = store({ controlMode: "MANUAL" });
  const options = { context, clock, flow: flowContext };
  const sent = runFunction(automation, { topic: "control/manual",
    payload: { device: "light", command: "ON" } }, options);
  const oldCommand = sent.result[0][0].payload;
  const disconnected = runFunction(automation, { topic: "control/mqtt", payload: "disconnected" }, options);
  assert.equal(disconnected.sent[0][1].payload.event, "command_superseded");
  assert.equal(context.get("commandTracker").verified, false);
  const sync = runFunction(automation, { topic: "control/mqtt", payload: "connected" }, options).result;
  const requestId = sync[0][0].payload.requestId;
  runFunction(automation, { topic: testEnv.MQTT_STATUS_TOPIC, payload: {
    type: "snapshot", requestId, sessionId: "new-session", revision: 0, light: "OFF", ac: "OFF"
  } }, options);
  clock.tick(10000);
  assert.equal(sent.sent.length, 0, "Timer phiên cũ không được phát timeout");
  assert.equal(runFunction(automation, { topic: testEnv.MQTT_STATUS_TOPIC, payload: {
    type: "ack", ...oldCommand, result: "applied", revision: 1, light: "ON", ac: "OFF"
  } }, options).result, null);
  assert.equal(context.get("commandTracker").sessionId, "new-session");
  assert.equal(context.get("automation").reported.light, "OFF");
});

test("MANUAL không phát khi telemetry phiên đã quá hạn 30 giây", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState(), lastSessionTelemetryAt: clock.now() });
  const options = { context, clock, flow: store({ controlMode: "MANUAL" }) };
  runFunction(automation, { topic: "control/invalid-telemetry", payload: "bad" }, options);
  clock.tick(30000);
  const manual = runFunction(automation, { topic: "control/manual",
    payload: { device: "light", command: "ON" } }, options);
  assert.equal(manual.result[0], null);
  assert.equal(context.get("commandTracker").verified, false);
  assert.equal(manual.sent.at(-1)[1].payload.reason, "device_unverified");
});

test("MANUAL timeout rồi AUTO đánh giá telemetry mới bằng command AUTO mới", () => {
  const automation = find("Automation + State - Week 08");
  const clock = fakeClock();
  const context = store({ automation: automationState() });
  const flowContext = store({ controlMode: "MANUAL" });
  const options = { context, clock, flow: flowContext };
  const old = runFunction(automation, { topic: "control/manual",
    payload: { device: "ac", command: "ON" } }, options).result[0][0].payload;
  clock.tick(10000);
  flowContext.set("controlMode", "AUTO");
  runFunction(automation, { topic: "control/mode", payload: "AUTO" }, options);
  const next = runFunction(automation, telemetry({ temperature: 31 }), options);
  assert.equal(next.result[0][0].payload.device, "ac");
  assert.equal(next.result[0][0].payload.command, "ON");
  assert.notEqual(next.result[0][0].payload.commandId, old.commandId);
  assert.equal(next.created[0][1].payload.source, "automation");
  assert.equal(next.created[0][1].payload.recovery, false);
});

test("telemetry retained, thiếu trường và ngoài phạm vi không sinh command", () => {
  const automation = find("Automation + State - Week 08");
  const invalidPayloads = [
    { temperature: 31, humidity: 60, ldr: 2500 },
    { temperature: 31, humidity: -1, ldr: 2500, pir: "HIGH" },
    { temperature: 31, humidity: 101, ldr: 2500, pir: "HIGH" },
    { temperature: 31, humidity: 60, ldr: -1, pir: "HIGH" },
    { temperature: 31, humidity: 60, ldr: 4096, pir: "HIGH" },
    { temperature: 31, humidity: 60, ldr: 2000.5, pir: "HIGH" },
    { temperature: NaN, humidity: 60, ldr: 2001, pir: "HIGH" },
    { temperature: Infinity, humidity: 60, ldr: 2001, pir: "HIGH" }
  ];
  for (const payload of invalidPayloads) {
    const context = store({ automation: automationState() });
    assert.equal(runFunction(automation,
      { topic: "iot/test-02b/telemetry", retain: false, payload }, { context }).result, null);
  }
  const retainedContext = store({ automation: automationState() });
  assert.equal(runFunction(automation,
    { ...telemetry({ temperature: 31 }), retain: true }, { context: retainedContext }).result, null);
});

test("watchdog cảnh báo mất telemetry một lần và báo phục hồi một lần", () => {
  const watchdog = find("Giám sát timeout telemetry");
  const context = store();
  const lost1 = runFunction(watchdog, { payload: "Mất telemetry" }, { context }).result;
  const lost2 = runFunction(watchdog, { payload: "Mất telemetry" }, { context }).result;
  assert.match(lost1.payload, /Mất telemetry/);
  assert.match(lost1.payload, /chưa nhận dữ liệu đầu tiên/);
  assert.ok(find("Khởi tạo / khôi phục chế độ").wires[0].includes(find("Watchdog - Mất telemetry").id));
  assert.equal(lost2, null);
  const recovered = runFunction(watchdog, telemetry(), { context }).result;
  assert.match(recovered.payload, /đã phục hồi/);
  assert.equal(runFunction(watchdog, telemetry(), { context }).result, null);
});

test("cảnh báo kiểm tra dữ liệu và kết hợp nhiều điều kiện", () => {
  const alert = find("Xử lý cảnh báo");
  const missing = runFunction(alert, { payload: { temperature: 31 } }).result;
  assert.match(missing.payload, /Thiếu humidity/);
  assert.match(missing.payload, /Thiếu ldr/);
  assert.match(missing.payload, /Thiếu pir/);

  const combined = runFunction(alert, telemetry({
    temperature: 31, ldr: 2001, pir: "HIGH"
  })).result;
  assert.match(combined.payload, /Nhiệt độ cao/);
  assert.match(combined.payload, /môi trường tối/);

  const normal = runFunction(alert, telemetry({
    temperature: 30, ldr: 2000, pir: "HIGH"
  })).result;
  assert.match(normal.payload, /Bình thường/);
});

test("pending formatter ưu tiên timeout, recovered và chống thông báo trùng", () => {
  const formatter = find("Hiển thị xác nhận lệnh");
  const context = store();
  const waiting = runFunction(formatter, {
    payload: { pending: { light: "ON", ac: "OFF" } }
  }, { context }).result;
  assert.match(waiting.payload, /light ON/);
  assert.match(waiting.payload, /ac OFF/);
  assert.equal(runFunction(formatter, {
    payload: { pending: { light: "ON", ac: "OFF" } }
  }, { context }).result, null);
  assert.match(runFunction(formatter, {
    payload: { event: "pending_timeout", device: "light", command: "ON" }
  }, { context }).result.payload, /Chưa xác nhận/);
  assert.match(runFunction(formatter, {
    payload: { event: "pending_recovered", device: "light", confirmedState: "ON" }
  }, { context }).result.payload, /xác nhận muộn/);
});
