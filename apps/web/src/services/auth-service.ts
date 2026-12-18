import { CSRF_HEADER_NAME } from "@dcs723/contracts/registration-validation";

export interface SessionResponse {
  authenticated: boolean;
  csrfToken: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  captchaToken: string;
}

export interface LoginResponse {
  status: "authenticated";
  csrfToken: string;
}

export interface AuthRequestOptions {
  signal?: AbortSignal;
}

export class AuthRequestError extends Error {
  readonly status: number | null;
  readonly code: string;
  readonly retryAfterSeconds: number | null;

  constructor(options: {
    status: number | null;
    code: string;
    retryAfterSeconds?: number | null;
  }) {
    super("Auth request failed");
    this.name = "AuthRequestError";
    this.status = options.status;
    this.code = options.code;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }

  static network(): AuthRequestError {
    return new AuthRequestError({ status: null, code: "NETWORK_ERROR" });
  }
}

export interface AuthService {
  getSession(options?: AuthRequestOptions): Promise<SessionResponse>;
  login(
    input: LoginRequest,
    options?: AuthRequestOptions,
  ): Promise<LoginResponse>;
  logout(options?: AuthRequestOptions): Promise<void>;
}

export interface AuthServiceOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

interface ErrorPayload {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
}

const isAbortError = (error: unknown): boolean =>
  error instanceof DOMException && error.name === "AbortError";

const defaultBaseUrl = (): string => {
  const configured = import.meta.env.VITE_API_URL;
  return (configured ?? "http://localhost:3000/api/v1").replace(/\/+$/, "");
};

const parseErrorCode = (status: number, body: unknown): string => {
  const payload = (body ?? {}) as ErrorPayload;
  if (typeof payload.error?.code === "string") {
    return payload.error.code;
  }
  if (status === 401) {
    return "LOGIN_FAILED";
  }
  if (status === 403) {
    return "CSRF_INVALID";
  }
  if (status === 413) {
    return "PAYLOAD_TOO_LARGE";
  }
  if (status === 429) {
    return "RATE_LIMIT_EXCEEDED";
  }
  if (status === 503) {
    return "CAPTCHA_UNAVAILABLE";
  }
  if (status >= 500) {
    return "INTERNAL_ERROR";
  }
  if (status === 400) {
    return "BAD_REQUEST";
  }
  return "INTERNAL_ERROR";
};

export const createAuthService = (
  options: AuthServiceOptions = {},
): AuthService => {
  const baseUrl = (options.baseUrl ?? defaultBaseUrl()).replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? fetch;
  let csrfToken: string | null = null;

  const send = async (
    path: string,
    init: RequestInit,
    requestOptions?: AuthRequestOptions,
  ): Promise<Response> => {
    try {
      return await fetchImpl(`${baseUrl}${path}`, {
        ...init,
        credentials: "include",
        signal: requestOptions?.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
      throw AuthRequestError.network();
    }
  };

  const parseJson = async (response: Response): Promise<unknown> => {
    try {
      return await response.json();
    } catch {
      return null;
    }
  };

  const throwFromResponse = async (
    response: Response,
  ): Promise<never> => {
    const parsed = await parseJson(response);
    const retryAfterRaw = response.headers.get("Retry-After");
    const retryAfterSeconds =
      retryAfterRaw !== null && /^\d+$/.test(retryAfterRaw)
        ? Number(retryAfterRaw)
        : null;
    throw new AuthRequestError({
      status: response.status,
      code: parseErrorCode(response.status, parsed),
      retryAfterSeconds,
    });
  };

  const getSession = async (
    requestOptions?: AuthRequestOptions,
  ): Promise<SessionResponse> => {
    const response = await send(
      "/auth/session",
      { method: "GET" },
      requestOptions,
    );
    if (!response.ok) {
      return throwFromResponse(response);
    }
    const parsed = await parseJson(response);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      typeof (parsed as { authenticated?: unknown }).authenticated !== "boolean" ||
      typeof (parsed as { csrfToken?: unknown }).csrfToken !== "string"
    ) {
      throw new AuthRequestError({ status: response.status, code: "INTERNAL_ERROR" });
    }
    const session = parsed as SessionResponse;
    csrfToken = session.csrfToken;
    return { authenticated: session.authenticated, csrfToken: session.csrfToken };
  };

  const ensureCsrfToken = async (
    requestOptions?: AuthRequestOptions,
  ): Promise<string> => {
    if (csrfToken === null) {
      const session = await getSession(requestOptions);
      csrfToken = session.csrfToken;
    }
    return csrfToken;
  };

  const sendLogin = async (
    input: LoginRequest,
    requestOptions?: AuthRequestOptions,
  ): Promise<LoginResponse> => {
    const token = await ensureCsrfToken(requestOptions);
    const response = await send(
      "/auth/login",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [CSRF_HEADER_NAME]: token,
        },
        body: JSON.stringify({
          email: input.email,
          password: input.password,
          captchaToken: input.captchaToken,
        }),
      },
      requestOptions,
    );
    if (!response.ok) {
      return throwFromResponse(response);
    }
    const parsed = await parseJson(response);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      typeof (parsed as { csrfToken?: unknown }).csrfToken !== "string"
    ) {
      throw new AuthRequestError({ status: response.status, code: "INTERNAL_ERROR" });
    }
    const login = parsed as LoginResponse;
    csrfToken = login.csrfToken;
    return { status: login.status, csrfToken: login.csrfToken };
  };

  const sendLogout = async (
    requestOptions?: AuthRequestOptions,
  ): Promise<void> => {
    const headers: Record<string, string> = {};
    if (csrfToken !== null) {
      headers[CSRF_HEADER_NAME] = csrfToken;
    }
    const response = await send(
      "/auth/logout",
      { method: "POST", headers },
      requestOptions,
    );
    if (response.status === 204) {
      csrfToken = null;
      return;
    }
    return throwFromResponse(response);
  };

  return {
    getSession,
    login: async (input, requestOptions) => {
      try {
        return await sendLogin(input, requestOptions);
      } catch (error) {
        if (
          error instanceof AuthRequestError &&
          error.code === "CSRF_INVALID"
        ) {
          csrfToken = null;
          return await sendLogin(input, requestOptions);
        }
        throw error;
      }
    },
    logout: async (requestOptions) => {
      try {
        await sendLogout(requestOptions);
      } catch (error) {
        if (
          error instanceof AuthRequestError &&
          error.code === "CSRF_INVALID"
        ) {
          csrfToken = null;
          await getSession(requestOptions);
          await sendLogout(requestOptions);
          return;
        }
        throw error;
      }
    },
  };
};
