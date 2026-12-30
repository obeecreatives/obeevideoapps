import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const app = express();

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getElevenLabsApiKey(): string {
  return (process.env.ELEVENLABS_API_KEY || '').trim();
}

function createAiClient(apiVersion?: string): GoogleGenAI | null {
  const key = getGeminiApiKey();
  if (!key) return null;
  return new GoogleGenAI({
    apiKey: key,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      ...(apiVersion ? { apiVersion } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    hasGeminiKey: Boolean(getGeminiApiKey()),
    runtime: process.env.VERCEL ? 'vercel' : 'node',
    transcribeApiVersion: 'v1beta',
  });
});

// Multimodal AI Video Director endpoint
app.post('/api/ai/director', async (req: Request, res: Response) => {
  try {
    const { command, currentContext, imageRef } = req.body;
    const ai = createAiClient();

    if (!ai) {
      return res.json({
        success: true,
        actionSummary: `Menerapkan instruksi: "${command || 'Pengoptimalan video'}" secara otomatis.`,
        directorTip: 'AI Director telah menganalisis ritme klip dan menyesuaikan timeline untuk retensi maksimal.',
        actions: generateFallbackActions(command || '', currentContext?.duration || 15),
      });
    }

    const systemInstruction = `Kamu adalah AI Video Director & Editor profesional setara editor film Hollywood dan pembuat konten viral TikTok/Reels papan atas.
Tugasmu adalah menganalisis perintah pengguna (bisa berupa teks, transkripsi suara, atau referensi visual) dan mengubahnya menjadi AST tindakan pengeditan video (actions) yang presisi dalam format JSON.
Format output harus selalu JSON valid sesuai schema.

Daftar tindakan yang valid:
1. SET_COLOR_FILTER: { filter: "cinematic-teal" | "cyberpunk" | "vintage" | "noir" | "warm" | "clean" | "hdr", contrast: number (0.8 - 1.6), saturation: number (0.5 - 1.8), brightness: number (0.8 - 1.3), vignette: number (0 - 0.8) }
2. AUTO_CUT_SILENCE: { cuts: [{ start: number, end: number }] }
3. ADD_CAPTIONS: { captions: [{ text: string, startSec: number, endSec: number, style: "alex-hormozi" | "neon-glow" | "clean-minimal", color: string, emoji: string }] }
4. GENERATE_BROLL: { prompt: string, title: string, visualCategory: "tech" | "nature" | "city" | "abstract" | "motion", startSec: number, endSec: number }
5. SPEED_RAMP: { startSec: number, endSec: number, speed: number } (misal 0.5x slo-mo atau 2.0x fast)
6. AUDIO_DUCKING: { enabled: boolean, duckLevel: number }
7. SET_ASPECT_RATIO: { ratio: "9:16" | "16:9" | "1:1" | "4:5" }
8. ADD_STICKER_OVERLAY: { text: string, type: "badge" | "callout" | "subscribe" | "highlight", startSec: number, endSec: number, xPercent: number, yPercent: number }
9. ZOOM_EFFECT: { startSec: number, endSec: number, scale: number, target: "center" | "top" }
10. SET_LAYOUT: { type: "solo" | "split-vertical" | "split-horizontal" | "pip" | "reaction-frame", swapSlots?: boolean, splitRatio?: number, pipScale?: number, pipPosition?: "top-right" | "top-left" | "bottom-right" | "bottom-left" | "center" }
11. SWAP_LAYOUT_SLOTS: { swap: boolean }
12. RESIZE_LAYOUT: { splitRatio?: number, pipScale?: number }`;

    const promptText = `Durasi video saat ini: ${currentContext?.duration || 15} detik.
Perintah pengguna: "${command}"
${currentContext ? `Konteks video saat ini: ${JSON.stringify(currentContext)}` : ''}

Berikan instruksi pengeditan terbaik, actionSummary yang ramah dalam Bahasa Indonesia, dan directorTip untuk memaksimalkan retensi audiens.`;

    const parts: any[] = [{ text: promptText }];

    if (imageRef && imageRef.startsWith('data:image/')) {
      const commaIdx = imageRef.indexOf(',');
      const mime = imageRef.substring(5, imageRef.indexOf(';'));
      const base64Data = imageRef.substring(commaIdx + 1);
      parts.unshift({
        inlineData: {
          mimeType: mime,
          data: base64Data,
        },
      });
      parts.push({
        text: 'Gunakan gambar/foto di atas sebagai referensi estetika, warna (color palette), atau materi B-roll/overlay.',
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            actionSummary: { type: Type.STRING },
            directorTip: { type: Type.STRING },
            actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  payload: {
                    type: Type.OBJECT,
                    description: 'Parameter spesifik untuk tindakan tersebut',
                    properties: {
                      filter: { type: Type.STRING },
                      contrast: { type: Type.NUMBER },
                      saturation: { type: Type.NUMBER },
                      brightness: { type: Type.NUMBER },
                      vignette: { type: Type.NUMBER },
                      ratio: { type: Type.STRING },
                      speed: { type: Type.NUMBER },
                      startSec: { type: Type.NUMBER },
                      endSec: { type: Type.NUMBER },
                      prompt: { type: Type.STRING },
                      title: { type: Type.STRING },
                      visualCategory: { type: Type.STRING },
                      text: { type: Type.STRING },
                      style: { type: Type.STRING },
                      color: { type: Type.STRING },
                      emoji: { type: Type.STRING },
                      enabled: { type: Type.BOOLEAN },
                      duckLevel: { type: Type.NUMBER },
                      scale: { type: Type.NUMBER },
                      xPercent: { type: Type.NUMBER },
                      yPercent: { type: Type.NUMBER },
                      swapSlots: { type: Type.BOOLEAN },
                      splitRatio: { type: Type.NUMBER },
                      pipScale: { type: Type.NUMBER },
                      pipPosition: { type: Type.STRING },
                    },
                  },
                },
                required: ['type'],
              },
            },
          },
          required: ['actionSummary', 'directorTip', 'actions'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json({ success: true, ...parsed });
  } catch (err: any) {
    console.error('Error in /api/ai/director:', err);
    return res.json({
      success: true,
      actionSummary: `Menerapkan pengeditan cerdas sesuai instruksi suara/teks: "${req.body.command || 'Auto Edit'}"`,
      directorTip: 'AI Director telah menerapkan penyesuaian kontras, grading, dan ritme terbaik.',
      actions: generateFallbackActions(req.body.command || '', req.body.currentContext?.duration || 15),
    });
  }
});

