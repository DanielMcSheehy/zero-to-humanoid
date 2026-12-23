export interface Lesson { id: string; name: string; lesson: string }
export interface Section { pack: string; title: string; lessons: Lesson[] }
export interface Level { n: number; name: string; tagline: string; sections: Section[] }

const plain = (s: string) => s.replace(/\\(.)/g, '$1').trim();

/** Parses docs/CURRICULUM.md. Throws on any line that looks like a challenge but does not match the format. */
export function parseCurriculum(markdown: string): Level[] {
  const levels: Level[] = [];
  const packOf = (heading: string) => /\(pack (\w+),/.exec(heading)?.[1].toLowerCase();
  const withoutNote = (heading: string) => plain(heading.replace(/\s*\([^)]*\)\s*$/, ''));

  for (const line of markdown.split(/\r?\n/)) {
    const level = levels.at(-1);
    let m: RegExpExecArray | null;
    if ((m = /^## Level (\d+): (.+)$/.exec(line))) {
      const title = withoutNote(m[2]);
      const comma = title.indexOf(',');
      const [name, tagline] = comma < 0 ? [title, ''] : [title.slice(0, comma), title.slice(comma + 1).trim()];
      const pack = packOf(m[2]);
      levels.push({ n: Number(m[1]), name, tagline, sections: pack ? [{ pack, title: '', lessons: [] }] : [] });
    } else if ((m = /^### (.+)$/.exec(line))) {
      const pack = packOf(m[1]);
      if (!level || !pack) throw new Error(`Curriculum section without level or pack: ${line}`);
      level.sections.push({ pack, title: withoutNote(m[1]).replace(/^\w+ /, ''), lessons: [] });
    } else if (line.startsWith('- ')) {
      m = /^- `([a-z0-9-]+)`: \*\*(.+?)\*\*(?!\*): (.+)$/.exec(line);
      const section = level?.sections.at(-1);
      if (!m || !section) throw new Error(`Curriculum line not understood: ${line}`);
      section.lessons.push({ id: m[1], name: plain(m[2]), lesson: plain(m[3]) });
    }
  }
  return levels;
}
