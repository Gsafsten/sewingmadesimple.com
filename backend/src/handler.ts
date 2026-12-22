import { createHash, randomUUID } from "node:crypto";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { hasAdministratorGroup } from "./authorization";
import { InputError, parseAdminFilters, parseRegistrationInput, parseStatus } from "./validation";

const tableName = process.env.TABLE_NAME;
if (!tableName) throw new Error("TABLE_NAME must be set.");

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});
const maxPageSize = 50;

type JsonRecord = Record<string, unknown>;

function response(statusCode: number, payload: JsonRecord): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
    },
    body: JSON.stringify(payload),
  };
}

function badRequest(message: string, statusCode = 400): APIGatewayProxyResultV2 {
  return response(statusCode, { message });
}

function isAdmin(event: APIGatewayProxyEventV2): boolean {
  const authorizer = (
    event.requestContext as APIGatewayProxyEventV2["requestContext"] & {
      authorizer?: { jwt?: { claims?: Record<string, unknown> } };
    }
  ).authorizer;
  return hasAdministratorGroup(authorizer?.jwt?.claims);
}

function decodeCursor(cursor: string | undefined): Record<string, unknown> | undefined {
  if (!cursor) return undefined;
  if (cursor.length > 4096) throw new InputError("Page cursor is invalid.");
  try {
    const decoded: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) {
      throw new Error("Invalid cursor");
    }
    return decoded as Record<string, unknown>;
  } catch {
    throw new InputError("Page cursor is invalid.");
  }
}

function encodeCursor(key: Record<string, unknown> | undefined): string | undefined {
  return key ? Buffer.from(JSON.stringify(key)).toString("base64url") : undefined;
}

function emailIndex(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

function childIndex(firstName: string, lastName: string, birthDate: string): string {
  const canonical = [firstName, lastName, birthDate]
    .map((part) => part.trim().toLowerCase())
    .join("#");
  return createHash("sha256").update(canonical).digest("hex");
}

async function listSessions(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const cursor = decodeCursor(event.queryStringParameters?.cursor);
  const limitValue = Number(event.queryStringParameters?.limit ?? 25);
  if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > maxPageSize) {
    return badRequest(`Limit must be between 1 and ${maxPageSize}.`);
  }

  const result = await dynamo.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: "ByEntityAndDate",
      KeyConditionExpression: "GSI1PK = :entity AND GSI1SK >= :today",
      ExpressionAttributeValues: {
        ":entity": "ENTITY#SESSION",
        ":today": `${new Date().toISOString().slice(0, 10)}#`,
      },
      Limit: limitValue,
      ExclusiveStartKey: cursor,
      ScanIndexForward: true,
    }),
  );

  const sessions = (result.Items ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description ?? "",
    startDate: item.startDate,
    endDate: item.endDate,
    startTime: item.startTime,
    endTime: item.endTime,
    maxCapacity: item.maxCapacity,
    enrolledCount: item.enrolledCount ?? 0,
  }));
  return response(200, {
    sessions,
    nextCursor: encodeCursor(result.LastEvaluatedKey),
  });
}

