/** An error whose message can be shown to the user, with the HTTP status to send. */
export class PublicError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}
