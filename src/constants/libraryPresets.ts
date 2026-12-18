import {
  BrollItem,
  CaptionItem,
  DocumentaryBrollConfig,
  DocumentaryBrollTemplate,
  ScriptItem,
  ScriptPhase,
} from '../types/editor';

export const LIBRARY_DRAG_MIME = 'application/x-obee-library';

export interface BrollPresetCard {
  template: DocumentaryBrollTemplate;
  name: string;
  desc: string;
  accentColor: string;
  defaultDuration: number;
}

export const BROLL_PRESET_CARDS: BrollPresetCard[] = [
  {
    template: 'newspaper-highlight',
    name: 'Kliping Berita',
    desc: 'Artikel kertas + sapuan stabilo & stempel',
    accentColor: '#facc15',
    defaultDuration: 4.0,
  },
  {
    template: 'chart-trend',
    name: 'Grafik Bisnis',
    desc: 'Kurva / batang animasi + tren %',
    accentColor: '#4ade80',
    defaultDuration: 4.0,
  },
  {
    template: 'big-counter',
    name: 'Counter Angka',
    desc: 'Angka raksasa rolling + poin kunci',
    accentColor: '#38bdf8',
    defaultDuration: 3.5,
  },
  {
    template: 'timeline-vs',
    name: 'Timeline / VS',
    desc: 'Alur tahun atau perbandingan 2 kubu',
    accentColor: '#f43f5e',
    defaultDuration: 4.0,
  },
  {
    template: 'photo-cutout',
    name: 'Kolase Foto',
    desc: 'Upload foto/screenshot ala dokumenter',
    accentColor: '#a855f7',
    defaultDuration: 3.5,
  },
  {
    template: 'chat-bubble',
    name: 'Chat Pop-Up',
    desc: 'Animasi bubble WA/DM + indikator mengetik',
    accentColor: '#22c55e',
    defaultDuration: 4.5,
  },
  {
    template: 'quote-tweet',
    name: 'Post Sosmed',
    desc: 'Kartu X/Threads verified + stabilo & likes',
    accentColor: '#38bdf8',
    defaultDuration: 4.0,
  },
  {
    template: 'search-bar',
    name: 'Google Search',
    desc: 'Animasi ketik pencarian + hasil instan',
    accentColor: '#facc15',
    defaultDuration: 4.0,
  },
  {
    template: 'checklist-steps',
    name: 'Checklist Poin',
    desc: 'Daftar langkah/kesalahan animasi centang',
    accentColor: '#fb7185',
    defaultDuration: 4.2,
  },
  {
    template: 'dashboard-mockup',
    name: 'Mockup Dashboard',
    desc: 'Jendela UI SaaS/analitik + KPI & kurva live',
    accentColor: '#38bdf8',
    defaultDuration: 4.2,
  },
  {
    template: 'kinetic-quote',
    name: 'Tipografi Kinetik',
    desc: 'Kutipan editorial tegas + sapuan stabilo neon',
    accentColor: '#facc15',
    defaultDuration: 3.6,
  },
  {
    template: 'notification-pop',
    name: 'Notifikasi Pop-Up',
    desc: 'Banner notifikasi ala iOS/macOS untuk hook & transaksi',
    accentColor: '#4ade80',
    defaultDuration: 3.4,
  },
  {
    template: 'donut-progress',
    name: 'Grafik Donat %',
    desc: 'Lingkaran persentase beranimasi + angka utama',
    accentColor: '#38bdf8',
    defaultDuration: 3.8,
  },
  {
    template: 'definition-card',
    name: 'Kartu Definisi',
    desc: 'Glosarium modern: istilah, cara baca & makna inti',
    accentColor: '#facc15',
    defaultDuration: 4.0,
  },
  {
    template: 'step-progress',
    name: 'Progress Langkah',
    desc: 'Indikator langkah dinamis dengan bar progress',
    accentColor: '#a855f7',
    defaultDuration: 3.6,
  },
  {
    template: 'browser-scroll',
    name: 'Browser Scroll',
    desc: 'Frame web minimalis dengan efek gulir & stabilo',
    accentColor: '#38bdf8',
    defaultDuration: 4.4,
  },
];

export interface CaptionPresetCard {
  id: string;
  style: CaptionItem['style'];
  name: string;
  desc: string;
  sampleText: string;
  color: string;
  highlightWord?: string;
  emoji?: string;
}

