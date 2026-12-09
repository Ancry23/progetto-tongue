import { describe, expect, it, vi } from 'vitest';
import { createHackerNewsApi } from '../src/js/hacker-news-api.js';

describe('Client Hacker News', () => {
  it('chiama newstories e item con gli URL previsti e un segnale di timeout', async () => {
    const fetchRequest = vi.fn()
      .mockResolvedValueOnce(Response.json([123]))
      .mockResolvedValueOnce(Response.json({ title: 'Una notizia' }));
    const api = createHackerNewsApi(fetchRequest);

    expect(await api.getStoryIds()).toEqual([123]);
    expect(await api.getStory(123)).toEqual({ title: 'Una notizia' });
    expect(fetchRequest.mock.calls).toEqual([
      ['https://hacker-news.firebaseio.com/v0/newstories.json', { signal: expect.any(AbortSignal) }],
      ['https://hacker-news.firebaseio.com/v0/item/123.json', { signal: expect.any(AbortSignal) }],
    ]);
  });

  it('rifiuta una risposta HTTP con errore', async () => {
    const api = createHackerNewsApi(async () => new Response(null, { status: 503 }));
    await expect(api.getStoryIds()).rejects.toThrow('HTTP 503');
  });

  it('rifiuta una lista di ID non valida', async () => {
    const api = createHackerNewsApi(async () => Response.json([123, 'errato']));
    await expect(api.getStoryIds()).rejects.toThrow('non è valida');
  });
});
