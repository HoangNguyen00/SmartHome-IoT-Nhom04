const path = require("node:path");
const mqttConfig = require("../scripts/mqtt-config").load();
process.env.MQTT_HOST = mqttConfig.host;
process.env.MQTT_PORT = String(mqttConfig.port);
process.env.MQTT_TELEMETRY_TOPIC = mqttConfig.telemetry;
process.env.MQTT_COMMAND_TOPIC = mqttConfig.command;
process.env.MQTT_STATUS_TOPIC = mqttConfig.status;

// Một runtime riêng cho project; có thể ghi đè bằng cấu hình môi trường.
process.env.SMART_HOME_LOG_DIR = process.env.SMART_HOME_LOG_DIR || path.join(__dirname, ".runtime", "logs");

module.exports = {
  flowFile: path.join(__dirname, "flows.json"),
  nodesDir: path.join(__dirname, "node_modules", "@flowfuse", "node-red-dashboard"),
  uiPort: process.env.PORT || 1880,
  editorTheme: { projects: { enabled: false } },
  functionExternalModules: true,
  functionGlobalContext: {
    CommandTracker: require("./lib/command-tracker").CommandTracker,
    systemState: new (require("./lib/system-state").SystemState)()
  }
};
