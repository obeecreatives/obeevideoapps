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
} from 'lucide-react';
import {
  AspectRatio,
  BrollItem,
  DocumentaryBrollConfig,
  DocumentaryBrollTemplate,
  DocumentaryChartPoint,
  DocumentaryChatMessage,
  DocumentaryTimelineItem,
} from '../types/editor';
import { generateDocumentaryBrolls } from '../services/aiDocumentaryBroll';
import { renderDocumentaryBroll } from '../utils/documentaryBrollRenderer';

interface DocumentaryBrollModalProps {
  isOpen: boolean;
  onClose: () => void;
  duration: number;
  currentTime: number;
  aspectRatio?: AspectRatio;
  editingBroll?: BrollItem | null;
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

export const DocumentaryBrollModal: React.FC<DocumentaryBrollModalProps> = ({
  isOpen,
  onClose,
  duration,
  currentTime,
  aspectRatio = '16:9',
  editingBroll = null,
  onAddBrolls,
  onUpdateBroll,
}) => {
  const isEditing = Boolean(editingBroll);
  const [activeTab, setActiveTab] = useState<'ai' | 'manual'>('ai');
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
  const [accentColor, setAccentColor] = useState<string>('#facc15');
  const [startSec, setStartSec] = useState<number>(Number(currentTime.toFixed(1)));
  const [clipDuration, setClipDuration] = useState<number>(3.5);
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

  // Timeline / VS fields
  const [timelineMode, setTimelineMode] = useState<'vs' | 'timeline'>('vs');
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

  // Custom Photo / Screenshot Upload (used by photo-cutout, newspaper-highlight, quote-tweet)
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string>('');
  const imageInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [previewImgEl, setPreviewImgEl] = useState<HTMLImageElement | null>(null);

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
    setIsPreviewPlaying(false);

    if (editingBroll) {
      setActiveTab('manual');
      const durVal = Number(Math.max(0.5, editingBroll.duration || 3.5).toFixed(1));
      setStartSec(Number((editingBroll.startSec || 0).toFixed(1)));
      setClipDuration(durVal);
      const initialPreviewSec = Number(Math.min(1.6, Math.max(0.8, durVal * 0.5)).toFixed(2));
      previewElapsedRef.current = initialPreviewSec;
      setPreviewElapsed(initialPreviewSec);
      setSimpleCategory(editingBroll.category || 'tech');

      const mg = editingBroll.motionGraphic;
      if (editingBroll.type === 'documentary' && mg) {
        setEditAsDocumentary(true);
        setTemplate(mg.template || 'newspaper-highlight');
        setDisplayMode(mg.displayMode || 'cutaway');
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
        setUploadedImageUrl(mg.imageUrl || editingBroll.url || '');
      } else {
        // Procedural / Image B-Roll clip
        setEditAsDocumentary(false);
        setHeadline(editingBroll.title || 'B-Roll Visual');
        setUploadedImageUrl(editingBroll.url || '');
      }
    } else {
      setEditAsDocumentary(true);
      setStartSec(Number(currentTime.toFixed(1)));
      previewElapsedRef.current = 1.4;
      setPreviewElapsed(1.4);
    }
  }, [isOpen, editingBroll, currentTime]);

  // Load image element for live preview canvas
  useEffect(() => {
    if (!uploadedImageUrl) {
      setPreviewImgEl(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setPreviewImgEl(img);
    img.onerror = () => setPreviewImgEl(null);
    img.src = uploadedImageUrl;
  }, [uploadedImageUrl]);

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
    uploadedImageUrl,
  ]);

  const previewTotalDur = Math.max(1.5, Number(clipDuration) || 3.5);

  // Keep previewElapsed clamped if clipDuration shrinks
  useEffect(() => {
    if (previewElapsedRef.current > previewTotalDur) {
      previewElapsedRef.current = previewTotalDur;
      setPreviewElapsed(previewTotalDur);
    }
  }, [previewTotalDur]);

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

    // Subtle dark video frame backdrop behind overlay mode so user sees transparency
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#181c26');
    bgGrad.addColorStop(1, '#0b0d12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    renderDocumentaryBroll(
      ctx,
      liveConfig,
      Math.max(0, Math.min(previewTotalDur, previewElapsed)),
      previewTotalDur,
      w,
      h,
      previewImgEl
    );
  }, [
    isOpen,
    activeTab,
    editAsDocumentary,
    liveConfig,
    previewElapsed,
    previewTotalDur,
    previewImgEl,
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
        startSec: safeStart,
        duration: safeDur,
        category: 'documentary',
        opacity: 1,
        blendMode: 'source-over',
        motionGraphic: liveConfig,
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
      opacity: 1,
      blendMode: 'source-over',
      motionGraphic: liveConfig,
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

        {/* Mode Tabs (Hidden when editing an existing clip) */}
        {!isEditing && (
          <div className="px-5 pt-3 pb-2 bg-zinc-950/50 border-b border-zinc-800/80 flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                activeTab === 'ai'
                  ? 'bg-amber-400 text-black border-amber-300 shadow-md shadow-amber-500/20'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Auto-Generate dari Naskah (AI)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStartSec(Number(currentTime.toFixed(1)));
                setActiveTab('manual');
              }}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                activeTab === 'manual'
                  ? 'bg-cyan-500 text-black border-cyan-400 shadow-md shadow-cyan-500/20'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
              }`}
            >
              <ImagePlus className="w-4 h-4" />
              <span>Buat Klip Manual / Upload Foto</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div
          className={
            isDocManualView
              ? 'flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] overflow-hidden'
              : 'flex-1 overflow-y-auto p-5 space-y-4'
          }
        >
          {activeTab === 'ai' ? (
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
                      step={0.1}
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
                      step={0.1}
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

              {/* 3. Shared Headline, Subheadline & Stamp */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-200">
                    {template === 'search-bar'
                      ? 'Kata Kunci Pencarian (Efek Ketik)'
                      : template === 'quote-tweet'
                      ? 'Isi Postingan / Kutipan Utama'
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

              {template !== 'big-counter' && template !== 'chat-bubble' && template !== 'quote-tweet' && (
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
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setTimelineMode('vs')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        timelineMode === 'vs'
                          ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Perbandingan 2 Kubu (VS)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimelineMode('timeline')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        timelineMode === 'timeline'
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Alur Tahun (Timeline)
                    </button>
                  </div>

                  {timelineMode === 'vs' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={vsLeftTitle}
                          onChange={(e) => setVsLeftTitle(e.target.value)}
                          placeholder="Judul Kiri (Merah)"
                          className="w-full bg-zinc-900 border border-rose-500/40 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-200"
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
                          placeholder="Judul Kanan (Hijau)"
                          className="w-full bg-zinc-900 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-200"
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
