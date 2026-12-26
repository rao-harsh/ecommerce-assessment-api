import { Store } from './db.js';
import { fail, required, money, productSelect, publicProduct, publicAddress, type Product, type Address, type CartRow, type Coupon } from './types.js';
import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';

export function cartFor(store:Store,uid:number) {
  store.run('INSERT OR IGNORE INTO carts(user_id) VALUES (?)',uid);
  return store.get<CartRow>('SELECT * FROM carts WHERE user_id=?',uid)!;
}
export function bumpCart(store:Store,uid:number) {store.run('UPDATE carts SET version=version+1 WHERE user_id=?',uid);}
export function productById(store:Store,id:number) {return required(store.get<Product>(productSelect+' WHERE p.id=?',id),404,'PRODUCT_NOT_FOUND','Product not found.');}
export function addressById(store:Store,uid:number,id:number) {return required(store.get<Address>('SELECT * FROM addresses WHERE id=? AND user_id=?',id,uid),404,'ADDRESS_NOT_FOUND','Address not found.');}
function couponCheck(store:Store,code:string,subtotalMinor:number) {
  const c=store.get<Coupon>('SELECT * FROM coupons WHERE code=?',code);
  if(!c||!c.active) return {code,valid:false,reason:'INVALID_COUPON',discountMinor:0};
  if(c.expires_at<=Date.now()) return {code:c.code,valid:false,reason:'COUPON_EXPIRED',discountMinor:0};
  if(subtotalMinor<c.min_subtotal) return {code:c.code,valid:false,reason:'COUPON_MINIMUM_NOT_MET',discountMinor:0,minimumSubtotal:money(c.min_subtotal)};
  return {code:c.code,valid:true,reason:null,discountMinor:Math.floor(subtotalMinor*c.percent/100),percent:c.percent};
}
export function cartSnapshot(store:Store,uid:number,strict=false) {
  const cart=cartFor(store,uid);
  const rows=store.all<Product & {quantity:number}>(productSelect.replace('SELECT p.*', 'SELECT p.*, i.quantity AS quantity')+' JOIN cart_items i ON i.product_id=p.id WHERE i.user_id=? ORDER BY p.id',uid);
  const items=rows.map(p=>({product:publicProduct(p),quantity:p.quantity,lineTotal:money(p.price_minor*p.quantity),lineTotalMinor:p.price_minor*p.quantity,available:Boolean(p.active&&p.stock>=p.quantity),availableStock:p.active?p.stock:0}));
  const issues=items.filter(i=>!i.available).map(i=>({productId:i.product.id,requested:i.quantity,available:i.availableStock}));
  if(strict&&items.length===0) fail(409,'EMPTY_CART','Your cart is empty.');
  if(strict&&issues.length) fail(409,'INSUFFICIENT_STOCK','Some items are unavailable in the requested quantity.',issues);
  const subtotalMinor=items.reduce((sum,i)=>sum+i.lineTotalMinor,0);
  const coupon=cart.coupon_code?couponCheck(store,cart.coupon_code,subtotalMinor):null;
  if(strict&&coupon&&!coupon.valid) fail(409,coupon.reason!,'The applied coupon is no longer valid.',coupon);
  const discountMinor=coupon?.discountMinor??0;
  const shippingMinor=items.length&&subtotalMinor-discountMinor<150000?7900:0;
  const totalMinor=subtotalMinor-discountMinor+shippingMinor;
  return {version:cart.version,items,itemCount:items.reduce((n,i)=>n+i.quantity,0),issues,coupon,totals:{currency:'INR',subtotal:money(subtotalMinor),discount:money(discountMinor),shipping:money(shippingMinor),total:money(totalMinor),subtotalMinor,discountMinor,shippingMinor,totalMinor}};
}
export function setQuantity(store:Store,uid:number,pid:number,quantity:number,add:boolean) {
  return store.transaction(()=>{
    cartFor(store,uid);
    const p=productById(store,pid);
    const existing=store.get<{quantity:number}>('SELECT quantity FROM cart_items WHERE user_id=? AND product_id=?',uid,pid);
    if(!add&&!existing) fail(404,'CART_ITEM_NOT_FOUND','Cart item not found.');
    const qty=quantity+(add?(existing?.quantity??0):0);
    if(qty>99) fail(400,'QUANTITY_LIMIT','Maximum quantity for a product is 99.');
    if(!p.active||p.stock<qty) fail(409,'INSUFFICIENT_STOCK','Not enough stock for this product.',{productId:pid,requested:qty,available:p.active?p.stock:0});
    const count=store.get<{n:number}>('SELECT count(*) n FROM cart_items WHERE user_id=?',uid)!.n;
    if(!existing&&count>=100) fail(409,'CART_LIMIT','Maximum 100 distinct cart items.');
    store.run('INSERT INTO cart_items(user_id,product_id,quantity) VALUES (?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=excluded.quantity',uid,pid,qty);
    bumpCart(store,uid);
    return cartSnapshot(store,uid);
  });
}
export function applyCoupon(store:Store,uid:number,code:string) {
  return store.transaction(()=>{
    const snap=cartSnapshot(store,uid);
    if(!snap.items.length) fail(409,'EMPTY_CART','Your cart is empty.');
    const result=couponCheck(store,code,snap.totals.subtotalMinor);
    if(!result.valid) fail(409,result.reason!,'Coupon cannot be applied.',result);
    store.run('UPDATE carts SET coupon_code=?,version=version+1 WHERE user_id=?',result.code,uid);
    return cartSnapshot(store,uid);
  });
}
export function checkoutService(store:Store) {
  const secret=process.env.QUOTE_SECRET||store.secret('quote_secret');
  if(secret.length<32) throw new Error('QUOTE_SECRET must have at least 32 characters.');
  function snapshot(uid:number,addressId:number) {
    const address=publicAddress(addressById(store,uid,addressId)),cart=cartSnapshot(store,uid,true);
    const items=cart.items.map(i=>({productId:i.product.id,title:i.product.title,imageUrl:i.product.imageUrl,quantity:i.quantity,unitPrice:i.product.price,unitPriceMinor:i.product.priceMinor,lineTotal:i.lineTotal,lineTotalMinor:i.lineTotalMinor}));
    const fingerprint=createHash('sha256').update(JSON.stringify({uid,address,version:cart.version,items,totals:cart.totals,coupon:cart.coupon?.code??null})).digest('hex');
    return {address,items,totals:cart.totals,coupon:cart.coupon,fingerprint};
  }
  function quote(uid:number,addressId:number) {
    const {fingerprint,...data}=snapshot(uid,addressId);
    const quoteToken=jwt.sign({addressId,fingerprint},secret,{subject:String(uid),algorithm:'HS256',issuer:'assessment-shop',audience:'checkout',expiresIn:600});
    return {...data,quoteToken,expiresIn:600};
  }
  function verify(uid:number,token:string,addressId:number) {
    try {
      const payload=jwt.verify(token,secret,{algorithms:['HS256'],issuer:'assessment-shop',audience:'checkout'}) as jwt.JwtPayload;
      if(payload.sub!==String(uid)||payload.addressId!==addressId||typeof payload.fingerprint!=='string') throw new Error('Invalid quote');
      return payload.fingerprint as string;
    } catch {return fail(409,'QUOTE_EXPIRED_OR_INVALID','Get a fresh checkout quote.');}
  }
  return {quote,verify,snapshot};
}