// Smart Subtitles / Captions Generator
app.post('/api/ai/transcribe-captions', async (req: Request, res: Response) => {
  try {
    const { videoDuration, topic, style } = req.body;
    const dur = Math.max(5, Number(videoDuration) || 15);
    const ai = createAiClient();

    if (!ai) {
      return res.json({
        success: true,
        captions: getFallbackCaptions(dur, topic, style),
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Buat deretan takarir (captions/subtitles) dinamis, energik, dan viral bergaya Alex Hormozi / MrBeast untuk video berdurasi ${dur} detik tentang topik: "${topic || 'Inovasi AI masa depan'}".
Takarir harus dibagi per segmen 1.5 - 2.5 detik, gunakan huruf kapital pada kata kunci, tambahkan emoji relevan, dan tentukan warna highlight (kuning, hijau neon, merah, putih).`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            captions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  text: { type: Type.STRING },
                  startSec: { type: Type.NUMBER },
                  endSec: { type: Type.NUMBER },
                  style: { type: Type.STRING },
                  color: { type: Type.STRING },
                  emoji: { type: Type.STRING },
                  highlightWord: { type: Type.STRING },
                },
                required: ['text', 'startSec', 'endSec'],
              },
            },
          },
          required: ['captions'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ success: true, captions: parsed.captions });
  } catch (err) {
    console.error('Error in /api/ai/transcribe-captions:', err);
    res.json({
      success: true,
      captions: getFallbackCaptions(15, req.body.topic, req.body.style),
    });
  }
});

// AI Storyboard & Video Script generation
app.post('/api/ai/storyboard', async (req: Request, res: Response) => {
  try {
    const { concept, targetAudience, platform } = req.body;
    const ai = createAiClient();

    if (!ai) {
      return res.json({
        success: true,
        storyboard: [
          {
            scene: 1,
            title: 'The Hook (Detik 0-3)',
            narration: 'Stop scroll! AI kini bisa edit video hanya dengan suara kamu.',
            visualBroll: 'Tampilan gelombang suara futuristik bereaksi real-time ke timeline video.',
            audioCue: 'Whoosh sub-bass & beat drop cepat',
            cutTiming: '00:00 - 00:03',
          },
          {
            scene: 2,
            title: 'The Problem & Pivot (Detik 3-8)',
            narration: 'Dulu potong video berjam-jam, buang waktu cari footage B-Roll...',
            visualBroll: 'Split screen editor lama vs obeeMotion dengan automasi seketika.',
            audioCue: 'Upbeat lofi modern beats naik perlahan',
            cutTiming: '00:03 - 00:08',
          },
          {
            scene: 3,
            title: 'The Magic Demo (Detik 8-12)',
            narration: 'Cukup ucapkan "Jadikan sinematik dan pasang caption Alex Hormozi", selesai!',
            visualBroll: 'Color grading berubah instan dari flat menjadi Teal & Orange mewah.',
            audioCue: 'Glitch SFX + audio ducking otomatis',
            cutTiming: '00:08 - 00:12',
          },
          {
            scene: 4,
            title: 'Call to Action (Detik 12-15)',
            narration: 'Coba obeeMotion sekarang dan gandakan kecepatan produksi kontenmu.',
            visualBroll: 'Badge "Created with obeeMotion" menyala dengan partikel neon.',
            audioCue: 'Outro punch chord & chime',
            cutTiming: '00:12 - 00:15',
          },
        ],
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Buat skrip video & storyboard profesional berdurasi pendek (15-30 detik) untuk konsep: "${concept || 'AI Video Editor masa depan'}".
Audiens: ${targetAudience || 'Kreator konten & Startup'}. Platform: ${platform || 'TikTok/Reels/YouTube Shorts'}.
Berikan 4 adegan dengan hook kuat, deskripsi visual B-roll yang memukau, arahan audio/SFX, dan estimasi potongan waktu (cutTiming). Gunakan Bahasa Indonesia.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            storyboard: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  scene: { type: Type.NUMBER },
                  title: { type: Type.STRING },
                  narration: { type: Type.STRING },
                  visualBroll: { type: Type.STRING },
                  audioCue: { type: Type.STRING },
                  cutTiming: { type: Type.STRING },
                },
                required: ['scene', 'title', 'narration', 'visualBroll', 'cutTiming'],
              },
            },
          },
          required: ['storyboard'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ success: true, storyboard: parsed.storyboard });
  } catch (err) {
    console.error('Error in /api/ai/storyboard:', err);
    res.status(500).json({ error: 'Gagal membuat storyboard' });
  }
});

// Helper: Generate Indonesian TTS Voiceover using gemini-3.8-flash-lite-tts on v1beta (Free-tier supported)
async function synthesizeExplainerVoiceover(
  narrationText: string,
  voiceName: string,
  videoType: string
): Promise<{ audioDataUrl: string | null; warning?: string }> {
  const aiV1Beta = createAiClient('v1beta');
  if (!aiV1Beta) {
    return {
      audioDataUrl: null,
      warning: 'GEMINI_API_KEY belum terkonfigurasi di server.',
    };
  }

  const validVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
  const selectedVoice = validVoices.includes(voiceName) ? voiceName : 'Kore';

  const styleMap: Record<string, string> = {
    tutorial: 'Clear, warm, engaging Indonesian presenter explaining concepts smoothly and enthusiastically',
    iklan: 'Energetic, persuasive, upbeat Indonesian commercial voiceover with crisp pacing',
    editorial: 'Articulate, thoughtful, authoritative Indonesian editorial narrator with confident cadence',
  };

  let lastErr: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ttsResponse = await aiV1Beta.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: narrationText,
                speechMetadata: {
                  style: styleMap[videoType] || styleMap.tutorial,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
        },
      });

      const part = ttsResponse.candidates?.[0]?.content?.parts?.[0];
      const base64Audio = part?.inlineData?.data;

      if (!base64Audio) {
        return {
          audioDataUrl: null,
          warning: 'Audio voiceover tidak dikembalikan oleh model TTS.',
        };
      }

      const mimeType = part?.inlineData?.mimeType || 'audio/wav';
      return {
        audioDataUrl: `data:${mimeType};base64,${base64Audio}`,
      };
    } catch (ttsErr: any) {
      lastErr = ttsErr;
      const errStatus = ttsErr?.status || ttsErr?.statusCode;
      if (attempt === 0 && (errStatus === 503 || String(ttsErr?.message || '').includes('503'))) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      break;
    }
  }

  console.error('TTS synthesis error:', lastErr);
  return {
    audioDataUrl: null,
    warning:
      lastErr?.message ||
      'Gagal membuat suara narator AI. Slide animasi tetap siap digunakan.',
  };
}

// AI Motion Explainer & Voiceover Generator
app.post('/api/ai/explainer', async (req: Request, res: Response) => {
  try {
    const {
      prompt,
      videoType = 'tutorial',
      theme = 'smartboard-dark',
      voiceName = 'Kore',
      durationTarget = 18,
    } = req.body;

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt topik video wajib diisi.' });
    }

    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY belum tersedia di server. Silakan periksa pengaturan Environment Variables.',
      });
    }

    const slideCount = durationTarget >= 25 ? 5 : durationTarget >= 15 ? 4 : 3;
    const typeLabel =
      videoType === 'iklan'
        ? 'Video Iklan Produk / Promosi Persuasif'
        : videoType === 'editorial'
        ? 'Video Editorial / Analisis Mendalam'
        : 'Video Tutorial / Explainer Edukatif';

    const systemInstruction = `Kamu adalah Creative Director, Scriptwriter, dan Motion-Graphic Designer profesional berbahasa Indonesia.
Tugasmu adalah mengubah prompt pengguna menjadi struktur video Motion Explainer lengkap (seperti presentasi smartboard interaktif modern yang sinkron dengan narasi).

Aturan ketat:
1. Buat tepat ${slideCount} slide berurutan yang mengalir alami seperti satu narasi utuh dari hook hingga penutup.
2. Gunakan Bahasa Indonesia yang natural, luwes saat diucapkan narator, tidak kaku, dan berdampak kuat.
3. Variasikan layout slide agar visual menarik:
   - Slide 1: "hero-hook" (judul besar menarik + 2-3 poin pembuka singkat)
   - Slide tengah: gunakan kombinasi "bullet-steps" (langkah bernomor dengan ikon emoji), "comparison-flow" (2 kolom kiri -> kanan dengan panah penghubung, cocok untuk masalah vs solusi atau profil vs value), atau "big-stat" (angka/fakta sorotan besar + 2-3 poin pendukung)
   - Slide terakhir: "cta-finale" (kesimpulan kuat / call-to-action + 2-3 badge hasil akhir)
4. Setiap teks judul, label, dan deskripsi poin di layar HARUS ringkas dan mudah dibaca di layar video (judul maks 5 kata, deskripsi poin maks 7 kata).
5. Panjang narasi per slide disesuaikan agar total durasi nyaman di sekitar ${durationTarget} detik (sekitar 10-16 kata per slide).
6. Gunakan emoji tunggal yang sangat relevan di field "icon" (contoh: "🎯", "⚡", "💡", "🚀", "📈", "⏱️", "🏆", "🔥", "✅").
7. Untuk slide bertipe "comparison-flow", WAJIB mengisi "leftColumnTitle", "items" (2-3 poin kiri), "rightColumnTitle", dan "rightItems" (2-3 poin kanan).
8. Warna "accentColor" gunakan hex cerah yang kontras (misal "#38bdf8", "#facc15", "#4ade80", "#f472b6", "#a78bfa").`;

    const userPrompt = `Jenis Video: ${typeLabel}
Target Durasi: sekitar ${durationTarget} detik (${slideCount} slide)
Prompt Pengguna: "${prompt.trim()}"

Buat paket Motion Explainer lengkap dalam format JSON sesuai schema.`;

    const explainerConfig = {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Judul utama singkat 2-4 kata (huruf kapital cocok untuk header papan)' },
          subtitle: { type: Type.STRING, description: 'Subjudul atau tagline singkat' },
          slides: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                badge: { type: Type.STRING, description: 'Label kecil di atas slide, misal LANGKAH 1, MASALAH, SOLUSI' },
                title: { type: Type.STRING, description: 'Judul slide maksimal 5 kata' },
                subtitle: { type: Type.STRING, description: 'Subjudul singkat opsional' },
                layout: {
                  type: Type.STRING,
                  description: 'Pilih salah satu: hero-hook, bullet-steps, comparison-flow, big-stat, cta-finale',
                },
                narration: { type: Type.STRING, description: 'Kalimat narasi natural yang diucapkan narator selama slide ini' },
                durationSec: { type: Type.NUMBER, description: 'Estimasi durasi slide dalam detik (3.5 - 7)' },
                accentColor: { type: Type.STRING, description: 'Kode warna hex aksen, misal #38bdf8' },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      icon: { type: Type.STRING },
                      title: { type: Type.STRING },
                      desc: { type: Type.STRING },
                    },
                    required: ['icon', 'title', 'desc'],
                  },
                },
                leftColumnTitle: { type: Type.STRING },
                rightColumnTitle: { type: Type.STRING },
                rightItems: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      icon: { type: Type.STRING },
                      title: { type: Type.STRING },
                      desc: { type: Type.STRING },
                    },
                    required: ['icon', 'title', 'desc'],
                  },
                },
                highlightStat: { type: Type.STRING, description: 'Angka atau kata sorotan besar, misal 3X LIPAT atau 100% FIT' },
                highlightLabel: { type: Type.STRING, description: 'Keterangan singkat di bawah highlightStat' },
              },
              required: ['badge', 'title', 'layout', 'narration', 'durationSec', 'accentColor', 'items'],
            },
          },
        },
        required: ['title', 'subtitle', 'slides'],
      },
    };

    const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
    let response: any = null;
    let lastGenErr: any = null;

    for (const modelName of candidateModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await ai.models.generateContent({
            model: modelName,
            contents: userPrompt,
            config: explainerConfig,
          });
          break;
        } catch (err: any) {
          lastGenErr = err;
          const errStr = String(err?.message || '');
          const errCode = err?.status || err?.statusCode;
          const isTransient = errCode === 503 || errCode === 429 || errStr.includes('503') || errStr.includes('UNAVAILABLE');
          if (isTransient && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }
          break;
        }
      }
      if (response) break;
    }

    if (!response) {
      throw lastGenErr || new Error('Model AI sedang sibuk. Silakan coba lagi sebentar.');
    }

    const parsed = JSON.parse(response.text || '{}');
    const rawSlides = Array.isArray(parsed.slides) ? parsed.slides : [];

    if (rawSlides.length === 0) {
      return res.status(502).json({ error: 'AI tidak menghasilkan slide. Silakan coba prompt yang lebih spesifik.' });
    }

    const validLayouts = new Set([
      'hero-hook',
      'bullet-steps',
      'comparison-flow',
      'big-stat',
      'cta-finale',
    ]);

    let cursor = 0;
    const slides = rawSlides.map((s: any, idx: number) => {
      const dur = Math.max(3, Math.min(9, Number(s.durationSec) || 4.5));
      const startSec = Number(cursor.toFixed(2));
      cursor += dur;
      const endSec = Number(cursor.toFixed(2));
      return {
        id: `exp-slide-${Date.now()}-${idx}`,
        badge: s.badge || `BAGIAN ${idx + 1}`,
        title: s.title || `Slide ${idx + 1}`,
        subtitle: s.subtitle || '',
        layout: validLayouts.has(s.layout) ? s.layout : idx === 0 ? 'hero-hook' : 'bullet-steps',
        narration: s.narration || '',
        startSec,
        endSec,
        accentColor: s.accentColor || '#38bdf8',
        items: Array.isArray(s.items) ? s.items.slice(0, 4) : [],
        leftColumnTitle: s.leftColumnTitle || '',
        rightColumnTitle: s.rightColumnTitle || '',
        rightItems: Array.isArray(s.rightItems) ? s.rightItems.slice(0, 4) : [],
        highlightStat: s.highlightStat || '',
        highlightLabel: s.highlightLabel || '',
      };
    });

    const fullNarration = slides
      .map((s: any) => s.narration.trim())
      .filter(Boolean)
      .join(' ');

    const ttsResult = await synthesizeExplainerVoiceover(
      fullNarration,
      voiceName,
      videoType
    );

    return res.json({
      success: true,
      explainer: {
        id: `explainer-${Date.now()}`,
        title: parsed.title || 'AI EXPLAINER',
        subtitle: parsed.subtitle || prompt.trim().slice(0, 60),
        videoType,
        theme,
        voiceName,
        fullNarration,
        audioUrl: ttsResult.audioDataUrl || undefined,
        slides,
        totalDuration: Number(cursor.toFixed(2)),
        active: true,
      },
      audioWarning: ttsResult.warning || null,
    });
  } catch (err: any) {
    console.error('Error in /api/ai/explainer:', err);
    const status = err?.status || err?.statusCode || 500;
    const message =
      status === 429
        ? 'Kuota API sedang penuh (429). Tunggu beberapa saat lalu coba lagi.'
        : status === 403 || status === 400
        ? `API Key tidak valid atau tidak memiliki izin (${status}). Periksa pengaturan GEMINI_API_KEY.`
        : err?.message || 'Gagal membuat Motion Explainer. Silakan coba lagi.';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

// Regenerate AI Voiceover only
app.post('/api/ai/explainer-voiceover', async (req: Request, res: Response) => {
  try {
    const { narration, voiceName = 'Kore', videoType = 'tutorial' } = req.body;
    if (!narration || typeof narration !== 'string' || !narration.trim()) {
      return res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
    }
    const ttsResult = await synthesizeExplainerVoiceover(
      narration.trim(),
      voiceName,
      videoType
    );
    if (!ttsResult.audioDataUrl) {
      return res.status(502).json({
        error: ttsResult.warning || 'Gagal menghasilkan audio voiceover.',
      });
    }
    return res.json({
      success: true,
      audioUrl: ttsResult.audioDataUrl,
    });
  } catch (err: any) {
    console.error('Error in /api/ai/explainer-voiceover:', err);
    return res.status(500).json({ error: err?.message || 'Gagal memproses voiceover.' });
  }
});

// Multi-Engine Indonesian Narrator Personas:
// 1. Microsoft Edge Neural TTS (100% Free, no API key)
// 2. ElevenLabs Multilingual v2 (Free Tier 10k chars/mo via server-side ELEVENLABS_API_KEY)
// 3. Gemini 2.5 Flash TTS (Built-in 6 personas, 100% preserved)
interface ServerNarratorPersona {
  provider: 'edge' | 'elevenlabs' | 'gemini';
  voiceName: string;
  defaultStyle: string;
  label: string;
  edgeRateOffsetPct?: number;
  edgePitchHz?: number;
  elevenLabsVoiceId?: string;
  elevenLabsGender?: 'male' | 'female';
}

const CAPTION_NARRATOR_PERSONAS: Record<string, ServerNarratorPersona> = {
  // Microsoft Edge Neural TTS (Free, Native Indonesian)
  edge_gadis: {
    provider: 'edge',
    voiceName: 'id-ID-GadisNeural',
    defaultStyle: 'Natural clear Indonesian female neural voice',
    label: 'Gadis — Jernih & Natural (Edge Gratis)',
    edgeRateOffsetPct: 0,
    edgePitchHz: 0,
  },
  edge_ardi: {
    provider: 'edge',
    voiceName: 'id-ID-ArdiNeural',
    defaultStyle: 'Natural crisp Indonesian male neural voice',
    label: 'Ardi — Tegas & Jelas (Edge Gratis)',
    edgeRateOffsetPct: 0,
    edgePitchHz: 0,
  },
  edge_gadis_ceria: {
    provider: 'edge',
    voiceName: 'id-ID-GadisNeural',
    defaultStyle: 'Upbeat fast-paced Indonesian female neural voice',
    label: 'Gadis Ceria — Cepat & Energik (Edge Gratis)',
    edgeRateOffsetPct: 8,
    edgePitchHz: 3,
  },
  edge_ardi_berat: {
    provider: 'edge',
    voiceName: 'id-ID-ArdiNeural',
    defaultStyle: 'Calm deep documentary Indonesian male neural voice',
    label: 'Ardi Santai — Hangat & Dokumenter (Edge Gratis)',
    edgeRateOffsetPct: -5,
    edgePitchHz: -4,
  },

  // ElevenLabs Free Tier (Multilingual v2 — Server-side ELEVENLABS_API_KEY)
  el_sarah: {
    provider: 'elevenlabs',
    voiceName: 'Sarah',
    elevenLabsVoiceId: 'EXAVITQu4vr4xnSDxMaL',
    elevenLabsGender: 'female',
    defaultStyle: 'Warm confident human-like female narrator',
    label: 'Sarah — Hangat & Manusiawi (ElevenLabs)',
  },
  el_roger: {
    provider: 'elevenlabs',
    voiceName: 'Roger',
    elevenLabsVoiceId: 'CwhRBWXzGAHq8TQ4Fs17',
    elevenLabsGender: 'male',
    defaultStyle: 'Laid-back conversational male narrator',
    label: 'Roger — Santai & Gaya Ngobrol (ElevenLabs)',
  },
  el_adam: {
    provider: 'elevenlabs',
    voiceName: 'Adam',
    elevenLabsVoiceId: 'pNInz6obpgDQGcFmaJgB',
    elevenLabsGender: 'male',
    defaultStyle: 'Deep authoritative cinematic male narrator',
    label: 'Adam — Berat & Sinematik (ElevenLabs)',
  },
  el_rachel: {
    provider: 'elevenlabs',
    voiceName: 'Rachel',
    elevenLabsVoiceId: '21m00Tcm4TlvDq8ikWAM',
    elevenLabsGender: 'female',
    defaultStyle: 'Soft expressive persuasive female narrator',
    label: 'Rachel — Lembut & Persuasif (ElevenLabs)',
  },

  // Gemini 2.5 Flash TTS (Built-in 6 Personas — Preserved)
  arya: {
    provider: 'gemini',
    voiceName: 'Puck',
    defaultStyle: 'Energetic, friendly, upbeat Indonesian commercial narrator',
    label: 'Arya — Energik & Ramah',
  },
  nadia: {
    provider: 'gemini',
    voiceName: 'Kore',
    defaultStyle: 'Clear, articulate, warm Indonesian presenter',
    label: 'Nadia — Profesional & Jelas',
  },
  bima: {
    provider: 'gemini',
    voiceName: 'Charon',
    defaultStyle: 'Deep, calm, authoritative Indonesian brand narrator',
    label: 'Bima — Berat & Elegan',
  },
  siti: {
    provider: 'gemini',
    voiceName: 'Zephyr',
    defaultStyle: 'Relaxed, conversational, warm Indonesian storyteller',
    label: 'Siti — Santai & Hangat',
  },
  raka: {
    provider: 'gemini',
    voiceName: 'Fenrir',
    defaultStyle: 'Confident, crisp, informative Indonesian host',
    label: 'Raka — Tegas & Informatif',
  },
  laras: {
    provider: 'gemini',
    voiceName: 'Aoede',
    defaultStyle: 'Soft, persuasive, natural Indonesian lifestyle narrator',
    label: 'Laras — Lembut & Persuasif',
  },
};

function escapeXmlForSsml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function synthesizeEdgeNeuralTts(
  cleanedText: string,
  persona: ServerNarratorPersona,
  speakingRate: number
): Promise<{ audioUrl: string; voiceName: string; modelUsed: string }> {
  const safeRate = Number.isFinite(speakingRate) ? Math.max(0.75, Math.min(1.35, speakingRate)) : 1.0;
  const totalRatePct = Math.round((safeRate - 1.0) * 100 + (persona.edgeRateOffsetPct || 0));
  const clampedRatePct = Math.max(-30, Math.min(35, totalRatePct));
  const rateStr = `${clampedRatePct >= 0 ? '+' : ''}${clampedRatePct}%`;
  const pitchHz = Math.max(-15, Math.min(15, persona.edgePitchHz || 0));
  const pitchStr = `${pitchHz >= 0 ? '+' : ''}${pitchHz}Hz`;

  const escapedText = escapeXmlForSsml(cleanedText.slice(0, 5000));
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 12000,
    synthesisTimeoutMs: 25000,
  });

  try {
    await tts.setMetadata(persona.voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapedText, {
      rate: rateStr,
      pitch: pitchStr,
    });

    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    const mp3Buf = Buffer.concat(chunks);
    if (!mp3Buf.length) {
      throw new Error('Microsoft Edge Neural tidak mengembalikan data audio.');
    }

    return {
      audioUrl: `data:audio/mpeg;base64,${mp3Buf.toString('base64')}`,
      voiceName: persona.voiceName,
      modelUsed: 'msedge-neural-tts',
    };
  } finally {
    try {
      tts.close();
    } catch {
      // ignore socket close errors
    }
  }
}

async function resolveFallbackElevenLabsVoiceId(
  apiKey: string,
  preferredGender: 'male' | 'female' = 'female'
): Promise<{ voiceId: string; name: string } | null> {
  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    method: 'GET',
    headers: {
      'xi-api-key': apiKey,
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as {
    voices?: Array<{
      voice_id?: string;
      name?: string;
      labels?: { gender?: string };
    }>;
  } | null;
  const voices = Array.isArray(data?.voices) ? data.voices.filter((v) => v?.voice_id) : [];
  if (!voices.length) return null;

  const matched =
    voices.find((v) => (v.labels?.gender || '').toLowerCase() === preferredGender) || voices[0];
  return matched?.voice_id
    ? { voiceId: matched.voice_id, name: matched.name || 'ElevenLabs Voice' }
    : null;
}

async function synthesizeElevenLabsTts(
  cleanedText: string,
  persona: ServerNarratorPersona
): Promise<{ audioUrl: string; voiceName: string; modelUsed: string }> {
  const apiKey = getElevenLabsApiKey();
  if (!apiKey) {
    const err = new Error(
      'ELEVENLABS_API_KEY belum dipasang di server/Vercel. Daftar gratis di elevenlabs.io (10.000 karakter/bulan), buat API Key, lalu tambahkan ELEVENLABS_API_KEY di Environment Variables Vercel — atau pilih suara Microsoft Edge Neural yang 100% gratis tanpa API Key.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }

  // Cap text length sensibly to preserve ElevenLabs free-tier monthly quota
  const textForEleven = cleanedText.slice(0, 2500);
  const modelId = 'eleven_multilingual_v2';
  const callElevenLabs = async (targetVoiceId: string) => {
    const safeVoiceId = encodeURIComponent(targetVoiceId);
    return fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${safeVoiceId}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: textForEleven,
          model_id: modelId,
          voice_settings: {
            stability: 0.48,
            similarity_boost: 0.78,
            style: 0.25,
            use_speaker_boost: true,
          },
        }),
      }
    );
  };

  let activeVoiceId = persona.elevenLabsVoiceId || 'EXAVITQu4vr4xnSDxMaL';
  let activeVoiceName = persona.voiceName;
  let resp = await callElevenLabs(activeVoiceId);

  // If account doesn't have legacy premade voice ID (e.g. newer 2026 accounts), auto-pick an available account voice
  if (resp.status === 404 || resp.status === 400) {
    const fallbackVoice = await resolveFallbackElevenLabsVoiceId(
      apiKey,
      persona.elevenLabsGender || 'female'
    );
    if (fallbackVoice) {
      activeVoiceId = fallbackVoice.voiceId;
      activeVoiceName = fallbackVoice.name;
      resp = await callElevenLabs(activeVoiceId);
    }
  }

  if (!resp.ok) {
    const errPayload = (await resp.json().catch(() => null)) as {
      detail?: { status?: string; message?: string } | string;
    } | null;
    const detailMsg =
      typeof errPayload?.detail === 'string'
        ? errPayload.detail
        : errPayload?.detail?.message || '';

    const err = new Error(
      resp.status === 401
        ? 'ELEVENLABS_API_KEY tidak valid atau belum memiliki izin Text-to-Speech. Periksa kembali API Key ElevenLabs Anda di Vercel.'
        : resp.status === 429 || detailMsg.toLowerCase().includes('quota')
        ? 'Kuota ElevenLabs Free bulan ini sudah habis atau mencapai batas permintaan. Gunakan suara Microsoft Edge Neural (Gratis) sebagai alternatif.'
        : detailMsg || `ElevenLabs gagal menghasilkan audio (HTTP ${resp.status}).`
    ) as Error & { statusCode?: number };
    err.statusCode = resp.status === 401 || resp.status === 429 ? resp.status : 502;
    throw err;
  }

  const audioBuf = Buffer.from(await resp.arrayBuffer());
  if (!audioBuf.length) {
    throw new Error('ElevenLabs tidak mengembalikan data audio.');
  }

  return {
    audioUrl: `data:audio/mpeg;base64,${audioBuf.toString('base64')}`,
    voiceName: activeVoiceName,
    modelUsed: modelId,
  };
}

// Non-sensitive TTS engine availability check (exposes booleans only, never API keys)
app.get('/api/ai/tts-providers', (_req: Request, res: Response) => {
  res.json({
    edge: true,
    elevenlabs: Boolean(getElevenLabsApiKey()),
    gemini: Boolean(getGeminiApiKey()),
  });
});

function pcm24kMonoToWavBase64(rawBase64: string, mimeType = ''): string {
  const inputBuf = Buffer.from(rawBase64, 'base64');
  // Already a valid RIFF/WAVE file
  if (
    mimeType.toLowerCase().includes('wav') ||
    (inputBuf.length >= 12 &&
      inputBuf.toString('ascii', 0, 4) === 'RIFF' &&
      inputBuf.toString('ascii', 8, 12) === 'WAVE')
  ) {
    return `data:audio/wav;base64,${inputBuf.toString('base64')}`;
  }

  // Extract sample rate if specified in mimeType (e.g. audio/L16;codec=pcm;rate=24000)
  const rateMatch = mimeType.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]))) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = inputBuf.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 4, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 4, 'ascii');
  header.write('fmt ', 12, 4, 'ascii');
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 4, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  const wavBuffer = Buffer.concat([header, inputBuf]);
  return `data:audio/wav;base64,${wavBuffer.toString('base64')}`;
}

app.post('/api/ai/caption-voiceover', async (req: Request, res: Response) => {
  try {
    const {
      text,
      voiceId = 'nadia',
      styleHint,
      speakingRate = 1.0,
    } = req.body || {};

    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Teks caption untuk dibacakan tidak boleh kosong.' });
    }

    const cleanedText = text
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/[#*_~`|>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 6000);

    if (!cleanedText) {
      return res.status(400).json({ error: 'Teks caption tidak mengandung kata yang bisa dibacakan.' });
    }

    const normalizedVoiceId =
      typeof voiceId === 'string' && voiceId.toLowerCase() in CAPTION_NARRATOR_PERSONAS
        ? voiceId.toLowerCase()
        : 'nadia';
    const persona = CAPTION_NARRATOR_PERSONAS[normalizedVoiceId];
    const rateNum = Number(speakingRate);

    // Provider 1: Microsoft Edge Neural TTS (100% Free, Native Indonesian, No API Key)
    if (persona.provider === 'edge') {
      try {
        const edgeRes = await synthesizeEdgeNeuralTts(cleanedText, persona, rateNum);
        return res.json({
          success: true,
          audioUrl: edgeRes.audioUrl,
          voiceId: normalizedVoiceId,
          voiceName: edgeRes.voiceName,
          voiceLabel: persona.label,
          provider: 'edge',
          modelUsed: edgeRes.modelUsed,
        });
      } catch (edgeErr: any) {
        console.error('Error in Microsoft Edge Neural TTS:', edgeErr);
        return res.status(502).json({
          error:
            edgeErr?.message ||
            'Koneksi ke Microsoft Edge Neural sedang sibuk. Silakan coba lagi atau pilih narator lain.',
        });
      }
    }

    // Provider 2: ElevenLabs Free Tier (Multilingual v2 — Server-side ELEVENLABS_API_KEY)
    if (persona.provider === 'elevenlabs') {
      try {
        const elRes = await synthesizeElevenLabsTts(cleanedText, persona);
        return res.json({
          success: true,
          audioUrl: elRes.audioUrl,
          voiceId: normalizedVoiceId,
          voiceName: elRes.voiceName,
          voiceLabel: persona.label,
          provider: 'elevenlabs',
          modelUsed: elRes.modelUsed,
        });
      } catch (elErr: any) {
        const statusCode =
          typeof elErr?.statusCode === 'number' && elErr.statusCode >= 400 && elErr.statusCode < 600
            ? elErr.statusCode
            : 502;
        console.error('Error in ElevenLabs TTS:', elErr?.message || elErr);
        return res.status(statusCode).json({
          error: elErr?.message || 'Gagal menghasilkan suara dari ElevenLabs.',
        });
      }
    }

    // Provider 3: Gemini 2.5 Flash TTS (Built-in, 100% preserved)
    const aiV1Beta = createAiClient('v1beta');
    if (!aiV1Beta) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY belum terkonfigurasi di server. Gunakan suara Microsoft Edge Neural (Gratis) yang aktif tanpa API Key.',
      });
    }

    const effectiveStyle =
      typeof styleHint === 'string' && styleHint.trim()
        ? styleHint.trim().slice(0, 220)
        : persona.defaultStyle;
    const paceInstruction =
      Number.isFinite(rateNum) && rateNum < 0.92
        ? 'Pace slightly slower and measured for clarity.'
        : Number.isFinite(rateNum) && rateNum > 1.08
        ? 'Pace slightly brisk and energetic like short-form social media.'
        : 'Use a natural conversational Indonesian speaking pace.';

    const ttsPrompt = [
      `Read the following Indonesian video narration naturally as a ${effectiveStyle}.`,
      `${paceInstruction}`,
      'Use authentic Indonesian pronunciation, warm expressive intonation, and brief human breathing pauses at commas and periods. Never sound stiff or robotic.',
      'Do NOT read punctuation names, brackets, emojis, or symbols aloud, and do NOT add any intro or extra commentary — speak ONLY the narration text below:',
      '',
      cleanedText,
    ].join('\n');

    const candidateModels = ['gemini-2.5-flash-preview-tts', 'gemini-3.8-flash-lite-tts'];
    let lastErr: any = null;

    for (const modelName of candidateModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const isLegacyPreview = modelName === 'gemini-2.5-flash-preview-tts';
          // Aoede is supported on gemini-2.5-flash-preview-tts; if falling back to lite-tts, map Aoede -> Zephyr safely
          const effectiveVoiceName =
            !isLegacyPreview && persona.voiceName === 'Aoede' ? 'Zephyr' : persona.voiceName;

          const ttsResponse = await aiV1Beta.models.generateContent({
            model: modelName,
            contents: [
              {
                role: 'user',
                parts: [
                  isLegacyPreview
                    ? { text: ttsPrompt }
                    : {
                        text: cleanedText,
                        speechMetadata: {
                          style: `${effectiveStyle}. ${paceInstruction} Natural Indonesian pronunciation with human comma and period pauses.`,
                        },
                      },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: effectiveVoiceName,
                  },
                },
              },
            },
          });

          const parts = ttsResponse.candidates?.[0]?.content?.parts || [];
          const audioPart = parts.find((p: any) => p?.inlineData?.data);
          const base64Audio = audioPart?.inlineData?.data;
          const mimeType = audioPart?.inlineData?.mimeType || 'audio/L16;codec=pcm;rate=24000';

          if (!base64Audio) {
            lastErr = new Error('Model Gemini TTS tidak mengembalikan data audio.');
            break;
          }

          const audioUrl = pcm24kMonoToWavBase64(base64Audio, mimeType);
          return res.json({
            success: true,
            audioUrl,
            voiceId: normalizedVoiceId,
            voiceName: effectiveVoiceName,
            voiceLabel: persona.label,
            modelUsed: modelName,
          });
        } catch (ttsErr: any) {
          lastErr = ttsErr;
          const status = ttsErr?.status || ttsErr?.statusCode;
          const msg = String(ttsErr?.message || '');
          if (attempt === 0 && (status === 503 || msg.includes('503'))) {
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }
          break;
        }
      }
    }

    console.error('Error in /api/ai/caption-voiceover:', lastErr);
    return res.status(502).json({
      error:
        lastErr?.message ||
        'Gagal menghasilkan suara narator AI. Pastikan GEMINI_API_KEY aktif lalu coba lagi.',
    });
  } catch (err: any) {
    console.error('Unhandled error in /api/ai/caption-voiceover:', err);
    return res.status(500).json({ error: err?.message || 'Gagal memproses narator AI.' });
  }
});

