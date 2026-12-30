# AWS serverless rewrite: API and data model

This is an incomplete rewrite and is not yet a production-ready replacement. It
deploys without EC2 or a load balancer: HTTP API + Lambda, one pay-per-request
DynamoDB table, a private S3 origin behind CloudFront, and Cognito-hosted
administrator sign-in.

## Current API slice

- `GET /api/sessions`: public list of upcoming sessions.
- `POST /api/registrations`: public registration. The write transaction reserves
  capacity and prevents duplicate registrations for the same participant/session.
- `GET /api/admin/registrations`: administrator-only query by status, session ID,
  or exact parent email; free-text table scans are deliberately unsupported.
- `PATCH /api/admin/registrations/{id}`: administrator-only status change.

The API Gateway JWT authorizer verifies Cognito tokens. The Lambda also checks the
`Administrators` Cognito group before returning or changing registration data.
Create staff accounts through Cognito and add only trusted staff to that group.

## DynamoDB access patterns

This is a single-table design. Session records have `PK=SESSION#<id>` and
`SK=METADATA`; `ByEntityAndDate` lists sessions in date order. Registration items
have a registration partition key and these GSI keys:

- `BySession`: `GSI1PK=SESSION#<id>`, ordered by creation time.
- `ByStatus`: `GSI2PK=STATUS#pending|approved|rejected`.
- `ByEmail`: `GSI3PK=EMAIL#<sha256(normalized email)>`, exact email lookup.

Duplicate guards are separate items keyed by session ID and a hash of the
normalized participant name and birth date. Registration writes are transactional
with the session capacity counter. DynamoDB and S3 encrypt stored data at rest;
the application must still enforce least-privilege access and an appropriate
retention policy for family and children's personal information.

## Local development and deployment

Install dependencies independently:

```sh
cd backend && npm ci && npm test
cd ../frontend && npm ci && npm run build
```

To sign in to the deployed administrator dashboard while running the local
frontend, create `frontend/.env.local` with the deployed stack's `CognitoDomain`
and `CognitoClientId` outputs, plus its `FrontendUrl` as the API proxy target:

```dotenv
VITE_COGNITO_DOMAIN=your-domain.auth.us-east-1.amazoncognito.com
VITE_COGNITO_CLIENT_ID=your-app-client-id
VITE_API_PROXY_TARGET=https://your-cloudfront-domain
```

Run the frontend at `http://localhost:5173` or `http://127.0.0.1:5173`.
Both local origins are allowed for Cognito callbacks and API CORS. The Vite
proxy forwards local `/api` requests to the deployed site when
`VITE_API_PROXY_TARGET` is set; without it, the proxy targets the local API at
`http://127.0.0.1:3000`.

The active deployment template is `../sam-app/template.yaml`. It provisions only
serverless resources; it does not create EC2 instances or a load balancer.
Before the first release, finish the rest of the site features, approve current
waiver/privacy language, and exercise deployment and backup recovery in a
non-production AWS account. The current registration collects guardian
confirmation, not a liability waiver.

The production pipeline configures `SiteBaseUrl` from the stack's CloudFront
output, which is required for Cognito callbacks and API CORS. To publish
manually, configure `SiteBaseUrl` to match the CloudFront site origin, then run
`node scripts/publish-static-site.mjs <stack-name> <aws-region>`. The script
builds with the Cognito browser settings from CloudFormation outputs, syncs to
the private site bucket, and invalidates the SPA entry point.

Create sessions during setup using:

```sh
npm run create-session -- "Summer Camp" 2027-07-12 2027-07-16 09:00 12:00 8 "Beginner sewing"
```

The administrator account must be created in Cognito and manually added to the
`Administrators` group. A custom domain, SES notifications, additional session,
project and gallery administration, local DynamoDB integration tests, and data
migration tooling are not implemented yet. Do not launch this initial rewrite
as the live website.
