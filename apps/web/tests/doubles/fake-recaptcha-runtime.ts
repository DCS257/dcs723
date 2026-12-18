import { vi } from "vitest";

import type {
  RecaptchaRenderOptions,
  RecaptchaRuntime,
} from "../../src/features/registration/captcha/recaptcha-runtime";

export interface FakeRecaptchaRuntime extends RecaptchaRuntime {
  load: ReturnType<typeof vi.fn>;
  render: ReturnType<typeof vi.fn>;
  reset: ReturnType<typeof vi.fn>;
  options: () => RecaptchaRenderOptions | null;
}

export const createFakeRecaptchaRuntime = (options?: {
  loadError?: Error;
}): FakeRecaptchaRuntime => {
  let renderOptions: RecaptchaRenderOptions | null = null;
  const load = options?.loadError
    ? vi.fn().mockRejectedValue(options.loadError)
    : vi.fn().mockResolvedValue(undefined);
  const render = vi.fn((_container: HTMLElement, opts: RecaptchaRenderOptions) => {
    renderOptions = opts;
    return 1;
  });
  const reset = vi.fn();

  return {
    load,
    render,
    reset,
    options: () => renderOptions,
  };
};
