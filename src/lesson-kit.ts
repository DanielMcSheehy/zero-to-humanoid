/** Everything a lesson needs: `import { defineLesson, ease, robot } from '@lesson'`. See docs/LESSONS.md. */
export { defineExtra, defineLesson } from './lesson/lesson.ts';
export type { Drag, Lesson, Numbers, Scene, Step } from './lesson/lesson.ts';
export type { P, Paint, Pen, Side } from './lesson/pen.ts';
export * from './lesson/parts.ts';
export * from './lesson/time.ts';
export { heat } from './viz/palette.ts';
export { bench } from './core/mjcf.ts';
