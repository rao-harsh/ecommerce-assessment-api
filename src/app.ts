import express, { type Request,type Response,type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import swaggerUi from 'swagger-ui-express';
import { z,ZodError } from 'zod';
import { createHash } from 'node:crypto';
import { Store } from './db.js';
import { seed } from './seed.js';
import { authService,userId,type AuthRequest } from './auth.js';
import { ApiError,fail,required,publicUser,publicAddress,publicProduct,publicOrder,productSelect,type User,type Address,type Product,type OrderRow } from './types.js';
import { cartFor,bumpCart,cartSnapshot,setQuantity,applyCoupon,productById,addressById,checkoutService } from './commerce.js';
import { openapi } from './openapi.js';

const idSchema=z.coerce.number().int().positive().safe();
const id=(req:Request,key='id')=>idSchema.parse(req.params[key]);
const str=(max=120)=>z.string().trim().min(1).max(max);
const email=z.string().trim().email().max(254).toLowerCase();
const password=z.string().min(8).max(72).refine(s=>Buffer.byteLength(s,'utf8')<=72,'Password must be at most 72 UTF-8 bytes');
const addressSchema=z.object({label:str(40),recipient:str(),phone:str(30),line1:str(200),line2:z.string().trim().max(200).default(''),city:str(80),state:str(80),postalCode:str(20),country:str(80)});
const quantity=z.number().int().min(1).max(99);
const pageSchema=z.object({page:z.coerce.number().int().min(1).max(100000).default(1),limit:z.coerce.number().int().min(1).max(100).default(20)});
const productQuery=pageSchema.extend({q:z.string().trim().max(120).optional(),categoryId:idSchema.optional(),category:z.string().trim().max(100).optional(),minPrice:z.coerce.number().min(0).max(10000000).optional(),maxPrice:z.coerce.number().min(0).max(10000000).optional(),inStock:z.enum(['true','false']).optional(),sort:z.enum(['newest','price_asc','price_desc','name_asc','name_desc','rating_desc']).default('newest')});
const ok=(res:Response,data:unknown,status=200)=>res.status(status).json({success:true,data});
const paged=(res:Response,data:unknown[],page:number,limit:number,total:number)=>res.json({success:true,data,pagination:{page,limit,total,totalPages:Math.ceil(total/limit)}});
const xml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));

