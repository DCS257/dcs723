import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const webRoot = path.resolve(process.cwd());
const repoRoot = path.resolve(webRoot, "../..");

const readRepoFile = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), "utf8");

describe("CSP configurable por entorno (TASK-013, F-2)", () => {
  it("la plantilla de nginx inyecta CSP_CONNECT_SRC en connect-src de las dos cabeceras CSP", () => {
    const nginx = readRepoFile("apps/web/nginx.conf");

    expect(nginx.match(/connect-src \$\{CSP_CONNECT_SRC\};/g)).toHaveLength(2);
    expect(nginx).not.toContain(
      "connect-src 'self' https://www.google.com;",
    );
    expect(nginx).toContain('X-Content-Type-Options "nosniff"');
    expect(nginx).toContain('X-Frame-Options "DENY"');
    expect(nginx).toContain(
      'Referrer-Policy "strict-origin-when-cross-origin"',
    );
    expect(nginx).toContain("frame-ancestors 'none'");
    expect(nginx).toContain("frame-src https://www.google.com");
  });

  it("el Dockerfile copia la plantilla al directorio de plantillas de nginx y define un valor por defecto seguro", () => {
    const dockerfile = readRepoFile("apps/web/Dockerfile");
    const envLine = dockerfile
      .split("\n")
      .find((line) => line.startsWith("ENV CSP_CONNECT_SRC="));

    expect(dockerfile).toContain(
      "COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template",
    );
    expect(envLine).toBeDefined();
    expect(envLine).toContain("'self' https://www.google.com");
    expect(envLine).not.toContain("localhost");
  });

  it("docker-compose pasa el origen de la API al servicio web", () => {
    const compose = readRepoFile("docker-compose.yml");
    const webBlock = compose.slice(compose.indexOf("  web:"));

    expect(webBlock).toContain("CSP_CONNECT_SRC");
    expect(webBlock).toContain("http://localhost:3000");
  });

  it("scripts/e2e.sh permite en connect-src el puerto de la API del stack aislado", () => {
    const e2eScript = readRepoFile("scripts/e2e.sh");

    expect(e2eScript).toContain(
      `export CSP_CONNECT_SRC="'self' https://www.google.com http://localhost:\${API_PORT}"`,
    );
  });

  it(".env.example documenta CSP_CONNECT_SRC sin secretos", () => {
    const envExample = readRepoFile(".env.example");

    expect(envExample).toContain("CSP_CONNECT_SRC=");
    expect(envExample).toMatch(/CSP_CONNECT_SRC=.*'self'.*https:\/\/www\.google\.com/);
  });

  it("reference-proxy.conf usa la misma variable CSP_CONNECT_SRC y conserva las demás cabeceras", () => {
    const reference = readRepoFile(
      "apps/api/src/interfaces/http/express/security/reference-proxy.conf",
    );

    expect(reference).toContain("connect-src ${CSP_CONNECT_SRC};");
    expect(reference).toContain("Strict-Transport-Security");
    expect(reference).toContain('X-Content-Type-Options "nosniff"');
    expect(reference).toContain('X-Frame-Options "DENY"');
    expect(reference).toContain(
      'Referrer-Policy "strict-origin-when-cross-origin"',
    );
    expect(reference).toContain("frame-ancestors 'none'");
    expect(reference).toContain("ssl_protocols TLSv1.2 TLSv1.3;");
  });
});
