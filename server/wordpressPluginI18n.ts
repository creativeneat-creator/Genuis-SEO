/**
 * Deterministic GNU Gettext (.pot / .po / binary .mo) & WordPress Jed JSON builder
 * for the generated WordPress plugin `genuis-seo-connector`.
 */

import { EN_US_DICT } from './locales/en_US';
import { ES_ES_DICT } from './locales/es_ES';
import { DE_DE_DICT } from './locales/de_DE';
import { PT_BR_DICT } from './locales/pt_BR';
import { IT_IT_DICT } from './locales/it_IT';
import { NL_NL_DICT } from './locales/nl_NL';
import { AR_DICT } from './locales/ar';
import { JA_DICT } from './locales/ja';
import { ZH_CN_DICT } from './locales/zh_CN';
import { RU_RU_DICT } from './locales/ru_RU';
import { TR_TR_DICT } from './locales/tr_TR';
import { PL_PL_DICT } from './locales/pl_PL';

export const EN_US_TRANSLATIONS: Record<string, string> = EN_US_DICT;

export interface BundledLocaleEntry {
  code: string;
  team: string;
  pluralForms: string;
  dict: Record<string, string>;
}

export const BUNDLED_LOCALES: BundledLocaleEntry[] = [
  {
    code: 'en_US',
    team: 'English',
    pluralForms: 'nplurals=2; plural=(n != 1);',
    dict: EN_US_DICT,
  },
  {
    code: 'es_ES',
    team: 'Spanish',
    pluralForms: 'nplurals=2; plural=(n != 1);',
    dict: ES_ES_DICT,
  },
  {
    code: 'de_DE',
    team: 'German',
    pluralForms: 'nplurals=2; plural=(n != 1);',
    dict: DE_DE_DICT,
  },
  {
    code: 'pt_BR',
    team: 'Portuguese (Brazil)',
    pluralForms: 'nplurals=2; plural=(n != 1);',
    dict: PT_BR_DICT,
  },
  {
    code: 'it_IT',
    team: 'Italian',
    pluralForms: 'nplurals=2; plural=(n != 1);',
    dict: IT_IT_DICT,
  },
  {
    code: 'nl_NL',
    team: 'Dutch',
    pluralForms: 'nplurals=2; plural=(n != 1);',
    dict: NL_NL_DICT,
  },
  {
    code: 'ar',
    team: 'Arabic',
    pluralForms:
      'nplurals=6; plural=n==0 ? 0 : n==1 ? 1 : n==2 ? 2 : n%100>=3 && n%100<=10 ? 3 : n%100>=11 ? 4 : 5;',
    dict: AR_DICT,
  },
  {
    code: 'ja',
    team: 'Japanese',
    pluralForms: 'nplurals=1; plural=0;',
    dict: JA_DICT,
  },
  {
    code: 'zh_CN',
    team: 'Chinese (Simplified)',
    pluralForms: 'nplurals=1; plural=0;',
    dict: ZH_CN_DICT,
  },
  {
    code: 'ru_RU',
    team: 'Russian',
    pluralForms:
      'nplurals=3; plural=(n%10==1 && n%100!=11 ? 0 : n%10>=2 && n%10<=4 && (n%100<12 || n%100>14) ? 1 : 2);',
    dict: RU_RU_DICT,
  },
  {
    code: 'tr_TR',
    team: 'Turkish',
    pluralForms: 'nplurals=2; plural=(n != 1);',
    dict: TR_TR_DICT,
  },
  {
    code: 'pl_PL',
    team: 'Polish',
    pluralForms:
      'nplurals=3; plural=(n==1 ? 0 : n%10>=2 && n%10<=4 && (n%100<12 || n%100>14) ? 1 : 2);',
    dict: PL_PL_DICT,
  },
];

function getLocaleMeta(locale: string): { team: string; pluralForms: string } {
  const found = BUNDLED_LOCALES.find((l) => l.code === locale);
  if (found) {
    return { team: found.team, pluralForms: found.pluralForms };
  }
  return { team: locale, pluralForms: 'nplurals=2; plural=(n != 1);' };
}

