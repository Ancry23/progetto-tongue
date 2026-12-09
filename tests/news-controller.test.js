import { describe, expect, it, vi } from 'vitest';
import { startNewsController } from '../src/js/news-controller.js';

function createView() {
  return {
    onLoadMore: vi.fn(),
    showLoading: vi.fn(),
    showBatch: vi.fn(),
    showError: vi.fn(),
  };
}

describe('Controller', () => {
  it('aggiunge un gruppo per clic e ignora clic concorrenti o successivi alla fine', async () => {
    const firstBatch = { stories: [{ title: 'Prima notizia' }], failedCount: 0, hasMore: true };
    const lastBatch = { stories: [{ title: 'Ultima notizia' }], failedCount: 0, hasMore: false };
    const model = {
      loadNextBatch: vi.fn().mockResolvedValueOnce(firstBatch).mockResolvedValueOnce(lastBatch),
    };
    const view = createView();

    await startNewsController(model, view);
    const click = view.onLoadMore.mock.calls[0][0];
    await Promise.all([click(), click()]);
    await click();

    expect(model.loadNextBatch).toHaveBeenCalledTimes(2);
    expect(view.showBatch.mock.calls).toEqual([
      [{ ...firstBatch, total: 1, fromButton: false }],
      [{ ...lastBatch, total: 2, fromButton: true }],
    ]);
  });

  it('mostra l’errore e permette un nuovo tentativo', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const model = {
      loadNextBatch: vi.fn().mockRejectedValueOnce(new Error('Rete')).mockResolvedValueOnce({
        stories: [],
        failedCount: 0,
        hasMore: false,
      }),
    };
    const view = createView();

    try {
      await startNewsController(model, view);
      expect(view.showError).toHaveBeenCalledTimes(1);
      await view.onLoadMore.mock.calls[0][0]();
      expect(model.loadNextBatch).toHaveBeenCalledTimes(2);
      expect(view.showBatch).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
    }
  });
});