export const CAPTION_PRESET_CARDS: CaptionPresetCard[] = [
  {
    id: 'cap-preset-hormozi',
    style: 'alex-hormozi',
    name: 'Hormozi Pop',
    desc: 'Tebal kontras tinggi, cocok untuk hook',
    sampleText: 'RAHASIA BESAR INI JARANG DIBAHAS!',
    color: '#FACC15',
    highlightWord: 'RAHASIA',
    emoji: '🔥',
  },
  {
    id: 'cap-preset-neon',
    style: 'neon-glow',
    name: 'Neon Glow',
    desc: 'Aksen cyan modern untuk tech & bisnis',
    sampleText: 'Strategi Baru yang Mengubah Permainan',
    color: '#22D3EE',
    highlightWord: 'Strategi',
  },
  {
    id: 'cap-preset-clean',
    style: 'clean-minimal',
    name: 'Clean Minimal',
    desc: 'Kapsul gelap rapi bergaya dokumenter',
    sampleText: 'Data terbaru menunjukkan kenaikan signifikan.',
    color: '#38BDF8',
  },
  {
    id: 'cap-preset-karaoke',
    style: 'karaoke',
    name: 'Karaoke Pop',
    desc: 'Sorotan dinamis warna hijau profit',
    sampleText: 'Fokus ke Margin, Bukan Sekadar Viral',
    color: '#4ADE80',
    highlightWord: 'Margin',
  },
];

export interface ScriptPresetCard {
  phase: ScriptPhase;
  name: string;
  desc: string;
  title: string;
  narration: string;
  visualCue: string;
  audioCue: string;
  color: string;
  duration: number;
}

export const SCRIPT_PRESET_CARDS: ScriptPresetCard[] = [
  {
    phase: 'hook',
    name: 'Hook 3 Detik',
    desc: 'Pembuka kuat penahan retensi',
    title: 'Hook Pembuka',
    narration: 'Kenapa 70% bisnis baru gagal sebelum menyentuh tahun pertama?',
    visualCue: 'Close-up presenter + Kliping Berita ber-stabilo kuning',
    audioCue: 'Riser cepat + bass drop ringan',
    color: '#f43f5e',
    duration: 3.5,
  },
  {
    phase: 'problem',
    name: 'Masalah / Konflik',
    desc: 'Bangun ketegangan & relevansi',
    title: 'Akar Masalah',
    narration: 'Banyak founder terlalu fokus ke tampilan luar, tapi lupa menjaga cashflow dan margin bersih.',
    visualCue: 'Cutaway perbandingan VS (Cara Lama vs Cara Cerdas)',
    audioCue: 'BGM tegang lembut, ducking -14dB',
    color: '#f59e0b',
    duration: 4.5,
  },
  {
    phase: 'data',
    name: 'Bukti Data',
    desc: 'Fakta angka & grafik kredibel',
    title: 'Fakta & Angka',
    narration: 'Data 2022 sampai 2026 menunjukkan biaya operasional naik 45%, sementara margin terus tergerus.',
    visualCue: 'Grafik Bisnis animasi garis + Counter Angka raksasa',
    audioCue: 'SFX whoosh + tick angka',
    color: '#38bdf8',
    duration: 4.5,
  },
  {
    phase: 'cta',
    name: 'Call to Action',
    desc: 'Penutup ajakan komentar/save',
    title: 'Penutup & CTA',
    narration: 'Simpan video ini supaya tidak lupa, dan tulis pengalamanmu di kolom komentar!',
    visualCue: 'Presenter senyum + teks CTA bersih di bawah',
    audioCue: 'Musik naik optimis lalu fade-out',
    color: '#10b981',
    duration: 3.5,
  },
];

