const API_URL = 'https://hacker-news.firebaseio.com/v0';
const REQUEST_TIMEOUT_MS = 10_000;

export function createHackerNewsApi(fetchRequest = globalThis.fetch) {
  async function getJson(path) {
    const response = await fetchRequest(`${API_URL}/${path}.json`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Hacker News ha risposto con HTTP ${response.status}.`);
    }

    return response.json();
  }

  return {
    async getStoryIds() {
      const ids = await getJson('newstories');
      if (!Array.isArray(ids) || !ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
        throw new Error('La lista degli ID di Hacker News non è valida.');
      }
      return ids;
    },
    getStory(id) {
      return getJson(`item/${id}`);
    },
  };
}
