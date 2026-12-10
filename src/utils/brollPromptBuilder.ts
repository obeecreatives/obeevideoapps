import { AspectRatio } from '../types/editor';

export type BrollVisualMoodId =
  | 'cinematic_dark'
  | 'documentary_editorial'
  | 'tech_futuristic'
  | 'minimal_studio';

export type BrollCameraMotionId =
  | 'dolly_in'
  | 'dolly_out'
  | 'slider'
  | 'handheld'
  | 'overhead_orbit';

export interface BrollVisualMoodPreset {
  id: BrollVisualMoodId;
  label: string;
  desc: string;
  videoStyleEn: string;
  imageStyleEn: string;
  colorPaletteEn: string;
}

export interface BrollCameraMotionOption {
  id: BrollCameraMotionId;
  label: string;
  directiveEn: string;
}

export const BROLL_VISUAL_MOODS: BrollVisualMoodPreset[] = [
  {
    id: 'cinematic_dark',
    label: 'Sinematik Gelap',
    desc: 'Moody contrast, rim light, 35mm film feel',
    videoStyleEn:
      'cinematic 35mm documentary footage, dramatic moody tungsten and teal rim lighting, shallow depth of field, subtle organic film grain, high contrast shadows',
    imageStyleEn:
      'cinematic moody dark editorial photography, dramatic rim lighting, shallow depth of field, rich charcoal shadows and warm gold highlights',
    colorPaletteEn: 'deep obsidian, warm amber highlights, cool slate shadows',
  },
  {
    id: 'documentary_editorial',
    label: 'Dokumenter Editorial',
    desc: 'Gaya Vox / bisnis investigatif & natural',
    videoStyleEn:
      'high-end Vox and Netflix business documentary B-roll, natural directional window light, crisp realistic textures, candid observational realism',
    imageStyleEn:
      'premium editorial magazine illustration and documentary photography blend, crisp natural daylight, authentic paper and workspace textures',
    colorPaletteEn: 'warm cream, slate charcoal, subtle mustard yellow accents',
  },
  {
    id: 'tech_futuristic',
    label: 'Tech / Futuristik',
    desc: 'Hologram halus, clean glass, aksen cyan',
    videoStyleEn:
      'sleek modern technology commercial B-roll, translucent glass surfaces, soft cyan and cobalt light reflections, ultra-sharp macro focus, precision studio lighting',
    imageStyleEn:
      'modern high-tech 3D isometric editorial artwork, dark obsidian studio with frosted glass and glowing cyan micro-accents, clean minimal composition',
    colorPaletteEn: 'midnight navy, electric cyan, crisp silver glass',
  },
  {
    id: 'minimal_studio',
    label: 'Studio Minimalis',
    desc: 'Bersih, rapi, fokus pada objek utama',
    videoStyleEn:
      'minimalist commercial studio macro B-roll, soft diffused overhead key light, clean matte neutral background, crisp silhouette and gentle specular reflections',
    imageStyleEn:
      'ultra-clean minimalist studio still-life photography, soft diffused lighting, matte neutral backdrop with generous negative space',
    colorPaletteEn: 'matte charcoal, soft off-white, single bold focal accent',
  },
];

export const BROLL_CAMERA_MOTIONS: BrollCameraMotionOption[] = [
  {
    id: 'dolly_in',
    label: 'Slow Push-In',
    directiveEn: 'slow, steady cinematic dolly push-in towards the main focal subject',
  },
  {
    id: 'dolly_out',
    label: 'Slow Pull-Back',
    directiveEn: 'smooth slow dolly pull-back gradually revealing surrounding context',
  },
  {
    id: 'slider',
    label: 'Parallax Slider',
    directiveEn: 'silky horizontal motorized slider move with foreground parallax depth',
  },
  {
    id: 'handheld',
    label: 'Docu Handheld',
    directiveEn: 'subtle organic documentary handheld breathing motion, grounded and authentic',
  },
  {
    id: 'overhead_orbit',
    label: 'Top-Down / Orbit',
    directiveEn: 'controlled 45-degree top-down micro-orbit glide showcasing workspace detail',
  },
];

export interface GeneratedBrollPrompts {
  flowVeoPrompt: string;
  geminiImagePrompt: string;
  stockKeywordsEn: string;
  visualDirectionId: string;
}

