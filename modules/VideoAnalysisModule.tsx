
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Upload, 
  Video, 
  FileSearch, 
  Wand2, 
  Loader2, 
  CheckCircle2, 
  AlertCircle,
  Clock,
  MessageSquare,
  Sparkles,
  ChevronRight,
  Scissors,
  Copy,
  RotateCcw,
  Download
} from 'lucide-react';
import { analyzeVideo, generateScreenplay, generateFinalPrompt } from '../services/promptService';
import { VideoAnalysisResult, Screenplay, CinematicPrompt } from '../types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const VideoAnalysisModule: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<VideoAnalysisResult | null>(null);
  const [screenplay, setScreenplay] = useState<Screenplay | null>(null);
  const [prompts, setPrompts] = useState<CinematicPrompt[]>([]);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.size > 20 * 1024 * 1024) {
        setError('Dung lượng video không được vượt quá 20MB');
        return;
      }
      setFile(selectedFile);
      setPreviewUrl(URL.createObjectURL(selectedFile));
      setError(null);
      setAnalysis(null);
      setScreenplay(null);
      setPrompts([]);
      setStep(1);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = reader.result as string;
        resolve(base64String.split(',')[1]);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const startAnalysis = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const base64 = await fileToBase64(file);
      const result = await analyzeVideo(base64, file.type);
      setAnalysis(result);
      setStep(2);
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra khi phân tích video');
    } finally {
      setLoading(false);
    }
  };

  const generatePromptsFromAnalysis = async () => {
    if (!analysis) return;
    setLoading(true);
    setError(null);
    try {
      // 1. Generate Screenplay from Plot
      const sp = await generateScreenplay(analysis.plot, 1, 1); // 1 episode, 1 min
      setScreenplay(sp);

      // 2. Generate Prompts for each scene
      const generatedPrompts: CinematicPrompt[] = [];
      for (const scene of analysis.scenes) {
        const prompt = await generateFinalPrompt(
          scene.description,
          analysis.plot,
          [],
          'storytelling'
        );
        generatedPrompts.push(prompt);
      }
      setPrompts(generatedPrompts);
      setStep(3);
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra khi tạo prompt');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const handleDownloadAll = () => {
    if (prompts.length === 0) return;
    
    let content = `KỊCH BẢN PHÂN TÍCH VIDEO\n`;
    if (analysis) {
      content += `TÓM TẮT CỐT TRUYỆN: ${analysis.plot}\n`;
    }
    content += `==========================================\n\n`;

    prompts.forEach((prompt, idx) => {
      content += `CẢNH ${idx + 1} (12s):\n`;
      content += `PROMPT TIẾNG ANH:\n${prompt.prompt}\n\n`;
      content += `BẢN DỊCH TIẾNG VIỆT:\n${prompt.translation}\n\n`;
      if (prompt.chinesePrompt) {
        content += `PROMPT TIẾNG TRUNG:\n${prompt.chinesePrompt}\n\n`;
      }
      content += `------------------------------------------\n\n`;
    });

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Video_Analysis_Prompts_${Date.now()}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-orange-600 rounded-2xl flex items-center justify-center shadow-[0_0_20px_rgba(249,115,22,0.3)]">
              <Video className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-serif font-bold text-slate-900 tracking-tight">SAO CHÉP VIDEO</h1>
              <p className="text-[10px] font-black text-orange-600 uppercase tracking-[0.2em]">Phân tích & Tái tạo kịch bản AI</p>
            </div>
          </div>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 bg-white p-2 rounded-2xl border border-slate-100 shadow-sm">
          {[1, 2, 3].map((s) => (
            <div 
              key={s}
              className={cn(
                "w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold transition-all",
                step === s ? "bg-orange-600 text-white shadow-lg shadow-orange-600/20" : 
                step > s ? "bg-orange-100 text-orange-600" : "bg-slate-50 text-slate-400"
              )}
            >
              {step > s ? <CheckCircle2 className="w-4 h-4" /> : s}
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Upload & Preview */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-8 space-y-6">
              <div className="flex items-center gap-3 mb-2">
                <Upload className="w-5 h-5 text-orange-600" />
                <h2 className="text-sm font-black text-slate-900 uppercase tracking-widest">Tải video gốc</h2>
              </div>

              {!previewUrl ? (
                <label className="relative group cursor-pointer block">
                  <div className="aspect-video rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50 group-hover:bg-slate-100 group-hover:border-orange-500/50 transition-all flex flex-col items-center justify-center gap-4 p-8">
                    <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                      <Video className="w-8 h-8 text-slate-400 group-hover:text-orange-600 transition-colors" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-bold text-slate-900">Chọn video để phân tích</p>
                      <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-widest font-medium">MP4, MOV (Tối đa 20MB)</p>
                    </div>
                  </div>
                  <input type="file" accept="video/*" className="hidden" onChange={handleFileChange} />
                </label>
              ) : (
                <div className="space-y-4">
                  <div className="relative aspect-video rounded-3xl overflow-hidden bg-slate-900 shadow-2xl group">
                    <video src={previewUrl} controls className="w-full h-full object-contain" />
                    <button 
                      onClick={() => { setPreviewUrl(null); setFile(null); }}
                      className="absolute top-4 right-4 w-10 h-10 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white/20"
                    >
                      <RotateCcw className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm">
                        <Clock className="w-5 h-5 text-orange-600" />
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Dung lượng</p>
                        <p className="text-xs font-bold text-slate-900">{(file!.size / (1024 * 1024)).toFixed(2)} MB</p>
                      </div>
                    </div>
                    <button 
                      onClick={startAnalysis}
                      disabled={loading}
                      className="px-6 py-3 bg-orange-600 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-orange-500 transition-all disabled:opacity-50 flex items-center gap-2"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSearch className="w-4 h-4" />}
                      Phân tích ngay
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-red-600 font-medium leading-relaxed">{error}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Results */}
        <div className="lg:col-span-7 space-y-6">
          <AnimatePresence mode="wait">
            {step === 1 && !loading && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="h-full flex flex-col items-center justify-center p-12 bg-white rounded-[2rem] border border-slate-200 border-dashed"
              >
                <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center mb-6">
                  <Sparkles className="w-10 h-10 text-slate-300" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">Sẵn sàng phân tích</h3>
                <p className="text-sm text-slate-500 text-center max-w-xs leading-relaxed">
                  Tải video lên để AI bóc tách cốt truyện, nhân vật và bối cảnh chi tiết.
                </p>
              </motion.div>
            )}

            {loading && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="h-full flex flex-col items-center justify-center p-12 bg-white rounded-[2rem] border border-slate-200"
              >
                <div className="relative mb-8">
                  <div className="w-24 h-24 border-4 border-orange-100 rounded-full" />
                  <div className="absolute inset-0 w-24 h-24 border-4 border-orange-600 rounded-full border-t-transparent animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Wand2 className="w-8 h-8 text-orange-600 animate-pulse" />
                  </div>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">AI đang làm việc...</h3>
                <p className="text-sm text-slate-500 text-center max-w-xs leading-relaxed">
                  {step === 1 ? "Đang phân tích từng khung hình video..." : "Đang tạo kịch bản và prompt chi tiết..."}
                </p>
              </motion.div>
            )}

            {step === 2 && analysis && !loading && (
              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-6"
              >
                <div className="bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden">
                  <div className="p-8 space-y-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <MessageSquare className="w-5 h-5 text-orange-600" />
                        <h2 className="text-sm font-black text-slate-900 uppercase tracking-widest">Kết quả phân tích</h2>
                      </div>
                      <button 
                        onClick={generatePromptsFromAnalysis}
                        className="px-6 py-3 bg-slate-900 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-800 transition-all flex items-center gap-2"
                      >
                        <Wand2 className="w-4 h-4" />
                        Tạo Prompt Video
                      </button>
                    </div>

                    <div className="space-y-4">
                      <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100">
                        <p className="text-[10px] font-black text-orange-600 uppercase tracking-widest mb-3">Tóm tắt cốt truyện</p>
                        <p className="text-sm text-slate-700 leading-relaxed font-medium">{analysis.plot}</p>
                      </div>

                      <div className="space-y-3">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Danh sách cảnh quay ({analysis.scenes.length})</p>
                        <div className="grid gap-3">
                          {analysis.scenes.map((scene) => (
                            <div key={scene.id} className="p-4 bg-white border border-slate-100 rounded-2xl flex gap-4 hover:border-orange-200 transition-colors group">
                              <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center text-xs font-black text-slate-400 group-hover:bg-orange-50 group-hover:text-orange-600 transition-colors shrink-0">
                                {scene.id}
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed py-1">{scene.description}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && prompts.length > 0 && !loading && (
              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-6"
              >
                <div className="flex items-center justify-between px-2">
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-5 h-5 text-orange-600" />
                    <h2 className="text-sm font-black text-slate-900 uppercase tracking-widest">Danh sách Prompt AI</h2>
                  </div>
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={handleDownloadAll}
                      className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-emerald-500 transition-all flex items-center gap-2 shadow-lg shadow-emerald-600/20"
                    >
                      <Download className="w-3 h-3" />
                      Tải xuống tất cả
                    </button>
                    <button 
                      onClick={() => setStep(2)}
                      className="text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-orange-600 transition-colors flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Quay lại
                    </button>
                  </div>
                </div>

                <div className="grid gap-4">
                  {prompts.map((prompt, idx) => (
                    <div key={idx} className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden group hover:border-orange-500/30 transition-all">
                      <div className="p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-orange-50 rounded-lg flex items-center justify-center text-[10px] font-black text-orange-600">
                              {idx + 1}
                            </div>
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Cảnh {idx + 1} (12s)</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button 
                              onClick={() => copyToClipboard(prompt.prompt)}
                              className="p-2 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-all"
                              title="Copy English Prompt"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="p-5 bg-white border border-slate-100 rounded-2xl shadow-sm">
                            <div className="flex justify-between items-center mb-3">
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">English Prompt (Technical)</p>
                              <button 
                                onClick={() => copyToClipboard(prompt.prompt)}
                                className="p-2 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-all"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed font-mono font-bold">{prompt.prompt}</p>
                          </div>

                          <div className="p-5 bg-orange-50/30 border border-orange-100/50 rounded-2xl">
                            <div className="flex justify-between items-center mb-3">
                              <p className="text-[9px] font-black text-orange-600 uppercase tracking-widest">Bản dịch Tiếng Việt</p>
                              <button 
                                onClick={() => copyToClipboard(prompt.translation)}
                                className="p-2 text-orange-600/40 hover:text-orange-600 hover:bg-white rounded-lg transition-all"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed">{prompt.translation}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default VideoAnalysisModule;
