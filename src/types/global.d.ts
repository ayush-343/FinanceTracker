// whisper.rn ships TypeScript sources that use React Native's `global`; this tsconfig doesn't load Node types.
declare var global: typeof globalThis & Record<string, any>;
