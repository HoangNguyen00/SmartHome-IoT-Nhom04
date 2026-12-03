const path = require("node:path");

module.exports = {
  flowFile: path.join(__dirname, "flows.json"),
  nodesDir: path.join(__dirname, "node_modules", "@flowfuse", "node-red-dashboard"),
  uiPort: process.env.PORT || 1880,
  editorTheme: { projects: { enabled: false } },
  functionExternalModules: true
};
