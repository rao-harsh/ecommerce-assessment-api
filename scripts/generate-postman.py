"""Regenerate the Postman collection (Python is not needed to run the API)."""
import json
from pathlib import Path
out=Path(__file__).resolve().parent.parent/'postman'/'Ecommerce_Assessment.postman_collection.json'
def req(name, method, path, *, auth=True, body=None, code=200, checks=None, before=None, headers=None):
    r={"method":method,"header":list(headers or []),"url":"{{baseUrl}}"+path}
    if not auth:r["auth"]={"type":"noauth"}
    if body is not None:
        r["header"].append({"key":"Content-Type","value":"application/json"})
        raw=json.dumps(body,indent=2) if isinstance(body,dict) else body
        r["body"]={"mode":"raw","raw":raw,"options":{"raw":{"language":"json"}}}
    tests=[f'pm.test("HTTP {code}", function () {{ pm.response.to.have.status({code}); }});']
    if code<400:
        tests+=['pm.test("Successful API response", function () { pm.expect(pm.response.json().success).to.be.true; });'] if not path.endswith('/image') else []
    else:tests+=['pm.test("Structured error", function () { pm.expect(pm.response.json().success).to.be.false; pm.expect(pm.response.json().code).to.be.a("string"); });']
    if checks:tests+=checks
    ev=[]
    if before:ev.append({"listen":"prerequest","script":{"type":"text/javascript","exec":before}})
    ev.append({"listen":"test","script":{"type":"text/javascript","exec":tests}})
    return {"name":name,"request":r,"event":ev}
