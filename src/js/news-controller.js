export function startNewsController(model, view) {
  let loading = false;
  let hasMore = true;
  let total = 0;

  async function loadNews(fromButton = false) {
    if (loading || !hasMore) return;

    loading = true;
    view.showLoading(total === 0);
    try {
      const batch = await model.loadNextBatch();
      hasMore = batch.hasMore;
      total += batch.stories.length;
      view.showBatch({ ...batch, total, fromButton });
    } catch (error) {
      console.error('Tongue: caricamento non riuscito.', error);
      view.showError();
    } finally {
      loading = false;
    }
  }

  view.onLoadMore(() => loadNews(true));
  return loadNews();
}
