import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  UserCheck,
  Sparkles,
  Copy,
  Check,
  Plus,
  Trash2,
  Download,
  Upload,
  Wand2,
  RefreshCw,
  Film,
  Image as ImageIcon,
  RotateCcw,
  Save,
  CopyPlus,
  Sliders,
  AlertCircle,
  CheckCircle2,
  Loader2,
  FileText,
  Camera,
  ScanFace,
  ImageDown,
} from 'lucide-react';
import { AspectRatio, CaptionItem, ScriptItem } from '../types/editor';
import {
  CharacterPhotoAngle,
  CharacterProfile,
  CharacterReferencePhotos,
  EXPRESSION_PRESETS,
  MARKETEAM_BRAND_PRESETS,
  SCENE_CAMERA_OPTIONS,
  SCENE_PRESET_MODES,
  ScenePresetMode,
} from '../types/character';
import {
  compileCharacterPromptAnchor,
  exportCharactersAsJson,
  loadActiveCharacterMap,
  loadCharacterProfiles,
  parseImportedCharactersJson,
  pickActiveCharacterForBrand,
  resolveBrandPresetMatch,
  saveActiveCharacterForBrand,
  saveCharacterProfiles,
} from '../services/characterRegistry';
import {
  cloneCharacterPhotos,
  compressCharacterPhotoFile,
  deleteAllCharacterPhotos,
  deleteCharacterPhoto,
  downloadCharacterReferenceSheet,
  extractBase64FromDataUrl,
  loadCharacterPhotos,
  saveCharacterPhoto,
  saveCharacterPhotosBatch,
} from '../services/characterPhotoStorage';
import { buildLocalScenePrompts } from '../utils/brollPromptBuilder';
import {
  requestCharacterDnaFromPhotos,
  requestEnrichedBrollPrompts,
  requestRefineVisualPrompt,
} from '../services/aiDirector';

interface CharacterSceneStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'scene' | 'character';
  activeBrandName: string;
  onChangeActiveBrand?: (brandName: string) => void;
  projectTitle: string;
  aspectRatio: AspectRatio;
  scripts: ScriptItem[];
  captions: CaptionItem[];
}

const QUICK_REFINEMENT_CHIPS = [
  'Angle lebih dekat (medium close-up)',
  'Ekspresi lebih hangat, santai & natural',
  'Pencahayaan daylight natural di dekat jendela',
  'Gerakan kamera lebih halus & stabil',
  'Latar lebih rapi dengan bokeh lembut',
];

const REFERENCE_PHOTO_SLOTS: Array<{
  angle: CharacterPhotoAngle;
  label: string;
  hint: string;
}> = [
  { angle: 'front', label: 'Tampak Depan', hint: 'Wajah lurus ke kamera' },
  { angle: 'left', label: 'Samping Kiri', hint: 'Profil 45°–90° kiri' },
  { angle: 'right', label: 'Samping Kanan', hint: 'Profil 45°–90° kanan' },
];

