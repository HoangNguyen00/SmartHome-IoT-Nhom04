const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const sourcePath = path.join(root, "node-red", "Nhom04_Tuan07_Integrated_Improved.json");
const outputPath = path.join(root, "node-red", "Nhom04_Tuan08_Integrated.json");
const flow = JSON.parse(fs.readFileSync(sourcePath, "utf8"));

const ids = {
  tab: "1704257105cf8767",
  automation: "df0d60a617943a88",
  modeManager: "d651594936826369",
  modeUi: "658a49b035514017",
  modeDebug: "df4967e50a3a6a60",
  gate: "dc3da96aa0bcbf09",
  alertHandler: "9195a8de1334a17d",
  rulesComment: "103b9138aeb5561d",
  modePathComment: "d3403327f1ef076c",
  sectionRulesComment: "3400aba9df57ee1e",
  automationLogger: "0a30cb85e38aa805",
  mqttCommand: "ac92e0cee6f9c658",
  dashboard: "b44262186bec0708",
  deviceGroup: "f7fd4b0407e9eee7",
  manualCoordinator: "08a1000000000001",
  startupMode: "08a1000000000002",
  dashboardConnect: "08a1000000000003",
  pendingFormatter: "08a1000000000004",
  pendingUi: "08a1000000000005",
  week08Comment: "08a1000000000006"
};

function node(id) {
  const found = flow.find((item) => item.id === id);
  if (!found) throw new Error(`Không tìm thấy node ${id}`);
  return found;
}

function replaceWire(sourceId, oldTarget, newTarget) {
  const source = node(sourceId);
  source.wires = source.wires.map((port) =>
    port.map((target) => (target === oldTarget ? newTarget : target))
  );
}

const tab = node(ids.tab);
tab.label = "Nhom04 - Smart Home IoT - Week 08 E2E";
tab.info = [
  "Hệ thống tích hợp tuần 08: ESP32 → MQTT → Node-RED → Dashboard.",
  "AUTO mặc định; mọi lệnh thủ công chuyển MANUAL trước khi điều khiển.",
  "Giữ BR1 6 giây, BR2 10 giây, hysteresis AC 26–30°C.",
  "State machine quản lý desired, pending và reported; status mới là xác nhận relay.",
  "Không dùng retained status làm ACK; pending timeout sau 10 giây.",
  "Dashboard đồng bộ mode khi khởi động hoặc kết nối lại."
].join("\r\n");

const modeManager = node(ids.modeManager);
modeManager.name = "Quản lý chế độ AUTO / MANUAL";
modeManager.func = `const explicitChange =
    msg.topic === "control/mode" &&
    ["AUTO", "MANUAL"].includes(msg.payload);
const requested = explicitChange ? msg.payload : null;
let mode = ["AUTO", "MANUAL"].includes(requested)
    ? requested
    : flow.get("controlMode");

if (!["AUTO", "MANUAL"].includes(mode)) {
    mode = "AUTO";
}

flow.set("controlMode", mode);

node.status({
    fill: mode === "AUTO" ? "green" : "blue",
    shape: "dot",
    text: mode
});

const displayMsg = {
    payload: mode,
    topic: "control/mode",
    modeSource: requested ? "user" : "sync"
};

// Output 1 luôn đồng bộ Dashboard; output 2 chỉ báo state machine
// khi người dùng thực sự đổi mode, tránh reset BR1 lúc reconnect.
return [displayMsg, explicitChange ? { ...displayMsg } : null];`;
modeManager.initialize = `const savedMode = flow.get("controlMode");
if (!["AUTO", "MANUAL"].includes(savedMode)) {
    flow.set("controlMode", "AUTO");
}`;
modeManager.outputs = 2;
modeManager.wires = [
  [ids.modeUi, ids.modeDebug],
  [ids.automation]
];

