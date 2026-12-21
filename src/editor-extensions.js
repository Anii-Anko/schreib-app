// Gemeinsame Editor-Erweiterungen (Editor und Export nutzen dieselben).
import StarterKit from '@tiptap/starter-kit';
import { TextAlign } from '@tiptap/extension-text-align';
import { SeparatorAndPageBreak } from './extensions/page-break.js';

export const baseExtensions = () => [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false, code: false, codeBlock: false, horizontalRule: false }),
  SeparatorAndPageBreak,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
];