export function createApp(store:Store,options:{seed?:boolean;rateLimit?:boolean}={}) {
  if(options.seed!==false)seed(store);
  const auth=authService(store), checkout=checkoutService(store), app=express();
  app.disable('x-powered-by');
  app.use(helmet({crossOriginResourcePolicy:{policy:'cross-origin'},contentSecurityPolicy:{directives:{upgradeInsecureRequests:null}}}));
  const origins=process.env.CORS_ORIGINS??'*';
  app.use(cors({origin:origins==='*'?'*':origins.split(',').map(s=>s.trim()),allowedHeaders:['Content-Type','Authorization','Idempotency-Key'],exposedHeaders:['Retry-After']}));
  app.use(express.json({limit:'100kb'}));
  const api=express.Router(), protectedRoute=auth.requireAuth;
  const limiter=rateLimit({windowMs:60_000,max:60,standardHeaders:true,legacyHeaders:false,handler:(_req,res)=>res.status(429).json({success:false,code:'RATE_LIMITED',message:'Too many authentication requests. Try again shortly.'})});
  app.get('/',(_req,res)=>res.redirect('/docs'));
  app.get('/health',(_req,res)=>{store.get('SELECT 1');ok(res,{status:'ok',database:'sqlite'});});
  app.get('/openapi.json',(_req,res)=>res.json(openapi));
  app.use('/docs',swaggerUi.serve,swaggerUi.setup(openapi,{customSiteTitle:'E-Commerce Assessment API',swaggerOptions:{persistAuthorization:true}}));
  app.use('/api/v1',api);
  if(options.rateLimit!==false)api.use('/auth',limiter);
  api.post('/auth/register',(req,res)=>{
    const b=z.object({name:str(),email,password,phone:z.string().trim().max(30).default('')}).parse(req.body);
    const result=store.transaction(()=>{
      if(store.get('SELECT id FROM users WHERE email=?',b.email))fail(409,'EMAIL_EXISTS','An account with this email already exists.');
      const uid=Number(store.run('INSERT INTO users(name,email,password_hash,phone) VALUES (?,?,?,?)',b.name,b.email,bcrypt.hashSync(b.password,10),b.phone).lastInsertRowid);
      cartFor(store,uid);
      return {user:publicUser(store.get<User>('SELECT * FROM users WHERE id=?',uid)!),...auth.issue(uid)};
    });ok(res,result,201);
  });
  api.post('/auth/login',(req,res)=>{
    const b=z.object({email,password:z.string().min(1).max(72).refine(s=>Buffer.byteLength(s,'utf8')<=72)}).parse(req.body);
    const u=store.get<User>('SELECT * FROM users WHERE email=?',b.email);
    if(!u||!bcrypt.compareSync(b.password,u.password_hash))return fail(401,'INVALID_CREDENTIALS','Email or password is incorrect.');
    ok(res,{user:publicUser(u),...auth.issue(u.id)});
  });
  api.post('/auth/refresh',(req,res)=>ok(res,auth.refresh(z.object({refreshToken:z.string().min(1).max(4096)}).parse(req.body).refreshToken)));
  api.post('/auth/logout',protectedRoute,(req,res)=>{store.run('DELETE FROM sessions WHERE id=? AND user_id=?',(req as AuthRequest).sessionId!,userId(req));ok(res,{message:'Logged out.'});});
  api.get('/users/me',protectedRoute,(req,res)=>ok(res,publicUser(required(store.get<User>('SELECT * FROM users WHERE id=?',userId(req)),404,'USER_NOT_FOUND','User not found.'))));
  api.patch('/users/me',protectedRoute,(req,res)=>{
    const b=z.object({name:str().optional(),phone:z.string().trim().max(30).optional(),email:email.optional()}).strict().refine(b=>Object.keys(b).length>0,'Provide at least one field.').parse(req.body),uid=userId(req);
    const u=store.get<User>('SELECT * FROM users WHERE id=?',uid)!;
    if(b.email&&store.get('SELECT id FROM users WHERE email=? AND id<>?',b.email,uid))fail(409,'EMAIL_EXISTS','An account with this email already exists.');
    store.run('UPDATE users SET name=?,phone=?,email=? WHERE id=?',b.name??u.name,b.phone??u.phone,b.email??u.email,uid);
    ok(res,publicUser(store.get<User>('SELECT * FROM users WHERE id=?',uid)!));
  });
  api.get('/addresses',protectedRoute,(req,res)=>ok(res,store.all<Address>('SELECT * FROM addresses WHERE user_id=? ORDER BY id',userId(req)).map(publicAddress)));
  api.post('/addresses',protectedRoute,(req,res)=>{
    const b=addressSchema.parse(req.body),uid=userId(req);
    const i=Number(store.run('INSERT INTO addresses(user_id,label,recipient,phone,line1,line2,city,state,postal_code,country) VALUES (?,?,?,?,?,?,?,?,?,?)',uid,b.label,b.recipient,b.phone,b.line1,b.line2,b.city,b.state,b.postalCode,b.country).lastInsertRowid);
    ok(res,publicAddress(addressById(store,uid,i)),201);
  });
  api.get('/addresses/:id',protectedRoute,(req,res)=>ok(res,publicAddress(addressById(store,userId(req),id(req)))));
  api.put('/addresses/:id',protectedRoute,(req,res)=>{
    const b=addressSchema.parse(req.body),uid=userId(req),i=id(req);addressById(store,uid,i);
    store.run('UPDATE addresses SET label=?,recipient=?,phone=?,line1=?,line2=?,city=?,state=?,postal_code=?,country=? WHERE id=? AND user_id=?',b.label,b.recipient,b.phone,b.line1,b.line2,b.city,b.state,b.postalCode,b.country,i,uid);
    ok(res,publicAddress(addressById(store,uid,i)));
  });
  api.delete('/addresses/:id',protectedRoute,(req,res)=>{
    const uid=userId(req),i=id(req);addressById(store,uid,i);store.run('DELETE FROM addresses WHERE id=? AND user_id=?',i,uid);ok(res,{id:i});
  });
  api.get('/categories',(_req,res)=>ok(res,store.all('SELECT c.id,c.name,c.slug,count(p.id) AS productCount FROM categories c LEFT JOIN products p ON p.category_id=c.id AND p.active=1 GROUP BY c.id ORDER BY c.name')));
  api.get('/categories/:id',(req,res)=>ok(res,required(store.get('SELECT id,name,slug FROM categories WHERE id=?',id(req)),404,'CATEGORY_NOT_FOUND','Category not found.')));
  api.get('/products',(req,res)=>{
    const q=productQuery.parse(req.query);
    if(q.minPrice!==undefined&&q.maxPrice!==undefined&&q.minPrice>q.maxPrice)fail(400,'VALIDATION_ERROR','minPrice must be less than or equal to maxPrice.');
    const filters=['p.active=1'],args:(string|number)[]=[];
    if(q.q){filters.push('(instr(lower(p.title),lower(?))>0 OR instr(lower(p.description),lower(?))>0 OR instr(lower(p.brand),lower(?))>0)');args.push(q.q,q.q,q.q);}
    if(q.categoryId){filters.push('p.category_id=?');args.push(q.categoryId);}
    if(q.category){filters.push('c.slug=?');args.push(q.category);}
    if(q.minPrice!==undefined){filters.push('p.price_minor>=?');args.push(Math.ceil(q.minPrice*100-1e-7));}
    if(q.maxPrice!==undefined){filters.push('p.price_minor<=?');args.push(Math.floor(q.maxPrice*100+1e-7));}
    if(q.inStock){filters.push(q.inStock==='true'?'p.stock>0':'p.stock=0');}
    const where=' WHERE '+filters.join(' AND ');
    const sort={newest:'p.id DESC',price_asc:'p.price_minor ASC,p.id ASC',price_desc:'p.price_minor DESC,p.id ASC',name_asc:'p.title COLLATE NOCASE ASC,p.id ASC',name_desc:'p.title COLLATE NOCASE DESC,p.id ASC',rating_desc:'p.rating DESC,p.id ASC'}[q.sort];
    const total=store.get<{n:number}>('SELECT count(*) n FROM products p JOIN categories c ON c.id=p.category_id'+where,...args)!.n;
    const data=store.all<Product>(productSelect+where+' ORDER BY '+sort+' LIMIT ? OFFSET ?',...args,q.limit,(q.page-1)*q.limit).map(publicProduct);
    paged(res,data,q.page,q.limit,total);
  });
  api.get('/products/:id/image',(req,res)=>{
    const p=productById(store,id(req));
    const title=xml(p.title),category=xml(p.category_name),brand=xml(p.brand),color=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#475569';
    res.type('image/svg+xml').set('Cache-Control','public,max-age=3600').send(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><rect width="640" height="480" fill="#f3f4f6"/><rect x="40" y="40" width="560" height="330" rx="18" fill="${color}"/><circle cx="320" cy="190" r="95" fill="#ffffff" opacity=".17"/><path d="M270 168h100v100H270z" fill="none" stroke="#ffffff" opacity=".9" stroke-width="4"/><path d="M270 168l50-28 50 28-50 28z M320 196v72" stroke="#ffffff" stroke-width="4" fill="none"/><text x="320" y="310" font-size="22" font-family="sans-serif" text-anchor="middle" fill="#ffffff">${brand}</text><text x="320" y="410" font-size="22" font-family="sans-serif" text-anchor="middle" fill="#263445">${title}</text><text x="320" y="442" font-size="17" font-family="sans-serif" text-anchor="middle" fill="#64748b">${category}</text></svg>`);
  });
  api.get('/products/:id',(req,res)=>{const p=productById(store,id(req));if(!p.active)fail(404,'PRODUCT_NOT_FOUND','Product not found.');ok(res,publicProduct(p));});

  api.get('/cart',protectedRoute,(req,res)=>ok(res,cartSnapshot(store,userId(req))));
  api.post('/cart/items',protectedRoute,(req,res)=>{const b=z.object({productId:z.number().int().positive().safe(),quantity}).parse(req.body);ok(res,setQuantity(store,userId(req),b.productId,b.quantity,true),201);});
  api.patch('/cart/items/:id',protectedRoute,(req,res)=>ok(res,setQuantity(store,userId(req),id(req),z.object({quantity}).parse(req.body).quantity,false)));
  api.delete('/cart/items/:id',protectedRoute,(req,res)=>ok(res,store.transaction(()=>{const uid=userId(req);cartFor(store,uid);store.run('DELETE FROM cart_items WHERE user_id=? AND product_id=?',uid,id(req));bumpCart(store,uid);return cartSnapshot(store,uid);})));
  api.delete('/cart',protectedRoute,(req,res)=>ok(res,store.transaction(()=>{const uid=userId(req);cartFor(store,uid);store.run('DELETE FROM cart_items WHERE user_id=?',uid);store.run('UPDATE carts SET coupon_code=NULL,version=version+1 WHERE user_id=?',uid);return cartSnapshot(store,uid);})));
  api.post('/cart/coupon',protectedRoute,(req,res)=>ok(res,applyCoupon(store,userId(req),z.object({code:str(40)}).parse(req.body).code.toUpperCase())));
  api.delete('/cart/coupon',protectedRoute,(req,res)=>ok(res,store.transaction(()=>{const uid=userId(req);cartFor(store,uid);store.run('UPDATE carts SET coupon_code=NULL,version=version+1 WHERE user_id=?',uid);return cartSnapshot(store,uid);})));
  api.get('/wishlist',protectedRoute,(req,res)=>ok(res,store.all<Product>(productSelect+' JOIN wishlist w ON w.product_id=p.id WHERE w.user_id=? ORDER BY p.id',userId(req)).map(publicProduct)));
  api.put('/wishlist/:id',protectedRoute,(req,res)=>{const p=productById(store,id(req));if(!p.active)fail(404,'PRODUCT_NOT_FOUND','Product not found.');store.run('INSERT OR IGNORE INTO wishlist(user_id,product_id) VALUES (?,?)',userId(req),p.id);ok(res,{productId:p.id});});
  api.delete('/wishlist/:id',protectedRoute,(req,res)=>{const pid=id(req);store.run('DELETE FROM wishlist WHERE user_id=? AND product_id=?',userId(req),pid);ok(res,{productId:pid});});
  api.post('/checkout/quote',protectedRoute,(req,res)=>ok(res,checkout.quote(userId(req),z.object({addressId:z.number().int().positive().safe()}).parse(req.body).addressId)));
  api.post('/orders',protectedRoute,(req,res)=>{
    const uid=userId(req),b=z.object({addressId:z.number().int().positive().safe(),quoteToken:z.string().min(1).max(4096),paymentMethod:z.enum(['cash_on_delivery','mock_card'])}).parse(req.body);
    const key=z.string().trim().min(8).max(128).parse(req.header('Idempotency-Key'));
    const requestHash=createHash('sha256').update(JSON.stringify(b)).digest('hex');
    const result=store.transaction(()=>{
      const existing=store.get<OrderRow>('SELECT * FROM orders WHERE user_id=? AND idempotency_key=?',uid,key);
      if(existing){if(existing.request_hash!==requestHash)fail(409,'IDEMPOTENCY_CONFLICT','This idempotency key was used for a different request.');return {data:publicOrder(existing),replay:true};}
      const hash=checkout.verify(uid,b.quoteToken,b.addressId),fresh=checkout.snapshot(uid,b.addressId);
      if(hash!==fresh.fingerprint)fail(409,'CHECKOUT_CHANGED','Cart, price, coupon or address changed. Get a new quote.');
      for(const i of fresh.items){const r=store.run('UPDATE products SET stock=stock-? WHERE id=? AND active=1 AND stock>=?',i.quantity,i.productId,i.quantity);if(r.changes!==1)fail(409,'INSUFFICIENT_STOCK','Stock changed before order placement.',{productId:i.productId});}
      const orderId=Number(store.run('INSERT INTO orders(user_id,status,idempotency_key,request_hash,address_json,items_json,totals_json,payment_method,created_at) VALUES (?,?,?,?,?,?,?,?,?)',uid,'confirmed',key,requestHash,JSON.stringify(fresh.address),JSON.stringify(fresh.items),JSON.stringify(fresh.totals),b.paymentMethod,new Date().toISOString()).lastInsertRowid);
      store.run('DELETE FROM cart_items WHERE user_id=?',uid);
      store.run('UPDATE carts SET coupon_code=NULL,version=version+1 WHERE user_id=?',uid);
      return {data:publicOrder(store.get<OrderRow>('SELECT * FROM orders WHERE id=?',orderId)!),replay:false};
    });ok(res,result.data,result.replay?200:201);
  });
  api.get('/orders',protectedRoute,(req,res)=>{
    const uid=userId(req),q=pageSchema.extend({status:z.enum(['confirmed','cancelled']).optional()}).parse(req.query);
    const where='WHERE user_id=?'+(q.status?' AND status=?':'');const args:(number|string)[]=[uid,...(q.status?[q.status]:[])];
    const total=store.get<{n:number}>('SELECT count(*) n FROM orders '+where,...args)!.n;
    paged(res,store.all<OrderRow>('SELECT * FROM orders '+where+' ORDER BY id DESC LIMIT ? OFFSET ?',...args,q.limit,(q.page-1)*q.limit).map(publicOrder),q.page,q.limit,total);
  });
  const ownedOrder=(uid:number,oid:number)=>required(store.get<OrderRow>('SELECT * FROM orders WHERE id=? AND user_id=?',oid,uid),404,'ORDER_NOT_FOUND','Order not found.');
  api.get('/orders/:id',protectedRoute,(req,res)=>ok(res,publicOrder(ownedOrder(userId(req),id(req)))));
  api.post('/orders/:id/cancel',protectedRoute,(req,res)=>ok(res,store.transaction(()=>{
    const uid=userId(req),oid=id(req),o=ownedOrder(uid,oid);
    if(o.status!=='confirmed')fail(409,'ORDER_NOT_CANCELLABLE','Order is already cancelled.');
    for(const i of JSON.parse(o.items_json) as {productId:number;quantity:number}[])store.run('UPDATE products SET stock=stock+? WHERE id=?',i.quantity,i.productId);
    store.run('UPDATE orders SET status=?,cancelled_at=? WHERE id=? AND user_id=?','cancelled',new Date().toISOString(),oid,uid);return publicOrder(ownedOrder(uid,oid));
  })));
  app.use((_req,res)=>res.status(404).json({success:false,code:'NOT_FOUND',message:'Route not found.'}));
  app.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{
    if(err instanceof ApiError){res.status(err.status).json({success:false,code:err.code,message:err.message,...(err.details!==undefined?{details:err.details}:{})});return;}
    if(err instanceof ZodError){res.status(400).json({success:false,code:'VALIDATION_ERROR',message:'Request validation failed.',details:err.issues.map(i=>({path:i.path.join('.'),message:i.message}))});return;}
    if(err instanceof SyntaxError&&'status' in err&&(err as {status?:number}).status===400){res.status(400).json({success:false,code:'INVALID_JSON',message:'Request body is not valid JSON.'});return;}
    if(typeof err==='object'&&err!==null&&'status' in err&&err.status===413){res.status(413).json({success:false,code:'PAYLOAD_TOO_LARGE',message:'Request body is too large.'});return;}
    console.error('Unexpected API error:',err);res.status(500).json({success:false,code:'INTERNAL_ERROR',message:'An unexpected error occurred.'});
  });
  return app;
}
