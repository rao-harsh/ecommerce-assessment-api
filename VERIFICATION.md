# Verification

The repository was tested locally using Node.js 24.24.0 and npm 11.21.3 with disposable SQLite databases.

| Check | Result |
|---|---|
| Clean install with npm ci | Passed |
| TypeScript compilation | Passed |
| Automated HTTP integration tests (npm test) | 9 passed, 0 failed |
| Local startup (npm start) | Passed |
| Health endpoint and public product listing | Passed |
| Postman collection run with Newman against localhost:4000 | 28 requests, 72 assertions, 0 failures |
| Catalog stock and price changes reflected in live API | Passed |
| Reset script | Passed: 200 products, 2 demo customers, 0 orders |
| SQLite data persisted after closing and reopening the file | Passed |

The Postman flow directly exercised registration, login, token rotation, product discovery, address creation, wishlist, cart, coupon, checkout, order placement and retry, inventory, order history, cancellation and logout. It verified both successful responses and expected error cases.

The tests use temporary databases and do not change your local assessment database. See README.md for setup, manual testing and maintenance. This has not been tested individually on Windows or macOS; Node's built-in SQLite avoids platform-specific database installation and native npm addon compilation.
