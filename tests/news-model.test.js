import { describe, expect, it, vi } from 'vitest';
import { createNewsModel } from '../src/js/news-model.js';

function story(id) {
  return { title: `Notizia ${id}`, time: 1735689600, url: `https://example.com/${id}` };
}

function createApi(ids) {
  return {
    getStoryIds: vi.fn().mockResolvedValue(ids),
    getStory: vi.fn(async (id) => story(id)),
  };
}

describe('Model', () => {
  it('richiede 10 dettagli per volta dalla stessa lista e gestisce l’ultimo gruppo', async () => {
    const ids = Array.from({ length: 22 }, (_, index) => 100 - index);
    const api = createApi(ids);
    const model = createNewsModel(api);

    for (const [start, end] of [[0, 10], [10, 20], [20, 22]]) {
      const expectedIds = ids.slice(start, end);
      const batch = await model.loadNextBatch();
      expect(api.getStory.mock.calls.slice(start)).toEqual(expectedIds.map((id) => [id]));
      expect(batch.stories.map(({ title }) => title)).toEqual(expectedIds.map((id) => story(id).title));
      expect(batch.hasMore).toBe(end < ids.length);
    }

    expect(api.getStoryIds).toHaveBeenCalledTimes(1);
    expect(api.getStory).toHaveBeenCalledTimes(22);
  });

  it('mantiene l’ordine degli ID quando i dettagli arrivano in ordine diverso', async () => {
    const model = createNewsModel({
      getStoryIds: async () => [8, 3],
      getStory: (id) => new Promise((resolve) => {
        if (id === 8) queueMicrotask(() => resolve(story(id)));
        else resolve(story(id));
      }),
    });

    const batch = await model.loadNextBatch();
    expect(batch.stories.map(({ title }) => title)).toEqual(['Notizia 8', 'Notizia 3']);
  });

  it('gestisce URL mancanti o non validi, date assenti e dettagli non disponibili', async () => {
    const api = createApi([8, 7, 6, 5, 4, 3, 2]);
    api.getStory
      .mockResolvedValueOnce({ title: '  Senza URL  ', time: 1735689600 })
      .mockResolvedValueOnce({ title: 'URL non valido', url: 'javascript:void(0)' })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...story(5), deleted: true })
      .mockResolvedValueOnce({ ...story(4), dead: true })
      .mockResolvedValueOnce({ title: ' ' });

    const batch = await createNewsModel(api).loadNextBatch();

    expect(batch.stories).toEqual([
      {
        id: 8,
        title: 'Senza URL',
        source: 'Discussione su Hacker News',
        url: 'https://news.ycombinator.com/item?id=8',
        date: new Date('2025-01-01T00:00:00Z'),
      },
      {
        id: 7,
        title: 'URL non valido',
        source: 'Discussione su Hacker News',
        url: 'https://news.ycombinator.com/item?id=7',
        date: null,
      },
      {
        id: 2,
        title: 'Notizia 2',
        source: 'example.com',
        url: 'https://example.com/2',
        date: new Date('2025-01-01T00:00:00Z'),
      },
    ]);
  });

  it('avanza dopo un errore parziale e conserva le risposte riuscite', async () => {
    const api = createApi([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    api.getStory.mockRejectedValueOnce(new Error('Rete'));
    const model = createNewsModel(api);

    const first = await model.loadNextBatch();
    expect(first.failedCount).toBe(1);
    expect(first.stories).toHaveLength(9);
    expect((await model.loadNextBatch()).stories[0].title).toBe('Notizia 11');
  });

  it('ripete gli stessi ID quando tutti i dettagli falliscono', async () => {
    const api = createApi([3, 4]);
    api.getStory.mockRejectedValueOnce(new Error('Rete')).mockRejectedValueOnce(new Error('Rete'));
    const model = createNewsModel(api);

    await expect(model.loadNextBatch()).rejects.toThrow();
    expect((await model.loadNextBatch()).stories).toHaveLength(2);
    expect(api.getStory.mock.calls).toEqual([[3], [4], [3], [4]]);
    expect(api.getStoryIds).toHaveBeenCalledTimes(1);
  });

  it('ripete la richiesta iniziale quando la lista fallisce e gestisce una risposta vuota', async () => {
    const api = createApi([]);
    api.getStoryIds.mockRejectedValueOnce(new Error('Rete'));
    const model = createNewsModel(api);

    await expect(model.loadNextBatch()).rejects.toThrow();
    expect(await model.loadNextBatch()).toEqual({ stories: [], failedCount: 0, hasMore: false });
    expect(api.getStoryIds).toHaveBeenCalledTimes(2);
    expect(api.getStory).not.toHaveBeenCalled();
  });
});

