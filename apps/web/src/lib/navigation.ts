/**
 * Navegación SPA mínima sin librería de rutas: actualiza el historial y avisa
 * a `App` mediante `popstate` para que las pruebas unitarias no dependan de
 * una navegación real del navegador.
 */
export interface NavigationState {
  loggedOut?: boolean;
}

export const navigateTo = (
  path: string,
  state: NavigationState = {},
): void => {
  if (typeof window === "undefined") {
    return;
  }
  window.history.pushState(state, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
};

export const readNavigationState = (): NavigationState => {
  if (typeof window === "undefined") {
    return {};
  }
  const state = window.history.state as unknown;
  if (typeof state !== "object" || state === null) {
    return {};
  }
  const loggedOut = (state as { loggedOut?: unknown }).loggedOut;
  return loggedOut === true ? { loggedOut: true } : {};
};
