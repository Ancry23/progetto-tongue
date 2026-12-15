const BATCH_SIZE = 10;

function getArticleUrl(url) {
  if (typeof url !== 'string') return null;

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
      return parsedUrl;
    }
  } catch {
    // Un URL non valido usa la pagina della discussione su Hacker News.
  }
  return null;
}

function normalizeStory(item, id) {
  if (!item || item.deleted || item.dead || typeof item.title !== 'string') return null;

  const title = item.title.trim();
  if (!title) return null;

  const articleUrl = getArticleUrl(item.url);
  const date = new Date(item.time * 1000);

  return {
    id,
    title,
    url: articleUrl?.href ?? `https://news.ycombinator.com/item?id=${id}`,
    source: articleUrl?.hostname ?? 'Discussione su Hacker News',
    date: Number.isFinite(item.time) && Number.isFinite(date.getTime()) ? date : null,
  };
}

export function createNewsModel(api) {
  let ids;
  let nextIndex = 0;
  const knownIds = new Set();
  const recentIds = [];
  const visibleRecentIds = new Set();
  let pendingIds = [];

  async function loadDetails(itemIds) {
    const results = await Promise.allSettled(itemIds.map((id) => api.getStory(id)));
    const stories = [];
    const failedIds = [];

    for (const [index, result] of results.entries()) {
      const id = itemIds[index];
      if (result.status === 'rejected') {
        failedIds.push(id);
        continue;
      }

      const story = normalizeStory(result.value, id);
      if (story) stories.push(story);
    }

    return { stories, failedIds };
  }

  async function loadNextBatch() {
    // Load more continua a usare la lista originale anche dopo gli aggiornamenti.
    if (!ids) {
      for (const id of await api.getStoryIds()) knownIds.add(id);
      ids = [...knownIds];
    }

    const batch = ids.slice(nextIndex, nextIndex + BATCH_SIZE);
    const { stories, failedIds } = await loadDetails(batch);
    const failedCount = failedIds.length;

    if (failedCount > 0 && failedCount === batch.length) {
      throw new Error('Tutte le richieste di dettaglio del blocco sono fallite.');
    }

    // In caso di errore totale il cursore resta fermo e permette di riprovare.
    nextIndex += batch.length;
    return { stories, failedCount, hasMore: nextIndex < ids.length };
  }

  async function refresh() {
    const latestIds = await api.getStoryIds();
    // Il feed è ordinato per recenza. Gli ID in coda alla lista servono alla paginazione.
    const firstKnownIndex = latestIds.findIndex((id) => knownIds.has(id));
    const newestIds = firstKnownIndex < 0 ? latestIds : latestIds.slice(0, firstKnownIndex);
    const newIds = [...new Set(newestIds)];

    for (const id of newIds) knownIds.add(id);
    recentIds.unshift(...newIds);
    pendingIds.unshift(...newIds);

    const batch = pendingIds.slice(0, BATCH_SIZE);
    const { stories, failedIds } = await loadDetails(batch);
    // Ritenta le richieste fallite dopo gli ID che aspettano il primo tentativo.
    pendingIds = [...pendingIds.slice(batch.length), ...failedIds];
    for (const story of stories) visibleRecentIds.add(story.id);

    return {
      stories,
      failedCount: failedIds.length,
      recentStoryIds: recentIds.filter((id) => visibleRecentIds.has(id)),
      hasPending: pendingIds.length > 0,
    };
  }

  return { loadNextBatch, refresh };
}