async function createRegistration(
  event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyResultV2> {
  let body: unknown;
  try {
    body = event.body ? JSON.parse(event.body) : undefined;
  } catch {
    return badRequest("Request body must be valid JSON.");
  }
  const input = parseRegistrationInput(body);
  const sessionKey = { PK: `SESSION#${input.sessionId}`, SK: "METADATA" };
  const sessionResult = await dynamo.send(
    new GetCommand({ TableName: tableName, Key: sessionKey, ConsistentRead: true }),
  );
  const session = sessionResult.Item;
  if (!session) return badRequest("That session is no longer available.", 404);

  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const duplicateKey = `DUPLICATE#${input.sessionId}#${childIndex(
    input.childFirstName,
    input.childLastName,
    input.birthDate,
  )}`;

  try {
    await dynamo.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tableName,
              Item: {
                PK: `REG#${id}`,
                SK: "METADATA",
                entityType: "REGISTRATION",
                id,
                sessionId: input.sessionId,
                sessionName: session.name,
                childFirstName: input.childFirstName,
                childLastName: input.childLastName,
                birthDate: input.birthDate,
                parentFirstName: input.parentFirstName,
                parentLastName: input.parentLastName,
                email: input.email,
                emailHash: emailIndex(input.email),
                phone: input.phone,
                streetAddress: input.streetAddress,
                city: input.city,
                state: input.state,
                zipCode: input.zipCode,
                notes: input.notes,
                guardianConfirmedAt: createdAt,
                status: "pending",
                createdAt,
                GSI1PK: `SESSION#${input.sessionId}`,
                GSI1SK: `${createdAt}#${id}`,
                GSI2PK: "STATUS#pending",
                GSI2SK: `${createdAt}#${id}`,
                GSI3PK: `EMAIL#${emailIndex(input.email)}`,
                GSI3SK: `${createdAt}#${id}`,
              },
              ConditionExpression: "attribute_not_exists(PK)",
            },
          },
          {
            Put: {
              TableName: tableName,
              Item: {
                PK: duplicateKey,
                SK: "REGISTRATION",
                registrationId: id,
              },
              ConditionExpression: "attribute_not_exists(PK)",
            },
          },
          {
            Update: {
              TableName: tableName,
              Key: sessionKey,
              UpdateExpression: "SET enrolledCount = enrolledCount + :one",
              ConditionExpression:
                "attribute_exists(PK) AND enrolledCount < maxCapacity",
              ExpressionAttributeValues: { ":one": 1 },
            },
          },
        ],
      }),
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TransactionCanceledException") {
      return badRequest(
        "This participant may already be registered, or the selected session has reached capacity.",
        409,
      );
    }
    throw error;
  }

  return response(201, { registrationId: id, status: "pending" });
}

async function listRegistrations(
  event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyResultV2> {
  if (!isAdmin(event)) return badRequest("Administrator access is required.", 403);
  const parameters = event.queryStringParameters ?? {};
  const filters = parseAdminFilters(parameters);
  const limit = Number(parameters.limit ?? 25);
  if (!Number.isInteger(limit) || limit < 1 || limit > maxPageSize) {
    return badRequest(`Limit must be between 1 and ${maxPageSize}.`);
  }

  const cursor = decodeCursor(parameters.cursor);
  const values: Record<string, unknown> = {};
  let indexName: string;
  let partition: string;
  if (filters.sessionId) {
    indexName = "ByEntityAndDate";
    partition = `SESSION#${filters.sessionId}`;
  } else if (filters.email) {
    indexName = "ByEmail";
    partition = `EMAIL#${emailIndex(filters.email)}`;
  } else if (filters.status) {
    indexName = "ByStatus";
    partition = `STATUS#${filters.status}`;
  } else {
    return badRequest("Use a session ID, exact parent email, or status to filter registrations.");
  }

  let filterExpression: string | undefined;
  if (filters.status && indexName !== "ByStatus") {
    filterExpression = "#status = :status";
    values[":status"] = filters.status;
  }

  const result = await dynamo.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: indexName,
      KeyConditionExpression: "#partition = :partition",
      ExpressionAttributeNames: {
        "#partition":
          indexName === "ByEntityAndDate"
            ? "GSI1PK"
            : indexName === "ByStatus"
              ? "GSI2PK"
              : "GSI3PK",
        ...(filterExpression ? { "#status": "status" } : {}),
      },
      ExpressionAttributeValues: {
        ...values,
        ":partition": partition,
      },
      ...(filterExpression ? { FilterExpression: filterExpression } : {}),
      Limit: limit,
      ExclusiveStartKey: cursor,
      ScanIndexForward: false,
    }),
  );

  const registrations = (result.Items ?? []).map((item) => ({
    id: item.id,
    childFirstName: item.childFirstName,
    childLastName: item.childLastName,
    birthDate: item.birthDate,
    parentFirstName: item.parentFirstName,
    parentLastName: item.parentLastName,
    email: item.email,
    phone: item.phone,
    sessionId: item.sessionId,
    sessionName: item.sessionName,
    status: item.status,
    createdAt: item.createdAt,
  }));
  return response(200, {
    registrations,
    nextCursor: encodeCursor(result.LastEvaluatedKey),
  });
}

