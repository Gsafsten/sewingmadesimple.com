# Sewing Made Simple for Kids

This repository is moving from the original EJS/Express site to a TypeScript
serverless application on AWS. The legacy site is retained while features are
rewritten and verified; it is not replaced until the new version is complete.

The target architecture is a static interactive frontend on S3/CloudFront, an
API Gateway HTTP API with TypeScript Lambda functions, DynamoDB on-demand storage,
and Cognito for administrator sign-in. See [`backend/README.md`](backend/README.md)
for the current API and data model. AWS deployment instructions will be added
with the first deployable release.