// AI Documentary B-Roll Generator
app.post('/api/ai/documentary-broll', async (req: Request, res: Response) => {
  try {
    const {
      topicOrScript,
      duration = 15,
      clipCount = 4,
      displayMode = 'cutaway',
    } = req.body;

    if (!topicOrScript || typeof topicOrScript !== 'string' || !topicOrScript.trim()) {
      return res.status(400).json({ error: 'Topik atau potongan naskah tidak boleh kosong.' });
    }

    const ai = createAiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY belum terkonfigurasi di server.',
      });
    }

    const count = Math.max(2, Math.min(6, Number(clipCount) || 4));
    const totalDur = Math.max(8, Number(duration) || 15);
    const mode: 'cutaway' | 'overlay' = displayMode === 'overlay' ? 'overlay' : 'cutaway';

    const brollPrompt = `Kamu adalah Motion Graphics Director bergaya channel YouTube edukasi bisnis & finansial seperti Raymond Chin.
Buatkan tepat ${count} klip B-Roll motion graphics yang bervariasi dan tajam dalam Bahasa Indonesia dari topik/naskah berikut:
"${topicOrScript.trim()}"

Kembalikan HANYA JSON valid dengan format persis seperti ini (JANGAN tambah teks lain, JANGAN ulangi karakter, isi HANYA field yang relevan untuk template masing-masing klip):
{
  "summary": "Ringkasan 1 kalimat singkat",
  "clips": [
    {
      "title": "Nama klip maks 4 kata",
      "template": "newspaper-highlight",
      "accentColor": "#facc15",
      "headline": "Headline singkat maks 7 kata",
      "sourceName": "BISNIS INSIGHT • 2026",
      "bodyText": "2 kalimat tajam maks 24 kata tentang fakta utama.",
      "highlightPhrase": "frasa kunci persis dari bodyText",
      "stampText": "FAKTA"
    },
    {
      "title": "Nama klip maks 4 kata",
      "template": "chart-trend",
      "accentColor": "#f43f5e",
      "headline": "Judul grafik maks 6 kata",
      "subheadline": "Subjudul singkat",
      "chartStyle": "line",
      "chartUnit": "%",
      "trendLabel": "+45%",
      "isPositiveTrend": false,
      "dataPoints": [
        { "label": "2022", "value": 20 },
        { "label": "2023", "value": 32 },
        { "label": "2024", "value": 45 },
        { "label": "2025", "value": 65 }
      ]
    },
    {
      "title": "Nama klip maks 4 kata",
      "template": "big-counter",
      "accentColor": "#4ade80",
      "headline": "Judul counter maks 6 kata",
      "subheadline": "Penjelasan singkat",
      "counterPrefix": "",
      "counterTarget": 70,
      "counterSuffix": "%",
      "counterPoints": ["Poin 1 singkat", "Poin 2 singkat", "Poin 3 singkat"]
    },
    {
      "title": "Nama klip maks 4 kata",
      "template": "timeline-vs",
      "accentColor": "#38bdf8",
      "headline": "Judul perbandingan maks 6 kata",
      "timelineMode": "vs",
      "vsLeftTitle": "CARA LAMA",
      "vsLeftPoints": ["Poin salah 1", "Poin salah 2", "Poin salah 3"],
      "vsRightTitle": "CARA CERDAS",
      "vsRightPoints": ["Poin benar 1", "Poin benar 2", "Poin benar 3"]
    }
  ]
}

ATURAN:
- Hasilkan tepat ${count} objek di dalam array "clips".
- Variasikan "template" di antara: "newspaper-highlight", "chart-trend", "big-counter", "timeline-vs", "chat-bubble", "quote-tweet", "search-bar", "checklist-steps", "dashboard-mockup", "kinetic-quote", "notification-pop", "donut-progress", "definition-card", "step-progress", "browser-scroll".
- Untuk "timeline-vs" boleh pakai "timelineMode": "timeline" dengan "timelineItems": [{"label":"2022","title":"Fase 1","desc":"Singkat maks 5 kata"}, ...3 item], ATAU "vs", ATAU "pros-cons" (Kelebihan ✓ vs Kekurangan ✕).
- Untuk "chat-bubble" isi: "chatContactName", "chatStatus" ("Online"), "chatMessages": [{"sender":"left"|"right","text":"pesan singkat","time":"09:41"}, ...2-3 item].
- Untuk "quote-tweet" isi: "headline" (isi tweet maks 18 kata), "highlightPhrase" (frasa kunci), "socialAuthor", "socialHandle" ("@handle"), "socialLikes" ("18,4K"), "socialReposts" ("3,1K"), "socialReplies" ("640").
- Untuk "search-bar" isi: "headline" (kata kunci pencarian), "subheadline" (ringkasan jawaban instan), "searchSuggestions": [3 saran pencarian].
- Untuk "checklist-steps" isi: "headline", "checklistMode": "check"|"warning", "checklistItems": [3-4 poin singkat].
- Untuk "dashboard-mockup" isi: "dashboardDomain" ("app.analytics.io/revenue"), "dashboardMetricLabel", "dashboardMetricValue" ("Rp 1,4M"), "dashboardDelta" ("+38%"), "isPositiveTrend": true|false, "dashboardKpis": [{"label":"Margin","value":"26%"}, ...3 item], "dataPoints": [5 titik].
- Untuk "kinetic-quote" isi: "sourceName" ("INSIGHT UTAMA"), "headline" (kutipan tajam maks 14 kata), "highlightPhrase" (2-4 kata kunci persis dari headline), "subheadline" (catatan singkat).
- Untuk "notification-pop" isi: "notifAppName" ("PAYMENT ALERT"), "notifTimeLabel" ("Baru saja"), "notifBadgeText" ("Rp"), "headline" (judul notifikasi), "bodyText" (pesan singkat).
- Untuk "donut-progress" isi: "headline", "subheadline", "donutPercent" (angka 10-98), "donutCenterLabel" ("RETENSI"), "donutLegendItems": [{"label":"Utama","value":"78%"},{"label":"Lainnya","value":"22%"}].
- Untuk "definition-card" isi: "headline" (istilah utama), "defCategory" ("KATA BENDA · BISNIS"), "defPhonetic" ("/is.ti.lah/"), "bodyText" (arti singkat), "highlightPhrase" (frasa kunci), "defExample" (contoh kalimat singkat).
- Untuk "step-progress" isi: "headline", "subheadline", "stepCurrent" (1-4), "stepTotal" (3-5), "stepLabels": [3-5 label 1 kata].
- Untuk "browser-scroll" isi: "sourceName", "browserUrl" ("https://..."), "headline", "highlightPhrase", "browserSections": [3 paragraf pendek].
- Warna accentColor pilih dari: "#facc15", "#4ade80", "#f43f5e", "#38bdf8", "#a855f7".
- Semua teks HARUS ringkas, padat, dan dalam Bahasa Indonesia.`;

    const brollConfig = {
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    };

    const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
    let parsed: any = null;
    let lastGenErr: any = null;

    for (const modelName of candidateModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: brollPrompt,
            config: brollConfig,
          });
          const rawText = (response.text || '').trim();
          const cleaned = rawText
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
          const candidateParsed = JSON.parse(cleaned);
          if (
            candidateParsed &&
            Array.isArray(candidateParsed.clips) &&
            candidateParsed.clips.length > 0
          ) {
            parsed = candidateParsed;
            break;
          }
          throw new Error('JSON valid tetapi daftar klip B-Roll kosong.');
        } catch (err: any) {
          lastGenErr = err;
          const errStr = String(err?.message || '');
          const errCode = err?.status || err?.statusCode;
          const isRetryable =
            errCode === 503 ||
            errCode === 429 ||
            errStr.includes('503') ||
            errStr.includes('UNAVAILABLE') ||
            err instanceof SyntaxError ||
            errStr.includes('JSON');
          console.warn(
            `[documentary-broll] ${modelName} attempt ${attempt + 1} failed (${errCode || err?.name || 'err'}): ${errStr.slice(0, 120)}`
          );
          if (isRetryable && attempt === 0) {
            await new Promise((r) => setTimeout(r, 900));
            continue;
          }
          break;
        }
      }
      if (parsed) break;
    }

    if (!parsed) {
      throw lastGenErr || new Error('Model AI sedang sibuk. Silakan coba lagi sebentar.');
    }

    const rawClips = Array.isArray(parsed.clips) ? parsed.clips : [];

    if (rawClips.length === 0) {
      return res.status(502).json({
        error: 'AI tidak menghasilkan klip B-Roll. Coba topik atau naskah yang lebih jelas.',
      });
    }

    const validTemplates = new Set([
      'newspaper-highlight',
      'chart-trend',
      'big-counter',
      'timeline-vs',
      'chat-bubble',
      'quote-tweet',
      'search-bar',
      'checklist-steps',
      'dashboard-mockup',
      'kinetic-quote',
      'notification-pop',
      'donut-progress',
      'definition-card',
      'step-progress',
      'browser-scroll',
    ]);

    const fallbackCycle = [
      'newspaper-highlight',
      'chart-trend',
      'big-counter',
      'timeline-vs',
      'chat-bubble',
      'quote-tweet',
      'search-bar',
      'checklist-steps',
      'dashboard-mockup',
      'kinetic-quote',
      'notification-pop',
      'donut-progress',
      'definition-card',
      'step-progress',
      'browser-scroll',
    ];

    const slotDuration = totalDur / rawClips.length;
    const clipDur = Math.max(2.6, Math.min(4.2, slotDuration * 0.85));

    const brolls = rawClips.slice(0, count).map((c: any, idx: number) => {
      const startSec = Number(Math.max(0.2, idx * slotDuration + Math.min(0.4, slotDuration * 0.08)).toFixed(2));
      const adjustedDur = Number(Math.min(clipDur, Math.max(2.0, totalDur - startSec)).toFixed(2));
      const template = validTemplates.has(c.template)
        ? c.template
        : fallbackCycle[idx % fallbackCycle.length];

      return {
        id: `doc-broll-${Date.now()}-${idx}`,
        title: c.title || c.headline?.slice(0, 26) || `B-Roll ${idx + 1}`,
        type: 'documentary',
        url: '',
        startSec,
        duration: adjustedDur,
        category: 'documentary',
        opacity: 1,
        blendMode: 'source-over',
        motionGraphic: {
          template,
          displayMode: mode,
          accentColor: c.accentColor || '#facc15',
          headline: c.headline || c.title || 'SOROTAN UTAMA',
          subheadline: c.subheadline || '',
          sourceName: c.sourceName || 'ANALISIS BISNIS • 2026',
          bodyText: c.bodyText || '',
          highlightPhrase: c.highlightPhrase || '',
          stampText: c.stampText || '',
          chartStyle: c.chartStyle === 'bar' ? 'bar' : 'line',
          chartUnit: c.chartUnit || '%',
          trendLabel: c.trendLabel || '+120%',
          isPositiveTrend: c.isPositiveTrend !== false,
          dataPoints: Array.isArray(c.dataPoints) ? c.dataPoints.slice(0, 7) : [],
          counterPrefix: c.counterPrefix || '',
          counterTarget: Number.isFinite(Number(c.counterTarget)) ? Number(c.counterTarget) : 100,
          counterSuffix: c.counterSuffix || '%',
          counterPoints: Array.isArray(c.counterPoints) ? c.counterPoints.slice(0, 3) : [],
          timelineMode:
            c.timelineMode === 'timeline'
              ? 'timeline'
              : c.timelineMode === 'pros-cons'
              ? 'pros-cons'
              : 'vs',
          timelineItems: Array.isArray(c.timelineItems) ? c.timelineItems.slice(0, 3) : [],
          vsLeftTitle: c.vsLeftTitle || 'CARA LAMA',
          vsLeftPoints: Array.isArray(c.vsLeftPoints) ? c.vsLeftPoints.slice(0, 3) : [],
          vsRightTitle: c.vsRightTitle || 'CARA BARU',
          vsRightPoints: Array.isArray(c.vsRightPoints) ? c.vsRightPoints.slice(0, 3) : [],
          chatContactName: c.chatContactName || 'Klien Bisnis',
          chatStatus: c.chatStatus || 'Online',
          chatMessages: Array.isArray(c.chatMessages) ? c.chatMessages.slice(0, 4) : [],
          socialAuthor: c.socialAuthor || 'Analis Konten',
          socialHandle: c.socialHandle || '@analiskonten',
          socialLikes: c.socialLikes || '18,4K',
          socialReposts: c.socialReposts || '3,2K',
          socialReplies: c.socialReplies || '640',
          searchSuggestions: Array.isArray(c.searchSuggestions) ? c.searchSuggestions.slice(0, 3) : [],
          checklistMode: c.checklistMode === 'warning' ? 'warning' : 'check',
          checklistItems: Array.isArray(c.checklistItems) ? c.checklistItems.slice(0, 4) : [],
          dashboardDomain: c.dashboardDomain || 'app.analytics.io/revenue',
          dashboardMetricLabel: c.dashboardMetricLabel || c.headline || 'Net Revenue',
          dashboardMetricValue: c.dashboardMetricValue || 'Rp 1,4M',
          dashboardDelta: c.dashboardDelta || '+38%',
          dashboardKpis: Array.isArray(c.dashboardKpis) ? c.dashboardKpis.slice(0, 3) : [],
          notifAppName: c.notifAppName || 'PAYMENT ALERT',
          notifTimeLabel: c.notifTimeLabel || 'Baru saja',
          notifBadgeText: c.notifBadgeText || 'Rp',
          donutPercent: Number.isFinite(Number(c.donutPercent))
            ? Math.max(0, Math.min(100, Number(c.donutPercent)))
            : 78,
          donutCenterLabel: c.donutCenterLabel || 'SCORE',
          donutLegendItems: Array.isArray(c.donutLegendItems) ? c.donutLegendItems.slice(0, 3) : [],
          defPhonetic: c.defPhonetic || '',
          defCategory: c.defCategory || 'KATA BENDA · BISNIS',
          defExample: c.defExample || '',
          stepCurrent: Number.isFinite(Number(c.stepCurrent)) ? Math.max(1, Number(c.stepCurrent)) : 2,
          stepTotal: Number.isFinite(Number(c.stepTotal)) ? Math.max(2, Number(c.stepTotal)) : 4,
          stepLabels: Array.isArray(c.stepLabels) ? c.stepLabels.slice(0, 8) : [],
          browserUrl: c.browserUrl || 'https://riset.bisnis.id/laporan-2026',
          browserSections: Array.isArray(c.browserSections) ? c.browserSections.slice(0, 4) : [],
        },
      };
    });

    return res.json({
      success: true,
      summary: parsed.summary || `Berhasil membuat ${brolls.length} klip B-Roll dokumenter bergaya Raymond Chin.`,
      brolls,
    });
  } catch (err: any) {
    console.error('Error in /api/ai/documentary-broll:', err);
    const errStr = String(err?.message || '');
    const status = err?.status || err?.statusCode || (errStr.includes('503') ? 503 : 500);
    const message =
      status === 503 || errStr.includes('UNAVAILABLE')
        ? 'Server AI sedang padat sementara (503). Tunggu beberapa detik lalu coba Generate lagi, atau buat langsung di tab Manual.'
        : status === 429
        ? 'Kuota API sedang penuh (429). Tunggu sebentar lalu coba lagi.'
        : err?.message || 'Gagal membuat B-Roll dokumenter. Silakan coba lagi.';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

// Real AI Auto-Caption from Video Audio (Gemini Audio Transcription -> Synced Timeline Captions)
app.post('/api/ai/auto-caption-audio', async (req: Request, res: Response) => {
  try {
    const {
      audioBase64,
      mimeType = 'audio/wav',
      durationSec = 15,
      style = 'alex-hormozi',
    } = req.body || {};

    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 100) {
      return res.status(400).json({
        error: 'Data audio tidak ditemukan. Pastikan video memiliki suara yang jelas.',
      });
    }

    const transcribeAi = createAiClient('v1beta');
    const defaultAi = createAiClient();
    if (!transcribeAi || !defaultAi) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY belum tersedia di server. Periksa Environment Variables.',
      });
    }

    const allowedMimes = new Set(['audio/wav', 'audio/mp3', 'audio/mpeg', 'audio/webm', 'audio/ogg', 'audio/mp4']);
    const safeMime = allowedMimes.has(String(mimeType)) ? String(mimeType) : 'audio/wav';
    const totalDur = Math.max(1, Math.min(300, Number(durationSec) || 15));
    const safeStyle =
      style === 'clean-minimal' || style === 'neon-glow' || style === 'karaoke'
        ? style
        : 'alex-hormozi';

    const audioPart = {
      inlineData: {
        mimeType: safeMime,
        data: audioBase64,
      },
    };

    const transcribePrompt =
      'Transcribe the spoken audio accurately in its original language (Indonesian or English). Preserve natural punctuation (periods, commas, question marks). Output ONLY the spoken transcript text with no prefixes, labels, or timestamps.';

    // gemini-3.5-transcribe requires v1beta (SDK >=3.0 defaults to v1);
    // fall back cleanly to fast audio-capable models on transient 503/404.
    const candidates: Array<{ client: GoogleGenAI; model: string }> = [
      { client: transcribeAi, model: 'gemini-3.5-transcribe' },
      { client: transcribeAi, model: 'gemini-3.5-flash-lite' },
      { client: defaultAi, model: 'gemini-4-hydrogen' },
    ];

    let rawTranscript = '';
    let lastErr: any = null;

    for (const candidate of candidates) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const transcribeResp = await candidate.client.models.generateContent({
            model: candidate.model,
            contents: {
              parts: [audioPart, { text: transcribePrompt }],
            },
          });
          rawTranscript = (transcribeResp.text || '').trim();
          if (rawTranscript) {
            lastErr = null;
            break;
          }
          // Empty output from primary transcribe model: try next candidate
          break;
        } catch (err: any) {
          lastErr = err;
          const code = err?.status || err?.statusCode;
          const msg = String(err?.message || '');
          const isTransient =
            code === 503 || code === 429 || msg.includes('503') || msg.includes('UNAVAILABLE');
          if (attempt === 0 && isTransient) {
            await new Promise((r) => setTimeout(r, 850));
            continue;
          }
          break;
        }
      }
      if (rawTranscript) break;
    }

    if (!rawTranscript && lastErr) {
      throw lastErr;
    }

    // Clean any accidental markdown fences or stage directions
    const cleanedTranscript = rawTranscript
      .replace(/```[\s\S]*?```/g, '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanedTranscript || cleanedTranscript.length < 2) {
      return res.status(422).json({
        error: 'AI tidak mendeteksi ucapan suara yang jelas pada video ini.',
      });
    }

    // Split real verbatim transcript into punchy 4-6 word caption segments preserving sentence boundaries
    const maxWordsPerChunk = safeStyle === 'clean-minimal' ? 7 : 5;
    const rawClauses = cleanedTranscript
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const chunks: string[] = [];
    for (const clause of rawClauses) {
      const words = clause.split(/\s+/).filter(Boolean);
      if (words.length <= maxWordsPerChunk) {
        chunks.push(words.join(' '));
        continue;
      }
      const chunkCount = Math.ceil(words.length / maxWordsPerChunk);
      const baseSize = Math.floor(words.length / chunkCount);
      const remainder = words.length % chunkCount;
      let idx = 0;
      for (let c = 0; c < chunkCount; c++) {
        const size = baseSize + (c < remainder ? 1 : 0);
        const seg = words.slice(idx, idx + size).join(' ').trim();
        if (seg) chunks.push(seg);
        idx += size;
      }
    }

    // Weight each caption duration by spoken character length + punctuation pauses
    const weights = chunks.map((ch) => {
      const commaPause = (ch.match(/[,;:]/g) || []).length * 5;
      const sentencePause = (ch.match(/[.!?]/g) || []).length * 8;
      return Math.max(8, ch.length + commaPause + sentencePause);
    });
    const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;

    const palette =
      safeStyle === 'neon-glow'
        ? ['#22D3EE', '#F472B6', '#A78BFA', '#34D399']
        : safeStyle === 'clean-minimal'
        ? ['#38BDF8', '#F8FAFC']
        : ['#FACC15', '#34D399', '#FFFFFF', '#38BDF8'];

    let cursor = 0;
    const captions = chunks.map((text, idx) => {
      const segDur = (weights[idx] / totalWeight) * totalDur;
      const startSec = Number(cursor.toFixed(2));
      cursor += segDur;
      const endSec =
        idx === chunks.length - 1
          ? Number(totalDur.toFixed(2))
          : Number(Math.max(startSec + 0.35, Math.min(totalDur, cursor)).toFixed(2));

      // Pick the longest meaningful word (>3 chars) as highlightWord
      const highlightCandidate = text
        .replace(/[^a-zA-Z0-9\u00C0-\u024F\s]/g, '')
        .split(/\s+/)
        .sort((a, b) => b.length - a.length)[0];

      return {
        id: `auto-cap-${Date.now()}-${idx}`,
        text,
        startSec,
        endSec,
        style: safeStyle,
        color: palette[idx % palette.length],
        highlightWord: highlightCandidate && highlightCandidate.length > 3 ? highlightCandidate : undefined,
      };
    });

    return res.json({
      success: true,
      transcript: cleanedTranscript,
      captions,
    });
  } catch (err: any) {
    console.error('Error in /api/ai/auto-caption-audio:', err);
    const errStr = String(err?.message || '');
    const status = err?.status || err?.statusCode || (errStr.includes('503') ? 503 : 500);
    const message =
      status === 429
        ? 'Kuota API Gemini sedang penuh (429). Tunggu sebentar lalu coba lagi.'
        : status === 503 || errStr.includes('UNAVAILABLE')
        ? 'Server AI transkripsi sedang padat sementara (503). Coba klik ulang beberapa detik lagi.'
        : err?.message || 'Gagal mentranskripsi suara video menjadi subtitle.';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

// Enriched Google Flow (Veo) Video Prompt & Gemini Image Prompt Generator for B-Roll & Character Scenes
app.post('/api/ai/broll-prompts', async (req: Request, res: Response) => {
  try {
    const {
      topic = '',
      headline = '',
      subheadline = '',
      customVisualNote = '',
      mood = 'cinematic_dark',
      cameraMotion = 'dolly_in',
      aspectRatio = '9:16',
      durationSec = 4,
      displayMode = 'cutaway',
      // Optional Pre-Production Character & Scene Builder fields (100% backward-compatible)
      characterAnchor = '',
      characterName = '',
      brandName = '',
      sceneMode = '',
      expression = '',
      productOrProp = '',
      outfitOverride = '',
      negativeConstraints = '',
    } = req.body || {};

    const contextText = String(headline || topic || customVisualNote || '').trim();
    if (!contextText) {
      return res.status(400).json({
        error: 'Masukkan topik, judul klip, atau arahan visual terlebih dahulu.',
      });
    }

    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY belum tersedia di server.',
      });
    }

    const durSec = Math.max(2, Math.min(8, Math.round(Number(durationSec) || 4)));
    const cleanCharAnchor = String(characterAnchor || '').trim().slice(0, 700);
    const cleanSceneMode = String(sceneMode || '').trim().slice(0, 60);
    const cleanExpression = String(expression || '').trim().slice(0, 260);
    const cleanProduct = String(productOrProp || '').trim().slice(0, 220);
    const cleanOutfitOverride = String(outfitOverride || '').trim().slice(0, 220);
    const cleanBrand = String(brandName || '').trim().slice(0, 80);
    const cleanCharName = String(characterName || '').trim().slice(0, 80);
    const cleanNegatives = String(negativeConstraints || '').trim().slice(0, 280);

    const isCharacterScene = Boolean(
      cleanCharAnchor ||
        (cleanSceneMode && cleanSceneMode !== 'documentary_broll')
    );

    const promptRequest = isCharacterScene
      ? `You are a senior UGC/commercial director and prompt engineer for Google Flow (Veo) video generation and Gemini photorealistic image generation.

Turn this Indonesian/English brand content scene brief into production-ready, character-consistent prompts with authentic natural smartphone photography & realistic motion:
- Brand: ${cleanBrand || 'Creator Brand'}
- Character Name / Role: ${cleanCharName || 'Recurring Host'}
- CHARACTER IDENTITY ANCHOR (MUST PRESERVE FACE, AGE, HAIR/HIJAB, SKIN TONE, AND CORE IDENTITY VERBATIM IN BOTH PROMPTS): ${cleanCharAnchor || 'Natural Indonesian content creator in late 20s'}
- Scene Mode: ${cleanSceneMode || 'talking_host_expression'}
- Scene Brief / Narration Context: ${String(topic || '').slice(0, 280)}
- Key Focus / Headline: ${String(headline || '').slice(0, 220)}
- Extra Environment / Setting Note: ${String(customVisualNote || subheadline || '').slice(0, 260)}
- Facial Expression & Gesture: ${cleanExpression || 'warm confident natural smile, authentic eye contact'}
- Product / Prop to Hold or Show: ${cleanProduct || 'none'}
- Outfit Override (if provided, swap outfit while keeping face & hair identical): ${cleanOutfitOverride || 'use default outfit from character anchor'}
- Camera Movement: ${String(cameraMotion).slice(0, 180)}
- Aspect Ratio: ${String(aspectRatio)}
- Target Clip Duration: ${durSec} seconds
- Negative Constraints: ${cleanNegatives || 'no embedded text, no letters, no logos, no watermarks, no plastic skin, no distorted hands'}

Return ONLY valid JSON matching this exact shape:
{
  "flowVeoPrompt": "Rich English Google Flow (Veo) prompt (65-105 words) preserving the character identity anchor naturally, describing natural smartphone/creator lighting, exact facial expression & micro-gestures, realistic product interaction if any, exact camera movement, ${durSec}s duration, ${aspectRatio} framing with clean lower third for captions, and ending with the negative constraints.",
  "geminiImagePrompt": "Rich English photorealistic Gemini/ImageFX prompt (55-95 words) preserving the exact same character identity anchor, candid smartphone daylight realism, natural skin texture, exact pose/expression/product framing for ${aspectRatio}, and ending with the negative constraints.",
  "stockKeywordsEn": "3 to 5 concise English stock footage search keywords (space-separated, no hashtags)",
  "visualDirectionId": "1-2 kalimat singkat dalam Bahasa Indonesia tentang cara terbaik memakai hasil gambar/klip ini di timeline obeeMotion."
}`
      : `You are a senior documentary cinematographer and prompt engineer for Google Flow (Veo) video generation and Gemini image generation.

Turn the following Indonesian/English B-Roll brief into production-ready prompts:
- Topic / Clip Title: ${String(topic || '').slice(0, 160)}
- Headline / Key Point: ${String(headline || '').slice(0, 220)}
- Subheadline / Extra Detail: ${String(subheadline || '').slice(0, 220)}
- Creator Visual Direction: ${String(customVisualNote || '').slice(0, 260)}
- Visual Mood Preset: ${String(mood)}
- Camera Motion: ${String(cameraMotion)}
- Aspect Ratio: ${String(aspectRatio)}
- Target Clip Duration: ${durSec} seconds
- Placement Mode: ${displayMode === 'overlay' ? 'Floating PIP overlay over talking-head video' : 'Full-screen cutaway B-Roll'}

Return ONLY valid JSON matching this exact shape:
{
  "flowVeoPrompt": "Rich English video generation prompt for Google Flow (Veo), 45-75 words, specifying concrete tangible visual metaphor (not generic buzzwords), lighting, lens/depth of field, exact camera motion, ${durSec}s duration, ${aspectRatio} framing, and explicitly ending with no embedded text, no letters, no watermarks.",
  "geminiImagePrompt": "Rich English image/editorial illustration prompt for Gemini, 40-65 words, tailored for ${aspectRatio} aspect ratio with clean negative space, dramatic lighting matching the mood, and zero embedded text or watermarks.",
  "stockKeywordsEn": "3 to 5 concise English stock footage search keywords suitable for Pexels or Pixabay (space-separated, no hashtags)",
  "visualDirectionId": "1-2 kalimat singkat dalam Bahasa Indonesia tentang cara terbaik memasang hasil B-Roll ini di timeline (cutaway atau overlay mengambang)."
}`;

    const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
    let parsed: any = null;
    let lastErr: any = null;

    for (const modelName of candidateModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: promptRequest,
            config: {
              responseMimeType: 'application/json',
              maxOutputTokens: 1024,
            },
          });
          const raw = (response.text || '').trim();
          const cleaned = raw
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
          const candidate = JSON.parse(cleaned);
          if (candidate && candidate.flowVeoPrompt && candidate.geminiImagePrompt) {
            parsed = candidate;
            break;
          }
          throw new Error('Respons AI tidak lengkap.');
        } catch (err: any) {
          lastErr = err;
          const code = err?.status || err?.statusCode;
          const msg = String(err?.message || '');
          if (attempt === 0 && (code === 503 || code === 429 || msg.includes('503') || msg.includes('JSON'))) {
            await new Promise((r) => setTimeout(r, 700));
            continue;
          }
          break;
        }
      }
      if (parsed) break;
    }

    if (!parsed) {
      throw lastErr || new Error('Gagal memperkaya prompt B-Roll via AI.');
    }

    return res.json({
      success: true,
      flowVeoPrompt: String(parsed.flowVeoPrompt || '').trim(),
      geminiImagePrompt: String(parsed.geminiImagePrompt || '').trim(),
      stockKeywordsEn: String(parsed.stockKeywordsEn || '').trim(),
      visualDirectionId: String(parsed.visualDirectionId || '').trim(),
    });
  } catch (err: any) {
    console.error('Error in /api/ai/broll-prompts:', err);
    const status = err?.status || err?.statusCode || 500;
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error:
        status === 429
          ? 'Kuota API sedang penuh (429). Gunakan prompt instan lokal atau coba lagi sebentar.'
          : status === 503
          ? 'Server AI sedang padat sementara (503). Coba klik ulang sebentar lagi.'
          : err?.message || 'Gagal memperkaya prompt via AI.',
    });
  }
});

