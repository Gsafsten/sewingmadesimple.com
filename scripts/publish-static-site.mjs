import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [stackName, region] = process.argv.slice(2);
if (
  !stackName ||
  !/^[A-Za-z0-9-]{1,128}$/.test(stackName) ||
  !/^[a-z]{2}(?:-[a-z]+){1,2}-\d$/.test(region ?? "")
) {
  console.error("Usage: node scripts/publish-static-site.mjs <stack-name> <aws-region>");
  process.exit(2);
}

function runAws(args) {
  return execFileSync("aws", args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

const stack = JSON.parse(
  runAws([
    "cloudformation",
    "describe-stacks",
    "--stack-name",
    stackName,
    "--region",
    region,
    "--query",
    "Stacks[0].{Outputs:Outputs,Parameters:Parameters}",
    "--output",
    "json",
  ]),
);
const outputs = Object.fromEntries(
  stack.Outputs.map((entry) => [entry.OutputKey, entry.OutputValue]),
);
const parameters = Object.fromEntries(
  stack.Parameters.map((entry) => [entry.ParameterKey, entry.ParameterValue]),
);
const frontendUrl = outputs.FrontendUrl?.replace(/\/$/, "");
const frontendBucket = outputs.FrontendBucketName;
const distributionId = outputs.CloudFrontDistributionId;
const cognitoDomain = outputs.CognitoDomain;
const cognitoClientId = outputs.CognitoClientId;

if (!frontendUrl || !frontendBucket || !distributionId || !cognitoDomain || !cognitoClientId) {
  throw new Error("The stack is missing outputs required to publish the website.");
}
if (parameters.SiteBaseUrl !== frontendUrl) {
  throw new Error(
    `Update the stack parameter SiteBaseUrl to ${frontendUrl} before publishing so Cognito callbacks and CORS match the site.`,
  );
}

execFileSync("npm", ["run", "build", "--prefix", "frontend"], {
  cwd: repositoryRoot,
  stdio: "inherit",
  env: {
    ...process.env,
    VITE_COGNITO_DOMAIN: cognitoDomain,
    VITE_COGNITO_CLIENT_ID: cognitoClientId,
  },
});

runAws([
  "s3",
  "sync",
  resolve(repositoryRoot, "frontend/dist"),
  `s3://${frontendBucket}`,
  "--region",
  region,
  "--cache-control",
  "public,max-age=86400",
]);
runAws([
  "s3",
  "cp",
  resolve(repositoryRoot, "frontend/dist/index.html"),
  `s3://${frontendBucket}/index.html`,
  "--region",
  region,
  "--content-type",
  "text/html",
  "--cache-control",
  "public,max-age=60,must-revalidate",
]);
runAws([
  "cloudfront",
  "create-invalidation",
  "--distribution-id",
  distributionId,
  "--paths",
  "/",
  "/index.html",
]);
console.log(`Published ${frontendUrl}`);
