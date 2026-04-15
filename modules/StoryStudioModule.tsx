
import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  BookOpen, 
  Sparkles, 
  ChevronRight, 
  Loader2, 
  Clock, 
  History, 
  Send, 
  ArrowLeft, 
  ArrowRight,
  Zap, 
  Copy, 
  Check,
  RotateCcw,
  Plus,
  Minus,
  Film,
  Scissors,
  Edit3,
  Save,
  Trash2,
  Download
} from 'lucide-react';
import { suggestStoryIdea, developStoryScript, generateStoryPrompt } from '../services/promptService';
import { Scene, Character, StoryTheme, StoryScript, CinematicPrompt } from '../types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { loadState, saveState } from '../services/persistenceService';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const THEMES: { id: StoryTheme; label: string; icon: string }[] = [
  { id: 'ceo-reveal', label: 'Chủ tịch giả nghèo', icon: '👔' },
  { id: 'inspirational', label: 'Truyền cảm hứng', icon: '✨' },
  { id: 'emotional-family', label: 'Tình cảm gia đình', icon: '❤️' },
  { id: 'comedy', label: 'Hài hước/Troll', icon: '😂' },
  { id: 'culinary', label: 'Nấu ăn/ASMR', icon: '🍳' },
  { id: 'horror', label: 'Kinh dị/Bí ẩn', icon: '👻' },
  { id: 'historical', label: 'Xuyên không/Cổ trang', icon: '🎎' },
];

const CHARACTER_COLORS = [
  'bg-purple-600', 'bg-blue-500', 'bg-indigo-500', 'bg-emerald-500', 'bg-rose-500', 'bg-violet-500', 'bg-indigo-600', 'bg-cyan-500'
];

const MAIN_CHARACTER_NAMES = [
  'đình thược', 'ngân thơm', 'hà út', 'tuyết mai', 'sato', 'tuấn', 'thược', 'thơm', 'út', 'mai'
];

const detectCharacters = (text: string, existingCharacters: Character[] = []): Character[] => {
  const characters: Character[] = [...existingCharacters];
  const lowerText = text.toLowerCase();
  
  const regex = /(?:@(\d+)\s*\(([^)]+)\)|\[([^\]]+)\])/g;
  let match;
  let idCounter = characters.length + 1;
  
  while ((match = regex.exec(text)) !== null) {
    const id = match[1] || String(idCounter++);
    const name = (match[2] || match[3]).trim();
    
    const existing = characters.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (!existing) {
      addCharacter(name, id, characters);
    }
  }

  MAIN_CHARACTER_NAMES.forEach(mainName => {
    if (lowerText.includes(mainName)) {
      if (!characters.find(c => c.name.toLowerCase().includes(mainName))) {
        addCharacter(mainName, String(idCounter++), characters);
      }
    }
  });
  
  return characters;
};

const addCharacter = (name: string, id: string, characters: Character[]) => {
  const lowerName = name.toLowerCase();
  let gender: 'male' | 'female' = 'male';
  const femaleMarkers = ['thị', 'mai', 'lan', 'hồng', 'tuyết', 'ngọc', 'linh', 'trang', 'thảo', 'phương', 'hạnh', 'hiền', 'anh', 'nhi', 'vy', 'quỳnh', 'ngân', 'thom'];
  const maleMarkers = ['văn', 'tuấn', 'hùng', 'dũng', 'cường', 'minh', 'nam', 'sơn', 'hải', 'long', 'thành', 'trung', 'kiên', 'hoàng', 'huy', 'đức', 'việt', 'thược'];

  if (femaleMarkers.some(m => lowerName.includes(m)) && !maleMarkers.some(m => lowerName.includes(m))) gender = 'female';
  
  const isMain = MAIN_CHARACTER_NAMES.some(mainName => lowerName.includes(mainName));
  
  characters.push({
    id,
    name,
    gender,
    isMain,
    useCameoOutfit: true,
    color: CHARACTER_COLORS[characters.length % CHARACTER_COLORS.length]
  });
};

