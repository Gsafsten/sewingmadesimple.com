export function hasAdministratorGroup(claims: Record<string, unknown> | undefined): boolean {
  const groups = claims?.["cognito:groups"];
  if (Array.isArray(groups)) {
    return groups.some((group) => group === "Administrators");
  }
  return (
    typeof groups === "string" &&
    groups
      .split(",")
      .map((group) => group.trim())
      .includes("Administrators")
  );
}
