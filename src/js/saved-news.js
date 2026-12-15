const LEGACY_KEY = 'tongue:saved-news';
const RECORD_PREFIX = `${LEGACY_KEY}:`;
const IMPORT_PREFIX = `${RECORD_PREFIX}legacy:`;

function recordId(key, prefix) {
  if (!key?.startsWith(prefix)) return null;

  const suffix = key.slice(prefix.length);
  const id = Number(suffix);
  return Number.isSafeInteger(id) && id > 0 && String(id) === suffix ? id : null;
}

export function isSavedNewsStorageKey(key) {
  return key === null || key === LEGACY_KEY ||
    recordId(key, RECORD_PREFIX) !== null || recordId(key, IMPORT_PREFIX) !== null;
}

function normalizeStory(value) {
  const { id, title, url, source, date } = value ?? {};
  if (!Number.isSafeInteger(id) || id < 1 ||
      typeof title !== 'string' || !title.trim() ||
      typeof url !== 'string' || typeof source !== 'string' || !source.trim()) {
    return null;
  }

  let link;
  try {
    link = new URL(url);
  } catch {
    return null;
  }
  if (link.protocol !== 'https:' && link.protocol !== 'http:') return null;

  const parsedDate = date instanceof Date || typeof date === 'string' ? new Date(date) : null;
  return {
    id,
    title,
    url: link.href,
    source,
    date: parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate : null,
  };
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function normalizeRecord(value) {
  const story = normalizeStory(value?.story);
  return story && Number.isSafeInteger(value.savedAt) ? { story, savedAt: value.savedAt } : null;
}

function parseRecord(text, id) {
  const value = parseJson(text);
  if (value?.removed === true && Number.isSafeInteger(value.savedAt)) {
    return { removed: true, savedAt: value.savedAt };
  }
  const record = normalizeRecord(value);
  return record?.story.id === id ? record : null;
}

function readLegacyRecords(text) {
  const entries = parseJson(text);
  const records = new Map();
  if (!Array.isArray(entries)) return records;

  entries.forEach((value, index) => {
    const story = normalizeStory(value);
    // Il vecchio formato conservava solo l’ordine, dal salvataggio più recente.
    if (story && !records.has(story.id)) records.set(story.id, { story, savedAt: -1 - index });
  });
  return records;
}

function migrateLegacyRecords(storage) {
  const text = storage.getItem(LEGACY_KEY);
  if (!Array.isArray(parseJson(text))) return;

  for (const [id, record] of readLegacyRecords(text)) {
    if (storage.getItem(LEGACY_KEY) !== text) return;
    const key = `${IMPORT_PREFIX}${id}`;
    // La copia storica non sovrascrive i salvataggi e le rimozioni delle altre schede.
    if (!parseRecord(storage.getItem(`${RECORD_PREFIX}${id}`), id) &&
        !parseRecord(storage.getItem(key), id)) {
      storage.setItem(key, JSON.stringify(record));
    }
  }

  // Il vecchio archivio resta leggibile se una scrittura si interrompe durante la migrazione.
  if (storage.getItem(LEGACY_KEY) === text) storage.removeItem(LEGACY_KEY);
}

function readRecords(storage) {
  const records = readLegacyRecords(storage.getItem(LEGACY_KEY));
  const changes = new Map();
  let latestSavedAt = 0;

  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    const id = recordId(key, RECORD_PREFIX);
    const importedId = recordId(key, IMPORT_PREFIX);

    if (id !== null) {
      const record = parseRecord(storage.getItem(key), id);
      if (record) changes.set(id, record);
    } else if (importedId !== null) {
      const imported = parseRecord(storage.getItem(key), importedId);
      if (imported?.story) records.set(importedId, imported);
    }
  }

  for (const [id, record] of changes) {
    latestSavedAt = Math.max(latestSavedAt, record.savedAt);
    if (record.removed) records.delete(id);
    else records.set(id, record);
  }

  return { records, latestSavedAt };
}

function readRecord(storage, id) {
  const current = parseRecord(storage.getItem(`${RECORD_PREFIX}${id}`), id);
  if (current) return current.removed ? null : current;

  const imported = parseRecord(storage.getItem(`${IMPORT_PREFIX}${id}`), id);
  if (imported?.story) return imported;
  return readLegacyRecords(storage.getItem(LEGACY_KEY)).get(id) ?? null;
}

export function createSavedNews(storage) {
  try {
    if (storage) migrateLegacyRecords(storage);
  } catch {
    // L’archivio precedente resta disponibile anche se la migrazione non può finire.
  }

  function requireStorage() {
    if (!storage) throw new Error('L’archivio locale di Tongue non è accessibile.');
  }

  return {
    getAll() {
      if (!storage) return [];

      try {
        return [...readRecords(storage).records.values()]
          .sort((a, b) => b.savedAt - a.savedAt || b.story.id - a.story.id)
          .map(({ story }) => story);
      } catch {
        return [];
      }
    },
    save(value) {
      requireStorage();
      const story = normalizeStory(value);
      if (!story) throw new TypeError('La notizia da salvare non è valida.');

      const { records, latestSavedAt } = readRecords(storage);
      if (records.has(story.id)) return;

      const savedAt = Math.max(Date.now(), Math.min(latestSavedAt + 1, Number.MAX_SAFE_INTEGER));
      storage.setItem(`${RECORD_PREFIX}${story.id}`, JSON.stringify({ story, savedAt }));
    },
    remove(id) {
      requireStorage();
      const record = readRecord(storage, id);
      if (!record) return null;

      // L’ordine resta disponibile per Annulla anche dopo un nuovo salvataggio.
      storage.setItem(`${RECORD_PREFIX}${id}`, JSON.stringify({ removed: true, savedAt: record.savedAt }));
      return record;
    },
    restore(value) {
      requireStorage();
      const record = normalizeRecord(value);
      if (!record) throw new TypeError('Il salvataggio da ripristinare non è valido.');

      const { id } = record.story;
      if (readRecord(storage, id)) return;
      storage.setItem(`${RECORD_PREFIX}${id}`, JSON.stringify(record));
    },
  };
}
