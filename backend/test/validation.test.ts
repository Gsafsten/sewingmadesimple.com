import assert from "node:assert/strict";
import test from "node:test";
import { InputError, parseAdminFilters, parseRegistrationInput, parseStatus } from "../src/validation";

const validRegistration = {
  sessionId: "summer-2027",
  childFirstName: "Avery",
  childLastName: "Sewist",
  birthDate: "2015-05-10",
  parentFirstName: "Taylor",
  parentLastName: "Sewist",
  email: "PARENT@example.com",
  phone: "555-555-5555",
  streetAddress: "1 Main Street",
  city: "Annapolis",
  state: "md",
  zipCode: "21401",
  notes: "  Allergies discussed by phone.  ",
  guardianConfirmed: "true",
};

test("normalizes registration fields and accepts a valid registration", () => {
  const parsed = parseRegistrationInput(validRegistration);
  assert.equal(parsed.email, "parent@example.com");
  assert.equal(parsed.state, "MD");
  assert.equal(parsed.notes, "Allergies discussed by phone.");
});

test("rejects malformed, future, and impossible birth dates", () => {
  for (const birthDate of ["tomorrow", "2020-02-30", "2999-01-01"]) {
    assert.throws(
      () => parseRegistrationInput({ ...validRegistration, birthDate }),
      InputError,
    );
  }
});

test("requires a supported targeted admin query", () => {
  assert.throws(() => parseAdminFilters({}), InputError);
  assert.deepEqual(parseAdminFilters({ status: "pending" }), {
    status: "pending",
    sessionId: undefined,
    email: undefined,
  });
  assert.throws(() => parseAdminFilters({ status: "all" }), InputError);
});

test("accepts only known registration statuses", () => {
  assert.equal(parseStatus("approved"), "approved");
  assert.throws(() => parseStatus("deleted"), InputError);
});

test("rejects phone numbers without a valid number of digits", () => {
  for (const phone of ["---------1", "1234567890123456", "abc5555555555"]) {
    assert.throws(() => parseRegistrationInput({ ...validRegistration, phone }), InputError);
  }
});

test("requires parent or guardian confirmation", () => {
  assert.throws(
    () => parseRegistrationInput({ ...validRegistration, guardianConfirmed: "false" }),
    InputError,
  );
});
