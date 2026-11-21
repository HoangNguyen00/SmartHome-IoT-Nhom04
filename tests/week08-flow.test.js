const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const flowPath = path.resolve(__dirname, "..", "node-red", "Nhom04_Tuan08_Integrated.json");
const flow = JSON.parse(fs.readFileSync(flowPath, "utf8"));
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

function runFunction(functionNode, msg, options = {}) {
  const context = options.context || store();
  const flowContext = options.flow || store();
  const sent = [];
  const timers = [];
  const runtimeNode = {
    warn: () => {},
    status: () => {},
    send: (messages) => sent.push(messages)
  };
  const fakeSetTimeout = (callback, delay) => {
    timers.push({ callback, delay });
    return timers.length;
  };
  const execute = new Function(
    "msg", "context", "flow", "node", "env", "setTimeout",
    functionNode.func
  );
  const result = execute(msg, context, flowContext, runtimeNode, store(), fakeSetTimeout);
  return { result, context, flow: flowContext, sent, timers };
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

test("broker, topic và MQTT contract không thay đổi", () => {
  const broker = flow.find((node) => node.type === "mqtt-broker");
  assert.equal(broker.broker, "broker.hivemq.com");
  assert.equal(Number(broker.port), 1883);
  assert.equal(flow.find((node) => node.type === "mqtt in" && node.name === "Telemetry").topic,
    "iot/nhom04/telemetry");
  assert.equal(flow.find((node) => node.type === "mqtt in" && node.name === "Status").topic,
    "iot/nhom04/status");
  assert.equal(flow.find((node) => node.type === "mqtt out" && node.name === "Command").topic,
    "iot/nhom04/command");
});

test("chỉ AUTO gate đưa telemetry vào state machine", () => {
  const telemetry = find("Telemetry");
  const gate = find("AUTO / MANUAL Gate");
  const automation = find("Automation + State - Week 08");
  assert.ok(telemetry.wires[0].includes(gate.id));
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
    topic: "iot/nhom04/telemetry",
    retain: false,
    payload: { temperature: 31, humidity: 60, ldr: 2500, pir: "HIGH" }
  };

  const first = runFunction(automation, telemetry, { context });
  assert.deepEqual(first.result[0].map((msg) => msg.payload), [{ device: "ac", command: "ON" }]);
  const state = context.get("automation");
  state.lightCandidateSince = Date.now() - 7000;
  state.pending = {};
  state.pendingSince = {};
  state.ac = "ON";

  const second = runFunction(automation, telemetry, { context });
  assert.deepEqual(second.result[0].map((msg) => msg.payload), [{ device: "light", command: "ON" }]);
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
    topic: "iot/nhom04/telemetry",
    retain: false,
    payload: { temperature: 25, humidity: 60, ldr: 1000, pir: "HIGH" }
  };

  assert.equal(runFunction(automation, telemetry, { context }).result[0], null);
  state.lastAcChangeAt = Date.now() - 11000;
  const afterCooldown = runFunction(automation, telemetry, { context }).result[0];
  assert.deepEqual(afterCooldown.map((msg) => msg.payload), [{ device: "ac", command: "OFF" }]);
});

test("status retained không ACK pending, status mới thì có", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState({
    light: "ON",
    pending: { light: "ON" },
    pendingSince: { light: Date.now() },
    reported: { light: "OFF", ac: "OFF" }
  }) });
  const status = { topic: "iot/nhom04/status", payload: { light: "ON", ac: "OFF" } };

  runFunction(automation, { ...status, retain: true }, { context });
  assert.equal(context.get("automation").pending.light, "ON");
  runFunction(automation, { ...status, retain: false }, { context });
  assert.equal(context.get("automation").pending.light, undefined);
  assert.equal(context.get("automation").reported.light, "ON");
});

test("pending timeout đúng 10 giây và không phát cảnh báo trùng", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const execution = runFunction(automation, {
    topic: "control/manual",
    payload: { device: "light", command: "ON" }
  }, { context });

  assert.equal(execution.timers.length, 1);
  assert.equal(execution.timers[0].delay, 10000);
  execution.timers[0].callback();
  assert.equal(execution.sent.length, 1);
  assert.equal(execution.sent[0][1].payload.event, "pending_timeout");
  assert.equal(execution.sent[0][1].payload.device, "light");
  execution.timers[0].callback();
  assert.equal(execution.sent.length, 1, "Không được lặp cảnh báo cho cùng một command");
});

test("telemetry lỗi không sinh AUTO command", () => {
  const automation = find("Automation + State - Week 08");
  const context = store({ automation: automationState() });
  const result = runFunction(automation, {
    topic: "iot/nhom04/telemetry",
    retain: false,
    payload: { temperature: "31", humidity: 60, ldr: 5000, pir: "MAYBE" }
  }, { context }).result;
  assert.equal(result, null);

  const invalidHumidity = runFunction(automation, {
    topic: "iot/nhom04/telemetry",
    retain: false,
    payload: { temperature: 31, humidity: 120, ldr: 2500, pir: "HIGH" }
  }, { context }).result;
  assert.equal(invalidHumidity, null);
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
