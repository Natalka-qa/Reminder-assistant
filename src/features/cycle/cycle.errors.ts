/** Something the user can fix or should know; the message is for them. */
export class CycleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CycleError";
  }
}
