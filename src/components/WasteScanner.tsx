import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Recycle,
  Lightbulb,
  Sprout,
  VideoOff,
  Loader2,
} from 'lucide-react';
import { auth } from '../services/firebase';
import { analyzeWasteImage } from '../services/scannerApi';
import {
  confirmDisposalAndAwardBonus,
  saveScanAndAwardPoints,
} from '../services/firestoreService';
import {
  WASTE_CATEGORIES,
  type ScanSourceType,
  type WasteClassificationPayload,
  type WasteScanRecord,
} from '../types/waste';

interface WasteScannerProps {
  userId: string;
}

const SAMPLE_ITEMS: {
  id: string;
  label: string;
  imageUrl: string;
}[] = [
  {
    id: 'sample_bottle',
    label: 'Sample: Crushed PET Bottle',
    imageUrl: '/src/assets/images/sample_plastic_bottle_1796017884618.jpg',
  },
  {
    id: 'sample_ewaste',
    label: 'Sample: Circuit Board & Cable',
    imageUrl: '/src/assets/images/sample_ewaste_circuit_1796017885348.jpg',
  },
];

function fileToBase64(file: Blob): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (!match) {
        reject(new Error('Invalid image format. Please choose a JPEG, PNG, or WebP photo.'));
        return;
      }
      resolve({ base64: match[2], mimeType: match[1], previewUrl: dataUrl });
    };
    reader.readAsDataURL(file);
  });
}

