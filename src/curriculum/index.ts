import levels from 'virtual:curriculum';
import type { Lesson, Level, Section } from './parse.ts';

export type { Lesson, Level, Section };
export { levels };

export interface Place extends Lesson { level: Level; section: Section; index: number }

/** Every lesson in suggested order. */
export const lessons: Place[] = levels.flatMap((level) => level.sections.flatMap((section) => section.lessons.map((l) => ({ ...l, level, section, index: 0 }))));
lessons.forEach((l, i) => (l.index = i));

export const lessonById = new Map(lessons.map((l) => [l.id, l]));
export const lessonsOf = (level: Level): Lesson[] => level.sections.flatMap((s) => s.lessons);
