// Puts each script and the shared kit together into one file that can be pasted into the Script Library.
//   node build.js            writes submit/<script>.js for every script in src/ and checks it against the rules
// A line "// @include <file>" is replaced by that file (path relative to src/). Nothing is shortened or minified.
const fs = require('fs'), path = require('path'), vm = require('vm');
const here = (...p) => path.join(__dirname, ...p);
const SCRIPTS = ['mintPull.js', 'deliveryPlanner.js'];

const logo = /const LOGO = '(data:image\/webp;base64,[^']+)'/.exec(fs.readFileSync(here('templates', 'index.html'), 'utf8'))[1];

function put(file, seen) {
    if (seen.includes(file)) throw new Error('included twice: ' + file);
    seen.push(file);
    return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/^([ \t]*)\/\/ @include (\S+)[ \t]*$/gm, (line, indent, name) =>
        put(path.join(path.dirname(file), name), seen).trimEnd().split('\n').map((l) => (l ? indent + l : l)).join('\n'));
}
// What the rules forbid, looked for in the code without its comments
const FORBIDDEN = [
    [/https?:\/\/|["'(]\/\/[a-z]/i, 'an outside address'], [/getScript|importScripts|\bimport\s*\(|createElement\(\s*['"]script/, 'loading other code'],
    [/\beval\s*\(|new Function|\batob\s*\(/, 'hidden or generated code'], [/document\.cookie/, 'cookies'], [/\bsetInterval\b/, 'something that repeats by itself'],
    [/screen=place|screen=am_farm|am_farm|mode=exchange|premium_exchange|train_noble|target_attack|target_support/i, 'troops, the Loot Assistant or the Premium Exchange'],
    [/new Audio|Notification|\.play\(/, 'an alarm'], [/@include|\/\*LOGO\*\//, 'an unfinished build'],
];
const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

let bad = 0;
fs.mkdirSync(here('submit'), { recursive: true });
for (const name of SCRIPTS) {
    if (!fs.existsSync(here('src', name))) { console.log(name + ': not written yet'); continue; }
    const code = put(here('src', name), []).replace('/*LOGO*/', () => logo).trimEnd() + '\n';
    new vm.Script(code, { filename: name });                     // stops here if the code cannot be read
    const plain = withoutComments(code), found = FORBIDDEN.filter(([re]) => re.test(plain)).map(([re, what]) => what + ' (' + re.exec(plain)[0] + ')');
    for (const need of ['Script Name:', 'Version:', 'Last Updated:', 'Author: higamy', 'CHANGE LOG']) if (!code.slice(0, 2500).includes(need)) found.push('no "' + need + '" in the header');
    // every class in the window starts with hg-, or a style of the game or of another script can change how it looks
    const classes = [...plain.matchAll(/class="([^"'<>]*)/g)].flatMap((m) => m[1].split(/\s+/)).filter((c) => c && !c.startsWith('hg-'));
    if (classes.length) found.push('a class without hg- (' + [...new Set(classes)].join(', ') + ')');
    const header = /Version: (\S+)/.exec(code)[1], shown = /version: '([^']+)'/.exec(code)[1];
    if (header !== shown) found.push('version ' + header + ' in the header but ' + shown + ' in the window');
    fs.writeFileSync(here('submit', name), code);
    console.log(name + ': ' + code.split('\n').length + ' lines, ' + Math.round(code.length / 1024) + ' KB, ' + (found.length ? 'NOT ALLOWED: ' + found.join('; ') : 'rules check passed'));
    bad += found.length;
}
process.exit(bad ? 1 : 0);
