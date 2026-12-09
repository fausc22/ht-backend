/** Injectable clock for session expiry tests without sleeping. */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();
