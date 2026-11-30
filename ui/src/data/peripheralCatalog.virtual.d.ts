/**
 * `virtual:peripheral-catalog`: the peripheral catalog's entries keyed by relative path, made by
 * `vite.peripheralCatalog/` when Vite builds the module (one read of each part folder on the Node side).
 */
declare module 'virtual:peripheral-catalog' {
  export const peripheralCatalog: Record<string, import('./peripheralCatalog').PeripheralCatalogEntry>;
}
