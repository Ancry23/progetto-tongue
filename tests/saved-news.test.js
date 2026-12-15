import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSavedNews, isSavedNewsStorageKey } from '../src/js/saved-news.js';

const LEGACY_KEY = 'tongue:saved-news';
const savedKey = (id) => `${LEGACY_KEY}:${id}`;
const importedKey = (id) => `${LEGACY_KEY}:legacy:${id}`;

function createStorage(values = {}) {
  const entries = new Map(Object.entries(values));
  return {
    get length() {
      return entries.size;
    },
    key: vi.fn((index) => [...entries.keys()][index] ?? null),
    getItem: vi.fn((key) => entries.get(key) ?? null),
    setItem: vi.fn((key, content) => {
      entries.set(key, content);
    }),
    removeItem: vi.fn((key) => {
      entries.delete(key);
    }),
  };
}

function createStory(id, date = new Date('2026-01-02T03:04:00Z')) {
  return {
    id,
    title: `Titolo &amp; notizia ${id}`,
    url: `https://example.com/${id}`,
    source: 'example.com',
    date,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('Notizie salvate', () => {
  it('isola le scritture di schede aperte insieme e mantiene ordine e date dopo il ricaricamento', () => {
    vi.spyOn(Date, 'now').mockReturnValue(10_000);
    const storage = createStorage();
    const firstTab = createSavedNews(storage);
    const secondTab = createSavedNews(storage);
    const first = createStory(15);
    const second = createStory(3, null);

    firstTab.save(first);
    secondTab.save(second);
    firstTab.save(first);

    expect(storage.setItem.mock.calls.map(([key]) => key)).toEqual([savedKey(15), savedKey(3)]);
    expect(firstTab.getAll()).toEqual([second, first]);
    expect(secondTab.getAll()).toEqual([second, first]);

    const reloadedNews = createSavedNews(storage);
    expect(reloadedNews.getAll()).toEqual([second, first]);
    expect(reloadedNews.getAll()[1].date).toBeInstanceOf(Date);

    expect(secondTab.remove(15)?.story).toEqual(first);
    expect(firstTab.remove(15)).toBeNull();
    expect(reloadedNews.getAll()).toEqual([second]);
    expect(JSON.parse(storage.getItem(savedKey(15)))).toEqual({ removed: true, savedAt: 10_000 });
  });

  it('ripristina la posizione del salvataggio anche dopo nuovi salvataggi', () => {
    vi.spyOn(Date, 'now').mockReturnValue(10_000);
    const storage = createStorage();
    const saved = createSavedNews(storage);
    const oldest = createStory(15);
    const middle = createStory(23);
    const newest = createStory(7);

    saved.save(oldest);
    saved.save(middle);
    const removed = saved.remove(middle.id);
    saved.save(newest);
    saved.restore(removed);

    expect(saved.getAll()).toEqual([newest, middle, oldest]);
    expect(createSavedNews(storage).getAll()).toEqual([newest, middle, oldest]);
  });

  it('lascia intatto un salvataggio già ricreato da un’altra scheda', () => {
    const storage = createStorage();
    const firstTab = createSavedNews(storage);
    const secondTab = createSavedNews(storage);
    const story = createStory(15);
    const updatedStory = { ...story, title: 'Titolo aggiornato' };

    firstTab.save(story);
    const removed = firstTab.remove(15);
    secondTab.save(updatedStory);
    const writes = storage.setItem.mock.calls.length;
    firstTab.restore(removed);

    expect(storage.setItem).toHaveBeenCalledTimes(writes);
    expect(firstTab.getAll()).toEqual([updatedStory]);
  });

  it('migra il vecchio array in chiavi individuali mantenendo ordine e dati validi', () => {
    const first = createStory(15);
    const second = createStory(3);
    const wrongUrl = { ...createStory(8), url: 'javascript:0' };
    const invalidDate = { ...createStory(6), date: 'non valida' };
    const duplicate = { ...first, title: 'Versione più vecchia' };
    const replacement = { ...second, title: 'Versione aggiornata' };
    const storage = createStorage({
      [LEGACY_KEY]: JSON.stringify([first, second, wrongUrl, invalidDate, null, duplicate]),
      [savedKey(3)]: JSON.stringify({ story: replacement, savedAt: -2 }),
      [savedKey(6)]: '{interrotto',
    });

    const saved = createSavedNews(storage);
    expect(saved.getAll()).toEqual([first, replacement, createStory(6, null)]);
    expect(storage.getItem(LEGACY_KEY)).toBeNull();
    expect(storage.getItem(importedKey(15))).toContain(first.title);
    expect(storage.getItem(savedKey(8))).toBeNull();

    saved.save(createStory(25));
    expect(createSavedNews(storage).getAll()).toEqual([createStory(25), first, replacement, createStory(6, null)]);
  });

  it('conserva i dati dopo una migrazione interrotta e ricorda le rimozioni', () => {
    const first = createStory(15);
    const second = createStory(3);
    const storage = createStorage({ [LEGACY_KEY]: JSON.stringify([first, second]) });
    const setItem = storage.setItem.getMockImplementation();
    storage.setItem.mockImplementation((key, content) => {
      if (key === importedKey(3)) throw new Error('Spazio esaurito');
      setItem(key, content);
    });
    const saved = createSavedNews(storage);

    expect(saved.getAll()).toEqual([first, second]);
    expect(storage.getItem(LEGACY_KEY)).not.toBeNull();
    const removed = saved.remove(3);
    expect(removed?.story).toEqual(second);
    expect(saved.getAll()).toEqual([first]);

    storage.setItem.mockImplementation(setItem);
    const migrated = createSavedNews(storage);
    expect(storage.getItem(LEGACY_KEY)).toBeNull();
    expect(migrated.getAll()).toEqual([first]);
    migrated.restore(removed);
    expect(migrated.getAll()).toEqual([first, second]);
  });

  it('non ricrea una notizia rimossa da un’altra scheda durante la migrazione', () => {
    const story = createStory(15);
    const storage = createStorage();
    const firstTab = createSavedNews(storage);
    storage.setItem(LEGACY_KEY, JSON.stringify([story]));
    const setItem = storage.setItem.getMockImplementation();
    storage.setItem.mockImplementation((key, content) => {
      if (key === importedKey(15)) firstTab.remove(15);
      setItem(key, content);
    });

    const secondTab = createSavedNews(storage);
    expect(storage.getItem(LEGACY_KEY)).toBeNull();
    expect(secondTab.getAll()).toEqual([]);
  });

  it('mantiene i salvataggi quando una scrittura o una rimozione falliscono', () => {
    const storage = createStorage();
    const saved = createSavedNews(storage);
    const first = createStory(15);
    saved.save(first);

    const unavailable = () => { throw new Error('Scrittura negata'); };
    storage.setItem.mockImplementation(unavailable);

    expect(() => saved.remove(15)).toThrow('Scrittura negata');
    expect(() => saved.save(createStory(3))).toThrow('Scrittura negata');
    expect(() => saved.restore({ story: createStory(7), savedAt: 1 })).toThrow('Scrittura negata');
    expect(saved.getAll()).toEqual([first]);
  });

  it('recupera l’archivio dopo un JSON illeggibile', () => {
    const storage = createStorage({ [LEGACY_KEY]: '{interrotto' });
    const saved = createSavedNews(storage);

    expect(saved.getAll()).toEqual([]);
    saved.save(createStory(15));
    expect(createSavedNews(storage).getAll()).toEqual([createStory(15)]);
  });

  it('consente di aprire l’app quando l’archivio è assente o la lettura è negata', () => {
    const storage = createStorage();
    storage.getItem.mockImplementation(() => { throw new Error('Lettura negata'); });

    for (const unavailableStorage of [null, storage]) {
      const saved = createSavedNews(unavailableStorage);
      expect(saved.getAll()).toEqual([]);
      expect(() => saved.save(createStory(15))).toThrow();
    }
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('identifica gli eventi di modifica e di azzeramento dell’archivio', () => {
    expect(isSavedNewsStorageKey(null)).toBe(true);
    expect(isSavedNewsStorageKey(LEGACY_KEY)).toBe(true);
    expect(isSavedNewsStorageKey(savedKey(15))).toBe(true);
    expect(isSavedNewsStorageKey(importedKey(15))).toBe(true);
    expect(isSavedNewsStorageKey(savedKey('no'))).toBe(false);
    expect(isSavedNewsStorageKey('tongue:settings')).toBe(false);
  });
});
