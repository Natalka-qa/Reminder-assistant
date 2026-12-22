export class ChecklistNotFoundError extends Error {
  constructor() {
    super("List not found.");
    this.name = "ChecklistNotFoundError";
  }
}

export class InvalidChecklistError extends Error {
  constructor(
    message: string,
    /** The form field it's about, or "". */
    readonly field: string,
  ) {
    super(message);
    this.name = "InvalidChecklistError";
  }
}

export class ChecklistFullError extends Error {
  constructor(max: number) {
    super(`A list holds up to ${max} items.`);
    this.name = "ChecklistFullError";
  }
}

/** S27-02 — an invitation that can't be sent, with why. */
export class ChecklistInviteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChecklistInviteError";
  }
}

/** S27-01 — a member tried what only the list's owner may do. */
export class ChecklistOwnerOnlyError extends Error {
  constructor() {
    super("Only the list's owner can do that.");
    this.name = "ChecklistOwnerOnlyError";
  }
}
