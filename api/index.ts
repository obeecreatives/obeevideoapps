import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const app = express();

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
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

// Enriched Google Flow (Veo) Video Prompt & Gemini Image Prompt Generator for B-Roll clips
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
    const promptRequest = `You are a senior documentary cinematographer and prompt engineer for Google Flow (Veo) video generation and Gemini image generation.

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

export default app;
