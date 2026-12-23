# Inventory Lite — React + Node.js + MongoDB (Monolithic)

A single deployable application: React frontend and Express API run in one Node.js project. MongoDB stores all data. This project is based on the uploaded Inventory Lite SoaML document (customer dashboard, items, stock ledger, low-stock alerts, reports, team roles and subscription overview).

## Requirements
- Node.js 18+
- MongoDB Community Server running locally, or a MongoDB connection URI
- npm

## Run locally
1. Extract the ZIP and open this folder in VS Code.
2. Open a terminal and run `npm install`.
3. Copy `.env.example` to `.env` and set `MONGO_URI` and a strong `JWT_SECRET`.
4. Start MongoDB.
5. Run `npm run dev`.
6. Open `http://localhost:5173`.

## Production build
Run `npm run build`, then `npm start`. Express serves the React build and `/api` from the same server. Set `NODE_ENV=production`, `PORT`, `MONGO_URI`, and `JWT_SECRET`.

## Included features
- Workspace registration and sign-in (JWT + bcrypt password hashing)
- Tenant-scoped item catalog with unique SKU per workspace
- Stock IN, OUT, RETURN and ADJUSTMENT movements
- Prevents negative stock; idempotency key on stock requests
- Low-stock alert creation and recovery
- Dashboard summary and CSV export
- Owner-managed team invitations with Manager, Staff and Viewer roles
- Subscription overview and SuperAdmin tenant suspend/reactivate API
- Basic audit record for platform tenant status changes

## Important notes / limitations
- This is a monolithic educational starter, not a production-hardened SaaS.
- Tenant isolation is enforced in API queries by tenant ID. The source SoaML document describes PostgreSQL Row-Level Security; MongoDB does not provide PostgreSQL RLS. For production, add MongoDB-level access controls and comprehensive authorization tests.
- Stock quantity is updated atomically at the item document level, but movement + item update are not a multi-document transaction in this starter. MongoDB multi-document transactions require a replica set; configure one and wrap both writes in a transaction before production use.
- Email delivery/outbox worker, payment provider/webhooks, password reset, invitation email, advanced CSV import, and public API/webhooks are not implemented. Payment provider is marked TBD and CSV import/public API are later-phase items in the source document.
- The SuperAdmin role is not self-assignable through public registration. Create an authorized SuperAdmin manually in the database for testing/admin operations.
- Default temporary password for an invited team member is `Welcome123` if no password is entered. Change it after first sign-in; production should use one-time invitation links.
- Add validation, rate limiting, secure cookie/session strategy, tests, and HTTPS before deployment.
Student: Abdul Islam - Roll No: 30
Technologies: React, Node.js, MongoDB
SCM Lab Assignment 1
SCM Lab Assignment 1
