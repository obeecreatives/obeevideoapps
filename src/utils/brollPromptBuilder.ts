import { AspectRatio } from '../types/editor';
import {
  CharacterProfile,
  EXPRESSION_PRESETS,
  SCENE_CAMERA_OPTIONS,
  SCENE_PRESET_MODES,
  ScenePresetMode,
  ScenePromptResult,
} from '../types/character';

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


export function buildLocalScenePrompts(params: {
  sceneBrief: string;
  sceneTitle?: string;
  brandName?: string;
  character?: CharacterProfile | null;
  sceneMode: ScenePresetMode;
  expressionId: string;
  customExpression?: string;
  cameraOptionId: string;
  productOrProp?: string;
  outfitOverride?: string;
  settingNote?: string;
  aspectRatio: AspectRatio;
  durationSec: number;
}): ScenePromptResult {
  const modeMeta =
    SCENE_PRESET_MODES.find((m) => m.id === params.sceneMode) || SCENE_PRESET_MODES[0];
  const exprMeta =
    EXPRESSION_PRESETS.find((e) => e.id === params.expressionId) || EXPRESSION_PRESETS[0];
  const camMeta =
    SCENE_CAMERA_OPTIONS.find((c) => c.id === params.cameraOptionId) ||
    SCENE_CAMERA_OPTIONS[0];

  const durLabel = `${Math.max(2, Math.min(8, Math.round(params.durationSec || 5)))}-second`;
  const framingEn = getAspectFramingEn(params.aspectRatio);
  const cleanBrief = (params.sceneBrief || params.sceneTitle || 'authentic creator speaking naturally')
    .replace(/\s+/g, ' ')
    .trim();

  const characterAnchor = (params.character?.promptAnchorEn || '').trim();
  const negativeConstraints =
    (params.character?.negativeConstraints || '').trim() ||
    'no embedded text, no letters, no logos, no watermarks, no plastic airbrushed skin, no distorted hands';

  const expressionDirective = [
    exprMeta.directiveEn,
    (params.customExpression || '').trim(),
  ]
    .filter(Boolean)
    .join(', ');

  const productClause = (params.productOrProp || '').trim()
    ? `Product/Prop interaction: naturally holding and showcasing ${(params.productOrProp || '').trim()} with realistic fingers and believable weight.`
    : '';

  const outfitClause = (params.outfitOverride || '').trim()
    ? `Outfit override for this scene (keep face & hair identical): wearing ${(params.outfitOverride || '').trim()}.`
    : '';

  const settingClause = (params.settingNote || '').trim()
    ? `Environment & lighting cue: ${(params.settingNote || '').trim()}.`
    : '';

  const subjectLine =
    params.sceneMode === 'documentary_broll' || !characterAnchor
      ? `Subject & action: visual scene illustrating "${cleanBrief}".`
      : `Recurring Character Identity (KEEP CONSISTENT): ${characterAnchor}. Action & context for this scene: "${cleanBrief}".`;

  const flowVeoPrompt = [
    `${durLabel} natural vertical/social video clip, ${framingEn}.`,
    subjectLine,
    outfitClause,
    productClause,
    params.sceneMode !== 'documentary_broll'
      ? `Expression & micro-gestures: ${expressionDirective}.`
      : '',
    settingClause,
    `Camera movement: ${camMeta.directiveEn}, natural realistic motion.`,
    `Visual look: ${modeMeta.styleDirectiveEn}.`,
    `Strict constraints: ${negativeConstraints}.`,
  ]
    .filter(Boolean)
    .join(' ');

  const geminiImagePrompt = [
    `Natural photorealistic still frame (${params.aspectRatio} aspect ratio) for ${
      params.brandName ? `brand "${params.brandName}"` : 'social content'
    }.`,
    subjectLine,
    outfitClause,
    productClause,
    params.sceneMode !== 'documentary_broll'
      ? `Expression & pose: ${expressionDirective}.`
      : '',
    settingClause,
    `Photography style: ${modeMeta.photoDirectiveEn}.`,
    `Composition: ${framingEn}.`,
    `Strict constraints: ${negativeConstraints}.`,
  ]
    .filter(Boolean)
    .join(' ');

  const stockTokens = `${cleanBrief} ${params.productOrProp || ''} ${params.settingNote || ''}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 4);

  const stockKeywordsEn =
    stockTokens.length >= 2
      ? stockTokens.join(' ')
      : params.sceneMode === 'ugc_holding_product'
      ? 'creator holding product smartphone lifestyle'
      : 'indonesian creator talking natural daylight office';

  const visualDirectionId = params.character
    ? `Gunakan Prompt Foto di Gemini/ImageFX sebagai referensi visual konsisten untuk "${params.character.name}", atau langsung tempel Prompt Video ke Google Flow (Veo) (${params.aspectRatio}, ${durLabel}), lalu unggah hasilnya ke tab Media / Track V2.`
    : `Tempel Prompt Video ke Google Flow (Veo) atau Prompt Foto ke Gemini (${params.aspectRatio}), lalu unggah hasilnya ke tab Media / B-Roll di obeeMotion.`;

  return {
    flowVeoPrompt,
    geminiImagePrompt,
    stockKeywordsEn,
    visualDirectionId,
  };
}

