export type Tone = 'blue' | 'green' | 'orange' | 'purple' | 'teal' | 'red' | 'grey';

interface ToneLook {
  /** a light fill, for a card or behind an icon */
  tint: string;
  /** a thin border around the light fill */
  line: string;
  /** the border of the pressed one among several */
  chosen: string;
  /** the thick left edge of a card */
  edge: string;
  /** a text or icon on the light fill */
  text: string;
  /** a full fill for white text */
  solid: string;
  /** a bar that shows how much */
  bar: string;
}

/** The colours that tell statuses, numbers and menus apart. Blue stays the colour of the app itself. */
export const TONES: Record<Tone, ToneLook> = {
  blue: {
    tint: 'bg-blue-50 dark:bg-blue-950',
    chosen: 'border-blue-500 dark:border-blue-400',
    line: 'border-blue-200 dark:border-blue-800',
    edge: 'border-l-4 border-l-blue-500',
    text: 'text-blue-700 dark:text-blue-300',
    solid: 'bg-blue-600',
    bar: 'bg-blue-500',
  },
  green: {
    tint: 'bg-green-50 dark:bg-green-950',
    chosen: 'border-green-500 dark:border-green-400',
    line: 'border-green-200 dark:border-green-800',
    edge: 'border-l-4 border-l-green-500',
    text: 'text-green-700 dark:text-green-300',
    solid: 'bg-green-700',
    bar: 'bg-green-500',
  },
  orange: {
    tint: 'bg-orange-50 dark:bg-orange-950',
    chosen: 'border-orange-500 dark:border-orange-400',
    line: 'border-orange-200 dark:border-orange-800',
    edge: 'border-l-4 border-l-orange-500',
    text: 'text-orange-700 dark:text-orange-300',
    solid: 'bg-orange-700',
    bar: 'bg-orange-500',
  },
  purple: {
    tint: 'bg-violet-50 dark:bg-violet-950',
    chosen: 'border-violet-500 dark:border-violet-400',
    line: 'border-violet-200 dark:border-violet-800',
    edge: 'border-l-4 border-l-violet-500',
    text: 'text-violet-700 dark:text-violet-300',
    solid: 'bg-violet-600',
    bar: 'bg-violet-500',
  },
  teal: {
    tint: 'bg-teal-50 dark:bg-teal-950',
    chosen: 'border-teal-500 dark:border-teal-400',
    line: 'border-teal-200 dark:border-teal-800',
    edge: 'border-l-4 border-l-teal-500',
    text: 'text-teal-700 dark:text-teal-300',
    solid: 'bg-teal-700',
    bar: 'bg-teal-500',
  },
  red: {
    tint: 'bg-red-50 dark:bg-red-950',
    chosen: 'border-red-500 dark:border-red-400',
    line: 'border-red-200 dark:border-red-800',
    edge: 'border-l-4 border-l-red-500',
    text: 'text-red-700 dark:text-red-300',
    solid: 'bg-red-600',
    bar: 'bg-red-500',
  },
  grey: {
    tint: 'bg-slate-100 dark:bg-slate-800',
    chosen: 'border-slate-500 dark:border-slate-400',
    line: 'border-slate-200 dark:border-slate-800',
    edge: 'border-l-4 border-l-slate-400',
    text: 'text-slate-700 dark:text-slate-300',
    solid: 'bg-slate-500',
    bar: 'bg-slate-500',
  },
};
