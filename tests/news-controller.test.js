import { afterEach, describe, expect, it, vi } from 'vitest';
import { startNewsController } from '../src/js/news-controller.js';

function createView() {
  return {
    onLoadMore: vi.fn(),
    onRefresh: vi.fn(),
    onSaveStory: vi.fn(),
    onUndoSave: vi.fn(),
    showLoading: vi.fn(),
    showBatch: vi.fn(),
    showError: vi.fn(),
    showRefreshing: vi.fn(),
    showRefresh: vi.fn(),
    showRefreshError: vi.fn(),
    showSavedStories: vi.fn(),
    showSaveStatus: vi.fn(),
    showSaveError: vi.fn(),
  };
}

function createSavedNews() {
  return {
    getAll: vi.fn().mockReturnValue([]),
    save: vi.fn(),
    remove: vi.fn(),
    restore: vi.fn(),
  };
}

describe('Controller', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('aggiunge un gruppo per clic e ignora clic concorrenti o successivi alla fine', async () => {
    const firstBatch = { stories: [{ title: 'Prima notizia' }], failedCount: 0, hasMore: true };
    const lastBatch = { stories: [{ title: 'Ultima notizia' }], failedCount: 0, hasMore: false };
    const model = {
      loadNextBatch: vi.fn().mockResolvedValueOnce(firstBatch).mockResolvedValueOnce(lastBatch),
    };
    const view = createView();

    await startNewsController(model, view, createSavedNews());
    const click = view.onLoadMore.mock.calls[0][0];
    await Promise.all([click(), click()]);
    await click();

    expect(model.loadNextBatch).toHaveBeenCalledTimes(2);
    expect(view.showBatch.mock.calls).toEqual([
      [{ ...firstBatch, total: 1, fromButton: false }],
      [{ ...lastBatch, total: 2, fromButton: true }],
    ]);
  });

  it('permette di aggiornare solo dopo un primo caricamento riuscito', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const refreshedBatch = { stories: [], failedCount: 0, recentStoryIds: [], hasPending: false };
    const model = {
      loadNextBatch: vi.fn().mockRejectedValueOnce(new Error('Rete')).mockResolvedValueOnce({
        stories: [],
        failedCount: 0,
        hasMore: false,
      }),
      refresh: vi.fn().mockResolvedValue(refreshedBatch),
    };
    const view = createView();

    await startNewsController(model, view, createSavedNews());
    const [[refresh]] = view.onRefresh.mock.calls;
    await refresh();
    expect(view.showError).toHaveBeenCalledTimes(1);
    expect(model.refresh).not.toHaveBeenCalled();

    await view.onLoadMore.mock.calls[0][0]();
    await refresh();
    expect(model.loadNextBatch).toHaveBeenCalledTimes(2);
    expect(view.showBatch).toHaveBeenCalledTimes(1);
    expect(view.showRefresh).toHaveBeenCalledWith(refreshedBatch);
  });

  it('impedisce richieste sovrapposte e somma gli articoli di entrambi i flussi', async () => {
    const firstBatch = { stories: [{ id: 2 }], failedCount: 0, hasMore: true };
    const lastBatch = { stories: [{ id: 1 }], failedCount: 0, hasMore: false };
    const refreshedBatch = {
      stories: [{ id: 3 }],
      failedCount: 0,
      recentStoryIds: [3],
      hasPending: false,
    };
    const model = {
      loadNextBatch: vi.fn().mockResolvedValueOnce(firstBatch).mockResolvedValueOnce(lastBatch),
      refresh: vi.fn().mockResolvedValue(refreshedBatch),
    };
    const view = createView();

    await startNewsController(model, view, createSavedNews());
    const [[more]] = view.onLoadMore.mock.calls;
    const [[refresh]] = view.onRefresh.mock.calls;
    await Promise.all([refresh(), more(), refresh()]);
    expect(model.loadNextBatch).toHaveBeenCalledTimes(1);
    expect(model.refresh).toHaveBeenCalledTimes(1);
    expect(view.showRefreshing).toHaveBeenCalledTimes(1);
    expect(view.showRefresh).toHaveBeenCalledWith(refreshedBatch);

    await Promise.all([more(), refresh()]);
    expect(model.refresh).toHaveBeenCalledTimes(1);
    expect(model.loadNextBatch).toHaveBeenCalledTimes(2);
    expect(view.showBatch).toHaveBeenLastCalledWith({ ...lastBatch, total: 3, fromButton: true });
  });

  it('mantiene disponibile il caricamento successivo dopo un errore di aggiornamento', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const batch = { stories: [{ id: 2 }], failedCount: 0, hasMore: true };
    const model = {
      loadNextBatch: vi.fn().mockResolvedValue(batch),
      refresh: vi.fn().mockRejectedValue(new Error('Rete')),
    };
    const view = createView();

    await startNewsController(model, view, createSavedNews());
    await view.onRefresh.mock.calls[0][0]();
    await view.onLoadMore.mock.calls[0][0]();

    expect(view.showRefreshError).toHaveBeenCalledTimes(1);
    expect(model.loadNextBatch).toHaveBeenCalledTimes(2);
    expect(view.showBatch).toHaveBeenLastCalledWith({ ...batch, total: 2, fromButton: true });
  });

  it('mostra i salvataggi esistenti, aggiorna la vista e segnala gli errori', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const model = {
      loadNextBatch: vi.fn().mockResolvedValue({ stories: [], failedCount: 0, hasMore: false }),
    };
    const savedStory = { id: 1 };
    const newStory = { id: 2 };
    const savedNews = createSavedNews();
    savedNews.getAll.mockReturnValueOnce([savedStory]).mockReturnValueOnce([newStory, savedStory]);
    savedNews.save.mockImplementationOnce(() => {}).mockImplementationOnce(() => {
      throw new Error('Salvataggi non disponibili');
    });
    const view = createView();

    await startNewsController(model, view, savedNews);
    const [[changeSavedStory]] = view.onSaveStory.mock.calls;
    changeSavedStory(newStory, true);
    changeSavedStory({ id: 3 }, true);

    expect(savedNews.save).toHaveBeenNthCalledWith(1, newStory);
    expect(savedNews.save).toHaveBeenNthCalledWith(2, { id: 3 });
    expect(view.showSavedStories.mock.calls).toEqual([[[savedStory]], [[newStory, savedStory]]]);
    expect(view.showSaveStatus).toHaveBeenCalledExactlyOnceWith('Notizia salvata.', false);
    expect(view.showSaveError).toHaveBeenCalledTimes(1);
  });

  it('mantiene disponibile Annulla finché il ripristino non riesce', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const model = {
      loadNextBatch: vi.fn().mockResolvedValue({ stories: [], failedCount: 0, hasMore: false }),
    };
    const story = { id: 1 };
    const record = { story, savedAt: 1_000 };
    const savedNews = createSavedNews();
    savedNews.getAll.mockReturnValueOnce([story]).mockReturnValueOnce([]).mockReturnValueOnce([story]);
    savedNews.remove.mockReturnValueOnce(record);
    savedNews.restore.mockImplementationOnce(() => {
      throw new Error('Salvataggi non disponibili');
    });
    const view = createView();

    await startNewsController(model, view, savedNews);
    const [[changeSavedStory]] = view.onSaveStory.mock.calls;
    const [[undo]] = view.onUndoSave.mock.calls;

    changeSavedStory(story, false);
    expect(savedNews.remove).toHaveBeenCalledExactlyOnceWith(story.id);
    expect(view.showSavedStories).toHaveBeenLastCalledWith([]);
    expect(view.showSaveStatus).toHaveBeenCalledExactlyOnceWith('Notizia rimossa dalle salvate.', true);

    undo();
    expect(savedNews.restore).toHaveBeenCalledExactlyOnceWith(record);
    expect(view.showSaveError).toHaveBeenCalledTimes(1);
    expect(view.showSavedStories).toHaveBeenCalledTimes(2);
    expect(view.showSaveStatus).toHaveBeenCalledTimes(1);

    undo();
    undo();
    expect(savedNews.restore.mock.calls).toEqual([[record], [record]]);
    expect(view.showSavedStories).toHaveBeenLastCalledWith([story]);
    expect(view.showSaveStatus).toHaveBeenLastCalledWith('Notizia ripristinata nelle salvate.', false, story.id);
  });
});
