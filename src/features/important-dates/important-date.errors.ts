export class ImportantDateNotFoundError extends Error {
  constructor() {
    super("That date is no longer on your list.");
    this.name = "ImportantDateNotFoundError";
  }
}

export class InvalidImportantDateError extends Error {
  constructor(
    message: string,
    /** The form field it's about, or "". */
    readonly field: string,
  ) {
    super(message);
    this.name = "InvalidImportantDateError";
  }
}
