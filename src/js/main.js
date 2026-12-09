import '../css/style.css';
import { createHackerNewsApi } from './hacker-news-api.js';
import { startNewsController } from './news-controller.js';
import { createNewsModel } from './news-model.js';
import { createNewsView } from './news-view.js';

const api = createHackerNewsApi();
const model = createNewsModel(api);
const view = createNewsView(document);

startNewsController(model, view);
