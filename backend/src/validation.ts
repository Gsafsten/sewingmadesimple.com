export interface RegistrationInput {
  sessionId: string;
  childFirstName: string;
  childLastName: string;
  birthDate: string;
  parentFirstName: string;
  parentLastName: string;
  email: string;
  phone: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  notes?: string;
  guardianConfirmed: true;
}

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

function requiredString(
  input: Record<string, unknown>,
  key: string,
  label: string,
  maxLength: number,
): string {
  const value = input[key];
  if (typeof value !== "string") {
    throw new InputError(`${label} is required.`);
  }
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new InputError(`${label} is required and must be at most ${maxLength} characters.`);
  }
  return normalized;
}

export function parseRegistrationInput(input: unknown): RegistrationInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new InputError("Registration details are required.");
  }

  const values = input as Record<string, unknown>;
  const sessionId = requiredString(values, "sessionId", "Session", 80);
  const childFirstName = requiredString(values, "childFirstName", "Participant first name", 50);
  const childLastName = requiredString(values, "childLastName", "Participant last name", 50);
  const birthDate = requiredString(values, "birthDate", "Date of birth", 10);
  const parentFirstName = requiredString(values, "parentFirstName", "Parent first name", 50);
  const parentLastName = requiredString(values, "parentLastName", "Parent last name", 50);
  const email = requiredString(values, "email", "Email", 254).toLowerCase();
  const phone = requiredString(values, "phone", "Phone", 20);
  const streetAddress = requiredString(values, "streetAddress", "Street address", 100);
  const city = requiredString(values, "city", "City", 50);
  const state = requiredString(values, "state", "State", 2).toUpperCase();
  const zipCode = requiredString(values, "zipCode", "ZIP code", 10);
  if (values.guardianConfirmed !== "true" && values.guardianConfirmed !== true) {
    throw new InputError("A parent or legal guardian must confirm the registration.");
  }
  const notes =
    values.notes === undefined || values.notes === null
      ? ""
      : typeof values.notes === "string"
        ? values.notes.trim()
        : null;

  if (notes === null || notes.length > 500) {
    throw new InputError("Notes must be 500 characters or fewer.");
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(sessionId)) {
    throw new InputError("The selected session is invalid.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new InputError("Enter a valid email address.");
  }
  const phoneDigits = phone.replace(/\D/g, "");
  if (
    !/^[\d+().\-\s]{10,20}$/.test(phone) ||
    phoneDigits.length < 10 ||
    phoneDigits.length > 15
  ) {
    throw new InputError("Enter a valid phone number.");
  }
  if (!/^[a-zA-Z]{2}$/.test(state)) {
    throw new InputError("Enter a two-letter state code.");
  }
  if (!/^\d{5}(?:-\d{4})?$/.test(zipCode)) {
    throw new InputError("Enter a valid ZIP code.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    throw new InputError("Enter a valid date of birth.");
  }
  const birth = new Date(`${birthDate}T00:00:00.000Z`);
  if (Number.isNaN(birth.valueOf()) || birth.toISOString().slice(0, 10) !== birthDate) {
    throw new InputError("Enter a valid date of birth.");
  }
  if (birth > new Date()) {
    throw new InputError("Date of birth cannot be in the future.");
  }

  return {
    sessionId,
    childFirstName,
    childLastName,
    birthDate,
    parentFirstName,
    parentLastName,
    email,
    phone,
    streetAddress,
    city,
    state,
    zipCode,
    notes,
    guardianConfirmed: true,
  };
}

export function parseAdminFilters(parameters: Record<string, string | undefined>) {
  const status = parameters.status;
  const sessionId = parameters.sessionId?.trim();
  const email = parameters.email?.trim().toLowerCase();

  if (status && !["pending", "approved", "rejected"].includes(status)) {
    throw new InputError("Status must be pending, approved, or rejected.");
  }
  if (sessionId && !/^[a-zA-Z0-9_-]{1,80}$/.test(sessionId)) {
    throw new InputError("Session ID is invalid.");
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new InputError("Enter a valid email address.");
  }
  if (!sessionId && !email && !status) {
    throw new InputError("Filter by status, session ID, or exact parent email.");
  }

  return { status, sessionId, email };
}

export function parseStatus(value: unknown): "pending" | "approved" | "rejected" {
  if (value !== "pending" && value !== "approved" && value !== "rejected") {
    throw new InputError("Status must be pending, approved, or rejected.");
  }
  return value;
}
