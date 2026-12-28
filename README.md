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


# Sewing Made Simple — Serverless AWS Architecture

Production serverless web application deployed automatically with **GitHub Actions (OIDC)**, **AWS SAM**, and **CloudFormation** across `dev` and `prod` environments.

## Architecture
- **Frontend & Media:** Amazon S3 (private, OAC) + Amazon CloudFront (HTTPS)
- **Backend API:** API Gateway HTTP API + AWS Lambda (Node.js 22, ARM64)
- **Database:** Amazon DynamoDB (single-table design)
- **Auth:** Amazon Cognito User Pools
- **CI/CD:** GitHub Actions using keyless OIDC federation (zero long-lived AWS keys)

## Why Serverless? (Cost Comparison)
- **Traditional EC2 + ALB (2× t3.micro, EBS, IPv4):** ~$41+/month idle
- **This Serverless Stack:** ~$0/month on CloudFront Free tier / Always Free allowances[cite: 2]

## Key Challenges & Debugging
- **OIDC `sub` Claim Mismatch:** Diagnosed `AssumeRoleWithWebIdentity` failures via CloudTrail logs and discovered GitHub was sending numeric IDs (`repo:Gsafsten@167247841/sewingmadesimple.com@1091149835:...`) with case-sensitive owner casing. Updated IAM Trust Policies to match.
- **Cross-Architecture Build Hang:** Removed `--use-container` from `sam build` after Docker QEMU emulation hung building `arm64` Lambda bundles on `x86_64` GitHub runners.
- **Multi-Environment Cognito Domains:** Added per-environment `--parameter-overrides` for globally unique `CognitoDomainPrefix` values in `pipeline.yaml`.

## Deployment reliability decisions
- **Keep one API route contract:** The frontend and Lambda handler use `GET /api/sessions`; the SAM templates now expose that same path. The earlier template path `/api/camps` did not match either caller, so API Gateway could not route the frontend's session request correctly.
- **Treat CloudFormation outputs as deployment interfaces:** The publisher now reads `FrontendUrl` and `FrontendBucketName`, matching the template outputs. It previously expected `SiteUrl` and `SiteBucketName`; that mismatch made publishing stop before upload.
- **Inject Cognito configuration at build time:** Vite embeds `VITE_COGNITO_DOMAIN` and `VITE_COGNITO_CLIENT_ID` in the built frontend. The production workflow reads both from CloudFormation and fails clearly if an output is missing; without these values, staff sign-in is disabled in the deployed site.
- **Validate code and infrastructure before deployment:** Branch-push CI runs backend tests, builds the frontend, and validates/builds the SAM application. On `main`, the pipeline deploys to the persistent development stack, then runs a deployed API test before allowing the production job to proceed.
- **Use an isolated integration stack:** Each main-branch run creates a uniquely named `sewingmadesimple-integration-*` stack and Cognito domain from the same packaged SAM template. Its DynamoDB table has a matching explicit name. Only stacks with the `sewingmadesimple-integration-` prefix delete their table and frontend bucket; persistent dev/prod stacks retain storage.
- **Exercise the deployed registration transaction:** The integration smoke test lists sessions, submits a registration, verifies duplicate and full-capacity submissions are rejected, and confirms unauthenticated admin access is denied. It cleans up fixture records and the workflow attempts to delete the temporary stack even after test failure. This tests the real deployed API/Lambda/DynamoDB path, not just input validation.
- **Keep IAM permissions bounded and fail closed:** The GitHub testing pipeline role needs `dynamodb:PutItem` and `dynamodb:DeleteItem` only on `arn:aws:dynamodb:<region>:<account-id>:table/sewingmadesimple-integration-*`. The Lambda execution role handles registration transactions; the CloudFormation execution role separately needs permissions to create and delete the temporary stack's resources, and the pipeline role must be allowed to pass it. These external AWS IAM policies must be confirmed; they are not provisioned by this repository. A permission or cleanup failure fails the integration job and blocks production promotion rather than silently skipping the check.
- **Separate automated API tests from website acceptance:** The disposable stack does not publish or browser-test the frontend and does not prove a successful Cognito sign-in. Manual registration testing against the persistent development website remains necessary to verify the browser form and full user flow without placing automated test registrations in shared data.
- **Record validation honestly:** Backend tests (8/8), frontend build, SAM lint/build, and the integration workflow's Bash blocks have passed locally. The deployed integration workflow has not yet been run against AWS, so no successful AWS end-to-end result is claimed.


Re-architected from monolithic SSR to event-driven serverless: Migrated a Node.js/EJS app to S3 + CloudFront (frontend/media), API Gateway HTTP API + Lambda (backend), DynamoDB (NoSQL), and Cognito (auth), dropping projected idle hosting costs from ~$41+/month (EC2 + ALB) to ~$0/month within AWS Always Free tiers.

Implemented Infrastructure as Code (IaC) & multi-environment CI/CD: Automated dev and prod stack deployments using AWS SAM, CloudFormation, and GitHub Actions with parameterized overrides (CognitoDomainPrefix) so environments remain isolated and reproducible.

Enforced keyless security & least-privilege IAM: Replaced static AWS access keys with GitHub OIDC federation (AssumeRoleWithWebIdentity) for temporary deployment credentials, and scoped an inline IAM policy strictly to the production S3 bucket and CloudFront distribution ID for automated frontend syncs and cache invalidations.

Optimized frontend delivery & media performance: Automated Vite production builds (dist/) to eliminate MIME-type/source-exposure issues and bulk-converted unoptimized PNG/JPG assets (~19 MB repo footprint) to WebP to shrink transfer sizes and speed up CloudFront edge delivery.

Built-in FinOps & observability guardrails: Configured a $1–$5 monthly AWS Budget alert to catch unexpected spend early and documented real-world debugging (diagnosing GitHub's numeric @userId/@repoId OIDC sub claims via CloudTrail and resolving least-privilege s3:ListBucket errors).