export const WasteScanner: React.FC<WasteScannerProps> = ({ userId }) => {
  const [inputMode, setInputMode] = useState<'upload' | 'camera'>('upload');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pendingBase64, setPendingBase64] = useState<string | null>(null);
  const [pendingMime, setPendingMime] = useState<string>('image/jpeg');
  const [sourceType, setSourceType] = useState<ScanSourceType>('upload');
  const [isDragging, setIsDragging] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WasteClassificationPayload | null>(null);
  const [savedScan, setSavedScan] = useState<
    (Pick<
      WasteScanRecord,
      'id' | 'materialCategory' | 'recyclability' | 'confidenceScore' | 'disposalConfirmed' | 'pointsAwarded'
    > & {
      scanPoints: number;
      disposalBonusPoints: number;
      co2SavedKg: number;
    }) | null
  >(null);
  const [isConfirmingDisposal, setIsConfirmingDisposal] = useState(false);
  const [disposalFeedback, setDisposalFeedback] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Please upload a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError(
        'Could not access your camera. Please grant camera permission or switch to Upload Photo.'
      );
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera feed is still initializing. Please wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    stopCamera();
    setPreviewUrl(dataUrl);
    setPendingBase64(base64);
    setPendingMime('image/jpeg');
    setSourceType('camera');
    setResult(null);
    setSavedScan(null);
    setDisposalFeedback(null);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setSavedScan(null);
    setDisposalFeedback(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Image must be 8 MB or smaller.');
      return;
    }

    try {
      const { base64, mimeType, previewUrl: url } = await fileToBase64(file);
      setPreviewUrl(url);
      setPendingBase64(base64);
      setPendingMime(mimeType);
      setSourceType('upload');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read image.');
    }
  };

  const handleLoadSample = async (sampleUrl: string) => {
    setError(null);
    setResult(null);
    setSavedScan(null);
    setDisposalFeedback(null);
    stopCamera();
    setInputMode('upload');
    try {
      const resp = await fetch(sampleUrl);
      if (!resp.ok) throw new Error('Unable to load sample image.');
      const blob = await resp.blob();
      const { base64, mimeType, previewUrl: url } = await fileToBase64(blob);
      setPreviewUrl(url);
      setPendingBase64(base64);
      setPendingMime(mimeType);
      setSourceType('sample');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample item.');
    }
  };

  const handleAnalyze = async () => {
    if (!pendingBase64) {
      setError('Please upload or capture an image first.');
      return;
    }
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError('Please sign in to run AI waste classification.');
      return;
    }

    setError(null);
    setResult(null);
    setSavedScan(null);
    setDisposalFeedback(null);
    setIsAnalyzing(true);

    try {
      const idToken = await currentUser.getIdToken();
      const classification = await analyzeWasteImage(idToken, pendingBase64, pendingMime);
      setResult(classification);

      if (classification.identifiable) {
        const rewardSummary = await saveScanAndAwardPoints(userId, classification, sourceType);
        setSavedScan({
          id: rewardSummary.scanId,
          materialCategory: classification.materialCategory,
          recyclability: classification.recyclability,
          confidenceScore: classification.confidenceScore,
          disposalConfirmed: false,
          pointsAwarded: rewardSummary.scanPoints,
          scanPoints: rewardSummary.scanPoints,
          disposalBonusPoints: rewardSummary.disposalBonusPoints,
          co2SavedKg: rewardSummary.co2SavedKg,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmDisposal = async () => {
    if (!savedScan || savedScan.disposalConfirmed) return;
    setIsConfirmingDisposal(true);
    setError(null);
    try {
      const bonus = await confirmDisposalAndAwardBonus(userId, savedScan);
      setSavedScan((prev) =>
        prev
          ? {
              ...prev,
              disposalConfirmed: true,
              pointsAwarded: prev.pointsAwarded + bonus,
            }
          : null
      );
      setDisposalFeedback(`Disposal verified! +${bonus} bonus eco-points added to your cumulative score.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm disposal.');
    } finally {
      setIsConfirmingDisposal(false);
    }
  };

  const handleReset = () => {
    stopCamera();
    setPreviewUrl(null);
    setPendingBase64(null);
    setResult(null);
    setSavedScan(null);
    setError(null);
    setDisposalFeedback(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Capture & Upload Workspace */}
        <section className="lg:col-span-5 bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)] space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-[#111C16]">AI Waste Scanner</h1>
              <p className="text-xs text-[#5D6E64]">Upload a photo or capture live with camera</p>
            </div>
            {previewUrl && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A5A50] hover:text-[#111C16] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#EEF2EE] rounded-lg" role="tablist" aria-label="Scanner input mode">
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'upload'}
              onClick={() => {
                stopCamera();
                setInputMode('upload');
              }}
              className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                inputMode === 'upload'
                  ? 'bg-white text-[#143D2B] shadow-xs'
                  : 'text-[#4A5A50] hover:text-[#111C16]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload Photo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'camera'}
              onClick={() => {
                setInputMode('camera');
                void startCamera();
              }}
              className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                inputMode === 'camera'
                  ? 'bg-white text-[#143D2B] shadow-xs'
                  : 'text-[#4A5A50] hover:text-[#111C16]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              Use Camera
            </button>
          </div>

          {/* Input Viewport */}
          {inputMode === 'camera' ? (
            <div className="space-y-3">
              <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#0F241A] border border-[#DCE3DD] flex items-center justify-center">
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-6 text-center text-white/80 space-y-2">
                    <VideoOff className="w-8 h-8 mx-auto text-emerald-300" aria-hidden="true" />
                    <p className="text-xs leading-relaxed max-w-xs mx-auto">
                      {cameraError ?? 'Camera is stopped. Start camera to capture an item.'}
                    </p>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                {cameraActive ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1A4D36] transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      Capture Frame
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="py-2.5 px-4 rounded-lg border border-[#CBD5CD] text-xs font-medium text-[#4A5A50] hover:bg-[#F6F8F6] cursor-pointer"
                    >
                      Stop
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1A4D36] transition-colors cursor-pointer"
                  >
                    Start Camera
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div>
              <input
                ref={fileInputRef}
                id="waste-image-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                className="sr-only"
              />
              <label
                htmlFor="waste-image-upload"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                className={`block rounded-xl border-2 border-dashed transition-colors cursor-pointer overflow-hidden ${
                  isDragging
                    ? 'border-[#15803D] bg-[#EEF6F0]'
                    : 'border-[#CBD5CD] bg-[#FAFBF9] hover:border-[#15803D]'
                }`}
              >
                {previewUrl ? (
                  <div className="relative aspect-[4/3]">
                    <img
                      src={previewUrl}
                      alt="Selected waste item ready for Gemini Vision classification"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="aspect-[4/3] flex flex-col items-center justify-center p-6 text-center">
                    <div className="w-11 h-11 rounded-xl bg-[#EEF4F0] text-[#143D2B] flex items-center justify-center mb-3">
                      <Upload className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-[#111C16]">
                      Drop an image here or click to browse
                    </p>
                    <p className="text-xs text-[#5D6E64] mt-1">
                      JPEG, PNG, or WebP up to 8 MB
                    </p>
                  </div>
                )}
              </label>
            </div>
          )}

          {/* Quick Sample Triggers (calls real Gemini Vision) */}
          <div>
            <p className="text-xs font-medium text-[#5D6E64] mb-2">Or test with a studio sample image:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SAMPLE_ITEMS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => void handleLoadSample(sample.imageUrl)}
                  className="px-3 py-2 rounded-lg border border-[#DCE3DD] bg-[#FAFBF9] hover:bg-[#EEF4F0] text-xs font-medium text-[#143D2B] text-left transition-colors cursor-pointer truncate"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!pendingBase64 || isAnalyzing}
            onClick={() => void handleAnalyze()}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1A4D36] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Analyzing with Gemini Vision...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Analyze Waste Item</span>
              </>
            )}
          </button>
        </section>

        {/* Right: Structured Classification Output */}
        <section className="lg:col-span-7 bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          {isAnalyzing ? (
            <div className="py-16 text-center space-y-3" aria-busy="true">
              <Loader2 className="w-8 h-8 mx-auto text-[#15803D] animate-spin" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#111C16]">Inspecting material composition</h2>
              <p className="text-xs text-[#5D6E64] max-w-sm mx-auto">
                Evaluating surface texture, resin/material cues, recyclability status, and safe disposal steps.
              </p>
            </div>
          ) : !result ? (
            <div className="py-12 space-y-6">
              <div className="text-center max-w-md mx-auto">
                <div className="w-12 h-12 mx-auto rounded-xl bg-[#EEF4F0] text-[#143D2B] flex items-center justify-center mb-3">
                  <Recycle className="w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-semibold text-[#111C16]">Ready for Vision Classification</h2>
                <p className="text-sm text-[#4A5A50] mt-1 leading-relaxed">
                  Select a photo or capture an item to receive its verified material category, confidence score, disposal instructions, reuse ideas, and eco-points.
                </p>
              </div>

              <div className="border-t border-[#E5EBE6] pt-5">
                <p className="text-xs font-semibold text-[#2A3B31] mb-2.5">
                  Supported Material Categories (11)
                </p>
                <p className="text-xs text-[#4A5A50] leading-relaxed">
                  {WASTE_CATEGORIES.join(' · ')}
                </p>
              </div>
            </div>
          ) : !result.identifiable ? (
            <div className="py-10 px-4 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                <AlertCircle className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h2 className="text-lg font-semibold text-[#111C16]">
                  Unable to Classify Image Reliably
                </h2>
                <p className="text-sm text-[#4A5A50] leading-relaxed">
                  {result.unidentifiableReason ||
                    'EcoTrack AI never invents classifications when visual evidence is unclear.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CBD5CD] text-xs font-semibold text-[#111C16] hover:bg-[#F6F8F6] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Upload a clearer photo
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top Result Summary */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E5EBE6]">
                <div>
                  <p className="text-xs font-semibold text-[#15803D]">
                    {result.materialCategory} · {result.recyclability}
                  </p>
                  <h2 className="text-2xl font-bold text-[#111C16] mt-1">
                    {result.identifiedObject}
                  </h2>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="text-xs text-[#5D6E64]">Confidence Score</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#143D2B]">
                    {result.confidenceScore}%
                  </p>
                </div>
              </div>

              {/* Gamification Reward Banner */}
              {savedScan && (
                <div className="bg-[#EEF6F0] border border-[#C6DFCD] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#143D2B]">
                      +{savedScan.pointsAwarded} eco-points earned · ~{savedScan.co2SavedKg.toFixed(2)} kg CO2 potential
                    </p>
                    <p className="text-xs text-[#375243] mt-0.5">
                      {savedScan.disposalConfirmed
                        ? disposalFeedback ?? 'Disposal confirmed and bonus points credited to your profile and leaderboard.'
                        : `Confirm proper disposal below to earn an extra +${savedScan.disposalBonusPoints} bonus points.`}
                    </p>
                  </div>

                  {!savedScan.disposalConfirmed ? (
                    <button
                      type="button"
                      disabled={isConfirmingDisposal}
                      onClick={() => void handleConfirmDisposal()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1A4D36] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {isConfirmingDisposal
                        ? 'Confirming...'
                        : `Confirm Disposal (+${savedScan.disposalBonusPoints} pts)`}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      Disposal Verified
                    </span>
                  )}
                </div>
              )}

              {/* Explanation */}
              <div>
                <h3 className="text-xs font-semibold text-[#5D6E64] mb-1.5">Visual Analysis Explanation</h3>
                <p className="text-sm text-[#111C16] leading-relaxed">{result.explanation}</p>
              </div>

              {/* Recommended Disposal */}
              <div className="pt-4 border-t border-[#EEF2EE]">
                <h3 className="text-xs font-semibold text-[#5D6E64] mb-1.5">
                  Recommended Disposal Method
                </h3>
                <p className="text-sm text-[#111C16] leading-relaxed">{result.disposalMethod}</p>
              </div>

              {/* Reuse & Environmental Tips */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#EEF2EE]">
                <div>
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143D2B] mb-2">
                    <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                    Reuse Suggestions
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#2A3B31] list-disc pl-4">
                    {result.reuseSuggestions.map((tip, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143D2B] mb-2">
                    <Sprout className="w-3.5 h-3.5" aria-hidden="true" />
                    Environmental Tips
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#2A3B31] list-disc pl-4">
                    {result.environmentalTips.map((tip, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
