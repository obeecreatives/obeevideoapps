import { SfxType, TransitionType } from '../types/editor';

export interface TransitionOption {
  id: TransitionType;
  label: string;
  shortLabel: string;
  desc: string;
  defaultSfx: SfxType;
  defaultDuration: number;
  accentHex: string;
}

export interface SfxOption {
  id: SfxType;
  label: string;
  shortLabel: string;
  desc: string;
}

export const TRANSITION_OPTIONS: TransitionOption[] = [
  {
    id: 'none',
    label: 'Tanpa Transisi',
    shortLabel: 'None',
    desc: 'Potongan langsung (hard cut)',
    defaultSfx: 'none',
    defaultDuration: 0.35,
    accentHex: '#71717a',
  },
  {
    id: 'fade-flash',
    label: 'Fade Flash',
    shortLabel: 'Flash',
    desc: 'Kilatan cahaya halus ala dokumenter',
    defaultSfx: 'pop',
    defaultDuration: 0.36,
    accentHex: '#facc15',
  },
  {
    id: 'whip-pan-left',
    label: 'Whip Pan Kiri',
    shortLabel: 'Whip',
    desc: 'Geseran cepat + motion blur horizontal',
    defaultSfx: 'whoosh',
    defaultDuration: 0.35,
    accentHex: '#22d3ee',
  },
  {
    id: 'zoom-blur',
    label: 'Zoom Blur',
    shortLabel: 'Zoom',
    desc: 'Hentakan zoom masuk + speed lines',
    defaultSfx: 'riser',
    defaultDuration: 0.42,
    accentHex: '#a855f7',
  },
  {
    id: 'slide-up',
    label: 'Slide Up',
    shortLabel: 'Slide',
    desc: 'Luncuran naik mulus berenergi',
    defaultSfx: 'whoosh',
    defaultDuration: 0.38,
    accentHex: '#34d399',
  },
  {
    id: 'glitch-cut',
    label: 'Glitch Cut',
    shortLabel: 'Glitch',
    desc: 'Distorsi RGB cepat untuk efek kejutan',
    defaultSfx: 'bass-drop',
    defaultDuration: 0.36,
    accentHex: '#fb7185',
  },
];

export const SFX_OPTIONS: SfxOption[] = [
  {
    id: 'none',
    label: 'Tanpa SFX',
    shortLabel: 'Off',
    desc: 'Tidak memutar efek suara',
  },
  {
    id: 'whoosh',
    label: 'Whoosh',
    shortLabel: 'Whoosh',
    desc: 'Sapuan angin sinematik (cocok untuk Whip & Slide)',
  },
  {
    id: 'pop',
    label: 'Pop',
    shortLabel: 'Pop',
    desc: 'Klik/plop renyah (cocok untuk Flash & kartu pop-up)',
  },
  {
    id: 'riser',
    label: 'Riser',
    shortLabel: 'Riser',
    desc: 'Sweep menanjak (cocok untuk Zoom Blur & reveal)',
  },
  {
    id: 'bass-drop',
    label: 'Bass Drop',
    shortLabel: 'Bass',
    desc: 'Hentakan sub-bass (cocok untuk Glitch & hook kuat)',
  },
];

export const AUTO_SFX_FOR_TRANSITION: Record<TransitionType, SfxType> = {
  none: 'none',
  'fade-flash': 'pop',
  'whip-pan-left': 'whoosh',
  'zoom-blur': 'riser',
  'slide-up': 'whoosh',
  'glitch-cut': 'bass-drop',
};

export function getAutoSfxForTransition(type: TransitionType): SfxType {
  return AUTO_SFX_FOR_TRANSITION[type] ?? 'none';
}

export function getTransitionMeta(type?: TransitionType): TransitionOption {
  return TRANSITION_OPTIONS.find((t) => t.id === (type || 'none')) || TRANSITION_OPTIONS[0];
}

export function getSfxMeta(type?: SfxType): SfxOption {
  return SFX_OPTIONS.find((s) => s.id === (type || 'none')) || SFX_OPTIONS[0];
}
