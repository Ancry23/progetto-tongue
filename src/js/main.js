import '../css/style.css';
import { createHackerNewsApi } from './hacker-news-api.js';
import { startNewsController } from './news-controller.js';
import { createNewsModel } from './news-model.js';
import { createNewsView } from './news-view.js';
import { createSavedNews, isSavedNewsStorageKey } from './saved-news.js';

const api = createHackerNewsApi();
const model = createNewsModel(api);
const view = createNewsView(document);

let storage = null;
try {
  storage = window.localStorage;
} catch {
  // Il feed resta disponibile quando il browser nega l’accesso ai salvataggi.
}

const savedNews = createSavedNews(storage);
startNewsController(model, view, savedNews);

if (storage) {
  window.addEventListener('storage', ({ key, storageArea }) => {
    if (storageArea === storage && isSavedNewsStorageKey(key)) {
      view.showSavedStories(savedNews.getAll());
    }
  });
}
