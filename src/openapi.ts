// OpenAPI 3.0 document, served by the local Swagger UI and importable in Postman.
type Schema=Record<string,unknown>;
const ref=(name:string)=>({$ref:'#/components/schemas/'+name});
const obj=(properties:Record<string,Schema>,required=Object.keys(properties))=>({type:'object',properties,required});
const str=(example:string)=>({type:'string',example});
const int=(example:number)=>({type:'integer',example});
const num=(example:number)=>({type:'number',example});
const arr=(items:Schema)=>({type:'array',items});
const bool={type:'boolean'};
const nullable=(o:Schema)=>({...o,nullable:true});
const enumStr=(values:string[])=>({type:'string',enum:values,example:values[0]});
const addressFields={label:str('Home'),recipient:str('Demo Customer'),phone:str('9999999999'),line1:str('12 Demo Street'),line2:str(''),city:str('Ahmedabad'),state:str('Gujarat'),postalCode:str('380001'),country:str('India')};
const productFields={id:int(1),title:str('Wireless Headphones — Slate'),description:str('Everyday wireless headphones.'),brand:str('Northline'),price:num(1299),priceMinor:int(129900),currency:str('INR'),stock:int(15),rating:num(4.3),available:bool,category:ref('Category'),imageUrl:str('/api/v1/products/1/image')};
const totalFields={currency:str('INR'),subtotal:num(1299),discount:num(129.9),shipping:num(79),total:num(1248.1),subtotalMinor:int(129900),discountMinor:int(12990),shippingMinor:int(7900),totalMinor:int(124810)};
const tokens={accessToken:str('eyJ...'),refreshToken:str('eyJ...'),tokenType:str('Bearer'),expiresIn:int(900),refreshExpiresIn:int(604800)};
const schemas={
  Error:obj({success:{type:'boolean',example:false},code:str('VALIDATION_ERROR'),message:str('Request validation failed.'),details:{}},['success','code','message']),
  Pagination:obj({page:int(1),limit:int(20),total:int(200),totalPages:int(10)}),
  User:obj({id:int(1),name:str('Demo Customer'),email:str('demo@example.com'),phone:str('9999999999'),createdAt:str('2026-12-26 10:00:00')}),
  TokenPair:obj(tokens), AuthResult:obj({user:ref('User'),...tokens}),
  LoginInput:obj({email:str('demo@example.com'),password:str('DemoPass123!')}),
  RegisterInput:obj({name:str('New Customer'),email:str('new@example.com'),password:str('NewPass123!'),phone:str('9999999999')},['name','email','password']),
  ProfilePatch:obj({name:str('Updated Customer'),email:str('demo@example.com'),phone:str('9999999999')},[]),
  AddressInput:obj(addressFields,Object.keys(addressFields).filter(k=>k!=='line2')),
  Address:obj({id:int(1),...addressFields}),
  Category:obj({id:int(1),name:str('Electronics'),slug:str('electronics')}),
  CategoryCount:obj({id:int(1),name:str('Electronics'),slug:str('electronics'),productCount:int(20)}),
  Product:obj(productFields),
  Totals:obj(totalFields),
  Coupon:obj({code:str('WELCOME10'),valid:bool,reason:nullable(str('COUPON_EXPIRED')),discountMinor:int(12990),percent:int(10),minimumSubtotal:num(3000)},['code','valid','reason','discountMinor']),
  StockIssue:obj({productId:int(1),requested:int(2),available:int(1)}),
  CartItem:obj({product:ref('Product'),quantity:int(1),lineTotal:num(1299),lineTotalMinor:int(129900),available:bool,availableStock:int(15)}),
  Cart:obj({version:int(1),items:arr(ref('CartItem')),itemCount:int(1),issues:arr(ref('StockIssue')),coupon:nullable(obj({code:str('WELCOME10'),valid:bool,reason:nullable(str('COUPON_EXPIRED')),discountMinor:int(12990),percent:int(10)},['code','valid','reason','discountMinor'])),totals:ref('Totals')}),
  OrderItem:obj({productId:int(1),title:str('Wireless Headphones — Slate'),imageUrl:str('/api/v1/products/1/image'),quantity:int(1),unitPrice:num(1299),unitPriceMinor:int(129900),lineTotal:num(1299),lineTotalMinor:int(129900)}),
  Quote:obj({address:ref('Address'),items:arr(ref('OrderItem')),totals:ref('Totals'),coupon:nullable({type:'object',additionalProperties:true}),quoteToken:str('eyJ...'),expiresIn:int(600)}),
  Order:obj({id:int(1),status:enumStr(['confirmed','cancelled']),address:ref('Address'),items:arr(ref('OrderItem')),totals:ref('Totals'),paymentMethod:enumStr(['cash_on_delivery','mock_card']),createdAt:str('2026-12-26T10:00:00.000Z'),cancelledAt:nullable(str('2026-12-26T10:10:00.000Z'))}),
  CheckoutInput:obj({addressId:int(1)}),
  OrderInput:obj({addressId:int(1),quoteToken:str('paste-quote-token'),paymentMethod:enumStr(['cash_on_delivery','mock_card'])}),
};
const paths:Record<string,Record<string,unknown>>={};
const param=(name:string,schema:Schema,description:string,where='query',required=false)=>({name,in:where,schema,description,required});
const pathId=(description='Resource ID')=>param('id',int(1),description,'path',true);
const pageParams=[param('page',{type:'integer',minimum:1,default:1},'Page number'),param('limit',{type:'integer',minimum:1,maximum:100,default:20},'Items per page')];
const error=(description:string,code:string)=>({description,content:{'application/json':{schema:ref('Error'),example:{success:false,code,message:description}}}});
type Operation={summary:string;tag:string;auth?:boolean;description?:string;body?:Schema;params?:unknown[];response:Schema;status?:number;pagination?:boolean;extraStatus?:number[];image?:boolean};
function add(method:string,path:string,o:Operation){
  const status=o.status??200;
  const response={description:status===201?'Created':'Success',content:o.image?{'image/svg+xml':{schema:{type:'string'}}}:{'application/json':{schema:obj({success:{type:'boolean',example:true},data:o.response,...(o.pagination?{pagination:ref('Pagination')}:{})})}}};
  const responses:Record<string,unknown>={[status]:response,'400':error('Invalid input','VALIDATION_ERROR'),'404':error('Resource not found','NOT_FOUND'),'409':error('Business rule or state conflict','CONFLICT'),'500':error('Unexpected error','INTERNAL_ERROR')};
  if(o.auth||o.tag==='Authentication')responses['401']=error('Invalid credentials or missing/expired token','INVALID_TOKEN');
  if(o.tag==='Authentication')responses['429']=error('Too many authentication requests','RATE_LIMITED');
  for(const s of o.extraStatus??[])responses[String(s)]=response;
  (paths[path]??={})[method]={operationId:method+path.replace(/[^a-zA-Z0-9]/g,'_'),tags:[o.tag],summary:o.summary,description:o.description,security:o.auth?[{bearerAuth:[]}]:[],parameters:o.params??[],...(o.body?{requestBody:{required:true,content:{'application/json':{schema:o.body}}}}:{}),responses};
}
add('post','/auth/register',{tag:'Authentication',summary:'Register',body:ref('RegisterInput'),response:ref('AuthResult'),status:201,description:'Creates a persistent account and returns both tokens.'});
add('post','/auth/login',{tag:'Authentication',summary:'Login',body:ref('LoginInput'),response:ref('AuthResult')});
add('post','/auth/refresh',{tag:'Authentication',summary:'Refresh session',body:obj({refreshToken:str('paste-refresh-token')}),response:ref('TokenPair'),description:'Rotates the refresh token. Store the newly returned access and refresh tokens; the old refresh token cannot be reused.'});
add('post','/auth/logout',{tag:'Authentication',summary:'Logout current session',auth:true,response:obj({message:str('Logged out.')})});
add('get','/users/me',{tag:'Profile',summary:'Current user',auth:true,response:ref('User')});
add('patch','/users/me',{tag:'Profile',summary:'Update profile',auth:true,body:ref('ProfilePatch'),response:ref('User')});
add('get','/addresses',{tag:'Addresses',summary:'List addresses',auth:true,response:arr(ref('Address'))});
add('post','/addresses',{tag:'Addresses',summary:'Create address',auth:true,body:ref('AddressInput'),response:ref('Address'),status:201});
add('get','/addresses/{id}',{tag:'Addresses',summary:'Retrieve address',auth:true,params:[pathId()],response:ref('Address')});
add('put','/addresses/{id}',{tag:'Addresses',summary:'Replace address',auth:true,params:[pathId()],body:ref('AddressInput'),response:ref('Address')});
add('delete','/addresses/{id}',{tag:'Addresses',summary:'Delete address',auth:true,params:[pathId()],response:obj({id:int(1)})});
add('get','/categories',{tag:'Catalog',summary:'List categories',response:arr(ref('CategoryCount'))});
add('get','/categories/{id}',{tag:'Catalog',summary:'Category details',params:[pathId()],response:ref('Category')});
add('get','/products',{tag:'Catalog',summary:'Search and browse products',params:[...pageParams,param('q',str('headphones'),'Search title, description or brand'),param('categoryId',int(1),'Category ID'),param('category',str('electronics'),'Category slug'),param('minPrice',num(500),'Inclusive minimum price in INR'),param('maxPrice',num(3000),'Inclusive maximum price in INR'),param('inStock',enumStr(['true','false']),'Only in-stock / only out-of-stock products'),param('sort',enumStr(['newest','price_asc','price_desc','name_asc','name_desc','rating_desc']),'Sort order')],response:arr(ref('Product')),pagination:true,description:'Catalog is public. Prices are INR; priceMinor is paise. imageUrl is an origin-relative path on this API server.'});
add('get','/products/{id}',{tag:'Catalog',summary:'Product details',params:[pathId()],response:ref('Product')});
add('get','/products/{id}/image',{tag:'Catalog',summary:'Local product image (SVG placeholder)',params:[pathId()],response:{type:'string'},image:true});
add('get','/cart',{tag:'Cart',summary:'Current cart',auth:true,response:ref('Cart'),description:'Returns current catalog prices/stock, quantities, stock issues, and coupon status. Totals are calculated on the server. Shipping is ₹79 below ₹1,500 after discount; otherwise free.'});
add('post','/cart/items',{tag:'Cart',summary:'Add a product to cart',auth:true,body:obj({productId:int(1),quantity:int(1)}),response:ref('Cart'),status:201,description:'Adds to existing quantity. Quantities must be 1–99 and must fit stock.'});
add('patch','/cart/items/{id}',{tag:'Cart',summary:'Set item quantity',auth:true,params:[pathId('Product ID')],body:obj({quantity:int(2)}),response:ref('Cart')});
add('delete','/cart/items/{id}',{tag:'Cart',summary:'Remove cart item',auth:true,params:[pathId('Product ID')],response:ref('Cart')});
add('delete','/cart',{tag:'Cart',summary:'Clear cart and coupon',auth:true,response:ref('Cart')});
add('post','/cart/coupon',{tag:'Coupons',summary:'Apply coupon',auth:true,body:obj({code:str('WELCOME10')}),response:ref('Cart'),description:'Demo coupons: WELCOME10 (10%), SAVE20 (20% for subtotal ≥ ₹3,000), EXPIRED10 (expired). Invalid, expired or below-minimum coupons return 409.'});
add('delete','/cart/coupon',{tag:'Coupons',summary:'Remove coupon',auth:true,response:ref('Cart')});
add('get','/wishlist',{tag:'Wishlist',summary:'List wishlist',auth:true,response:arr(ref('Product'))});
add('put','/wishlist/{id}',{tag:'Wishlist',summary:'Add to wishlist',auth:true,params:[pathId('Product ID')],response:obj({productId:int(1)}),description:'Idempotent.'});
add('delete','/wishlist/{id}',{tag:'Wishlist',summary:'Remove from wishlist',auth:true,params:[pathId('Product ID')],response:obj({productId:int(1)})});
add('post','/checkout/quote',{tag:'Checkout',summary:'Validate checkout and get quote',auth:true,body:ref('CheckoutInput'),response:ref('Quote'),description:'Quotes expire in 10 minutes and do not reserve stock. A quote binds the current cart, prices, coupon and selected address.'});
add('post','/orders',{tag:'Orders',summary:'Place order (simulated payment)',auth:true,body:ref('OrderInput'),params:[param('Idempotency-Key',str('unique-order-key-1234'),'Unique key (8–128 chars). Reuse the same key and body for a safe retry.','header',true)],response:ref('Order'),status:201,extraStatus:[200],description:'Creates an order, decrements stock and clears cart atomically. Exact replay returns original order (200). A stale quote or invalid stock returns 409. No card details or real payments accepted.'});
add('get','/orders',{tag:'Orders',summary:'Order history',auth:true,params:[...pageParams,param('status',enumStr(['confirmed','cancelled']),'Optional status filter')],response:arr(ref('Order')),pagination:true});
add('get','/orders/{id}',{tag:'Orders',summary:'Order details',auth:true,params:[pathId()],response:ref('Order')});
add('post','/orders/{id}/cancel',{tag:'Orders',summary:'Cancel confirmed order',auth:true,params:[pathId()],response:ref('Order'),description:'Restores stock exactly once; repeated cancellation returns 409.'});
export const openapi={openapi:'3.0.3',info:{title:'E-Commerce Assessment API',version:'1.0.0',description:'Persistent local e-commerce REST API. Demo credentials: demo@example.com / DemoPass123! (also second@example.com). All monetary values use INR. Protected routes require Authorization: Bearer <accessToken>. Successful JSON responses are wrapped in {success,data}; paginated responses also contain pagination.'},servers:[{url:'/api/v1',description:'Current API server'}],components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer',bearerFormat:'JWT'}},schemas},paths};
