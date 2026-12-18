export const MIN_TLS_VERSION = "TLSv1.2" as const;
export const MAX_TLS_VERSION = "TLSv1.3" as const;

export const SUPPORTED_TLS_VERSIONS = [MIN_TLS_VERSION, MAX_TLS_VERSION] as const;

/** Solo TLS 1.2 y 1.3 están permitidos (REQ-016, CA-15). */
export const isTlsVersionSupported = (version: string | undefined): boolean =>
  version === MIN_TLS_VERSION || version === MAX_TLS_VERSION;

export interface HttpsEndpointOptions {
  cert: string | Buffer;
  key: string | Buffer;
}

/** Opciones mínimas para un servidor HTTPS que rechaza TLS < 1.2. */
export const createHttpsServerOptions = (
  options: HttpsEndpointOptions,
): HttpsEndpointOptions & {
  minVersion: typeof MIN_TLS_VERSION;
  maxVersion: typeof MAX_TLS_VERSION;
} => ({
  cert: options.cert,
  key: options.key,
  minVersion: MIN_TLS_VERSION,
  maxVersion: MAX_TLS_VERSION,
});
