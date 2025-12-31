
import React, { useState, useEffect, useRef } from 'react';
import { AppState, ImageData } from './types';
import { generateMannequinView } from './services/geminiService';
import { FRONT_MANNEQUIN_ID, LOADING_MESSAGES, MANNEQUIN_ANGLES, MANNEQUIN_BASE_IMAGE_URL, MODEL_OPTIONS } from './constants';

const loadImageData = async (url: string): Promise<ImageData> => {
  const response = await fetch(url);
  const blob = await response.blob();
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1] || '');
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return { base64, mimeType: blob.type || 'image/png' };
};

const parseDataUrl = (dataUrl: string): ImageData | null => {
  const match = dataUrl.match(/^data:(.+);base64,(.*)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
};

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(AppState.IDLE);
  const [itemImage, setItemImage] = useState<ImageData | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [loadingMsg, setLoadingMsg] = useState(LOADING_MESSAGES[0]);
  const [error, setError] = useState<string | null>(null);
  const [mannequinImages, setMannequinImages] = useState<Record<string, ImageData>>({});
  const [approvedImage, setApprovedImage] = useState<ImageData | null>(null);
  const [otherResults, setOtherResults] = useState<Array<{ id: string; label: string; url: string }>>([]);
  const [isGeneratingOthers, setIsGeneratingOthers] = useState(false);
  const [otherProgress, setOtherProgress] = useState<{ current: number; total: number } | null>(null);
  const [otherError, setOtherError] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>('openai:gpt-image-1');

  const geminiKey = import.meta.env.GEMINI_KEY as string | undefined;
  const geminiKeyPreview = geminiKey
    ? `${geminiKey.slice(0, 2)}...${geminiKey.slice(-2)}`
    : 'none';

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadBaseImages = async () => {
      try {
        const entries = await Promise.all(
          MANNEQUIN_ANGLES.map(async (angle) => {
            const imageData = await loadImageData(angle.url);
            return [angle.id, { ...imageData, name: angle.label }] as const;
          })
        );
        setMannequinImages(Object.fromEntries(entries));
      } catch (e) {
        console.error("Failed to load base mannequin image", e);
        setError("Failed to load base mannequin image.");
      }
    };
    loadBaseImages();
  }, []);

  useEffect(() => {
    if (state === AppState.GENERATING) {
      let i = 0;
      const interval = setInterval(() => {
        i = (i + 1) % LOADING_MESSAGES.length;
        setLoadingMsg(LOADING_MESSAGES[i]);
      }, 2500);
      return () => clearInterval(interval);
    }
  }, [state]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        setItemImage({
          base64,
          mimeType: file.type,
          name: file.name
        });
        setState(AppState.IDLE);
        setResultUrl(null);
        setApprovedImage(null);
        setOtherResults([]);
        setOtherProgress(null);
        setOtherError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGenerate = async () => {
    const baseMannequin = mannequinImages[FRONT_MANNEQUIN_ID];
    if (!itemImage) return;
    if (!baseMannequin) {
      setError("Base mannequin images are still loading.");
      setState(AppState.ERROR);
      return;
    }
    setState(AppState.GENERATING);
    setError(null);
    setApprovedImage(null);
    setOtherResults([]);
    setOtherProgress(null);
    setOtherError(null);

    try {
      const generatedUrl = await generateMannequinView(itemImage, baseMannequin, 'Front view', selectedModel);
      setResultUrl(generatedUrl);
      setState(AppState.RESULT);
    } catch (e: any) {
      setError(e.message || "An error occurred during generation.");
      setState(AppState.ERROR);
    }
  };

  const handleApprove = () => {
    if (!resultUrl) return;
    const parsed = parseDataUrl(resultUrl);
    if (parsed) {
      setApprovedImage(parsed);
      return;
    }
    loadImageData(resultUrl)
      .then((imageData) => setApprovedImage(imageData))
      .catch(() => {
        setError("Unable to load approved image.");
        setState(AppState.ERROR);
      });
  };

  const handleGenerateOtherAngles = async () => {
    if (!itemImage || !approvedImage) return;
    const angles = MANNEQUIN_ANGLES.filter((angle) => angle.id !== FRONT_MANNEQUIN_ID);
    setIsGeneratingOthers(true);
    setOtherError(null);
    setOtherResults([]);
    setOtherProgress({ current: 0, total: angles.length });

    try {
      for (let i = 0; i < angles.length; i += 1) {
        const angle = angles[i];
        const baseMannequin = mannequinImages[angle.id];
        if (!baseMannequin) {
          throw new Error(`Missing mannequin base for ${angle.label}.`);
        }
        const url = await generateMannequinView(
          itemImage,
          baseMannequin,
          `${angle.label} view`,
          selectedModel,
          approvedImage
        );
        setOtherResults((prev) => [...prev, { id: angle.id, label: angle.label, url }]);
        setOtherProgress({ current: i + 1, total: angles.length });
      }
    } catch (e: any) {
      setOtherError(e.message || "Failed to generate other angles.");
    } finally {
      setIsGeneratingOthers(false);
    }
  };

  const handleReset = () => {
    setItemImage(null);
    setResultUrl(null);
    setState(AppState.IDLE);
    setError(null);
    setApprovedImage(null);
    setOtherResults([]);
    setOtherProgress(null);
    setOtherError(null);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans p-4 md:p-8 flex flex-col items-center">
      <header className="mb-12 text-center w-full max-w-6xl">
        <h1 className="text-3xl font-bold tracking-tight mb-2 uppercase tracking-tighter">Mannequin Stylist AI</h1>
        <p className="text-slate-500">Superimpose head-worn accessories with pixel perfection.</p>
      </header>
      {error && (
        <div className="w-full max-w-6xl mb-8">
          <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-4 text-sm font-semibold text-red-700">
            {error}
          </div>
        </div>
      )}

      <div className={`w-full max-w-6xl grid grid-cols-1 ${resultUrl ? 'md:grid-cols-1' : 'md:grid-cols-2'} gap-10 items-start`}>
        {/* Left Side: Base Mannequin (Fixed as requested) */}
        {!resultUrl && (
          <div className="flex flex-col gap-4">
            <div className="bg-slate-50 rounded-2xl overflow-hidden shadow-sm border border-slate-100 aspect-[2/3] relative">
              <img 
                src={MANNEQUIN_BASE_IMAGE_URL} 
                alt="Base Mannequin" 
                className="w-full h-full object-cover"
              />
              <div className="absolute top-4 left-4 bg-white/80 backdrop-blur px-3 py-1 rounded-full text-[10px] font-black uppercase text-slate-600 border border-slate-200 shadow-sm">
                Original Base
              </div>
            </div>
          </div>
        )}

        {/* Middle: Generated Result */}
        {resultUrl && (
          <div className="flex flex-col gap-6 min-h-[600px]">
          {state === AppState.GENERATING && (
            <div className="flex-grow flex flex-col items-center justify-center bg-white rounded-3xl shadow-xl border border-slate-100 p-8 text-center animate-in zoom-in-95 duration-300 min-h-[400px]">
              <div className="relative w-32 h-32 mb-10">
                <div className="absolute inset-0 border-[6px] border-indigo-50 rounded-full"></div>
                <div className="absolute inset-0 border-[6px] border-indigo-600 rounded-full border-t-transparent animate-spin"></div>
                <div className="absolute inset-4 bg-indigo-600 rounded-full flex items-center justify-center">
                   <svg className="w-12 h-12 text-white animate-pulse" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </div>
              </div>
              <h2 className="text-2xl font-black text-slate-800 mb-2 uppercase tracking-tight">Merging Reality</h2>
              <p className="text-indigo-600 font-bold h-6 text-sm">{loadingMsg}</p>
              
              <div className="mt-12 w-full">
                <div className="w-full h-20 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-2xl font-black text-2xl uppercase tracking-[0.2em] flex items-center justify-center gap-4">
                  Processing
                  <span className="flex gap-2">
                    <span className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce"></span>
                  </span>
                </div>
              </div>
            </div>
          )}

          {state === AppState.ERROR && (
            <div className="flex-grow flex flex-col items-center justify-center p-12 bg-red-50 rounded-3xl border border-red-100 text-center">
              <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-8">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-10 h-10">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                 </svg>
              </div>
              <p className="text-red-900 font-bold mb-8 text-lg">{error}</p>
              <button onClick={handleReset} className="px-10 py-4 bg-red-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-lg">Try Again</button>
            </div>
          )}

          {resultUrl && state !== AppState.GENERATING && state !== AppState.ERROR && (
            <div className="flex flex-col h-full gap-8 animate-in fade-in slide-in-from-right-10 duration-700">
              <div className="flex-grow rounded-3xl overflow-hidden shadow-[0_35px_60px_-15px_rgba(0,0,0,0.3)] border-8 border-white aspect-[2/3] relative">
                <img src={resultUrl} alt="Result" className="w-full h-full object-cover" />
                <div className="absolute top-6 left-6 bg-indigo-600 text-white px-4 py-2 rounded-full text-xs font-black shadow-2xl uppercase tracking-tighter">
                  Merged Result
                </div>
              </div>
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-4">
                <button 
                  onClick={handleReset}
                    className="flex-1 min-w-[140px] py-5 bg-slate-100 text-slate-800 rounded-2xl font-black uppercase tracking-widest hover:bg-slate-200 transition-all border border-slate-200"
                >
                  Clear
                </button>
                <a 
                  href={resultUrl} 
                  download="mannequin-stylist-merge.png"
                    className="flex-[2] min-w-[180px] py-5 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-indigo-700 hover:shadow-xl transition-all text-center shadow-lg shadow-indigo-100"
                >
                  Download PNG
                </a>
                  {!approvedImage ? (
                    <button
                      onClick={handleApprove}
                      className="flex-1 min-w-[180px] py-5 bg-emerald-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
                    >
                      Approve Result
                    </button>
                  ) : (
                    <button
                      onClick={handleGenerateOtherAngles}
                      disabled={isGeneratingOthers}
                      className={`flex-1 min-w-[220px] py-5 rounded-2xl font-black uppercase tracking-widest transition-all shadow-lg ${
                        isGeneratingOthers
                          ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-100'
                      }`}
                    >
                      Generate Other Angles
                    </button>
                  )}
                </div>
              </div>

              {approvedImage && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-black uppercase tracking-widest text-slate-600">Other Angles</p>
                    {otherProgress && (
                      <span className="text-xs font-bold text-slate-500">
                        {otherProgress.current}/{otherProgress.total}
                      </span>
                    )}
                  </div>
                  {isGeneratingOthers && (
                    <div className="flex items-center gap-3 text-sm text-indigo-600 font-semibold">
                      <span className="w-2 h-2 bg-indigo-600 rounded-full animate-pulse"></span>
                      Generating additional views...
                    </div>
                  )}
                  {otherError && (
                    <div className="text-sm text-red-600 font-semibold bg-red-50 border border-red-100 rounded-xl px-4 py-3">
                      {otherError}
                    </div>
                  )}
                  {otherResults.length > 0 && (
                    <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory">
                      {otherResults.map((result) => (
                        <div
                          key={result.id}
                          className="min-w-[220px] rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm snap-start"
                        >
                          <div className="aspect-[2/3] overflow-hidden">
                            <img src={result.url} alt={`${result.label} result`} className="w-full h-full object-cover" />
                          </div>
                          <div className="px-4 py-3 flex items-center justify-between">
                            <span className="text-xs font-black uppercase tracking-widest text-slate-600">
                              {result.label}
                            </span>
                            <a
                              href={result.url}
                              download={`mannequin-${result.id}.png`}
                              className="text-xs font-black uppercase tracking-widest text-indigo-600 hover:text-indigo-700"
                            >
                              Download
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {otherResults.length > 0 && (
                    <button
                      onClick={() => {
                        otherResults.forEach((result) => {
                          const link = document.createElement('a');
                          link.href = result.url;
                          link.download = `mannequin-${result.id}.png`;
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                        });
                      }}
                      className="w-full py-4 bg-slate-100 text-slate-800 rounded-2xl font-black uppercase tracking-widest hover:bg-slate-200 transition-all border border-slate-200"
                    >
                      Download All Angles
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          </div>
        )}

        {/* Right Side: Interaction / Controls */}
        {!resultUrl && (
          <div className="flex flex-col gap-6 min-h-[600px]">
            <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
              <label className="text-xs font-black uppercase tracking-widest text-slate-500">Model</label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {MODEL_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600">
                <div>Selected model: {selectedModel}</div>
                <div>GEMINI_KEY loaded: {geminiKey ? 'yes' : 'no'}</div>
                <div>GEMINI_KEY preview: {geminiKeyPreview}</div>
              </div>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              className={`flex-grow flex flex-col items-center justify-center border-2 border-dashed rounded-3xl transition-all p-12 text-center min-h-[360px] ${
                itemImage ? 'border-indigo-200 bg-indigo-50/20' : 'border-slate-200 hover:border-indigo-400 hover:bg-slate-50'
              }`}
            >
              {!itemImage ? (
                <>
                  <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-md mb-6 text-indigo-500">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                    </svg>
                  </div>
                  <p className="text-lg font-semibold text-slate-700">Upload Accessory</p>
                  <p className="text-sm text-slate-400 mt-2 italic">Hats, Masks, Jewelry...</p>
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center gap-6">
                  <div className="w-full aspect-square max-w-[300px] rounded-2xl overflow-hidden shadow-2xl bg-white p-4 border border-slate-100">
                    <img
                      src={`data:${itemImage.mimeType};base64,${itemImage.base64}`}
                      alt="Preview"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex flex-col items-center">
                    <p className="text-sm font-bold text-slate-600 uppercase tracking-widest">{itemImage.name}</p>
                    <button
                      onClick={(e) => { e.stopPropagation(); setItemImage(null); }}
                      className="mt-2 text-xs text-red-500 font-black hover:bg-red-50 px-3 py-1 rounded transition-colors"
                    >
                      Change File
                    </button>
                  </div>
                </div>
              )}
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload} />
            </div>

            <button
              onClick={handleGenerate}
              disabled={!itemImage || state === AppState.GENERATING}
              className={`w-full py-6 rounded-2xl font-black text-2xl uppercase tracking-[0.2em] shadow-2xl transition-all ${
                !itemImage || state === AppState.GENERATING
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:-translate-y-1 active:scale-95 shadow-indigo-100'
              }`}
            >
              Merge
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
