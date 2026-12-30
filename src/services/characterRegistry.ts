import {
  CharacterPhotoAngle,
  CharacterProfile,
  MARKETEAM_BRAND_PRESETS,
} from '../types/character';

const PROFILES_STORAGE_KEY = 'obeemotion_character_profiles_v1';
const ACTIVE_BY_BRAND_KEY = 'obeemotion_active_character_by_brand_v1';

const DEFAULT_NEGATIVE_CONSTRAINTS =
  'no embedded text, no letters, no logos, no watermarks, no plastic airbrushed skin, no extra fingers, no distorted anatomy';

export function resolveBrandPresetMatch(incoming?: string | null): string {
  const clean = (incoming || '').trim();
  if (!clean) return MARKETEAM_BRAND_PRESETS[0];
  const matched = MARKETEAM_BRAND_PRESETS.find(
    (b) => b.toLowerCase() === clean.toLowerCase()
  );
  return matched || clean;
}

export function compileCharacterPromptAnchor(input: {
  name?: string;
  role?: string;
  physicalTraits?: string;
  hairStyle?: string;
  defaultOutfit?: string;
  visualTone?: string;
}): string {
  const parts: string[] = [];
  const traits = (input.physicalTraits || '').trim();
  const hair = (input.hairStyle || '').trim();
  const outfit = (input.defaultOutfit || '').trim();
  const tone = (input.visualTone || '').trim();

  if (traits) {
    parts.push(traits);
  } else {
    parts.push('Indonesian content creator in late 20s with natural approachable features');
  }

  if (hair) {
    parts.push(`hair/headwear: ${hair}`);
  }
  if (outfit) {
    parts.push(`wearing ${outfit}`);
  }
  if (tone) {
    parts.push(`visual tone: ${tone}`);
  }

  return parts.join(', ').replace(/\s+/g, ' ').trim();
}

