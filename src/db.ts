import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

export class Store {
  readonly db: DatabaseSync;
  constructor(public readonly path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, refresh_hash TEXT NOT NULL, expires_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
      CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE);
      CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY AUTOINCREMENT, category_id INTEGER NOT NULL REFERENCES categories(id), title TEXT NOT NULL, description TEXT NOT NULL, brand TEXT NOT NULL, price_minor INTEGER NOT NULL CHECK(price_minor>=0), stock INTEGER NOT NULL CHECK(stock>=0), rating REAL NOT NULL CHECK(rating BETWEEN 0 AND 5), active INTEGER NOT NULL DEFAULT 1, color TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS products_category ON products(category_id);
      CREATE TABLE IF NOT EXISTS addresses(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, label TEXT NOT NULL, recipient TEXT NOT NULL, phone TEXT NOT NULL, line1 TEXT NOT NULL, line2 TEXT NOT NULL DEFAULT '', city TEXT NOT NULL, state TEXT NOT NULL, postal_code TEXT NOT NULL, country TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS addresses_user ON addresses(user_id);
      CREATE TABLE IF NOT EXISTS coupons(code TEXT PRIMARY KEY COLLATE NOCASE, percent INTEGER NOT NULL CHECK(percent BETWEEN 1 AND 100), min_subtotal INTEGER NOT NULL, expires_at INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS carts(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, coupon_code TEXT REFERENCES coupons(code), version INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS cart_items(user_id INTEGER NOT NULL REFERENCES carts(user_id) ON DELETE CASCADE, product_id INTEGER NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99), PRIMARY KEY(user_id, product_id));
      CREATE TABLE IF NOT EXISTS wishlist(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, product_id INTEGER NOT NULL REFERENCES products(id), PRIMARY KEY(user_id, product_id));
      CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL CHECK(status IN ('confirmed','cancelled')), idempotency_key TEXT NOT NULL, request_hash TEXT NOT NULL, address_json TEXT NOT NULL, items_json TEXT NOT NULL, totals_json TEXT NOT NULL, payment_method TEXT NOT NULL, created_at TEXT NOT NULL, cancelled_at TEXT, UNIQUE(user_id,idempotency_key));
      CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id,id);
    `);
  }
  get<T>(sql: string, ...params: SQLInputValue[]): T | undefined { return this.db.prepare(sql).get(...params) as T | undefined; }
  all<T>(sql: string, ...params: SQLInputValue[]): T[] { return this.db.prepare(sql).all(...params) as T[]; }
  run(sql: string, ...params: SQLInputValue[]) { return this.db.prepare(sql).run(...params); }
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  secret(key: string): string {
    this.run('INSERT OR IGNORE INTO settings(key,value) VALUES (?,?)', key, randomBytes(48).toString('hex'));
    return this.get<{ value: string }>('SELECT value FROM settings WHERE key=?', key)!.value;
  }
  close() { this.db.close(); }
}
