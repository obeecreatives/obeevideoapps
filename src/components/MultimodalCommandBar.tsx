import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Image as ImageIcon,
  Sparkles,
  X,
  Loader2,
  Wand2,
} from 'lucide-react';
import { VOICE_COMMAND_SUGGESTIONS, REFERENCE_IMAGE_PRESETS } from '../constants/presets';

interface MultimodalCommandBarProps {
  onExecuteCommand: (command: string, imageRef?: string) => Promise<void>;
  isProcessing: boolean;
  statusMessage?: string;
  compact?: boolean;
}

export const MultimodalCommandBar: React.FC<MultimodalCommandBarProps> = ({
  onExecuteCommand,
  isProcessing,
  statusMessage,
  compact = false,
}) => {
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [speechWarning, setSpeechWarning] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'id-ID';

      recognition.onstart = () => {
        setIsListening(true);
        setInterimTranscript('Mendengarkan suara...');
      };

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInterimTranscript(transcript);

        if (event.results[0].isFinal) {
          setInputText(transcript);
          setTimeout(() => {
            handleVoiceSubmit(transcript);
          }, 400);
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        setIsListening(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      setSpeechWarning('Browser belum mendukung input suara. Silakan ketik instruksi.');
      setTimeout(() => setSpeechWarning(null), 5000);
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
      } catch (err) {
        console.error('Speech recognition start failed:', err);
      }
    }
  };

  const handleVoiceSubmit = async (transcript: string) => {
    if (!transcript.trim()) return;
    setIsListening(false);
    await onExecuteCommand(transcript, selectedImage || undefined);
    setInputText('');
    setInterimTranscript('');
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() && !selectedImage) return;

    const cmd = inputText.trim() || 'Terapkan gaya dan warna dari referensi gambar';
    await onExecuteCommand(cmd, selectedImage || undefined);
    setInputText('');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result as string);
      setShowImagePicker(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSelectPresetImage = (url: string) => {
    setSelectedImage(url);
    setShowImagePicker(false);
  };

  return (
    <div
      className={
        compact
          ? 'w-full flex flex-col gap-2.5'
          : 'w-full bg-[#14161b] border border-zinc-800 rounded-lg p-3 flex flex-col gap-2.5'
      }
    >
      {speechWarning && (
        <div className="flex items-center justify-between px-2.5 py-1.5 bg-amber-500/10 border border-amber-500/30 rounded-md text-amber-300 text-[11px]">
          <span>{speechWarning}</span>
          <button
            type="button"
            onClick={() => setSpeechWarning(null)}
            className="text-amber-400 hover:text-amber-200 ml-2 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {(selectedImage || interimTranscript) && (
        <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#0f1115] rounded-md border border-zinc-800 text-xs">
          {interimTranscript && (
            <div className="flex items-center gap-2 text-cyan-400 font-mono text-[11px]">
              <span>{interimTranscript}</span>
            </div>
          )}

          {selectedImage && (
            <div className="flex items-center gap-2 text-zinc-300">
              <img
                src={selectedImage}
                alt="Referensi"
                className="w-6 h-6 rounded object-cover border border-cyan-500/40"
              />
              <span className="text-cyan-400 text-[11px]">Referensi aktif</span>
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="p-0.5 hover:text-rose-400 text-zinc-500 cursor-pointer"
                title="Hapus referensi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Command Input Form */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="relative">
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            rows={compact ? 2 : 1}
            placeholder={
              isListening
                ? 'Mendengarkan suara...'
                : 'Instruksi AI... cth: "Warna sinematik, pasang caption"'
            }
            disabled={isProcessing}
            className="w-full bg-[#0f1115] border border-zinc-800 focus:border-cyan-400 text-zinc-100 placeholder-zinc-500 px-2.5 py-2 rounded-md text-xs outline-none resize-none leading-relaxed"
          />
        </div>

        {/* Action Row: Voice + Image Ref + Submit */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleListening}
            disabled={isProcessing}
            className={`px-2.5 py-1.5 rounded-md flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
              isListening
                ? 'bg-rose-500 text-white'
                : 'bg-[#1c1f26] hover:bg-[#252932] text-zinc-200 border border-zinc-800'
            }`}
            title={isListening ? 'Hentikan suara' : 'Perintah Suara'}
          >
            <Mic className={`w-3.5 h-3.5 ${isListening ? 'text-white' : 'text-cyan-400'}`} />
            <span>{isListening ? 'Stop' : 'Suara'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowImagePicker(!showImagePicker)}
              disabled={isProcessing}
              className={`p-1.5 rounded-md flex items-center justify-center transition-colors cursor-pointer border ${
                selectedImage
                  ? 'bg-cyan-500/20 text-cyan-400 border-cyan-500/50'
                  : 'bg-[#1c1f26] hover:bg-[#252932] text-zinc-300 border-zinc-800'
              }`}
              title="Referensi Warna / Moodboard"
            >
              <ImageIcon className="w-4 h-4" />
            </button>

            {showImagePicker && (
              <div className="absolute right-0 top-full mt-1.5 w-64 bg-[#181b22] border border-zinc-700 rounded-lg p-2.5 shadow-2xl z-50">
                <div className="flex items-center justify-between pb-2 border-b border-zinc-800 text-xs font-semibold text-zinc-200">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    Moodboard Referensi
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowImagePicker(false)}
                    className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 my-2 max-h-40 overflow-y-auto">
                  {REFERENCE_IMAGE_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => handleSelectPresetImage(p.url)}
                      className="rounded-md overflow-hidden border border-zinc-800 hover:border-cyan-400 text-left cursor-pointer"
                    >
                      <img
                        src={p.url}
                        alt={p.name}
                        className="w-full h-12 object-cover"
                      />
                      <div className="p-1 bg-zinc-950 text-[10px] font-medium text-zinc-200 truncate">
                        {p.name}
                      </div>
                    </button>
                  ))}
                </div>

                <label className="text-[11px] text-cyan-400 hover:text-cyan-300 cursor-pointer font-medium block pt-1.5 border-t border-zinc-800">
                  + Unggah Gambar Sendiri
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isProcessing || (!inputText.trim() && !selectedImage)}
            className={`flex-1 py-1.5 px-3 rounded-md flex items-center justify-center gap-1.5 font-semibold text-xs transition-colors cursor-pointer ${
              isProcessing
                ? 'bg-cyan-900/50 text-cyan-300 cursor-wait'
                : !inputText.trim() && !selectedImage
                ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                : 'bg-cyan-400 hover:bg-cyan-300 text-black'
            }`}
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                <span>AI Edit</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Quick One-Click AI Actions */}
      <div className="space-y-1.5">
        <div className="text-[11px] text-zinc-400 font-medium">Aksi Cepat AI</div>
        <div className="grid grid-cols-2 gap-1.5">
          {VOICE_COMMAND_SUGGESTIONS.slice(0, 6).map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={isProcessing}
              onClick={() => onExecuteCommand(item.command, selectedImage || undefined)}
              className="px-2 py-1.5 rounded-md bg-[#1a1d24] hover:bg-[#232732] border border-zinc-800 text-zinc-300 hover:text-cyan-300 text-[11px] text-left truncate transition-colors cursor-pointer"
              title={item.command}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div className="text-[11px] text-cyan-300 px-2.5 py-1.5 bg-cyan-950/35 rounded-md border border-cyan-800/40">
          {statusMessage}
        </div>
      )}
    </div>
  );
};