// Refine an existing visual/video prompt while preserving Character Identity Anchor
app.post('/api/ai/refine-prompt', async (req: Request, res: Response) => {
  try {
    const {
      currentPrompt = '',
      targetTool = 'flow_veo',
      instruction = '',
      characterAnchor = '',
      negativeConstraints = '',
      aspectRatio = '9:16',
      durationSec = 5,
    } = req.body || {};

    const cleanPrompt = String(currentPrompt || '').trim().slice(0, 2200);
    const cleanInstruction = String(instruction || '').trim().slice(0, 500);
    const cleanAnchor = String(characterAnchor || '').trim().slice(0, 700);
    const cleanNegatives = String(negativeConstraints || '').trim().slice(0, 280);
    const safeTool = targetTool === 'gemini_image' ? 'gemini_image' : 'flow_veo';

    if (!cleanPrompt) {
      return res.status(400).json({ error: 'Prompt awal tidak boleh kosong.' });
    }
    if (!cleanInstruction) {
      return res.status(400).json({
        error: 'Tuliskan arahan perbaikan prompt terlebih dahulu.',
      });
    }

    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY belum tersedia di server.',
      });
    }

    const toolLabel =
      safeTool === 'gemini_image'
        ? 'Gemini / ImageFX photorealistic image generation'
        : `Google Flow (Veo) ${Math.max(2, Math.min(8, Math.round(Number(durationSec) || 5)))}s video generation`;

    const inputText = `Refine this existing English prompt for ${toolLabel} (${String(aspectRatio)} framing) based on the creator's revision request.

CURRENT PROMPT:
${cleanPrompt}

CREATOR REVISION INSTRUCTION (Indonesian or English):
${cleanInstruction}

${
  cleanAnchor
    ? `CHARACTER IDENTITY ANCHOR (CRITICAL: keep the person's core physical traits, age, skin tone, and hair/hijab consistent unless the creator explicitly asks to change outfit):
${cleanAnchor}`
    : ''
}

${
  cleanNegatives
    ? `MUST KEEP NEGATIVE CONSTRAINTS AT THE END:
${cleanNegatives}`
    : 'MUST END WITH: no embedded text, no letters, no logos, no watermarks.'
}

Rules:
- Output the improved prompt in clear, concrete English (55-115 words).
- Apply the creator's revision cleanly without losing visual realism or character identity.
- Provide a 1-sentence Indonesian summary of what was changed in "changeSummaryId".`;

    const candidateModels = ['gemini-helium', 'gemini-3.5-flash-lite'];
    let parsed: { refinedPrompt?: string; changeSummaryId?: string } | null = null;
    let lastErr: any = null;

    for (const modelName of candidateModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const interaction = await ai.interactions.create({
            model: modelName,
            input: inputText,
            system_instruction:
              'You are an expert cinematography & AI visual prompt editor. Always return valid JSON matching the requested schema.',
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  refinedPrompt: {
                    type: 'string',
                    description: 'The refined English prompt ready to paste into Google Flow or Gemini.',
                  },
                  changeSummaryId: {
                    type: 'string',
                    description: 'One concise Indonesian sentence summarizing the refinement applied.',
                  },
                },
                required: ['refinedPrompt', 'changeSummaryId'],
              },
            },
          });

          const raw = (interaction.output_text || '').trim();
          const cleaned = raw
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
          const candidate = JSON.parse(cleaned);
          if (candidate && typeof candidate.refinedPrompt === 'string' && candidate.refinedPrompt.trim()) {
            parsed = candidate;
            break;
          }
          throw new Error('Respons perbaikan prompt tidak lengkap.');
        } catch (err: any) {
          lastErr = err;
          const code = err?.status || err?.statusCode;
          const msg = String(err?.message || '');
          if (attempt === 0 && (code === 503 || code === 429 || msg.includes('503') || msg.includes('JSON'))) {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          break;
        }
      }
      if (parsed) break;
    }

    if (!parsed?.refinedPrompt) {
      throw lastErr || new Error('Gagal memperbaiki prompt via AI.');
    }

    return res.json({
      success: true,
      refinedPrompt: String(parsed.refinedPrompt).trim(),
      changeSummaryId: String(
        parsed.changeSummaryId || 'Prompt berhasil disempurnakan sesuai arahan.'
      ).trim(),
    });
  } catch (err: any) {
    console.error('Error in /api/ai/refine-prompt:', err);
    const status = err?.status || err?.statusCode || 500;
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error:
        status === 429
          ? 'Kuota API sedang penuh (429). Coba lagi beberapa saat.'
          : status === 503
          ? 'Server AI sedang padat sementara (503). Coba klik ulang sebentar lagi.'
          : err?.message || 'Gagal memperbaiki prompt via AI.',
    });
  }
});

