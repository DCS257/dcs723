export interface RegistrationFormRequest {
  email: string;
  password: string;
  passwordConfirmation: string;
  language: "es" | "en";
  captchaToken: string;
}

export interface RegistrationCreatedResponse {
  status: "pending";
}

export interface ConfirmEmailResponse {
  status: "active";
}

export interface ApiErrorDetail {
  field: string;
  code: string;
  message: string;
}

export class RegistrationRequestError extends Error {
  readonly status: number | null;
  readonly code: string;
  readonly details: ApiErrorDetail[];
  readonly retryAfterSeconds: number | null;

  constructor(options: {
    status: number | null;
    code: string;
    details?: ApiErrorDetail[];
    retryAfterSeconds?: number | null;
    message?: string;
  }) {
    super(options.message ?? "Registration request failed");
    this.name = "RegistrationRequestError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details ?? [];
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }

  static network(): RegistrationRequestError {
    return new RegistrationRequestError({
      status: null,
      code: "NETWORK_ERROR",
      message: "Network error",
    });
  }
}

export interface RequestOptions {
  signal?: AbortSignal;
}

export interface RegistrationService {
  register(
    input: RegistrationFormRequest,
    options?: RequestOptions,
  ): Promise<RegistrationCreatedResponse>;
  confirm(
    token: string,
    options?: RequestOptions,
  ): Promise<ConfirmEmailResponse>;
}

export interface RegistrationServiceOptions {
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

const parseDetails = (value: unknown): ApiErrorDetail[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) {
      return [];
    }
    const item = entry as Record<string, unknown>;
    if (
      typeof item["field"] !== "string" ||
      typeof item["code"] !== "string" ||
      typeof item["message"] !== "string"
    ) {
      return [];
    }
    return [
      {
        field: item["field"],
        code: item["code"],
        message: item["message"],
      },
    ];
  });
};

const defaultBaseUrl = (): string => {
  const configured = import.meta.env.VITE_API_URL;
  return (configured ?? "http://localhost:3000/api/v1").replace(/\/+$/, "");
};

export const createRegistrationService = (
  options: RegistrationServiceOptions = {},
): RegistrationService => {
  const baseUrl = (options.baseUrl ?? defaultBaseUrl()).replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? fetch;

  const request = async <T>(
    path: string,
    body: unknown,
    requestOptions?: RequestOptions,
  ): Promise<T> => {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: requestOptions?.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
      throw RegistrationRequestError.network();
    }

    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const payload = (parsed ?? {}) as ErrorPayload;
      const errorBody = payload.error;
      const code =
        typeof errorBody?.code === "string"
          ? errorBody.code
          : response.status >= 500
            ? "INTERNAL_ERROR"
            : "BAD_REQUEST";
      const retryAfterRaw = response.headers.get("Retry-After");
      const retryAfterSeconds =
        retryAfterRaw !== null && /^\d+$/.test(retryAfterRaw)
          ? Number(retryAfterRaw)
          : null;
      throw new RegistrationRequestError({
        status: response.status,
        code,
        details: parseDetails(errorBody?.details),
        retryAfterSeconds,
        message:
          typeof errorBody?.message === "string"
            ? errorBody.message
            : "Request failed",
      });
    }

    if (parsed === null || typeof parsed !== "object") {
      throw new RegistrationRequestError({
        status: response.status,
        code: "INTERNAL_ERROR",
      });
    }

    return parsed as T;
  };

  return {
    register: (input, requestOptions) =>
      request<RegistrationCreatedResponse>(
        "/registrations",
        input,
        requestOptions,
      ),
    confirm: (token, requestOptions) =>
      request<ConfirmEmailResponse>(
        "/registrations/confirmations",
        { token },
        requestOptions,
      ),
  };
};
