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
    title,
    url: articleUrl?.href ?? `https://news.ycombinator.com/item?id=${id}`,
    source: articleUrl?.hostname ?? 'Discussione su Hacker News',
    date: Number.isFinite(item.time) && Number.isFinite(date.getTime()) ? date : null,
  };
}

export function createNewsModel(api) {
  let ids;
  let nextIndex = 0;

  async function loadNextBatch() {
    // Conserva l'ordine originale del feed per tutti i caricamenti.
    ids ??= await api.getStoryIds();
    const batch = ids.slice(nextIndex, nextIndex + BATCH_SIZE);
    const results = await Promise.allSettled(batch.map((id) => api.getStory(id)));
    const failedCount = results.filter((result) => result.status === 'rejected').length;

    if (failedCount > 0 && failedCount === batch.length) {
      throw new Error('Tutte le richieste di dettaglio del blocco sono fallite.');
    }

    const stories = results.flatMap((result, index) => {
      if (result.status === 'rejected') return [];
      const story = normalizeStory(result.value, batch[index]);
      return story ? [story] : [];
    });

    // In caso di errore totale il cursore resta fermo e permette di riprovare.
    nextIndex += batch.length;
    return { stories, failedCount, hasMore: nextIndex < ids.length };
  }

  return { loadNextBatch };
}
