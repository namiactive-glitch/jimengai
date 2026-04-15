
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Film, 
  Sparkles, 
  Copy, 
  Check, 
  RotateCcw, 
  Zap,
  BookOpen,
  ChevronRight,
  Loader2,
  Lightbulb,
  Clapperboard,
  Scissors,
  Send,
  Plus,
  Minus,
  Trash2,
  Edit3,
  ArrowLeft,
  ArrowRight,
  Clock,
  Download
} from 'lucide-react';
import { suggestIdeas, generateScreenplay, breakdownScenes, generateFinalPrompt, updatePromptsFromTranslation } from '../services/promptService';
import { CinematicPrompt, Screenplay, IdeaSuggestion, Episode, Scene, Character } from '../types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { User, Shield, Zap as ZapIcon, Shirt, Sparkle } from 'lucide-react';
import { loadState, saveState } from '../services/persistenceService';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const CHARACTER_COLORS = [
  'bg-purple-600', 
  'bg-blue-500', 
  'bg-indigo-500', 
  'bg-emerald-500', 
  'bg-rose-500', 
  'bg-violet-500', 
  'bg-indigo-600', 
  'bg-cyan-500'
];

const MAIN_CHARACTER_NAMES = [
  'đình thược', 'ngân thơm', 'hà út', 'tuyết mai', 'sato', 'tuấn', 'thược', 'thơm', 'út', 'mai'
];

const detectCharacters = (text: string, existingCharacters: Character[] = []): Character[] => {
  const characters: Character[] = [...existingCharacters];
  const lowerText = text.toLowerCase();
  
  // 1. Tìm theo định dạng [Tên] hoặc @1 (Tên)
  const regex = /(?:@(\d+)\s*\(([^)]+)\)|\[([^\]]+)\])/g;
  let match;
  let idCounter = characters.length + 1;
  
  while ((match = regex.exec(text)) !== null) {
    const id = match[1] || String(idCounter++);
    const name = (match[2] || match[3]).trim();
    
    // Tìm mô tả ngay sau tên nhân vật (ví dụ: [Tên] - mô tả)
    // Chúng ta không dùng regex chính để bắt mô tả để tránh nuốt mất các tag nhân vật tiếp theo
    const remainingText = text.substring(regex.lastIndex);
    const descMatch = remainingText.match(/^\s*-\s*([^.\n,\[]+)/);
    const description = descMatch ? descMatch[1].trim() : undefined;
    
    const existing = characters.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (!existing) {
      addCharacter(name, id, characters, description);
    } else if (description && !existing.description) {
      existing.description = description;
    }
  }

  // 2. Tìm theo danh sách tên nhân vật chính (nếu chưa được tìm thấy)
  MAIN_CHARACTER_NAMES.forEach(mainName => {
    if (lowerText.includes(mainName)) {
      if (!characters.find(c => c.name.toLowerCase().includes(mainName))) {
        // Tìm tên đầy đủ trong text nếu có thể
        const startIdx = lowerText.indexOf(mainName);
        // Giả định tên dài khoảng 2-4 từ
        const rawName = text.substring(startIdx, startIdx + 20).split(/[.,!?;:\n]/)[0].trim();
        addCharacter(rawName || mainName, String(idCounter++), characters);
      }
    }
  });
  
  return characters;
};

const addCharacter = (name: string, id: string, characters: Character[], description?: string) => {
  const lowerName = name.toLowerCase();
  let gender: 'male' | 'female' = 'male';
  const femaleMarkers = ['thị', 'mai', 'lan', 'hồng', 'tuyết', 'ngọc', 'linh', 'trang', 'thảo', 'phương', 'hạnh', 'hiền', 'anh', 'nhi', 'vy', 'quỳnh', 'ngân', 'thom'];
  const maleMarkers = ['văn', 'tuấn', 'hùng', 'dũng', 'cường', 'minh', 'nam', 'sơn', 'hải', 'long', 'thành', 'trung', 'kiên', 'hoàng', 'huy', 'đức', 'việt', 'thược'];

  const isFemale = femaleMarkers.some(m => lowerName.includes(m));
  const isMale = maleMarkers.some(m => lowerName.includes(m));

  if (isFemale && !isMale) gender = 'female';
  else if (isMale) gender = 'male';
  
  const isMain = MAIN_CHARACTER_NAMES.some(mainName => lowerName.includes(mainName));
  
  characters.push({
    id,
    name,
    gender,
    isMain,
    useCameoOutfit: isMain,
    color: CHARACTER_COLORS[characters.length % CHARACTER_COLORS.length],
    description
  });
};

