export type User = {id:number; name:string; email:string; phone:string; created_at:string; password_hash:string};
export type Product = {id:number; category_id:number; category_name:string; category_slug:string; title:string; description:string; brand:string; price_minor:number; stock:number; rating:number; active:number; color:string};
export type Address = {id:number; user_id:number; label:string; recipient:string; phone:string; line1:string; line2:string; city:string; state:string; postal_code:string; country:string};
export type CartRow = {user_id:number; coupon_code:string|null; version:number};
export type Coupon = {code:string;percent:number;min_subtotal:number;expires_at:number;active:number};
export type OrderRow = {id:number;user_id:number;status:'confirmed'|'cancelled';idempotency_key:string;request_hash:string;address_json:string;items_json:string;totals_json:string;payment_method:string;created_at:string;cancelled_at:string|null};
export class ApiError extends Error {
  constructor(public status:number,public code:string,message:string,public details?:unknown) {super(message);}
}
export const fail = (status:number,code:string,message:string,details?:unknown): never => {throw new ApiError(status,code,message,details);};
export function required<T>(value:T|undefined|null,status:number,code:string,message:string): T { if(value == null) return fail(status,code,message); return value; }
export const money = (minor:number) => minor/100;
export function publicUser(u:User) {return {id:u.id,name:u.name,email:u.email,phone:u.phone,createdAt:u.created_at};}
export function publicAddress(a:Address) {return {id:a.id,label:a.label,recipient:a.recipient,phone:a.phone,line1:a.line1,line2:a.line2,city:a.city,state:a.state,postalCode:a.postal_code,country:a.country};}
export const productSelect = 'SELECT p.*, c.name AS category_name,c.slug AS category_slug FROM products p JOIN categories c ON c.id=p.category_id';
export function publicProduct(p:Product) {return {id:p.id,title:p.title,description:p.description,brand:p.brand,price:money(p.price_minor),priceMinor:p.price_minor,currency:'INR',stock:p.stock,rating:p.rating,available:Boolean(p.active&&p.stock>0),category:{id:p.category_id,name:p.category_name,slug:p.category_slug},imageUrl:`/api/v1/products/${p.id}/image`};}
export function publicOrder(o:OrderRow) {return {id:o.id,status:o.status,address:JSON.parse(o.address_json),items:JSON.parse(o.items_json),totals:JSON.parse(o.totals_json),paymentMethod:o.payment_method,createdAt:o.created_at,cancelledAt:o.cancelled_at};}
