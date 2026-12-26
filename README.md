# E-Commerce Assessment API

A self-contained local REST API for frontend developer assessments. It uses **Node.js, Express, TypeScript, and SQLite**, with actual persistent data and JWT-based authentication. It is intentionally a customer-facing store, not a full production e-commerce platform.

## Run locally

**Prerequisites:** Node.js **24 LTS recommended** (minimum 22.13), npm, and internet access for the initial dependency install. No MongoDB, external database service, Docker, or API keys required. SQLite is built into Node.js.

1. Open a terminal in this repository.
2. Install locked dependencies:

   ```bash
   npm ci
   ```

3. Start the server:

   ```bash
   npm start
   ```

The first startup creates and seeds `data/shop.sqlite`. Subsequent startups retain your data. The server binds to `127.0.0.1` by default.

| Resource | URL |
|---|---|
| API base | http://localhost:4000/api/v1 |
| Swagger UI (interactive API documentation) | http://localhost:4000/docs |
| OpenAPI JSON | http://localhost:4000/openapi.json |
| Health check | http://localhost:4000/health |
| Sample products | http://localhost:4000/api/v1/products |

Port 4000 is the default. You may copy `.env.example` to `.env` and change `PORT`, `HOST`, `DB_PATH`, or token TTLs. Update the Postman collection's `origin` variable if you change the port. Restart the server after configuration changes. No environment file is required for defaults. A SQLite warning on some Node versions is expected.

## Test credentials

| Account | Email | Password |
|---|---|---|
| Demo customer | demo@example.com | DemoPass123! |
| Second customer | second@example.com | DemoPass123! |

Both have separate shopping accounts and a sample address; you can register new customer accounts too. These credentials are only for a local test environment. The database contains 200 fictional products across 10 categories, including low-stock and out-of-stock products. Product images are self-hosted SVG placeholders: no external image server is required.

## API contract

- All routes, inputs and outputs are documented in Swagger. Use the **Authorize** button with an access token to try protected endpoints.
- API responses use `{ "success": true, "data": ... }`; paginated collections also return `pagination` (`page`, `limit`, `total`, `totalPages`).
- Error responses use `{ "success": false, "code": "...", "message": "...", "details": ... }`. `details` is optional.
- All prices are in INR. Monetary fields with the suffix `Minor` are integer paise. Other monetary fields represent rupees.
- Product `imageUrl` is an origin-relative path; resolve it against the API server origin, not the React development server.
- Protected endpoints require `Authorization: Bearer <accessToken>`. Refresh tokens rotate every time they are exchanged. Access tokens expire after 15 minutes by default, refresh tokens after 7 days. Logout invalidates the current session.
- CORS permits local frontend requests by default. Tokens are passed in headers, not cookies.
- Each account has its own addresses, wishlist, cart, and orders. Catalog and inventory are shared by all accounts within one local SQLite database.
- Cart quantities and totals are authoritative on the backend. Checkout quotes expire after 10 minutes, do not reserve stock and can become stale if the cart, price, coupon, or address changes. The order endpoint requires an `Idempotency-Key`; an identical request with the same key safely returns the existing order.
- Orders use simulated payment methods only; do not submit actual payment details. Cancelling a confirmed order restores stock once.
- Public product and category APIs are read-only. Product prices, availability, and stock can be changed using the internal scenario script if needed.
- Demo coupons: `WELCOME10` (10% off), `SAVE20` (20% off for subtotal of at least ₹3,000), `EXPIRED10` (always expired).

## Postman

1. Start the server.
2. Import `postman/Ecommerce_Assessment.postman_collection.json` into Postman.
3. Confirm that the collection's `origin` is `http://localhost:4000`.
4. Run the folder **01 - Complete purchase flow (run folder in order)** using Postman's Collection Runner. It creates a fresh disposable account, tests all purchase steps, verifies stock/persistence, retries an order, cancels it and logs out. It does not modify your demo customer's account.
5. Other folders contain individual requests. Run **Login demo account** first for protected requests. Successful registration/login/refresh automatically capture tokens. Set resource IDs to valid values before running individual requests.

The full flow is repeatable as long as the catalog has at least one product with two items in stock. The flow leaves a cancelled order under a newly created test customer. Run the flow without concurrent catalog mutations if you want deterministic stock assertions.

## Automated verification

```bash
npm test
```

The tests start actual Express HTTP handlers with test SQLite databases (in-memory for isolation, file-backed for restart verification). They check:

- Server health, Swagger, catalog filtering, sorting, pagination, image serving and CORS.
- Registration, duplicate email rejection, password hashing, login, token refresh rotation, logout and token expiry.
- Profile and address CRUD, access isolation between customers.
- Cart quantity rules, stock validation, wishlist and coupon behavior.
- Checkout price changes, stock changes, valid and invalid orders, idempotency, cancellation and stock restoration.
- Competing orders against limited inventory and persisted data after closing and reopening the database.

Tests do not modify `data/shop.sqlite`.

## Optional local maintenance

Stop the running API before resetting. Reset permanently removes locally created customers, carts, addresses and orders, restoring the sample catalog and accounts:

```bash
npm run reset -- --yes
```

Start again with `npm start`. To seed without deleting data, run `npm run seed`.

To reproduce inventory or pricing changes during an assessment, use a separate terminal:

```bash
npm run scenario -- stock 1 0
npm run scenario -- price 1 1799
npm run scenario -- active 1 0
```

The first parameter is the product ID. Price is given in INR; active accepts 0 or 1. These operations update SQLite directly. The API returns current inventory and prices on subsequent requests.

## Project structure

```
src/          Express app, database schema, authentication, catalog seed, checkout, OpenAPI
scripts/      Seed/reset and catalog scenario management
tests/        Automated HTTP integration tests
postman/      Importable Postman collection
openapi.json  OpenAPI 3.0 specification
data/         Generated SQLite database (ignored by Git)
```

## Scope and limitations

This repository is for local frontend integration and assessment. It intentionally excludes real payment processing, email verification, delivery services, admin UI, and production deployment. It is not hardened for exposure to the public internet. In particular, configure a restricted CORS allowlist, rotate credentials/secrets, use HTTPS and review logging/rate limits and account controls before any real deployment. The local JWT secrets are created and stored in SQLite unless supplied through environment variables. Do not commit the SQLite database, `.env` or credentials for real services.

Frontend technology decisions and the application implementation are up to the candidate.
