declare module 'virtual:curriculum' {
  const levels: import('./curriculum/parse.ts').Level[];
  export default levels;
}
declare module 'virtual:packs' {
  /** `<pack>/<id>` of every challenge file and every lesson file. */
  const found: { challenges: string[]; lessons: string[] };
  export default found;
}