const CinematicPromptModule: React.FC = () => {
  const [step, setStep] = useState(() => loadState('cinematic_step', 1));
  const [loading, setLoading] = useState(false);
  
  // Step 1: Idea
  const [idea, setIdea] = useState(() => loadState('cinematic_idea', ''));
  const [suggestions, setSuggestions] = useState<IdeaSuggestion[]>(() => loadState('cinematic_suggestions', []));
  
  // Step 2: Screenplay
  const [numEpisodes, setNumEpisodes] = useState(() => loadState('cinematic_numEpisodes', 6));
  const [durationPerEpisode, setDurationPerEpisode] = useState(() => loadState('cinematic_durationPerEpisode', 12));
  const [screenplay, setScreenplay] = useState<Screenplay | null>(() => loadState('cinematic_screenplay', null));
  const screenplayRef = React.useRef<Screenplay | null>(null);
  
  useEffect(() => {
    screenplayRef.current = screenplay;
    saveState('cinematic_screenplay', screenplay);
  }, [screenplay]);

  useEffect(() => {
    saveState('cinematic_step', step);
  }, [step]);

  useEffect(() => {
    saveState('cinematic_idea', idea);
  }, [idea]);

  useEffect(() => {
    saveState('cinematic_suggestions', suggestions);
  }, [suggestions]);

  useEffect(() => {
    saveState('cinematic_numEpisodes', numEpisodes);
  }, [numEpisodes]);

  useEffect(() => {
    saveState('cinematic_durationPerEpisode', durationPerEpisode);
  }, [durationPerEpisode]);
  
  // Step 3: Breakdown
  const [activeEpisodeId, setActiveEpisodeId] = useState<number | null>(() => loadState('cinematic_activeEpisodeId', null));

  useEffect(() => {
    saveState('cinematic_activeEpisodeId', activeEpisodeId);
  }, [activeEpisodeId]);
  
  // Step 4: Final Prompts
  const [copied, setCopied] = useState<string | null>(null);
  const [editingPromptId, setEditingPromptId] = useState<string | null>(null);
  const [isUpdatingPrompts, setIsUpdatingPrompts] = useState(false);

  const handleSuggestIdeas = async () => {
    setLoading(true);
    try {
      const res = await suggestIdeas();
      setSuggestions(res);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateScreenplay = async () => {
    if (!idea) return;
    setLoading(true);
    try {
      const res = await generateScreenplay(idea, numEpisodes, durationPerEpisode);
      setScreenplay({
        ...res,
        intensityLevel: 'action-drama' // Default
      });
      setStep(2);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleBreakdown = async (episodeId: number) => {
    if (!screenplay) return;
    const ep = screenplay.episodes.find(e => e.id === episodeId);
    if (!ep) return;
    
    // Get context from previous episode
    const prevEp = screenplay.episodes.find(e => e.id === episodeId - 1);
    const previousContext = prevEp ? prevEp.summary : "Đây là tập đầu tiên.";

    setLoading(true);
    setActiveEpisodeId(episodeId);
    try {
      const numScenes = Math.ceil(ep.duration / 12);
      const scenes = await breakdownScenes(ep.summary, numScenes, previousContext, screenplay.intensityLevel);
      
      // Automatically detect characters for each scene
      const scenesWithCharacters = scenes.map(s => ({
        ...s,
        characters: detectCharacters(s.description)
      }));
      
      const updatedEpisodes = screenplay.episodes.map(e => 
        e.id === episodeId ? { ...e, scenes: scenesWithCharacters } : e
      );
      setScreenplay({ ...screenplay, episodes: updatedEpisodes });
      setStep(3);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleExportAll = async () => {
    if (!screenplay || activeEpisodeId === null) return;
    const ep = screenplay.episodes.find(e => e.id === activeEpisodeId);
    if (!ep) return;

    // Generate prompts for all scenes that don't have one yet or just all of them
    const scenesToProcess = ep.scenes;
    
    setLoading(true);
    try {
      for (const scene of scenesToProcess) {
        // Skip if already generating
        if (scene.loading) continue;
        
        await handleGeneratePrompt(activeEpisodeId, scene.id);
        // Small delay to prevent API rate limiting and allow state to settle
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } finally {
      setLoading(false);
    }
  };

  const updateOverallPlot = (value: string) => {
    if (!screenplay) return;
    setScreenplay({ ...screenplay, overallPlot: value });
  };

  const updateIntensityLevel = (level: 'storytelling' | 'action-drama' | 'hardcore') => {
    if (!screenplay) return;
    setScreenplay({ ...screenplay, intensityLevel: level });
  };

  const updateEpisode = (id: number, field: 'title' | 'summary' | 'duration', value: any) => {
    if (!screenplay) return;
    const updatedEpisodes = screenplay.episodes.map(ep => 
      ep.id === id ? { ...ep, [field]: value } : ep
    );
    setScreenplay({ ...screenplay, episodes: updatedEpisodes });
  };

  const toggleCharacterCameoOutfit = (episodeId: number, sceneId: string, characterId: string) => {
    if (!screenplay) return;
    const updatedEpisodes = screenplay.episodes.map(e => 
      e.id === episodeId ? {
        ...e,
        scenes: e.scenes.map(s => s.id === sceneId ? { 
          ...s, 
          characters: s.characters?.map(c => c.id === characterId ? { ...c, useCameoOutfit: !c.useCameoOutfit } : c)
        } : s)
      } : e
    );
    setScreenplay({ ...screenplay, episodes: updatedEpisodes });
  };

  const toggleCharacterGender = (episodeId: number, sceneId: string, characterId: string) => {
    if (!screenplay) return;
    const updatedEpisodes = screenplay.episodes.map(e => 
      e.id === episodeId ? {
        ...e,
        scenes: e.scenes.map(s => s.id === sceneId ? { 
          ...s, 
          characters: s.characters?.map(c => c.id === characterId ? { ...c, gender: c.gender === 'male' ? 'female' : 'male' } : c)
        } : s)
      } : e
    );
    setScreenplay({ ...screenplay, episodes: updatedEpisodes });
  };

  const updateFinalPrompt = (episodeId: number, sceneId: string, field: 'prompt' | 'translation' | 'chinesePrompt', value: string) => {
    if (!screenplay) return;
    const updatedEpisodes = screenplay.episodes.map(e => 
      e.id === episodeId ? {
        ...e,
        scenes: e.scenes.map(s => s.id === sceneId && s.finalPrompt ? {
          ...s,
          finalPrompt: { ...s.finalPrompt, [field]: value }
        } : s)
      } : e
    );
    setScreenplay({ ...screenplay, episodes: updatedEpisodes });
  };

  const handleUpdatePromptsFromTranslation = async (episodeId: number, sceneId: string, translation: string) => {
    if (!screenplay) return;
    setIsUpdatingPrompts(true);
    try {
      const res = await updatePromptsFromTranslation(translation);
      const updatedEpisodes = screenplay.episodes.map(e => 
        e.id === episodeId ? {
          ...e,
          scenes: e.scenes.map(s => s.id === sceneId && s.finalPrompt ? {
            ...s,
            finalPrompt: res
          } : s)
        } : e
      );
      setScreenplay({ ...screenplay, episodes: updatedEpisodes });
      setEditingPromptId(null);
    } catch (error) {
      console.error(error);
    } finally {
      setIsUpdatingPrompts(false);
    }
  };

  const handleGeneratePrompt = async (episodeId: number, sceneId: string) => {
    const currentScreenplay = screenplayRef.current;
    if (!currentScreenplay) return;
    const ep = currentScreenplay.episodes.find(e => e.id === episodeId);
    if (!ep) return;
    const scene = ep.scenes.find(s => s.id === sceneId);
    if (!scene) return;

    // Set loading state for specific scene
    const updateSceneLoading = (isLoading: boolean) => {
      setScreenplay(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          episodes: prev.episodes.map(e => 
            e.id === episodeId ? {
              ...e,
              scenes: e.scenes.map(s => s.id === sceneId ? { ...s, loading: isLoading, progress: isLoading ? 0 : 100 } : s)
            } : e
          )
        };
      });
    };

    updateSceneLoading(true);

    // Simulated progress timer
    const progressInterval = setInterval(() => {
      setScreenplay(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          episodes: prev.episodes.map(e => 
            e.id === episodeId ? {
              ...e,
              scenes: e.scenes.map(s => {
                if (s.id === sceneId && s.loading) {
                  // Increment progress slowly up to 99%
                  const currentProgress = s.progress || 0;
                  const increment = currentProgress < 30 ? 5 : currentProgress < 70 ? 2 : currentProgress < 95 ? 1 : 0.2;
                  const nextProgress = Math.min(99, currentProgress + increment);
                  return { ...s, progress: nextProgress };
                }
                return s;
              })
            } : e
          )
        };
      });
    }, 200);

    try {
      // Find previous scene for continuity
      const latestScreenplay = screenplayRef.current;
      if (!latestScreenplay) return;
      
      const currentEpisode = latestScreenplay.episodes.find(e => e.id === episodeId);
      let previousSceneDesc = undefined;
      let previousTechnicalPrompt = undefined;
      let isLateScene = false;
      
      if (currentEpisode) {
        const sceneIndex = currentEpisode.scenes.findIndex(s => s.id === sceneId);
        isLateScene = sceneIndex >= Math.floor(currentEpisode.scenes.length / 2);
        
        if (sceneIndex > 0) {
          const prevScene = currentEpisode.scenes[sceneIndex - 1];
          previousSceneDesc = prevScene.description;
          previousTechnicalPrompt = prevScene.finalPrompt?.prompt;
        } else {
          // If first scene of episode, check last scene of previous episode
          const prevEp = latestScreenplay.episodes.find(e => e.id === episodeId - 1);
          if (prevEp && prevEp.scenes.length > 0) {
            const lastScene = prevEp.scenes[prevEp.scenes.length - 1];
            previousSceneDesc = lastScene.description;
            previousTechnicalPrompt = lastScene.finalPrompt?.prompt;
          }
        }
      }

      // Layer 1: Global Story (Overall Plot + Summaries up to current episode)
      const episodeHistory = latestScreenplay.episodes
        .filter(e => e.id <= episodeId)
        .map(e => `Tập ${e.id}: ${e.summary}`)
        .join('\n');
      
      const globalStory = `KỊCH BẢN TỔNG THỂ: ${latestScreenplay.overallPlot}\n\nDIỄN BIẾN ĐẾN HIỆN TẠI:\n${episodeHistory}`;

      const res = await generateFinalPrompt(
        scene.description, 
        globalStory, 
        scene.characters || [], 
        latestScreenplay.intensityLevel,
        previousSceneDesc,
        previousTechnicalPrompt,
        isLateScene
      );
      
      clearInterval(progressInterval);

      setScreenplay(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          episodes: prev.episodes.map(e => 
            e.id === episodeId ? {
              ...e,
              scenes: e.scenes.map(s => s.id === sceneId ? { ...s, finalPrompt: res, loading: false, progress: 100 } : s)
            } : e
          )
        };
      });
    } catch (error) {
      console.error(error);
      clearInterval(progressInterval);
      updateSceneLoading(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleDownloadAll = () => {
    if (!screenplay) return;
    
    let content = `KỊCH BẢN: ${screenplay.overallPlot}\n\n`;
    
    screenplay.episodes.forEach(ep => {
      content += `TẬP ${ep.id}: ${ep.title}\n`;
      content += `TÓM TẮT: ${ep.summary}\n\n`;
      
      ep.scenes.forEach((scene, idx) => {
        if (scene.finalPrompt) {
          content += `CẢNH ${idx + 1}:\n`;
          content += `MÔ TẢ: ${scene.description}\n`;
          content += `PROMPT TIẾNG ANH:\n${scene.finalPrompt.prompt}\n\n`;
          content += `BẢN DỊCH TIẾNG VIỆT:\n${scene.finalPrompt.translation}\n\n`;
          content += `BẢN DỊCH TIẾNG TRUNG:\n${scene.finalPrompt.chinesePrompt}\n\n`;
          content += `--------------------------------------------------\n\n`;
        }
      });
      content += `==================================================\n\n`;
    });
    
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Prompts_${screenplay.overallPlot.slice(0, 20)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const reset = () => {
    setStep(1);
    setIdea('');
    setSuggestions([]);
    setScreenplay(null);
    setActiveEpisodeId(null);
  };

  const handleAddScene = (index?: number) => {
    if (!screenplay || activeEpisodeId === null) return;
    const newScene = {
      id: "scene-" + Date.now(),
      description: "",
      characters: [],
      loading: false,
      progress: 0
    };

    const updatedEpisodes = screenplay.episodes.map(ep => {
      if (ep.id === activeEpisodeId) {
        const newScenes = [...ep.scenes];
        if (typeof index === 'number') {
          newScenes.splice(index + 1, 0, newScene);
        } else {
          newScenes.push(newScene);
        }
        return { ...ep, scenes: newScenes };
      }
      return ep;
    });
    setScreenplay({ ...screenplay, episodes: updatedEpisodes });
  };

  return (
    <div className="max-w-6xl mx-auto px-2 sm:px-4 py-4 sm:py-8">
      {/* Progress Stepper */}
      <div className="flex items-center justify-between mb-8 sm:mb-16 max-w-3xl mx-auto px-2">
        {[
          { n: 1, label: 'Ý tưởng', icon: Lightbulb },
          { n: 2, label: 'Kịch bản', icon: Clapperboard },
          { n: 3, label: 'Chia cảnh', icon: Scissors },
          { n: 4, label: 'Xuất Prompt', icon: Send }
        ].map((s) => (
          <div key={s.n} className="flex flex-col items-center relative flex-1">
            <div className={cn(
              "w-8 h-8 sm:w-12 sm:h-12 rounded-full flex items-center justify-center border-2 transition-all duration-500 z-10",
              step >= s.n ? "bg-luxury-gold border-luxury-gold text-white shadow-[0_0_20px_rgba(124,58,237,0.2)]" : "bg-slate-100 border-slate-200 text-slate-300"
            )}>
              <s.icon className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </div>
            <span className={cn(
              "text-[7px] sm:text-[10px] font-bold uppercase tracking-[0.1em] sm:tracking-[0.2em] mt-2 sm:mt-4 text-center",
              step >= s.n ? "text-luxury-gold" : "text-slate-300"
            )}>{s.label}</span>
            {s.n < 4 && (
              <div className={cn(
                "absolute top-4 sm:top-6 left-[50%] w-full h-[1px] -z-0",
                step > s.n ? "bg-luxury-gold/30" : "bg-slate-100"
              )} />
            )}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {/* STEP 1: IDEA GENERATOR */}
        {step === 1 && (
          <motion.div
            key="step1"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="max-w-2xl mx-auto space-y-8 sm:space-y-12"
          >
            <div className="relative overflow-hidden p-6 sm:p-8 bg-luxury-purple-light border border-white/5 shadow-2xl shadow-black/50 rounded-[1.5rem] sm:rounded-[2rem]">
              <div className="flex justify-between items-start mb-8 sm:mb-10">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="p-3 sm:p-4 bg-luxury-gold/5 rounded-2xl border border-luxury-gold/10">
                    <Lightbulb className="w-5 h-5 sm:w-6 sm:h-6 text-luxury-gold" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-serif text-white font-bold tracking-tight">Khởi tạo ý tưởng</h2>
                    <p className="text-luxury-gold/60 text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] sm:tracking-[0.3em]">Bước 1: Khởi tạo Ý tưởng</p>
                  </div>
                </div>
                {screenplay && (
                  <button onClick={() => setStep(2)} className="p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                    <ArrowRight className="w-5 h-5 text-luxury-gold" />
                  </button>
                )}
              </div>

              <div className="space-y-8">
                <div>
                  <label className="luxury-label">
                    Nhập ý tưởng sơ khai của bạn
                  </label>
                  <textarea 
                    value={idea}
                    onChange={(e) => setIdea(e.target.value)}
                    placeholder="Ví dụ: Một sát thủ gác kiếm bị truy đuổi..."
                    rows={4}
                    className="input-field resize-none mb-8"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                    <div>
                      <label className="luxury-label">Số tập phim</label>
                      <div className="flex items-center bg-black/40 border border-white/10 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-luxury-gold/20 focus-within:border-luxury-gold transition-all h-[52px] px-4">
                        <input 
                          type="number"
                          value={numEpisodes || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '') setNumEpisodes(0);
                            else setNumEpisodes(parseInt(val) || 0);
                          }}
                          onBlur={() => {
                            if (!numEpisodes || numEpisodes < 1) setNumEpisodes(1);
                          }}
                          className="flex-1 bg-transparent border-none text-left focus:ring-0 p-0 text-white font-bold text-sm min-w-0"
                        />
                        <div className="flex items-center gap-1 ml-2">
                          <button 
                            onClick={() => setNumEpisodes(Math.max(1, numEpisodes - 1))}
                            className="p-2 bg-white/5 hover:bg-white/10 rounded-lg text-luxury-gold/60 hover:text-luxury-gold transition-all active:scale-90 shadow-sm"
                            type="button"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <button 
                            onClick={() => setNumEpisodes(numEpisodes + 1)}
                            className="p-2 bg-white/5 hover:bg-white/10 rounded-lg text-luxury-gold/60 hover:text-luxury-gold transition-all active:scale-90 shadow-sm"
                            type="button"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="luxury-label">Số giây mỗi tập</label>
                      <div className="flex items-center bg-black/40 border border-white/10 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-luxury-gold/20 focus-within:border-luxury-gold transition-all h-[52px] px-4">
                        <input 
                          type="number"
                          value={durationPerEpisode || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '') setDurationPerEpisode(0);
                            else setDurationPerEpisode(parseInt(val) || 0);
                          }}
                          onBlur={() => {
                            if (!durationPerEpisode || durationPerEpisode < 12) setDurationPerEpisode(12);
                          }}
                          className="flex-1 bg-transparent border-none text-left focus:ring-0 p-0 text-white font-bold text-sm min-w-0"
                        />
                        <div className="flex items-center gap-1 ml-2">
                          <button 
                            onClick={() => setDurationPerEpisode(Math.max(12, durationPerEpisode - 12))}
                            className="p-2 bg-white/5 hover:bg-white/10 rounded-lg text-luxury-gold/60 hover:text-luxury-gold transition-all active:scale-90 shadow-sm"
                            type="button"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <button 
                            onClick={() => setDurationPerEpisode(durationPerEpisode + 12)}
                            className="p-2 bg-white/5 hover:bg-white/10 rounded-lg text-luxury-gold/60 hover:text-luxury-gold transition-all active:scale-90 shadow-sm"
                            type="button"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                  <button
                    onClick={handleSuggestIdeas}
                    disabled={loading}
                    className="btn-secondary flex-1 py-4 sm:py-3"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                        <span>Loading.....</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
                        <span>GỢI Ý Ý TƯỞNG</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleGenerateScreenplay}
                    disabled={loading || !idea}
                    className="btn-primary flex-1 py-4 sm:py-3"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                        <span>Loading.....</span>
                      </>
                    ) : (
                      <>
                        <span>TIẾP THEO</span>
                        <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {suggestions.length > 0 && (
              <div className="grid grid-cols-1 gap-4">
                <h3 className="luxury-label ml-1">Xu hướng hành động hot</h3>
                {suggestions.map((s, i) => (
                  <motion.button
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.1 }}
                    key={i}
                    onClick={() => setIdea(s.description)}
                    className="text-left p-6 bg-luxury-purple-light border border-white/5 rounded-2xl hover:border-luxury-gold/50 hover:bg-luxury-gold/5 transition-all group shadow-sm"
                  >
                    <h4 className="font-serif text-lg text-white mb-2 group-hover:text-luxury-gold transition-colors">{s.title}</h4>
                    <p className="text-white/40 text-xs leading-relaxed font-light">{s.description}</p>
                  </motion.button>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {/* STEP 2: SCREENPLAY */}
        {step === 2 && screenplay && (
          <motion.div
            key="step2"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-8 sm:space-y-12"
          >
            <div className="relative overflow-hidden p-6 sm:p-8 bg-luxury-purple-light border border-white/5 shadow-2xl shadow-black/50 rounded-[1.5rem] sm:rounded-[2rem]">
              <div className="flex justify-between items-start mb-8 sm:mb-12">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="p-3 sm:p-4 bg-luxury-gold/5 rounded-2xl border border-luxury-gold/10">
                    <Clapperboard className="w-5 h-5 sm:w-6 sm:h-6 text-luxury-gold" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-serif text-white font-bold tracking-tight">Kịch bản phân tập</h2>
                    <p className="text-luxury-gold/60 text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] sm:tracking-[0.3em]">Bước 2: Soạn thảo Kịch bản</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setStep(1)} className="p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                    <ArrowLeft className="w-5 h-5 text-luxury-gold" />
                  </button>
                  {screenplay.episodes.some(e => e.scenes.length > 0) && (
                    <button onClick={() => setStep(3)} className="p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                      <ArrowRight className="w-5 h-5 text-luxury-gold" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-10">
                <div>
                  <label className="luxury-label">Cốt truyện tổng thể</label>
                  <textarea 
                    value={screenplay.overallPlot}
                    onChange={(e) => updateOverallPlot(e.target.value)}
                    rows={4}
                    className="input-field resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(['storytelling', 'action-drama', 'hardcore'] as const).map((level) => (
                    <button
                      key={level}
                      onClick={() => updateIntensityLevel(level)}
                      className={cn(
                        "p-6 rounded-2xl border transition-all text-left group",
                        screenplay.intensityLevel === level 
                          ? "bg-luxury-gold/5 border-luxury-gold shadow-sm" 
                          : "bg-black/20 border-white/5 hover:border-white/10"
                      )}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <Zap className={cn(
                          "w-5 h-5",
                          screenplay.intensityLevel === level ? "text-luxury-gold" : "text-white/20"
                        )} />
                        {screenplay.intensityLevel === level && (
                          <div className="w-2 h-2 rounded-full bg-luxury-gold animate-pulse" />
                        )}
                      </div>
                      <p className={cn(
                        "text-[10px] font-bold uppercase tracking-widest mb-1",
                        screenplay.intensityLevel === level ? "text-luxury-gold" : "text-white/40"
                      )}>
                        {level === 'storytelling' ? 'Bình thường' : level === 'action-drama' ? 'Kịch tính' : 'Hardcore'}
                      </p>
                      <p className="text-xs text-white/60 font-light leading-relaxed">
                        {level === 'storytelling' ? 'Tập trung vào đối thoại và cảm xúc.' : level === 'action-drama' ? 'Cân bằng giữa cốt truyện và hành động.' : 'Hành động dồn dập, nhịp độ cực nhanh.'}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="space-y-6">
                  <label className="luxury-label">Danh sách tập phim</label>
                  <div className="grid grid-cols-1 gap-4">
                    {screenplay.episodes.map((ep) => (
                      <div key={ep.id} className="bg-black/20 border border-white/5 rounded-3xl p-6 sm:p-8 hover:border-luxury-gold/40 transition-all group shadow-sm">
                        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
                          <div className="flex-1 space-y-4 sm:space-y-6">
                            <div className="flex items-center gap-3 sm:gap-4">
                              <span className="text-3xl sm:text-4xl font-serif font-bold text-luxury-gold/10">0{ep.id}</span>
                              <input 
                                value={ep.title}
                                onChange={(e) => updateEpisode(ep.id, 'title', e.target.value)}
                                className="bg-transparent border-none text-lg sm:text-xl font-serif font-bold text-white focus:ring-0 p-0 w-full"
                                placeholder="Tiêu đề tập..."
                              />
                            </div>
                            <textarea 
                              value={ep.summary}
                              onChange={(e) => updateEpisode(ep.id, 'summary', e.target.value)}
                              rows={3}
                              className="bg-transparent border-none text-sm text-white/60 focus:ring-0 p-0 w-full resize-none font-bold leading-relaxed"
                              placeholder="Tóm tắt nội dung tập này..."
                            />
                          </div>
                          <div className="lg:w-48 flex flex-col sm:flex-row lg:flex-col justify-between items-start sm:items-center lg:items-end gap-4">
                            <div className="flex items-center gap-2 bg-black/40 px-3 py-2 rounded-xl border border-white/10 w-full sm:w-auto">
                              <Clock className="w-3 h-3 text-luxury-gold" />
                              <input 
                                type="number"
                                value={ep.duration || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === '') updateEpisode(ep.id, 'duration', 0);
                                  else updateEpisode(ep.id, 'duration', parseInt(val) || 0);
                                }}
                                onBlur={() => {
                                  if (!ep.duration || ep.duration < 12) updateEpisode(ep.id, 'duration', 12);
                                }}
                                className="bg-transparent border-none text-xs font-black text-luxury-gold focus:ring-0 p-0 w-8 text-left min-w-0"
                              />
                              <div className="flex items-center gap-1">
                                <button 
                                  onClick={() => updateEpisode(ep.id, 'duration', Math.max(12, ep.duration - 12))}
                                  className="p-1 hover:bg-white/10 rounded text-luxury-gold/60 hover:text-luxury-gold transition-all active:scale-90"
                                  type="button"
                                >
                                  <Minus className="w-2.5 h-2.5" />
                                </button>
                                <button 
                                  onClick={() => updateEpisode(ep.id, 'duration', ep.duration + 12)}
                                  className="p-1 hover:bg-white/10 rounded text-luxury-gold/60 hover:text-luxury-gold transition-all active:scale-90"
                                  type="button"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                </button>
                              </div>
                              <span className="text-[10px] font-black text-luxury-gold/60 uppercase tracking-widest">Giây</span>
                            </div>
                              <button 
                                onClick={() => handleBreakdown(ep.id)}
                                disabled={loading}
                                className="btn-primary w-full py-4 sm:py-3"
                              >
                                {loading && activeEpisodeId === ep.id ? (
                                  <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>Loading.....</span>
                                  </>
                                ) : (
                                  <>
                                    <Scissors className="w-4 h-4" />
                                    <span>CHIA CẢNH</span>
                                  </>
                                )}
                              </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* STEP 3: SCENE BREAKDOWN */}
        {step === 3 && screenplay && activeEpisodeId !== null && (
          <motion.div
            key="step3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-8 sm:space-y-12"
          >
            <div className="relative overflow-hidden p-6 sm:p-8 bg-luxury-purple-light border border-white/5 shadow-2xl shadow-black/50 rounded-[1.5rem] sm:rounded-[2rem]">
              <div className="flex flex-col lg:flex-row justify-between items-start gap-6 mb-8 sm:mb-12">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="p-3 sm:p-4 bg-luxury-gold/5 rounded-2xl border border-luxury-gold/10">
                    <Scissors className="w-5 h-5 sm:w-6 sm:h-6 text-luxury-gold" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-serif text-white font-bold tracking-tight">Chia cảnh chi tiết</h2>
                    <p className="text-luxury-gold/60 text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] sm:tracking-[0.3em]">Bước 3: Phân cảnh Chi tiết — Tập {activeEpisodeId}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full lg:w-auto">
                  <div className="flex gap-2 mr-auto lg:mr-0">
                    <button onClick={() => setStep(2)} className="p-2.5 sm:p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                      <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5 text-luxury-gold" />
                    </button>
                    {screenplay.episodes.some(e => e.scenes.some(s => s.finalPrompt)) && (
                      <button onClick={() => setStep(4)} className="p-2.5 sm:p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                        <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-luxury-gold" />
                      </button>
                    )}
                  </div>
                  <button 
                    onClick={handleExportAll}
                    disabled={loading}
                    className="btn-secondary px-4 sm:px-6 py-2.5 sm:py-3 text-[10px] sm:text-xs flex-1 sm:flex-none"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
                        <span>Loading.....</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        <span>TẠO TẤT CẢ</span>
                      </>
                    )}
                  </button>
                  <button onClick={() => setStep(4)} className="btn-primary px-4 sm:px-6 py-2.5 sm:py-3 text-[10px] sm:text-xs flex-1 sm:flex-none">
                    XEM TỔNG HỢP
                  </button>
                </div>
              </div>

              <div className="space-y-10">
                {screenplay.episodes.find(e => e.id === activeEpisodeId)?.scenes.map((scene, idx) => (
                  <div key={scene.id} className="py-8 sm:py-12 border-b border-white/5 last:border-0 space-y-8 sm:space-y-10 group transition-all">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
                      <div className="flex items-center gap-3 sm:gap-4">
                        <span className="w-8 h-8 sm:w-10 sm:h-10 bg-luxury-gold text-white rounded-full flex items-center justify-center text-[10px] sm:text-xs font-black shadow-lg shadow-luxury-gold/20">
                          {idx + 1}
                        </span>
                        <h3 className="text-base sm:text-lg font-serif font-bold text-white tracking-tight">Cảnh quay chi tiết</h3>
                      </div>
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6 w-full sm:w-auto">
                        <div className="flex flex-wrap gap-2 sm:gap-3 items-center">
                          <span className="text-[8px] sm:text-[9px] font-black text-white/40 uppercase tracking-[0.2em]">Nhân vật:</span>
                          {scene.characters && scene.characters.length > 0 ? (
                            scene.characters.map(char => (
                              <div 
                                key={char.id} 
                                className={cn(
                                  "flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-1.5 sm:py-2 rounded-2xl border transition-all relative overflow-hidden",
                                  char.useCameoOutfit 
                                    ? "bg-luxury-gold/5 border-luxury-gold/40" 
                                    : "bg-black/20 border-white/5 opacity-80"
                                )}
                              >
                                {char.isMain && (
                                  <div className="absolute top-0 right-0 px-1.5 py-0.5 bg-luxury-gold text-[5px] sm:text-[6px] font-black text-white rounded-bl-lg uppercase tracking-widest">
                                    Main
                                  </div>
                                )}
                                <div className={cn("w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0", char.color)} />
                                <div className="flex flex-col">
                                  <span className="text-[9px] sm:text-[10px] font-black text-white whitespace-nowrap">{char.name}</span>
                                  <span className="text-[6px] sm:text-[7px] font-black text-luxury-gold uppercase tracking-widest">
                                    {char.isMain ? 'Nhân vật chính' : 'Nhân vật phụ'}
                                  </span>
                                </div>
                                <div className="w-px h-3 sm:h-4 bg-white/10 mx-0.5 sm:mx-1 shrink-0" />
                                <div className="flex items-center gap-1.5 sm:gap-2">
                                  <button 
                                    onClick={() => toggleCharacterGender(activeEpisodeId, scene.id, char.id)}
                                    className={cn(
                                      "px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg text-[7px] sm:text-[8px] font-black uppercase tracking-widest transition-all border",
                                      char.gender === 'male' 
                                        ? "bg-blue-900/40 text-blue-400 border-blue-800/40" 
                                        : "bg-rose-900/40 text-rose-400 border-rose-800/40"
                                    )}
                                  >
                                    {char.gender === 'male' ? 'NAM' : 'NỮ'}
                                  </button>
                                  <button 
                                    onClick={() => toggleCharacterCameoOutfit(activeEpisodeId, scene.id, char.id)}
                                    className={cn(
                                      "flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg text-[7px] sm:text-[8px] font-black uppercase tracking-widest transition-all border",
                                      char.useCameoOutfit 
                                        ? "bg-luxury-gold text-white border-luxury-gold shadow-sm" 
                                        : "bg-white/5 text-white/40 border-white/10"
                                    )}
                                  >
                                    {char.useCameoOutfit ? (
                                      <>
                                        <ZapIcon className="w-2 sm:w-2.5 h-2 sm:h-2.5 fill-current" />
                                        CAMEO
                                      </>
                                    ) : (
                                      <>
                                        <Shirt className="w-2 sm:w-2.5 h-2 sm:h-2.5" />
                                        Gốc
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            ))
                          ) : (
                            <button 
                              onClick={() => {
                                const detected = detectCharacters(scene.description);
                                if (detected.length > 0) {
                                  const updatedEpisodes = screenplay.episodes.map(ep => 
                                    ep.id === activeEpisodeId ? {
                                      ...ep,
                                      scenes: ep.scenes.map(s => s.id === scene.id ? { ...s, characters: detected } : s)
                                    } : ep
                                  );
                                  setScreenplay({ ...screenplay, episodes: updatedEpisodes });
                                }
                              }}
                              className="text-[8px] sm:text-[9px] font-black text-luxury-gold uppercase tracking-widest hover:underline"
                            >
                              Quét nhân vật
                            </button>
                          )}
                        </div>
                        <div className="flex gap-2 ml-auto sm:ml-0">
                          <button 
                            onClick={() => {
                              const textarea = document.getElementById(`scene-desc-${scene.id}`);
                              if (textarea) textarea.focus();
                            }}
                            className="p-2 sm:p-3 hover:bg-white/5 rounded-xl text-white/40 hover:text-white transition-all border border-transparent hover:border-white/10"
                          >
                            <Edit3 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </button>
                          <button 
                            onClick={() => {
                              if (!screenplay || activeEpisodeId === null) return;
                              const updatedEpisodes = screenplay.episodes.map(ep => 
                                ep.id === activeEpisodeId ? {
                                  ...ep,
                                  scenes: ep.scenes.filter(s => s.id !== scene.id)
                                } : ep
                              );
                              setScreenplay({ ...screenplay, episodes: updatedEpisodes });
                            }}
                            className="p-2 sm:p-3 hover:bg-white/5 rounded-xl text-white/40 hover:text-rose-500 transition-all border border-transparent hover:border-white/10"
                          >
                            <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 sm:gap-10">
                      <div className="space-y-4 sm:space-y-6">
                        <label className="luxury-label">Mô tả hành động & bối cảnh</label>
                        <textarea 
                          id={`scene-desc-${scene.id}`}
                          value={scene.description}
                          onChange={(e) => {
                            const newDesc = e.target.value;
                            const updatedEpisodes = screenplay.episodes.map(ep => 
                              ep.id === activeEpisodeId ? {
                                ...ep,
                                scenes: ep.scenes.map(s => {
                                  if (s.id === scene.id) {
                                    const detected = detectCharacters(newDesc, s.characters);
                                    return { ...s, description: newDesc, characters: detected };
                                  }
                                  return s;
                                })
                              } : ep
                            );
                            setScreenplay({ ...screenplay, episodes: updatedEpisodes });
                          }}
                          className="input-field h-[150px] sm:h-[200px] resize-none font-light leading-relaxed"
                        />
                        <button 
                          onClick={() => handleGeneratePrompt(activeEpisodeId, scene.id)}
                          disabled={scene.loading}
                          className="w-full py-4 sm:py-5 text-xs sm:text-sm bg-luxury-gold hover:bg-red-600 disabled:bg-luxury-gold/20 text-white font-black uppercase tracking-[0.2em] sm:tracking-[0.3em] rounded-2xl transition-all flex items-center justify-center gap-2 sm:gap-3 shadow-lg shadow-luxury-gold/20"
                        >
                          {scene.loading ? (
                            <>
                              <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                              <span>Loading.....</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
                              <span>TẠO PROMPT</span>
                            </>
                          )}
                        </button>

                        <button 
                          onClick={() => handleAddScene(idx)}
                          className="w-full py-3 sm:py-4 mt-2 sm:mt-4 border-2 border-dashed border-white/5 rounded-2xl flex items-center justify-center gap-2 text-white/20 hover:border-luxury-gold/50 hover:text-luxury-gold transition-all bg-black/20 group"
                        >
                          <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:scale-110 transition-transform" />
                          <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-widest">Thêm cảnh quay mới</span>
                        </button>
                      </div>

                      <div className="space-y-4 sm:space-y-6">
                        <div className="flex justify-between items-center">
                          <label className="luxury-label">Kết quả Prompt (AI Video)</label>
                          {scene.finalPrompt && (
                            <button 
                              onClick={() => copyToClipboard(scene.finalPrompt!.chinesePrompt, scene.id)}
                              className="flex items-center gap-2 text-[9px] sm:text-[10px] font-bold text-luxury-gold uppercase tracking-widest hover:text-white transition-colors"
                            >
                              {copied === scene.id ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                              {copied === scene.id ? 'ĐÃ COPY' : 'COPY PROMPT'}
                            </button>
                          )}
                        </div>
                        
                        <div className="relative">
                          {!scene.finalPrompt && !scene.loading && (
                            <div className="py-12 sm:py-20 flex flex-col items-center justify-center text-white/10 border border-white/5 rounded-3xl bg-black/20">
                              <Sparkle className="w-8 h-8 sm:w-12 sm:h-12 mb-3 sm:mb-4 opacity-30" />
                              <span className="text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] sm:tracking-[0.3em]">Chưa có prompt</span>
                            </div>
                          )}
                          {scene.loading && (
                            <div className="flex flex-col items-center justify-center bg-black/60 backdrop-blur-md z-10 overflow-hidden rounded-3xl min-h-[300px] sm:min-h-[400px] border border-luxury-gold/20">
                              <div className="relative z-20 flex flex-col items-center w-full px-6 sm:px-12">
                                <div className="relative mb-6 sm:mb-8">
                                  <Loader2 className="w-12 h-12 sm:w-16 sm:h-16 animate-spin text-luxury-gold opacity-20" />
                                  <div className="absolute inset-0 flex items-center justify-center">
                                    <span className="text-xs sm:text-sm font-black text-luxury-gold">
                                      {Math.round(scene.progress || 0)}%
                                    </span>
                                  </div>
                                </div>
                                
                                <h3 className="text-[10px] sm:text-xs font-black text-luxury-gold uppercase tracking-[0.3em] sm:tracking-[0.4em] mb-4 sm:mb-6 text-center leading-loose">
                                  HỆ THỐNG ĐANG VIẾT CÂU LỆNH<br/>
                                  <span className="text-[8px] sm:text-[10px] text-white/40">VUI LÒNG ĐỢI TRONG GIÂY LÁT...</span>
                                </h3>

                                {/* Progress Bar */}
                                <div className="w-full h-1 sm:h-1.5 bg-black/40 rounded-full overflow-hidden border border-white/10">
                                  <motion.div 
                                    className="h-full bg-gradient-to-r from-luxury-gold/40 via-luxury-gold to-luxury-gold/40"
                                    initial={{ width: 0 }}
                                    animate={{ width: `${scene.progress || 0}%` }}
                                    transition={{ duration: 0.3 }}
                                  />
                                </div>
                                
                                <div className="mt-3 sm:mt-4 flex justify-between w-full text-[7px] sm:text-[8px] font-black text-luxury-gold/40 uppercase tracking-widest">
                                  <span>KHỞI TẠO</span>
                                  <span>HOÀN THÀNH</span>
                                </div>
                              </div>
                            </div>
                          )}
                          {scene.finalPrompt && (
                            <div className="space-y-4 sm:space-y-6">
                              {/* English Prompt Box */}
                              <div className="bg-luxury-gold/5 border border-luxury-gold/20 p-4 sm:p-6 rounded-2xl">
                                <div className="flex justify-between items-center mb-3 sm:mb-4">
                                  <span className="text-[8px] sm:text-[9px] font-black text-luxury-gold uppercase tracking-widest block">PROMPT (ANH)</span>
                                  <div className="flex items-center gap-2">
                                    <button 
                                      onClick={() => setEditingPromptId(editingPromptId === `${scene.id}-en` ? null : `${scene.id}-en`)}
                                      className="text-luxury-gold/60 hover:text-luxury-gold transition-colors"
                                    >
                                      <Edit3 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => copyToClipboard(scene.finalPrompt!.prompt, scene.id + '-en')}
                                      className="text-luxury-gold/60 hover:text-luxury-gold transition-colors"
                                    >
                                      {copied === scene.id + '-en' ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                                    </button>
                                  </div>
                                </div>
                                {editingPromptId === `${scene.id}-en` ? (
                                  <textarea 
                                    value={scene.finalPrompt.prompt}
                                    onChange={(e) => updateFinalPrompt(activeEpisodeId!, scene.id, 'prompt', e.target.value)}
                                    onBlur={() => setEditingPromptId(null)}
                                    className="w-full bg-transparent border-none text-[10px] sm:text-xs font-mono font-bold text-luxury-gold leading-relaxed focus:ring-0 p-0 min-h-[100px] resize-none"
                                    autoFocus
                                  />
                                ) : (
                                  <p className="text-[10px] sm:text-xs font-mono font-bold text-luxury-gold leading-relaxed">
                                    {scene.finalPrompt.prompt}
                                  </p>
                                )}
                              </div>

                              {/* Vietnamese Translation Box */}
                              <div className="bg-black/20 border border-white/5 p-4 sm:p-6 rounded-2xl">
                                <div className="flex justify-between items-center mb-3 sm:mb-4">
                                  <span className="text-[8px] sm:text-[9px] font-black text-white/40 uppercase tracking-widest block">Bản dịch Việt</span>
                                  <div className="flex items-center gap-2">
                                    <button 
                                      onClick={() => setEditingPromptId(editingPromptId === `${scene.id}-vi` ? null : `${scene.id}-vi`)}
                                      className="text-white/40 hover:text-white transition-colors"
                                    >
                                      <Edit3 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => copyToClipboard(scene.finalPrompt!.translation, scene.id + '-vi')}
                                      className="text-white/40 hover:text-white transition-colors"
                                    >
                                      {copied === scene.id + '-vi' ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                                    </button>
                                  </div>
                                </div>
                                {editingPromptId === `${scene.id}-vi` ? (
                                  <div className="space-y-3">
                                    <textarea 
                                      value={scene.finalPrompt.translation}
                                      onChange={(e) => updateFinalPrompt(activeEpisodeId!, scene.id, 'translation', e.target.value)}
                                      className="w-full bg-transparent border-none text-[10px] sm:text-xs text-white/70 leading-relaxed italic font-bold focus:ring-0 p-0 min-h-[80px] resize-none"
                                      autoFocus
                                    />
                                    <button 
                                      onClick={() => handleUpdatePromptsFromTranslation(activeEpisodeId!, scene.id, scene.finalPrompt!.translation)}
                                      disabled={isUpdatingPrompts}
                                      className="flex items-center gap-2 px-3 py-1.5 bg-luxury-gold/20 text-luxury-gold rounded-lg text-[8px] font-black uppercase tracking-widest hover:bg-luxury-gold/30 transition-all"
                                    >
                                      {isUpdatingPrompts ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                                      Cập nhật Prompt khác
                                    </button>
                                  </div>
                                ) : (
                                  <p className="text-[10px] sm:text-xs text-white/70 leading-relaxed italic font-bold">
                                    {scene.finalPrompt.translation}
                                  </p>
                                )}
                              </div>

                              {/* Chinese Prompt Box */}
                              <div className="bg-luxury-gold/5 border border-luxury-gold/20 p-4 sm:p-6 rounded-2xl">
                                <div className="flex justify-between items-center mb-3 sm:mb-4">
                                  <span className="text-[8px] sm:text-[9px] font-black text-luxury-gold uppercase tracking-widest block">Bản dịch Trung (AI Video)</span>
                                  <div className="flex items-center gap-2">
                                    <button 
                                      onClick={() => setEditingPromptId(editingPromptId === `${scene.id}-zh` ? null : `${scene.id}-zh`)}
                                      className="text-luxury-gold/60 hover:text-luxury-gold transition-colors"
                                    >
                                      <Edit3 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => copyToClipboard(scene.finalPrompt!.chinesePrompt, scene.id + '-zh')}
                                      className="text-luxury-gold/60 hover:text-luxury-gold transition-colors"
                                    >
                                      {copied === scene.id + '-zh' ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                                    </button>
                                  </div>
                                </div>
                                {editingPromptId === `${scene.id}-zh` ? (
                                  <textarea 
                                    value={scene.finalPrompt.chinesePrompt}
                                    onChange={(e) => updateFinalPrompt(activeEpisodeId!, scene.id, 'chinesePrompt', e.target.value)}
                                    onBlur={() => setEditingPromptId(null)}
                                    className="w-full bg-transparent border-none text-[10px] sm:text-xs text-white/70 leading-relaxed font-bold focus:ring-0 p-0 min-h-[80px] resize-none"
                                    autoFocus
                                  />
                                ) : (
                                  <p className="text-[10px] sm:text-xs text-white/70 leading-relaxed font-bold">
                                    {scene.finalPrompt.chinesePrompt}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <button 
                  onClick={() => handleAddScene()}
                  className="w-full border-2 border-dashed border-white/5 rounded-[2rem] sm:rounded-[2.5rem] p-8 sm:p-12 flex flex-col items-center justify-center text-white/10 hover:border-luxury-gold/50 hover:text-luxury-gold transition-all bg-black/20"
                >
                  <Plus className="w-8 h-8 sm:w-10 sm:h-10 mb-3 sm:mb-4" />
                  <span className="text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] sm:tracking-[0.4em]">Thêm cảnh quay mới</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* STEP 4: FINAL PROMPT OUTPUT */}
        {step === 4 && screenplay && (
          <motion.div
            key="step4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-8 sm:space-y-12"
          >
            <div className="relative overflow-hidden p-6 sm:p-8 bg-luxury-purple-light border border-white/5 shadow-2xl shadow-black/50 rounded-[1.5rem] sm:rounded-[2rem]">
              <div className="flex flex-col sm:flex-row justify-between items-start gap-6 mb-8 sm:mb-12">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="p-3 sm:p-4 bg-luxury-gold/5 rounded-2xl border border-luxury-gold/10">
                    <Send className="w-5 h-5 sm:w-6 sm:h-6 text-luxury-gold" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-serif text-white font-bold tracking-tight">Xuất Prompt Điện Ảnh</h2>
                    <p className="text-luxury-gold/60 text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] sm:tracking-[0.3em]">Bước 4: Kết quả Prompt Cuối cùng</p>
                  </div>
                </div>
                <div className="flex gap-2 sm:gap-3 w-full sm:w-auto justify-end">
                  <button onClick={() => setStep(3)} className="p-2.5 sm:p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                    <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5 text-luxury-gold" />
                  </button>
                  <button onClick={reset} className="p-2.5 sm:p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                    <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5 text-luxury-gold" />
                  </button>
                  <button 
                    onClick={handleDownloadAll}
                    className="btn-secondary px-4 sm:px-6 py-2.5 sm:py-3 text-[10px] sm:text-xs flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    TẢI XUỐNG TẤT CẢ
                  </button>
                </div>
              </div>

              <div className="space-y-12 sm:space-y-16">
                {screenplay.episodes.map((ep) => (
                   ep.scenes.some(s => s.finalPrompt) && (
                    <div key={ep.id} className="space-y-8 sm:space-y-10">
                      <div className="flex items-center gap-4 sm:gap-6">
                        <div className="h-px bg-white/5 flex-1" />
                        <h3 className="text-[9px] sm:text-[11px] font-black text-luxury-gold uppercase tracking-[0.2em] sm:tracking-[0.4em] text-center">Tập {ep.id}: {ep.title}</h3>
                        <div className="h-px bg-white/5 flex-1" />
                      </div>
                      
                      <div className="grid grid-cols-1 gap-8 sm:gap-10">
                        {ep.scenes.map((scene, idx) => (
                          scene.finalPrompt && (
                            <div key={scene.id} className="space-y-4 sm:space-y-6">
                              <div className="flex items-center gap-2 sm:gap-3 mb-1 sm:mb-2">
                                <span className="text-[8px] sm:text-[10px] font-black text-luxury-gold uppercase tracking-[0.2em] sm:tracking-[0.3em]">Cảnh {idx + 1}</span>
                                <div className="h-px bg-luxury-gold/20 flex-1" />
                              </div>
                              
                              <div className="space-y-6 sm:space-y-8">
                                {/* English Prompt Box */}
                                <div className="bg-luxury-gold/5 border border-luxury-gold/20 p-5 sm:p-8 rounded-[1.2rem] sm:rounded-[1.5rem] group/box hover:border-luxury-gold/40 transition-all">
                                  <div className="flex justify-between items-center mb-3 sm:mb-4">
                                    <label className="luxury-label mb-0 text-luxury-gold/60 text-[9px] sm:text-[11px]">Prompt Tiếng Anh</label>
                                    <div className="flex items-center gap-2">
                                      <button 
                                        onClick={() => setEditingPromptId(editingPromptId === `${scene.id}-final-en` ? null : `${scene.id}-final-en`)}
                                        className="text-luxury-gold/40 hover:text-luxury-gold transition-colors"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button 
                                        onClick={() => copyToClipboard(scene.finalPrompt!.prompt, scene.id + '-final-en')}
                                        className="text-luxury-gold/40 hover:text-luxury-gold transition-colors"
                                      >
                                        {copied === scene.id + '-final-en' ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                                      </button>
                                    </div>
                                  </div>
                                  {editingPromptId === `${scene.id}-final-en` ? (
                                    <textarea 
                                      value={scene.finalPrompt.prompt}
                                      onChange={(e) => updateFinalPrompt(ep.id, scene.id, 'prompt', e.target.value)}
                                      onBlur={() => setEditingPromptId(null)}
                                      className="w-full bg-transparent border-none font-mono text-[10px] sm:text-xs font-bold text-luxury-gold leading-relaxed focus:ring-0 p-0 min-h-[150px] resize-none"
                                      autoFocus
                                    />
                                  ) : (
                                    <pre className="whitespace-pre-wrap font-mono text-[10px] sm:text-xs font-bold text-luxury-gold leading-relaxed max-h-[200px] sm:max-h-[220px] overflow-y-auto custom-scrollbar">
                                      {scene.finalPrompt.prompt}
                                    </pre>
                                  )}
                                </div>

                                {/* Vietnamese Translation Box */}
                                <div className="bg-black/20 border border-white/5 p-5 sm:p-8 rounded-[1.2rem] sm:rounded-[1.5rem] group/box hover:border-white/10 transition-all">
                                  <div className="flex justify-between items-center mb-3 sm:mb-4">
                                    <label className="luxury-label mb-0 text-white/40 text-[9px] sm:text-[11px]">Bản dịch Tiếng Việt</label>
                                    <div className="flex items-center gap-2">
                                      <button 
                                        onClick={() => setEditingPromptId(editingPromptId === `${scene.id}-final-vi` ? null : `${scene.id}-final-vi`)}
                                        className="text-white/20 hover:text-white transition-colors"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button 
                                        onClick={() => copyToClipboard(scene.finalPrompt!.translation, scene.id + '-final-vi')}
                                        className="text-white/20 hover:text-white transition-colors"
                                      >
                                        {copied === scene.id + '-final-vi' ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                                      </button>
                                    </div>
                                  </div>
                                  {editingPromptId === `${scene.id}-final-vi` ? (
                                    <div className="space-y-3">
                                      <textarea 
                                        value={scene.finalPrompt.translation}
                                        onChange={(e) => updateFinalPrompt(ep.id, scene.id, 'translation', e.target.value)}
                                        className="w-full bg-transparent border-none text-xs sm:text-sm text-white/70 leading-relaxed font-bold italic focus:ring-0 p-0 min-h-[120px] resize-none"
                                        autoFocus
                                      />
                                      <button 
                                        onClick={() => handleUpdatePromptsFromTranslation(ep.id, scene.id, scene.finalPrompt!.translation)}
                                        disabled={isUpdatingPrompts}
                                        className="flex items-center gap-2 px-3 py-1.5 bg-luxury-gold/20 text-luxury-gold rounded-lg text-[8px] font-black uppercase tracking-widest hover:bg-luxury-gold/30 transition-all"
                                      >
                                        {isUpdatingPrompts ? (
                                          <>
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                            <span>Loading.....</span>
                                          </>
                                        ) : (
                                          <>
                                            <Sparkles className="w-3 h-3" />
                                            <span>Cập nhật Prompt khác</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="text-xs sm:text-sm text-white/70 leading-relaxed font-bold italic max-h-[200px] sm:max-h-[220px] overflow-y-auto custom-scrollbar">
                                      {scene.finalPrompt.translation}
                                    </div>
                                  )}
                                </div>

                                {/* Chinese Prompt Box */}
                                <div className="bg-luxury-gold/5 border border-luxury-gold/20 p-5 sm:p-8 rounded-[1.2rem] sm:rounded-[1.5rem] group/box hover:border-luxury-gold/40 transition-all">
                                  <div className="flex justify-between items-center mb-3 sm:mb-4">
                                    <label className="luxury-label mb-0 text-luxury-gold/60 text-[9px] sm:text-[11px]">Bản dịch Tiếng Trung (AI Video)</label>
                                    <div className="flex items-center gap-2">
                                      <button 
                                        onClick={() => setEditingPromptId(editingPromptId === `${scene.id}-final-zh` ? null : `${scene.id}-final-zh`)}
                                        className="text-luxury-gold/40 hover:text-luxury-gold transition-colors"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button 
                                        onClick={() => copyToClipboard(scene.finalPrompt!.chinesePrompt, scene.id + '-final-zh')}
                                        className="text-luxury-gold/40 hover:text-luxury-gold transition-colors"
                                      >
                                        {copied === scene.id + '-final-zh' ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                                      </button>
                                    </div>
                                  </div>
                                  {editingPromptId === `${scene.id}-final-zh` ? (
                                    <textarea 
                                      value={scene.finalPrompt.chinesePrompt}
                                      onChange={(e) => updateFinalPrompt(ep.id, scene.id, 'chinesePrompt', e.target.value)}
                                      onBlur={() => setEditingPromptId(null)}
                                      className="w-full bg-transparent border-none text-xs sm:text-sm text-white/70 leading-relaxed font-bold focus:ring-0 p-0 min-h-[100px] resize-none"
                                      autoFocus
                                    />
                                  ) : (
                                    <div className="text-xs sm:text-sm text-white/70 leading-relaxed font-bold max-h-[120px] sm:max-h-[150px] overflow-y-auto custom-scrollbar">
                                      {scene.finalPrompt.chinesePrompt}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        ))}
                      </div>
                    </div>
                  )
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CinematicPromptModule;
