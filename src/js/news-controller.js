export function startNewsController(model, view, savedNews) {
  let loading = false;
  let feedLoaded = false;
  let hasMore = true;
  let total = 0;
  let removedStory = null;

  async function loadNews(fromButton = false) {
    if (loading || !hasMore) return;

    loading = true;
    try {
      view.showLoading(total === 0);
      const batch = await model.loadNextBatch();
      feedLoaded = true;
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

  async function refreshNews() {
    if (loading || !feedLoaded) return;

    loading = true;
    try {
      view.showRefreshing();
      const batch = await model.refresh();
      total += batch.stories.length;
      view.showRefresh(batch);
    } catch (error) {
      console.error('Tongue: aggiornamento non riuscito.', error);
      view.showRefreshError();
    } finally {
      loading = false;
    }
  }

  function changeSavedStory(story, shouldSave) {
    try {
      if (shouldSave) {
        savedNews.save(story);
        if (removedStory?.story.id === story.id) removedStory = null;
      } else {
        const removed = savedNews.remove(story.id);
        if (removed) removedStory = removed;
      }

      view.showSavedStories(savedNews.getAll());
      const message = shouldSave ? 'Notizia salvata.' : 'Notizia rimossa dalle salvate.';
      view.showSaveStatus(message, Boolean(removedStory));
    } catch (error) {
      console.error('Tongue: modifica dei salvataggi non riuscita.', error);
      view.showSaveError();
    }
  }

  function undoSavedRemoval() {
    if (!removedStory) return;

    try {
      const { id } = removedStory.story;
      savedNews.restore(removedStory);
      removedStory = null;
      view.showSavedStories(savedNews.getAll());
      view.showSaveStatus('Notizia ripristinata nelle salvate.', false, id);
    } catch (error) {
      console.error('Tongue: ripristino del salvataggio non riuscito.', error);
      view.showSaveError();
    }
  }

  view.onLoadMore(() => loadNews(true));
  view.onRefresh(refreshNews);
  view.onSaveStory(changeSavedStory);
  view.onUndoSave(undoSavedRemoval);
  const firstBatch = loadNews();
  view.showSavedStories(savedNews.getAll());
  return firstBatch;
}
