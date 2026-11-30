declare module 'cdt2d' {
  function cdt2d(
    points: [number, number][],
    edges?: [number, number][],
    opts?: { delaunay?: boolean }
  ): [number, number, number][]
  export = cdt2d
}
