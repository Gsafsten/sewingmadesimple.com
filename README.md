# Sewing Made Simple — Serverless AWS Architecture

A ground-up cloud modernization designed to replace my mother's 20+ year-old small-business website with a fast, secure, and virtually zero-cost serverless application on AWS. Automated across `dev`, disposable integration-test, and `prod` environments via **GitHub Actions (OIDC)**, **AWS SAM**, and **CloudFormation**.

**Project Status:** The **cloud architecture, Infrastructure as Code (IaC), CI/CD pipeline, and API smoke testing are live and verified** (running on Node.js 24). The frontend UI/UX and remaining site features still need more work—not all pages and interactive flows are finished or verified yet—making this an architecture-first build.

---

## Architecture Overview

```text
User (HTTPS)
   │
   ▼
Amazon CloudFront (OAC, TLS, Security Headers)
   ├── /*       ──▶ Amazon S3 (Private bucket: Vite SPA + WebP media)
   └── /api/*   ──▶ API Gateway HTTP API (JWT Authorizer via Cognito)
                       └──▶ AWS Lambda (Node.js 24, ARM64, esbuild)
                               └──▶ Amazon DynamoDB (Single-table design, GSIs).