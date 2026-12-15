const formatDay = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium' });
const formatHour = new Intl.DateTimeFormat('it-IT', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const LONG_LIST_THRESHOLD = 50;

function showPublicationTime(row, date) {
  const document = row.ownerDocument;
  const time = document.createElement('time');
  const hour = document.createElement('span');
  const day = formatDay.format(date);

  time.className = 'story-date';
  time.dateTime = date.toISOString();
  hour.className = 'story-hour';
  hour.textContent = formatHour.format(date);
  time.append(hour, ` ${day}`);

  row.dataset.publicationDay = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  row.querySelector('.story-date').replaceWith(time);
}

function adjacentDatedRow(row, sibling) {
  let neighbor = row[sibling];
  while (neighbor && !neighbor.dataset.publicationDay) neighbor = neighbor[sibling];
  return neighbor;
}

function markDayChanges(insertedRows) {
  const affected = new Set();
  for (const row of insertedRows) {
    if (!row.dataset.publicationDay) continue;
    affected.add(row);
    const next = adjacentDatedRow(row, 'nextElementSibling');
    if (next) affected.add(next);
  }

  for (const row of affected) {
    const previous = adjacentDatedRow(row, 'previousElementSibling');
    const startsDay = previous !== null && row.dataset.publicationDay !== previous.dataset.publicationDay;
    row.classList.toggle('starts-day', startsDay);
  }
}

function setSavedAction(row, saved) {
  const button = row.querySelector('.story-save');
  const title = row.querySelector('.story-title').textContent;
  button.textContent = saved ? 'Rimuovi' : 'Leggi dopo';
  button.setAttribute('aria-label', saved ? `Rimuovi dalle salvate ${title}` : `Leggi dopo ${title}`);
  button.classList.toggle('is-saved', saved);
}

function createStoryRow(rowTemplate, titleParser, story, saved, onSave) {
  const row = rowTemplate.content.firstElementChild.cloneNode(true);
  row.dataset.storyId = story.id;
  const link = row.querySelector('.story-link');

  // Hacker News restituisce titoli HTML. Dal template inerte estraiamo solo il testo.
  link.href = story.url;
  titleParser.innerHTML = story.title;
  const title = titleParser.content.textContent.trim();
  if (title) link.textContent = title;
  row.querySelector('.story-source').textContent = story.source;

  if (story.date) showPublicationTime(row, story.date);

  setSavedAction(row, saved);
  row.querySelector('.story-save').addEventListener('click', onSave);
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

function getRefreshMessage({ stories, failedCount, hasPending }) {
  const messages = [];
  if (stories.length === 1) messages.push('Aggiunta una nuova notizia al feed.');
  if (stories.length > 1) messages.push(`Aggiunte ${stories.length} nuove notizie al feed.`);
  if (failedCount > 0) messages.push('Alcune notizie non sono state caricate. Puoi riprovare.');
  if (hasPending && failedCount === 0) messages.push('Aggiorna ancora per caricare le altre novità.');
  return messages.join(' ') || 'Il feed è già aggiornato.';
}

export function createNewsView(document) {
  const window = document.defaultView;
  const list = document.querySelector('#stories');
  const savedList = document.querySelector('#saved-stories');
  const savedEmpty = document.querySelector('#saved-empty');
  const count = document.querySelector('#story-count');
  const status = document.querySelector('#feed-status');
  const refreshFeedback = document.querySelector('#feed-feedback');
  const savedFeedback = document.querySelector('#saved-feedback');
  const undoButton = document.querySelector('#undo-save');
  const loadButton = document.querySelector('#load-more');
  const refreshButton = document.querySelector('#refresh-feed');
  const feedActions = document.querySelector('#feed-actions');
  const feedHeader = document.querySelector('.feed-header');
  const feed = feedHeader.parentElement;
  const showFeedButton = document.querySelector('#show-feed');
  const showSavedButton = document.querySelector('#show-saved');
  const rowTemplate = document.querySelector('#story-row');
  const titleParser = document.createElement('template');
  const feedRows = new Map();
  const savedRows = new Map();
  const isSavedPaneInUrl = () => new URL(window.location.href).searchParams.get('vista') === 'salvate';
  let savedStories = new Map();
  let firstOriginalRow = null;
  let savedVisible = isSavedPaneInUrl();
  let refreshReady = false;
  let saveStory;

  function makeRow(story) {
    return createStoryRow(rowTemplate, titleParser, story, savedStories.has(story.id), () => {
      saveStory(story, !savedStories.has(story.id));
    });
  }

  function renderPane() {
    const total = savedVisible ? savedStories.size : feedRows.size;
    count.textContent = total === 1 ? '1 notizia' : `${total} notizie`;
    count.hidden = !savedVisible && total === 0;
    list.hidden = savedVisible || total === 0;
    savedList.hidden = !savedVisible || total === 0;
    savedEmpty.hidden = !savedVisible || total > 0;
    feedActions.hidden = savedVisible;
    refreshButton.hidden = savedVisible || !refreshReady;
    refreshFeedback.hidden = savedVisible;
    list.classList.toggle('long-list', feedRows.size > LONG_LIST_THRESHOLD);
    savedList.classList.toggle('long-list', savedStories.size > LONG_LIST_THRESHOLD);
    showFeedButton.setAttribute('aria-pressed', String(!savedVisible));
    showSavedButton.setAttribute('aria-pressed', String(savedVisible));
  }

  function selectPane(showSaved, updateUrl = false) {
    if (showSaved === savedVisible) return;
    const scrolledIntoFeed = feed.getBoundingClientRect().top < 0;
    savedVisible = showSaved;
    if (updateUrl) {
      const url = new URL(window.location.href);
      if (showSaved) url.searchParams.set('vista', 'salvate');
      else url.searchParams.delete('vista');
      window.history.pushState(null, '', url);
    }
    if (showSaved) renderSavedRows();
    renderPane();
    if (scrolledIntoFeed) feed.scrollIntoView();
  }

  function setLoading(loading) {
    for (const control of [loadButton, refreshButton]) {
      if (loading) control.setAttribute('aria-disabled', 'true');
      else control.removeAttribute('aria-disabled');
    }
    if (loading) list.setAttribute('aria-busy', 'true');
    else list.removeAttribute('aria-busy');
  }

  function insertRecentStories(stories, recentStoryIds) {
    if (stories.length === 0) return;
    const newRows = new Map(stories.map((story) => [story.id, makeRow(story)]));
    let nextRow = firstOriginalRow;

    // Inserisce solo le nuove righe, lasciando intatte quelle già presenti.
    for (const id of [...recentStoryIds].reverse()) {
      const newRow = newRows.get(id);
      if (newRow) {
        list.insertBefore(newRow, nextRow);
        feedRows.set(id, newRow);
      }
      nextRow = feedRows.get(id) ?? nextRow;
    }
    markDayChanges(newRows.values());
  }

  function keepReadingPosition(update) {
    const headerBottom = Math.max(0, feedHeader.getBoundingClientRect().bottom);
    const { top, bottom, left, width } = list.getBoundingClientRect();
    const firstVisible = Math.ceil(headerBottom);
    const hit = !list.hidden && top < headerBottom && firstVisible < bottom
      ? document.elementFromPoint(left + width / 2, firstVisible)?.closest('.story')
      : null;
    const anchor = hit?.parentElement === list ? hit : null;
    const previousOffset = anchor ? anchor.getBoundingClientRect().top - headerBottom : 0;

    update();

    if (anchor) {
      const currentHeaderBottom = Math.max(0, feedHeader.getBoundingClientRect().bottom);
      const delta = anchor.getBoundingClientRect().top - currentHeaderBottom - previousOffset;
      if (Math.abs(delta) > 0.5) window.scrollBy(0, delta);
    }
  }

  function renderSavedRows() {
    let nextFocus;
    for (const [id, row] of savedRows) {
      if (savedStories.has(id)) continue;
      if (row.contains(document.activeElement)) {
        const adjacentRow = [row.nextElementSibling, row.previousElementSibling]
          .find((neighbor) => neighbor && savedStories.has(Number(neighbor.dataset.storyId)));
        nextFocus = adjacentRow?.querySelector('.story-save') ?? showSavedButton;
      }
      row.remove();
      savedRows.delete(id);
    }

    let before = savedList.firstElementChild;
    for (const [id, story] of savedStories) {
      const row = savedRows.get(id) ?? makeRow(story);
      savedRows.set(id, row);
      if (row === before) before = row.nextElementSibling;
      else savedList.insertBefore(row, before);
    }
    return nextFocus;
  }

  function showSavedStories(stories) {
    const previous = savedStories;
    savedStories = new Map(stories.map((story) => [story.id, story]));
    for (const id of new Set([...previous.keys(), ...savedStories.keys()])) {
      const row = feedRows.get(id);
      const saved = savedStories.has(id);
      if (row && saved !== previous.has(id)) setSavedAction(row, saved);
    }

    const nextFocus = savedVisible ? renderSavedRows() : null;
    renderPane();
    nextFocus?.focus();
  }

  function revealStoryFocus(target) {
    const visibleTop = Math.max(0, feedHeader.getBoundingClientRect().bottom) + 8;
    const offset = target.getBoundingClientRect().top - visibleTop;
    if (offset < 0) window.scrollBy(0, offset);
  }

  showFeedButton.addEventListener('click', () => selectPane(false, true));
  showSavedButton.addEventListener('click', () => selectPane(true, true));
  window.addEventListener('popstate', () => selectPane(isSavedPaneInUrl()));
  feed.addEventListener('focusin', ({ target }) => {
    if (target.closest('.story')) revealStoryFocus(target);
  });

  if (window.ResizeObserver) {
    let previousHeight = feedHeader.getBoundingClientRect().height;
    const observer = new window.ResizeObserver(() => {
      const { bottom, height } = feedHeader.getBoundingClientRect();
      const growth = height - previousHeight;
      previousHeight = height;
      const focused = document.activeElement;
      if (growth > 0 && focused?.matches('.story :focus-visible') &&
          focused.getBoundingClientRect().top >= bottom - growth) {
        revealStoryFocus(focused);
      }
    });
    observer.observe(feedHeader);
  }

  document.querySelector('#feed-switch').hidden = false;

  return {
    onLoadMore(handler) {
      loadButton.addEventListener('click', handler);
    },
    onRefresh(handler) {
      refreshButton.addEventListener('click', handler);
    },
    onSaveStory(handler) {
      saveStory = handler;
    },
    onUndoSave(handler) {
      undoButton.addEventListener('click', handler);
    },
    showSavedStories,
    showSaveStatus(message, canUndo, restoredId) {
      const restoreFocus = document.activeElement === undoButton && !canUndo;
      savedFeedback.textContent = message;
      undoButton.hidden = !canUndo;
      if (restoreFocus) {
        const row = (savedVisible ? savedRows : feedRows).get(restoredId);
        (row?.querySelector('.story-save') ?? (savedVisible ? showSavedButton : showFeedButton)).focus();
      }
    },
    showSaveError() {
      savedFeedback.textContent = 'Impossibile aggiornare le salvate. Controlla che il browser consenta i dati del sito e che ci sia spazio, poi riprova.';
    },
    showLoading(initial) {
      setLoading(true);
      status.textContent = initial ? 'Caricamento delle notizie…' : 'Caricamento di altre notizie…';
    },
    showBatch(batch) {
      const rows = batch.stories.map((story) => {
        const row = makeRow(story);
        feedRows.set(story.id, row);
        return row;
      });
      firstOriginalRow ??= rows[0] ?? null;
      list.append(...rows);
      markDayChanges(rows);
      setLoading(false);
      status.textContent = getBatchMessage(batch);
      loadButton.textContent = 'Load more';
      loadButton.lang = 'en';
      refreshReady = true;
      renderPane();

      if (batch.fromButton && document.activeElement === loadButton) {
        const firstLink = rows[0]?.querySelector('.story-link');
        if (firstLink) firstLink.focus();
        else if (!batch.hasMore) status.focus();
      }
      loadButton.hidden = !batch.hasMore;
    },
    showError() {
      setLoading(false);
      status.textContent = 'Caricamento non riuscito. Riprova per caricare le notizie.';
      loadButton.textContent = 'Riprova';
      loadButton.lang = 'it';
      loadButton.hidden = false;
    },
    showRefreshing() {
      keepReadingPosition(() => {
        setLoading(true);
        refreshFeedback.textContent = 'Aggiornamento del feed…';
      });
    },
    showRefresh(batch) {
      keepReadingPosition(() => {
        insertRecentStories(batch.stories, batch.recentStoryIds);
        setLoading(false);
        renderPane();
        refreshFeedback.textContent = getRefreshMessage(batch);
      });
    },
    showRefreshError() {
      keepReadingPosition(() => {
        setLoading(false);
        refreshFeedback.textContent = 'Aggiornamento non riuscito. Riprova con «Aggiorna feed».';
      });
    },
  };
}
