// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file, sinh danh sách từ HSK 3.0 cấp 1 (đề cương 2026)

// Regenerates backend/src/Infrastructure/Persistence/ReferenceData/hsk3-2026-1.json.
// Run from the repo root: node scripts/build-hsk-word-list.mjs
// Sources, licenses and the reasons behind READINGS are in ATTRIBUTION.md next to the output file.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const SOURCE_COMMIT = '7ac65bf1a6387d35f1ade478906172a19311c7f9';
const SOURCE_URL = `https://raw.githubusercontent.com/drkameleon/complete-hsk-vocabulary/${SOURCE_COMMIT}/complete.json`;
const SOURCE_LEVEL = 'newest-1';
const OUTPUT = new URL('../backend/src/Infrastructure/Persistence/ReferenceData/hsk3-2026-1.json', import.meta.url);

/**
 * Which form to learn when an entry still has several: [traditional, source pinyin, corrected pinyin?].
 * An ambiguous entry that is missing here stops the script.
 */
export const READINGS = {
  吧: ['吧', 'ba'],
  边: ['邊', 'biān'],
  便宜: ['便宜', 'pián yi'],
  车: ['車', 'chē'],
  的: ['的', 'de'],
  东西: ['東西', 'dōng xi'],
  都: ['都', 'dōu'],
  读: ['讀', 'dú'],
  多少: ['多少', 'duō shao'],
  分: ['分', 'fēn'],
  给: ['給', 'gěi'],
  还: ['還', 'hái'],
  好: ['好', 'hǎo'],
  好吃: ['好吃', 'hǎo chī'],
  号: ['號', 'hào'],
  喝: ['喝', 'hē'],
  和: ['和', 'hé'],
  后: ['後', 'hòu'],
  回: ['回', 'huí'],
  会: ['會', 'huì'],
  几: ['幾', 'jǐ'],
  见: ['見', 'jiàn'],
  看: ['看', 'kàn'],
  了: ['了', 'le'],
  里: ['裡', 'lǐ'],
  吗: ['嗎', 'ma'],
  哪: ['哪', 'nǎ'],
  哪里: ['哪裡', 'nǎ lǐ'],
  那: ['那', 'nà'],
  那里: ['那裡', 'nà li', 'nà lǐ'],
  呢: ['呢', 'ne'],
  你: ['你', 'nǐ'],
  年: ['年', 'nián'],
  少: ['少', 'shǎo'],
  说: ['說', 'shuō'],
  岁: ['歲', 'suì'],
  玩: ['玩', 'wán'],
  喂: ['喂', 'wèi'],
  听: ['聽', 'tīng'],
  要: ['要', 'yào'],
  雨: ['雨', 'yǔ'],
  只: ['隻', 'zhī'],
};

// CC-CEDICT capitalizes the pinyin of surnames and other proper names.
const isProperName = (form) => /^\p{Lu}/u.test(form.transcriptions.pinyin.normalize('NFC'));
const isVariant = (form) => /^((old|archaic|unofficial) )?variant of/i.test(form.meanings[0] ?? '');
// Only points to another word, e.g. 個 gě "used in 自个儿".
const isCrossReference = (form) => form.meanings.every((meaning) => /^(used in|see) /i.test(meaning));

/** Applies `drop` unless it would leave nothing, e.g. 中国 only has a capitalized form. */
function dropUnlessEmpty(forms, drop) {
  const kept = forms.filter((form) => !drop(form));
  return kept.length > 0 ? kept : forms;
}

function pickForm(entry, readings) {
  const pick = readings[entry.simplified];
  if (pick) {
    const [traditional, pinyin, corrected] = pick;
    const form = entry.forms.find((f) => f.traditional === traditional && f.transcriptions.pinyin === pinyin);
    if (!form) throw new Error(`${entry.simplified}: no form ${traditional} ${pinyin} in the source`);
    return { form, reading: corrected ?? pinyin };
  }

  const forms = [isProperName, isVariant, isCrossReference].reduce(dropUnlessEmpty, entry.forms);
  if (forms.length !== 1) {
    const options = forms.map((f) => `${f.traditional} ${f.transcriptions.pinyin}`).join(', ');
    throw new Error(`${entry.simplified}: ambiguous (${options}), add it to READINGS`);
  }
  return { form: forms[0], reading: forms[0].transcriptions.pinyin };
}

/** Source entry -> reference data word. textAlt is null when both scripts write the word the same way. */
export function toWord(entry, readings = READINGS) {
  const { form, reading } = pickForm(entry, readings);
  return {
    text: entry.simplified,
    textAlt: form.traditional === entry.simplified ? null : form.traditional,
    reading,
    extra: {
      meaningsEn: form.meanings,
      partsOfSpeech: entry.pos,
      classifiers: form.classifiers,
      levels: entry.level,
      frequency: entry.frequency,
    },
  };
}

/** Words of one source level, most frequent first. */
export function buildWords(entries, level = SOURCE_LEVEL) {
  return entries
    .filter((entry) => entry.level.includes(level))
    .sort((a, b) => a.frequency - b.frequency || (a.simplified < b.simplified ? -1 : 1))
    .map((entry) => toWord(entry));
}

async function main() {
  const response = await fetch(SOURCE_URL);
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
  const words = buildWords(await response.json());

  const list = {
    code: 'hsk3-2026-1',
    languageCode: 'zh',
    name: 'HSK 3.0 cấp 1',
    description: 'Từ vựng cấp 1 theo đề cương HSK 2026.',
    orderIndex: 1,
  };
  // One word per line keeps diffs readable.
  const header = JSON.stringify(list, null, 2).slice(0, -2);
  const lines = words.map((word) => `    ${JSON.stringify(word)}`).join(',\n');
  await writeFile(OUTPUT, `${header},\n  "words": [\n${lines}\n  ]\n}\n`);
  console.log(`Wrote ${words.length} words to ${fileURLToPath(OUTPUT)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