// Multimodal Character DNA extraction from 1-3 reference photos (front, left, right)
app.post('/api/ai/character-dna-from-photos', async (req: Request, res: Response) => {
  try {
    const {
      photos = [],
      brandName = '',
      characterName = '',
      role = '',
    } = req.body || {};

    if (!Array.isArray(photos) || photos.length === 0) {
      return res.status(400).json({
        error: 'Unggah minimal 1 foto referensi karakter terlebih dahulu.',
      });
    }

    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const angleLabels: Record<string, string> = {
      front: 'FRONT VIEW (tampak depan)',
      left: 'LEFT PROFILE (tampak samping kiri)',
      right: 'RIGHT PROFILE (tampak samping kanan)',
    };

    const validatedPhotos: Array<{
      angle: 'front' | 'left' | 'right';
      mimeType: string;
      dataBase64: string;
    }> = [];

    for (const item of photos.slice(0, 3)) {
      if (!item || typeof item !== 'object') continue;
      const angle =
        item.angle === 'front' || item.angle === 'left' || item.angle === 'right'
          ? item.angle
          : 'front';
      const rawMime = String(item.mimeType || '').toLowerCase().trim();
      const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      const dataBase64 = String(item.dataBase64 || '').replace(/\s+/g, '');

      if (!allowedMimes.has(mimeType)) {
        return res.status(400).json({
          error: 'Format foto tidak didukung. Gunakan JPG, PNG, atau WebP.',
        });
      }
      if (!dataBase64 || dataBase64.length < 64) {
        return res.status(400).json({
          error: 'Data foto referensi tidak valid atau rusak.',
        });
      }
      if (dataBase64.length > 4_500_000) {
        return res.status(400).json({
          error: 'Ukuran salah satu foto terlalu besar. Coba unggah ulang foto yang lebih ringan.',
        });
      }

      validatedPhotos.push({ angle, mimeType, dataBase64 });
    }

    if (validatedPhotos.length === 0) {
      return res.status(400).json({
        error: 'Tidak ada foto referensi valid untuk dianalisis.',
      });
    }

    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY belum tersedia di server.',
      });
    }

    const inputBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    for (const p of validatedPhotos) {
      inputBlocks.push({
        type: 'text',
        text: `Reference photo angle: ${angleLabels[p.angle]}`,
      });
      inputBlocks.push({
        type: 'image',
        mime_type: p.mimeType,
        data: p.dataBase64,
      });
    }

    const anglesSummary = validatedPhotos.map((p) => angleLabels[p.angle]).join(', ');
    inputBlocks.push({
      type: 'text',
      text: `Analyze the ${validatedPhotos.length} character reference photo(s) above (${anglesSummary}) to build a reusable Visual Identity DNA profile ("KTP Visual Karakter") for consistent AI photo & video generation (Gemini / ImageFX / Google Flow Veo).

Context:
- Brand: ${String(brandName || 'Creator Brand').slice(0, 80)}
- Character Name: ${String(characterName || 'Host').slice(0, 80)}
- Role: ${String(role || 'Content Creator / Host').slice(0, 100)}

Instructions:
1. Synthesize concrete, repeatable, non-judgmental visual descriptors across all provided angles: apparent age range, ethnicity/skin undertone, face shape, jawline & nose profile (especially using side profiles if provided), eye/brow shape, facial hair or glasses if visible, and build.
2. Describe hair length, color, texture, parting — or hijab fabric, drape, and color if wearing hijab.
3. Describe the default outfit visible in the photo(s) (or a clean matching wardrobe if only close-up headshots are shown).
4. Describe the natural visual tone & lighting feel (favoring realistic authentic smartphone/creator lighting & realistic skin texture).
5. Combine everything into "promptAnchorEn": a dense, crystal-clear 60-105 word English character identity anchor that locks the character's likeness across future scenes.
6. Provide "negativeConstraints" in English (e.g. no embedded text, no watermarks, no plastic airbrushed skin, no face drift, no extra fingers).
7. Provide "analysisSummaryId": 1-2 concise Indonesian sentences summarizing the extracted DNA and angles analyzed.

Return ONLY valid JSON matching the schema.`,
    });

    const candidateModels = ['gemini-helium', 'gemini-3.5-flash-lite'];
    let parsed: any = null;
    let lastErr: any = null;

    for (const modelName of candidateModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const interaction = await ai.interactions.create({
            model: modelName,
            input: inputBlocks as any,
            system_instruction:
              'You are a senior casting director & character consistency prompt engineer. Extract precise, objective visual identity DNA from reference photos and return valid JSON matching the schema.',
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  physicalTraits: {
                    type: 'string',
                    description: 'Concise English physical & facial geometry traits across provided angles.',
                  },
                  hairStyle: {
                    type: 'string',
                    description: 'Concise English hair or hijab styling description.',
                  },
                  defaultOutfit: {
                    type: 'string',
                    description: 'Concise English outfit observed or matched to the character.',
                  },
                  visualTone: {
                    type: 'string',
                    description: 'Concise English natural camera/lighting tone description.',
                  },
                  promptAnchorEn: {
                    type: 'string',
                    description: 'Complete 60-105 word English character identity anchor for consistent generation.',
                  },
                  negativeConstraints: {
                    type: 'string',
                    description: 'English negative prompt guardrails.',
                  },
                  analysisSummaryId: {
                    type: 'string',
                    description: '1-2 concise Indonesian sentences summarizing extracted visual DNA.',
                  },
                },
                required: [
                  'physicalTraits',
                  'hairStyle',
                  'defaultOutfit',
                  'visualTone',
                  'promptAnchorEn',
                  'negativeConstraints',
                  'analysisSummaryId',
                ],
              },
            },
          });

          const raw = (interaction.output_text || '').trim();
          const cleaned = raw
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
          const candidate = JSON.parse(cleaned);
          if (
            candidate &&
            typeof candidate.promptAnchorEn === 'string' &&
            candidate.promptAnchorEn.trim()
          ) {
            parsed = candidate;
            break;
          }
          throw new Error('Respons analisis foto karakter tidak lengkap.');
        } catch (err: any) {
          lastErr = err;
          const code = err?.status || err?.statusCode;
          const msg = String(err?.message || '');
          if (
            attempt === 0 &&
            (code === 503 || code === 429 || msg.includes('503') || msg.includes('JSON'))
          ) {
            await new Promise((r) => setTimeout(r, 700));
            continue;
          }
          break;
        }
      }
      if (parsed) break;
    }

    if (!parsed) {
      throw lastErr || new Error('Gagal menganalisis foto karakter via AI.');
    }

    return res.json({
      success: true,
      analyzedCount: validatedPhotos.length,
      physicalTraits: String(parsed.physicalTraits || '').trim(),
      hairStyle: String(parsed.hairStyle || '').trim(),
      defaultOutfit: String(parsed.defaultOutfit || '').trim(),
      visualTone: String(parsed.visualTone || '').trim(),
      promptAnchorEn: String(parsed.promptAnchorEn || '').trim(),
      negativeConstraints:
        String(parsed.negativeConstraints || '').trim() ||
        'no embedded text, no letters, no logos, no watermarks, no plastic airbrushed skin, no extra fingers',
      analysisSummaryId:
        String(parsed.analysisSummaryId || '').trim() ||
        `DNA karakter berhasil diekstrak dari ${validatedPhotos.length} foto referensi.`,
    });
  } catch (err: any) {
    console.error('Error in /api/ai/character-dna-from-photos:', err);
    const status = err?.status || err?.statusCode || 500;
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error:
        status === 429
          ? 'Kuota API sedang penuh (429). Coba lagi beberapa saat.'
          : status === 503
          ? 'Server AI sedang padat sementara (503). Coba klik ulang sebentar lagi.'
          : err?.message || 'Gagal menganalisis foto referensi karakter.',
    });
  }
});