def capture(k, expr):return f'if (pm.response.code >= 200 && pm.response.code < 300) {{ pm.collectionVariables.set("{k}", {expr}); }}'
tokens=[capture('accessToken','pm.response.json().data.accessToken'),capture('refreshToken','pm.response.json().data.refreshToken')]
def check(name, expr):return f'pm.test("{name}", function () {{ {expr}; }});'
addr={"label":"Home","recipient":"Postman Customer","phone":"9999999999","line1":"12 Demo Street","line2":"","city":"Ahmedabad","state":"Gujarat","postalCode":"380001","country":"India"}
addBody='{"productId": {{productId}}, "quantity": 1}'
quoteBody='{"addressId": {{addressId}}}'
orderBody='{"addressId": {{addressId}}, "quoteToken": "{{quoteToken}}", "paymentMethod": "mock_card"}'
idHeader=[{"key":"Idempotency-Key","value":"{{orderKey}}"}]
orderchecks=[capture('orderId','pm.response.json().data.id'),check('Order confirmed','pm.expect(pm.response.json().data.status).to.eql("confirmed")')]
groups=[]
groups.append({"name":"01 - Complete purchase flow (run folder in order)","description":"Creates a fresh disposable customer, performs an actual purchase, repeats safely, cancels, verifies restored stock and logs out. Run only this folder as a collection runner smoke test.","item":[
    req('01 Health','GET','/../../health',auth=False), # replaced with server root below
    req('02 Register new test customer','POST','/auth/register',auth=False,body={"name":"Postman Test Customer","email":"{{flowEmail}}","password":"{{flowPassword}}"},code=201,before=['pm.collectionVariables.set("flowEmail", "postman-" + pm.variables.replaceIn("{{$guid}}") + "@example.com");','pm.collectionVariables.set("orderKey", pm.variables.replaceIn("{{$guid}}"));'],checks=tokens),
    req('03 Login with newly registered customer','POST','/auth/login',auth=False,body={"email":"{{flowEmail}}","password":"{{flowPassword}}"},checks=tokens),
    req('04 Refresh tokens','POST','/auth/refresh',auth=False,body={"refreshToken":"{{refreshToken}}"},checks=tokens),
    req('05 Profile','GET','/users/me',checks=[check('Correct customer','pm.expect(pm.response.json().data.email).to.eql(pm.collectionVariables.get("flowEmail"))')]),
    req('06 List categories','GET','/categories',auth=False),
    req('07 Find available product','GET','/products?inStock=true&sort=price_asc&limit=100',auth=False,checks=['const p = pm.response.json().data.find(p => p.stock >= 2);','pm.test("At least one suitable product", () => pm.expect(p).to.exist);','if (p) { pm.collectionVariables.set("productId",p.id); pm.collectionVariables.set("initialStock",p.stock); }']),
    req('08 Product details','GET','/products/{{productId}}',auth=False),
    req('09 Create shipping address','POST','/addresses',body=addr,code=201,checks=[capture('addressId','pm.response.json().data.id')]),
    req('10 Add wishlist product','PUT','/wishlist/{{productId}}'),
    req('11 Verify wishlist','GET','/wishlist',checks=[check('Wishlist persisted','pm.expect(pm.response.json().data.some(p => p.id === Number(pm.collectionVariables.get("productId")))).to.be.true')]),
    req('12 Add to cart','POST','/cart/items',body=addBody,code=201),
    req('13 Change quantity','PATCH','/cart/items/{{productId}}',body={"quantity":2},checks=[check('Quantity updated','pm.expect(pm.response.json().data.itemCount).to.eql(2)')]),
    req('14 Refetch cart','GET','/cart',checks=[check('Cart persisted','pm.expect(pm.response.json().data.itemCount).to.eql(2)')]),
    req('15 Reject expired coupon','POST','/cart/coupon',body={"code":"EXPIRED10"},code=409,checks=[check('Expired coupon rejected','pm.expect(pm.response.json().code).to.eql("COUPON_EXPIRED")')]),
    req('16 Apply valid coupon','POST','/cart/coupon',body={"code":"WELCOME10"},checks=[check('Coupon applied','pm.expect(pm.response.json().data.totals.discountMinor).to.be.above(0)')]),
    req('17 Checkout quote','POST','/checkout/quote',body=quoteBody,checks=[capture('quoteToken','pm.response.json().data.quoteToken'),capture('quotedTotal','pm.response.json().data.totals.totalMinor')]),
    req('18 Place order','POST','/orders',body=orderBody,headers=idHeader,code=201,checks=orderchecks+[check('Quote total used','pm.expect(pm.response.json().data.totals.totalMinor).to.eql(Number(pm.collectionVariables.get("quotedTotal")))')]),
    req('19 Retry identical order','POST','/orders',body=orderBody,headers=idHeader,checks=[check('No duplicate order','pm.expect(pm.response.json().data.id).to.eql(Number(pm.collectionVariables.get("orderId")))')]),
    req('20 Verify inventory','GET','/products/{{productId}}',auth=False,checks=[check('Stock decremented','pm.expect(pm.response.json().data.stock).to.eql(Number(pm.collectionVariables.get("initialStock"))-2)')]),
    req('21 Verify cart cleared','GET','/cart',checks=[check('Cart empty','pm.expect(pm.response.json().data.itemCount).to.eql(0)')]),
    req('22 Order history','GET','/orders?page=1&limit=10',checks=[check('Exactly one order','pm.expect(pm.response.json().pagination.total).to.eql(1)')]),
    req('23 Order details','GET','/orders/{{orderId}}',checks=[check('Correct order','pm.expect(pm.response.json().data.id).to.eql(Number(pm.collectionVariables.get("orderId")))')]),
    req('24 Cancel order','POST','/orders/{{orderId}}/cancel',checks=[check('Cancelled','pm.expect(pm.response.json().data.status).to.eql("cancelled")')]),
    req('25 Prevent repeated cancellation','POST','/orders/{{orderId}}/cancel',code=409),
    req('26 Verify restored inventory','GET','/products/{{productId}}',auth=False,checks=[check('Stock restored','pm.expect(pm.response.json().data.stock).to.eql(Number(pm.collectionVariables.get("initialStock")))')]),
    req('27 Logout','POST','/auth/logout'),
    req('28 Confirm session revoked','GET','/users/me',code=401)
]})
groups[0]['item'][0]['request']['url']='{{origin}}/health'
groups.append({"name":"02 - Authentication and profile","item":[
    req('Login demo account','POST','/auth/login',auth=False,body={"email":"{{demoEmail}}","password":"{{demoPassword}}"},checks=tokens),
    req('Register (unique email)','POST','/auth/register',auth=False,body={"name":"Manual Customer","email":"manual-{{$guid}}@example.com","password":"DemoPass123!"},code=201,checks=tokens),
    req('Refresh token','POST','/auth/refresh',auth=False,body={"refreshToken":"{{refreshToken}}"},checks=tokens),
    req('Get profile','GET','/users/me'),
    req('Update user name / phone','PATCH','/users/me',body={"name":"Demo Customer","phone":"9999999999"}),
    req('Logout','POST','/auth/logout')
]})
groups.append({"name":"03 - Catalog (public)","item":[
    req('List products','GET','/products?page=1&limit=20',auth=False),
    req('Search, filters and sorting','GET','/products?q=headphones&category=electronics&minPrice=1000&maxPrice=3000&inStock=true&sort=price_asc&page=1&limit=20',auth=False),
    req('Product details','GET','/products/{{productId}}',auth=False),
    req('Local image','GET','/products/{{productId}}/image',auth=False),
    req('Categories','GET','/categories',auth=False),
    req('Category details','GET','/categories/{{categoryId}}',auth=False)
]})
groups.append({"name":"04 - Addresses","item":[
    req('List addresses','GET','/addresses'),
    req('Create address','POST','/addresses',body=addr,code=201,checks=[capture('addressId','pm.response.json().data.id')]),
    req('Get address','GET','/addresses/{{addressId}}'),
    req('Replace address','PUT','/addresses/{{addressId}}',body={**addr,"label":"Office"}),
    req('Delete address','DELETE','/addresses/{{addressId}}')
]})
groups.append({"name":"05 - Cart and coupons","item":[
    req('Get cart','GET','/cart'),
    req('Add item','POST','/cart/items',body=addBody,code=201),
    req('Set quantity','PATCH','/cart/items/{{productId}}',body={"quantity":2}),
    req('Remove item','DELETE','/cart/items/{{productId}}'),
    req('Apply coupon','POST','/cart/coupon',body={"code":"WELCOME10"}),
    req('Expired coupon (expected 409)','POST','/cart/coupon',body={"code":"EXPIRED10"},code=409),
    req('Remove coupon','DELETE','/cart/coupon'),
    req('Clear cart','DELETE','/cart')
]})
groups.append({"name":"06 - Wishlist","item":[
    req('List wishlist','GET','/wishlist'),req('Add product','PUT','/wishlist/{{productId}}'),req('Remove product','DELETE','/wishlist/{{productId}}')
]})
groups.append({"name":"07 - Checkout and orders","item":[
    req('Get checkout quote','POST','/checkout/quote',body=quoteBody,checks=[capture('quoteToken','pm.response.json().data.quoteToken')],before=['pm.collectionVariables.set("orderKey",pm.variables.replaceIn("{{$guid}}"));']),
    req('Place order','POST','/orders',body=orderBody,headers=idHeader,code=201,checks=orderchecks),
    req('Order history','GET','/orders?page=1&limit=10'),
    req('Order details','GET','/orders/{{orderId}}'),
    req('Cancel order','POST','/orders/{{orderId}}/cancel')
]})
variables={"origin":"http://localhost:4000","baseUrl":"{{origin}}/api/v1","demoEmail":"demo@example.com","demoPassword":"DemoPass123!","flowEmail":"","flowPassword":"PostmanPass123!","accessToken":"","refreshToken":"","productId":"1","categoryId":"1","addressId":"1","orderId":"","quoteToken":"","orderKey":"","initialStock":"","quotedTotal":""}
collection={"info":{"name":"E-Commerce Assessment API","description":"Local persistent SQLite API. Run folder 01 for the complete smoke test. Other folders are for individual manual requests; log in first. A fresh disposable customer is created by the smoke test.","schema":"https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},"auth":{"type":"bearer","bearer":[{"key":"token","value":"{{accessToken}}","type":"string"}]},"variable":[{"key":k,"value":v} for k,v in variables.items()],"item":groups}
out.write_text(json.dumps(collection,indent=2)+'\n')
print(out)
