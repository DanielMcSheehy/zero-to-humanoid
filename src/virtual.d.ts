declare module 'virtual:curriculum' {
  const curriculum: import('./curriculum/parse.ts').Curriculum;
  export default curriculum;
}
declare module 'virtual:packs' {
  /** `<pack>/<id>` of every challenge file and every lesson file. */
  const found: { challenges: string[]; lessons: string[] };
  export default found;
}
