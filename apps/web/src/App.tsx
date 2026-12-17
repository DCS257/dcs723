import { useEffect, useState } from "react";

type EstadoApi = "cargando" | "ok" | "error";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export const App = () => {
  const [estado, setEstado] = useState<EstadoApi>("cargando");

  useEffect(() => {
    const controller = new AbortController();

    const comprobarSalud = async () => {
      try {
        const respuesta = await fetch(`${API_URL}/health`, {
          signal: controller.signal,
        });
        setEstado(respuesta.ok ? "ok" : "error");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setEstado("error");
      }
    };

    void comprobarSalud();
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>dcs723</h1>
      <p>Estado de la API: {estado}</p>
    </main>
  );
};
