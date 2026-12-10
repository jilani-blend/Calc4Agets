import { createApp } from './app.js';
import { Store } from './store.js';

const port = Number(process.env.PORT) || 3000;
const store = new Store(process.env.DB_PATH || ':memory:');
createApp({ store }).listen(port, () => {
  console.log(`Sales app listening on http://localhost:${port}`);
});
