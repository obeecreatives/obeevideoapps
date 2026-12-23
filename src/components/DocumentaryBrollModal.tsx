import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  Newspaper,
  TrendingUp,
  Hash,
  GitCompare,
  ImagePlus,
  Loader2,
  Layers,
  Upload,
  Wand2,
  AlertCircle,
  Check,
  Clock,
  Pencil,
  Save,
  Play,
  Pause,
  RotateCcw,
  Repeat,
  MessageCircle,
  AtSign,
  Search,
  ListChecks,
  Plus,
  Trash2,
  LayoutDashboard,
  Quote,
  Film,
  Copy,
  CheckCircle2,
  ArrowRight,
  Sliders,
  ExternalLink,
  Link2,
  Bell,
  PieChart,
  BookOpen,
  ListOrdered,
  Globe,
  Zap,
  Volume2,
} from 'lucide-react';
import {
  AspectRatio,
  BrollItem,
  BrollOverlayLayout,
  BrollOverlayPosition,
  DocumentaryBrollConfig,
  DocumentaryBrollTemplate,
  DocumentaryChartPoint,
  DocumentaryChatMessage,
  DocumentaryTimelineItem,
  ProjectThemePreset,
  SfxType,
  TransitionType,
} from '../types/editor';
import {
  TRANSITION_OPTIONS,
  SFX_OPTIONS,
  getAutoSfxForTransition,
} from '../constants/transitions';
import {
  computeTransitionTransform,
  drawTransitionOverlay,
} from '../utils/transitionRenderer';
import { playSfxLive } from '../utils/sfxSynthesizer';
import { generateDocumentaryBrolls } from '../services/aiDocumentaryBroll';
import { requestEnrichedBrollPrompts } from '../services/aiDirector';
import {
  computeBrollOverlayRect,
  renderDocumentaryBroll,
} from '../utils/documentaryBrollRenderer';
import {
  BROLL_CAMERA_MOTIONS,
  BROLL_VISUAL_MOODS,
  BrollCameraMotionId,
  BrollVisualMoodId,
  buildLocalBrollPrompts,
  GeneratedBrollPrompts,
} from '../utils/brollPromptBuilder';
import { saveMediaBlob } from '../utils/projectStorage';

interface DocumentaryBrollModalProps {
  isOpen: boolean;
  onClose: () => void;
  duration: number;
  currentTime: number;
  aspectRatio?: AspectRatio;
  projectTheme?: ProjectThemePreset;
  editingBroll?: BrollItem | null;
  initialTranscript?: string;
  initialAccentColor?: string;
  onAddBrolls: (items: BrollItem[], replaceExisting: boolean, summary?: string) => void;
  onUpdateBroll?: (updated: BrollItem) => void;
}

const ACCENT_SWATCHES = [
  { color: '#facc15', label: 'Stabilo Kuning' },
  { color: '#4ade80', label: 'Hijau Profit' },
  { color: '#f43f5e', label: 'Merah Krisis' },
  { color: '#38bdf8', label: 'Biru Data' },
];

const AI_PRESETS = [
  {
    label: 'Kenapa Bisnis F&B Banyak Tutup',
    text: 'Kenapa 70% bisnis F&B baru tutup di tahun pertama? Banyak founder fokus di desain tempat tapi lupa hitung HPP dan cashflow. Data 2022 sampai 2025 menunjukkan biaya sewa naik 45%, sementara margin bersih tergerus promo diskon aplikasi.',
  },
  {
    label: 'Efek Compounding Investasi',
    text: 'Rahasia kekayaan bukan dari gaji besar, tapi efek compounding. Jika kamu sisihkan Rp 3 juta per bulan dengan return 12% per tahun, dalam 10 tahun uangmu tumbuh jadi Rp 690 juta, dan di tahun ke-20 menembus Rp 2,9 Miliar.',
  },
  {
    label: 'Strategi Konten Viral 2026',
    text: 'Algoritma 2026 tidak lagi peduli jumlah followers, tapi watch-time 3 detik pertama. Kreator yang pakai hook visual dan B-Roll dinamis punya retensi 3x lebih tinggi dibanding video talking-head polos.',
  },
];

const TEMPLATE_CARDS: {
  id: DocumentaryBrollTemplate;
  name: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'newspaper-highlight',
    name: 'Kliping Berita',
    desc: 'Artikel kertas + sapuan stabilo & stempel',
    icon: <Newspaper className="w-4 h-4 text-amber-400" />,
  },
  {
    id: 'chart-trend',
    name: 'Grafik Bisnis',
    desc: 'Kurva / batang animasi + tren %',
    icon: <TrendingUp className="w-4 h-4 text-emerald-400" />,
  },
  {
    id: 'big-counter',
    name: 'Counter Angka',
    desc: 'Angka raksasa rolling + poin kunci',
    icon: <Hash className="w-4 h-4 text-cyan-400" />,
  },
  {
    id: 'timeline-vs',
    name: 'Timeline / VS',
    desc: 'Alur tahun atau perbandingan 2 kubu',
    icon: <GitCompare className="w-4 h-4 text-rose-400" />,
  },
  {
    id: 'photo-cutout',
    name: 'Kolase Foto',
    desc: 'Upload foto/screenshot ala dokumenter',
    icon: <ImagePlus className="w-4 h-4 text-purple-400" />,
  },
  {
    id: 'chat-bubble',
    name: 'Chat Pop-Up',
    desc: 'Animasi bubble WA/DM + indikator mengetik',
    icon: <MessageCircle className="w-4 h-4 text-emerald-400" />,
  },
  {
    id: 'quote-tweet',
    name: 'Post Sosmed',
    desc: 'Kartu X/Threads verified + stabilo & likes',
    icon: <AtSign className="w-4 h-4 text-sky-400" />,
  },
  {
    id: 'search-bar',
    name: 'Google Search',
    desc: 'Animasi ketik pencarian + hasil instan',
    icon: <Search className="w-4 h-4 text-amber-400" />,
  },
  {
    id: 'checklist-steps',
    name: 'Checklist Poin',
    desc: 'Daftar langkah/kesalahan animasi centang',
    icon: <ListChecks className="w-4 h-4 text-rose-400" />,
  },
  {
    id: 'dashboard-mockup',
    name: 'Mockup Dashboard',
    desc: 'Jendela UI SaaS/analitik + KPI & kurva live',
    icon: <LayoutDashboard className="w-4 h-4 text-sky-400" />,
  },
  {
    id: 'kinetic-quote',
    name: 'Tipografi Kinetik',
    desc: 'Kutipan editorial tegas + sapuan stabilo neon',
    icon: <Quote className="w-4 h-4 text-amber-400" />,
  },
  {
    id: 'notification-pop',
    name: 'Notifikasi Pop-Up',
    desc: 'Banner notifikasi ala iOS/macOS untuk hook & transaksi',
    icon: <Bell className="w-4 h-4 text-emerald-400" />,
  },
  {
    id: 'donut-progress',
    name: 'Grafik Donat %',
    desc: 'Lingkaran persentase beranimasi + angka utama',
    icon: <PieChart className="w-4 h-4 text-sky-400" />,
  },
  {
    id: 'definition-card',
    name: 'Kartu Definisi',
    desc: 'Glosarium modern: istilah, cara baca & makna inti',
    icon: <BookOpen className="w-4 h-4 text-amber-400" />,
  },
  {
    id: 'step-progress',
    name: 'Progress Langkah',
    desc: 'Indikator langkah dinamis dengan bar progress',
    icon: <ListOrdered className="w-4 h-4 text-purple-400" />,
  },
  {
    id: 'browser-scroll',
    name: 'Browser Scroll',
    desc: 'Frame web minimalis dengan efek gulir & stabilo',
    icon: <Globe className="w-4 h-4 text-cyan-400" />,
  },
];

const OVERLAY_POSITIONS: { id: BrollOverlayPosition; label: string }[] = [
  { id: 'top-left', label: 'Kiri Atas' },
  { id: 'top-center', label: 'Tengah Atas' },
  { id: 'top-right', label: 'Kanan Atas' },
  { id: 'center', label: 'Tengah' },
  { id: 'bottom-left', label: 'Kiri Bawah' },
  { id: 'bottom-right', label: 'Kanan Bawah' },
];

const DEFAULT_CHAT_MESSAGES: DocumentaryChatMessage[] = [
  {
    sender: 'left',
    text: 'Bro, omzet bulan ini tembus 120jt tapi kok kas kosong ya? 😭',
    time: '09:41',
  },
  {
    sender: 'right',
    text: 'Cek HPP & potongan promo aplikasi. Biasanya bocor 28% di sana!',
    time: '09:42',
  },
  {
    sender: 'left',
    text: 'Wah bener banget, baru sadar margin bersih cuma sisa 4%...',
    time: '09:42',
  },
];

const BUILTIN_DEFAULT_HEADLINES = new Set([
  '70% Bisnis F&B Tutup di Tahun Pertama',
  'Lonjakan Pertumbuhan Bisnis',
  'Dampak Ekonomi Skala Nasional',
  'Perbandingan Strategi 2026',
  'Bukti Lapangan & Studi Kasus',
  'Percakapan Klien',
  'Konten bagus tanpa distribusi hanyalah buku harian. Fokus ke hook 3 detik pertama agar algoritma bekerja untukmu.',
  'kenapa 70% bisnis baru gagal di tahun pertama?',
  'Checklist Wajib Sebelum Scale Up',
  'Analitik Retensi & Revenue',
  'Sistem yang rapi selalu mengalahkan kerja keras tanpa arah.',
  'Pembayaran Masuk +Rp 4.850.000',
  'Rasio Retensi Pelanggan',
  'Leverage',
  'Kunci Retensi di 3 Detik Pertama',
  'Studi Retensi Video Pendek 2026',
]);

function parseChartPoints(raw: string): DocumentaryChartPoint[] {
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const parsed: DocumentaryChartPoint[] = [];
  for (const part of parts) {
    const [label, valStr] = part.split(':').map((s) => s.trim());
    const value = Number(valStr);
    if (label && Number.isFinite(value)) {
      parsed.push({ label, value });
    }
  }
  return parsed.length >= 2
    ? parsed
    : [
        { label: '2022', value: 30 },
        { label: '2023', value: 58 },
        { label: '2024', value: 92 },
        { label: '2025', value: 145 },
      ];
}

interface CustomToolLink {
  id: string;
  name: string;
  url: string;
  category: 'ai' | 'video' | 'photo';
}

const CUSTOM_TOOLS_STORAGE_KEY = 'obeemotion_custom_broll_tools_v1';

const SUGGESTED_CREATOR_TOOLS: Omit<CustomToolLink, 'id'>[] = [
  { name: 'Canva', url: 'https://www.canva.com/', category: 'photo' },
  { name: 'Google Whisk', url: 'https://labs.google/fx/tools/whisk', category: 'ai' },
  { name: 'Photopea', url: 'https://www.photopea.com/', category: 'photo' },
  { name: 'Remove.bg', url: 'https://www.remove.bg/', category: 'photo' },
  { name: 'CapCut Web', url: 'https://www.capcut.com/editor', category: 'video' },
  { name: 'Pexels Video', url: 'https://www.pexels.com/videos/', category: 'video' },
];

function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function loadCustomToolLinks(): CustomToolLink[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TOOLS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CustomToolLink =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.url === 'string' &&
          sanitizeExternalUrl(item.url) !== null
      )
      .map((item) => ({
        id: item.id,
        name: item.name.slice(0, 32),
        url: sanitizeExternalUrl(item.url)!,
        category: item.category === 'video' || item.category === 'photo' ? item.category : 'ai',
      }));
  } catch {
    return [];
  }
}

