const { hairlineWidth } = require('nativewind/theme');

const themeColor = (name) => `hsl(var(--${name}))`;
const colorPair = (name) => ({ DEFAULT: themeColor(name), foreground: themeColor(`${name}-foreground`) });

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        border: themeColor('border'),
        input: themeColor('input'),
        ring: themeColor('ring'),
        background: themeColor('background'),
        foreground: themeColor('foreground'),
        primary: colorPair('primary'),
        secondary: colorPair('secondary'),
        destructive: colorPair('destructive'),
        muted: colorPair('muted'),
        accent: colorPair('accent'),
        popover: colorPair('popover'),
        card: colorPair('card'),
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      borderWidth: { hairline: hairlineWidth() },
      keyframes: {
        'accordion-down': { from: { height: '0' }, to: { height: 'var(--radix-accordion-content-height)' } },
        'accordion-up': { from: { height: 'var(--radix-accordion-content-height)' }, to: { height: '0' } },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
    },
  },
  future: { hoverOnlyWhenSupported: true },
  plugins: [require('tailwindcss-animate')],
};