function escPo(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

export function buildGettextPot(sortedMsgIds: string[]): string {
  const header = `# Copyright (C) 2026 Groupe Genuis Box
# This file is distributed under the GPLv2 or later.
msgid ""
msgstr ""
"Project-Id-Version: Genuis SEO Connector 1.0.0\\n"
"Report-Msgid-Bugs-To: https://genuis-seo.com\\n"
"POT-Creation-Date: 2026-12-29 00:00:00+0000\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=UTF-8\\n"
"Content-Transfer-Encoding: 8bit\\n"
"PO-Revision-Date: 2026-MO-DA HO:MI+ZONE\\n"
"Last-Translator: Groupe Genuis Box\\n"
"Language-Team: French\\n"
"X-Domain: genuis-seo\\n"
`;
  const entries = sortedMsgIds.map((id) => `\nmsgid "${escPo(id)}"\nmsgstr ""\n`).join('');
  return header + entries;
}

export function buildGettextPo(
  sortedMsgIds: string[],
  locale: string,
  dict: Record<string, string>
): string {
  const meta = getLocaleMeta(locale);
  const header = `# Copyright (C) 2026 Groupe Genuis Box
# This file is distributed under the GPLv2 or later.
msgid ""
msgstr ""
"Project-Id-Version: Genuis SEO Connector 1.0.0\\n"
"Report-Msgid-Bugs-To: https://genuis-seo.com\\n"
"POT-Creation-Date: 2026-12-29 00:00:00+0000\\n"
"PO-Revision-Date: 2026-12-29 00:00:00+0000\\n"
"Last-Translator: Groupe Genuis Box\\n"
"Language-Team: ${meta.team}\\n"
"Language: ${locale}\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=UTF-8\\n"
"Content-Transfer-Encoding: 8bit\\n"
"Plural-Forms: ${meta.pluralForms}\\n"
"X-Domain: genuis-seo\\n"
`;
  const entries = sortedMsgIds
    .map((id) => `\nmsgid "${escPo(id)}"\nmsgstr "${escPo(dict[id] ?? id)}"\n`)
    .join('');
  return header + entries;
}

/**
 * Compiles a spec-compliant little-endian GNU gettext binary .mo buffer.
 * WordPress loads `languages/genuis-seo-{locale}.mo` natively without external tools.
 */
export function buildGettextMo(
  sortedMsgIds: string[],
  locale: string,
  dict: Record<string, string>
): Buffer {
  const meta = getLocaleMeta(locale);
  const headerMeta =
    `Project-Id-Version: Genuis SEO Connector 1.0.0\n` +
    `Language: ${locale}\n` +
    `MIME-Version: 1.0\n` +
    `Content-Type: text/plain; charset=UTF-8\n` +
    `Content-Transfer-Encoding: 8bit\n` +
    `Plural-Forms: ${meta.pluralForms}\n`;

  const pairs: Array<[Buffer, Buffer]> = [[Buffer.alloc(0), Buffer.from(headerMeta, 'utf8')]];
  for (const id of sortedMsgIds) {
    const tr = dict[id];
    if (!tr || tr === id) continue;
    pairs.push([Buffer.from(id, 'utf8'), Buffer.from(tr, 'utf8')]);
  }
  // GNU gettext .mo binary search requires originals sorted in unsigned byte order.
  pairs.sort((a, b) => Buffer.compare(a[0], b[0]));

  const count = pairs.length;
  const headerSize = 28;
  const origTableOffset = headerSize;
  const transTableOffset = origTableOffset + count * 8;
  let dataOffset = transTableOffset + count * 8;

  const origDescriptors: Array<[number, number]> = [];
  const transDescriptors: Array<[number, number]> = [];
  const dataChunks: Buffer[] = [];

  for (const [orig] of pairs) {
    origDescriptors.push([orig.length, dataOffset]);
    dataChunks.push(orig, Buffer.from([0]));
    dataOffset += orig.length + 1;
  }
  for (const [, trans] of pairs) {
    transDescriptors.push([trans.length, dataOffset]);
    dataChunks.push(trans, Buffer.from([0]));
    dataOffset += trans.length + 1;
  }

  const out = Buffer.alloc(dataOffset);
  out.writeUInt32LE(0x950412de, 0); // magic
  out.writeUInt32LE(0, 4); // format revision
  out.writeUInt32LE(count, 8); // number of strings
  out.writeUInt32LE(origTableOffset, 12);
  out.writeUInt32LE(transTableOffset, 16);
  out.writeUInt32LE(0, 20); // hash table size (0 = unused)
  out.writeUInt32LE(0, 24); // hash table offset

  for (let i = 0; i < count; i++) {
    out.writeUInt32LE(origDescriptors[i][0], origTableOffset + i * 8);
    out.writeUInt32LE(origDescriptors[i][1], origTableOffset + i * 8 + 4);
    out.writeUInt32LE(transDescriptors[i][0], transTableOffset + i * 8);
    out.writeUInt32LE(transDescriptors[i][1], transTableOffset + i * 8 + 4);
  }
  let writePos = transTableOffset + count * 8;
  for (const chunk of dataChunks) {
    chunk.copy(out, writePos);
    writePos += chunk.length;
  }
  return out;
}

/**
 * Generates deterministic WordPress Jed JSON translation files
 * (`languages/{domain}-{locale}-{handle}.json`) for wp_set_script_translations
 * and the offline/auto-translator JS bridge.
 */
export function buildJedJson(
  sortedMsgIds: string[],
  locale: string,
  dict: Record<string, string>,
  domain = 'genuis-seo'
): string {
  const meta = getLocaleMeta(locale);
  const messages: Record<string, unknown> = {
    '': {
      domain: 'messages',
      'plural-forms': meta.pluralForms,
      lang: locale,
      'x-wp-domain': domain,
    },
  };
  for (const id of sortedMsgIds) {
    const tr = dict[id] ?? id;
    messages[id] = [tr];
  }
  return (
    JSON.stringify(
      {
        'translation-revision-date': '2026-12-29 00:00:00+0000',
        generator: 'Genuis SEO Connector',
        source: 'assets/js',
        domain: 'messages',
        locale_data: {
          messages,
        },
      },
      null,
      2
    ) + '\n'
  );
}