const StoryStudioModule: React.FC = () => {
  const [step, setStep] = useState(() => loadState('story_step', 1));
  const [loading, setLoading] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<StoryTheme>(() => loadState('story_selectedTheme', 'ceo-reveal' as const));
  const [storyIdea, setStoryIdea] = useState(() => loadState('story_storyIdea', ''));
  const [numEpisodes, setNumEpisodes] = useState(() => loadState('story_numEpisodes', 1));
  const [durationPerEpisode, setDurationPerEpisode] = useState(() => loadState('story_durationPerEpisode', 1));
  const [script, setScript] = useState<StoryScript | null>(() => loadState('story_script', null));
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [editingPromptId, setEditingPromptId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    saveState('story_step', step);
  }, [step]);

  useEffect(() => {
    saveState('story_selectedTheme', selectedTheme);
  }, [selectedTheme]);

  useEffect(() => {
    saveState('story_storyIdea', storyIdea);
  }, [storyIdea]);

  useEffect(() => {
    saveState('story_numEpisodes', numEpisodes);
  }, [numEpisodes]);

  useEffect(() => {
    saveState('story_durationPerEpisode', durationPerEpisode);
  }, [durationPerEpisode]);

  useEffect(() => {
    saveState('story_script', script);
  }, [script]);

  const handleSuggestIdea = async () => {
    setLoading(true);
    try {
      const idea = await suggestStoryIdea(selectedTheme);
      setStoryIdea(idea);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDevelopScript = async () => {
    if (!storyIdea) return;
    setLoading(true);
    try {
      const res = await developStoryScript(selectedTheme, storyIdea, numEpisodes, durationPerEpisode);
      
      // Auto detect characters for all scenes
      const episodesWithChars = res.episodes.map(ep => ({
        ...ep,
        scenes: ep.scenes.map((s, idx) => ({
          ...s,
          id: `story-scene-${Date.now()}-${ep.id}-${idx}`,
          characters: detectCharacters(s.description),
          loading: false,
          progress: 0
        }))
      }));

      setScript({ ...res, episodes: episodesWithChars });
      setStep(2);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePrompt = async (episodeId: number, sceneId: string) => {
    if (!script) return;
    const episode = script.episodes.find(e => e.id === episodeId);
    if (!episode) return;
    const scene = episode.scenes.find(s => s.id === sceneId);
    if (!scene) return;

    const updateScene = (updates: Partial<Scene>) => {
      setScript(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          episodes: prev.episodes.map(e => e.id === episodeId ? {
            ...e,
            scenes: e.scenes.map(s => s.id === sceneId ? { ...s, ...updates } : s)
          } : e)
        };
      });
    };

    updateScene({ loading: true, progress: 0 });

    try {
      const sceneIndex = episode.scenes.findIndex(s => s.id === sceneId);
      const isLastScene = episodeId === script.episodes.length && sceneIndex === episode.scenes.length - 1;
      
      let previousSceneDesc = undefined;
      let previousTechnicalPrompt = undefined;
      
      if (sceneIndex > 0) {
        const prevScene = episode.scenes[sceneIndex - 1];
        previousSceneDesc = prevScene.description;
        previousTechnicalPrompt = prevScene.finalPrompt?.prompt;
      }

      const context = `${script.title}\n${script.summary}\n\nTẬP ${episodeId}: ${episode.title}\n${episode.summary}`;

      const res = await generateStoryPrompt(
        scene.description,
        context,
        scene.characters || [],
        selectedTheme,
        previousSceneDesc,
        previousTechnicalPrompt,
        isLastScene
      );

      updateScene({ finalPrompt: res, loading: false, progress: 100 });
    } catch (error) {
      console.error(error);
      updateScene({ loading: false });
    }
  };

  const handleGenerateAll = async () => {
    if (!script) return;
    setLoading(true);
    try {
      for (const episode of script.episodes) {
        for (const scene of episode.scenes) {
          if (scene.finalPrompt) continue;
          await handleGeneratePrompt(episode.id, scene.id);
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadAll = () => {
    if (!script) return;
    
    let content = `PHIM: ${script.title}\n`;
    content += `TÓM TẮT: ${script.summary}\n\n`;
    
    script.episodes.forEach(ep => {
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
    a.download = `Prompts_${script.title.slice(0, 20)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const toggleCharacterCameo = (episodeId: number, sceneId: string, charId: string) => {
    setScript(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        episodes: prev.episodes.map(e => e.id === episodeId ? {
          ...e,
          scenes: e.scenes.map(s => s.id === sceneId ? {
            ...s,
            characters: s.characters?.map(c => c.id === charId ? { ...c, useCameoOutfit: !c.useCameoOutfit } : c)
          } : s)
        } : e)
      };
    });
  };

  const updateSceneDescription = (episodeId: number, sceneId: string, newDesc: string) => {
    setScript(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        episodes: prev.episodes.map(e => e.id === episodeId ? {
          ...e,
          scenes: e.scenes.map(s => s.id === sceneId ? { ...s, description: newDesc } : s)
        } : e)
      };
    });
  };

  const updateFinalPrompt = (episodeId: number, sceneId: string, field: keyof CinematicPrompt, value: string) => {
    setScript(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        episodes: prev.episodes.map(e => e.id === episodeId ? {
          ...e,
          scenes: e.scenes.map(s => s.id === sceneId && s.finalPrompt ? {
            ...s,
            finalPrompt: { ...s.finalPrompt, [field]: value }
          } : s)
        } : e)
      };
    });
  };

  const addSceneBetween = (episodeId: number, index: number) => {
    setScript(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        episodes: prev.episodes.map(e => {
          if (e.id !== episodeId) return e;
          const newScenes = [...e.scenes];
          const newScene: Scene = {
            id: `story-scene-${Date.now()}-added-${index}`,
            description: 'Mô tả cảnh mới tại đây...',
            characters: [],
            loading: false,
            progress: 0
          };
          newScenes.splice(index + 1, 0, newScene);
          return { ...e, scenes: newScenes };
        })
      };
    });
  };

  const deleteScene = (episodeId: number, sceneId: string) => {
    setScript(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        episodes: prev.episodes.map(e => {
          if (e.id !== episodeId) return e;
          return {
            ...e,
            scenes: e.scenes.filter(s => s.id !== sceneId)
          };
        })
      };
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div
            key="step1"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="max-w-4xl mx-auto space-y-8"
          >
            <div className="bg-luxury-purple-light border border-white/5 shadow-2xl shadow-black/50 rounded-[1.5rem] sm:rounded-[2rem] p-6 sm:p-8 relative overflow-hidden">
              <div className="flex justify-between items-start mb-10">
                <div className="flex items-center gap-4">
                  <div className="p-4 bg-luxury-gold/5 rounded-2xl border border-luxury-gold/10">
                    <Sparkles className="w-6 h-6 text-luxury-gold" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-serif text-white font-bold tracking-tight">Xưởng Truyện</h2>
                    <p className="text-luxury-gold/60 text-[10px] font-black uppercase tracking-[0.3em]">Kể chuyện Điện ảnh Đa chủ đề</p>
                  </div>
                </div>
                {script && (
                  <button onClick={() => setStep(2)} className="p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                    <ArrowRight className="w-5 h-5 text-luxury-gold" />
                  </button>
                )}
              </div>

              <div className="space-y-10">
                {/* Theme Selection */}
                <div>
                  <label className="luxury-label mb-4 block">Chọn chủ đề phim</label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {THEMES.map(theme => (
                      <button
                        key={theme.id}
                        onClick={() => setSelectedTheme(theme.id)}
                        className={cn(
                          "p-4 rounded-2xl border transition-all flex flex-col items-center gap-2 text-center group",
                          selectedTheme === theme.id 
                            ? "bg-luxury-gold/5 border-luxury-gold shadow-sm" 
                            : "bg-black/20 border-white/5 hover:border-white/10"
                        )}
                      >
                        <span className="text-2xl group-hover:scale-110 transition-transform">{theme.icon}</span>
                        <span className={cn(
                          "text-[10px] font-black uppercase tracking-wider",
                          selectedTheme === theme.id ? "text-luxury-gold" : "text-white/40"
                        )}>{theme.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Idea Input */}
                <div className="space-y-4">
                  <div className="flex justify-between items-end">
                    <label className="luxury-label">Ý tưởng kịch bản</label>
                    <button 
                      onClick={handleSuggestIdea}
                      disabled={loading}
                      className="flex items-center gap-2 text-[10px] font-black text-luxury-gold uppercase tracking-widest hover:text-white transition-colors mb-2"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Loading.....</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3 h-3" />
                          <span>AI Gợi ý ý tưởng</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="relative group">
                    <textarea 
                      value={storyIdea}
                      onChange={(e) => setStoryIdea(e.target.value)}
                      placeholder="Dán ý tưởng của bạn hoặc nhấn nút Gợi ý để AI viết giúp..."
                      rows={6}
                      className="input-field resize-none custom-scrollbar pr-12"
                    />
                    <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Edit3 className="w-4 h-4 text-luxury-gold/40" />
                    </div>
                  </div>
                </div>

                {/* Settings */}
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <label className="luxury-label">Số tập</label>
                    <div className="flex items-center bg-black/40 border border-white/10 rounded-2xl overflow-hidden h-[52px] px-4">
                      <input 
                        type="number"
                        value={numEpisodes}
                        onChange={(e) => setNumEpisodes(Math.max(1, parseInt(e.target.value) || 1))}
                        className="flex-1 bg-transparent border-none text-left focus:ring-0 p-0 text-white font-bold text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="luxury-label">Số phút mỗi tập</label>
                    <div className="flex items-center bg-black/40 border border-white/10 rounded-2xl overflow-hidden h-[52px] px-4">
                      <input 
                        type="number"
                        value={durationPerEpisode}
                        onChange={(e) => setDurationPerEpisode(Math.max(1, parseInt(e.target.value) || 1))}
                        className="flex-1 bg-transparent border-none text-left focus:ring-0 p-0 text-white font-bold text-sm"
                      />
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleDevelopScript}
                  disabled={loading || !storyIdea}
                  className="btn-primary w-full py-4"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Loading.....</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-5 h-5" />
                      <span>PHÁT TRIỂN KỊCH BẢN TRỌN GÓI</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {step === 2 && script && (
          <motion.div
            key="step2"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-8"
          >
            <div className="bg-luxury-purple-light border border-white/5 shadow-2xl shadow-black/50 rounded-[1.5rem] sm:rounded-[2rem] p-6 sm:p-8">
              <div className="flex justify-between items-start mb-10">
                <div className="flex items-center gap-4">
                  <div className="p-4 bg-luxury-gold/5 rounded-2xl border border-luxury-gold/10">
                    <Film className="w-6 h-6 text-luxury-gold" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-serif text-white font-bold tracking-tight">{script.title}</h2>
                    <p className="text-luxury-gold/60 text-[10px] font-black uppercase tracking-[0.3em]">
                      {THEMES.find(t => t.id === selectedTheme)?.label} • {script.episodes.length} Tập
                    </p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setStep(1)} className="p-3 hover:bg-white/5 rounded-2xl transition-colors border border-white/5">
                    <ArrowLeft className="w-5 h-5 text-luxury-gold" />
                  </button>
                  <button onClick={handleGenerateAll} disabled={loading} className="btn-secondary px-6">
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Loading.....</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" />
                        <span>TẠO TẤT CẢ PROMPT</span>
                      </>
                    )}
                  </button>
                  <button 
                    onClick={handleDownloadAll}
                    className="btn-secondary px-6 flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>TẢI XUỐNG</span>
                  </button>
                </div>
              </div>

              <div className="p-6 bg-black/20 rounded-2xl border border-white/5 mb-10">
                <p className="text-sm text-white/60 leading-relaxed font-medium italic">"{script.summary}"</p>
              </div>

              <div className="space-y-16">
                {script.episodes.map((episode) => (
                  <div key={episode.id} className="space-y-8">
                    <div className="flex items-center gap-4 border-b border-white/5 pb-4">
                      <span className="text-luxury-gold font-serif text-xl font-bold">Tập {episode.id}:</span>
                      <h3 className="text-xl text-white font-bold">{episode.title}</h3>
                    </div>
                    
                    <div className="grid gap-8">
                      {episode.scenes.map((scene, idx) => (
                        <React.Fragment key={scene.id}>
                          <div className="bg-luxury-purple-light border border-white/5 shadow-xl shadow-black/30 rounded-3xl p-8 hover:border-luxury-gold/40 transition-all group/scene relative">
                            <div className="flex justify-between items-start mb-6">
                              <div className="flex items-center gap-3">
                                <span className="w-8 h-8 bg-luxury-gold text-white rounded-full flex items-center justify-center text-[10px] font-black shadow-md shadow-luxury-gold/20">
                                  {idx + 1}
                                </span>
                                <h4 className="text-lg font-serif font-bold text-white">Cảnh {idx + 1}</h4>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="flex gap-2">
                                  {scene.characters?.map(char => (
                                    <button
                                      key={char.id}
                                      onClick={() => toggleCharacterCameo(episode.id, scene.id, char.id)}
                                      className={cn(
                                        "px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider transition-all border",
                                        char.useCameoOutfit 
                                          ? "bg-luxury-gold text-white border-luxury-gold shadow-sm" 
                                          : "bg-white/5 text-white/40 border-white/10"
                                      )}
                                    >
                                      {char.name} {char.useCameoOutfit ? '• CAMEO' : ''}
                                    </button>
                                  ))}
                                </div>
                                <button 
                                  onClick={() => deleteScene(episode.id, scene.id)}
                                  className="p-2 hover:bg-rose-900/40 rounded-lg transition-colors group/del"
                                >
                                  <Trash2 className="w-4 h-4 text-white/20 group-hover/del:text-rose-500" />
                                </button>
                              </div>
                            </div>

                          {/* Scene Description - Editable */}
                          <div className="mb-8 relative">
                            {editingSceneId === scene.id ? (
                              <div className="space-y-2">
                                <textarea 
                                  value={scene.description}
                                  onChange={(e) => updateSceneDescription(episode.id, scene.id, e.target.value)}
                                  className="input-field min-h-[100px] text-sm"
                                  autoFocus
                                />
                                <button 
                                  onClick={() => setEditingSceneId(null)}
                                  className="flex items-center gap-2 text-[10px] font-black text-luxury-gold uppercase tracking-widest"
                                >
                                  <Save className="w-3 h-3" /> Lưu thay đổi
                                </button>
                              </div>
                            ) : (
                              <div className="group/edit relative">
                                <p className="text-sm text-white/60 leading-relaxed pr-8">{scene.description}</p>
                                <button 
                                  onClick={() => setEditingSceneId(scene.id)}
                                  className="absolute top-0 right-0 p-2 opacity-0 group-hover/edit:opacity-100 transition-opacity hover:bg-white/5 rounded-lg"
                                >
                                  <Edit3 className="w-4 h-4 text-luxury-gold" />
                                </button>
                              </div>
                            )}
                          </div>

                          {scene.finalPrompt ? (
                            <div className="space-y-4 animate-fadeIn">
                              <div className="bg-luxury-gold/5 rounded-2xl p-6 border border-luxury-gold/10 relative">
                                <div className="flex justify-between items-center mb-4">
                                  <span className="text-[9px] font-black text-luxury-gold uppercase tracking-[0.2em]">Prompt Video AI (Tiếng Anh)</span>
                                  <div className="flex gap-2">
                                    <button 
                                      onClick={() => setEditingPromptId(editingPromptId === `${scene.id}-en` ? null : `${scene.id}-en`)}
                                      className="p-2 hover:bg-luxury-gold/10 rounded-lg transition-colors"
                                    >
                                      <Edit3 className="w-4 h-4 text-luxury-gold/60" />
                                    </button>
                                    <button 
                                      onClick={() => copyToClipboard(scene.finalPrompt!.prompt, `en-${scene.id}`)}
                                      className="p-2 hover:bg-luxury-gold/10 rounded-lg transition-colors"
                                    >
                                      {copied === `en-${scene.id}` ? <Check className="w-4 h-4 text-luxury-gold" /> : <Copy className="w-4 h-4 text-luxury-gold/60" />}
                                    </button>
                                  </div>
                                </div>
                                {editingPromptId === `${scene.id}-en` ? (
                                  <textarea 
                                    value={scene.finalPrompt.prompt}
                                    onChange={(e) => updateFinalPrompt(episode.id, scene.id, 'prompt', e.target.value)}
                                    className="w-full bg-transparent border-none text-xs text-white font-mono focus:ring-0 p-0 min-h-[80px]"
                                  />
                                ) : (
                                  <p className="text-xs text-white font-mono leading-relaxed">{scene.finalPrompt.prompt}</p>
                                )}
                              </div>

                              <div className="bg-black/20 rounded-2xl p-6 border border-white/5 relative">
                                <div className="flex justify-between items-center mb-4">
                                  <span className="text-[9px] font-black text-white/40 uppercase tracking-[0.2em]">Bản dịch Tiếng Việt</span>
                                  <div className="flex gap-2">
                                    <button 
                                      onClick={() => setEditingPromptId(editingPromptId === `${scene.id}-vi` ? null : `${scene.id}-vi`)}
                                      className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                                    >
                                      <Edit3 className="w-4 h-4 text-white/20" />
                                    </button>
                                    <button 
                                      onClick={() => copyToClipboard(scene.finalPrompt!.translation, `vi-${scene.id}`)}
                                      className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                                    >
                                      {copied === `vi-${scene.id}` ? <Check className="w-4 h-4 text-luxury-gold" /> : <Copy className="w-4 h-4 text-white/20" />}
                                    </button>
                                  </div>
                                </div>
                                {editingPromptId === `${scene.id}-vi` ? (
                                  <textarea 
                                    value={scene.finalPrompt.translation}
                                    onChange={(e) => updateFinalPrompt(episode.id, scene.id, 'translation', e.target.value)}
                                    className="w-full bg-transparent border-none text-xs text-white/50 focus:ring-0 p-0 min-h-[60px]"
                                  />
                                ) : (
                                  <p className="text-xs text-white/50 leading-relaxed">{scene.finalPrompt.translation}</p>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <button
                                onClick={() => handleGeneratePrompt(episode.id, scene.id)}
                                disabled={scene.loading}
                                className="w-full py-4 bg-black/20 hover:bg-black/30 border border-white/5 rounded-2xl flex items-center justify-center gap-3 transition-all group"
                              >
                                {scene.loading ? (
                                  <div className="flex flex-col items-center gap-2">
                                    <Loader2 className="w-5 h-5 animate-spin text-luxury-gold" />
                                    <span className="text-[10px] font-black text-luxury-gold uppercase tracking-widest">Loading..... {Math.round(scene.progress || 0)}%</span>
                                  </div>
                                ) : (
                                  <>
                                    <Zap className="w-4 h-4 text-luxury-gold group-hover:scale-110 transition-transform" />
                                    <span className="text-xs font-black text-white/40 group-hover:text-luxury-gold uppercase tracking-widest">Tạo Prompt Cảnh Quay</span>
                                  </>
                                )}
                              </button>

                              <button 
                                onClick={() => addSceneBetween(episode.id, idx)}
                                className="w-full py-4 border-2 border-dashed border-white/5 rounded-2xl flex items-center justify-center gap-2 text-white/20 hover:border-luxury-gold/30 hover:text-luxury-gold transition-all bg-black/20 group"
                              >
                                <Plus className="w-4 h-4 group-hover:scale-110 transition-transform" />
                                <span className="text-[9px] font-black uppercase tracking-widest">Thêm cảnh quay mới</span>
                              </button>
                            </div>
                          )}
                        </div>
                        
                        {/* Add Scene Button Between */}
                        <div className="flex justify-center -my-4 relative z-10">
                          <button
                            onClick={() => addSceneBetween(episode.id, idx)}
                            className="w-8 h-8 bg-luxury-purple-light border border-white/5 rounded-full flex items-center justify-center hover:border-luxury-gold hover:scale-110 transition-all group shadow-xl"
                            title="Thêm cảnh mới vào đây"
                          >
                            <Plus className="w-4 h-4 text-white/20 group-hover:text-luxury-gold" />
                          </button>
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default StoryStudioModule;
