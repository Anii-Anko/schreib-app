// Gemeinsame Editor-Erweiterungen (Editor und Export nutzen dieselben).
import StarterKit from '@tiptap/starter-kit';

export const baseExtensions = () => [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false, code: false, codeBlock: false }),
];
