import 'dotenv/config';
import { resolve } from 'node:path';
import { Store } from '../src/db.js';
const [command,arg,value]=process.argv.slice(2);
const id=Number(arg),v=Number(value);
const store=new Store(resolve(process.env.DB_PATH??'data/shop.sqlite'));
try {
 if(!Number.isSafeInteger(id)||id<1||!['stock','price','active'].includes(command)||!Number.isFinite(v)||v<0)throw new Error('Usage: npm run scenario -- stock|price|active <productId> <value> (price in INR; active 0 or 1)');
 if(command==='stock'&&(!Number.isSafeInteger(v)||v>100000))throw new Error('Stock must be an integer from 0 to 100000.');
 if(command==='active'&&![0,1].includes(v))throw new Error('active must be 0 or 1.');
 if(command==='price'&&v>10000000)throw new Error('Price too large.');
 const field={stock:'stock',price:'price_minor',active:'active'}[command]!;
 const result=store.run('UPDATE products SET '+field+'=? WHERE id=?',command==='price'?Math.round(v*100):v,id);
 if(result.changes!==1)throw new Error('Product not found.');
 console.log(store.get('SELECT id,title,price_minor,stock,active FROM products WHERE id=?',id));
}finally {store.close();}
