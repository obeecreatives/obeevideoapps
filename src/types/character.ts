export const MARKETEAM_BRAND_PRESETS = [
  'Kaidah Kerja',
  'GARVINOES',
  'Bukti Indonesia',
  'MARKETEAM',
] as const;

export type MarketeamBrandPreset = (typeof MARKETEAM_BRAND_PRESETS)[number];

export type CharacterPhotoAngle = 'front' | 'left' | 'right';

export interface CharacterReferencePhotos {
  front?: string;
  left?: string;
  right?: string;
}

export interface CharacterProfile {
  id: string;
  brandName: string;
  name: string;
  role: string;
  physicalTraits: string;
  hairStyle: string;
  defaultOutfit: string;
  visualTone: string;
  promptAnchorEn: string;
  negativeConstraints: string;
  referencePhotoAngles?: CharacterPhotoAngle[];
  isDefaultStarter?: boolean;
  updatedAt: number;
}

export type ScenePresetMode =
  | 'ugc_holding_product'
  | 'talking_host_expression'
  | 'lifestyle_pose_outfit'
  | 'documentary_broll';

export interface SceneModeMeta {
  id: ScenePresetMode;
  label: string;
  shortDesc: string;
  styleDirectiveEn: string;
  photoDirectiveEn: string;
}

export const SCENE_PRESET_MODES: SceneModeMeta[] = [
  {
    id: 'talking_host_expression',
    label: 'Host Bicara & Ekspresi',
    shortDesc: 'Host natural bicara ke kamera (UGC / edukasi / hook)',
    styleDirectiveEn:
      'authentic handheld smartphone front-camera video look, natural window daylight, realistic skin texture, slight organic micro-movement, candid social media creator framing',
    photoDirectiveEn:
      'candid smartphone portrait photography, soft natural indoor window daylight, authentic skin texture, slight background depth blur, natural unposed editorial realism',
  },
  {
    id: 'ugc_holding_product',
    label: 'UGC Pegang Produk',
    shortDesc: 'Host memegang/menunjukkan produk bergaya foto HP natural',
    styleDirectiveEn:
      'authentic handheld smartphone product showcase clip, natural daylight, realistic hand grip and tactile product texture, crisp focus on subject and product, casual Indonesian lifestyle setting',
    photoDirectiveEn:
      'natural handheld smartphone lifestyle photo of subject naturally holding and presenting the product, soft daylight, authentic fingers and realistic lighting, candid UGC aesthetic',
  },
  {
    id: 'lifestyle_pose_outfit',
    label: 'Pose & Outfit Natural',
    shortDesc: 'Adegan aktivitas/pose harian dengan variasi outfit & latar',
    styleDirectiveEn:
      'candid lifestyle smartphone footage, realistic environmental lighting, natural relaxed body language, believable real-world location texture, authentic creator vlog aesthetics',
    photoDirectiveEn:
      'candid smartphone lifestyle photography, natural relaxed posture, authentic ambient lighting, realistic fabric folds and environment details, modern editorial realism',
  },
  {
    id: 'documentary_broll',
    label: 'B-Roll Dokumenter',
    shortDesc: 'Gaya visual sinematik / editorial tanpa fokus host utama',
    styleDirectiveEn:
      'cinematic documentary B-roll footage, natural directional light, crisp realistic textures, observational storytelling framing',
    photoDirectiveEn:
      'high-resolution editorial documentary photography, atmospheric natural lighting, strong focal composition with clean negative space',
  },
];

export interface ExpressionPreset {
  id: string;
  label: string;
  directiveEn: string;
}

export const EXPRESSION_PRESETS: ExpressionPreset[] = [
  {
    id: 'warm_confident',
    label: 'Ramah & Percaya Diri',
    directiveEn: 'warm approachable smile, confident natural eye contact with camera, relaxed shoulders and expressive subtle hand gesture',
  },
  {
    id: 'serious_insight',
    label: 'Serius & Tajam (Hook)',
    directiveEn: 'focused authoritative expression, slight lean-in toward camera, raised eyebrow curiosity while delivering a sharp insight',
  },
  {
    id: 'excited_demo',
    label: 'Antusias Tunjuk Produk',
    directiveEn: 'genuinely enthusiastic expression, bright eyes, natural conversational smile while gesturing toward the product',
  },
  {
    id: 'thoughtful_candid',
    label: 'Reflektif / Candid',
    directiveEn: 'calm thoughtful candid expression, looking slightly off-camera then glancing naturally toward lens, authentic unscripted feel',
  },
  {
    id: 'relatable_problem',
    label: 'Relatable / Empatik',
    directiveEn: 'empathetic relatable expression, subtle head tilt and conversational hand movement as if speaking to a close friend',
  },
];

export interface SceneCameraOption {
  id: string;
  label: string;
  directiveEn: string;
}

export const SCENE_CAMERA_OPTIONS: SceneCameraOption[] = [
  {
    id: 'handheld_natural',
    label: 'Handheld HP Natural',
    directiveEn: 'subtle natural handheld smartphone breathing motion at eye-level, authentic creator vlog stability',
  },
  {
    id: 'eye_level_static',
    label: 'Tripod Eye-Level Stabil',
    directiveEn: 'steady tripod eye-level medium close-up with tiny micro-zoom emphasis on facial expression',
  },
  {
    id: 'slow_push_in',
    label: 'Slow Push-In Fokus',
    directiveEn: 'gentle slow push-in toward the host face and hands to heighten emotional focus',
  },
  {
    id: 'product_closeup_tilt',
    label: 'Pan / Tilt ke Produk',
    directiveEn: 'smooth subtle handheld tilt from the host expression down to a crisp close-up of the product in hand',
  },
  {
    id: 'over_shoulder_candid',
    label: 'Candid Side / 3/4 Angle',
    directiveEn: 'natural 3/4 observational angle with soft foreground depth and gentle lateral drift',
  },
];

export interface ScenePromptResult {
  flowVeoPrompt: string;
  geminiImagePrompt: string;
  stockKeywordsEn: string;
  visualDirectionId: string;
}