export const CharacterSceneStudioModal: React.FC<CharacterSceneStudioModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'scene',
  activeBrandName,
  onChangeActiveBrand,
  projectTitle,
  aspectRatio,
  scripts,
  captions,
}) => {
  // All hooks strictly declared at top before any conditional return
  const [activeTab, setActiveTab] = useState<'scene' | 'character'>(initialTab);
  const [profiles, setProfiles] = useState<CharacterProfile[]>(() =>
    loadCharacterProfiles()
  );
  const [activeCharMap, setActiveCharMap] = useState<Record<string, string>>(() =>
    loadActiveCharacterMap()
  );
  const [selectedBrand, setSelectedBrand] = useState<string>(() =>
    resolveBrandPresetMatch(activeBrandName)
  );
  const [brandFilterAll, setBrandFilterAll] = useState<boolean>(false);

  // Character Studio Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(false);
  const [formBrand, setFormBrand] = useState<string>(selectedBrand);
  const [formCustomBrand, setFormCustomBrand] = useState<string>('');
  const [formName, setFormName] = useState<string>('');
  const [formRole, setFormRole] = useState<string>('');
  const [formPhysical, setFormPhysical] = useState<string>('');
  const [formHair, setFormHair] = useState<string>('');
  const [formOutfit, setFormOutfit] = useState<string>('');
  const [formVisualTone, setFormVisualTone] = useState<string>('');
  const [formAnchorEn, setFormAnchorEn] = useState<string>('');
  const [formNegatives, setFormNegatives] = useState<string>(
    'no embedded text, no letters, no logos, no watermarks, no plastic airbrushed skin, no extra fingers'
  );
  const [formPhotos, setFormPhotos] = useState<CharacterReferencePhotos>({});
  const [activeCharPhotos, setActiveCharPhotos] = useState<CharacterReferencePhotos>({});
  const [isAnalyzingPhotos, setIsAnalyzingPhotos] = useState<boolean>(false);
  const [isDownloadingSheet, setIsDownloadingSheet] = useState<boolean>(false);
  const [uploadingAngle, setUploadingAngle] = useState<CharacterPhotoAngle | null>(null);
  const [charFeedback, setCharFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const photoInputRefs = useRef<Record<CharacterPhotoAngle, HTMLInputElement | null>>({
    front: null,
    left: null,
    right: null,
  });

  // Scene & Video Prompt Builder state
  const [useCharacterAnchor, setUseCharacterAnchor] = useState<boolean>(true);
  const [sceneMode, setSceneMode] = useState<ScenePresetMode>('talking_host_expression');
  const [sceneTitle, setSceneTitle] = useState<string>('');
  const [sceneBrief, setSceneBrief] = useState<string>('');
  const [expressionId, setExpressionId] = useState<string>(EXPRESSION_PRESETS[0].id);
  const [customExpression, setCustomExpression] = useState<string>('');
  const [cameraOptionId, setCameraOptionId] = useState<string>(SCENE_CAMERA_OPTIONS[0].id);
  const [productOrProp, setProductOrProp] = useState<string>('');
  const [outfitOverride, setOutfitOverride] = useState<string>('');
  const [settingNote, setSettingNote] = useState<string>('');
  const [durationSec, setDurationSec] = useState<number>(5);

  // Prompt outputs & AI refinement state
  const [customFlowPrompt, setCustomFlowPrompt] = useState<string | null>(null);
  const [customImagePrompt, setCustomImagePrompt] = useState<string | null>(null);
  const [prevFlowPrompt, setPrevFlowPrompt] = useState<string | null>(null);
  const [prevImagePrompt, setPrevImagePrompt] = useState<string | null>(null);
  const [visualDirectionId, setVisualDirectionId] = useState<string>('');
  const [isEnriching, setIsEnriching] = useState<boolean>(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);

  const [refineTarget, setRefineTarget] = useState<'flow_veo' | 'gemini_image' | null>(null);
  const [refineInstruction, setRefineInstruction] = useState<string>('');
  const [isRefining, setIsRefining] = useState<boolean>(false);
  const [refineNotice, setRefineNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Sync brand & initial tab whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    const resolved = resolveBrandPresetMatch(activeBrandName);
    setSelectedBrand(resolved);
    const freshProfiles = loadCharacterProfiles();
    setProfiles(freshProfiles);
    setActiveCharMap(loadActiveCharacterMap());
  }, [isOpen, initialTab, activeBrandName]);

  // Seed default scene brief from active project script/captions when opening if brief is empty
  useEffect(() => {
    if (!isOpen) return;
    if (sceneBrief.trim()) return;
    const firstScript = [...scripts].sort((a, b) => a.startSec - b.startSec)[0];
    const firstCaption = [...captions].sort((a, b) => a.startSec - b.startSec)[0];
    if (firstScript?.narration) {
      setSceneTitle(firstScript.title || projectTitle);
      setSceneBrief(firstScript.narration.trim());
    } else if (firstCaption?.text) {
      setSceneTitle(projectTitle);
      setSceneBrief(firstCaption.text.trim());
    } else if (projectTitle) {
      setSceneTitle(projectTitle);
    }
  }, [isOpen, scripts, captions, projectTitle, sceneBrief]);

  const activeCharacter = useMemo(
    () => pickActiveCharacterForBrand(profiles, selectedBrand, activeCharMap),
    [profiles, selectedBrand, activeCharMap]
  );

  // Load selected character into Character Studio form
  const populateCharacterForm = (char: CharacterProfile) => {
    setIsCreatingNew(false);
    setEditingId(char.id);
    const isPreset = MARKETEAM_BRAND_PRESETS.some(
      (b) => b.toLowerCase() === char.brandName.toLowerCase()
    );
    if (isPreset) {
      const matched =
        MARKETEAM_BRAND_PRESETS.find(
          (b) => b.toLowerCase() === char.brandName.toLowerCase()
        ) || MARKETEAM_BRAND_PRESETS[0];
      setFormBrand(matched);
      setFormCustomBrand('');
    } else {
      setFormBrand('Custom');
      setFormCustomBrand(char.brandName);
    }
    setFormName(char.name);
    setFormRole(char.role);
    setFormPhysical(char.physicalTraits);
    setFormHair(char.hairStyle);
    setFormOutfit(char.defaultOutfit);
    setFormVisualTone(char.visualTone);
    setFormAnchorEn(char.promptAnchorEn);
    setFormNegatives(char.negativeConstraints);
    setCharFeedback(null);
  };

  // Ensure Character Studio editor has a profile loaded when switching to character tab
  useEffect(() => {
    if (!isOpen || activeTab !== 'character' || isCreatingNew) return;
    if (editingId && profiles.some((p) => p.id === editingId)) return;
    const target = activeCharacter || profiles[0];
    if (target) {
      populateCharacterForm(target);
    }
  }, [isOpen, activeTab, editingId, isCreatingNew, activeCharacter, profiles]);

  // Load 3-angle reference photos for the currently edited character
  useEffect(() => {
    if (!isOpen) return;
    if (isCreatingNew || !editingId) {
      return;
    }
    let cancelled = false;
    loadCharacterPhotos(editingId).then((loaded) => {
      if (!cancelled) {
        setFormPhotos(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, editingId, isCreatingNew]);

  // Load 3-angle reference photos for active character shown in Scene Builder tab
  useEffect(() => {
    if (!isOpen || !activeCharacter?.id) {
      setActiveCharPhotos({});
      return;
    }
    let cancelled = false;
    loadCharacterPhotos(activeCharacter.id).then((loaded) => {
      if (!cancelled) {
        setActiveCharPhotos(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeCharacter?.id]);

  // Instant local prompts (always synced to form controls)
  const localPrompts = useMemo(
    () =>
      buildLocalScenePrompts({
        sceneBrief: sceneBrief || projectTitle || 'Kreator menjelaskan poin utama secara natural',
        sceneTitle: sceneTitle || projectTitle,
        brandName: selectedBrand,
        character:
          useCharacterAnchor && sceneMode !== 'documentary_broll'
            ? activeCharacter
            : null,
        sceneMode,
        expressionId,
        customExpression,
        cameraOptionId,
        productOrProp,
        outfitOverride,
        settingNote,
        aspectRatio,
        durationSec,
      }),
    [
      sceneBrief,
      sceneTitle,
      projectTitle,
      selectedBrand,
      useCharacterAnchor,
      sceneMode,
      activeCharacter,
      expressionId,
      customExpression,
      cameraOptionId,
      productOrProp,
      outfitOverride,
      settingNote,
      aspectRatio,
      durationSec,
    ]
  );

  const displayedFlowPrompt =
    customFlowPrompt !== null ? customFlowPrompt : localPrompts.flowVeoPrompt;
  const displayedImagePrompt =
    customImagePrompt !== null ? customImagePrompt : localPrompts.geminiImagePrompt;
  const displayedDirection = visualDirectionId || localPrompts.visualDirectionId;

  const projectSegments = useMemo(() => {
    const sortedScripts = [...scripts].sort((a, b) => a.startSec - b.startSec);
    if (sortedScripts.length > 0) {
      return sortedScripts.slice(0, 10).map((s, idx) => ({
        id: s.id,
        label: s.title || `Adegan ${idx + 1}`,
        phase: s.phase.toUpperCase(),
        text: s.narration.trim(),
      }));
    }
    const sortedCaptions = [...captions].sort((a, b) => a.startSec - b.startSec);
    return sortedCaptions.slice(0, 10).map((c, idx) => ({
      id: c.id,
      label: `Segmen ${idx + 1}`,
      phase: `${c.startSec.toFixed(1)}s`,
      text: c.text.trim(),
    }));
  }, [scripts, captions]);

  const filteredProfiles = useMemo(() => {
    if (brandFilterAll) return profiles;
    const match = profiles.filter(
      (p) => p.brandName.trim().toLowerCase() === selectedBrand.trim().toLowerCase()
    );
    return match.length > 0 ? match : profiles;
  }, [profiles, brandFilterAll, selectedBrand]);

  if (!isOpen) return null;

  const handleSelectBrand = (nextBrand: string) => {
    setSelectedBrand(nextBrand);
    onChangeActiveBrand?.(nextBrand);
    setCustomFlowPrompt(null);
    setCustomImagePrompt(null);
    setVisualDirectionId('');
    setRefineNotice(null);
  };

  const handleSetActiveCharacter = (char: CharacterProfile) => {
    const updatedMap = saveActiveCharacterForBrand(selectedBrand, char.id);
    setActiveCharMap(updatedMap);
    setCustomFlowPrompt(null);
    setCustomImagePrompt(null);
    setCharFeedback({
      type: 'success',
      message: `"${char.name}" aktif untuk brand ${selectedBrand}.`,
    });
  };

  const handleStartNewCharacter = () => {
    setIsCreatingNew(true);
    setEditingId(null);
    setFormPhotos({});
    const isPreset = MARKETEAM_BRAND_PRESETS.some(
      (b) => b.toLowerCase() === selectedBrand.toLowerCase()
    );
    setFormBrand(isPreset ? selectedBrand : 'Custom');
    setFormCustomBrand(isPreset ? '' : selectedBrand);
    setFormName('');
    setFormRole('');
    setFormPhysical('');
    setFormHair('');
    setFormOutfit('');
    setFormVisualTone('natural indoor daylight, authentic smartphone photography, realistic skin texture');
    setFormAnchorEn('');
    setFormNegatives(
      'no embedded text, no letters, no logos, no watermarks, no plastic airbrushed skin, no extra fingers'
    );
    setCharFeedback(null);
  };

  const getUploadedAngles = (photos: CharacterReferencePhotos): CharacterPhotoAngle[] => {
    const angles: CharacterPhotoAngle[] = [];
    if (photos.front) angles.push('front');
    if (photos.left) angles.push('left');
    if (photos.right) angles.push('right');
    return angles;
  };

  const syncProfilePhotoAngles = (charId: string, photos: CharacterReferencePhotos) => {
    const angles = getUploadedAngles(photos);
    setProfiles((prev) => {
      const next = prev.map((p) =>
        p.id === charId
          ? {
              ...p,
              referencePhotoAngles: angles.length > 0 ? angles : undefined,
              updatedAt: Date.now(),
            }
          : p
      );
      saveCharacterProfiles(next);
      return next;
    });
  };

  const handleUploadReferencePhoto = async (
    angle: CharacterPhotoAngle,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingAngle(angle);
    setCharFeedback(null);
    try {
      const dataUrl = await compressCharacterPhotoFile(file, 960, 0.86);
      const nextPhotos: CharacterReferencePhotos = { ...formPhotos, [angle]: dataUrl };
      setFormPhotos(nextPhotos);

      if (editingId && !isCreatingNew) {
        await saveCharacterPhoto(editingId, angle, dataUrl);
        syncProfilePhotoAngles(editingId, nextPhotos);
        if (activeCharacter?.id === editingId) {
          setActiveCharPhotos(nextPhotos);
        }
      }
    } catch (err: any) {
      setCharFeedback({
        type: 'error',
        message: err?.message || 'Gagal memproses foto referensi.',
      });
    } finally {
      setUploadingAngle(null);
    }
  };

  const handleRemoveReferencePhoto = async (angle: CharacterPhotoAngle) => {
    const nextPhotos: CharacterReferencePhotos = { ...formPhotos };
    delete nextPhotos[angle];
    setFormPhotos(nextPhotos);

    if (editingId && !isCreatingNew) {
      await deleteCharacterPhoto(editingId, angle);
      syncProfilePhotoAngles(editingId, nextPhotos);
      if (activeCharacter?.id === editingId) {
        setActiveCharPhotos(nextPhotos);
      }
    }
  };

  const handleAnalyzePhotosToDna = async () => {
    const payloadPhotos: Array<{
      angle: CharacterPhotoAngle;
      mimeType: string;
      dataBase64: string;
    }> = [];

    for (const angle of ['front', 'left', 'right'] as CharacterPhotoAngle[]) {
      const dataUrl = formPhotos[angle];
      if (!dataUrl) continue;
      const extracted = extractBase64FromDataUrl(dataUrl);
      if (extracted) {
        payloadPhotos.push({
          angle,
          mimeType: extracted.mimeType,
          dataBase64: extracted.dataBase64,
        });
      }
    }

    if (payloadPhotos.length === 0) {
      setCharFeedback({
        type: 'error',
        message: 'Unggah minimal 1 foto referensi (Tampak Depan, Kiri, atau Kanan) terlebih dahulu.',
      });
      return;
    }

    setIsAnalyzingPhotos(true);
    setCharFeedback(null);

    try {
      const resolvedBrand =
        formBrand === 'Custom'
          ? formCustomBrand.trim() || selectedBrand
          : formBrand;

      const dna = await requestCharacterDnaFromPhotos({
        photos: payloadPhotos,
        brandName: resolvedBrand,
        characterName: formName.trim() || 'Host Karakter',
        role: formRole.trim(),
      });

      setFormPhysical(dna.physicalTraits);
      setFormHair(dna.hairStyle);
      setFormOutfit(dna.defaultOutfit);
      setFormVisualTone(dna.visualTone);
      setFormAnchorEn(dna.promptAnchorEn);
      if (dna.negativeConstraints) {
        setFormNegatives(dna.negativeConstraints);
      }

      setCharFeedback({
        type: 'success',
        message: `${dna.analysisSummaryId} Klik "Simpan & Aktifkan Karakter" untuk menyimpan DNA ini.`,
      });
    } catch (err: any) {
      setCharFeedback({
        type: 'error',
        message: err?.message || 'Gagal menganalisis foto menjadi DNA karakter.',
      });
    } finally {
      setIsAnalyzingPhotos(false);
    }
  };

  const handleDownloadReferenceSheet = async (
    photosToExport: CharacterReferencePhotos,
    charName: string,
    brand: string
  ) => {
    setIsDownloadingSheet(true);
    try {
      const ok = await downloadCharacterReferenceSheet({
        characterName: charName,
        brandName: brand,
        photos: photosToExport,
      });
      if (!ok) {
        setCharFeedback({
          type: 'error',
          message: 'Belum ada foto referensi untuk dijadikan Character Sheet.',
        });
      }
    } catch (err: any) {
      setCharFeedback({
        type: 'error',
        message: err?.message || 'Gagal membuat Character Reference Sheet.',
      });
    } finally {
      setIsDownloadingSheet(false);
    }
  };

  const handleAutoCompileAnchor = () => {
    const compiled = compileCharacterPromptAnchor({
      name: formName,
      role: formRole,
      physicalTraits: formPhysical,
      hairStyle: formHair,
      defaultOutfit: formOutfit,
      visualTone: formVisualTone,
    });
    setFormAnchorEn(compiled);
  };

  const handleSaveCharacter = async () => {
    const cleanName = formName.trim();
    if (!cleanName) {
      setCharFeedback({
        type: 'error',
        message: 'Nama karakter wajib diisi.',
      });
      return;
    }

    const resolvedBrand =
      formBrand === 'Custom'
        ? formCustomBrand.trim() || selectedBrand || 'Custom Brand'
        : formBrand;

    const anchor =
      formAnchorEn.trim() ||
      compileCharacterPromptAnchor({
        name: cleanName,
        role: formRole,
        physicalTraits: formPhysical,
        hairStyle: formHair,
        defaultOutfit: formOutfit,
        visualTone: formVisualTone,
      });

    const uploadedAngles = getUploadedAngles(formPhotos);
    const targetId =
      editingId && !isCreatingNew
        ? editingId
        : `char-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const nextProfile: CharacterProfile = {
      id: targetId,
      brandName: resolvedBrand,
      name: cleanName,
      role: formRole.trim(),
      physicalTraits: formPhysical.trim(),
      hairStyle: formHair.trim(),
      defaultOutfit: formOutfit.trim(),
      visualTone: formVisualTone.trim(),
      promptAnchorEn: anchor,
      negativeConstraints:
        formNegatives.trim() ||
        'no embedded text, no letters, no logos, no watermarks',
      ...(uploadedAngles.length > 0 ? { referencePhotoAngles: uploadedAngles } : {}),
      isDefaultStarter: false,
      updatedAt: Date.now(),
    };

    await saveCharacterPhotosBatch(targetId, formPhotos);

    const nextList =
      editingId && !isCreatingNew
        ? profiles.map((p) => (p.id === editingId ? nextProfile : p))
        : [nextProfile, ...profiles];

    setProfiles(nextList);
    saveCharacterProfiles(nextList);
    setIsCreatingNew(false);
    setEditingId(nextProfile.id);
    setActiveCharPhotos(formPhotos);

    const updatedMap = saveActiveCharacterForBrand(resolvedBrand, nextProfile.id);
    setActiveCharMap(updatedMap);
    if (resolvedBrand.toLowerCase() !== selectedBrand.toLowerCase()) {
      handleSelectBrand(resolvedBrand);
    }

    setCharFeedback({
      type: 'success',
      message: `KTP Karakter "${nextProfile.name}"${
        uploadedAngles.length > 0 ? ` (${uploadedAngles.length} foto referensi)` : ''
      } tersimpan & aktif untuk ${resolvedBrand}.`,
    });
  };

  const handleDuplicateCharacter = async () => {
    if (!editingId) return;
    const source = profiles.find((p) => p.id === editingId);
    if (!source) return;
    const copyId = `char-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copy: CharacterProfile = {
      ...source,
      id: copyId,
      name: `${source.name} (Salinan)`,
      isDefaultStarter: false,
      updatedAt: Date.now(),
    };
    const clonedPhotos = await cloneCharacterPhotos(source.id, copyId);
    const nextList = [copy, ...profiles];
    setProfiles(nextList);
    saveCharacterProfiles(nextList);
    populateCharacterForm(copy);
    setFormPhotos(clonedPhotos);
    setCharFeedback({
      type: 'success',
      message: `Karakter diduplikasi sebagai "${copy.name}".`,
    });
  };

  const handleDeleteCharacter = async (id: string) => {
    if (profiles.length <= 1) {
      setCharFeedback({
        type: 'error',
        message: 'Sisakan minimal 1 profil karakter.',
      });
      return;
    }
    const nextList = profiles.filter((p) => p.id !== id);
    setProfiles(nextList);
    saveCharacterProfiles(nextList);
    await deleteAllCharacterPhotos(id);
    if (editingId === id) {
      populateCharacterForm(nextList[0]);
    }
    setCharFeedback({
      type: 'success',
      message: 'Profil karakter dihapus.',
    });
  };

  const handleExportJson = () => {
    const content = exportCharactersAsJson(profiles);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `obeemotion-character-kit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setCharFeedback({
      type: 'success',
      message: `${profiles.length} profil karakter diekspor ke JSON.`,
    });
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseImportedCharactersJson(text);
      if (!result.ok) {
        setCharFeedback({
          type: 'error',
          message: result.error || 'Gagal mengimpor file JSON.',
        });
        return;
      }
      const existingIds = new Set(profiles.map((p) => p.id));
      const merged = [
        ...result.profiles.map((p) =>
          existingIds.has(p.id)
            ? { ...p, id: `${p.id}-imp-${Date.now().toString(36)}` }
            : p
        ),
        ...profiles,
      ].slice(0, 60);
      setProfiles(merged);
      saveCharacterProfiles(merged);
      populateCharacterForm(merged[0]);
      setCharFeedback({
        type: 'success',
        message: `${result.profiles.length} KTP Karakter berhasil diimpor.`,
      });
    } catch {
      setCharFeedback({
        type: 'error',
        message: 'Tidak dapat membaca file JSON.',
      });
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard fallback
    }
  };

  const handleEnrichViaAi = async () => {
    const cleanBrief = (sceneBrief || sceneTitle || projectTitle || '').trim();
    if (!cleanBrief) {
      setEnrichError('Isi brief adegan atau pilih segmen script terlebih dahulu.');
      return;
    }

    setIsEnriching(true);
    setEnrichError(null);
    setRefineNotice(null);

    try {
      const exprMeta =
        EXPRESSION_PRESETS.find((e) => e.id === expressionId) || EXPRESSION_PRESETS[0];
      const camMeta =
        SCENE_CAMERA_OPTIONS.find((c) => c.id === cameraOptionId) ||
        SCENE_CAMERA_OPTIONS[0];
      const fullExpression = [exprMeta.directiveEn, customExpression.trim()]
        .filter(Boolean)
        .join(', ');

      const shouldUseChar =
        useCharacterAnchor && sceneMode !== 'documentary_broll' && Boolean(activeCharacter);

      const res = await requestEnrichedBrollPrompts({
        topic: cleanBrief,
        headline: sceneTitle || projectTitle,
        customVisualNote: settingNote.trim(),
        mood: sceneMode === 'documentary_broll' ? 'documentary_editorial' : 'minimal_studio',
        cameraMotion: camMeta.directiveEn,
        aspectRatio,
        durationSec,
        displayMode: 'cutaway',
        brandName: selectedBrand,
        sceneMode,
        characterName: shouldUseChar ? activeCharacter?.name : '',
        characterAnchor: shouldUseChar ? activeCharacter?.promptAnchorEn : '',
        expression: fullExpression,
        productOrProp: productOrProp.trim(),
        outfitOverride: outfitOverride.trim(),
        negativeConstraints: shouldUseChar ? activeCharacter?.negativeConstraints : '',
      });

      setPrevFlowPrompt(displayedFlowPrompt);
      setPrevImagePrompt(displayedImagePrompt);
      setCustomFlowPrompt(res.flowVeoPrompt);
      setCustomImagePrompt(res.geminiImagePrompt);
      setVisualDirectionId(res.visualDirectionId || '');
    } catch (err: any) {
      setEnrichError(
        err?.message || 'Gagal memperkaya prompt via AI. Prompt instan lokal tetap siap disalin.'
      );
    } finally {
      setIsEnriching(false);
    }
  };

  const handleRefinePrompt = async (
    targetTool: 'flow_veo' | 'gemini_image',
    overrideInstruction?: string
  ) => {
    const instruction = (overrideInstruction ?? refineInstruction).trim();
    if (!instruction) {
      setRefineNotice({
        type: 'error',
        text: 'Pilih saran cepat atau ketik arahan perbaikan prompt terlebih dahulu.',
      });
      return;
    }

    const currentPrompt =
      targetTool === 'flow_veo' ? displayedFlowPrompt : displayedImagePrompt;
    const shouldUseChar =
      useCharacterAnchor && sceneMode !== 'documentary_broll' && Boolean(activeCharacter);

    setIsRefining(true);
    setRefineNotice(null);

    try {
      const res = await requestRefineVisualPrompt({
        currentPrompt,
        targetTool,
        instruction,
        characterAnchor: shouldUseChar ? activeCharacter?.promptAnchorEn : '',
        negativeConstraints: shouldUseChar ? activeCharacter?.negativeConstraints : '',
        aspectRatio,
        durationSec,
      });

      if (targetTool === 'flow_veo') {
        setPrevFlowPrompt(currentPrompt);
        setCustomFlowPrompt(res.refinedPrompt);
      } else {
        setPrevImagePrompt(currentPrompt);
        setCustomImagePrompt(res.refinedPrompt);
      }

      setRefineInstruction('');
      setRefineNotice({
        type: 'success',
        text: res.changeSummaryId || 'Prompt berhasil diperbaiki.',
      });
    } catch (err: any) {
      setRefineNotice({
        type: 'error',
        text: err?.message || 'Gagal memperbaiki prompt via AI.',
      });
    } finally {
      setIsRefining(false);
    }
  };

  const knownBrands = Array.from(
    new Set([
      ...MARKETEAM_BRAND_PRESETS,
      ...(selectedBrand &&
      !MARKETEAM_BRAND_PRESETS.some(
        (b) => b.toLowerCase() === selectedBrand.toLowerCase()
      )
        ? [selectedBrand]
        : []),
    ])
  );

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0e1015] border border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-100">
        {/* Top Modal Header */}
        <div className="px-4 py-3 border-b border-zinc-800/90 bg-[#12151c] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Karakter & Prompt Adegan
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                KTP Visual Karakter lintas brand + Prompt Foto & Google Flow (Veo) siap tempel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Brand Sync Selector (Synced with MARKETEAM QC & Bridge) */}
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#0b0d11] border border-zinc-800">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Brand
              </span>
              <select
                value={selectedBrand}
                onChange={(e) => handleSelectBrand(e.target.value)}
                aria-label="Pilih Brand Aktif"
                className="bg-transparent text-xs font-semibold text-cyan-300 focus:outline-none cursor-pointer"
              >
                {knownBrands.map((b) => (
                  <option key={b} value={b} className="bg-[#12151c] text-zinc-100">
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Tutup studio karakter"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="px-4 py-2 border-b border-zinc-800/80 bg-[#101319] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('scene')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'scene'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent hover:bg-zinc-800/60'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Scene & Video Prompt</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('character')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'character'
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent hover:bg-zinc-800/60'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>KTP Karakter ({profiles.length})</span>
            </button>
          </div>

          <div className="text-[11px] text-zinc-400 flex items-center gap-2">
            <span>
              Rasio Proyek: <strong className="text-zinc-200">{aspectRatio}</strong>
            </span>
            {activeCharacter && (
              <span className="hidden sm:inline text-zinc-500">
                • Host Aktif: <strong className="text-cyan-300">{activeCharacter.name}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === 'scene' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* LEFT COLUMN: Scene Brief, Character Anchor & Camera/Expression */}
              <div className="lg:col-span-5 space-y-3.5">
                {/* Active Character Anchor Selector */}
                <div className="p-3 rounded-xl bg-[#131720] border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useCharacterAnchor}
                        onChange={(e) => {
                          setUseCharacterAnchor(e.target.checked);
                          setCustomFlowPrompt(null);
                          setCustomImagePrompt(null);
                        }}
                        className="accent-cyan-400 rounded cursor-pointer"
                      />
                      <span>Suntikkan KTP Karakter</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveTab('character')}
                      className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      Kelola KTP →
                    </button>
                  </div>

                  {useCharacterAnchor && sceneMode !== 'documentary_broll' ? (
                    <div className="space-y-1.5">
                      <select
                        value={activeCharacter?.id || ''}
                        onChange={(e) => {
                          const picked = profiles.find((p) => p.id === e.target.value);
                          if (picked) handleSetActiveCharacter(picked);
                        }}
                        aria-label="Pilih Karakter Host"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#0c0e13] border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-cyan-500"
                      >
                        {profiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.brandName}] {p.name}
                          </option>
                        ))}
                      </select>
                      {activeCharacter && (
                        <>
                          <p className="text-[10px] text-zinc-400 leading-relaxed line-clamp-2">
                            <span className="text-zinc-500">Anchor:</span>{' '}
                            {activeCharacter.promptAnchorEn}
                          </p>
                          {(activeCharPhotos.front ||
                            activeCharPhotos.left ||
                            activeCharPhotos.right) && (
                            <div className="pt-1 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {REFERENCE_PHOTO_SLOTS.map((slot) =>
                                  activeCharPhotos[slot.angle] ? (
                                    <img
                                      key={slot.angle}
                                      src={activeCharPhotos[slot.angle]}
                                      alt={slot.label}
                                      title={slot.label}
                                      className="w-7 h-7 rounded-md object-cover border border-zinc-700"
                                    />
                                  ) : null
                                )}
                                <span className="text-[10px] text-emerald-300 font-medium">
                                  DNA Foto Aktif
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={isDownloadingSheet}
                                onClick={() =>
                                  handleDownloadReferenceSheet(
                                    activeCharPhotos,
                                    activeCharacter.name,
                                    activeCharacter.brandName
                                  )
                                }
                                className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer shrink-0"
                                title="Unduh gabungan foto referensi untuk Google Flow / Gemini"
                              >
                                <ImageDown className="w-3 h-3" />
                                <span>Sheet</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500">
                      {sceneMode === 'documentary_broll'
                        ? 'Mode B-Roll Dokumenter fokus pada visual adegan/objek tanpa host utama.'
                        : 'KTP Karakter dimatikan. Prompt dibuat umum tanpa kunci identitas host.'}
                    </p>
                  )}
                </div>

                {/* Quick Pick from Active Project / MARKETEAM Script */}
                {projectSegments.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1">
                        <FileText className="w-3 h-3 text-cyan-400" />
                        <span>Ambil Cepat dari Script / Caption Proyek</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                      {projectSegments.map((seg) => (
                        <button
                          key={seg.id}
                          type="button"
                          onClick={() => {
                            setSceneTitle(seg.label);
                            setSceneBrief(seg.text);
                            setCustomFlowPrompt(null);
                            setCustomImagePrompt(null);
                            setVisualDirectionId('');
                          }}
                          className="px-2 py-1 rounded-md bg-[#161a23] hover:bg-cyan-500/15 border border-zinc-800 hover:border-cyan-500/40 text-[10px] text-zinc-300 hover:text-cyan-200 transition-colors cursor-pointer text-left max-w-[180px] truncate"
                          title={seg.text}
                        >
                          <span className="text-cyan-400 font-bold mr-1">{seg.phase}</span>
                          {seg.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Scene Preset Mode */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-300">
                    Mode Adegan
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SCENE_PRESET_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSceneMode(m.id);
                          setCustomFlowPrompt(null);
                          setCustomImagePrompt(null);
                        }}
                        className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          sceneMode === m.id
                            ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                            : 'bg-[#131720] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">
                          {m.label}
                        </div>
                        <div className="text-[10px] text-zinc-500 mt-0.5 line-clamp-1">
                          {m.shortDesc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scene Brief */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-300">
                    Konteks Adegan / Kalimat Naskah
                  </label>
                  <textarea
                    rows={3}
                    value={sceneBrief}
                    onChange={(e) => {
                      setSceneBrief(e.target.value);
                      setCustomFlowPrompt(null);
                      setCustomImagePrompt(null);
                    }}
                    placeholder="Contoh: Host menjelaskan 3 kesalahan umum saat negosiasi gaji sambil duduk di meja kerja..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 focus:border-cyan-500 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none resize-none"
                  />
                </div>

                {/* Expression & Camera Movement */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Ekspresi & Gestur
                    </label>
                    <select
                      value={expressionId}
                      onChange={(e) => {
                        setExpressionId(e.target.value);
                        setCustomFlowPrompt(null);
                        setCustomImagePrompt(null);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-cyan-500"
                    >
                      {EXPRESSION_PRESETS.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Gerakan Kamera
                    </label>
                    <select
                      value={cameraOptionId}
                      onChange={(e) => {
                        setCameraOptionId(e.target.value);
                        setCustomFlowPrompt(null);
                        setCustomImagePrompt(null);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-cyan-500"
                    >
                      {SCENE_CAMERA_OPTIONS.map((cam) => (
                        <option key={cam.id} value={cam.id}>
                          {cam.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Product / Outfit / Setting */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Produk / Properti {sceneMode === 'ugc_holding_product' ? '(Disarankan)' : '(Opsional)'}
                    </label>
                    <input
                      type="text"
                      value={productOrProp}
                      onChange={(e) => {
                        setProductOrProp(e.target.value);
                        setCustomFlowPrompt(null);
                        setCustomImagePrompt(null);
                      }}
                      placeholder="Mis. botol serum kaca matte, buku catatan"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Ganti Outfit Khusus Adegan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={outfitOverride}
                      onChange={(e) => {
                        setOutfitOverride(e.target.value);
                        setCustomFlowPrompt(null);
                        setCustomImagePrompt(null);
                      }}
                      placeholder="Kosongkan untuk pakai outfit KTP"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Catatan Latar / Ekspresi Tambahan
                    </label>
                    <input
                      type="text"
                      value={settingNote}
                      onChange={(e) => {
                        setSettingNote(e.target.value);
                        setCustomFlowPrompt(null);
                        setCustomImagePrompt(null);
                      }}
                      placeholder="Mis. kafe pagi hari, cahaya matahari samping"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Durasi Video
                    </label>
                    <select
                      value={durationSec}
                      onChange={(e) => {
                        setDurationSec(Number(e.target.value));
                        setCustomFlowPrompt(null);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-cyan-500"
                    >
                      {[3, 4, 5, 6, 8].map((sec) => (
                        <option key={sec} value={sec}>
                          {sec} detik
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Extra expression note input when needed */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-400">
                    Detail Gestur Tambahan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={customExpression}
                    onChange={(e) => {
                      setCustomExpression(e.target.value);
                      setCustomFlowPrompt(null);
                      setCustomImagePrompt(null);
                    }}
                    placeholder="Mis. mengangguk pelan, menunjuk 3 jari saat menghitung"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleEnrichViaAi}
                  disabled={isEnriching}
                  className="w-full py-2.5 px-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-black font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {isEnriching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>AI Sedang Menyusun Prompt Sinematik...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Perkaya Prompt Foto & Google Flow via AI</span>
                    </>
                  )}
                </button>

                {enrichError && (
                  <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/40 text-[11px] text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                    <span>{enrichError}</span>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: Generated Prompts + "Perbaiki Prompt" Refiner */}
              <div className="lg:col-span-7 space-y-3.5">
                {/* Visual Direction Tip */}
                <div className="p-2.5 rounded-xl bg-cyan-950/25 border border-cyan-500/25 text-[11px] text-cyan-200/90 leading-relaxed">
                  <strong className="text-cyan-300">Alur Produksi:</strong> {displayedDirection}
                </div>

                {/* Card 1: Google Flow (Veo) Video Prompt */}
                <div className="p-3 rounded-xl bg-[#131720] border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Film className="w-4 h-4 text-cyan-400" />
                      <span className="text-xs font-bold text-zinc-100">
                        Prompt Video — Google Flow (Veo)
                      </span>
                      {customFlowPrompt !== null && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[9px] font-semibold text-cyan-300">
                          AI / Diedit
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {prevFlowPrompt && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomFlowPrompt(prevFlowPrompt);
                            setPrevFlowPrompt(null);
                          }}
                          className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 flex items-center gap-1 cursor-pointer"
                          title="Kembalikan versi prompt sebelumnya"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Undo</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRefineTarget(refineTarget === 'flow_veo' ? null : 'flow_veo');
                          setRefineNotice(null);
                        }}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                          refineTarget === 'flow_veo'
                            ? 'bg-amber-400 text-black'
                            : 'bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200'
                        }`}
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>Perbaiki Prompt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyText(displayedFlowPrompt, 'flow')}
                        className="px-2.5 py-1 rounded-md bg-cyan-400 hover:bg-cyan-300 text-black font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'flow' ? (
                          <>
                            <Check className="w-3 h-3" />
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
                  </div>

                  <textarea
                    rows={5}
                    value={displayedFlowPrompt}
                    onChange={(e) => setCustomFlowPrompt(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 focus:border-cyan-500 text-xs text-zinc-200 font-mono leading-relaxed focus:outline-none resize-y"
                  />

                  {/* Inline Refiner for Video Prompt */}
                  {refineTarget === 'flow_veo' && (
                    <div className="p-2.5 rounded-lg bg-[#0c1018] border border-amber-500/35 space-y-2">
                      <div className="text-[11px] font-semibold text-amber-200 flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>Perbaiki Prompt Google Flow (KTP Karakter tetap dijaga)</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {QUICK_REFINEMENT_CHIPS.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            disabled={isRefining}
                            onClick={() => handleRefinePrompt('flow_veo', chip)}
                            className="px-2 py-1 rounded bg-zinc-800/90 hover:bg-amber-500/20 border border-zinc-700 hover:border-amber-500/40 text-[10px] text-zinc-300 hover:text-amber-100 cursor-pointer disabled:opacity-50"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={refineInstruction}
                          onChange={(e) => setRefineInstruction(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRefinePrompt('flow_veo');
                          }}
                          placeholder="Tulis arahan revisi, mis. buat host tersenyum sambil mengangkat produk..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#080a0f] border border-zinc-700 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="button"
                          disabled={isRefining}
                          onClick={() => handleRefinePrompt('flow_veo')}
                          className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          {isRefining ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>Terapkan</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card 2: Gemini / ImageFX Photo Prompt */}
                <div className="p-3 rounded-xl bg-[#131720] border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-bold text-zinc-100">
                        Prompt Foto Natural — Gemini / ImageFX
                      </span>
                      {customImagePrompt !== null && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-semibold text-emerald-300">
                          AI / Diedit
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {prevImagePrompt && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomImagePrompt(prevImagePrompt);
                            setPrevImagePrompt(null);
                          }}
                          className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 flex items-center gap-1 cursor-pointer"
                          title="Kembalikan versi prompt sebelumnya"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Undo</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRefineTarget(
                            refineTarget === 'gemini_image' ? null : 'gemini_image'
                          );
                          setRefineNotice(null);
                        }}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                          refineTarget === 'gemini_image'
                            ? 'bg-amber-400 text-black'
                            : 'bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200'
                        }`}
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>Perbaiki Prompt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyText(displayedImagePrompt, 'image')}
                        className="px-2.5 py-1 rounded-md bg-emerald-400 hover:bg-emerald-300 text-black font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'image' ? (
                          <>
                            <Check className="w-3 h-3" />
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
                  </div>

                  <textarea
                    rows={4}
                    value={displayedImagePrompt}
                    onChange={(e) => setCustomImagePrompt(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 focus:border-emerald-500 text-xs text-zinc-200 font-mono leading-relaxed focus:outline-none resize-y"
                  />

                  {/* Inline Refiner for Photo Prompt */}
                  {refineTarget === 'gemini_image' && (
                    <div className="p-2.5 rounded-lg bg-[#0c1018] border border-amber-500/35 space-y-2">
                      <div className="text-[11px] font-semibold text-amber-200 flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>Perbaiki Prompt Foto (KTP Karakter tetap dijaga)</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {QUICK_REFINEMENT_CHIPS.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            disabled={isRefining}
                            onClick={() => handleRefinePrompt('gemini_image', chip)}
                            className="px-2 py-1 rounded bg-zinc-800/90 hover:bg-amber-500/20 border border-zinc-700 hover:border-amber-500/40 text-[10px] text-zinc-300 hover:text-amber-100 cursor-pointer disabled:opacity-50"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={refineInstruction}
                          onChange={(e) => setRefineInstruction(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRefinePrompt('gemini_image');
                          }}
                          placeholder="Tulis arahan revisi, mis. ganti gaya foto jadi candid di meja kayu..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#080a0f] border border-zinc-700 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="button"
                          disabled={isRefining}
                          onClick={() => handleRefinePrompt('gemini_image')}
                          className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          {isRefining ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>Terapkan</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Refinement Feedback Banner */}
                {refineNotice && (
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                      refineNotice.type === 'success'
                        ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    {refineNotice.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                    )}
                    <span>{refineNotice.text}</span>
                  </div>
                )}

                {(customFlowPrompt !== null || customImagePrompt !== null) && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomFlowPrompt(null);
                        setCustomImagePrompt(null);
                        setVisualDirectionId('');
                        setRefineNotice(null);
                      }}
                      className="text-[11px] text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Reset ke Prompt Lokal Otomatis</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* TAB 2: KTP KARAKTER (CHARACTER STUDIO) */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left List of Saved Characters */}
              <div className="lg:col-span-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleStartNewCharacter}
                    className="flex-1 py-2 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Karakter Baru</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="p-2 rounded-lg bg-[#161a23] hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
                    title="Ekspor semua KTP Karakter ke JSON"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => importFileRef.current?.click()}
                    className="p-2 rounded-lg bg-[#161a23] hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
                    title="Impor KTP Karakter dari JSON"
                  >
                    <Upload className="w-3.5 h-3.5" />
                  </button>
                  <input
                    ref={importFileRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={handleImportJsonFile}
                  />
                </div>

                {/* Filter Toggle */}
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400 font-medium">
                    Daftar KTP ({filteredProfiles.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setBrandFilterAll((v) => !v)}
                    className="text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer"
                  >
                    {brandFilterAll ? `Filter: ${selectedBrand}` : 'Tampilkan Semua Brand'}
                  </button>
                </div>

                <div className="space-y-1.5 max-h-[54vh] overflow-y-auto pr-1">
                  {filteredProfiles.map((char) => {
                    const isSelected = editingId === char.id;
                    const isActiveForSelectedBrand = activeCharacter?.id === char.id;
                    return (
                      <div
                        key={char.id}
                        onClick={() => populateCharacterForm(char)}
                        className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-400/60'
                            : 'bg-[#131720] border-zinc-800 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-zinc-100 truncate">
                              {char.name}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                              {char.brandName} {char.role ? `• ${char.role}` : ''}
                            </div>
                          </div>
                          {isActiveForSelectedBrand && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-[9px] font-bold text-cyan-300 shrink-0">
                              Aktif
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          {!isActiveForSelectedBrand ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetActiveCharacter(char);
                              }}
                              className="text-[10px] font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                            >
                              Jadikan Host {selectedBrand}
                            </button>
                          ) : (
                            <span className="text-[10px] text-zinc-500">
                              Dipakai di Scene Builder
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCharacter(char.id);
                            }}
                            className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                            title="Hapus karakter"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Character KTP Form */}
              <div className="lg:col-span-8 p-3.5 rounded-xl bg-[#131720] border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-amber-400" />
                    <h3 className="text-xs font-bold text-zinc-100">
                      {editingId ? 'Edit KTP Visual Karakter' : 'Buat KTP Visual Karakter Baru'}
                    </h3>
                  </div>
                  {editingId && (
                    <button
                      type="button"
                      onClick={handleDuplicateCharacter}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"
                    >
                      <CopyPlus className="w-3 h-3" />
                      <span>Duplikasi</span>
                    </button>
                  )}
                </div>

                {charFeedback && (
                  <div
                    className={`p-2 rounded-lg border text-[11px] flex items-center gap-2 ${
                      charFeedback.type === 'success'
                        ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    {charFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    )}
                    <span>{charFeedback.message}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Nama Karakter / Host *
                    </label>
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="Mis. Raka (Host Karier)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Brand Terkait
                    </label>
                    <select
                      value={formBrand}
                      onChange={(e) => setFormBrand(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    >
                      {MARKETEAM_BRAND_PRESETS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                      <option value="Custom">Custom Brand...</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Peran / Persona
                    </label>
                    <input
                      type="text"
                      value={formRole}
                      onChange={(e) => setFormRole(e.target.value)}
                      placeholder="Mis. Reviewer Produk / Mentor"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {formBrand === 'Custom' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Nama Brand Custom
                    </label>
                    <input
                      type="text"
                      value={formCustomBrand}
                      onChange={(e) => setFormCustomBrand(e.target.value)}
                      placeholder="Masukkan nama brand custom..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}

                {/* 3-Angle Reference Photo DNA Panel (Front / Left / Right) */}
                <div className="p-3 rounded-xl bg-[#0c1018] border border-cyan-500/25 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="text-[11px] font-bold text-cyan-100">
                        Foto Referensi DNA Karakter (Opsional, Maks. 3 Sudut)
                      </span>
                    </div>
                    <span className="text-[10px] text-zinc-400">
                      {getUploadedAngles(formPhotos).length}/3 sudut terunggah
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {REFERENCE_PHOTO_SLOTS.map((slot) => {
                      const previewUrl = formPhotos[slot.angle];
                      const isUploadingThis = uploadingAngle === slot.angle;
                      return (
                        <div
                          key={slot.angle}
                          className="relative rounded-lg border border-zinc-800 bg-[#121621] overflow-hidden flex flex-col"
                        >
                          <input
                            ref={(el) => {
                              photoInputRefs.current[slot.angle] = el;
                            }}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => handleUploadReferencePhoto(slot.angle, e)}
                          />

                          {previewUrl ? (
                            <div className="relative aspect-[3/4] w-full bg-black/40 group">
                              <img
                                src={previewUrl}
                                alt={slot.label}
                                className="w-full h-full object-cover object-top"
                              />
                              <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between gap-1">
                                <button
                                  type="button"
                                  onClick={() => photoInputRefs.current[slot.angle]?.click()}
                                  className="px-1.5 py-0.5 rounded bg-zinc-900/90 hover:bg-cyan-400 text-zinc-200 hover:text-black text-[9px] font-semibold cursor-pointer"
                                >
                                  Ganti
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveReferencePhoto(slot.angle)}
                                  className="p-1 rounded bg-zinc-900/90 hover:bg-rose-500 text-zinc-300 hover:text-white cursor-pointer"
                                  title={`Hapus foto ${slot.label}`}
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isUploadingThis}
                              onClick={() => photoInputRefs.current[slot.angle]?.click()}
                              className="aspect-[3/4] w-full p-2 border border-dashed border-zinc-700/80 hover:border-cyan-400/70 hover:bg-cyan-500/5 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                            >
                              {isUploadingThis ? (
                                <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                              ) : (
                                <Upload className="w-4 h-4 text-zinc-500" />
                              )}
                              <span className="text-[10px] font-semibold text-zinc-300 leading-tight">
                                {slot.label}
                              </span>
                              <span className="text-[9px] text-zinc-500 leading-tight">
                                {slot.hint}
                              </span>
                            </button>
                          )}

                          <div className="px-1.5 py-1 bg-[#0d1018] border-t border-zinc-800/80 text-center">
                            <span className="text-[10px] font-semibold text-zinc-300 block truncate">
                              {slot.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Analyze DNA & Download Reference Sheet Actions */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={isAnalyzingPhotos || getUploadedAngles(formPhotos).length === 0}
                      onClick={handleAnalyzePhotosToDna}
                      className="flex-1 py-2 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isAnalyzingPhotos ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Menganalisis Foto Jadi DNA...</span>
                        </>
                      ) : (
                        <>
                          <ScanFace className="w-3.5 h-3.5" />
                          <span>
                            {getUploadedAngles(formPhotos).length > 0
                              ? `Analisis ${getUploadedAngles(formPhotos).length} Foto Jadi DNA Karakter`
                              : 'Analisis Foto Jadi DNA Karakter'}
                          </span>
                        </>
                      )}
                    </button>

                    {getUploadedAngles(formPhotos).length > 0 && (
                      <button
                        type="button"
                        disabled={isDownloadingSheet}
                        onClick={() =>
                          handleDownloadReferenceSheet(
                            formPhotos,
                            formName.trim() || 'Karakter',
                            formBrand === 'Custom'
                              ? formCustomBrand.trim() || selectedBrand
                              : formBrand
                          )
                        }
                        className="py-2 px-2.5 rounded-lg bg-[#161b26] hover:bg-zinc-800 border border-zinc-700 text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                        title="Gabungkan foto referensi menjadi 1 lembar Character Reference Sheet untuk Google Flow / Gemini"
                      >
                        <ImageDown className="w-3.5 h-3.5 text-amber-300" />
                        <span>Unduh Sheet</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Ciri Fisik Utama (Usia, Wajah, Kulit, Postur)
                    </label>
                    <textarea
                      rows={2}
                      value={formPhysical}
                      onChange={(e) => setFormPhysical(e.target.value)}
                      placeholder="Indonesian woman in late 20s, warm tan skin, expressive friendly eyes..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-400 resize-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Gaya Rambut / Hijab
                    </label>
                    <textarea
                      rows={2}
                      value={formHair}
                      onChange={(e) => setFormHair(e.target.value)}
                      placeholder="Neat dusty-taupe pashmina hijab / short modern textured black hair..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-400 resize-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Outfit Standar
                    </label>
                    <input
                      type="text"
                      value={formOutfit}
                      onChange={(e) => setFormOutfit(e.target.value)}
                      placeholder="Smart-casual olive overshirt over white tee..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Tone Visual & Pencahayaan
                    </label>
                    <input
                      type="text"
                      value={formVisualTone}
                      onChange={(e) => setFormVisualTone(e.target.value)}
                      placeholder="Natural window daylight, candid smartphone realism..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Prompt Anchor EN */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-amber-200">
                      Prompt Anchor (EN) — Kunci Konsistensi Wajah & Gaya
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoCompileAnchor}
                      className="text-[10px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Susun Otomatis dari KTP</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={formAnchorEn}
                    onChange={(e) => setFormAnchorEn(e.target.value)}
                    placeholder="Klik 'Susun Otomatis dari KTP' atau ketik deskripsi jangkar Bahasa Inggris..."
                    className="w-full px-2.5 py-2 rounded-lg bg-[#0b0d12] border border-amber-500/30 text-xs text-zinc-100 font-mono leading-relaxed focus:outline-none focus:border-amber-400 resize-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-400">
                    Batasan Negatif (Negative Constraints)
                  </label>
                  <input
                    type="text"
                    value={formNegatives}
                    onChange={(e) => setFormNegatives(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-zinc-300 font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveTab('scene')}
                    className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer"
                  >
                    Buka Scene Builder →
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCharacter}
                    className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan & Aktifkan Karakter</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
