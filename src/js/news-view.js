const formatDate = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium' });

function createStoryRow(document, story) {
  const row = document.createElement('li');
  row.className = 'story';

  const details = document.createElement('div');
  const title = document.createElement('h3');
  const link = document.createElement('a');
  link.href = story.url;
  link.textContent = story.title;
  title.append(link);

  const source = document.createElement('p');
  source.className = 'story-source';
  source.textContent = story.source;
  details.append(title, source);

  const date = document.createElement(story.date ? 'time' : 'span');
  date.className = 'story-date';
  date.textContent = story.date ? formatDate.format(story.date) : 'Data non disponibile';
  if (story.date) date.dateTime = story.date.toISOString();

  row.append(details, date);
  return row;
}

function getBatchMessage({ stories, failedCount, hasMore, total, fromButton }) {
  const messages = [];

  if (failedCount === 1) messages.push('Impossibile caricare una notizia di questo gruppo.');
  if (failedCount > 1) messages.push(`Impossibile caricare ${failedCount} notizie di questo gruppo.`);
  if (stories.length === 0 && hasMore) messages.push('Nessuna notizia disponibile in questo gruppo.');
  if (fromButton && stories.length > 0) {
    messages.push(stories.length === 1 ? 'Aggiunta una notizia.' : `Aggiunte ${stories.length} notizie.`);
  }
  if (!hasMore) {
    messages.push(total === 0 ? 'Nessuna notizia disponibile.' : 'Hai raggiunto la fine del feed.');
  }

  return messages.join(' ');
}

export function createNewsView(document) {
  const list = document.querySelector('#stories');
  const count = document.querySelector('#story-count');
  const status = document.querySelector('#feed-status');
  const button = document.querySelector('#load-more');

  return {
    onLoadMore(handler) {
      button.addEventListener('click', handler);
    },
    showLoading(initial) {
      list.setAttribute('aria-busy', 'true');
      button.setAttribute('aria-disabled', 'true');
      status.textContent = initial ? 'Caricamento delle notizie…' : 'Caricamento di altre notizie…';
    },
    showBatch(batch) {
      const rows = batch.stories.map((story) => createStoryRow(document, story));
      list.append(...rows);
      list.removeAttribute('aria-busy');
      count.hidden = batch.total === 0;
      count.textContent = batch.total === 1 ? '1 notizia' : `${batch.total} notizie`;
      status.textContent = getBatchMessage(batch);
      button.textContent = 'Load more';
      button.removeAttribute('aria-disabled');

      if (batch.fromButton && document.activeElement === button) {
        const firstLink = rows[0]?.querySelector('a');
        if (firstLink) firstLink.focus();
        else if (!batch.hasMore) status.focus();
      }
      button.hidden = !batch.hasMore;
    },
    showError() {
      list.removeAttribute('aria-busy');
      status.textContent = 'Caricamento non riuscito. Riprova per caricare le notizie.';
      button.textContent = 'Riprova';
      button.removeAttribute('aria-disabled');
      button.hidden = false;
    },
  };
}
