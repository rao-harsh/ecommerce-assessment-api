# E-Commerce Assessment API

A self-contained local REST API for frontend developer assessments. It uses **Node.js, Express, TypeScript, and SQLite**, with actual persistent data and JWT-based authentication. It is intentionally a customer-facing store, not a full production e-commerce platform.

## Quick start

### Prerequisites

- Install [Node.js 24 LTS](https://nodejs.org/) (recommended). The minimum supported version is **22.13.0**. npm comes with Node.js.
- Install Git if you want to clone the repository; alternatively, use GitHub's **Code → Download ZIP** option.
- Internet access is needed for the initial npm dependency installation.

SQLite is included with Node.js. **No separate database, Docker, API keys, or environment configuration are required.**

### 1. Get the repository

```bash
git clone https://github.com/rao-harsh/ecommerce-assessment-api.git
cd ecommerce-assessment-api
```

If you downloaded the ZIP instead, extract it and open a terminal in the folder containing `package.json`.

### 2. Confirm Node.js and install dependencies

```bash
node --version
npm --version
npm ci --include=dev --ignore-scripts
```

Use the committed lockfile. Development dependencies are required because the start command compiles TypeScript. The project does not require dependency install scripts.

### 3. Start the backend

```bash
npm start
```

This compiles the TypeScript application, creates and seeds `data/shop.sqlite` on the first run, and starts the API. Wait for output similar to:

```text
API: http://localhost:4000/api/v1
Swagger: http://localhost:4000/docs
Health: http://localhost:4000/health
Database: <project directory>/data/shop.sqlite
```

Keep this terminal running while working on your frontend. Press Ctrl+C to stop the API.

### 4. Verify the API is running

Open [http://localhost:4000/health](http://localhost:4000/health) in your browser. A successful response looks like:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "database": "sqlite"
  }
}
```

Then open Swagger or the products endpoint.

| Resource | URL |
|---|---|
| API base | http://localhost:4000/api/v1 |
| Swagger UI (interactive API documentation) | http://localhost:4000/docs |
| OpenAPI JSON | http://localhost:4000/openapi.json |
| Health check | http://localhost:4000/health |
| Sample products | http://localhost:4000/api/v1/products |

The server binds to `127.0.0.1` by default. If your machine does not resolve `localhost` as expected, use `http://127.0.0.1:4000` instead. The backend runs on your own laptop, not on GitHub.

### Optional configuration

Defaults work without a `.env` file. If you need to change the port or database path, copy `.env.example` to a file named `.env` in the repository root and edit its values. For example, set `PORT=4001` if port 4000 is busy. Restart the server, and update the frontend API base URL and Postman collection's `origin` variable to match. On every subsequent startup, your SQLite data is retained unless you explicitly reset it.

### Troubleshooting

| Problem | Resolution |
|---|---|
| `node:sqlite` cannot be found, or Node version is unsupported | Install Node.js 24 LTS (minimum 22.13), reopen the terminal, and check `node --version`. |
| `npm` or `git` is not recognized | Install the corresponding tool, reopen the terminal and verify its version. Git is optional if you use the ZIP. |
| PowerShell blocks `npm.ps1` | Use Command Prompt or replace `npm` with `npm.cmd` in the commands. |
| TypeScript/compiler or module not found | Run `npm ci --include=dev --ignore-scripts` from the folder containing `package.json`, then retry `npm start`. |
| `EADDRINUSE` / port 4000 already in use | Stop the previous API instance, or set a different `PORT` in `.env` and use that port in the URLs. |
| Browser cannot reach the API | Keep the backend terminal running and check the health URL; try `127.0.0.1` instead of `localhost`. |
| SQLite experimental warning on some Node versions | This is expected on Node 22.13; the server can still run. Node.js 24 is recommended. |
| Database is locked (`SQLITE_BUSY`) | Stop other running instances and avoid resetting a database while its API server is running. |
| API returns 401 | Log in with a valid account and use the access token for protected requests. |
| Need fresh demo data | Stop the server and follow the reset instructions below. Reset deletes local assessment data. |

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