export const DEFAULT_STARTER_CHARACTERS: CharacterProfile[] = [
  {
    id: 'starter-kaidah-kerja-host',
    brandName: 'Kaidah Kerja',
    name: 'Raka (Host Karier & Kerja)',
    role: 'Host Edukasi Karier & Kepemimpinan',
    physicalTraits:
      'Indonesian man in early 30s, warm tan skin, friendly sharp eyes, neat light stubble, composed posture',
    hairStyle: 'short neat modern side-part dark hair',
    defaultOutfit:
      'smart-casual olive or charcoal overshirt layered over clean white crew-neck tee, minimalist wristwatch',
    visualTone:
      'natural indoor office window light, warm authentic smartphone photography, realistic skin pores, modern Jakarta workspace background softly blurred',
    promptAnchorEn:
      'Indonesian man in early 30s, warm tan skin, friendly sharp eyes, neat light stubble, composed posture, hair/headwear: short neat modern side-part dark hair, wearing smart-casual olive or charcoal overshirt layered over clean white crew-neck tee, minimalist wristwatch, visual tone: natural indoor office window light, warm authentic smartphone photography, realistic skin pores, modern Jakarta workspace background softly blurred',
    negativeConstraints: DEFAULT_NEGATIVE_CONSTRAINTS,
    isDefaultStarter: true,
    updatedAt: 1735000000000,
  },
  {
    id: 'starter-garvinoes-host',
    brandName: 'GARVINOES',
    name: 'Dina (Host Lifestyle & Produk)',
    role: 'Brand Presenter & Reviewer Produk',
    physicalTraits:
      'Indonesian woman in late 20s, bright warm natural complexion, expressive friendly eyes, relaxed confident demeanor',
    hairStyle: 'shoulder-length soft dark brown wavy hair tucked casually behind ear',
    defaultOutfit:
      'clean earth-tone linen shirt in warm beige with subtle minimalist gold necklace',
    visualTone:
      'bright soft morning daylight, candid handheld smartphone aesthetic, crisp natural texture, warm cozy minimalist home studio background',
    promptAnchorEn:
      'Indonesian woman in late 20s, bright warm natural complexion, expressive friendly eyes, relaxed confident demeanor, hair/headwear: shoulder-length soft dark brown wavy hair tucked casually behind ear, wearing clean earth-tone linen shirt in warm beige with subtle minimalist gold necklace, visual tone: bright soft morning daylight, candid handheld smartphone aesthetic, crisp natural texture, warm cozy minimalist home studio background',
    negativeConstraints: DEFAULT_NEGATIVE_CONSTRAINTS,
    isDefaultStarter: true,
    updatedAt: 1735000000000,
  },
  {
    id: 'starter-bukti-indonesia-host',
    brandName: 'Bukti Indonesia',
    name: 'Bagas (Narator Investigatif)',
    role: 'Host Fakta & Cerita Dokumenter',
    physicalTraits:
      'Indonesian man in mid 30s, authentic expressive face, subtle thin-rimmed glasses, grounded documentary storyteller aura',
    hairStyle: 'natural short textured black hair',
    defaultOutfit:
      'dark navy utility jacket over matte black t-shirt',
    visualTone:
      'natural directional daylight with subtle moody contrast, authentic documentary handheld camera realism, warm editorial palette',
    promptAnchorEn:
      'Indonesian man in mid 30s, authentic expressive face, subtle thin-rimmed glasses, grounded documentary storyteller aura, hair/headwear: natural short textured black hair, wearing dark navy utility jacket over matte black t-shirt, visual tone: natural directional daylight with subtle moody contrast, authentic documentary handheld camera realism, warm editorial palette',
    negativeConstraints: DEFAULT_NEGATIVE_CONSTRAINTS,
    isDefaultStarter: true,
    updatedAt: 1735000000000,
  },
  {
    id: 'starter-marketeam-host',
    brandName: 'MARKETEAM',
    name: 'Nadia (Strategist Konten)',
    role: 'Host Marketing & Growth Strategist',
    physicalTraits:
      'Indonesian woman in late 20s, energetic approachable smile, sharp communicative gaze, modern creative professional vibe',
    hairStyle: 'neat dusty-taupe modern pashmina hijab styled cleanly',
    defaultOutfit:
      'structured charcoal blazer over crisp cream inner top',
    visualTone:
      'clean bright studio-meets-cafe natural daylight, crisp smartphone camera realism, soft teal-and-warm ambient depth',
    promptAnchorEn:
      'Indonesian woman in late 20s, energetic approachable smile, sharp communicative gaze, modern creative professional vibe, hair/headwear: neat dusty-taupe modern pashmina hijab styled cleanly, wearing structured charcoal blazer over crisp cream inner top, visual tone: clean bright studio-meets-cafe natural daylight, crisp smartphone camera realism, soft teal-and-warm ambient depth',
    negativeConstraints: DEFAULT_NEGATIVE_CONSTRAINTS,
    isDefaultStarter: true,
    updatedAt: 1735000000000,
  },
];

function sanitizeProfile(raw: any, fallbackIndex = 0): CharacterProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 80);
  const brandName = String(raw.brandName || '').trim().slice(0, 60) || MARKETEAM_BRAND_PRESETS[0];
  if (!name) return null;

  const physicalTraits = String(raw.physicalTraits || '').trim().slice(0, 320);
  const hairStyle = String(raw.hairStyle || '').trim().slice(0, 180);
  const defaultOutfit = String(raw.defaultOutfit || '').trim().slice(0, 220);
  const visualTone = String(raw.visualTone || '').trim().slice(0, 260);
  const role = String(raw.role || '').trim().slice(0, 100);
  const existingAnchor = String(raw.promptAnchorEn || '').trim().slice(0, 700);
  const promptAnchorEn =
    existingAnchor ||
    compileCharacterPromptAnchor({
      name,
      role,
      physicalTraits,
      hairStyle,
      defaultOutfit,
      visualTone,
    });

  const rawAngles: CharacterPhotoAngle[] = Array.isArray(raw.referencePhotoAngles)
    ? raw.referencePhotoAngles.filter(
        (a: any): a is CharacterPhotoAngle =>
          a === 'front' || a === 'left' || a === 'right'
      )
    : [];
  const referencePhotoAngles: CharacterPhotoAngle[] = Array.from(
    new Set<CharacterPhotoAngle>(rawAngles)
  );

  return {
    id:
      String(raw.id || '').trim().slice(0, 80) ||
      `char-${Date.now()}-${fallbackIndex}`,
    brandName,
    name,
    role,
    physicalTraits,
    hairStyle,
    defaultOutfit,
    visualTone,
    promptAnchorEn,
    negativeConstraints:
      String(raw.negativeConstraints || '').trim().slice(0, 260) ||
      DEFAULT_NEGATIVE_CONSTRAINTS,
    ...(referencePhotoAngles.length > 0 ? { referencePhotoAngles } : {}),
    isDefaultStarter: Boolean(raw.isDefaultStarter),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function loadCharacterProfiles(): CharacterProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) {
      saveCharacterProfiles(DEFAULT_STARTER_CHARACTERS);
      return [...DEFAULT_STARTER_CHARACTERS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_STARTER_CHARACTERS];
    }
    const valid = parsed
      .slice(0, 60)
      .map((item, idx) => sanitizeProfile(item, idx))
      .filter((item): item is CharacterProfile => item !== null);
    return valid.length > 0 ? valid : [...DEFAULT_STARTER_CHARACTERS];
  } catch {
    return [...DEFAULT_STARTER_CHARACTERS];
  }
}

