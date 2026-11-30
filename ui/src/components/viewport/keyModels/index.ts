/**
 * keyModels/ -- the drawn key models: a key's switch, socket and keycap GLBs, their path resolvers, the
 * state colouring and the palette tokens, and the component that draws a key from them.
 *
 * The viewport imports the component from here. Code that only needs a path (the enclosure and sculpted
 * solids, the hardware gauge, the validators) imports the resolver's own file (`keyModels.socketPaths`,
 * `keyModels.keycapLoader`, `keyModels.switchLoader`), so a solid builder never loads this component and the
 * sculpted engine it reads, and takes no import cycle through it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './keyModels.switchAndKeycap';
