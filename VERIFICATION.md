# Backend verification

Last verified: 26 December 2026.

The published backend source files were checksum-verified against GitHub and copied into a fresh working directory with no installed dependencies, `.env` file, or SQLite database. Verification used actual HTTP requests against the running API and disposable local SQLite databases.

## Results

| Check | Result |
|---|---|
| Clean install using the documented `npm ci --include=dev --ignore-scripts` command | Passed |
| TypeScript compilation and automated integration tests on Node.js 24.24.0 | 9 passed, 0 failed |
| TypeScript compilation and automated integration tests on Node.js 22.13.0 (minimum supported version) | 9 passed, 0 failed |
| First-time `npm start`, with no environment file or database | Passed; automatically created and seeded SQLite |
| Health, Swagger UI and assets, OpenAPI specification, products and product image | Passed |
| Full Postman purchase flow executed with Newman against the running server | 28 requests, 72 assertions, 0 failures |
| Stopping and restarting the running server, then logging in and retrieving the existing order | Passed; data retained |
| Scenario commands to change product stock and price | Passed; changes visible through the live API |
| Documented database reset and seed commands | Passed; 200 products, 2 demo customers, 0 orders after reset |
| Alternate port and database path configured using `.env.example` on Node.js 22.13.0 | Passed |

The automated tests exercise real Express routes, including authentication, refresh rotation and logout, user data isolation, address CRUD, cart and wishlist persistence, invalid quantities, coupon errors, checkout validation, order idempotency, competing orders, stock restoration and data persistence across database restarts.

The Postman flow directly exercises the complete purchase lifecycle, including registration, login, token refresh, product discovery, address creation, wishlist, cart, coupons, checkout, order placement and safe retry, inventory, order history, cancellation and logout.

The tests use temporary databases and do not change your local assessment database. See README.md for the tested setup process and troubleshooting instructions.

## Environment and scope

- Linux, Node.js 24.24.0, npm 11.21.3.
- Additional compatibility tests with Node.js 22.13.0.
- Node.js 24 LTS is recommended. Node 22.13 emits an expected experimental SQLite warning.
- Windows and macOS have not been independently tested. The project uses Node's built-in SQLite and has no platform-specific npm database driver or external database service.
- This is a local assessment backend, not a production deployment. Passing these tests does not guarantee every possible input or machine configuration.
