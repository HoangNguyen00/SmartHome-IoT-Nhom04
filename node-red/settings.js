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
  uiHost: '127.0.0.1',
  httpStatic: [
    {path:path.join(__dirname,'../dashboard'),root:'/smart-home'},
    {path:path.dirname(require.resolve('vue/dist/vue.esm-browser.prod.js')),root:'/smart-home/vendor'}
  ],
  editorTheme: { projects: { enabled: false } },
  functionExternalModules: true,
  functionGlobalContext: {
    controlApi: require('./lib/control-api'),
    CommandTracker: require("./lib/command-tracker").CommandTracker,
    systemState: new (require("./lib/system-state").SystemState)()
  }
};
