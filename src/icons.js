// Einheitliche Linien-Icons (Lucide, ISC-Lizenz), werden mitgebaut und funktionieren offline.
import {
  PanelLeft, Moon, Sun, Settings, Search, FilePlus, FolderPlus, X, Folder, FolderOpen, List, ChevronRight, ChevronDown,
  ChevronUp, FileText, Ellipsis, Bold, Italic, Underline, Strikethrough, BookmarkPlus, Heading1, Heading2, Heading3,
  TextQuote, SeparatorHorizontal, Undo2, Redo2, Replace, ZoomIn, ZoomOut, Type, PenLine, ListTree, NotebookPen,
  Download, Maximize2, Play, Pause, RotateCcw, Timer, Pencil, Copy, CopyPlus, FolderInput, Trash2, FolderTree,
  BookOpen, Wifi, WifiOff, ListOrdered, Cloud, CloudOff, RefreshCw, CloudAlert, CloudCheck, LogOut, Palette, Languages,
  MessageSquarePlus, Send, ImagePlus,
  TextAlignStart, TextAlignCenter, TextAlignEnd, TextAlignJustify, FileDown, SpellCheck,
} from 'lucide';

const ICONS = {
  'panel-left': PanelLeft, moon: Moon, sun: Sun, settings: Settings, search: Search, 'file-plus': FilePlus,
  'folder-plus': FolderPlus, x: X, folder: Folder, 'folder-open': FolderOpen, list: List, 'chevron-right': ChevronRight,
  'chevron-down': ChevronDown, 'chevron-up': ChevronUp, file: FileText, more: Ellipsis, bold: Bold, italic: Italic,
  underline: Underline, strike: Strikethrough, chapter: BookmarkPlus, h1: Heading1, h2: Heading2, h3: Heading3,
  quote: TextQuote, separator: SeparatorHorizontal, undo: Undo2, redo: Redo2, replace: Replace, 'zoom-in': ZoomIn,
  'zoom-out': ZoomOut, type: Type, pen: PenLine, outline: ListTree, notes: NotebookPen, download: Download,
  focus: Maximize2, play: Play, pause: Pause, reset: RotateCcw, timer: Timer, pencil: Pencil, copy: Copy,
  duplicate: CopyPlus, move: FolderInput, trash: Trash2, tree: FolderTree, pages: BookOpen, wifi: Wifi,
  'wifi-off': WifiOff, bullet: List, ordered: ListOrdered, cloud: Cloud, 'cloud-off': CloudOff, sync: RefreshCw,
  'cloud-alert': CloudAlert, 'cloud-check': CloudCheck, logout: LogOut, palette: Palette, languages: Languages,
  feedback: MessageSquarePlus, send: Send, image: ImagePlus,
  'align-left': TextAlignStart, 'align-center': TextAlignCenter, 'align-right': TextAlignEnd, 'align-justify': TextAlignJustify,
  'page-break': FileDown, spell: SpellCheck,
};

const attr = (o) => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ');

export function icon(name, size = 16) {
  const node = ICONS[name];
  if (!node) return '';
  const inner = node.map(([tag, a]) => `<${tag} ${attr(a)}/>`).join('');
  return `<svg class="ic" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
