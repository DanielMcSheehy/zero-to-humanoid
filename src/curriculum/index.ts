import curriculum from 'virtual:curriculum';
import type { Extra, Lesson, Level, Section } from './parse.ts';

export type { Extra, Lesson, Level, Section };
export const { levels, extras } = curriculum;

export interface Place extends Lesson { level: Level; section: Section; index: number }

/** Every lesson in suggested order. */
export const lessons: Place[] = levels.flatMap((level) => level.sections.flatMap((section) => section.lessons.map((l) => ({ ...l, level, section, index: 0 }))));
lessons.forEach((l, i) => (l.index = i));

export const lessonById = new Map(lessons.map((l) => [l.id, l]));
/** Lessons beside the levels. They are not challenges: `lessons` and `lessonById` leave them out. */
export const extraById = new Map(extras.flatMap((extra) => extra.lessons.map((l) => [l.id, { ...l, extra }])));
export const lessonsOf = (level: Level): Lesson[] => level.sections.flatMap((s) => s.lessons);