const gate = node(ids.gate);
gate.func = `let mode = flow.get("controlMode");

if (!["AUTO", "MANUAL"].includes(mode)) {
    mode = "AUTO";
    flow.set("controlMode", mode);
}

if (mode !== "AUTO") {
    node.status({ fill: "blue", shape: "ring", text: "MANUAL - chỉ giám sát" });
    return null;
}

node.status({ fill: "green", shape: "dot", text: "AUTO - xử lý telemetry" });
return msg;`;

const automation = node(ids.automation);
automation.name = "Automation + State - Week 08";
automation.func = automation.func
  .replace("SMART HOME - NHOM 04 - WEEK 7", "SMART HOME - NHOM 04 - WEEK 08")
  .replace(
    `typeof p.temperature !== "number" ||
        !Number.isFinite(p.temperature) ||`,
    `typeof p.temperature !== "number" ||
        !Number.isFinite(p.temperature) ||
        typeof p.humidity !== "number" ||
        !Number.isFinite(p.humidity) ||
        p.humidity < 0 ||
        p.humidity > 100 ||`
  )
  .replace(
    'node.warn("Invalid telemetry: temperature, ldr or pir")',
    'node.warn("Telemetry không hợp lệ: temperature, humidity, ldr hoặc pir")'
  )
  .replace("node Set Control Mode", "node Quản lý chế độ AUTO / MANUAL")
  .replace("week7State", "week08State")
  .replace("week7State", "week08State");
automation.wires[1].push(ids.pendingFormatter);

const alertHandler = node(ids.alertHandler);
alertHandler.func = alertHandler.func.replace(
  `if (data.ldr == null) {`,
  `if (data.humidity == null) {
    errors.push("Thiếu humidity");
} else if (
    typeof data.humidity !== "number" ||
    !Number.isFinite(data.humidity) ||
    data.humidity < 0 ||
    data.humidity > 100
) {
    errors.push("Độ ẩm không hợp lệ (0–100%)");
}

if (data.ldr == null) {`
);

const rulesComment = node(ids.rulesComment);
rulesComment.name = "WEEK 08 - BR1 + BR2 + STATE MACHINE";
rulesComment.info = "Giữ nguyên R1–R5, hysteresis 26–30°C, BR1 6 giây và BR2 10 giây. Tuần 08 bổ sung đồng bộ mode, MANUAL coordinator và hiển thị desired/pending/reported.";

const modePathComment = node(ids.modePathComment);
modePathComment.name = "WEEK 08: Telemetry → AUTO Gate → Automation + State";
modePathComment.info = "Telemetry chỉ vào Automation + State qua AUTO Gate. Status luôn vào state machine. Các nút điều khiển đi qua Lệnh thủ công → MANUAL.";

const sectionRulesComment = node(ids.sectionRulesComment);
sectionRulesComment.name = "04 - BUSINESS RULES + STATE MACHINE";
sectionRulesComment.info = "R1–R5 + hysteresis + BR1 + BR2; quản lý desired, pending, reported và timeout xác nhận 10 giây.";

const automationLogger = node(ids.automationLogger);
automationLogger.func = automationLogger.func.replace("Tuan 07", "Tuan 08");

const manualSources = [
  "76acd92f7b5545a4",
  "3e6bcfb941cbdc49",
  "9f525f67b5555883",
  "42cdf963624eab74",
  "7aac475f360d0d48",
  "1616908bf1d6be1e",
  "814ab58aba1febc4",
  "f780b7233e52df5d"
];
for (const id of manualSources) replaceWire(id, ids.automation, ids.manualCoordinator);

const schedulerSources = [
  "96689d34319dfb31",
  "434324e3f3c3ff1d",
  "307852670a36a2ea"
];
for (const id of schedulerSources) replaceWire(id, ids.automation, ids.manualCoordinator);