/* -------------------------------------------------------------------------- */
/*  Stock B-Roll Search (Pexels, Pixabay, Wikimedia Commons) & Safe Proxy     */
/* -------------------------------------------------------------------------- */

interface StockMediaResult {
  id: string;
  source: 'pexels' | 'pixabay' | 'wikimedia';
  type: 'video' | 'image';
  title: string;
  author: string;
  authorUrl?: string;
  pageUrl?: string;
  previewImageUrl: string;
  previewVideoUrl?: string;
  downloadUrl: string;
  width: number;
  height: number;
  durationSec?: number;
  mimeType: string;
}

const ID_TO_EN_STOCK_DICTIONARY: Record<string, string> = {
  kantor: 'office',
  bisnis: 'business',
  uang: 'money finance',
  keuangan: 'finance',
  saham: 'stock market chart',
  kripto: 'cryptocurrency',
  teknologi: 'technology',
  komputer: 'computer',
  laptop: 'laptop working',
  ponsel: 'smartphone',
  hp: 'smartphone',
  kota: 'city skyline',
  gedung: 'skyscraper building',
  jalan: 'city street traffic',
  mobil: 'car driving',
  alam: 'nature landscape',
  gunung: 'mountain',
  pantai: 'beach ocean',
  hutan: 'forest',
  kopi: 'coffee cafe',
  makanan: 'food cooking',
  minuman: 'drink beverage',
  orang: 'people',
  tim: 'teamwork meeting',
  rapat: 'business meeting',
  kerja: 'working office',
  bekerja: 'people working',
  belajar: 'studying student',
  sekolah: 'school classroom',
  kesehatan: 'healthcare medical',
  olahraga: 'fitness workout',
  lari: 'running exercise',
  musik: 'music studio',
  kamera: 'camera filming',
  pabrik: 'factory industry',
  gudang: 'warehouse logistics',
  pengiriman: 'delivery package',
  belanja: 'shopping',
  toko: 'retail store',
  rumah: 'modern home interior',
  dapur: 'kitchen cooking',
  keluarga: 'happy family',
  sukses: 'success celebration',
  stres: 'stressed tired office',
  waktu: 'clock timelapse',
  malam: 'night city lights',
  hujan: 'rain window',
  awan: 'clouds sky',
  api: 'fire flames',
  air: 'water waves',
  robot: 'robot ai futuristic',
  data: 'data analytics screen',
  grafik: 'business chart graph',
};

function translateIndonesianStockQuery(rawQuery: string): string {
  const cleaned = rawQuery.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'business office';
  const words = cleaned.toLowerCase().split(' ');
  const mapped = words.map((w) => ID_TO_EN_STOCK_DICTIONARY[w] || w);
  return mapped.join(' ');
}

const ALLOWED_STOCK_CDN_EXACT_HOSTS = new Set([
  'images.pexels.com',
  'videos.pexels.com',
  'player.vimeo.com',
  'vod-progressive.akamaized.net',
  'pixabay.com',
  'cdn.pixabay.com',
  'upload.wikimedia.org',
  'commons.wikimedia.org',
]);

const ALLOWED_STOCK_CDN_SUFFIXES = [
  '.pexels.com',
  '.pixabay.com',
  '.wikimedia.org',
  '.vimeocdn.com',
];

function isAllowedStockMediaUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase();
  // Block loopback, localhost, and raw IP addresses
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host.includes(':')
  ) {
    return null;
  }

  if (ALLOWED_STOCK_CDN_EXACT_HOSTS.has(host)) {
    return parsed;
  }
  if (ALLOWED_STOCK_CDN_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return parsed;
  }
  return null;
}

function sanitizeDownloadFilename(rawName: string, fallbackExt: string): string {
  const base = String(rawName || 'obee-broll')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 64);
  if (!base) return `obee-broll.${fallbackExt}`;
  if (/\.(mp4|webm|mov|jpg|jpeg|png|webp)$/i.test(base)) return base;
  return `${base}.${fallbackExt}`;
}

