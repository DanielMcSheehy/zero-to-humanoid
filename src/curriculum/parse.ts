export interface Lesson { id: string; name: string; lesson: string }
export interface Section { pack: string; title: string; lessons: Lesson[] }
export interface Level { n: number; name: string; tagline: string; why: string; sections: Section[] }
/** Lessons beside the levels, without a game of their own: they count for nothing and no progress waits for them. */
export interface Extra { pack: string; name: string; tagline: string; why: string; lessons: Lesson[] }
export interface Curriculum { levels: Level[]; extras: Extra[] }

const plain = (s: string) => s.replace(/\\(.)/g, '$1').trim();

/** Parses docs/CURRICULUM.md. Throws on any line that looks like a challenge but does not match the format. */
export function parseCurriculum(markdown: string): Curriculum {
  const levels: Level[] = [], extras: Extra[] = [];
  const packOf = (heading: string) => /\(pack (\w+)[,)]/.exec(heading)?.[1].toLowerCase();
  const withoutNote = (heading: string) => plain(heading.replace(/\s*\([^)]*\)\s*$/, ''));

  const split = (heading: string) => {
    const title = withoutNote(heading), comma = title.indexOf(',');
    return comma < 0 ? { name: title, tagline: '' } : { name: title.slice(0, comma), tagline: title.slice(comma + 1).trim() };
  };

  for (const line of markdown.split(/\r?\n/)) {
    const level = levels.at(-1), extra = extras.at(-1); // the extras come after the levels
    let m: RegExpExecArray | null;
    if ((m = /^## Level (\d+): (.+)$/.exec(line))) {
      const pack = packOf(m[2]);
      levels.push({ n: Number(m[1]), ...split(m[2]), why: '', sections: pack ? [{ pack, title: '', lessons: [] }] : [] });
    } else if ((m = /^## Extra: (.+)$/.exec(line))) {
      const pack = packOf(m[1]);
      if (!pack) throw new Error(`Extra lessons without a pack: ${line}`);
      extras.push({ pack, ...split(m[1]), why: '', lessons: [] });
    } else if ((m = /^> (.+)$/.exec(line))) {
      const about = extra ?? level;
      if (!about || about.why) throw new Error(`A reason belongs once under the heading of a level: ${line}`);
      about.why = plain(m[1]);
    } else if ((m = /^### (.+)$/.exec(line))) {
      const pack = packOf(m[1]);
      if (!level || !pack) throw new Error(`Curriculum section without level or pack: ${line}`);
      level.sections.push({ pack, title: withoutNote(m[1]).replace(/^\w+ /, ''), lessons: [] });
    } else if (line.startsWith('- ')) {
      m = /^- `([a-z0-9-]+)`: \*\*(.+?)\*\*(?!\*): (.+)$/.exec(line);
      const section = extra ?? level?.sections.at(-1);
      if (!m || !section) throw new Error(`Curriculum line not understood: ${line}`);
      section.lessons.push({ id: m[1], name: plain(m[2]), lesson: plain(m[3]) });
    }
  }
  return { levels, extras };
}
