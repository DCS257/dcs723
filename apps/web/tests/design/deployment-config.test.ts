import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const webRoot = path.resolve(process.cwd());
const repoRoot = path.resolve(webRoot, "../..");

const readRepoFile = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), "utf8");

describe("configuración de despliegue del frontend (TASK-013, TASK-018)", () => {
  it("el Dockerfile recibe VITE_RECAPTCHA_SITE_KEY y VITE_API_URL como argumentos de build", () => {
    const dockerfile = readRepoFile("apps/web/Dockerfile");

    expect(dockerfile).toContain("ARG VITE_API_URL");
    expect(dockerfile).toContain("ARG VITE_RECAPTCHA_SITE_KEY");
    expect(dockerfile).toContain("ENV VITE_API_URL=${VITE_API_URL}");
    expect(dockerfile).toContain(
      "VITE_RECAPTCHA_SITE_KEY=${VITE_RECAPTCHA_SITE_KEY}",
    );
    expect(dockerfile).toContain("pnpm --filter @dcs723/web build");
    expect(dockerfile).toContain("FROM nginx:");
  });

  it("docker-compose pasa las variables de build de reCAPTCHA y de la API al servicio web", () => {
    const compose = readRepoFile("docker-compose.yml");
    const webBlock = compose.slice(compose.indexOf("  web:"));

    expect(webBlock).toContain("VITE_RECAPTCHA_SITE_KEY");
    expect(webBlock).toContain("VITE_API_URL");
    expect(webBlock).toContain("apps/web/Dockerfile");
  });

  it("nginx.conf declara las cabeceras de seguridad y CSP coherentes con la API", () => {
    const nginx = readRepoFile("apps/web/nginx.conf");

    expect(nginx.match(/Strict-Transport-Security "max-age=31536000; includeSubDomains"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(nginx).toContain('X-Content-Type-Options "nosniff"');
    expect(nginx).toContain('X-Frame-Options "DENY"');
    expect(nginx).toContain(
      'Referrer-Policy "strict-origin-when-cross-origin"',
    );
    const cspMatches = nginx.match(
      /Content-Security-Policy "default-src 'self';[^"]+"/g,
    );
    expect(cspMatches?.length).toBeGreaterThanOrEqual(2);
    for (const csp of cspMatches ?? []) {
      expect(csp).toContain("https://www.google.com");
      expect(csp).toContain("frame-src https://www.google.com");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toContain("unsafe-eval");
    }
    expect(nginx).toContain("try_files $uri $uri/ /index.html;");
    expect(nginx).toContain("location = /healthz");
  });
});
