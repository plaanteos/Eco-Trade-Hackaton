import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  calculate: vi.fn(),
  finalize: vi.fn(),
  from: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  status: 'Pendiente de verificación',
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc, auth: { getUser: mocks.getUser } },
}));
vi.mock('@/lib/sessions', () => ({ finalizarSesion: mocks.finalize }));
vi.mock('@/lib/trustScore', () => ({ calculateAndSaveTrustScore: mocks.calculate }));

import { confirmarRecepcionAutomatica } from '@/lib/operator';

const material = { materialId: 'm1', verifiedKg: 12, verified: true };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.status = 'Pendiente de verificación';
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.from.mockImplementation((table: string) => {
    if (table === 'recycling_sessions') {
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: { status: mocks.status, session_materials: [{ id: 'm1' }] },
              error: null,
            }),
          }),
        }),
        update: () => ({
          eq: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: { id: 'session' }, error: null }),
              }),
            }),
          }),
        }),
      };
    }
    return {
      update: () => ({
        eq: () => ({
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: 'm1' }, error: null }),
            }),
          }),
        }),
      }),
    };
  });
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'operator' } } });
  mocks.finalize.mockResolvedValue(undefined);
  mocks.calculate.mockResolvedValue({
    score: 90, level: 'Alta', requiresReview: false,
    signals: [{ id: 'materials-compatible', passed: true }],
  });
});

describe('confirmarRecepcionAutomatica', () => {
  it('emite después de verificar la entrega y recalcular una puntuación suficiente', async () => {
    await expect(confirmarRecepcionAutomatica('session', [material])).resolves.toBe(true);
    expect(mocks.calculate).toHaveBeenCalledWith('session');
    expect(mocks.finalize).toHaveBeenCalledWith('session', 12, 'operator');
  });

  it('no emite si el puntaje actualizado no alcanza el mínimo', async () => {
    mocks.calculate.mockResolvedValue({ score: 89, level: 'Alta', requiresReview: false, signals: [] });
    await expect(confirmarRecepcionAutomatica('session', [material])).resolves.toBe(false);
    expect(mocks.finalize).not.toHaveBeenCalled();
  });

  it('no emite si falla el cálculo o no se verificó un material', async () => {
    mocks.calculate.mockRejectedValue(new Error('Error de base de datos'));
    await expect(confirmarRecepcionAutomatica('session', [material])).rejects.toThrow('Error de base de datos');
    await expect(confirmarRecepcionAutomatica('session', [{ ...material, verified: false }])).rejects.toThrow();
    expect(mocks.finalize).not.toHaveBeenCalled();
  });

  it('inicia una sesión programada después de confirmar la recepción', async () => {
    mocks.status = 'Programada';
    await expect(confirmarRecepcionAutomatica('session', [material])).resolves.toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith('insert_session_timeline', expect.objectContaining({
      p_session_id: 'session', p_status: 'En curso',
    }));
    expect(mocks.finalize).toHaveBeenCalledWith('session', 12, 'operator');
  });

  it('no emite si la sesión ya está completada', async () => {
    mocks.status = 'Completada';
    await expect(confirmarRecepcionAutomatica('session', [material])).rejects.toThrow('ya no está disponible');
    expect(mocks.finalize).not.toHaveBeenCalled();
  });
});
