import { allEntries } from '../src/packs/registry.ts';
import { prove } from './proof.ts';

prove(allEntries().filter((_, i) => i % 4 === 3));
