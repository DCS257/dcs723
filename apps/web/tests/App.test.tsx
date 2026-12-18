import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App";

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const stubSessionFetch = (authenticated = false) =>
  vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        authenticated,
        csrfToken: "C".repeat(43),
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    ),
  );

describe("App y rutas con carga diferida", () => {
  it("carga /register sin llamar a la API", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    window.history.pushState({}, "", "/register");

    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Crear una cuenta" }),
    ).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("carga /confirm-email sin token como enlace no válido sin llamar a la API", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    window.history.pushState({}, "", "/confirm-email");

    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Enlace no válido" }),
    ).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("carga /login con el bootstrap de sesión y sin crear sesión en cliente", async () => {
    const fetchSpy = stubSessionFetch(false);
    vi.stubGlobal("fetch", fetchSpy);
    window.history.pushState({}, "", "/login");
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Iniciar sesión" }),
    ).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("/auth/session"),
      expect.objectContaining({ credentials: "include" }),
    );
    expect(document.cookie).toBe("");
  });

  it("carga / con la página raíz autenticada y redirige a /login sin sesión", async () => {
    const fetchSpy = stubSessionFetch(false);
    vi.stubGlobal("fetch", fetchSpy);
    window.history.pushState({}, "", "/");
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Iniciar sesión" }),
      ).toBeInTheDocument();
    });
  });

  it("cambia el idioma global entre es y en y actualiza lang y title", async () => {
    vi.stubGlobal("fetch", stubSessionFetch(false));
    window.history.pushState({}, "", "/login");
    render(<App />);

    await screen.findByRole("heading", { name: "Iniciar sesión" });
    expect(document.documentElement.lang).toBe("es");

    fireEvent.click(screen.getByRole("button", { name: "English" }));

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("en");
      expect(document.title).toBe("DCSTrader — Log in");
      expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
    });
  });

  it("mantiene /forgot-password reservada sin renderizar Registro ni recuperación", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    window.history.pushState({}, "", "/forgot-password");
    render(<App />);

    await waitFor(() => {
      expect(document.querySelector("main.route-reserved")).not.toBeNull();
    });
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(screen.queryByText(/recuperar|forgot|reset/i)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("actualiza la ruta al recibir popstate sin crear sesión", async () => {
    vi.stubGlobal("fetch", stubSessionFetch(false));
    window.history.pushState({}, "", "/register");
    render(<App />);
    await screen.findByRole("heading", { name: "Crear una cuenta" });

    window.history.pushState({}, "", "/login");
    window.dispatchEvent(new PopStateEvent("popstate"));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Iniciar sesión" }),
      ).toBeInTheDocument();
    });
  });
});
