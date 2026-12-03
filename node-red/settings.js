const path = require("node:path");

// Một runtime riêng cho project; có thể ghi đè bằng cấu hình môi trường.
process.env.SMART_HOME_LOG_DIR = process.env.SMART_HOME_LOG_DIR || path.join(__dirname, ".runtime", "logs");

module.exports = {
  flowFile: path.join(__dirname, "flows.json"),
  nodesDir: path.join(__dirname, "node_modules", "@flowfuse", "node-red-dashboard"),
  uiPort: process.env.PORT || 1880,
  editorTheme: { projects: { enabled: false } },
  functionExternalModules: true
};
