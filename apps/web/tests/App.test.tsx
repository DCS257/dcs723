import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App";

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
  vi.restoreAllMocks();
});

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

  it("reserva /login como destino de MOD-002", async () => {
    window.history.pushState({}, "", "/login");
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Inicia sesión" }),
    ).toBeInTheDocument();
    expect(document.cookie).toBe("");
  });

  it("actualiza la ruta al recibir popstate sin crear sesión", async () => {
    window.history.pushState({}, "", "/register");
    render(<App />);
    await screen.findByRole("heading", { name: "Crear una cuenta" });

    window.history.pushState({}, "", "/login");
    window.dispatchEvent(new PopStateEvent("popstate"));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Inicia sesión" }),
      ).toBeInTheDocument();
    });
  });
});
