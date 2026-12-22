# Sewing Made Simple for Kids

The site is being rebuilt as an interactive TypeScript frontend and a TypeScript
API on AWS SAM. The target architecture uses S3 and CloudFront for the frontend,
API Gateway and Lambda for the API, DynamoDB for data, and Cognito for
administrator sign-in. The old Express/EJS application has been removed.

**This is an incomplete rewrite, not a production-ready replacement.** It
currently supports public camp-session listing and registration plus basic
administrator registration review. Session administration, projects and gallery,
notifications, migration, legal/privacy review, and end-to-end AWS testing remain.
See [`backend/README.md`](backend/README.md) for the API, data model, and current
limitations.

## Local development

Requires Node.js 22.12+ or 20.19+.

```sh
git clone https://github.com/Gsafsten/sewingmadesimple.com.git
cd sewingmadesimple.com
cd frontend
npm ci
npm run dev
```

The frontend dev server supports UI work. API-backed features need a running
backend at `http://127.0.0.1:3000`; local API/DynamoDB emulation is not configured.
To run backend tests and production builds:

```sh
cd ../backend
npm ci
npm test
cd ../frontend
npm run build
```

Deployment and publishing details are in [`backend/README.md`](backend/README.md)
and [`infra/template.yaml`](infra/template.yaml). Deploy only to a development
AWS stack until the missing features and launch-readiness work are complete.

## Project history

In December 2026, the project direction changed from the original Express/EJS
application to a lower-cost AWS serverless rewrite using SAM, a TypeScript
frontend and API, S3/CloudFront, API Gateway, Lambda, DynamoDB, and Cognito.
The rewrite was merged into `main`. The obsolete Express/EJS app, its root
dependencies, Bluehost/SQLite setup files, and legacy documentation were then
removed; the images were kept for the site and planned gallery.

The current slice supports public session listing and registration and basic
administrator registration review. Backend tests, frontend build, and SAM
template lint passed during the cleanup. The site has not been deployed or
verified end-to-end on AWS and is not ready for public launch. Recommended next
steps are to develop and test locally, then deploy to a separate AWS development
stack to validate AWS-specific behavior before considering production.
