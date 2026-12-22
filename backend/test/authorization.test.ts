import assert from "node:assert/strict";
import test from "node:test";
import { hasAdministratorGroup } from "../src/authorization";

test("recognizes Cognito administrator groups in array claims", () => {
  assert.equal(hasAdministratorGroup({ "cognito:groups": ["Administrators"] }), true);
  assert.equal(
    hasAdministratorGroup({ "cognito:groups": ["Members", "Administrators"] }),
    true,
  );
});

test("recognizes comma-separated groups and rejects non-admin claims", () => {
  assert.equal(hasAdministratorGroup({ "cognito:groups": "Members, Administrators" }), true);
  assert.equal(hasAdministratorGroup({ "cognito:groups": ["Members"] }), false);
  assert.equal(hasAdministratorGroup({ "cognito:groups": ["NotAdministrators"] }), false);
  assert.equal(hasAdministratorGroup(undefined), false);
});
