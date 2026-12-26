import bcrypt from 'bcryptjs';
import { Store } from './db.js';
export const demoUsers = [
  { name: 'Demo Customer', email: 'demo@example.com', password: 'DemoPass123!' },
  { name: 'Second Customer', email: 'second@example.com', password: 'DemoPass123!' },
];
const catalog: [string,string[],string[],number][] = [
  ['Electronics',['Wireless Headphones','Bluetooth Speaker','USB-C Hub','Mechanical Keyboard','Portable Power Bank'],['Slate','Ivory','Midnight','Sage'],129900],
  ['Clothing',['Cotton T-Shirt','Linen Shirt','Crewneck Sweatshirt','Slim Fit Jeans','Lightweight Jacket'],['Black','Navy','Sand','Olive'],59900],
  ['Footwear',['Running Shoes','Canvas Sneakers','Walking Shoes','Trail Shoes','Everyday Sandals'],['White','Charcoal','Ocean','Rust'],99900],
  ['Home & Living',['Ceramic Vase','Table Lamp','Woven Cushion','Storage Basket','Cotton Throw'],['Natural','Terracotta','Stone','Cream'],44900],
  ['Kitchen',['Steel Bottle','Chef Knife','Glass Storage Set','Nonstick Pan','Coffee Press'],['Steel','Matte Black','Cream','Teal'],64900],
  ['Sports & Fitness',['Yoga Mat','Resistance Band Set','Training Gloves','Skipping Rope','Gym Bag'],['Graphite','Coral','Aqua','Lavender'],34900],
  ['Beauty & Care',['Moisturizer','Body Wash','Face Cleanser','Hand Cream','Hair Serum'],['Daily','Gentle','Hydrating','Refreshing'],29900],
  ['Books & Stationery',['Ruled Notebook','Sketchbook','Desk Planner','Pen Set','Journal'],['Classic','Minimal','Botanical','Grid'],19900],
  ['Travel',['Cabin Backpack','Travel Organizer','Neck Pillow','Packing Cube Set','Duffel Bag'],['Khaki','Black','Blue','Grey'],79900],
  ['Accessories',['Leather Wallet','Sunglasses','Wristwatch','Tote Bag','Card Holder'],['Brown','Black','Tan','Forest'],49900],
];
const colors = ['#284c6d','#d1b293','#38766b','#a65248','#586073','#a48c46','#754f7d','#47768c'];
export function seed(store: Store) {
  store.transaction(() => {
    if (!store.get<{n:number}>('SELECT count(*) n FROM products')!.n) {
      let index = 0;
      for (const [category, products, variants, base] of catalog) {
        const slug = category.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
        store.run('INSERT OR IGNORE INTO categories(name,slug) VALUES (?,?)', category, slug);
        const cid = store.get<{id:number}>('SELECT id FROM categories WHERE slug=?', slug)!.id;
        for (const [p, title] of products.entries()) for (const [v, variant] of variants.entries()) {
          index++;
          const brand = ['Northline','Everwell','Fieldstone','Meridian','Juniper'][p];
          store.run('INSERT INTO products(category_id,title,description,brand,price_minor,stock,rating,color) VALUES (?,?,?,?,?,?,?,?)',
            cid, `${title} — ${variant}`, `${brand} ${title.toLowerCase()} in the ${variant.toLowerCase()} edition. Designed for practical everyday use with a simple, durable finish.`, brand,
            base + (p*18000) + (v*5000), index % 19 === 0 ? 0 : index % 13 === 0 ? 2 : 8+(index*7)%44, Math.round((3.2+(index%18)*0.1)*10)/10, colors[(p+v)%colors.length]);
        }
      }
    }
    for (const u of demoUsers) {
      if (!store.get('SELECT id FROM users WHERE email=?',u.email)) {
        const id = Number(store.run('INSERT INTO users(name,email,password_hash,phone) VALUES (?,?,?,?)',u.name,u.email,bcrypt.hashSync(u.password,10),'9999999999').lastInsertRowid);
        store.run('INSERT INTO carts(user_id) VALUES (?)',id);
        store.run('INSERT INTO addresses(user_id,label,recipient,phone,line1,line2,city,state,postal_code,country) VALUES (?,?,?,?,?,?,?,?,?,?)',id,'Home',u.name,'9999999999','12 Demo Street','','Ahmedabad','Gujarat','380001','India');
      }
    }
    for (const c of [['WELCOME10',10,0,Date.UTC(2099,0,1)],['SAVE20',20,300000,Date.UTC(2099,0,1)],['EXPIRED10',10,0,Date.UTC(2020,0,1)]] as const)
      store.run('INSERT OR IGNORE INTO coupons(code,percent,min_subtotal,expires_at) VALUES (?,?,?,?)',...c);
  });
}
