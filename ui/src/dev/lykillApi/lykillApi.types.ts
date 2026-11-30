/**
 * lykillApi.types -- the dev channel's command shapes: a command the server queued for the app, and what a command
 * answers. The command table and every command family read them without reading each other.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A command the server queued: its id (the answer is posted under it), its name and its arguments. */
export interface QueuedCommand {
  id: number;
  name: string;
  args: string[];
}

/** What a command answers: any JSON object, posted to the server as it is (`postResult`). */
export type CommandOutcome = Record<string, unknown>;