describe('Aggiornamento del feed', () => {
  it('carica le novità in blocchi senza duplicati e mantiene la paginazione originale', async () => {
    const original = Array.from({ length: 14 }, (_, index) => 100 - index);
    const latest = Array.from({ length: 13 }, (_, index) => 113 - index);
    const api = createApi(original);
    api.getStoryIds.mockResolvedValueOnce(original).mockResolvedValue([...latest, ...original, 70]);
    const model = createNewsModel(api);

    await model.loadNextBatch();

    const first = await model.refresh();
    expect(first.stories.map(({ id }) => id)).toEqual(latest.slice(0, 10));
    expect(first.recentStoryIds).toEqual(latest.slice(0, 10));
    expect(first.hasPending).toBe(true);

    const older = await model.loadNextBatch();
    expect(older.stories.map(({ id }) => id)).toEqual(original.slice(10));
    expect(older.hasMore).toBe(false);
    expect(api.getStoryIds).toHaveBeenCalledTimes(2);

    const last = await model.refresh();
    expect(last.stories.map(({ id }) => id)).toEqual(latest.slice(10));
    expect(last.recentStoryIds).toEqual(latest);
    expect(last.hasPending).toBe(false);

    expect(await model.refresh()).toEqual({
      stories: [],
      failedCount: 0,
      recentStoryIds: latest,
      hasPending: false,
    });
    expect(api.getStory.mock.calls).toEqual([
      ...original.slice(0, 10),
      ...latest.slice(0, 10),
      ...original.slice(10),
      ...latest.slice(10),
    ].map((id) => [id]));
  });

  it('ritenta i dettagli falliti e ricostruisce l’ordine senza ripetere i risultati già disponibili', async () => {
    const api = createApi([5, 4]);
    api.getStoryIds
      .mockResolvedValueOnce([5, 4])
      .mockResolvedValueOnce([8, 8, 7, 6, 5, 4])
      .mockResolvedValue([9, 8, 7, 6, 5, 4]);
    const model = createNewsModel(api);

    await model.loadNextBatch();
    api.getStory.mockRejectedValueOnce(new Error('Rete')).mockResolvedValueOnce(null);

    const first = await model.refresh();
    expect(first.stories.map(({ id }) => id)).toEqual([6]);
    expect(first.failedCount).toBe(1);
    expect(first.recentStoryIds).toEqual([6]);
    expect(first.hasPending).toBe(true);

    const retry = await model.refresh();
    expect(retry.stories.map(({ id }) => id)).toEqual([9, 8]);
    expect(retry.recentStoryIds).toEqual([9, 8, 6]);
    expect(retry.hasPending).toBe(false);
    expect(api.getStory.mock.calls).toEqual([[5], [4], [8], [7], [6], [9], [8]]);
  });

  it('conserva i tentativi in sospeso e permette di caricare altre novità dopo un blocco fallito', async () => {
    const original = [1];
    const latest = Array.from({ length: 11 }, (_, index) => 12 - index);
    const api = createApi(original);
    api.getStoryIds.mockResolvedValueOnce(original).mockResolvedValue([...latest, ...original]);
    const model = createNewsModel(api);

    await model.loadNextBatch();
    for (let index = 0; index < 10; index++) {
      api.getStory.mockRejectedValueOnce(new Error('Rete'));
    }

    expect(await model.refresh()).toEqual({
      stories: [],
      failedCount: 10,
      recentStoryIds: [],
      hasPending: true,
    });

    api.getStoryIds.mockRejectedValueOnce(new Error('Feed non disponibile'));
    await expect(model.refresh()).rejects.toThrow('Feed non disponibile');

    const retry = await model.refresh();
    expect(retry.recentStoryIds).toEqual(latest.slice(0, 9).concat(latest.at(-1)));
    expect(retry.hasPending).toBe(true);
    expect((await model.refresh()).recentStoryIds).toEqual(latest);
  });
});