flow.push(
  {
    id: ids.manualCoordinator,
    type: "function",
    z: ids.tab,
    name: "Lệnh thủ công → MANUAL",
    func: `const command = msg.payload;

if (!command ||
    !["light", "ac"].includes(command.device) ||
    !["ON", "OFF"].includes(command.command)) {
    node.warn("Lệnh thủ công không hợp lệ");
    return null;
}

// Chặn AUTO ngay trong cùng lượt xử lý, trước khi phát command.
flow.set("controlMode", "MANUAL");

const modeMsg = {
    topic: "control/mode",
    payload: "MANUAL",
    modeSource: "manual_command"
};

const commandMsg = {
    ...msg,
    payload: {
        device: command.device,
        command: command.command
    },
    topic: "control/manual"
};

return [modeMsg, commandMsg];`,
    outputs: 2,
    timeout: 0,
    noerr: 0,
    initialize: "",
    finalize: "",
    libs: [],
    x: 1550,
    y: 610,
    wires: [[ids.modeManager], [ids.automation]]
  },
  {
    id: ids.startupMode,
    type: "inject",
    z: ids.tab,
    name: "Khởi tạo / khôi phục chế độ",
    props: [{ p: "payload" }, { p: "topic", vt: "str" }],
    repeat: "",
    crontab: "",
    once: true,
    onceDelay: 0.2,
    topic: "control/mode/refresh",
    payload: "",
    payloadType: "str",
    x: 1320,
    y: 400,
    wires: [[ids.modeManager]]
  },
  {
    id: ids.dashboardConnect,
    type: "ui-control",
    z: ids.tab,
    name: "Dashboard kết nối / mở lại",
    ui: ids.dashboard,
    events: "all",
    x: 1320,
    y: 450,
    wires: [[ids.modeManager]]
  },
  {
    id: ids.pendingFormatter,
    type: "function",
    z: ids.tab,
    name: "Hiển thị xác nhận lệnh",
    func: `const data = msg.payload;
if (!data || typeof data !== "object") return null;

let text = null;

if (data.event === "pending_timeout") {
    text = \`⚠ Chưa xác nhận: \${data.device} \${data.command} sau 10 giây\`;
} else if (data.event === "pending_recovered") {
    text = \`✓ Đã nhận xác nhận muộn: \${data.device} \${data.confirmedState}\`;
} else {
    const pending = data.pending || {};
    const waiting = Object.entries(pending)
        .filter(([device, state]) =>
            ["light", "ac"].includes(device) &&
            ["ON", "OFF"].includes(state))
        .map(([device, state]) => \`\${device} \${state}\`);

    if (waiting.length > 0) {
        text = \`Đang chờ ESP32 xác nhận: \${waiting.join(", ")}\`;
    } else if (data.event === "status") {
        text = "Đã đồng bộ trạng thái thực tế từ ESP32";
    }
}

if (!text || context.get("lastText") === text) return null;
context.set("lastText", text);
msg.payload = text;
return msg;`,
    outputs: 1,
    timeout: 0,
    noerr: 0,
    initialize: "",
    finalize: "",
    libs: [],
    x: 2040,
    y: 560,
    wires: [[ids.pendingUi]]
  },
  {
    id: ids.pendingUi,
    type: "ui-text",
    z: ids.tab,
    group: ids.deviceGroup,
    order: 3,
    width: 0,
    height: 0,
    name: "UI Xác nhận lệnh",
    label: "Xác nhận lệnh",
    format: "{{msg.payload}}",
    layout: "row-spread",
    style: false,
    font: "",
    fontSize: 16,
    color: "#717171",
    wrapText: true,
    className: "",
    value: "payload",
    valueType: "msg",
    x: 2280,
    y: 560,
    wires: []
  },
  {
    id: ids.week08Comment,
    type: "comment",
    z: ids.tab,
    name: "WEEK 08 - END-TO-END MODE + STATE SYNC",
    info: "AUTO mặc định; Dashboard reconnect đồng bộ mode; lệnh thủ công chuyển MANUAL trước; pending/reported hiển thị riêng.",
    x: 1640,
    y: 60,
    wires: []
  }
);

fs.writeFileSync(outputPath, `${JSON.stringify(flow, null, 2)}\n`, "utf8");
console.log(`Đã tạo ${path.relative(root, outputPath)} (${flow.length} nodes)`);