async function updateRegistration(
  event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyResultV2> {
  if (!isAdmin(event)) return badRequest("Administrator access is required.", 403);
  const registrationId = event.pathParameters?.id;
  if (!registrationId || !/^[0-9a-f-]{36}$/i.test(registrationId)) {
    return badRequest("Registration ID is invalid.");
  }
  let body: unknown;
  try {
    body = event.body ? JSON.parse(event.body) : undefined;
  } catch {
    return badRequest("Request body must be valid JSON.");
  }
  const status = parseStatus((body as Record<string, unknown> | undefined)?.status);
  const key = { PK: `REG#${registrationId}`, SK: "METADATA" };
  const currentResult = await dynamo.send(
    new GetCommand({ TableName: tableName, Key: key, ConsistentRead: true }),
  );
  const current = currentResult.Item;
  if (!current) return badRequest("Registration was not found.", 404);
  if (current.status === status) return response(200, { id: registrationId, status });

  const update = {
    Update: {
      TableName: tableName,
      Key: key,
      UpdateExpression: "SET #status = :newStatus, GSI2PK = :statusKey",
      ConditionExpression: "#status = :oldStatus",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: {
        ":newStatus": status,
        ":statusKey": `STATUS#${status}`,
        ":oldStatus": current.status,
      },
    },
  };

  const transactionItems: NonNullable<TransactWriteCommandInput["TransactItems"]> = [update];
  if (current.sessionId && current.status !== "rejected" && status === "rejected") {
    transactionItems.push({
      Update: {
        TableName: tableName,
        Key: { PK: `SESSION#${current.sessionId}`, SK: "METADATA" },
        UpdateExpression: "SET enrolledCount = enrolledCount - :one",
        ConditionExpression: "enrolledCount > :zero",
        ExpressionAttributeValues: { ":one": 1, ":zero": 0 },
      },
    });
    transactionItems.push({
      Delete: {
        TableName: tableName,
        Key: {
          PK: `DUPLICATE#${current.sessionId}#${childIndex(
            String(current.childFirstName),
            String(current.childLastName),
            String(current.birthDate),
          )}`,
          SK: "REGISTRATION",
        },
      },
    });
  } else if (current.sessionId && current.status === "rejected" && status !== "rejected") {
    transactionItems.push({
      Update: {
        TableName: tableName,
        Key: { PK: `SESSION#${current.sessionId}`, SK: "METADATA" },
        UpdateExpression: "SET enrolledCount = enrolledCount + :one",
        ConditionExpression: "attribute_exists(PK) AND enrolledCount < maxCapacity",
        ExpressionAttributeValues: { ":one": 1 },
      },
    });
    transactionItems.push({
      Put: {
        TableName: tableName,
        Item: {
          PK: `DUPLICATE#${current.sessionId}#${childIndex(
            String(current.childFirstName),
            String(current.childLastName),
            String(current.birthDate),
          )}`,
          SK: "REGISTRATION",
          registrationId,
        },
        ConditionExpression: "attribute_not_exists(PK)",
      },
    });
  }

  try {
    await dynamo.send(
      new TransactWriteCommand({
        TransactItems: transactionItems,
      }),
    );
  } catch (error) {
    if (error instanceof Error && error.name === "TransactionCanceledException") {
      return badRequest("Registration status changed concurrently; reload and try again.", 409);
    }
    throw error;
  }

  return response(200, { id: registrationId, status });
}

export async function handler(
  event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyResultV2> {
  try {
    const method = event.requestContext.http.method;
    const path = event.rawPath;

    if (method === "GET" && path === "/api/sessions") return await listSessions(event);
    if (method === "POST" && path === "/api/registrations") {
      return await createRegistration(event);
    }
    if (method === "GET" && path === "/api/admin/registrations") {
      return await listRegistrations(event);
    }
    if (method === "PATCH" && /^\/api\/admin\/registrations\/[^/]+$/.test(path)) {
      return await updateRegistration(event);
    }
    return badRequest("Route not found.", 404);
  } catch (error) {
    if (error instanceof InputError) return badRequest(error.message);
    console.error("Unhandled API error", error);
    return badRequest("An unexpected error occurred.", 500);
  }
}
