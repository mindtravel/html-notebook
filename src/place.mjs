// Where the folder of all pages is. The person may choose it when this is installed, and a note in their home says it from then on, to the installer and to the plugin of DSH.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, join } from 'node:path';

const says = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
/** Where [path] really is, links followed, in the letters of the disk. */
const real = (path) => { try { return realpathSync.native(path); } catch { return path; } };
/** The note in the person's [home]. */
export const noteIn = (home) => join(home, '.packup');
/** Whether [folder] is one of pages: the program is in it, or was once, here or on the computer it was brought from. */
export const hasPages = (folder) => ['.program', '.nav.js'].some((it) => existsSync(join(folder, it))) || says(join(folder, '.gitignore')).includes('/.program/');
/** Where it is in the person's [home], or is to be. What was there as HTML Notebook, as this was called until 0.7.0, stays where it is. */
export function place(home = homedir()) {
  const old = join(home, 'html-notebook');
  return says(noteIn(home)).trim() || (hasPages(old) ? old : join(home, 'packup'));
}
/** [folder] by the name it has on the disk: a link may have another, and Windows takes small letters for capital ones, but in the address of a page it has to be the same letter for letter. */
export const onDisk = (folder) => basename(real(folder)) === basename(folder) ? folder : real(folder);
export const same = (one, other) => real(one) === real(other);
/** Whether [root] is the one of the person, whatever the surroundings call their home: one to try something out is not. */
export const atHome = (root) => same(root, place(userInfo().homedir));
