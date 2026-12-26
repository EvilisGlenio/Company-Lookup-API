// Subconjunto do logger que o núcleo usa. O logger da requisição (Pino) já o atende.
export interface LookupLogger {
  info(fields: object, event: string): void;
  warn(fields: object, event: string): void;
}

export const silentLogger: LookupLogger = {
  info: () => {},
  warn: () => {},
};
