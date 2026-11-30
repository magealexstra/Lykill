// lykillBoard.side.ts
// The board's halves as the board file names them. A leaf module, so the schema and its sibling record files
// all read it without reading each other.

export type LykillSide = "left" | "right" | "center";
