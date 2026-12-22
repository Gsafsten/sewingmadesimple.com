import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";

const [name, startDate, endDate, startTime, endTime, capacityText, description = ""] =
  process.argv.slice(2);
const tableName = process.env.TABLE_NAME;

function usage() {
  console.error(
    'Usage: npm run create-session -- "Name" YYYY-MM-DD YYYY-MM-DD HH:MM HH:MM capacity ["Description"]',
  );
  process.exit(2);
}

function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function isTime(value) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value ?? "");
}

const capacity = Number(capacityText);
if (
  !tableName ||
  !name?.trim() ||
  name.length > 120 ||
  !isDate(startDate) ||
  !isDate(endDate) ||
  startDate > endDate ||
  !isTime(startTime) ||
  !isTime(endTime) ||
  !Number.isInteger(capacity) ||
  capacity < 1 ||
  capacity > 100 ||
  description.length > 1000
) {
  usage();
}

const id = randomUUID();
const item = {
  PK: `SESSION#${id}`,
  SK: "METADATA",
  entityType: "SESSION",
  id,
  name: name.trim(),
  description: description.trim(),
  startDate,
  endDate,
  startTime,
  endTime,
  maxCapacity: capacity,
  enrolledCount: 0,
  GSI1PK: "ENTITY#SESSION",
  GSI1SK: `${startDate}#${id}`,
};

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
await dynamo.send(
  new PutCommand({
    TableName: tableName,
    Item: item,
    ConditionExpression: "attribute_not_exists(PK)",
  }),
);
console.log(`Created session ${id}: ${item.name}`);
