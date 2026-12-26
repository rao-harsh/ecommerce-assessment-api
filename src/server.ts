import 'dotenv/config';
import { resolve } from 'node:path';
import { Store } from './db.js';
import { createApp } from './app.js';
const port=Number(process.env.PORT??4000),host=process.env.HOST??'127.0.0.1';
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be 1–65535.');
const store=new Store(resolve(process.env.DB_PATH??'data/shop.sqlite'));
const app=createApp(store);
const server=app.listen(port,host,()=>{
 console.log(`API: http://localhost:${port}/api/v1`);
 console.log(`Swagger: http://localhost:${port}/docs`);
 console.log(`Health: http://localhost:${port}/health`);
 console.log(`Database: ${store.path}`);
});
for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>server.close(()=>{store.close();process.exit(0);}));
