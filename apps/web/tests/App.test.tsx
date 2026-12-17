
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';

import { App } from '../src/App';

describe('App', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('muestra el estado cargando inicialmente', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );

    render(<App />);

    expect(screen.getByText('Estado de la API: cargando')).toBeInTheDocument();
  });

  it('muestra estado ok cuando la API responde correctamente', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true }),
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Estado de la API: ok')).toBeInTheDocument();
    });
  });

  it('muestra estado error cuando la API responde con error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false }),
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Estado de la API: error')).toBeInTheDocument();
    });
  });

  it('muestra estado error cuando falla la conexión', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network error')),
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Estado de la API: error')).toBeInTheDocument();
    });
  });
});
