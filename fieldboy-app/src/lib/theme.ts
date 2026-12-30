import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from 'expo-router/react-navigation';

// The colours of src/global.css again, for places that take a colour value instead of a className. Keep both the same.
export const THEME = {
  light: {
    background: 'hsl(216 60% 98%)',
    foreground: 'hsl(222 40% 12%)',
    card: 'hsl(0 0% 100%)',
    cardForeground: 'hsl(222 40% 12%)',
    popover: 'hsl(0 0% 100%)',
    popoverForeground: 'hsl(222 40% 12%)',
    primary: 'hsl(219 90% 46%)',
    primaryForeground: 'hsl(0 0% 100%)',
    secondary: 'hsl(219 85% 96%)',
    secondaryForeground: 'hsl(219 90% 40%)',
    muted: 'hsl(220 24% 96%)',
    mutedForeground: 'hsl(220 10% 42%)',
    accent: 'hsl(219 60% 96%)',
    accentForeground: 'hsl(222 40% 12%)',
    destructive: 'hsl(0 72% 48%)',
    destructiveForeground: 'hsl(0 0% 98%)',
    border: 'hsl(220 20% 91%)',
    input: 'hsl(220 18% 90%)',
    ring: 'hsl(219 90% 56%)',
    radius: '0.625rem',
    chart1: 'hsl(12 76% 61%)',
    chart2: 'hsl(173 58% 39%)',
    chart3: 'hsl(197 37% 24%)',
    chart4: 'hsl(43 74% 66%)',
    chart5: 'hsl(27 87% 67%)',
  },
  dark: {
    background: 'hsl(222 40% 8%)',
    foreground: 'hsl(0 0% 98%)',
    card: 'hsl(222 34% 11%)',
    cardForeground: 'hsl(0 0% 98%)',
    popover: 'hsl(222 34% 11%)',
    popoverForeground: 'hsl(0 0% 98%)',
    primary: 'hsl(217 91% 60%)',
    primaryForeground: 'hsl(0 0% 100%)',
    secondary: 'hsl(219 40% 18%)',
    secondaryForeground: 'hsl(214 95% 80%)',
    muted: 'hsl(222 28% 15%)',
    mutedForeground: 'hsl(218 14% 68%)',
    accent: 'hsl(222 28% 18%)',
    accentForeground: 'hsl(0 0% 98%)',
    destructive: 'hsl(0 70.9% 59.4%)',
    destructiveForeground: 'hsl(0 0% 98%)',
    border: 'hsl(222 22% 20%)',
    input: 'hsl(222 22% 24%)',
    ring: 'hsl(217 91% 60%)',
    radius: '0.625rem',
    chart1: 'hsl(220 70% 50%)',
    chart2: 'hsl(160 60% 45%)',
    chart3: 'hsl(30 80% 55%)',
    chart4: 'hsl(280 65% 60%)',
    chart5: 'hsl(340 75% 55%)',
  },
};

/** Blue shades, top to bottom, for the main button and the screen header. */
export const GRADIENT = {
  button: ['#2B72F6', '#0B4FD6'],
  header: ['#4C8DFB', '#1559E0'],
  /** the same as behind the app icon */
  splash: ['#498BFB', '#0F4CD3'],
} as const;

const navigationColors = (colors: typeof THEME.light) => ({
  background: colors.background,
  border: colors.border,
  card: colors.card,
  notification: colors.destructive,
  primary: colors.primary,
  text: colors.foreground,
});

export const NAV_THEME: Record<'light' | 'dark', NavigationTheme> = {
  light: { ...DefaultTheme, colors: navigationColors(THEME.light) },
  dark: { ...DarkTheme, colors: navigationColors(THEME.dark) },
};
