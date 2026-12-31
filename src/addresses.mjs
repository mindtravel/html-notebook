// What an address on a page names: a file beside it, one elsewhere on this computer, or something in the web; and that file as a part of the page itself.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { quietly } from './base.mjs';
import { attribute, decode, parse, retagged } from './html.mjs';

/** The decoded path when [address] names a file beside the page. */
export function relativePath(address) {
  const path = address.trim().split('#')[0].split('?')[0];
  if (!path || /^[\/\\]|^[a-z][a-z0-9+.-]*:/i.test(path)) return null;
  return quietly(() => decodeURIComponent(path), path).replace(/^\.\//, '');
}
/** [path] as an existing file really inside [directory], links on the disk followed. */
export function fileIn(directory, path) {
  const parts = path.replaceAll('\\', '/').split('/').filter((it) => it && it !== '.');
  if (/^\/|^\\|^[a-z]:/i.test(path) || !parts.length || parts.some((it) => it === '..' || /[<>:"|?*\u0000-\u001f]/.test(it))) return null;
  const file = join(directory, ...parts);
  return quietly(() => statSync(file).isFile() && realpathSync(file).startsWith(realpathSync(directory) + sep) ? file : null, null);
}
/** Each picture, sound, video, link, style and script of [page], with the attribute that names its file. */
export const references = (page) => page.all.filter((it) => ['img', 'audio', 'video', 'source', 'a', 'script', 'link'].includes(it.name)).map((it) => {
  const link = it.name === 'a';
  const named = link || it.name === 'link' ? 'href' : 'src';
  return { it, link, named, address: it.attributes[named] ?? '' };
});
/** [source] with another address where [next] has one for what names a file, or with what it has in the place of the whole tag. */
export function rewrite(source, next) {
  const all = new Map(references(parse(source)).map((one) => [one.it, one]));
  return retagged(source, all.keys(), (it) => { const one = all.get(it), other = next(one); return other === null || other.startsWith('<') ? other : attribute(it.tag, one.named, other); });
}

export const DRIVE = /^[a-z]:[\\/]/i;
/** The path [address] names on this computer, seen from [directory]; null for the web, and for another computer: that one is not even asked, for Windows would tell it who the person is. */
export function onThisComputer(directory, address) {
  return quietly(() => {
    const url = new URL(address.trim().replace(DRIVE, 'file:///$&').replace(/%(?![0-9a-f]{2})/gi, '%25'), pathToFileURL(directory) + '/');
    // Written on Windows and read elsewhere, as in WSL, it says nothing.
    if (url.protocol !== 'file:' || !/^(wsl\$|wsl\.localhost)?$/i.test(url.host) || process.platform !== 'win32' && DRIVE.test(url.pathname.slice(1))) return null;
    return fileURLToPath(url);
  }, null);
}
/** Whether [address] is a path of its own on this computer, not one seen from the page. */
export const isLocal = (address) => /^(file:|[a-z]:[\\/])/i.test(address.trim());
/** The place that [address] names on the page at [place]: its path from the root, or a whole one on another drive; null for the web. */
export const named = (root, place, address) => { const path = onThisComputer(dirname(join(root, place)), address); return path && (relative(root, path).split(sep).join('/') || '.'); };
/** The way from the page at [place] to what is at [to], written as [address] was. */
export function addressOf(root, place, to, address) {
  const file = resolve(root, to), way = relative(dirname(join(root, place)), file), [, slash, rest = ''] = /^[^?#]*?([\\/]?)([?#].*)?$/s.exec(address.trim());
  const path = isLocal(address) || isAbsolute(way) ? 'file://' + file.replace(DRIVE, '/$&') : way || '.';
  return path.split(sep).join('/').replaceAll('%', '%25').replaceAll(' ', '%20').replaceAll('#', '%23').replaceAll('?', '%3F') + (slash && '/') + rest;
}
/** Whether a [place], a path from the root, is not in the notebook. */
export const outside = (place) => /^(\.\.(\/|$)|\/|[a-z]:)/i.test(place);
/** The path [place] as a part of an address. */
export const encoded = (place) => place.split('/').map(encodeURIComponent).join('/');

const TYPES = { html: 'text/html;charset=utf-8', js: 'text/javascript;charset=utf-8', mjs: 'text/javascript;charset=utf-8', css: 'text/css;charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
export const typeOf = (file) => TYPES[extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream';
/** The file [address] names, seen from [directory], as an address that holds all of it; null where there is none. */
export function packed(directory, address) {
  const name = relativePath(address), file = name && fileIn(directory, name);
  return file ? `data:${typeOf(file)};base64,` + readFileSync(file).toString('base64') : null;
}
/** [text], of a page or a style in [directory], with the pictures that stand behind something in it, and those a video shows before it plays. */
export const withPictures = (directory, text) => text.replace(/(\burl\(\s*(?:["']|&quot;)?|\sposter\s*=\s*["']?)([^"'()<>&]+)/gi, (all, start, address) => { const it = packed(directory, decode(address)); return it ? start + it : all; });