export const DocumentaryBrollModal: React.FC<DocumentaryBrollModalProps> = ({
  isOpen,
  onClose,
  duration,
  currentTime,
  aspectRatio = '16:9',
  projectTheme = 'viral-retention',
  editingBroll = null,
  initialTranscript = '',
  initialAccentColor = '',
  onAddBrolls,
  onUpdateBroll,
}) => {
  const isEditing = Boolean(editingBroll);
  const [activeTab, setActiveTab] = useState<'ai' | 'manual' | 'prompts'>('ai');
  const [brollSourceType, setBrollSourceType] = useState<'documentary' | 'media'>('documentary');
  const [editAsDocumentary, setEditAsDocumentary] = useState<boolean>(true);
  const [simpleCategory, setSimpleCategory] = useState<string>('tech');

  // --- AI Tab State ---
  const [topicOrScript, setTopicOrScript] = useState(AI_PRESETS[0].text);
  const [clipCount, setClipCount] = useState<number>(4);
  const [aiDisplayMode, setAiDisplayMode] = useState<'cutaway' | 'overlay'>('cutaway');
  const [replaceExisting, setReplaceExisting] = useState<boolean>(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // --- Manual / Edit Tab State ---
  const [template, setTemplate] = useState<DocumentaryBrollTemplate>('newspaper-highlight');
  const [displayMode, setDisplayMode] = useState<'cutaway' | 'overlay'>('cutaway');
  const [overlayPosition, setOverlayPosition] = useState<BrollOverlayPosition>('top-right');
  const [overlayScale, setOverlayScale] = useState<number>(0.62);
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.96);
  const [accentColor, setAccentColor] = useState<string>('#facc15');
  const [startSec, setStartSec] = useState<number>(Number(currentTime.toFixed(1)));
  const [clipDuration, setClipDuration] = useState<number>(3.5);
  const [transitionIn, setTransitionIn] = useState<TransitionType>('none');
  const [transitionDuration, setTransitionDuration] = useState<number>(0.36);
  const [sfxType, setSfxType] = useState<SfxType>('none');
  const [sfxAutoSync, setSfxAutoSync] = useState<boolean>(true);
  const [sfxVolume, setSfxVolume] = useState<number>(0.75);
  const [headline, setHeadline] = useState('70% Bisnis F&B Tutup di Tahun Pertama');
  const [subheadline, setSubheadline] = useState('Bukan karena produknya jelek, tapi salah hitung cashflow');
  const [stampText, setStampText] = useState('FAKTA');

  // Newspaper fields
  const [sourceName, setSourceName] = useState('BISNIS INSIGHT • 2026');
  const [bodyText, setBodyText] = useState(
    'Riset terbaru menunjukkan biaya sewa dan diskon agresif menggerus margin bersih hingga minus 18% dalam enam bulan pertama operasional.'
  );
  const [highlightPhrase, setHighlightPhrase] = useState('margin bersih hingga minus 18%');

  // Chart fields
  const [chartStyle, setChartStyle] = useState<'line' | 'bar'>('line');
  const [chartUnit, setChartUnit] = useState('%');
  const [trendLabel, setTrendLabel] = useState('+245%');
  const [isPositiveTrend, setIsPositiveTrend] = useState(true);
  const [chartDataInput, setChartDataInput] = useState('2022:35, 2023:62, 2024:98, 2025:165, 2026:245');

  // Counter fields
  const [counterPrefix, setCounterPrefix] = useState('Rp ');
  const [counterTarget, setCounterTarget] = useState<number>(150);
  const [counterSuffix, setCounterSuffix] = useState(' Miliar');
  const [counterPointsInput, setCounterPointsInput] = useState(
    'Margin Bersih 22%, Skala Nasional, Tanpa Bakar Uang'
  );

  // Timeline / VS / Pros-Cons fields
  const [timelineMode, setTimelineMode] = useState<'vs' | 'timeline' | 'pros-cons'>('vs');
  const [vsLeftTitle, setVsLeftTitle] = useState('CARA LAMA');
  const [vsLeftInput, setVsLeftInput] = useState('Bakar uang diskon, Andalkan viral sesaat, Margin tipis');
  const [vsRightTitle, setVsRightTitle] = useState('CARA CERDAS');
  const [vsRightInput, setVsRightInput] = useState('Unit economics sehat, Repeat order tinggi, Profit compounding');
  const [timelineRaw, setTimelineRaw] = useState(
    '2021|Mulai Rintis|Validasi pasar modal kecil\n2023|Scale Up|Ekspansi ke 12 kota besar\n2026|Market Leader|Profit stabil dan dominasi pasar'
  );

  // Chat Pop-Up fields
  const [chatContactName, setChatContactName] = useState('Founder Coffee Shop');
  const [chatStatus, setChatStatus] = useState('Online · mengetik...');
  const [chatMessages, setChatMessages] = useState<DocumentaryChatMessage[]>(DEFAULT_CHAT_MESSAGES);

  // Social Post / Quote Tweet fields
  const [socialAuthor, setSocialAuthor] = useState('Raka Pratama');
  const [socialHandle, setSocialHandle] = useState('@rakapratama');
  const [socialLikes, setSocialLikes] = useState('24,8K');
  const [socialReposts, setSocialReposts] = useState('4,2K');
  const [socialReplies, setSocialReplies] = useState('892');

  // Google Search fields
  const [searchSuggestionsRaw, setSearchSuggestionsRaw] = useState(
    'kenapa 70% bisnis baru gagal di tahun pertama?\ncara hitung margin bersih & HPP yang benar\nstrategi retensi pelanggan tanpa bakar uang'
  );

  // Checklist Steps fields
  const [checklistMode, setChecklistMode] = useState<'check' | 'warning'>('check');
  const [checklistItemsRaw, setChecklistItemsRaw] = useState(
    'Margin bersih minimal 20% setelah semua biaya\nDana darurat operasional aman minimal 6 bulan\nRepeat order pelanggan di atas 40% per kuartal\nSOP tim berjalan rapi tanpa harus diawasi terus'
  );

  // Dashboard Mockup UI fields
  const [dashboardDomain, setDashboardDomain] = useState('app.analytics.io/revenue');
  const [dashboardMetricLabel, setDashboardMetricLabel] = useState('Net Revenue Bulanan');
  const [dashboardMetricValue, setDashboardMetricValue] = useState('Rp 1,42M');
  const [dashboardDelta, setDashboardDelta] = useState('+38.4%');
  const [dashboardKpisRaw, setDashboardKpisRaw] = useState(
    'Conversion:6.8%, Repeat Order:54%, Net Margin:27.5%'
  );

  // Notification Pop-Up fields
  const [notifAppName, setNotifAppName] = useState('PAYMENT ALERT');
  const [notifTimeLabel, setNotifTimeLabel] = useState('Baru saja');
  const [notifBadgeText, setNotifBadgeText] = useState('Rp');

  // Donut Progress fields
  const [donutPercent, setDonutPercent] = useState<number>(78);
  const [donutCenterLabel, setDonutCenterLabel] = useState('REPEAT ORDER');
  const [donutLegendRaw, setDonutLegendRaw] = useState('Pelanggan Lama:78%, Pelanggan Baru:22%');

  // Definition Card fields
  const [defPhonetic, setDefPhonetic] = useState('/ˈlev.ər.ɪdʒ/');
  const [defCategory, setDefCategory] = useState('KATA BENDA · BISNIS');
  const [defExample, setDefExample] = useState(
    '“Satu video edukasi yang tepat bisa bekerja menjual 24 jam nonstop.”'
  );

  // Step Progress fields
  const [stepCurrent, setStepCurrent] = useState<number>(2);
  const [stepTotal, setStepTotal] = useState<number>(4);
  const [stepLabelsRaw, setStepLabelsRaw] = useState('Riset, Hook, B-Roll, CTA');

  // Browser Scroll fields
  const [browserUrl, setBrowserUrl] = useState('https://riset.bisnis.id/studi-retensi-video-2026');
  const [browserSectionsRaw, setBrowserSectionsRaw] = useState(
    'Analisis terhadap 12.400 video pendek edukasi menunjukkan perubahan pola konsumsi penonton yang drastis dalam 12 bulan terakhir.\nVideo yang menyisipkan visual B-Roll dinamis setiap 4–6 detik mencatat retensi naik hingga 2,8x dibanding video talking-head statis.\nSelain visual, transisi rapi dan struktur naskah berbasis bukti data terbukti meningkatkan rasio simpan sebesar 64%.'
  );

  // Custom Photo / Screenshot Upload (used by photo-cutout, newspaper-highlight, quote-tweet)
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string>('');
  const imageInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [previewImgEl, setPreviewImgEl] = useState<HTMLImageElement | null>(null);

  // Custom Uploaded Video / Image B-Roll (from Google Flow / Gemini / Stock)
  const [customMediaKind, setCustomMediaKind] = useState<'video' | 'image' | null>(null);
  const [customMediaUrl, setCustomMediaUrl] = useState<string>('');
  const [customMediaId, setCustomMediaId] = useState<string | undefined>(undefined);
  const [customMediaName, setCustomMediaName] = useState<string>('');
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [customMediaError, setCustomMediaError] = useState<string | null>(null);
  const [customMediaImgEl, setCustomMediaImgEl] = useState<HTMLImageElement | null>(null);
  const customMediaInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  // Google Flow (Veo) & Gemini Prompt Generator Tab State
  const [promptMood, setPromptMood] = useState<BrollVisualMoodId>('cinematic_dark');
  const [promptCamera, setPromptCamera] = useState<BrollCameraMotionId>('dolly_in');
  const [promptCustomNote, setPromptCustomNote] = useState<string>('');
  const [aiEnrichedPrompts, setAiEnrichedPrompts] = useState<GeneratedBrollPrompts | null>(null);
  const [isEnrichingPrompts, setIsEnrichingPrompts] = useState<boolean>(false);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'flow' | 'gemini' | 'stock' | null>(null);

  // User-customizable favorite Photo / Video / AI tool links (saved in localStorage)
  const [customTools, setCustomTools] = useState<CustomToolLink[]>(() => loadCustomToolLinks());
  const [showAddToolForm, setShowAddToolForm] = useState<boolean>(false);
  const [newToolName, setNewToolName] = useState<string>('');
  const [newToolUrl, setNewToolUrl] = useState<string>('');
  const [newToolCategory, setNewToolCategory] = useState<'ai' | 'video' | 'photo'>('photo');
  const [newToolError, setNewToolError] = useState<string | null>(null);

  const persistCustomTools = (next: CustomToolLink[]) => {
    setCustomTools(next);
    try {
      localStorage.setItem(CUSTOM_TOOLS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleAddCustomTool = (preset?: Omit<CustomToolLink, 'id'>) => {
    const name = (preset ? preset.name : newToolName).trim();
    const rawUrl = (preset ? preset.url : newToolUrl).trim();
    const category = preset ? preset.category : newToolCategory;

    if (!name) {
      setNewToolError('Isi nama tool dulu (misal: Canva atau Photopea).');
      return;
    }
    const safeUrl = sanitizeExternalUrl(rawUrl);
    if (!safeUrl) {
      setNewToolError('Masukkan alamat web yang valid (misal: canva.com atau https://...).');
      return;
    }
    const exists = customTools.some(
      (t) => t.url.replace(/\/+$/, '').toLowerCase() === safeUrl.replace(/\/+$/, '').toLowerCase()
    );
    if (exists) {
      setNewToolError('Link tersebut sudah ada di daftar favoritmu.');
      return;
    }

    const created: CustomToolLink = {
      id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.slice(0, 32),
      url: safeUrl,
      category,
    };
    persistCustomTools([...customTools, created]);
    setNewToolName('');
    setNewToolUrl('');
    setNewToolError(null);
    if (!preset) setShowAddToolForm(false);
  };

  const handleRemoveCustomTool = (id: string) => {
    persistCustomTools(customTools.filter((t) => t.id !== id));
  };

  // Live Preview Playback State
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);
  const [previewLoop, setPreviewLoop] = useState<boolean>(true);
  const [previewElapsed, setPreviewElapsed] = useState<number>(1.4);
  const previewElapsedRef = useRef<number>(1.4);

  // Hydrate form whenever modal opens or editingBroll changes
  useEffect(() => {
    if (!isOpen) {
      setIsPreviewPlaying(false);
      return;
    }
    setErrorMsg(null);
    setCustomMediaError(null);
    setPromptError(null);
    setAiEnrichedPrompts(null);
    setIsPreviewPlaying(false);

    if (editingBroll) {
      setActiveTab('manual');
      const durVal = Number(Math.max(0.5, editingBroll.duration || 3.5).toFixed(1));
      setStartSec(Number((editingBroll.startSec || 0).toFixed(1)));
      setClipDuration(durVal);
      setTransitionIn(editingBroll.transitionIn || 'none');
      setTransitionDuration(editingBroll.transitionDuration ?? 0.36);
      setSfxType(editingBroll.sfxType || 'none');
      setSfxAutoSync(editingBroll.sfxAutoSync ?? true);
      setSfxVolume(editingBroll.sfxVolume ?? 0.75);
      const initialPreviewSec = Number(Math.min(1.6, Math.max(0.8, durVal * 0.5)).toFixed(2));
      previewElapsedRef.current = initialPreviewSec;
      setPreviewElapsed(initialPreviewSec);
      setSimpleCategory(editingBroll.category || 'tech');

      const mg = editingBroll.motionGraphic;
      const savedOverlay = editingBroll.overlayLayout;
      if (savedOverlay) {
        setDisplayMode(savedOverlay.mode || 'cutaway');
        setOverlayPosition(savedOverlay.position || 'top-right');
        setOverlayScale(
          typeof savedOverlay.scale === 'number' && Number.isFinite(savedOverlay.scale)
            ? savedOverlay.scale
            : 0.62
        );
        setOverlayOpacity(
          typeof savedOverlay.opacity === 'number' && Number.isFinite(savedOverlay.opacity)
            ? savedOverlay.opacity
            : 0.96
        );
      } else {
        setOverlayPosition('center');
        setOverlayScale(0.68);
        setOverlayOpacity(1.0);
      }

      if (editingBroll.type === 'documentary' && mg) {
        setEditAsDocumentary(true);
        setBrollSourceType('documentary');
        setTemplate(mg.template || 'newspaper-highlight');
        if (!savedOverlay) {
          setDisplayMode(mg.displayMode || 'cutaway');
        }
        setAccentColor(mg.accentColor || '#facc15');
        setHeadline(mg.headline || editingBroll.title || '');
        setSubheadline(mg.subheadline || '');
        setStampText(mg.stampText || '');
        setSourceName(mg.sourceName || 'BISNIS INSIGHT • 2026');
        setBodyText(mg.bodyText || '');
        setHighlightPhrase(mg.highlightPhrase || '');
        setChartStyle(mg.chartStyle || 'line');
        setChartUnit(mg.chartUnit || '%');
        setTrendLabel(mg.trendLabel || '');
        setIsPositiveTrend(mg.isPositiveTrend ?? true);
        if (mg.dataPoints && mg.dataPoints.length >= 2) {
          setChartDataInput(mg.dataPoints.map((p) => `${p.label}:${p.value}`).join(', '));
        }
        setCounterPrefix(mg.counterPrefix ?? '');
        setCounterTarget(
          typeof mg.counterTarget === 'number' && Number.isFinite(mg.counterTarget)
            ? mg.counterTarget
            : 100
        );
        setCounterSuffix(mg.counterSuffix ?? '');
        setCounterPointsInput((mg.counterPoints || []).join(', '));
        setTimelineMode(mg.timelineMode || 'vs');
        setVsLeftTitle(mg.vsLeftTitle || 'SEBELUM');
        setVsLeftInput((mg.vsLeftPoints || []).join(', '));
        setVsRightTitle(mg.vsRightTitle || 'SESUDAH');
        setVsRightInput((mg.vsRightPoints || []).join(', '));
        if (mg.timelineItems && mg.timelineItems.length > 0) {
          setTimelineRaw(
            mg.timelineItems.map((it) => `${it.label}|${it.title}|${it.desc}`).join('\n')
          );
        }
        setChatContactName(mg.chatContactName || 'Founder Coffee Shop');
        setChatStatus(mg.chatStatus || 'Online · mengetik...');
        if (mg.chatMessages && mg.chatMessages.length > 0) {
          setChatMessages(mg.chatMessages);
        } else {
          setChatMessages(DEFAULT_CHAT_MESSAGES);
        }
        setSocialAuthor(mg.socialAuthor || 'Raka Pratama');
        setSocialHandle(mg.socialHandle || '@rakapratama');
        setSocialLikes(mg.socialLikes || '24,8K');
        setSocialReposts(mg.socialReposts || '4,2K');
        setSocialReplies(mg.socialReplies || '892');
        if (mg.searchSuggestions && mg.searchSuggestions.length > 0) {
          setSearchSuggestionsRaw(mg.searchSuggestions.join('\n'));
        }
        setChecklistMode(mg.checklistMode || 'check');
        if (mg.checklistItems && mg.checklistItems.length > 0) {
          setChecklistItemsRaw(mg.checklistItems.join('\n'));
        }
        setDashboardDomain(mg.dashboardDomain || 'app.analytics.io/revenue');
        setDashboardMetricLabel(mg.dashboardMetricLabel || mg.headline || 'Net Revenue Bulanan');
        setDashboardMetricValue(mg.dashboardMetricValue || 'Rp 1,42M');
        setDashboardDelta(mg.dashboardDelta || '+38.4%');
        if (mg.dashboardKpis && mg.dashboardKpis.length > 0) {
          setDashboardKpisRaw(mg.dashboardKpis.map((k) => `${k.label}:${k.value}`).join(', '));
        }
        setNotifAppName(mg.notifAppName || 'PAYMENT ALERT');
        setNotifTimeLabel(mg.notifTimeLabel || 'Baru saja');
        setNotifBadgeText(mg.notifBadgeText || 'Rp');
        setDonutPercent(
          typeof mg.donutPercent === 'number' && Number.isFinite(mg.donutPercent)
            ? mg.donutPercent
            : 78
        );
        setDonutCenterLabel(mg.donutCenterLabel || 'REPEAT ORDER');
        if (mg.donutLegendItems && mg.donutLegendItems.length > 0) {
          setDonutLegendRaw(mg.donutLegendItems.map((it) => `${it.label}:${it.value}`).join(', '));
        }
        setDefPhonetic(mg.defPhonetic || '/ˈlev.ər.ɪdʒ/');
        setDefCategory(mg.defCategory || 'KATA BENDA · BISNIS');
        setDefExample(mg.defExample || '');
        setStepCurrent(
          typeof mg.stepCurrent === 'number' && Number.isFinite(mg.stepCurrent)
            ? mg.stepCurrent
            : 2
        );
        setStepTotal(
          typeof mg.stepTotal === 'number' && Number.isFinite(mg.stepTotal) ? mg.stepTotal : 4
        );
        if (mg.stepLabels && mg.stepLabels.length > 0) {
          setStepLabelsRaw(mg.stepLabels.join(', '));
        }
        setBrowserUrl(mg.browserUrl || 'https://riset.bisnis.id/studi-retensi-video-2026');
        if (mg.browserSections && mg.browserSections.length > 0) {
          setBrowserSectionsRaw(mg.browserSections.join('\n'));
        }
        setUploadedImageUrl(mg.imageUrl || editingBroll.url || '');
        setCustomMediaKind(null);
        setCustomMediaUrl('');
        setCustomMediaId(undefined);
        setCustomMediaName('');
      } else if (editingBroll.type === 'video' || editingBroll.type === 'image') {
        setEditAsDocumentary(true);
        setBrollSourceType('media');
        setHeadline(editingBroll.title || 'B-Roll Media');
        setCustomMediaKind(editingBroll.type);
        setCustomMediaUrl(editingBroll.url || '');
        setCustomMediaId(editingBroll.mediaId);
        setCustomMediaName(editingBroll.mediaFileName || editingBroll.title || 'Media B-Roll');
        if (!savedOverlay) {
          setDisplayMode('cutaway');
        }
      } else {
        // Legacy Procedural B-Roll clip
        setEditAsDocumentary(false);
        setBrollSourceType('documentary');
        setHeadline(editingBroll.title || 'B-Roll Visual');
        setUploadedImageUrl(editingBroll.url || '');
      }
    } else {
      setEditAsDocumentary(true);
      setBrollSourceType('documentary');
      setStartSec(Number(currentTime.toFixed(1)));
      setTransitionIn('none');
      setTransitionDuration(0.36);
      setSfxType('none');
      setSfxAutoSync(true);
      setSfxVolume(0.75);
      setOverlayPosition('top-right');
      setOverlayScale(0.62);
      setOverlayOpacity(0.96);
      setCustomMediaKind(null);
      setCustomMediaUrl('');
      setCustomMediaId(undefined);
      setCustomMediaName('');
      previewElapsedRef.current = 1.4;
      setPreviewElapsed(1.4);
      if (initialTranscript && initialTranscript.trim().length > 0) {
        setTopicOrScript(initialTranscript.trim());
        setActiveTab('ai');
      }
      if (initialAccentColor && /^#[0-9a-fA-F]{6}$/.test(initialAccentColor.trim())) {
        setAccentColor(initialAccentColor.trim());
      }
    }
  }, [isOpen, editingBroll, currentTime, initialTranscript, initialAccentColor]);

  // Load image element for documentary live preview canvas
  useEffect(() => {
    if (!uploadedImageUrl) {
      setPreviewImgEl(null);
      return;
    }
    const img = new Image();
    if (!uploadedImageUrl.startsWith('data:') && !uploadedImageUrl.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => setPreviewImgEl(img);
    img.onerror = () => setPreviewImgEl(null);
    img.src = uploadedImageUrl;
  }, [uploadedImageUrl]);

  // Load image element for uploaded custom image B-Roll live preview canvas
  useEffect(() => {
    if (customMediaKind !== 'image' || !customMediaUrl) {
      setCustomMediaImgEl(null);
      return;
    }
    const img = new Image();
    if (!customMediaUrl.startsWith('data:') && !customMediaUrl.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => setCustomMediaImgEl(img);
    img.onerror = () => setCustomMediaImgEl(null);
    img.src = customMediaUrl;
  }, [customMediaKind, customMediaUrl]);

  // Build live DocumentaryBrollConfig from current form fields
  const liveConfig: DocumentaryBrollConfig = useMemo(() => {
    const parsedTimeline: DocumentaryTimelineItem[] = timelineRaw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 3)
      .map((line, i) => {
        const [label, title, desc] = line.split('|').map((s) => s.trim());
        return {
          label: label || `FASE ${i + 1}`,
          title: title || 'Tonggak Utama',
          desc: desc || '',
        };
      });

    return {
      template,
      displayMode,
      accentColor,
      headline: headline.trim() || 'SOROTAN UTAMA',
      subheadline: subheadline.trim(),
      sourceName: sourceName.trim(),
      bodyText: bodyText.trim(),
      highlightPhrase: highlightPhrase.trim(),
      stampText: stampText.trim(),
      chartStyle,
      chartUnit: chartUnit.trim(),
      trendLabel: trendLabel.trim(),
      isPositiveTrend,
      dataPoints: parseChartPoints(chartDataInput),
      counterPrefix,
      counterTarget: Number.isFinite(Number(counterTarget)) ? Number(counterTarget) : 100,
      counterSuffix,
      counterPoints: counterPointsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3),
      timelineMode,
      timelineItems: parsedTimeline,
      vsLeftTitle: vsLeftTitle.trim() || 'SEBELUM',
      vsLeftPoints: vsLeftInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3),
      vsRightTitle: vsRightTitle.trim() || 'SESUDAH',
      vsRightPoints: vsRightInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3),
      chatContactName: chatContactName.trim() || 'Founder Coffee Shop',
      chatStatus: chatStatus.trim() || 'Online',
      chatMessages: chatMessages
        .filter((m) => m.text.trim().length > 0)
        .slice(0, 4)
        .map((m) => ({
          sender: m.sender,
          text: m.text.trim(),
          time: m.time?.trim() || undefined,
        })),
      socialAuthor: socialAuthor.trim() || 'Raka Pratama',
      socialHandle: socialHandle.trim() || '@rakapratama',
      socialLikes: socialLikes.trim() || '24,8K',
      socialReposts: socialReposts.trim() || '4,2K',
      socialReplies: socialReplies.trim() || '892',
      searchSuggestions: searchSuggestionsRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3),
      checklistMode,
      checklistItems: checklistItemsRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4),
      dashboardDomain: dashboardDomain.trim() || 'app.analytics.io/revenue',
      dashboardMetricLabel: dashboardMetricLabel.trim() || headline.trim() || 'Net Revenue Bulanan',
      dashboardMetricValue: dashboardMetricValue.trim() || 'Rp 1,42M',
      dashboardDelta: dashboardDelta.trim() || '+38.4%',
      dashboardKpis: dashboardKpisRaw
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .slice(0, 3)
        .map((part) => {
          const [lbl, val] = part.split(':').map((s) => s.trim());
          return { label: lbl || 'KPI', value: val || '-' };
        }),
      notifAppName: notifAppName.trim() || 'PAYMENT ALERT',
      notifTimeLabel: notifTimeLabel.trim() || 'Baru saja',
      notifBadgeText: notifBadgeText.trim() || 'Rp',
      donutPercent: Math.max(0, Math.min(100, Number.isFinite(Number(donutPercent)) ? Number(donutPercent) : 78)),
      donutCenterLabel: donutCenterLabel.trim() || 'SCORE',
      donutLegendItems: donutLegendRaw
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .slice(0, 3)
        .map((part) => {
          const [lbl, val] = part.split(':').map((s) => s.trim());
          return { label: lbl || 'Item', value: val || '-' };
        }),
      defPhonetic: defPhonetic.trim(),
      defCategory: defCategory.trim() || 'KATA BENDA · GLOSARIUM',
      defExample: defExample.trim(),
      stepCurrent: Math.max(1, Math.min(8, Math.round(Number(stepCurrent) || 1))),
      stepTotal: Math.max(2, Math.min(8, Math.round(Number(stepTotal) || 4))),
      stepLabels: stepLabelsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8),
      browserUrl: browserUrl.trim() || 'https://riset.bisnis.id/laporan-2026',
      browserSections: browserSectionsRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4),
      imageUrl: uploadedImageUrl || undefined,
    };
  }, [
    template,
    displayMode,
    accentColor,
    headline,
    subheadline,
    sourceName,
    bodyText,
    highlightPhrase,
    stampText,
    chartStyle,
    chartUnit,
    trendLabel,
    isPositiveTrend,
    chartDataInput,
    counterPrefix,
    counterTarget,
    counterSuffix,
    counterPointsInput,
    timelineMode,
    timelineRaw,
    vsLeftTitle,
    vsLeftInput,
    vsRightTitle,
    vsRightInput,
    chatContactName,
    chatStatus,
    chatMessages,
    socialAuthor,
    socialHandle,
    socialLikes,
    socialReposts,
    socialReplies,
    searchSuggestionsRaw,
    checklistMode,
    checklistItemsRaw,
    dashboardDomain,
    dashboardMetricLabel,
    dashboardMetricValue,
    dashboardDelta,
    dashboardKpisRaw,
    notifAppName,
    notifTimeLabel,
    notifBadgeText,
    donutPercent,
    donutCenterLabel,
    donutLegendRaw,
    defPhonetic,
    defCategory,
    defExample,
    stepCurrent,
    stepTotal,
    stepLabelsRaw,
    browserUrl,
    browserSectionsRaw,
    uploadedImageUrl,
  ]);

  const liveOverlayLayout: BrollOverlayLayout = useMemo(
    () => ({
      mode: displayMode,
      position: overlayPosition,
      scale: overlayScale,
      opacity: displayMode === 'overlay' ? overlayOpacity : 1,
    }),
    [displayMode, overlayPosition, overlayScale, overlayOpacity]
  );

  // Instant local prompts (always up-to-date even before clicking "Perkaya via AI")
  const localPrompts = useMemo(
    () =>
      buildLocalBrollPrompts({
        topic: topicOrScript.slice(0, 120),
        headline,
        subheadline,
        durationSec: clipDuration,
        aspectRatio,
        mood: promptMood,
        cameraMotion: promptCamera,
        customVisualNote: promptCustomNote,
        displayMode,
      }),
    [
      topicOrScript,
      headline,
      subheadline,
      clipDuration,
      aspectRatio,
      promptMood,
      promptCamera,
      promptCustomNote,
      displayMode,
    ]
  );

  const activePrompts = aiEnrichedPrompts || localPrompts;

  const previewTotalDur = Math.max(1.5, Number(clipDuration) || 3.5);

  // Keep previewElapsed clamped if clipDuration shrinks
  useEffect(() => {
    if (previewElapsedRef.current > previewTotalDur) {
      previewElapsedRef.current = previewTotalDur;
      setPreviewElapsed(previewTotalDur);
    }
  }, [previewTotalDur]);

  // Sync hidden preview <video> when custom video B-Roll is active
  useEffect(() => {
    const pv = previewVideoRef.current;
    if (!pv || brollSourceType !== 'media' || customMediaKind !== 'video' || !customMediaUrl) {
      return;
    }
    if (isPreviewPlaying) {
      pv.play().catch(() => {});
    } else {
      pv.pause();
      if (pv.readyState >= 1 && Number.isFinite(pv.duration) && pv.duration > 0.1) {
        const target = previewElapsed % pv.duration;
        if (Math.abs(pv.currentTime - target) > 0.06) {
          try {
            pv.currentTime = target;
          } catch {
            // ignore
          }
        }
      }
    }
  }, [brollSourceType, customMediaKind, customMediaUrl, isPreviewPlaying, previewElapsed]);

  // 60 FPS animation loop when user clicks Play Preview
  useEffect(() => {
    if (!isOpen || activeTab !== 'manual' || !editAsDocumentary || !isPreviewPlaying) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      let next = previewElapsedRef.current + dt;

      if (next >= previewTotalDur) {
        if (previewLoop) {
          next = next % previewTotalDur;
        } else {
          previewElapsedRef.current = previewTotalDur;
          setPreviewElapsed(previewTotalDur);
          setIsPreviewPlaying(false);
          return;
        }
      }

      previewElapsedRef.current = next;
      setPreviewElapsed(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, activeTab, editAsDocumentary, isPreviewPlaying, previewLoop, previewTotalDur]);

  // Draw live preview whenever fields or previewElapsed change in Manual / Edit mode
  useEffect(() => {
    if (!isOpen || activeTab !== 'manual' || !editAsDocumentary) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle simulated footage backdrop behind overlay mode so user clearly sees floating PIP position & opacity
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#1e2533');
    bgGrad.addColorStop(0.55, '#131823');
    bgGrad.addColorStop(1, '#0b0e15');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (displayMode === 'overlay') {
      // Subtle stylized presenter silhouette hint so overlay placement is immediately obvious
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.42, Math.min(w, h) * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.78, Math.min(w, h) * 0.28, Math.min(w, h) * 0.24, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.font = `600 ${Math.max(9, Math.round(Math.min(w, h) * 0.032))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Area Video Utama', w / 2, h - 10);
      ctx.restore();
    }

    const previewT = Math.max(0, Math.min(previewTotalDur, previewElapsed));
    const previewTrans = computeTransitionTransform(
      transitionIn,
      previewT,
      transitionDuration,
      w,
      h
    );

    if (brollSourceType === 'media') {
      const pv = previewVideoRef.current;
      const hasVid = Boolean(
        customMediaKind === 'video' && pv && pv.readyState >= 2 && pv.videoWidth > 0
      );
      const hasImg = Boolean(
        customMediaKind === 'image' && customMediaImgEl && customMediaImgEl.complete && customMediaImgEl.naturalWidth > 0
      );

      ctx.save();
      if (previewTrans.active) {
        ctx.translate(w / 2 + previewTrans.tx, h / 2 + previewTrans.ty);
        ctx.scale(previewTrans.scale, previewTrans.scale);
        ctx.translate(-w / 2, -h / 2);
      }

      if (hasVid && pv) {
        ctx.save();
        ctx.globalAlpha = (displayMode === 'overlay' ? overlayOpacity : 1) * previewTrans.alpha;
        if (displayMode === 'overlay') {
          const rect = computeBrollOverlayRect(w, h, liveOverlayLayout, pv.videoWidth / pv.videoHeight);
          const radius = Math.max(8, Math.round(Math.min(rect.w, rect.h) * 0.06));
          ctx.beginPath();
          ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
          ctx.clip();
          const ratio = Math.max(rect.w / pv.videoWidth, rect.h / pv.videoHeight);
          const dw = pv.videoWidth * ratio;
          const dh = pv.videoHeight * ratio;
          ctx.drawImage(pv, rect.x + (rect.w - dw) / 2, rect.y + (rect.h - dh) / 2, dw, dh);
          ctx.restore();
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
          ctx.stroke();
        } else {
          const ratio = Math.max(w / pv.videoWidth, h / pv.videoHeight);
          const dw = pv.videoWidth * ratio;
          const dh = pv.videoHeight * ratio;
          ctx.drawImage(pv, (w - dw) / 2, (h - dh) / 2, dw, dh);
          ctx.restore();
        }
      } else if (hasImg && customMediaImgEl) {
        ctx.save();
        ctx.globalAlpha = (displayMode === 'overlay' ? overlayOpacity : 1) * previewTrans.alpha;
        if (displayMode === 'overlay') {
          const rect = computeBrollOverlayRect(
            w,
            h,
            liveOverlayLayout,
            customMediaImgEl.naturalWidth / customMediaImgEl.naturalHeight
          );
          const radius = Math.max(8, Math.round(Math.min(rect.w, rect.h) * 0.06));
          ctx.beginPath();
          ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
          ctx.clip();
          const ratio = Math.max(rect.w / customMediaImgEl.naturalWidth, rect.h / customMediaImgEl.naturalHeight);
          const dw = customMediaImgEl.naturalWidth * ratio;
          const dh = customMediaImgEl.naturalHeight * ratio;
          ctx.drawImage(customMediaImgEl, rect.x + (rect.w - dw) / 2, rect.y + (rect.h - dh) / 2, dw, dh);
          ctx.restore();
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
          ctx.stroke();
        } else {
          const ratio = Math.max(w / customMediaImgEl.naturalWidth, h / customMediaImgEl.naturalHeight);
          const dw = customMediaImgEl.naturalWidth * ratio;
          const dh = customMediaImgEl.naturalHeight * ratio;
          ctx.drawImage(customMediaImgEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
          ctx.restore();
        }
      } else {
        // Placeholder card showing target floating/cutaway box before user uploads file
        const rect =
          displayMode === 'overlay'
            ? computeBrollOverlayRect(w, h, liveOverlayLayout, 16 / 9)
            : { x: 14, y: 14, w: w - 28, h: h - 28 };
        ctx.save();
        ctx.globalAlpha = displayMode === 'overlay' ? overlayOpacity : 1;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#38bdf8';
        ctx.font = `700 ${Math.max(11, Math.round(Math.min(rect.w, rect.h) * 0.085))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Unggah Video / Gambar B-Roll', rect.x + rect.w / 2, rect.y + rect.h / 2);
        ctx.restore();
      }
      ctx.restore();
      if (previewTrans.active) {
        drawTransitionOverlay(ctx, transitionIn, previewT, transitionDuration, w, h);
      }
      return;
    }

    ctx.save();
    if (previewTrans.active) {
      ctx.translate(w / 2 + previewTrans.tx, h / 2 + previewTrans.ty);
      ctx.scale(previewTrans.scale, previewTrans.scale);
      ctx.translate(-w / 2, -h / 2);
    }
    renderDocumentaryBroll(
      ctx,
      liveConfig,
      previewT,
      previewTotalDur,
      w,
      h,
      previewImgEl,
      false,
      displayMode === 'overlay' ? liveOverlayLayout : undefined,
      projectTheme
    );
    ctx.restore();
    if (previewTrans.active) {
      drawTransitionOverlay(ctx, transitionIn, previewT, transitionDuration, w, h);
    }
  }, [
    isOpen,
    activeTab,
    editAsDocumentary,
    brollSourceType,
    displayMode,
    overlayOpacity,
    liveConfig,
    liveOverlayLayout,
    previewElapsed,
    previewTotalDur,
    previewImgEl,
    customMediaKind,
    customMediaUrl,
    customMediaImgEl,
    projectTheme,
    transitionIn,
    transitionDuration,
  ]);

  const handleTogglePreviewPlay = () => {
    if (!isPreviewPlaying) {
      if (previewElapsedRef.current >= previewTotalDur - 0.08) {
        previewElapsedRef.current = 0;
        setPreviewElapsed(0);
      }
      setIsPreviewPlaying(true);
    } else {
      setIsPreviewPlaying(false);
    }
  };

  const handleReplayPreview = () => {
    previewElapsedRef.current = 0;
    setPreviewElapsed(0);
    setIsPreviewPlaying(true);
    if (sfxType !== 'none') {
      playSfxLive(sfxType, sfxVolume);
    }
  };

  const handleScrubPreview = (val: number) => {
    const clamped = Math.max(0, Math.min(previewTotalDur, val));
    previewElapsedRef.current = clamped;
    setPreviewElapsed(clamped);
  };

  const handleSelectTemplate = (nextTemplate: DocumentaryBrollTemplate) => {
    setTemplate(nextTemplate);
    // Keep custom user headline when editing, otherwise adapt sample copy so preview looks authentic right away
    if (!isEditing && BUILTIN_DEFAULT_HEADLINES.has(headline.trim())) {
      if (nextTemplate === 'chat-bubble') {
        setHeadline('Percakapan Klien');
        setAccentColor('#4ade80');
        setStampText('REAL STORY');
      } else if (nextTemplate === 'quote-tweet') {
        setHeadline(
          'Konten bagus tanpa distribusi hanyalah buku harian. Fokus ke hook 3 detik pertama agar algoritma bekerja untukmu.'
        );
        setHighlightPhrase('hook 3 detik pertama');
        setAccentColor('#38bdf8');
        setStampText('VIRAL');
      } else if (nextTemplate === 'search-bar') {
        setHeadline('kenapa 70% bisnis baru gagal di tahun pertama?');
        setSubheadline(
          'Penyebab utama: cashflow tidak sehat, salah hitung HPP, dan bergantung pada diskon.'
        );
        setAccentColor('#facc15');
        setStampText('TRENDING');
      } else if (nextTemplate === 'checklist-steps') {
        setHeadline('Checklist Wajib Sebelum Scale Up');
        setSubheadline('Pastikan 4 fondasi ini aman sebelum tambah cabang');
        setAccentColor('#4ade80');
        setStampText('WAJIB CEK');
      } else if (nextTemplate === 'dashboard-mockup') {
        setHeadline('Analitik Retensi & Revenue');
        setSubheadline('Performa funnel otomatis 30 hari terakhir');
        setAccentColor('#38bdf8');
        setStampText('LIVE');
      } else if (nextTemplate === 'kinetic-quote') {
        setHeadline('Sistem yang rapi selalu mengalahkan kerja keras tanpa arah.');
        setHighlightPhrase('mengalahkan kerja keras');
        setSubheadline('Fokus bangun sistem yang bisa diukur setiap minggu');
        setSourceName('INSIGHT UTAMA');
        setDisplayMode('overlay');
        setAccentColor('#facc15');
        setStampText('CATAT INI');
      } else if (nextTemplate === 'notification-pop') {
        setHeadline('Pembayaran Masuk +Rp 4.850.000');
        setBodyText('Invoice #2026-089 berhasil dibayar otomatis lewat funnel landing page.');
        setNotifAppName('PAYMENT ALERT');
        setNotifTimeLabel('Baru saja');
        setNotifBadgeText('Rp');
        setDisplayMode('overlay');
        setOverlayPosition('top-center');
        setOverlayScale(0.78);
        setAccentColor('#4ade80');
        setStampText('');
      } else if (nextTemplate === 'donut-progress') {
        setHeadline('Rasio Retensi Pelanggan');
        setSubheadline('Kontribusi repeat order terhadap total omzet kuartal ini');
        setDonutPercent(78);
        setDonutCenterLabel('REPEAT ORDER');
        setAccentColor('#38bdf8');
        setStampText('DATA');
      } else if (nextTemplate === 'definition-card') {
        setHeadline('Leverage');
        setDefPhonetic('/ˈlev.ər.ɪdʒ/');
        setDefCategory('KATA BENDA · BISNIS');
        setBodyText(
          'Kemampuan melipatgandakan hasil tanpa harus melipatgandakan waktu dan tenaga secara langsung melalui sistem, teknologi, atau konten.'
        );
        setHighlightPhrase('melipatgandakan hasil');
        setDefExample('“Satu video edukasi yang tepat bisa bekerja menjual 24 jam nonstop.”');
        setAccentColor('#facc15');
        setStampText('GLOSARIUM');
      } else if (nextTemplate === 'step-progress') {
        setHeadline('Kunci Retensi di 3 Detik Pertama');
        setSubheadline('Buka video dengan konflik visual atau angka mengejutkan agar penonton berhenti scroll.');
        setStepCurrent(2);
        setStepTotal(4);
        setStepLabelsRaw('Riset, Hook, B-Roll, CTA');
        setDisplayMode('overlay');
        setOverlayPosition('top-center');
        setOverlayScale(0.76);
        setAccentColor('#a855f7');
        setStampText('');
      } else if (nextTemplate === 'browser-scroll') {
        setHeadline('Studi Retensi Video Pendek 2026');
        setSourceName('LAPORAN RISET 2026');
        setBrowserUrl('https://riset.bisnis.id/studi-retensi-video-2026');
        setHighlightPhrase('retensi naik hingga 2,8x');
        setAccentColor('#38bdf8');
        setStampText('VERIFIED');
      } else if (nextTemplate === 'newspaper-highlight') {
        setHeadline('70% Bisnis F&B Tutup di Tahun Pertama');
        setSubheadline('Bukan karena produknya jelek, tapi salah hitung cashflow');
        setHighlightPhrase('margin bersih hingga minus 18%');
        setAccentColor('#facc15');
        setStampText('FAKTA');
      }
    }
  };

  const handleUpdateChatMessage = (
    idx: number,
    patch: Partial<DocumentaryChatMessage>
  ) => {
    setChatMessages((prev) =>
      prev.map((msg, i) => (i === idx ? { ...msg, ...patch } : msg))
    );
  };

  const handleAddChatMessage = () => {
    setChatMessages((prev) => {
      if (prev.length >= 4) return prev;
      const lastSender = prev[prev.length - 1]?.sender || 'right';
      return [
        ...prev,
        {
          sender: lastSender === 'left' ? 'right' : 'left',
          text: 'Sip, langsung eksekusi hari ini!',
          time: '09:43',
        },
      ];
    });
  };

  const handleRemoveChatMessage = (idx: number) => {
    setChatMessages((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Upload custom Video (MP4/WebM from Google Flow/Veo) or Image (from Gemini) & persist in IndexedDB
  const handleCustomMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
    if (!isVideo && !isImage) {
      setCustomMediaError('Format tidak didukung. Pilih file video MP4/WebM atau gambar JPG/PNG/WebP.');
      return;
    }

    setIsUploadingMedia(true);
    setCustomMediaError(null);
    try {
      const mediaId = `broll-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await saveMediaBlob(mediaId, file, file.name);
      const objectUrl = URL.createObjectURL(file);

      setCustomMediaKind(isVideo ? 'video' : 'image');
      setCustomMediaUrl(objectUrl);
      setCustomMediaId(mediaId);
      setCustomMediaName(file.name);

      if (!isEditing && BUILTIN_DEFAULT_HEADLINES.has(headline.trim())) {
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 32);
        setHeadline(cleanName || (isVideo ? 'Video B-Roll Kustom' : 'Gambar B-Roll Kustom'));
      }

      if (isVideo) {
        const tempVid = document.createElement('video');
        tempVid.preload = 'metadata';
        tempVid.src = objectUrl;
        tempVid.onloadedmetadata = () => {
          if (Number.isFinite(tempVid.duration) && tempVid.duration > 0.8 && !isEditing) {
            const suggested = Number(Math.max(1.5, Math.min(8, tempVid.duration)).toFixed(1));
            setClipDuration(suggested);
          }
        };
      }
    } catch (err: any) {
      setCustomMediaError(err?.message || 'Gagal menyimpan file media B-Roll.');
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleEnrichPromptsWithAI = async () => {
    setIsEnrichingPrompts(true);
    setPromptError(null);
    try {
      const res = await requestEnrichedBrollPrompts({
        topic: topicOrScript.slice(0, 160),
        headline: headline.trim(),
        subheadline: subheadline.trim(),
        customVisualNote: promptCustomNote.trim(),
        mood: promptMood,
        cameraMotion: promptCamera,
        aspectRatio,
        durationSec: clipDuration,
        displayMode,
      });
      setAiEnrichedPrompts({
        flowVeoPrompt: res.flowVeoPrompt,
        geminiImagePrompt: res.geminiImagePrompt,
        stockKeywordsEn: res.stockKeywordsEn,
        visualDirectionId: res.visualDirectionId,
      });
    } catch (err: any) {
      setPromptError(err?.message || 'Gagal memperkaya prompt via AI.');
    } finally {
      setIsEnrichingPrompts(false);
    }
  };

  const handleCopyPromptText = async (
    text: string,
    field: 'flow' | 'gemini' | 'stock'
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
    } catch {
      // Fallback selection copy
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
    }
  };

  const handleGenerateAI = async () => {
    if (!topicOrScript.trim()) {
      setErrorMsg('Tuliskan topik atau potongan naskah video terlebih dahulu.');
      return;
    }
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const res = await generateDocumentaryBrolls({
        topicOrScript: topicOrScript.trim(),
        duration: Math.max(10, duration),
        clipCount,
        displayMode: aiDisplayMode,
      });
      if (!res.success || !res.brolls || res.brolls.length === 0) {
        throw new Error(res.error || 'AI tidak mengembalikan klip B-Roll.');
      }
      onAddBrolls(res.brolls, replaceExisting, res.summary);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membuat B-Roll AI. Coba lagi sebentar.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveOrInsertManual = () => {
    const safeStart = Math.max(0, Math.min(Math.max(0, duration - 0.5), Number(startSec) || 0));
    const safeDur = Math.max(0.5, Math.min(Math.max(10, duration), Number(clipDuration) || 3.5));

    // Handle Custom Uploaded Video / Image B-Roll (from Google Flow / Gemini / Local)
    if (brollSourceType === 'media') {
      if (!customMediaUrl || !customMediaKind) {
        setCustomMediaError('Pilih dan unggah file video (MP4/WebM) atau gambar (JPG/PNG) terlebih dahulu.');
        return;
      }

      const mediaItem: BrollItem = {
        id: isEditing && editingBroll ? editingBroll.id : `media-broll-${Date.now()}`,
        mediaId: customMediaId,
        mediaFileName: customMediaName || undefined,
        title: headline.trim().slice(0, 34) || customMediaName.replace(/\.[^.]+$/, '') || 'Media B-Roll',
        type: customMediaKind,
        url: customMediaUrl,
        startSec: safeStart,
        duration: safeDur,
        category: customMediaKind === 'video' ? 'video-broll' : 'image-broll',
        opacity: displayMode === 'overlay' ? overlayOpacity : 1,
        blendMode: 'source-over',
        overlayLayout: liveOverlayLayout,
        stockSearchQueryEn: activePrompts.stockKeywordsEn,
        transitionIn,
        transitionDuration,
        sfxType,
        sfxAutoSync,
        sfxVolume,
      };

      if (isEditing && editingBroll && onUpdateBroll) {
        onUpdateBroll(mediaItem);
        onClose();
        return;
      }

      onAddBrolls(
        [mediaItem],
        false,
        `Menambahkan B-Roll ${customMediaKind === 'video' ? 'video' : 'gambar'} (${displayMode === 'overlay' ? 'Overlay Mengambang' : 'Cutaway'}) di detik ${safeStart.toFixed(1)}s.`
      );
      onClose();
      return;
    }

    if (isEditing && editingBroll && onUpdateBroll) {
      if (!editAsDocumentary) {
        const updatedSimple: BrollItem = {
          ...editingBroll,
          title: headline.trim() || editingBroll.title,
          startSec: safeStart,
          duration: safeDur,
          category: simpleCategory,
          url: uploadedImageUrl || editingBroll.url,
          type: uploadedImageUrl && editingBroll.type === 'procedural' ? 'image' : editingBroll.type,
          transitionIn,
          transitionDuration,
          sfxType,
          sfxAutoSync,
          sfxVolume,
        };
        onUpdateBroll(updatedSimple);
        onClose();
        return;
      }

      const updatedDoc: BrollItem = {
        ...editingBroll,
        title: headline.trim().slice(0, 32) || 'B-Roll Dokumenter',
        type: 'documentary',
        url: uploadedImageUrl || '',
        mediaId: undefined,
        mediaFileName: undefined,
        startSec: safeStart,
        duration: safeDur,
        category: 'documentary',
        opacity: displayMode === 'overlay' ? overlayOpacity : 1,
        blendMode: 'source-over',
        overlayLayout: displayMode === 'overlay' ? liveOverlayLayout : undefined,
        motionGraphic: liveConfig,
        transitionIn,
        transitionDuration,
        sfxType,
        sfxAutoSync,
        sfxVolume,
      };
      onUpdateBroll(updatedDoc);
      onClose();
      return;
    }

    const newItem: BrollItem = {
      id: `doc-manual-${Date.now()}`,
      title: headline.trim().slice(0, 32) || 'B-Roll Dokumenter',
      type: 'documentary',
      url: uploadedImageUrl || '',
      startSec: safeStart,
      duration: safeDur,
      category: 'documentary',
      opacity: displayMode === 'overlay' ? overlayOpacity : 1,
      blendMode: 'source-over',
      overlayLayout: displayMode === 'overlay' ? liveOverlayLayout : undefined,
      motionGraphic: liveConfig,
      transitionIn,
      transitionDuration,
      sfxType,
      sfxAutoSync,
      sfxVolume,
    };

    onAddBrolls(
      [newItem],
      false,
      `Menambahkan klip B-Roll dokumenter (${template}) di detik ${safeStart.toFixed(1)}s.`
    );
    onClose();
  };

  const previewDims =
    aspectRatio === '9:16'
      ? { w: 270, h: 480, cls: 'h-48 lg:h-[340px] aspect-[9/16] w-auto' }
      : aspectRatio === '1:1'
      ? { w: 360, h: 360, cls: 'h-44 lg:h-[270px] aspect-square w-auto' }
      : aspectRatio === '4:5'
      ? { w: 320, h: 400, cls: 'h-44 lg:h-[310px] aspect-[4/5] w-auto' }
      : { w: 560, h: 315, cls: 'w-full max-w-[360px] aspect-video' };

  const isDocManualView = activeTab === 'manual' && editAsDocumentary;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating) onClose();
      }}
    >
      <div
        className={`w-full ${
          isDocManualView ? 'max-w-5xl' : 'max-w-2xl'
        } bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-zinc-100 transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800 bg-zinc-950/90 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                isEditing
                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-400'
                  : 'bg-amber-400/15 border-amber-400/40 text-amber-400'
              }`}
            >
              {isEditing ? <Pencil className="w-4 h-4" /> : <Layers className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-white truncate">
                  {isEditing ? 'Edit Teks & Isi B-Roll' : 'B-Roll Studio — Gaya Dokumenter Bisnis'}
                </h3>
                {!isEditing && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shrink-0">
                    60 FPS GRATIS
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                {isEditing
                  ? 'Ubah teks, bubble chat, post sosmed, search, checklist, grafik, atau durasi secara langsung'
                  : 'Kliping berita, grafik, counter, timeline VS, chat pop-up, post sosmed, search & checklist'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isGenerating}
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs (Prompt Flow & Gemini accessible in BOTH Create & Edit modes) */}
        <div className="px-5 pt-3 pb-2 bg-zinc-950/50 border-b border-zinc-800/80 flex flex-wrap gap-2 shrink-0">
          {!isEditing && (
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`flex-1 min-w-[140px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                activeTab === 'ai'
                  ? 'bg-amber-400 text-black border-amber-300 shadow-md shadow-amber-500/20'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Auto-Generate AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!isEditing) setStartSec(Number(currentTime.toFixed(1)));
              setActiveTab('manual');
            }}
            className={`flex-1 min-w-[155px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
              activeTab === 'manual'
                ? 'bg-cyan-500 text-black border-cyan-400 shadow-md shadow-cyan-500/20'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
            }`}
          >
            <Film className="w-3.5 h-3.5 shrink-0" />
            <span>{isEditing ? 'Edit B-Roll & Layout' : 'Manual & Upload Media'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('prompts')}
            className={`flex-1 min-w-[165px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
              activeTab === 'prompts'
                ? 'bg-violet-500 text-white border-violet-400 shadow-md shadow-violet-500/25'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:text-white hover:border-violet-500/40'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5 shrink-0" />
            <span>Prompt Flow & Gemini</span>
          </button>
        </div>

        {/* Hidden preview <video> element for uploaded Video B-Roll playback inside modal */}
        {customMediaKind === 'video' && customMediaUrl && (
          <video
            ref={previewVideoRef}
            src={customMediaUrl}
            muted
            loop
            playsInline
            preload="auto"
            onLoadedData={() => setPreviewElapsed((v) => (v < 0.02 ? 0.02 : Number((v + 0.001).toFixed(3))))}
            onSeeked={() => setPreviewElapsed((v) => Number((v + 0.0005).toFixed(4)))}
            className="hidden"
          />
        )}

        {/* Body */}
        <div
          className={
            isDocManualView
              ? 'flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] overflow-hidden'
              : 'flex-1 overflow-y-auto p-5 space-y-4'
          }
        >
          {activeTab === 'prompts' ? (
            <div className="space-y-4">
              {/* Intro + Direct Launch Bar (Google Flow, Gemini & Custom Favorite Tools) */}
              <div className="p-3.5 rounded-xl bg-violet-950/30 border border-violet-500/35 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold text-violet-200 flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span>Generator Prompt Google Flow (Veo) & Gemini</span>
                    </div>
                    <p className="text-[11px] text-zinc-300 leading-relaxed">
                      Klik langsung tombol tool di bawah — prompt otomatis tersalin agar tinggal tempel (Ctrl+V), atau tambahkan link editor foto/video favoritmu sendiri.
                    </p>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-zinc-950/80 border border-violet-500/30 text-[10px] font-mono text-violet-200 shrink-0 self-start sm:self-center">
                    {aspectRatio} · {Number(clipDuration || 4).toFixed(1)}s
                  </span>
                </div>

                {/* Quick Launch Shortcuts */}
                <div className="pt-2 border-t border-violet-500/20 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <a
                      href="https://flow.google"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleCopyPromptText(activePrompts.flowVeoPrompt, 'flow')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-[11px] font-bold transition-colors"
                      title="Otomatis menyalin prompt video & membuka Google Flow di tab baru"
                    >
                      <Film className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span>Buka Google Flow</span>
                      <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
                    </a>
                    <a
                      href="https://gemini.google.com/app"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleCopyPromptText(activePrompts.geminiImagePrompt, 'gemini')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold transition-colors"
                      title="Otomatis menyalin prompt gambar & membuka Gemini di tab baru"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>Buka Gemini</span>
                      <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
                    </a>

                    {customTools.map((tool) => (
                      <div
                        key={tool.id}
                        className="inline-flex items-center rounded-lg bg-zinc-900/90 border border-zinc-700 hover:border-violet-400/60 overflow-hidden transition-colors"
                      >
                        <a
                          href={tool.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 pl-2.5 pr-2 py-1.5 text-[11px] font-semibold text-zinc-200 hover:text-white"
                          title={`Buka ${tool.name} (${tool.url})`}
                        >
                          {tool.category === 'video' ? (
                            <Film className="w-3 h-3 text-cyan-400 shrink-0" />
                          ) : tool.category === 'photo' ? (
                            <ImagePlus className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : (
                            <Link2 className="w-3 h-3 text-violet-400 shrink-0" />
                          )}
                          <span>{tool.name}</span>
                          <ExternalLink className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomTool(tool.id)}
                          className="px-1.5 py-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800/80 transition-colors cursor-pointer"
                          title={`Hapus ${tool.name}`}
                          aria-label={`Hapus ${tool.name}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => {
                        setShowAddToolForm((prev) => !prev);
                        setNewToolError(null);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-dashed transition-colors cursor-pointer ${
                        showAddToolForm
                          ? 'bg-violet-500/20 border-violet-400 text-violet-200'
                          : 'bg-zinc-950/70 hover:bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Link Sendiri</span>
                    </button>
                  </div>

                  {showAddToolForm && (
                    <div className="p-3 rounded-xl bg-zinc-950/90 border border-zinc-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-zinc-200">
                          Simpan Link Editor Foto / Video Favoritmu
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddToolForm(false)}
                          className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto_auto] gap-2">
                        <input
                          type="text"
                          value={newToolName}
                          onChange={(e) => {
                            setNewToolName(e.target.value);
                            setNewToolError(null);
                          }}
                          placeholder="Nama (cth: Canva)"
                          className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-400"
                        />
                        <input
                          type="text"
                          value={newToolUrl}
                          onChange={(e) => {
                            setNewToolUrl(e.target.value);
                            setNewToolError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomTool();
                            }
                          }}
                          placeholder="URL (cth: https://canva.com)"
                          className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-400"
                        />
                        <select
                          value={newToolCategory}
                          onChange={(e) =>
                            setNewToolCategory(e.target.value as 'ai' | 'video' | 'photo')
                          }
                          className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-violet-400"
                        >
                          <option value="photo">Foto</option>
                          <option value="video">Video</option>
                          <option value="ai">AI Tool</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleAddCustomTool()}
                          className="px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          Simpan
                        </button>
                      </div>

                      {newToolError && (
                        <p className="text-[11px] text-rose-400">{newToolError}</p>
                      )}

                      {/* 1-click Popular Tool Suggestions */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] text-zinc-500 mr-0.5">Tambah cepat:</span>
                        {SUGGESTED_CREATOR_TOOLS.filter(
                          (s) =>
                            !customTools.some(
                              (t) =>
                                t.url.replace(/\/+$/, '').toLowerCase() ===
                                s.url.replace(/\/+$/, '').toLowerCase()
                            )
                        ).map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => handleAddCustomTool(preset)}
                            className="px-2 py-0.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-600 text-[10px] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                          >
                            + {preset.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Brief & Mood Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-300 block">
                    Topik / Headline Klip B-Roll
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => {
                      setHeadline(e.target.value);
                      setAiEnrichedPrompts(null);
                    }}
                    placeholder="Contoh: 70% Bisnis F&B Tutup di Tahun Pertama"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-300 block">
                    Arahan Visual Tambahan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={promptCustomNote}
                    onChange={(e) => {
                      setPromptCustomNote(e.target.value);
                      setAiEnrichedPrompts(null);
                    }}
                    placeholder="Contoh: close-up tangan hitung struk belanja di kafe malam"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-400"
                  />
                </div>
              </div>

              {/* 4 Visual Mood Presets */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-zinc-300 block">
                  Mood Visual:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BROLL_VISUAL_MOODS.map((m) => {
                    const active = promptMood === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setPromptMood(m.id);
                          setAiEnrichedPrompts(null);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-violet-500/20 border-violet-400 text-white'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                        }`}
                      >
                        <div className="text-[11px] font-bold text-zinc-100 leading-tight">
                          {m.label}
                        </div>
                        <div className="text-[9px] text-zinc-400 mt-0.5 leading-snug line-clamp-2">
                          {m.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Camera Motion & AI Enrich Button */}
              <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                <div className="flex-1 space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-300 block">
                    Gerakan Kamera (Google Flow / Veo):
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {BROLL_CAMERA_MOTIONS.map((cam) => {
                      const active = promptCamera === cam.id;
                      return (
                        <button
                          key={cam.id}
                          type="button"
                          onClick={() => {
                            setPromptCamera(cam.id);
                            setAiEnrichedPrompts(null);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {cam.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleEnrichPromptsWithAI}
                  disabled={isEnrichingPrompts}
                  className="px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-violet-500/20 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {isEnrichingPrompts ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Memperkaya via AI...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Perkaya via AI</span>
                    </>
                  )}
                </button>
              </div>

              {promptError && (
                <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{promptError}</span>
                </div>
              )}

              {/* Output 1: Google Flow (Veo) Video Prompt */}
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-cyan-300">
                      1. Prompt Video — Google Flow (Veo)
                    </span>
                    {aiEnrichedPrompts && (
                      <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 text-[9px] font-bold">
                        AI ENRICHED
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyPromptText(activePrompts.flowVeoPrompt, 'flow')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border transition-colors cursor-pointer ${
                        copiedField === 'flow'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-200'
                      }`}
                    >
                      {copiedField === 'flow' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                    <a
                      href="https://flow.google"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleCopyPromptText(activePrompts.flowVeoPrompt, 'flow')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 transition-colors"
                      title="Salin prompt & buka Google Flow di tab baru"
                    >
                      <span>Buka Flow</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <textarea
                  readOnly
                  rows={4}
                  value={activePrompts.flowVeoPrompt}
                  className="w-full bg-zinc-900/80 border border-zinc-800 rounded-lg p-2.5 text-[11px] text-zinc-200 leading-relaxed resize-none outline-none font-mono"
                />
              </div>

              {/* Output 2: Gemini Image / Illustration Prompt */}
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-300">
                    2. Prompt Gambar / Ilustrasi — Gemini
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyPromptText(activePrompts.geminiImagePrompt, 'gemini')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border transition-colors cursor-pointer ${
                        copiedField === 'gemini'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-200'
                      }`}
                    >
                      {copiedField === 'gemini' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                    <a
                      href="https://gemini.google.com/app"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleCopyPromptText(activePrompts.geminiImagePrompt, 'gemini')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 transition-colors"
                      title="Salin prompt & buka Gemini di tab baru"
                    >
                      <span>Buka Gemini</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <textarea
                  readOnly
                  rows={3}
                  value={activePrompts.geminiImagePrompt}
                  className="w-full bg-zinc-900/80 border border-zinc-800 rounded-lg p-2.5 text-[11px] text-zinc-200 leading-relaxed resize-none outline-none font-mono"
                />
              </div>

              {/* Output 3: Stock Keywords EN + Visual Tip + Direct Jump to Upload */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-300">
                      3. Kata Kunci Stok (Pexels / Pixabay)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyPromptText(activePrompts.stockKeywordsEn, 'stock')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold flex items-center gap-1 border cursor-pointer ${
                        copiedField === 'stock'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-200'
                      }`}
                    >
                      {copiedField === 'stock' ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="px-2.5 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-100">
                    {activePrompts.stockKeywordsEn}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <a
                      href={`https://www.pexels.com/search/videos/${encodeURIComponent(activePrompts.stockKeywordsEn)}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold transition-colors"
                    >
                      <span>Cari di Pexels</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    <a
                      href={`https://pixabay.com/videos/search/${encodeURIComponent(activePrompts.stockKeywordsEn)}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[10px] font-semibold transition-colors"
                    >
                      <span>Cari di Pixabay</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-zinc-200 block">
                      Tips Penempatan di Timeline
                    </span>
                    <p className="text-[11px] text-zinc-400 leading-snug">
                      {activePrompts.visualDirectionId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBrollSourceType('media');
                      setActiveTab('manual');
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-300 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Hasil Video / Gambar di Sini</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : activeTab === 'ai' ? (
            <>
              {/* Quick Presets */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                  Contoh Topik Cepat:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AI_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setTopicOrScript(preset.text)}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-400/50 text-[11px] text-zinc-300 hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Script / Topic Textarea */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-200 block">
                  Topik atau Potongan Naskah Video Kamu:
                </label>
                <textarea
                  value={topicOrScript}
                  onChange={(e) => setTopicOrScript(e.target.value)}
                  rows={4}
                  placeholder="Tempel naskah atau tulis topik pembahasan videomu, misal: Kenapa startup bakar uang gagal di 2026..."
                  className="w-full bg-zinc-950 border border-zinc-700/80 focus:border-amber-400 rounded-xl p-3 text-xs text-zinc-100 leading-relaxed outline-none resize-none"
                />
              </div>

              {/* Settings Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <label className="text-xs font-semibold text-zinc-300 block">
                    Jumlah Klip B-Roll di Timeline
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setClipCount(n)}
                        className={`py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          clipCount === n
                            ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {n} Klip
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <label className="text-xs font-semibold text-zinc-300 block">
                    Mode Tampilan B-Roll
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAiDisplayMode('cutaway')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                        aiDisplayMode === 'cutaway'
                          ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Cutaway Penuh
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiDisplayMode('overlay')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                        aiDisplayMode === 'overlay'
                          ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Overlay Video
                    </button>
                  </div>
                </div>
              </div>

              {/* Replace toggle */}
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-zinc-950/70 border border-zinc-800 text-xs text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="accent-amber-400 w-4 h-4 rounded cursor-pointer"
                />
                <span>
                  Ganti B-Roll lama di timeline (hapus centang jika ingin menambahkan di belakang)
                </span>
              </label>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGenerateAI}
                disabled={isGenerating}
                className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-amber-500/20 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Merancang {clipCount} Klip B-Roll Dokumenter...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Generate {clipCount} B-Roll Gaya Raymond Chin</span>
                  </>
                )}
              </button>
            </>
          ) : !editAsDocumentary && isEditing ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-300">
                    Judul / Teks B-Roll
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">Mulai (detik)</label>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(1, duration)}
                      step="any"
                      value={startSec}
                      onChange={(e) => setStartSec(parseFloat(e.target.value) || 0)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">Durasi (detik)</label>
                    <input
                      type="number"
                      min={0.5}
                      max={Math.max(10, duration)}
                      step="any"
                      value={clipDuration}
                      onChange={(e) => setClipDuration(parseFloat(e.target.value) || 3.0)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">Tema Visual</label>
                    <select
                      value={simpleCategory}
                      onChange={(e) => setSimpleCategory(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                      <option value="tech">Tech</option>
                      <option value="city">City</option>
                      <option value="nature">Nature</option>
                      <option value="abstract">Abstract</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-400/10 border border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-amber-300">
                    Ingin teks ber-stabilo, grafik, atau counter angka?
                  </div>
                  <p className="text-[11px] text-zinc-300">
                    Ubah klip ini ke format B-Roll Dokumenter gaya Raymond Chin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditAsDocumentary(true)}
                  className="px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-bold text-xs shrink-0 cursor-pointer"
                >
                  Ubah ke Dokumenter
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-xs cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveOrInsertManual}
                  className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Perubahan B-Roll</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* LEFT / TOP PINNED COLUMN: Live Real-Time Animated Preview Player */}
              <div className="p-3.5 lg:p-4 bg-[#0b0d12] border-b lg:border-b-0 lg:border-r border-zinc-800/90 flex flex-col items-center justify-between gap-2.5 shrink-0">
                <div className="w-full flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="font-semibold text-cyan-400">Live Preview B-Roll</span>
                  <span className="font-mono tabular-nums text-[10px]">
                    {aspectRatio} · {startSec.toFixed(1)}s–{(startSec + previewTotalDur).toFixed(1)}s
                  </span>
                </div>

                {/* Clickable Canvas with Hover Play/Pause Cue */}
                <div
                  onClick={handleTogglePreviewPlay}
                  title={isPreviewPlaying ? 'Klik untuk jeda preview' : 'Klik untuk putar animasi preview'}
                  className="relative group cursor-pointer flex items-center justify-center w-full"
                >
                  <canvas
                    ref={previewCanvasRef}
                    width={previewDims.w}
                    height={previewDims.h}
                    className={`${previewDims.cls} rounded-xl border border-zinc-800 bg-black shadow-xl`}
                  />
                  {!isPreviewPlaying && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-11 h-11 rounded-full bg-black/65 border border-white/25 backdrop-blur-sm flex items-center justify-center text-white opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all shadow-lg">
                        <Play className="w-5 h-5 fill-white translate-x-0.5" />
                      </div>
                    </div>
                  )}
                </div>

                {/* Interactive Playback Scrubber & Action Controls */}
                <div className="w-full space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums text-[10px] text-cyan-300 w-9 shrink-0">
                      {previewElapsed.toFixed(1)}s
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={previewTotalDur}
                      step={0.02}
                      value={previewElapsed}
                      onChange={(e) => handleScrubPreview(parseFloat(e.target.value))}
                      aria-label="Geser waktu preview B-Roll"
                      className="flex-1 accent-cyan-400 cursor-pointer h-1.5"
                    />
                    <span className="font-mono tabular-nums text-[10px] text-zinc-500 w-9 text-right shrink-0">
                      {previewTotalDur.toFixed(1)}s
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleTogglePreviewPlay}
                      className={`flex-1 py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        isPreviewPlaying
                          ? 'bg-amber-400 hover:bg-amber-300 text-black'
                          : 'bg-cyan-400 hover:bg-cyan-300 text-black'
                      }`}
                    >
                      {isPreviewPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5 fill-black" />
                          <span>Jeda Preview</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-black" />
                          <span>Play Preview</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleReplayPreview}
                      className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 hover:text-white transition-colors cursor-pointer shrink-0"
                      title="Putar ulang animasi dari 0.0 detik"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewLoop((l) => !l)}
                      className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                        previewLoop
                          ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-300'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                      title={previewLoop ? 'Loop aktif (putar berulang)' : 'Aktifkan putar berulang (Loop)'}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Scrollable Editing Fields */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* 0. Source Type Switcher: Motion Graphic Templates vs Custom Uploaded Video/Image */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-zinc-950 border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setBrollSourceType('documentary')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    brollSourceType === 'documentary'
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/60'
                      : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Motion Graphic (11 Gaya)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrollSourceType('media')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    brollSourceType === 'media'
                      ? 'bg-violet-500/20 text-violet-200 border border-violet-400/60'
                      : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Video / Gambar</span>
                </button>
              </div>

              {/* CUSTOM UPLOADED VIDEO / IMAGE B-ROLL PANEL */}
              {brollSourceType === 'media' ? (
                <div className="space-y-3.5">
                  <input
                    ref={customMediaInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,image/*"
                    onChange={handleCustomMediaUpload}
                    className="hidden"
                  />
                  <div className="p-4 rounded-xl bg-zinc-950 border border-dashed border-zinc-700 hover:border-violet-400/70 transition-colors space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300 flex items-center justify-center shrink-0">
                          {customMediaKind === 'video' ? (
                            <Film className="w-5 h-5" />
                          ) : (
                            <ImagePlus className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-100 truncate">
                            {customMediaUrl
                              ? customMediaName || (customMediaKind === 'video' ? 'Video B-Roll Siap' : 'Gambar B-Roll Siap')
                              : 'Unggah Video (MP4/WebM) atau Gambar (JPG/PNG)'}
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            {customMediaUrl
                              ? `Tersimpan lokal di browser (${customMediaKind === 'video' ? 'Video Looping' : 'Gambar HD'}) · Siap dipakai di Preview & Ekspor`
                              : 'Cocok untuk klip hasil Google Flow (Veo), Gemini Image, atau footage stok.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isUploadingMedia}
                        onClick={() => customMediaInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-lg bg-violet-500 hover:bg-violet-400 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {isUploadingMedia ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{customMediaUrl ? 'Ganti File' : 'Pilih File'}</span>
                      </button>
                    </div>

                    {customMediaError && (
                      <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-[11px] text-rose-200 flex items-center gap-2">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span>{customMediaError}</span>
                      </div>
                    )}
                  </div>

                  {/* Clip Title, Timing & Mode */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Nama Klip di Timeline
                    </label>
                    <input
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="Contoh: B-Roll Flow Kopi Sinematik"
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                      <label className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-cyan-400" />
                        Mulai & Durasi (detik)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={Math.max(1, duration)}
                          step={0.5}
                          value={startSec}
                          onChange={(e) => setStartSec(parseFloat(e.target.value) || 0)}
                          className="w-1/2 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-100 font-mono"
                        />
                        <input
                          type="number"
                          min={0.5}
                          max={Math.max(15, duration)}
                          step={0.5}
                          value={clipDuration}
                          onChange={(e) => setClipDuration(parseFloat(e.target.value) || 3.5)}
                          className="w-1/2 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-100 font-mono"
                        />
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                      <label className="text-[11px] font-semibold text-zinc-400 block">
                        Mode Penempatan B-Roll
                      </label>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => setDisplayMode('cutaway')}
                          className={`py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            displayMode === 'cutaway'
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          Cutaway Penuh
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisplayMode('overlay')}
                          className={`py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            displayMode === 'overlay'
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          Overlay Mengambang
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
              {/* 1. Template Picker */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-300 block">
                  1. Gaya Motion Graphic:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {TEMPLATE_CARDS.map((t) => {
                    const active = template === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectTemplate(t.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-sm'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          {t.icon}
                          {active && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                        </div>
                        <div className="font-bold text-[11px] text-zinc-100 leading-tight">
                          {t.name}
                        </div>
                        <div className="text-[9px] text-zinc-400 mt-0.5 leading-snug line-clamp-2">
                          {t.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Timing, Display Mode & Accent Color */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-cyan-400" />
                    Mulai & Durasi (detik)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={Math.max(1, duration)}
                      step={0.5}
                      value={startSec}
                      onChange={(e) => setStartSec(parseFloat(e.target.value) || 0)}
                      className="w-1/2 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-100 font-mono"
                    />
                    <input
                      type="number"
                      min={1.5}
                      max={10}
                      step={0.5}
                      value={clipDuration}
                      onChange={(e) => setClipDuration(parseFloat(e.target.value) || 3.5)}
                      className="w-1/2 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-100 font-mono"
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-400 block">
                    Mode Latar
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setDisplayMode('cutaway')}
                      className={`py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        displayMode === 'cutaway'
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Cutaway
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisplayMode('overlay')}
                      className={`py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        displayMode === 'overlay'
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Overlay
                    </button>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-400 block">
                    Warna Stabilo / Aksen
                  </label>
                  <div className="flex items-center gap-2 pt-0.5">
                    {ACCENT_SWATCHES.map((sw) => (
                      <button
                        key={sw.color}
                        type="button"
                        title={sw.label}
                        onClick={() => setAccentColor(sw.color)}
                        className={`w-6 h-6 rounded-lg border-2 transition-transform cursor-pointer ${
                          accentColor === sw.color
                            ? 'border-white scale-110'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: sw.color }}
                      />
                    ))}
                  </div>
                </div>
              </div>
                </>
              )}

              {/* FLEXIBLE FLOATING OVERLAY (PIP) CONTROLS — Shared for Motion Graphic & Uploaded Media */}
              {displayMode === 'overlay' && (
                <div className="p-3.5 rounded-xl bg-cyan-950/20 border border-cyan-500/35 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5" />
                      Pengaturan Overlay Mengambang (PIP)
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {Math.round(overlayScale * 100)}% · Opasitas {Math.round(overlayOpacity * 100)}%
                    </span>
                  </div>

                  {/* 6 Position Selector */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {OVERLAY_POSITIONS.map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setOverlayPosition(pos.id)}
                        className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
                          overlayPosition === pos.id
                            ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>

                  {/* Scale & Opacity Sliders */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-zinc-300">
                        <span>Skala Kartu / PIP</span>
                        <span className="font-mono text-cyan-300">{Math.round(overlayScale * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.35}
                        max={0.88}
                        step={0.01}
                        value={overlayScale}
                        onChange={(e) => setOverlayScale(parseFloat(e.target.value))}
                        aria-label="Skala Overlay Mengambang"
                        className="w-full accent-cyan-400 h-1.5 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-zinc-300">
                        <span>Opasitas Overlay</span>
                        <span className="font-mono text-cyan-300">{Math.round(overlayOpacity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={1}
                        step={0.05}
                        value={overlayOpacity}
                        onChange={(e) => setOverlayOpacity(parseFloat(e.target.value))}
                        aria-label="Opasitas Overlay Mengambang"
                        className="w-full accent-cyan-400 h-1.5 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Motion Graphic Text & Template-Specific Fields */}
              {brollSourceType === 'documentary' && (
                <>
              {/* 3. Shared Headline, Subheadline & Stamp */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-200">
                    {template === 'search-bar'
                      ? 'Kata Kunci Pencarian (Efek Ketik)'
                      : template === 'quote-tweet'
                      ? 'Isi Postingan / Kutipan Utama'
                      : template === 'kinetic-quote'
                      ? 'Kalimat Kutipan Kinetik'
                      : template === 'notification-pop'
                      ? 'Judul Notifikasi (Hook / Transaksi)'
                      : template === 'definition-card'
                      ? 'Istilah / Kata Utama'
                      : template === 'step-progress'
                      ? 'Judul Langkah Aktif'
                      : template === 'browser-scroll'
                      ? 'Judul Halaman / Artikel Web'
                      : template === 'chat-bubble'
                      ? 'Judul Klip (Label di Timeline)'
                      : template === 'checklist-steps'
                      ? 'Judul Checklist / Daftar Poin'
                      : 'Judul / Headline Utama'}
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    autoFocus={isEditing}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-300">
                    Stempel (Opsional)
                  </label>
                  <input
                    type="text"
                    value={stampText}
                    onChange={(e) => setStampText(e.target.value)}
                    placeholder="FAKTA / VIRAL"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {template !== 'big-counter' &&
                template !== 'chat-bubble' &&
                template !== 'quote-tweet' &&
                template !== 'notification-pop' &&
                template !== 'definition-card' &&
                template !== 'browser-scroll' && (
                <div className="space-y-1">
                  <label className="text-[11px] text-zinc-400">
                    {template === 'search-bar'
                      ? 'Kartu Jawaban Instan (Opsional)'
                      : 'Sub-judul / Keterangan Tambahan (Opsional)'}
                  </label>
                  <input
                    type="text"
                    value={subheadline}
                    onChange={(e) => setSubheadline(e.target.value)}
                    placeholder={
                      template === 'search-bar'
                        ? 'Ringkasan jawaban yang muncul di bawah hasil pencarian...'
                        : 'Keterangan singkat di bawah judul...'
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-cyan-400"
                  />
                </div>
              )}

              {/* 4. Template-Specific Fields */}
              {template === 'newspaper-highlight' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Nama Media / Sumber</label>
                      <input
                        type="text"
                        value={sourceName}
                        onChange={(e) => setSourceName(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-amber-300 font-semibold">
                        Frasa yang Disapu Stabilo
                      </label>
                      <input
                        type="text"
                        value={highlightPhrase}
                        onChange={(e) => setHighlightPhrase(e.target.value)}
                        className="w-full bg-zinc-900 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-xs text-amber-200"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">Isi Paragraf Artikel</label>
                    <textarea
                      rows={2}
                      value={bodyText}
                      onChange={(e) => setBodyText(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 resize-none"
                    />
                  </div>
                </div>
              )}

              {template === 'chart-trend' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Tipe Grafik</label>
                      <select
                        value={chartStyle}
                        onChange={(e) => setChartStyle(e.target.value as 'line' | 'bar')}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                      >
                        <option value="line">Garis (Line)</option>
                        <option value="bar">Batang (Bar)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Label Tren</label>
                      <input
                        type="text"
                        value={trendLabel}
                        onChange={(e) => setTrendLabel(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Satuan</label>
                      <input
                        type="text"
                        value={chartUnit}
                        onChange={(e) => setChartUnit(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Arah Tren</label>
                      <button
                        type="button"
                        onClick={() => setIsPositiveTrend((v) => !v)}
                        className={`w-full py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          isPositiveTrend
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                            : 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                        }`}
                      >
                        {isPositiveTrend ? '▲ Naik' : '▼ Turun'}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">
                      Data Titik (format Label:Angka dipisah koma)
                    </label>
                    <input
                      type="text"
                      value={chartDataInput}
                      onChange={(e) => setChartDataInput(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {template === 'big-counter' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Awalan (Prefix)</label>
                      <input
                        type="text"
                        value={counterPrefix}
                        onChange={(e) => setCounterPrefix(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-cyan-300 font-semibold">Target Angka</label>
                      <input
                        type="number"
                        value={counterTarget}
                        onChange={(e) => setCounterTarget(parseFloat(e.target.value) || 0)}
                        className="w-full bg-zinc-900 border border-cyan-500/50 rounded-lg px-2.5 py-1.5 text-xs font-mono text-cyan-200"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Akhiran (Suffix)</label>
                      <input
                        type="text"
                        value={counterSuffix}
                        onChange={(e) => setCounterSuffix(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">Sub-judul</label>
                    <input
                      type="text"
                      value={subheadline}
                      onChange={(e) => setSubheadline(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">
                      3 Poin Singkat (pisah dengan koma)
                    </label>
                    <input
                      type="text"
                      value={counterPointsInput}
                      onChange={(e) => setCounterPointsInput(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {template === 'timeline-vs' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTimelineMode('vs')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        timelineMode === 'vs'
                          ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      VS 2 Kubu
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimelineMode('pros-cons');
                        if (vsLeftTitle === 'CARA LAMA' || vsLeftTitle === 'SEBELUM') {
                          setVsLeftTitle('KELEBIHAN (PRO)');
                        }
                        if (vsRightTitle === 'CARA CERDAS' || vsRightTitle === 'SESUDAH') {
                          setVsRightTitle('KEKURANGAN (KONTRA)');
                        }
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        timelineMode === 'pros-cons'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Pro vs Kontra (✓/✕)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimelineMode('timeline')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        timelineMode === 'timeline'
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Alur Tahun
                    </button>
                  </div>

                  {timelineMode === 'vs' || timelineMode === 'pros-cons' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={vsLeftTitle}
                          onChange={(e) => setVsLeftTitle(e.target.value)}
                          placeholder={
                            timelineMode === 'pros-cons'
                              ? 'Judul Kiri — Pro / Fakta (Hijau ✓)'
                              : 'Judul Kiri (Merah)'
                          }
                          className={`w-full bg-zinc-900 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            timelineMode === 'pros-cons'
                              ? 'border border-emerald-500/40 text-emerald-200'
                              : 'border border-rose-500/40 text-rose-200'
                          }`}
                        />
                        <textarea
                          rows={2}
                          value={vsLeftInput}
                          onChange={(e) => setVsLeftInput(e.target.value)}
                          placeholder="Poin kiri (pisah koma)"
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 resize-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={vsRightTitle}
                          onChange={(e) => setVsRightTitle(e.target.value)}
                          placeholder={
                            timelineMode === 'pros-cons'
                              ? 'Judul Kanan — Kontra / Mitos (Merah ✕)'
                              : 'Judul Kanan (Hijau)'
                          }
                          className={`w-full bg-zinc-900 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            timelineMode === 'pros-cons'
                              ? 'border border-rose-500/40 text-rose-200'
                              : 'border border-emerald-500/40 text-emerald-200'
                          }`}
                        />
                        <textarea
                          rows={2}
                          value={vsRightInput}
                          onChange={(e) => setVsRightInput(e.target.value)}
                          placeholder="Poin kanan (pisah koma)"
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 resize-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">
                        3 Tonggak (1 baris per fase: Tahun|Judul|Keterangan)
                      </label>
                      <textarea
                        rows={3}
                        value={timelineRaw}
                        onChange={(e) => setTimelineRaw(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100 resize-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {template === 'chat-bubble' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Nama Kontak / Pengirim</label>
                      <input
                        type="text"
                        value={chatContactName}
                        onChange={(e) => setChatContactName(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Status Header</label>
                      <input
                        type="text"
                        value={chatStatus}
                        onChange={(e) => setChatStatus(e.target.value)}
                        placeholder="Online · mengetik..."
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-emerald-300">
                        Gelembung Chat (maks. 4 pesan berurutan)
                      </label>
                      {chatMessages.length < 4 && (
                        <button
                          type="button"
                          onClick={handleAddChatMessage}
                          className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-emerald-500/20 border border-zinc-700 hover:border-emerald-400/50 text-[11px] font-semibold text-emerald-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah Pesan</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {chatMessages.map((msg, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateChatMessage(idx, {
                                sender: msg.sender === 'left' ? 'right' : 'left',
                              })
                            }
                            title="Klik untuk tukar sisi bubble (Kiri / Kanan)"
                            className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border shrink-0 w-14 cursor-pointer transition-colors ${
                              msg.sender === 'right'
                                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                                : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                            }`}
                          >
                            {msg.sender === 'right' ? 'Kanan' : 'Kiri'}
                          </button>
                          <input
                            type="text"
                            value={msg.text}
                            onChange={(e) => handleUpdateChatMessage(idx, { text: e.target.value })}
                            placeholder="Tulis isi pesan chat..."
                            className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                          />
                          <input
                            type="text"
                            value={msg.time || ''}
                            onChange={(e) => handleUpdateChatMessage(idx, { time: e.target.value })}
                            placeholder="09:41"
                            className="w-14 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-zinc-300 text-center shrink-0"
                          />
                          {chatMessages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveChatMessage(idx)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-900 cursor-pointer shrink-0"
                              title="Hapus pesan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {template === 'quote-tweet' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Nama Akun</label>
                      <input
                        type="text"
                        value={socialAuthor}
                        onChange={(e) => setSocialAuthor(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Username / Handle</label>
                      <input
                        type="text"
                        value={socialHandle}
                        onChange={(e) => setSocialHandle(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-sky-300 font-semibold">
                      Frasa yang Disapu Stabilo (Opsional)
                    </label>
                    <input
                      type="text"
                      value={highlightPhrase}
                      onChange={(e) => setHighlightPhrase(e.target.value)}
                      placeholder="Contoh: hook 3 detik pertama"
                      className="w-full bg-zinc-900 border border-sky-500/40 rounded-lg px-2.5 py-1.5 text-xs text-sky-100"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Balasan</label>
                      <input
                        type="text"
                        value={socialReplies}
                        onChange={(e) => setSocialReplies(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Repost</label>
                      <input
                        type="text"
                        value={socialReposts}
                        onChange={(e) => setSocialReposts(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Likes</label>
                      <input
                        type="text"
                        value={socialLikes}
                        onChange={(e) => setSocialLikes(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              )}

              {template === 'search-bar' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <label className="text-[11px] text-amber-300 font-semibold block">
                    Saran Autocomplete Dropdown (1 baris per saran, maks. 3)
                  </label>
                  <textarea
                    rows={3}
                    value={searchSuggestionsRaw}
                    onChange={(e) => setSearchSuggestionsRaw(e.target.value)}
                    placeholder="kenapa bisnis baru gagal?&#10;cara hitung margin bersih&#10;strategi retensi pelanggan"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 resize-none leading-relaxed"
                  />
                </div>
              )}

              {template === 'checklist-steps' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setChecklistMode('check')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        checklistMode === 'check'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      ✓ Centang Hijau (Checklist)
                    </button>
                    <button
                      type="button"
                      onClick={() => setChecklistMode('warning')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        checklistMode === 'warning'
                          ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      ✕ Silang Merah (Kesalahan)
                    </button>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">
                      Daftar Poin Animasi (1 baris per poin, maks. 4)
                    </label>
                    <textarea
                      rows={4}
                      value={checklistItemsRaw}
                      onChange={(e) => setChecklistItemsRaw(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 resize-none leading-relaxed"
                    />
                  </div>
                </div>
              )}

              {(template === 'photo-cutout' ||
                template === 'newspaper-highlight' ||
                template === 'quote-tweet') && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {uploadedImageUrl ? (
                      <img
                        src={uploadedImageUrl}
                        alt="Preview B-Roll"
                        className="w-14 h-14 rounded-lg object-cover border border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-zinc-900 border border-dashed border-zinc-700 flex items-center justify-center text-zinc-500 shrink-0">
                        <ImagePlus className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-200">
                        {template === 'photo-cutout'
                          ? 'Upload Foto / Screenshot / Logo'
                          : template === 'quote-tweet'
                          ? 'Foto Profil Akun (Opsional)'
                          : 'Foto Thumbnail Artikel (Opsional)'}
                      </div>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {uploadedImageUrl
                          ? template === 'quote-tweet'
                            ? 'Foto profil siap tampil di avatar kartu postingan'
                            : 'Gambar siap dianimasikan dengan efek zoom Ken Burns & selotip'
                          : 'Format JPG, PNG, WebP (langsung diproses di browser)'}
                      </p>
                    </div>
                  </div>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{uploadedImageUrl ? 'Ganti Foto' : 'Pilih Foto'}</span>
                  </button>
                </div>
              )}

              {template === 'dashboard-mockup' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">URL / Domain Jendela App</label>
                      <input
                        type="text"
                        value={dashboardDomain}
                        onChange={(e) => setDashboardDomain(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Label Metrik Utama</label>
                      <input
                        type="text"
                        value={dashboardMetricLabel}
                        onChange={(e) => setDashboardMetricLabel(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-sky-300 font-semibold">Angka Utama</label>
                      <input
                        type="text"
                        value={dashboardMetricValue}
                        onChange={(e) => setDashboardMetricValue(e.target.value)}
                        className="w-full bg-zinc-900 border border-sky-500/40 rounded-lg px-2.5 py-1.5 text-xs font-bold text-sky-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Badge Delta</label>
                      <input
                        type="text"
                        value={dashboardDelta}
                        onChange={(e) => setDashboardDelta(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Status Tren</label>
                      <button
                        type="button"
                        onClick={() => setIsPositiveTrend((v) => !v)}
                        className={`w-full py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          isPositiveTrend
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                            : 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                        }`}
                      >
                        {isPositiveTrend ? '▲ Naik' : '▼ Turun'}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">
                      3 Kartu KPI Bawah (format Label:Nilai dipisah koma)
                    </label>
                    <input
                      type="text"
                      value={dashboardKpisRaw}
                      onChange={(e) => setDashboardKpisRaw(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">
                      Data Kurva Sparkline (format Label:Angka dipisah koma)
                    </label>
                    <input
                      type="text"
                      value={chartDataInput}
                      onChange={(e) => setChartDataInput(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {template === 'kinetic-quote' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Label Atas (Kicker)</label>
                      <input
                        type="text"
                        value={sourceName}
                        onChange={(e) => setSourceName(e.target.value)}
                        placeholder="INSIGHT UTAMA"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-amber-300 font-semibold">
                        Kata / Frasa yang Disapu Stabilo
                      </label>
                      <input
                        type="text"
                        value={highlightPhrase}
                        onChange={(e) => setHighlightPhrase(e.target.value)}
                        placeholder="mengalahkan kerja keras"
                        className="w-full bg-zinc-900 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-xs text-amber-200"
                      />
                    </div>
                  </div>
                </div>
              )}

              {template === 'notification-pop' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Nama Aplikasi</label>
                      <input
                        type="text"
                        value={notifAppName}
                        onChange={(e) => setNotifAppName(e.target.value)}
                        placeholder="PAYMENT ALERT"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Ikon Singkat (1-3 huruf)</label>
                      <input
                        type="text"
                        value={notifBadgeText}
                        onChange={(e) => setNotifBadgeText(e.target.value)}
                        placeholder="Rp"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-emerald-300"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Waktu</label>
                      <input
                        type="text"
                        value={notifTimeLabel}
                        onChange={(e) => setNotifTimeLabel(e.target.value)}
                        placeholder="Baru saja"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">Isi Pesan Notifikasi</label>
                    <textarea
                      rows={2}
                      value={bodyText}
                      onChange={(e) => setBodyText(e.target.value)}
                      placeholder="Order #2026-089 berhasil dibayar otomatis..."
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 resize-none"
                    />
                  </div>
                </div>
              )}

              {template === 'donut-progress' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-sky-300 font-semibold">Persentase Utama</span>
                        <span className="font-mono text-sky-200">{donutPercent}%</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        step={1}
                        value={donutPercent}
                        onChange={(e) => setDonutPercent(Number(e.target.value))}
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Label Tengah Donat</label>
                      <input
                        type="text"
                        value={donutCenterLabel}
                        onChange={(e) => setDonutCenterLabel(e.target.value)}
                        placeholder="REPEAT ORDER"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">
                      Rincian Legenda (format Label:Nilai dipisah koma, maks 3)
                    </label>
                    <input
                      type="text"
                      value={donutLegendRaw}
                      onChange={(e) => setDonutLegendRaw(e.target.value)}
                      placeholder="Pelanggan Lama:78%, Pelanggan Baru:22%"
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {template === 'definition-card' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Kategori / Jenis Kata</label>
                      <input
                        type="text"
                        value={defCategory}
                        onChange={(e) => setDefCategory(e.target.value)}
                        placeholder="KATA BENDA · BISNIS"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Cara Baca / Fonetik</label>
                      <input
                        type="text"
                        value={defPhonetic}
                        onChange={(e) => setDefPhonetic(e.target.value)}
                        placeholder="/ˈlev.ər.ɪdʒ/"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">Arti / Penjelasan Singkat</label>
                    <textarea
                      rows={2}
                      value={bodyText}
                      onChange={(e) => setBodyText(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 resize-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-amber-300 font-semibold">
                        Frasa Disapu Stabilo (Opsional)
                      </label>
                      <input
                        type="text"
                        value={highlightPhrase}
                        onChange={(e) => setHighlightPhrase(e.target.value)}
                        placeholder="melipatgandakan hasil"
                        className="w-full bg-zinc-900 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-xs text-amber-200"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Contoh Kalimat (Opsional)</label>
                      <input
                        type="text"
                        value={defExample}
                        onChange={(e) => setDefExample(e.target.value)}
                        placeholder="“Satu video edukasi bisa bekerja 24 jam.”"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              )}

              {template === 'step-progress' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-purple-300 font-semibold">Langkah Aktif</label>
                      <input
                        type="number"
                        min={1}
                        max={stepTotal}
                        step={1}
                        value={stepCurrent}
                        onChange={(e) =>
                          setStepCurrent(Math.max(1, Math.min(stepTotal, Number(e.target.value) || 1)))
                        }
                        className="w-full bg-zinc-900 border border-purple-500/40 rounded-lg px-2.5 py-1.5 text-xs font-bold text-purple-200"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Total Langkah (2–8)</label>
                      <input
                        type="number"
                        min={2}
                        max={8}
                        step={1}
                        value={stepTotal}
                        onChange={(e) => {
                          const nextTot = Math.max(2, Math.min(8, Number(e.target.value) || 4));
                          setStepTotal(nextTot);
                          if (stepCurrent > nextTot) setStepCurrent(nextTot);
                        }}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-100"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">
                      Label Singkat Tiap Langkah (pisah koma)
                    </label>
                    <input
                      type="text"
                      value={stepLabelsRaw}
                      onChange={(e) => setStepLabelsRaw(e.target.value)}
                      placeholder="Riset, Hook, B-Roll, CTA"
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {template === 'browser-scroll' && (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Alamat URL Browser</label>
                      <input
                        type="text"
                        value={browserUrl}
                        onChange={(e) => setBrowserUrl(e.target.value)}
                        placeholder="https://riset.bisnis.id/laporan-2026"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Badge Situs / Kicker</label>
                      <input
                        type="text"
                        value={sourceName}
                        onChange={(e) => setSourceName(e.target.value)}
                        placeholder="LAPORAN RISET 2026"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-amber-300 font-semibold">
                      Frasa Stabilo di Halaman Web (Opsional)
                    </label>
                    <input
                      type="text"
                      value={highlightPhrase}
                      onChange={(e) => setHighlightPhrase(e.target.value)}
                      placeholder="retensi naik hingga 2,8x"
                      className="w-full bg-zinc-900 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-xs text-amber-200"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-zinc-400">
                      Paragraf Konten yang Digulir (1 baris = 1 paragraf, maks 4)
                    </label>
                    <textarea
                      rows={3}
                      value={browserSectionsRaw}
                      onChange={(e) => setBrowserSectionsRaw(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 resize-none"
                    />
                  </div>
                </div>
              )}
                </>
              )}

              {/* Entrance Transition & Auto-Sync SFX Controls */}
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Transisi Masuk & Auto-Sync SFX</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1 text-[10px] text-zinc-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={sfxAutoSync}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSfxAutoSync(checked);
                          if (checked) {
                            const auto = getAutoSfxForTransition(transitionIn);
                            setSfxType(auto);
                            if (auto !== 'none') playSfxLive(auto, sfxVolume);
                          }
                        }}
                        className="accent-cyan-400 rounded cursor-pointer"
                      />
                      <span>Auto-Sync SFX</span>
                    </label>
                    <button
                      type="button"
                      disabled={sfxType === 'none'}
                      onClick={() => playSfxLive(sfxType, sfxVolume)}
                      className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-35 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Tes</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-400">Efek Transisi Masuk</label>
                    <select
                      value={transitionIn}
                      onChange={(e) => {
                        const nextTr = e.target.value as TransitionType;
                        setTransitionIn(nextTr);
                        const meta = TRANSITION_OPTIONS.find((t) => t.id === nextTr);
                        if (meta) setTransitionDuration(meta.defaultDuration);
                        if (sfxAutoSync) {
                          const auto = getAutoSfxForTransition(nextTr);
                          setSfxType(auto);
                          if (auto !== 'none') playSfxLive(auto, sfxVolume);
                        }
                        if (nextTr !== 'none') {
                          previewElapsedRef.current = 0;
                          setPreviewElapsed(0);
                          setIsPreviewPlaying(true);
                        }
                      }}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-cyan-400 cursor-pointer"
                    >
                      {TRANSITION_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id} className="bg-zinc-900">
                          {t.label} {t.defaultSfx !== 'none' ? `(Auto: ${t.defaultSfx})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-400">Efek Suara (SFX)</label>
                    <select
                      value={sfxType}
                      onChange={(e) => {
                        const nextSfx = e.target.value as SfxType;
                        setSfxType(nextSfx);
                        setSfxAutoSync(false);
                        if (nextSfx !== 'none') playSfxLive(nextSfx, sfxVolume);
                      }}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400 cursor-pointer"
                    >
                      {SFX_OPTIONS.map((s) => (
                        <option key={s.id} value={s.id} className="bg-zinc-900">
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {isEditing && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveOrInsertManual}
                  className="flex-1 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-cyan-500/20 cursor-pointer"
                >
                  {isEditing ? (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Simpan Perubahan B-Roll</span>
                    </>
                  ) : (
                    <>
                      <Layers className="w-4 h-4" />
                      <span>Sisipkan Klip B-Roll ke Timeline ({startSec.toFixed(1)}s)</span>
                    </>
                  )}
                </button>
              </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
