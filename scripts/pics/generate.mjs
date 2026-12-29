/**
 * 從 Google Noto Emoji 挑出能幫助聯想的圖，存成 public/pics/<名稱>.webp，
 * 名稱、表情符號和關鍵字寫進 src/data/pics.ts。
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';

/** 單字卡上顯示 72 像素，高解析度螢幕要兩倍。 */
const SIZE = 144;
const OUT = new URL('../../public/pics/', import.meta.url);
const json = (path) => JSON.parse(readFileSync(createRequire(import.meta.url).resolve(path), 'utf8'));
const slug = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** 宗教、情色、暴力、只差性別或方向的圖不收，免得配到不相干的字。 */
const SKIP = /^(wo)?man-|^(wo)?men-|^(boy|girl|man|woman)$|o-clock|-thirty|facing-right|middle-finger|bikini|briefs|kiss|love-hotel|cigarette|no-smoking|coffin|funeral|headstone|pistol|dagger|bomb$|swords|pile-of-poo|nazar|hamsa|moai|kaaba|synagogue|mosque|hindu|shinto|prayer|santa|claus|angel|horns|goblin|ogre|troll|japanese-symbol|person-(beard|red|curly|white|bald)|person-with-(veil|skullcap)|turban|tuxedo|breast|pregnant|-cat$|-monkey$|heart-(suit|decoration|exclamation|on)|(orange|yellow|green|blue|purple|brown|black|grey|white|pink)-heart|-(suit|moon-face)$|keycap|hand-with|backhand|love-you|call-me|nail-polish|exclamation|tokyo|bunny|couple|mermaid|merman|merperson|vampire|zombie|genie|elf|fairy|mage|biting-lip|mouth$|person-getting|family/;
/** 符號類大多看不出意思，只留這些。 */
const SYMBOLS = new Set('warning children-crossing prohibited no-littering radioactive biohazard clockwise-vertical-arrows atom-symbol peace-symbol antenna-bars wireless recycling-symbol currency-exchange medical-symbol check-mark potable-water infinity copyright information litter-in-bin-sign'.split(' '));

const noto = json('@iconify-json/noto/icons.json');
const byCode = json('@iconify-json/noto/chars.json');
const words = (tags, name) => [...new Set(tags.flatMap((tag) => tag.toLowerCase().split(/[^a-z]+/)))].filter((tag) => tag.length > 2 && !name.split('-').includes(tag)).join(',');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const pics = [];
for (const { label, emoji, hexcode, tags = [], group } of json('emojibase-data/en/data.json')) {
  const name = slug(label);
  const code = hexcode.toLowerCase();
  const icon = noto.icons[byCode[code] ?? byCode[code.replace(/-fe0f/g, '')] ?? name];
  if (!icon || SKIP.test(name) || group === 2 || group === 9 || group === undefined || (group === 8 && !SYMBOLS.has(name))) continue;
  const [w, h] = [icon.width ?? noto.width ?? 128, icon.height ?? noto.height ?? 128];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SIZE}" height="${SIZE}" viewBox="${icon.left ?? 0} ${icon.top ?? 0} ${w} ${h}">${icon.body}</svg>`;
  pics.push({ name, line: `${name}|${emoji}|${words(tags, name)}`, svg });
}
await Promise.all(pics.map(({ name, svg }) => sharp(Buffer.from(svg)).webp({ quality: 82, alphaQuality: 90, effort: 4 }).toFile(new URL(`${name}.webp`, OUT).pathname)));

writeFileSync(
  new URL('../../src/data/pics.ts', import.meta.url),
  `// 由 scripts/pics/generate.mjs 產生，不要手動改。每行：名稱|表情符號|關鍵字
export const PICS = \`
${pics.map(({ line }) => line).join('\n')}
\`;
`,
);
console.log(`${pics.length} 張`);
