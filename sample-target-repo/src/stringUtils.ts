// Seeded issue 3: duplicated string literal. The literal
// "application/json" appears three times instead of being a named
// constant - a classic "define a constant instead of duplicating this
// literal" code smell.

export function buildJsonHeaders(): Record<string, string> {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

export function isJsonResponse(contentType: string): boolean {
  return contentType === "application/json";
}

export function describeContentType(contentType: string): string {
  if (contentType === "application/json") {
    return "JSON payload";
  }
  return "unknown payload";
}
