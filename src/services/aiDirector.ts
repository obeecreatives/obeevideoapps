export interface DirectorResponse {
  success: boolean;
  actionSummary: string;
  directorTip?: string;
  actions: Array<{
    type: string;
    payload?: any;
  }>;
}

export async function sendCommandToDirector(
  command: string,
  currentContext: any,
  imageRef?: string
): Promise<DirectorResponse> {
  const res = await fetch('/api/ai/director', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      command,
      currentContext,
      imageRef,
    }),
  });

  if (!res.ok) {
    throw new Error(`AI Director request failed: ${res.statusText}`);
  }

  return await res.json();
}

export async function requestSmartCaptions(
  videoDuration: number,
  topic: string,
  style = 'alex-hormozi'
) {
  const res = await fetch('/api/ai/transcribe-captions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      videoDuration,
      topic,
      style,
    }),
  });

  if (!res.ok) {
    throw new Error('Failed to generate smart captions');
  }

  return await res.json();
}

export async function requestStoryboard(
  concept: string,
  targetAudience: string,
  platform: string
) {
  const res = await fetch('/api/ai/storyboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      concept,
      targetAudience,
      platform,
    }),
  });

  if (!res.ok) {
    throw new Error('Failed to generate storyboard');
  }

  return await res.json();
}

export async function requestAutoCaptionFromAudio(params: {
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  style: 'alex-hormozi' | 'clean-minimal' | 'neon-glow' | 'karaoke';
}) {
  const res = await fetch('/api/ai/auto-caption-audio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal transkripsi audio (${res.status})`);
  }

  return data as {
    success: boolean;
    transcript: string;
    captions: Array<{
      id: string;
      text: string;
      startSec: number;
      endSec: number;
      style: 'alex-hormozi' | 'clean-minimal' | 'neon-glow' | 'karaoke';
      color: string;
      highlightWord?: string;
    }>;
  };
}

export async function requestEnrichedBrollPrompts(params: {
  topic: string;
  headline?: string;
  subheadline?: string;
  customVisualNote?: string;
  mood: string;
  cameraMotion: string;
  aspectRatio: string;
  durationSec: number;
  displayMode: 'cutaway' | 'overlay';
  characterAnchor?: string;
  characterName?: string;
  brandName?: string;
  sceneMode?: string;
  expression?: string;
  productOrProp?: string;
  outfitOverride?: string;
  negativeConstraints?: string;
}) {
  const res = await fetch('/api/ai/broll-prompts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal memperkaya prompt (${res.status})`);
  }

  return data as {
    success: boolean;
    flowVeoPrompt: string;
    geminiImagePrompt: string;
    stockKeywordsEn: string;
    visualDirectionId: string;
  };
}

export async function requestRefineVisualPrompt(params: {
  currentPrompt: string;
  targetTool: 'flow_veo' | 'gemini_image';
  instruction: string;
  characterAnchor?: string;
  negativeConstraints?: string;
  aspectRatio?: string;
  durationSec?: number;
}) {
  const res = await fetch('/api/ai/refine-prompt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal memperbaiki prompt (${res.status})`);
  }

  return data as {
    success: boolean;
    refinedPrompt: string;
    changeSummaryId: string;
  };
}

export async function requestCharacterDnaFromPhotos(params: {
  photos: Array<{
    angle: 'front' | 'left' | 'right';
    mimeType: string;
    dataBase64: string;
  }>;
  brandName?: string;
  characterName?: string;
  role?: string;
}) {
  const res = await fetch('/api/ai/character-dna-from-photos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gagal menganalisis foto karakter (${res.status})`);
  }

  return data as {
    success: boolean;
    analyzedCount: number;
    physicalTraits: string;
    hairStyle: string;
    defaultOutfit: string;
    visualTone: string;
    promptAnchorEn: string;
    negativeConstraints: string;
    analysisSummaryId: string;
  };
}