export function createDocumentaryBrollFromTemplate(
  template: DocumentaryBrollTemplate,
  startSec: number,
  maxDuration: number
): BrollItem {
  const presetMeta = BROLL_PRESET_CARDS.find((p) => p.template === template) || BROLL_PRESET_CARDS[0];
  const safeStart = Number(Math.max(0, Math.min(Math.max(0, maxDuration - 0.8), startSec)).toFixed(2));
  const safeDur = Number(Math.min(presetMeta.defaultDuration, Math.max(1.2, maxDuration - safeStart)).toFixed(2));

  let config: DocumentaryBrollConfig;
  let title: string;

  switch (template) {
    case 'chart-trend':
      title = 'Pertumbuhan Margin 2022-2026';
      config = {
        template: 'chart-trend',
        displayMode: 'cutaway',
        accentColor: '#4ade80',
        headline: 'Lonjakan Pertumbuhan Bisnis',
        subheadline: 'Performa kuartalan setelah efisiensi operasional',
        stampText: '+245%',
        chartStyle: 'line',
        chartUnit: '%',
        trendLabel: '+245%',
        isPositiveTrend: true,
        dataPoints: [
          { label: '2022', value: 35 },
          { label: '2023', value: 62 },
          { label: '2024', value: 98 },
          { label: '2025', value: 165 },
          { label: '2026', value: 245 },
        ],
      };
      break;
    case 'big-counter':
      title = 'Angka Kunci Rp 150 Miliar';
      config = {
        template: 'big-counter',
        displayMode: 'cutaway',
        accentColor: '#38bdf8',
        headline: 'Dampak Ekonomi Skala Nasional',
        subheadline: 'Akumulasi efisiensi dari strategi retensi pelanggan',
        stampText: 'DATA',
        counterPrefix: 'Rp ',
        counterTarget: 150,
        counterSuffix: ' Miliar',
        counterPoints: ['Margin Bersih 22%', 'Skala Nasional', 'Tanpa Bakar Uang'],
      };
      break;
    case 'timeline-vs':
      title = 'Cara Lama VS Cara Cerdas';
      config = {
        template: 'timeline-vs',
        displayMode: 'cutaway',
        accentColor: '#f43f5e',
        headline: 'Perbandingan Strategi 2026',
        subheadline: 'Kenapa pendekatan lama mulai ditinggalkan',
        stampText: 'VS',
        timelineMode: 'vs',
        vsLeftTitle: 'CARA LAMA',
        vsLeftPoints: ['Bakar uang diskon', 'Andalkan viral sesaat', 'Margin tipis'],
        vsRightTitle: 'CARA CERDAS',
        vsRightPoints: ['Unit economics sehat', 'Repeat order tinggi', 'Profit compounding'],
        timelineItems: [
          { label: '2022', title: 'Fase Rintis', desc: 'Validasi pasar modal kecil' },
          { label: '2024', title: 'Scale Up', desc: 'Ekspansi ke 12 kota besar' },
          { label: '2026', title: 'Pemimpin Pasar', desc: 'Profit stabil & dominasi' },
        ],
      };
      break;
    case 'photo-cutout':
      title = 'Kolase Bukti Visual';
      config = {
        template: 'photo-cutout',
        displayMode: 'cutaway',
        accentColor: '#a855f7',
        headline: 'Bukti Lapangan & Studi Kasus',
        subheadline: 'Double-klik klip ini untuk upload foto/screenshot Anda',
        stampText: 'BUKTI',
      };
      break;
    case 'chat-bubble':
      title = 'Chat Pop-Up Klien / POV';
      config = {
        template: 'chat-bubble',
        displayMode: 'cutaway',
        accentColor: '#4ade80',
        headline: 'Percakapan Klien',
        chatContactName: 'Founder Coffee Shop',
        chatStatus: 'Online · mengetik...',
        chatMessages: [
          { sender: 'left', text: 'Bro, omzet bulan ini tembus 120jt tapi kok kas kosong ya? 😭', time: '09:41' },
          { sender: 'right', text: 'Cek HPP & potongan promo aplikasi. Biasanya bocor 28% di sana!', time: '09:42' },
          { sender: 'left', text: 'Wah bener banget, baru sadar margin bersih cuma sisa 4%...', time: '09:42' },
        ],
        stampText: 'REAL STORY',
      };
      break;
    case 'quote-tweet':
      title = 'Post Sosmed Viral';
      config = {
        template: 'quote-tweet',
        displayMode: 'cutaway',
        accentColor: '#38bdf8',
        headline: 'Konten bagus tanpa distribusi hanyalah buku harian. Fokus ke hook 3 detik pertama agar algoritma bekerja untukmu.',
        highlightPhrase: 'hook 3 detik pertama',
        socialAuthor: 'Raka Pratama',
        socialHandle: '@rakapratama',
        socialLikes: '24,8K',
        socialReposts: '4,2K',
        socialReplies: '892',
        stampText: 'VIRAL',
      };
      break;
    case 'search-bar':
      title = 'Pencarian Google Hook';
      config = {
        template: 'search-bar',
        displayMode: 'cutaway',
        accentColor: '#facc15',
        headline: 'kenapa 70% bisnis baru gagal di tahun pertama?',
        subheadline: 'Penyebab utama: cashflow tidak sehat, salah hitung HPP, dan bergantung pada diskon.',
        searchSuggestions: [
          'kenapa 70% bisnis baru gagal di tahun pertama?',
          'cara hitung margin bersih & HPP yang benar',
          'strategi retensi pelanggan tanpa bakar uang',
        ],
        stampText: 'TRENDING',
      };
      break;
    case 'checklist-steps':
      title = '3 Kesalahan Fatal Bisnis';
      config = {
        template: 'checklist-steps',
        displayMode: 'cutaway',
        accentColor: '#4ade80',
        headline: 'Checklist Wajib Sebelum Scale Up',
        subheadline: 'Pastikan 4 fondasi ini aman sebelum tambah cabang',
        checklistMode: 'check',
        checklistItems: [
          'Margin bersih minimal 20% setelah semua biaya',
          'Dana darurat operasional aman minimal 6 bulan',
          'Repeat order pelanggan di atas 40% per kuartal',
          'SOP tim berjalan rapi tanpa harus diawasi terus',
        ],
        stampText: 'WAJIB CEK',
      };
      break;
    case 'dashboard-mockup':
      title = 'Dashboard Performa Real-Time';
      config = {
        template: 'dashboard-mockup',
        displayMode: 'cutaway',
        accentColor: '#38bdf8',
        headline: 'Analitik Retensi & Revenue',
        subheadline: 'Performa funnel otomatis 30 hari terakhir',
        sourceName: 'LIVE ANALYTICS',
        dashboardDomain: 'app.analytics.io/revenue',
        dashboardMetricValue: 'Rp 1,42M',
        dashboardMetricLabel: 'Net Revenue Bulanan',
        dashboardDelta: '+38.4%',
        isPositiveTrend: true,
        dashboardKpis: [
          { label: 'Conversion', value: '6.8%' },
          { label: 'Repeat Order', value: '54%' },
          { label: 'Net Margin', value: '27.5%' },
        ],
        dataPoints: [
          { label: 'W1', value: 42 },
          { label: 'W2', value: 58 },
          { label: 'W3', value: 76 },
          { label: 'W4', value: 112 },
          { label: 'W5', value: 148 },
        ],
        stampText: 'LIVE',
      };
      break;
    case 'kinetic-quote':
      title = 'Kutipan Kinetik Kunci';
      config = {
        template: 'kinetic-quote',
        displayMode: 'overlay',
        accentColor: '#facc15',
        sourceName: 'INSIGHT UTAMA',
        headline: 'Sistem yang rapi selalu mengalahkan kerja keras tanpa arah.',
        highlightPhrase: 'mengalahkan kerja keras',
        subheadline: 'Fokus bangun sistem yang bisa diukur setiap minggu',
        stampText: 'CATAT INI',
      };
      break;
    case 'notification-pop':
      title = 'Notifikasi Penjualan Masuk';
      config = {
        template: 'notification-pop',
        displayMode: 'overlay',
        accentColor: '#4ade80',
        notifAppName: 'PAYMENT ALERT',
        notifTimeLabel: 'Baru saja',
        notifBadgeText: 'Rp',
        headline: 'Pembayaran Masuk +Rp 4.850.000',
        bodyText: 'Invoice #2026-089 berhasil dibayar otomatis lewat funnel landing page.',
        stampText: 'LIVE',
      };
      break;
    case 'donut-progress':
      title = 'Metrik Retensi 78%';
      config = {
        template: 'donut-progress',
        displayMode: 'cutaway',
        accentColor: '#38bdf8',
        headline: 'Rasio Retensi Pelanggan',
        subheadline: 'Kontribusi repeat order terhadap total omzet kuartal ini',
        donutPercent: 78,
        donutCenterLabel: 'REPEAT ORDER',
        donutLegendItems: [
          { label: 'Pelanggan Lama', value: '78%' },
          { label: 'Pelanggan Baru', value: '22%' },
        ],
        stampText: 'DATA',
      };
      break;
    case 'definition-card':
      title = 'Definisi: Leverage';
      config = {
        template: 'definition-card',
        displayMode: 'cutaway',
        accentColor: '#facc15',
        headline: 'Leverage',
        defPhonetic: '/ˈlev.ər.ɪdʒ/',
        defCategory: 'KATA BENDA · BISNIS',
        bodyText:
          'Kemampuan melipatgandakan hasil tanpa harus melipatgandakan waktu dan tenaga secara langsung melalui sistem, teknologi, atau konten.',
        highlightPhrase: 'melipatgandakan hasil',
        defExample: '“Satu video edukasi yang tepat bisa bekerja menjual 24 jam nonstop.”',
        stampText: 'GLOSARIUM',
      };
      break;
    case 'step-progress':
      title = 'Langkah 2 dari 4';
      config = {
        template: 'step-progress',
        displayMode: 'overlay',
        accentColor: '#a855f7',
        headline: 'Kunci Retensi di 3 Detik Pertama',
        subheadline: 'Buka video dengan konflik visual atau angka mengejutkan agar penonton berhenti scroll.',
        stepCurrent: 2,
        stepTotal: 4,
        stepLabels: ['Riset', 'Hook', 'B-Roll', 'CTA'],
        stampText: 'STEP 2',
      };
      break;
    case 'browser-scroll':
      title = 'Riset Web & Studi Kasus';
      config = {
        template: 'browser-scroll',
        displayMode: 'cutaway',
        accentColor: '#38bdf8',
        sourceName: 'LAPORAN RISET 2026',
        browserUrl: 'https://riset.bisnis.id/studi-retensi-video-2026',
        headline: 'Studi Retensi Video Pendek 2026',
        highlightPhrase: 'retensi naik hingga 2,8x',
        browserSections: [
          'Analisis terhadap 12.400 video pendek edukasi menunjukkan perubahan pola konsumsi penonton yang drastis dalam 12 bulan terakhir.',
          'Video yang menyisipkan visual B-Roll dinamis setiap 4–6 detik mencatat retensi naik hingga 2,8x dibanding video talking-head statis.',
          'Selain visual, transisi rapi dan struktur naskah berbasis bukti data terbukti meningkatkan rasio simpan (save rate) sebesar 64%.',
        ],
        stampText: 'VERIFIED',
      };
      break;
    case 'newspaper-highlight':
    default:
      title = '70% Bisnis F&B Tutup di Tahun 1';
      config = {
        template: 'newspaper-highlight',
        displayMode: 'cutaway',
        accentColor: '#facc15',
        headline: '70% Bisnis F&B Tutup di Tahun Pertama',
        subheadline: 'Salah hitung HPP dan cashflow jadi penyebab utama',
        sourceName: 'BISNIS INSIGHT • 2026',
        bodyText:
          'Riset terbaru menunjukkan biaya sewa dan diskon agresif menggerus margin bersih hingga minus 18% dalam enam bulan pertama operasional.',
        highlightPhrase: 'margin bersih hingga minus 18%',
        stampText: 'FAKTA',
      };
      break;
  }

  const defaultOverlayLayout =
    template === 'notification-pop'
      ? {
          mode: 'overlay' as const,
          position: 'top-center' as const,
          scale: 0.78,
          opacity: 0.98,
        }
      : template === 'step-progress'
      ? {
          mode: 'overlay' as const,
          position: 'top-center' as const,
          scale: 0.76,
          opacity: 0.96,
        }
      : undefined;

  return {
    id: `doc-preset-${template}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    title,
    type: 'documentary',
    url: '',
    startSec: safeStart,
    duration: safeDur,
    category: 'documentary',
    opacity: 1,
    blendMode: 'source-over',
    overlayLayout: defaultOverlayLayout,
    motionGraphic: config,
  };
}

export function createScriptItemFromPreset(
  preset: {
    phase: ScriptPhase;
    title: string;
    narration: string;
    visualCue: string;
    audioCue: string;
    color: string;
    duration?: number;
  },
  startSec: number,
  maxDuration: number
): ScriptItem {
  const safeStart = Number(Math.max(0, Math.min(Math.max(0, maxDuration - 0.8), startSec)).toFixed(2));
  const dur = preset.duration || 4.0;
  const safeEnd = Number(Math.min(maxDuration, Math.max(safeStart + 0.8, safeStart + dur)).toFixed(2));

  return {
    id: `script-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    title: preset.title,
    phase: preset.phase,
    narration: preset.narration,
    visualCue: preset.visualCue,
    audioCue: preset.audioCue,
    startSec: safeStart,
    endSec: safeEnd,
    color: preset.color || '#38bdf8',
  };
}
