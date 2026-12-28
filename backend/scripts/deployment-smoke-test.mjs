import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";

const apiUrl = process.env.API_URL?.replace(/\/$/, "");
const tableName = process.env.TABLE_NAME;
const region = process.env.AWS_REGION;

if (!apiUrl || !tableName || !region) {
  throw new Error("API_URL, TABLE_NAME, and AWS_REGION must be set.");
}

const baseUrl = new URL(apiUrl);
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
const sessionId = randomUUID();
const childFirstName = "Integration";
const childLastName = `Test${sessionId.slice(0, 8)}`;
const birthDate = "2015-05-10";
const canonicalChild = [childFirstName, childLastName, birthDate]
  .map((part) => part.trim().toLowerCase())
  .join("#");
const duplicateKey = `DUPLICATE#${sessionId}#${createHash("sha256")
  .update(canonicalChild)
  .digest("hex")}`;
const today = new Date().toISOString().slice(0, 10);
const endDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const session = {
  PK: `SESSION#${sessionId}`,
  SK: "METADATA",
  entityType: "SESSION",
  id: sessionId,
  name: `API smoke test ${sessionId.slice(0, 8)}`,
  description: "Temporary session created by the deployment smoke test.",
  startDate: today,
  endDate,
  startTime: "09:00",
  endTime: "12:00",
  maxCapacity: 1,
  enrolledCount: 0,
  GSI1PK: "ENTITY#SESSION",
  GSI1SK: `${today}#${sessionId}`,
};
const registration = {
  sessionId,
  childFirstName,
  childLastName,
  birthDate,
  parentFirstName: "Integration",
  parentLastName: "Test",
  email: `smoke-${sessionId}@example.com`,
  phone: "555-555-5555",
  streetAddress: "1 Test Street",
  city: "Annapolis",
  state: "MD",
  zipCode: "21401",
  notes: "Automated deployment smoke test.",
  guardianConfirmed: true,
};

let sessionCreated = false;
let registrationId;

async function request(path, options = {}) {
  return fetch(new URL(path, baseUrl), {
    ...options,
    signal: AbortSignal.timeout(15_000),
  });
}

async function expectStatus(response, expectedStatus, operation) {
  const body = await response.text();
  assert.equal(
    response.status,
    expectedStatus,
    `${operation} returned ${response.status}: ${body}`,
  );
  return body ? JSON.parse(body) : undefined;
}

try {
  await dynamo.send(
    new PutCommand({
      TableName: tableName,
      Item: session,
      ConditionExpression: "attribute_not_exists(PK)",
    }),
  );
  sessionCreated = true;

  const sessionsResponse = await request("/api/sessions?limit=50");
  let sessionsPayload = await expectStatus(sessionsResponse, 200, "List sessions");

  const getSessionsList = (payload) => {
    if (Array.isArray(payload?.sessions)) return payload.sessions;
    if (Array.isArray(payload)) return payload;
    throw new Error(
      `Expected sessions response to contain a "sessions" array, got: ${JSON.stringify(payload)}`,
    );
  };

  const visibilityDeadline = Date.now() + 20_000;
  while (
    !getSessionsList(sessionsPayload).some((item) => item.id === sessionId) &&
    Date.now() < visibilityDeadline
  ) {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    const retryResponse = await request("/api/sessions?limit=50");
    sessionsPayload = await expectStatus(retryResponse, 200, "List sessions");
  }
  assert.ok(
    getSessionsList(sessionsPayload).some((item) => item.id === sessionId),
    "The sessions API did not return the temporary test session within 20 seconds.",
  );

  const registrationResponse = await request("/api/registrations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(registration),
  });
  const registrationPayload = await expectStatus(
    registrationResponse,
    201,
    "Create registration",
  );
  assert.equal(registrationPayload.status, "pending");
  assert.equal(typeof registrationPayload.registrationId, "string");
  registrationId = registrationPayload.registrationId;

  const duplicateResponse = await request("/api/registrations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(registration),
  });
  await expectStatus(duplicateResponse, 409, "Reject duplicate registration");

  const fullSessionResponse = await request("/api/registrations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...registration,
      childFirstName: "Another",
      childLastName: "Participant",
    }),
  });
  await expectStatus(fullSessionResponse, 409, "Enforce session capacity");

  const adminResponse = await request("/api/admin/registrations?status=pending");
  await expectStatus(adminResponse, 401, "Reject unauthenticated admin request");

  console.log("Deployed API smoke test passed.");
} finally {
  const cleanup = [];
  if (registrationId) {
    cleanup.push(
      dynamo.send(
        new DeleteCommand({
          TableName: tableName,
          Key: { PK: `REG#${registrationId}`, SK: "METADATA" },
        }),
      ),
      dynamo.send(
        new DeleteCommand({
          TableName: tableName,
          Key: { PK: duplicateKey, SK: "REGISTRATION" },
        }),
      ),
    );
  }
  if (sessionCreated) {
    cleanup.push(
      dynamo.send(
        new DeleteCommand({
          TableName: tableName,
          Key: { PK: `SESSION#${sessionId}`, SK: "METADATA" },
        }),
      ),
    );
  }
  await Promise.all(cleanup);
}
