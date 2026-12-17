
const fs = require("fs");
const path = require("path");

const input = "coverage/eslint-report.json";
const output = "coverage/sonar-external-issues.json";

const report = JSON.parse(fs.readFileSync(input, "utf8"));

const issues = [];

for (const file of report) {
  for (const message of file.messages) {
    if (!message.ruleId || !message.line) continue;

    issues.push({
      engineId: "ESLint",
      ruleId: message.ruleId,
      severity: message.severity === 2 ? "MAJOR" : "MINOR",
      type: "CODE_SMELL",
      primaryLocation: {
        message: message.message,
        filePath: path.relative(process.cwd(), file.filePath),
        textRange: {
          startLine: message.line,
          endLine: message.endLine || message.line,
          startColumn: message.column,
          endColumn: message.endColumn || message.column + 1
        }
      }
    });
  }
}

fs.writeFileSync(
  output,
  JSON.stringify({ issues }, null, 2)
);

console.log(`ESLint: ${issues.length} incidencias exportadas a SonarQube.`);
