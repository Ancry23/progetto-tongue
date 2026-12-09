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
        title: 'Senza URL',
        source: 'Discussione su Hacker News',
        url: 'https://news.ycombinator.com/item?id=8',
        date: new Date('2025-01-01T00:00:00Z'),
      },
      {
        title: 'URL non valido',
        source: 'Discussione su Hacker News',
        url: 'https://news.ycombinator.com/item?id=7',
        date: null,
      },
      {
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
