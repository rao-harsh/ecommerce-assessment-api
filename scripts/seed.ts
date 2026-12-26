import 'dotenv/config';
import { resolve } from 'node:path';
import { Store } from '../src/db.js';
import { seed } from '../src/seed.js';
const path=resolve(process.env.DB_PATH??'data/shop.sqlite');
const store=new Store(path);
if(process.argv.includes('--reset')){
 if(process.env.ALLOW_RESET!=='yes'&&!process.argv.includes('--yes')){
  console.error('Reset permanently deletes SQLite assessment data. Stop the API first, then run: npm run reset -- --yes');store.close();process.exit(1);
 }
 store.transaction(()=>{store.db.exec('DELETE FROM orders; DELETE FROM wishlist; DELETE FROM cart_items; DELETE FROM carts; DELETE FROM addresses; DELETE FROM sessions; DELETE FROM users; DELETE FROM products; DELETE FROM categories; DELETE FROM coupons; DELETE FROM settings; DELETE FROM sqlite_sequence;');});
}
seed(store);console.log('Seed complete:',path,store.get('SELECT count(*) AS products FROM products'));store.close();