export function saveCharacterProfiles(profiles: CharacterProfile[]): void {
  try {
    localStorage.setItem(
      PROFILES_STORAGE_KEY,
      JSON.stringify(profiles.slice(0, 60))
    );
  } catch {
    // Ignore storage quota errors safely
  }
}

export function loadActiveCharacterMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ACTIVE_BY_BRAND_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) {
        clean[k.trim().toLowerCase()] = v.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveActiveCharacterForBrand(
  brandName: string,
  characterId: string | null
): Record<string, string> {
  const key = (brandName || '').trim().toLowerCase();
  const map = loadActiveCharacterMap();
  if (key) {
    if (characterId) {
      map[key] = characterId;
    } else {
      delete map[key];
    }
  }
  try {
    localStorage.setItem(ACTIVE_BY_BRAND_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
  return map;
}

export function pickActiveCharacterForBrand(
  profiles: CharacterProfile[],
  brandName: string,
  activeMap?: Record<string, string>
): CharacterProfile | null {
  const key = (brandName || '').trim().toLowerCase();
  const map = activeMap || loadActiveCharacterMap();
  const mappedId = key ? map[key] : undefined;
  if (mappedId) {
    const found = profiles.find((p) => p.id === mappedId);
    if (found) return found;
  }
  if (key) {
    const byBrand = profiles.find(
      (p) => p.brandName.trim().toLowerCase() === key
    );
    if (byBrand) return byBrand;
  }
  return profiles[0] || null;
}

export function exportCharactersAsJson(profiles: CharacterProfile[]): string {
  return JSON.stringify(
    {
      schema: 'obeemotion_character_kit_v1',
      exportedAt: new Date().toISOString(),
      profiles,
    },
    null,
    2
  );
}

export function parseImportedCharactersJson(jsonText: string): {
  ok: boolean;
  profiles: CharacterProfile[];
  error?: string;
} {
  try {
    const trimmed = (jsonText || '').trim();
    if (!trimmed) {
      return { ok: false, profiles: [], error: 'File JSON kosong.' };
    }
    if (trimmed.length > 250_000) {
      return {
        ok: false,
        profiles: [],
        error: 'Ukuran file JSON terlalu besar (maksimal 250 KB).',
      };
    }
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.profiles)
      ? parsed.profiles
      : parsed && typeof parsed === 'object' && parsed.name
      ? [parsed]
      : null;

    if (!list || list.length === 0) {
      return {
        ok: false,
        profiles: [],
        error: 'Format JSON tidak dikenali. Pastikan berisi array profil karakter.',
      };
    }

    const sanitized = list
      .slice(0, 40)
      .map((item: any, idx: number) =>
        sanitizeProfile({ ...item, isDefaultStarter: false }, idx)
      )
      .filter((item: CharacterProfile | null): item is CharacterProfile => item !== null);

    if (sanitized.length === 0) {
      return {
        ok: false,
        profiles: [],
        error: 'Tidak ada profil karakter valid (field "name" wajib diisi).',
      };
    }

    return { ok: true, profiles: sanitized };
  } catch {
    return {
      ok: false,
      profiles: [],
      error: 'JSON tidak valid. Periksa tanda kutip atau format file.',
    };
  }
}
