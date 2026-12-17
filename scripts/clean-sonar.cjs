
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");

const files = [
  "coverage/eslint-report.json",
  "coverage/sonar-external-issues.json",
  "coverage/sonar-lcov.info",
  "coverage/lcov.info"
];

for (const file of files) {
  const target = path.join(root, file);

  if (fs.existsSync(target)) {
    fs.rmSync(target, { force: true });
    console.log(`Eliminado: ${file}`);
  }
}
