import { CaptionItem, FilterType, ProjectThemePreset } from '../types/editor';

export interface ProjectThemePackConfig {
  id: ProjectThemePreset;
  name: string;
  tagline: string;
  desc: string;
  previewSwatches: [string, string, string];
  captionStyle: CaptionItem['style'];
  captionColor: string;
  brollAccentColor: string;
  filterPreset: FilterType;
  headlineFont: string;
  bodyFont: string;
  backdropStops: [string, string, string];
  gridStyle: 'dots' | 'clean-glass' | 'editorial-lines' | 'saas-grid';
  cardRimColor: string;
  motionFeel: 'punchy' | 'gentle-slide' | 'editorial-calm' | 'spring-ui';
}

export const PROJECT_THEME_PACKS: ProjectThemePackConfig[] = [
  {
    id: 'viral-retention',
    name: 'Viral Retention',
    tagline: 'Bold & Pacing Cepat',
    desc: 'Sans tebal kontras tinggi, aksen kuning stabilo #FACC15, cocok untuk Reels/TikTok hook kuat.',
    previewSwatches: ['#090b10', '#FACC15', '#22D3EE'],
    captionStyle: 'alex-hormozi',
    captionColor: '#FACC15',
    brollAccentColor: '#facc15',
    filterPreset: 'cinematic-teal',
    headlineFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    backdropStops: ['#090b10', '#111520', '#080a0f'],
    gridStyle: 'dots',
    cardRimColor: 'rgba(250, 204, 21, 0.32)',
    motionFeel: 'punchy',
  },
  {
    id: 'apple-clean',
    name: 'Apple Clean',
    tagline: 'Minimalis & Glass',
    desc: 'Sans-serif bersih, kartu glassmorphism lembut tanpa outline tajam, transisi fade halus.',
    previewSwatches: ['#151b26', '#FFFFFF', '#38BDF8'],
    captionStyle: 'clean-minimal',
    captionColor: '#FFFFFF',
    brollAccentColor: '#38bdf8',
    filterPreset: 'clean',
    headlineFont: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Plus Jakarta Sans', sans-serif",
    bodyFont: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Plus Jakarta Sans', sans-serif",
    backdropStops: ['#141a24', '#1e2736', '#10151f'],
    gridStyle: 'clean-glass',
    cardRimColor: 'rgba(255, 255, 255, 0.24)',
    motionFeel: 'gentle-slide',
  },
  {
    id: 'documentary-editorial',
    name: 'Documentary Editorial',
    tagline: 'Serif & Krem Hangat',
    desc: 'Nuansa dokumenter serius dengan aksen krem/kuning hangat, garis editorial, dan subtitle rapi.',
    previewSwatches: ['#18130e', '#FDE047', '#F59E0B'],
    captionStyle: 'clean-minimal',
    captionColor: '#FDE047',
    brollAccentColor: '#eab308',
    filterPreset: 'warm',
    headlineFont: "Georgia, 'Times New Roman', serif",
    bodyFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    backdropStops: ['#14110e', '#1f1913', '#0d0b09'],
    gridStyle: 'editorial-lines',
    cardRimColor: 'rgba(253, 224, 71, 0.28)',
    motionFeel: 'editorial-calm',
  },
  {
    id: 'saas-modern',
    name: 'SaaS Modern',
    tagline: 'UI Tech & Neon Halus',
    desc: 'Aksen biru/ungu elektrik, grid UI dashboard modern dengan border tipis 1px & animasi spring.',
    previewSwatches: ['#070b18', '#818CF8', '#22D3EE'],
    captionStyle: 'neon-glow',
    captionColor: '#38BDF8',
    brollAccentColor: '#818cf8',
    filterPreset: 'hdr',
    headlineFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    backdropStops: ['#070b18', '#0f172a', '#060913'],
    gridStyle: 'saas-grid',
    cardRimColor: 'rgba(129, 140, 248, 0.42)',
    motionFeel: 'spring-ui',
  },
];

export function getThemePackConfig(theme: ProjectThemePreset = 'viral-retention'): ProjectThemePackConfig {
  return PROJECT_THEME_PACKS.find((p) => p.id === theme) || PROJECT_THEME_PACKS[0];
}