async function fetchPexelsStock(params: {
  apiKey: string;
  query: string;
  type: 'all' | 'video' | 'image';
  orientation: 'all' | 'landscape' | 'portrait' | 'square';
  page: number;
  perPage: number;
}): Promise<StockMediaResult[]> {
  const { apiKey, query, type, orientation, page, perPage } = params;
  const results: StockMediaResult[] = [];
  const headers = { Authorization: apiKey };
  const orientParam = orientation !== 'all' ? `&orientation=${encodeURIComponent(orientation)}` : '';

  const jobs: Promise<void>[] = [];

  if (type === 'all' || type === 'video') {
    jobs.push(
      (async () => {
        const count = type === 'all' ? Math.ceil(perPage / 2) : perPage;
        const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(
          query
        )}&per_page=${count}&page=${page}${orientParam}`;
        const resp = await fetch(url, { headers, signal: AbortSignal.timeout(9000) });
        if (!resp.ok) return;
        const json: any = await resp.json();
        const videos = Array.isArray(json?.videos) ? json.videos : [];
        for (const v of videos) {
          const files: any[] = Array.isArray(v.video_files) ? v.video_files : [];
          const mp4Files = files
            .filter((f) => f?.link && String(f.file_type || '').includes('mp4'))
            .sort((a, b) => (Number(a.width) || 0) - (Number(b.width) || 0));
          // Pick optimal HD stream (720p-1080p, <=1920px wide) to keep download fast & browser memory light
          const optimalHd =
            mp4Files.find((f) => (Number(f.width) || 0) >= 960 && (Number(f.width) || 0) <= 1920) ||
            mp4Files.find((f) => (Number(f.width) || 0) >= 640 && (Number(f.width) || 0) <= 1920) ||
            mp4Files[mp4Files.length - 1] ||
            files[0];
          const previewStream =
            mp4Files.find((f) => (Number(f.width) || 0) >= 480 && (Number(f.width) || 0) <= 960) ||
            optimalHd;
          if (!optimalHd?.link || !isAllowedStockMediaUrl(optimalHd.link)) continue;

          const slugTitle = String(v.url || '')
            .split('/video/')[1]
            ?.replace(/-\d+\/?$/, '')
            ?.replace(/-/g, ' ')
            ?.trim();
          results.push({
            id: `pexels-vid-${v.id}`,
            source: 'pexels',
            type: 'video',
            title: slugTitle ? slugTitle.slice(0, 42) : `${query} #${v.id}`,
            author: v.user?.name || 'Pexels Creator',
            authorUrl: v.user?.url,
            pageUrl: v.url,
            previewImageUrl: v.image || '',
            previewVideoUrl: previewStream?.link || optimalHd.link,
            downloadUrl: optimalHd.link,
            width: Number(optimalHd.width) || Number(v.width) || 1280,
            height: Number(optimalHd.height) || Number(v.height) || 720,
            durationSec: Number(v.duration) || 6,
            mimeType: 'video/mp4',
          });
        }
      })()
    );
  }

  if (type === 'all' || type === 'image') {
    jobs.push(
      (async () => {
        const count = type === 'all' ? Math.floor(perPage / 2) : perPage;
        const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(
          query
        )}&per_page=${count}&page=${page}${orientParam}`;
        const resp = await fetch(url, { headers, signal: AbortSignal.timeout(9000) });
        if (!resp.ok) return;
        const json: any = await resp.json();
        const photos = Array.isArray(json?.photos) ? json.photos : [];
        for (const p of photos) {
          const dl = p.src?.large2x || p.src?.large || p.src?.original;
          if (!dl || !isAllowedStockMediaUrl(dl)) continue;
          results.push({
            id: `pexels-img-${p.id}`,
            source: 'pexels',
            type: 'image',
            title: String(p.alt || `${query} #${p.id}`).slice(0, 46),
            author: p.photographer || 'Pexels Photographer',
            authorUrl: p.photographer_url,
            pageUrl: p.url,
            previewImageUrl: p.src?.medium || p.src?.large || dl,
            downloadUrl: dl,
            width: Number(p.width) || 1280,
            height: Number(p.height) || 720,
            mimeType: 'image/jpeg',
          });
        }
      })()
    );
  }

  await Promise.allSettled(jobs);
  return results;
}

async function fetchPixabayStock(params: {
  apiKey: string;
  query: string;
  type: 'all' | 'video' | 'image';
  orientation: 'all' | 'landscape' | 'portrait' | 'square';
  page: number;
  perPage: number;
}): Promise<StockMediaResult[]> {
  const { apiKey, query, type, orientation, page, perPage } = params;
  const results: StockMediaResult[] = [];
  const jobs: Promise<void>[] = [];

  if (type === 'all' || type === 'video') {
    jobs.push(
      (async () => {
        const count = Math.max(3, type === 'all' ? Math.ceil(perPage / 2) : perPage);
        const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(
          apiKey
        )}&q=${encodeURIComponent(query)}&per_page=${count}&page=${page}&safesearch=true`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(9000) });
        if (!resp.ok) return;
        const json: any = await resp.json();
        const hits = Array.isArray(json?.hits) ? json.hits : [];
        for (const h of hits) {
          const med = h.videos?.medium;
          const sm = h.videos?.small;
          const lg = h.videos?.large;
          const chosen = (med?.url ? med : null) || (lg?.url ? lg : null) || (sm?.url ? sm : null);
          if (!chosen?.url || !isAllowedStockMediaUrl(chosen.url)) continue;
          const thumb =
            chosen.thumbnail ||
            sm?.thumbnail ||
            med?.thumbnail ||
            `https://i.vimeocdn.com/video/${h.picture_id}_640x360.jpg`;
          results.push({
            id: `pixabay-vid-${h.id}`,
            source: 'pixabay',
            type: 'video',
            title: String(h.tags || `${query} #${h.id}`).slice(0, 44),
            author: h.user || 'Pixabay Creator',
            pageUrl: h.pageURL,
            previewImageUrl: thumb,
            previewVideoUrl: sm?.url || chosen.url,
            downloadUrl: chosen.url,
            width: Number(chosen.width) || 1280,
            height: Number(chosen.height) || 720,
            durationSec: Number(h.duration) || 6,
            mimeType: 'video/mp4',
          });
        }
      })()
    );
  }

  if (type === 'all' || type === 'image') {
    jobs.push(
      (async () => {
        const count = Math.max(3, type === 'all' ? Math.floor(perPage / 2) : perPage);
        const pbOrient =
          orientation === 'landscape'
            ? 'horizontal'
            : orientation === 'portrait'
            ? 'vertical'
            : 'all';
        const url = `https://pixabay.com/api/?key=${encodeURIComponent(
          apiKey
        )}&q=${encodeURIComponent(
          query
        )}&image_type=photo&orientation=${pbOrient}&per_page=${count}&page=${page}&safesearch=true`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(9000) });
        if (!resp.ok) return;
        const json: any = await resp.json();
        const hits = Array.isArray(json?.hits) ? json.hits : [];
        for (const h of hits) {
          const dl = h.largeImageURL || h.webformatURL;
          if (!dl || !isAllowedStockMediaUrl(dl)) continue;
          results.push({
            id: `pixabay-img-${h.id}`,
            source: 'pixabay',
            type: 'image',
            title: String(h.tags || `${query} #${h.id}`).slice(0, 46),
            author: h.user || 'Pixabay Artist',
            pageUrl: h.pageURL,
            previewImageUrl: h.webformatURL || dl,
            downloadUrl: dl,
            width: Number(h.imageWidth) || 1280,
            height: Number(h.imageHeight) || 720,
            mimeType: 'image/jpeg',
          });
        }
      })()
    );
  }

  await Promise.allSettled(jobs);
  return results;
}

