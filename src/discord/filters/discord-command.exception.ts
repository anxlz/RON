/**
 * Thrown by guards and command handlers when a request must be refused with
 * a user-facing embed error instead of executing. Caught centrally by the
 * interaction listener / DiscordExceptionFilter, which turns it into a
 * branded error embed reply.
 */
export class DiscordCommandException extends Error {
  constructor(
    public readonly title: string,
    message: string,
  ) {
    super(message);
    this.name = 'DiscordCommandException';
  }
}