function getAspectFramingEn(aspectRatio: AspectRatio): string {
  switch (aspectRatio) {
    case '9:16':
      return 'vertical 9:16 framing composed with strong center-upper focal subject and clean bottom breathing room for captions';
    case '1:1':
      return 'balanced 1:1 square framing with centered focal subject';
    case '4:5':
      return 'vertical 4:5 editorial portrait framing with balanced headroom';
    case '16:9':
    default:
      return 'widescreen 16:9 cinematic framing using rule-of-thirds composition';
  }
}

export function buildLocalBrollPrompts(params: {
  topic: string;
  headline?: string;
  subheadline?: string;
  durationSec: number;
  aspectRatio: AspectRatio;
  mood: BrollVisualMoodId;
  cameraMotion: BrollCameraMotionId;
  customVisualNote?: string;
  displayMode?: 'cutaway' | 'overlay';
}): GeneratedBrollPrompts {
  const moodPreset =
    BROLL_VISUAL_MOODS.find((m) => m.id === params.mood) || BROLL_VISUAL_MOODS[0];
  const camPreset =
    BROLL_CAMERA_MOTIONS.find((c) => c.id === params.cameraMotion) || BROLL_CAMERA_MOTIONS[0];

  const cleanTopic = (params.headline || params.topic || 'modern business strategy analysis')
    .replace(/\s+/g, ' ')
    .trim();
  const extraContext = [params.subheadline, params.customVisualNote]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join('. ');

  const durLabel = `${Math.max(2, Math.min(8, Math.round(params.durationSec || 4)))}-second`;
  const framingEn = getAspectFramingEn(params.aspectRatio);
  const subjectPhrase = extraContext
    ? `Visual metaphor representing "${cleanTopic}" (${extraContext})`
    : `Visual metaphor representing "${cleanTopic}"`;

  const flowVeoPrompt = [
    `${durLabel} seamless B-roll clip, ${framingEn}.`,
    `Subject: ${subjectPhrase}, captured through tangible real-world objects, atmospheric environment, and subtle human hands or workspace details.`,
    `Camera movement: ${camPreset.directiveEn}, 24fps cinematic motion blur.`,
    `Visual style: ${moodPreset.videoStyleEn}. Color palette: ${moodPreset.colorPaletteEn}.`,
    `Strict constraints: zero embedded text, no letters, no numbers, no UI watermarks, no logos, clean negative space suitable for video editor overlay.`,
  ].join(' ');

  const geminiImagePrompt = [
    `High-resolution editorial B-roll visual (${params.aspectRatio} aspect ratio) illustrating "${cleanTopic}"${
      extraContext ? ` with visual cues of ${extraContext}` : ''
    }.`,
    `Style: ${moodPreset.imageStyleEn}. Palette: ${moodPreset.colorPaletteEn}.`,
    `Composition: clear focal subject with uncluttered negative space so it reads effortlessly as a ${
      params.displayMode === 'overlay' ? 'floating picture-in-picture card' : 'full-screen cutaway'
    }.`,
    `No text, no typography, no labels, no watermarks, photorealistic lighting and sharp detail.`,
  ].join(' ');

  // Extract concise English-friendly stock search keywords
  const rawTokens = `${cleanTopic} ${params.customVisualNote || ''}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const moodKeywordMap: Record<BrollVisualMoodId, string> = {
    cinematic_dark: 'dark moody cinematic office closeup',
    documentary_editorial: 'business documentary workspace desk closeup',
    tech_futuristic: 'modern technology data screen abstract minimal',
    minimal_studio: 'minimal studio desk closeup aesthetic',
  };

  const stockKeywordsEn =
    rawTokens.length >= 2
      ? `${rawTokens.slice(0, 3).join(' ')} ${moodKeywordMap[params.mood].split(' ').slice(0, 2).join(' ')}`
      : moodKeywordMap[params.mood];

  const visualDirectionId =
    params.displayMode === 'overlay'
      ? `Generate di Google Flow / Gemini dengan rasio ${params.aspectRatio}, lalu unggah hasilnya di tab "Upload Media" dan aktifkan mode Overlay Mengambang (skala 45–60%) di sudut atas agar tidak menutupi wajah narasumber.`
      : `Generate klip ${durLabel} di Google Flow (Veo) atau gambar di Gemini dengan rasio ${params.aspectRatio}, lalu unggah langsung di tab "Upload Media" sebagai Cutaway layar penuh untuk memutus kebosanan visual.`;

  return {
    flowVeoPrompt,
    geminiImagePrompt,
    stockKeywordsEn,
    visualDirectionId,
  };
}