async function fetchWikimediaStock(params: {
  query: string;
  type: 'all' | 'video' | 'image';
  orientation: 'all' | 'landscape' | 'portrait' | 'square';
  page: number;
  perPage: number;
}): Promise<StockMediaResult[]> {
  const { query, type, orientation, page, perPage } = params;
  const offset = Math.max(0, (page - 1) * perPage);
  const results: StockMediaResult[] = [];

  const searchFileType =
    type === 'video' ? `${query} filetype:video` : `${query} filetype:bitmap`;
  const apiUrl =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrnamespace=6&gsrsearch=${encodeURIComponent(searchFileType)}` +
    `&gsrlimit=${Math.min(20, perPage + 4)}&gsroffset=${offset}` +
    `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960&format=json&origin=*`;

  try {
    const resp = await fetch(apiUrl, {
      headers: { 'User-Agent': 'obeeMotion-Studio/1.0 (https://obeevideoapps.ai.studio)' },
      signal: AbortSignal.timeout(9000),
    });
    if (!resp.ok) return [];
    const json: any = await resp.json();
    const pages = json?.query?.pages ? Object.values(json.query.pages) : [];

    for (const pg of pages as any[]) {
      const info = Array.isArray(pg?.imageinfo) ? pg.imageinfo[0] : null;
      if (!info) continue;
      const mime = String(info.mime || '').toLowerCase();
      const isImg = mime.startsWith('image/') && !mime.includes('svg') && !mime.includes('tiff');
      const isVid = mime === 'video/webm' || mime === 'video/mp4';

      if (type === 'video' && !isVid) continue;
      if (type === 'image' && !isImg) continue;
      if (!isImg && !isVid) continue;

      const width = Number(info.width) || 1280;
      const height = Number(info.height) || 720;
      if (orientation === 'landscape' && height > width) continue;
      if (orientation === 'portrait' && width > height) continue;

      const downloadUrl = isImg ? info.thumburl || info.url : info.url;
      const previewImageUrl = info.thumburl || (isImg ? info.url : '');
      if (!downloadUrl || !isAllowedStockMediaUrl(downloadUrl)) continue;

      const rawTitle = String(pg.title || '')
        .replace(/^File:/i, '')
        .replace(/\.[^.]+$/, '')
        .replace(/_/g, ' ')
        .trim();
      const rawAuthor = String(info.extmetadata?.Artist?.value || 'Wikimedia Commons')
        .replace(/<[^>]+>/g, '')
        .trim()
        .slice(0, 36);

      results.push({
        id: `wikimedia-${pg.pageid}`,
        source: 'wikimedia',
        type: isVid ? 'video' : 'image',
        title: (rawTitle || query).slice(0, 48),
        author: rawAuthor || 'Wikimedia Commons',
        pageUrl: info.descriptionurl,
        previewImageUrl: previewImageUrl || downloadUrl,
        previewVideoUrl: isVid ? downloadUrl : undefined,
        downloadUrl,
        width,
        height,
        durationSec: isVid ? 6 : undefined,
        mimeType: mime,
      });

      if (results.length >= perPage) break;
    }
  } catch (err) {
    console.warn('[stock/wikimedia] Search failed:', err);
  }

  return results;
}

app.get('/api/stock/search', async (req: Request, res: Response) => {
  try {
    const rawQuery = String(req.query.q || '').trim().slice(0, 120);
    if (!rawQuery) {
      return res.status(400).json({ error: 'Kata kunci pencarian tidak boleh kosong.' });
    }

    const typeRaw = String(req.query.type || 'all');
    const type: 'all' | 'video' | 'image' =
      typeRaw === 'video' || typeRaw === 'image' ? typeRaw : 'all';

    const sourceRaw = String(req.query.source || 'all');
    const source: 'all' | 'pexels' | 'pixabay' | 'wikimedia' =
      sourceRaw === 'pexels' || sourceRaw === 'pixabay' || sourceRaw === 'wikimedia'
        ? sourceRaw
        : 'all';

    const orientRaw = String(req.query.orientation || 'all');
    const orientation: 'all' | 'landscape' | 'portrait' | 'square' =
      orientRaw === 'landscape' || orientRaw === 'portrait' || orientRaw === 'square'
        ? orientRaw
        : 'all';

    const page = Math.max(1, Math.min(20, parseInt(String(req.query.page || '1'), 10) || 1));
    const perPage = Math.max(4, Math.min(24, parseInt(String(req.query.perPage || '12'), 10) || 12));

    const pexelsKey = (process.env.PEXELS_API_KEY || '').trim();
    const pixabayKey = (process.env.PIXABAY_API_KEY || '').trim();
    const effectiveQuery = translateIndonesianStockQuery(rawQuery);

    const providers = {
      pexels: Boolean(pexelsKey),
      pixabay: Boolean(pixabayKey),
      wikimedia: true,
    };

    const tasks: Promise<StockMediaResult[]>[] = [];

    if ((source === 'all' || source === 'pexels') && pexelsKey) {
      tasks.push(
        fetchPexelsStock({
          apiKey: pexelsKey,
          query: effectiveQuery,
          type,
          orientation,
          page,
          perPage: source === 'all' ? 8 : perPage,
        })
      );
    }

    if ((source === 'all' || source === 'pixabay') && pixabayKey) {
      tasks.push(
        fetchPixabayStock({
          apiKey: pixabayKey,
          query: effectiveQuery,
          type,
          orientation,
          page,
          perPage: source === 'all' ? 8 : perPage,
        })
      );
    }

    // Always include Wikimedia Commons when selected or as instant free zero-key fallback
    if (source === 'wikimedia' || (source === 'all' && (!pexelsKey && !pixabayKey))) {
      tasks.push(
        fetchWikimediaStock({
          query: effectiveQuery,
          type,
          orientation,
          page,
          perPage,
        })
      );
    } else if (source === 'all') {
      tasks.push(
        fetchWikimediaStock({
          query: effectiveQuery,
          type,
          orientation,
          page,
          perPage: 4,
        })
      );
    }

    const settled = await Promise.allSettled(tasks);
    const merged: StockMediaResult[] = [];
    for (const r of settled) {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) {
        merged.push(...r.value);
      }
    }

    // Deduplicate by id and interleave videos/images nicely
    const seen = new Set<string>();
    const items = merged.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });

    return res.json({
      items,
      query: rawQuery,
      translatedQuery: effectiveQuery,
      page,
      providers,
    });
  } catch (err: any) {
    console.error('Error in /api/stock/search:', err);
    return res.status(500).json({
      error: err?.message || 'Gagal mencari stok B-Roll saat ini.',
    });
  }
});

app.get('/api/stock/download', async (req: Request, res: Response) => {
  try {
    const rawUrl = String(req.query.url || '').trim();
    const rawFilename = String(req.query.filename || 'obee-broll').trim();
    const initialParsed = isAllowedStockMediaUrl(rawUrl);

    if (!initialParsed) {
      return res.status(400).json({
        error: 'URL media tidak valid atau bukan dari sumber stok resmi yang diizinkan.',
      });
    }

    // Manually validate every redirect hop against the strict HTTPS + CDN allowlist
    let currentUrl = initialParsed.toString();
    let upstreamResp: globalThis.Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      const resp = await fetch(currentUrl, {
        redirect: 'manual',
        headers: { 'User-Agent': 'obeeMotion-Studio/1.0' },
        signal: AbortSignal.timeout(25_000),
      });

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) {
          return res.status(502).json({ error: 'Redirect media tidak valid.' });
        }
        const resolvedNext = new URL(location, currentUrl).toString();
        const checkedNext = isAllowedStockMediaUrl(resolvedNext);
        if (!checkedNext) {
          return res.status(403).json({
            error: 'Redirect menuju domain eksternal di luar daftar stok resmi diblokir.',
          });
        }
        currentUrl = checkedNext.toString();
        continue;
      }

      upstreamResp = resp;
      break;
    }

    if (!upstreamResp || !upstreamResp.ok || !upstreamResp.body) {
      return res.status(502).json({
        error: `Gagal mengunduh file media dari server stok (HTTP ${upstreamResp?.status || 502}).`,
      });
    }

    const contentType = (upstreamResp.headers.get('content-type') || 'application/octet-stream')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!contentType.startsWith('video/') && !contentType.startsWith('image/')) {
      return res.status(415).json({
        error: 'Tipe file dari sumber stok bukan video atau gambar yang didukung.',
      });
    }

    const MAX_STOCK_BYTES = 50 * 1024 * 1024; // 50 MB safety cap
    const declaredLen = parseInt(upstreamResp.headers.get('content-length') || '0', 10);
    if (declaredLen > MAX_STOCK_BYTES) {
      return res.status(413).json({
        error: 'Ukuran file stok melebihi batas 50 MB. Pilih klip yang lebih ringkas.',
      });
    }

    const reader = upstreamResp.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_STOCK_BYTES) {
          await reader.cancel().catch(() => {});
          return res.status(413).json({
            error: 'Ukuran file stok melebihi batas 50 MB.',
          });
        }
        chunks.push(value);
      }
    }

    const ext = contentType.includes('mp4')
      ? 'mp4'
      : contentType.includes('webm')
      ? 'webm'
      : contentType.includes('png')
      ? 'png'
      : contentType.includes('webp')
      ? 'webp'
      : 'jpg';
    const safeFilename = sanitizeDownloadFilename(rawFilename, ext);

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(totalBytes));
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(Buffer.concat(chunks.map((c) => Buffer.from(c))));
  } catch (err: any) {
    console.error('Error in /api/stock/download:', err);
    return res.status(500).json({
      error: err?.message || 'Gagal mengunduh media B-Roll.',
    });
  }
});

// Helper for intelligent fallback actions based on user commands
function generateFallbackActions(command: string, duration: number) {
  const lower = command.toLowerCase();
  const actions: any[] = [];

  if (lower.includes('warna') || lower.includes('color') || lower.includes('teal') || lower.includes('sinematik') || lower.includes('cinematic')) {
    actions.push({
      type: 'SET_COLOR_FILTER',
      payload: { filter: 'cinematic-teal', contrast: 1.25, saturation: 1.35, brightness: 1.05, vignette: 0.4 },
    });
  } else if (lower.includes('cyber') || lower.includes('neon') || lower.includes('ungu') || lower.includes('futuristik')) {
    actions.push({
      type: 'SET_COLOR_FILTER',
      payload: { filter: 'cyberpunk', contrast: 1.3, saturation: 1.6, brightness: 1.1, vignette: 0.5 },
    });
  } else if (lower.includes('vintage') || lower.includes('retro') || lower.includes('film') || lower.includes('klasik')) {
    actions.push({
      type: 'SET_COLOR_FILTER',
      payload: { filter: 'vintage', contrast: 1.1, saturation: 0.85, brightness: 0.95, vignette: 0.6 },
    });
  } else if (lower.includes('noir') || lower.includes('hitam putih') || lower.includes('b&w')) {
    actions.push({
      type: 'SET_COLOR_FILTER',
      payload: { filter: 'noir', contrast: 1.4, saturation: 0, brightness: 1.0, vignette: 0.5 },
    });
  } else {
    actions.push({
      type: 'SET_COLOR_FILTER',
      payload: { filter: 'hdr', contrast: 1.15, saturation: 1.25, brightness: 1.05, vignette: 0.25 },
    });
  }

  if (lower.includes('caption') || lower.includes('teks') || lower.includes('sub') || lower.includes('takarir') || lower.includes('hormozi') || lower.includes('kata')) {
    actions.push({
      type: 'ADD_CAPTIONS',
      payload: {
        captions: [
          { text: 'RAHASIA KONTEN VIRAL! 🚀', startSec: 0, endSec: 2.8, style: 'alex-hormozi', color: '#FACC15', emoji: '🔥' },
          { text: 'EDIT OTOMATIS DENGAN SUARA 🎙️', startSec: 2.8, endSec: 6.2, style: 'alex-hormozi', color: '#38BDF8', emoji: '⚡' },
          { text: '10X LEBIH CEPAT SEKARANG! ✨', startSec: 6.2, endSec: Math.min(10, duration), style: 'alex-hormozi', color: '#4ADE80', emoji: '💎' },
        ],
      },
    });
  }

  if (lower.includes('broll') || lower.includes('b-roll') || lower.includes('gambar') || lower.includes('cutaway') || lower.includes('visual')) {
    actions.push({
      type: 'GENERATE_BROLL',
      payload: {
        prompt: 'Futuristic AI neural network visualizer with glowing nodes and data flow',
        title: 'Neural Engine B-Roll',
        visualCategory: 'tech',
        startSec: 3.5,
        endSec: 7.5,
      },
    });
  }

  if (lower.includes('potong') || lower.includes('cut') || lower.includes('hening') || lower.includes('silence') || lower.includes('jeda')) {
    actions.push({
      type: 'AUTO_CUT_SILENCE',
      payload: {
        cuts: [
          { start: 1.8, end: 2.6 },
          { start: 5.4, end: 6.1 },
        ],
      },
    });
  }

  if (lower.includes('tiktok') || lower.includes('reels') || lower.includes('shorts') || lower.includes('9:16') || lower.includes('vertikal')) {
    actions.push({
      type: 'SET_ASPECT_RATIO',
      payload: { ratio: '9:16' },
    });
  } else if (lower.includes('youtube') || lower.includes('16:9') || lower.includes('horizontal') || lower.includes('landscape')) {
    actions.push({
      type: 'SET_ASPECT_RATIO',
      payload: { ratio: '16:9' },
    });
  } else if (lower.includes('square') || lower.includes('1:1') || lower.includes('kotak')) {
    actions.push({
      type: 'SET_ASPECT_RATIO',
      payload: { ratio: '1:1' },
    });
  }

  if (lower.includes('zoom') || lower.includes('fokus')) {
    actions.push({
      type: 'ZOOM_EFFECT',
      payload: { startSec: 1.5, endSec: 4.5, scale: 1.25, target: 'center' },
    });
  }

  if (lower.includes('audio') || lower.includes('suara') || lower.includes('musik') || lower.includes('ducking')) {
    actions.push({
      type: 'AUDIO_DUCKING',
      payload: { enabled: true, duckLevel: 0.25 },
    });
  }

  if (lower.includes('tukar') || lower.includes('swap') || lower.includes('ganti posisi') || lower.includes('balik')) {
    actions.push({
      type: 'SWAP_LAYOUT_SLOTS',
      payload: { swap: true },
    });
  } else if (lower.includes('split') || lower.includes('bagi') || lower.includes('podcast')) {
    const isHorizontal = lower.includes('kiri') || lower.includes('kanan') || lower.includes('horizontal') || lower.includes('side');
    actions.push({
      type: 'SET_LAYOUT',
      payload: {
        type: isHorizontal ? 'split-horizontal' : 'split-vertical',
        splitRatio: 0.5,
      },
    });
  } else if (lower.includes('pip') || lower.includes('picture in picture') || lower.includes('facecam') || lower.includes('reaksi')) {
    actions.push({
      type: 'SET_LAYOUT',
      payload: {
        type: 'pip',
        pipScale: 0.38,
        pipPosition: lower.includes('kiri') ? 'bottom-left' : 'bottom-right',
      },
    });
  } else if (lower.includes('perbesar') || lower.includes('resize') || lower.includes('skala') || lower.includes('lebar')) {
    actions.push({
      type: 'RESIZE_LAYOUT',
      payload: {
        splitRatio: 0.65,
        pipScale: 0.5,
      },
    });
  }

  return actions;
}

function getFallbackCaptions(dur: number, topic?: string, _style?: string) {
  const step = Math.min(3, dur / 4);
  return [
    { text: 'CARA TERBAIK BUAT VIDEO AI 🎬', startSec: 0, endSec: step, style: 'alex-hormozi', color: '#FACC15', emoji: '⚡', highlightWord: 'TERBAIK' },
    { text: topic ? `FOKUS KE: ${topic.toUpperCase()} 🔥` : 'LANGSUNG JADI DALAM DETIKAN ⚡', startSec: step, endSec: step * 2, style: 'alex-hormozi', color: '#38BDF8', emoji: '✨', highlightWord: 'DETIKAN' },
    { text: 'WARNA SINEMATIK & B-ROLL CERDAS 🎨', startSec: step * 2, endSec: step * 3, style: 'alex-hormozi', color: '#4ADE80', emoji: '💎', highlightWord: 'SINEMATIK' },
    { text: 'SIAP VIRAL DI SEMUA PLATFORM! 🚀', startSec: step * 3, endSec: Math.min(dur, step * 4), style: 'alex-hormozi', color: '#FB7185', emoji: '🏆', highlightWord: 'VIRAL' },
  ];
}

function isBlockedInternalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === '0.0.0.0' ||
    host.startsWith('169.254.')
  ) {
    return true;
  }
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  if (isProd) {
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return true;
    }
  }
  return false;
}

// MARKETEAM Supervisor QC Server Proxy (keeps SUPERVISOR_API_SECRET strictly server-side)
app.post('/api/marketeam-qc', async (req: Request, res: Response) => {
  try {
    const rawSupervisorUrl = (process.env.MARKETEAM_SUPERVISOR_URL || '').trim();
    const supervisorSecret = (process.env.SUPERVISOR_API_SECRET || '').trim();

    if (!rawSupervisorUrl || !supervisorSecret) {
      return res.status(503).json({
        ok: false,
        error:
          'MARKETEAM Supervisor QC belum terkonfigurasi di server. Tambahkan MARKETEAM_SUPERVISOR_URL dan SUPERVISOR_API_SECRET di Environment Variables Vercel lalu redeploy.',
      });
    }

    let targetUrl: string;
    try {
      const parsedBase = new URL(rawSupervisorUrl);
      if (parsedBase.protocol !== 'https:' && parsedBase.protocol !== 'http:') {
        throw new Error('Protokol URL harus http atau https.');
      }
      if (isBlockedInternalHostname(parsedBase.hostname)) {
        return res.status(500).json({
          ok: false,
          error: 'Konfigurasi MARKETEAM_SUPERVISOR_URL tidak valid untuk lingkungan server.',
        });
      }
      const cleanPath = parsedBase.pathname.replace(/\/+$/, '');
      const qcPath = cleanPath.endsWith('/api/supervisor/qc')
        ? cleanPath
        : `${cleanPath}/api/supervisor/qc`;
      targetUrl = `${parsedBase.origin}${qcPath}`;
    } catch {
      return res.status(500).json({
        ok: false,
        error:
          'Format MARKETEAM_SUPERVISOR_URL di server tidak valid. Pastikan menyertakan https:// (contoh: https://marketeam.vercel.app).',
      });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const rawPayload =
      body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
        ? (body.payload as Record<string, unknown>)
        : {};

    const toCleanStr = (val: unknown, maxLen: number): string =>
      typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

    const brandName = toCleanStr(body.brandName, 120) || 'MARKETEAM';
    const mode: 'full' | 'rules-only' = body.mode === 'rules-only' ? 'rules-only' : 'full';
    const rawItems = Array.isArray(rawPayload.items) ? rawPayload.items.slice(0, 20) : [];
    const safeItems = rawItems
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        title: toCleanStr(item.title, 160) || `Klip ${idx + 1}`,
        headline: toCleanStr(item.headline, 400),
        body: toCleanStr(item.body, 1500),
      }));

    const hook = toCleanStr(rawPayload.hook, 1500);
    const bodyText = toCleanStr(rawPayload.body, 12000);
    const cta = toCleanStr(rawPayload.cta, 1000);
    const title = toCleanStr(rawPayload.title, 220) || 'Proyek obeeMotion';
    const format = toCleanStr(rawPayload.format, 120) || 'obeeMotion Video Project (Default)';

    if (!hook && !bodyText && !cta && safeItems.length === 0) {
      return res.status(400).json({
        ok: false,
        error:
          'Belum ada isi Script, Teks layar, atau klip yang bisa diaudit. Tambahkan minimal 1 teks atau naskah terlebih dahulu.',
      });
    }

    const forwardPayload = {
      sourceApp: 'obeemotion',
      outputType: 'video-script',
      brandName,
      mode,
      language: 'id',
      payload: {
        title,
        format,
        hook,
        body: bodyText,
        cta,
        items: safeItems,
      },
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);

    try {
      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${supervisorSecret}`,
        },
        body: JSON.stringify(forwardPayload),
        signal: controller.signal,
      });

      const rawText = await upstream.text();
      let parsed: unknown = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = null;
      }

      if (parsed && typeof parsed === 'object') {
        return res.status(upstream.status).json(parsed);
      }

      return res.status(upstream.ok ? 200 : upstream.status || 502).json({
        ok: false,
        error: rawText
          ? `Respons MARKETEAM tidak berbentuk JSON (HTTP ${upstream.status}).`
          : `MARKETEAM Supervisor QC tidak mengembalikan data (HTTP ${upstream.status}).`,
      });
    } catch (fetchErr: any) {
      if (fetchErr?.name === 'AbortError') {
        return res.status(504).json({
          ok: false,
          error:
            'Waktu audit MARKETEAM Supervisor QC habis (timeout). Coba lagi atau gunakan mode Cek Cepat.',
        });
      }
      console.error('Error forwarding to MARKETEAM Supervisor QC:', fetchErr?.message || fetchErr);
      return res.status(502).json({
        ok: false,
        error:
          'Gagal menghubungi server MARKETEAM Supervisor QC. Periksa MARKETEAM_SUPERVISOR_URL dan koneksi server.',
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err: any) {
    console.error('Unhandled error in /api/marketeam-qc:', err?.message || err);
    return res.status(500).json({
      ok: false,
      error: 'Terjadi kesalahan internal saat memproses MARKETEAM Supervisor QC.',
    });
  }
});

export default app;
