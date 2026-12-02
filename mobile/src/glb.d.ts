// Metro bundles .glb files as assets (see metro.config.js); importing one yields its asset ID.
declare module '*.glb' {
  const asset: number;
  export default asset;
}
