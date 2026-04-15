
import React, { useState, useEffect } from 'react';
import { Film, Key, X, Save, AlertCircle } from 'lucide-react';
import CinematicPromptModule from './modules/CinematicPromptModule';
import StoryStudioModule from './modules/StoryStudioModule';
import VideoAnalysisModule from './modules/VideoAnalysisModule';
import ErrorBoundary from './components/ErrorBoundary';
import { Sparkles, BookOpen, Video as VideoIcon } from 'lucide-react';
import { loadState, saveState } from './services/persistenceService';
import { getStoredKeys, saveStoredKeys } from './services/keyService';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const App: React.FC = () => {
  const [activeModule, setActiveModule] = useState<'cinematic' | 'studio' | 'video'>(() => loadState('active_module', 'cinematic'));
  const [showApiModal, setShowApiModal] = useState(false);
  const [tempKeys, setTempKeys] = useState('');

  useEffect(() => {
    saveState('active_module', activeModule);
  }, [activeModule]);

  const openApiModal = () => {
    const keys = getStoredKeys();
    setTempKeys(keys.map(k => k.key).join('\n'));
    setShowApiModal(true);
  };

  const handleSaveKeys = () => {
    const keysArray = tempKeys.split('\n').map(k => k.trim()).filter(k => k.length > 0);
    saveStoredKeys(keysArray);
    setShowApiModal(false);
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-luxury-purple-dark pb-20 selection:bg-luxury-gold selection:text-white relative">
        <nav className="bg-black/60 backdrop-blur-md border-b border-white/5 min-h-[6rem] lg:h-24 flex items-center sticky top-0 z-50 py-3 lg:py-0">
          <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 flex flex-col lg:flex-row justify-between items-center gap-3 lg:gap-0 relative">
            {/* Utility Buttons - Absolute on mobile/tablet, part of flow on desktop */}
            <div className="absolute top-3 right-4 lg:static lg:order-3 flex flex-col-reverse lg:flex-row justify-end items-end lg:items-center gap-1 lg:gap-3 z-[60]">
            </div>

            <div className="flex flex-col leading-none items-center lg:items-start lg:order-1 w-full lg:w-auto">
              <div className="flex items-center gap-2 lg:gap-3 justify-center lg:justify-start">
                <div className="w-8 h-8 lg:w-10 lg:h-10 bg-luxury-gold rounded-full flex items-center justify-center shadow-[0_0_15px_rgba(239,68,68,0.2)] shrink-0">
                  <Film className="w-4 h-4 lg:w-5 lg:h-5 text-white" />
                </div>
                <span className="text-white font-serif text-lg sm:text-xl lg:text-3xl font-bold tracking-tight whitespace-nowrap overflow-hidden text-ellipsis uppercase">
                  AI <span className="text-luxury-gold italic">CINEMA</span>
                </span>
              </div>
              <span className="text-white/40 font-black text-[7px] lg:text-[9px] tracking-[0.2em] lg:tracking-[0.4em] uppercase mt-1.5 lg:mt-2 lg:ml-14 w-full text-center lg:text-left">
                Tạo Prompt Video AI Chuyên Nghiệp
              </span>
            </div>
            <div className="flex items-center gap-2 lg:gap-4 scale-90 lg:scale-100 lg:order-2 justify-center">
               <div className="flex bg-white/5 p-1 rounded-2xl border border-white/5 gap-1">
                 <button 
                   onClick={() => setActiveModule('cinematic')}
                   className={cn(
                     "px-3 sm:px-4 lg:px-6 py-1.5 lg:py-2.5 rounded-xl text-[8px] lg:text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 lg:gap-2",
                     activeModule === 'cinematic' ? "bg-luxury-gold text-white shadow-lg shadow-luxury-gold/20" : "text-white/40 hover:text-white hover:bg-white/5"
                   )}
                 >
                   <Sparkles className="w-2.5 h-2.5 lg:w-3 lg:h-3" />
                   Cinematic
                 </button>
                 <button 
                   onClick={() => setActiveModule('studio')}
                   className={cn(
                     "px-3 sm:px-4 lg:px-6 py-1.5 lg:py-2.5 rounded-xl text-[8px] lg:text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 lg:gap-2",
                     activeModule === 'studio' ? "bg-luxury-gold text-white shadow-lg shadow-luxury-gold/20" : "text-white/40 hover:text-white hover:bg-white/5"
                   )}
                 >
                   <BookOpen className="w-2.5 h-2.5 lg:w-3 lg:h-3" />
                   Studio
                 </button>
                 <button 
                   onClick={() => setActiveModule('video')}
                   className={cn(
                     "px-3 sm:px-4 lg:px-6 py-1.5 lg:py-2.5 rounded-xl text-[8px] lg:text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 lg:gap-2",
                     activeModule === 'video' ? "bg-orange-600 text-white shadow-lg shadow-orange-600/20" : "text-white/40 hover:text-white hover:bg-white/5"
                   )}
                 >
                   <VideoIcon className="w-2.5 h-2.5 lg:w-3 lg:h-3" />
                   Copy Video
                 </button>
                 <button 
                   onClick={openApiModal}
                   className="px-3 sm:px-4 lg:px-6 py-1.5 lg:py-2.5 rounded-xl text-[8px] lg:text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 lg:gap-2 bg-white/10 text-white hover:bg-white/20"
                 >
                   <Key className="w-2.5 h-2.5 lg:w-3 lg:h-3" />
                   <span className="hidden sm:inline">Quản lý API</span>
                   <span className="sm:hidden">API</span>
                 </button>
               </div>
            </div>
          </div>
        </nav>
        <main className="relative pt-8 pb-32">
          {/* Subtle background glow */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-[500px] bg-luxury-gold/10 blur-[120px] -z-10 pointer-events-none" />
          
          <AnimatePresence mode="wait">
            {activeModule === 'cinematic' && (
              <motion.div key="cinematic" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
                <CinematicPromptModule />
              </motion.div>
            )}
            {activeModule === 'studio' && (
              <motion.div key="studio" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
                <StoryStudioModule />
              </motion.div>
            )}
            {activeModule === 'video' && (
              <motion.div key="video" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
                <VideoAnalysisModule />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <footer className="fixed bottom-0 left-0 right-0 bg-black/80 backdrop-blur-xl border-t border-white/5 z-50 px-4 py-4">
           <div className="flex flex-col items-center gap-2 text-center max-w-md mx-auto">
             <span className="text-[8px] md:text-[9px] font-black text-white/40 uppercase tracking-[0.2em] md:tracking-[0.3em] leading-tight">
               © 2026 AI CINEMA — Phiên bản Cao cấp dành cho Học viên
             </span>
             <div className="h-px w-12 bg-luxury-gold/20" />
             <span className="text-[8px] md:text-[8px] font-medium text-luxury-gold/50 uppercase tracking-[0.15em] md:tracking-[0.2em] leading-tight">
               Học làm phim AI chuyên nghiệp
             </span>
           </div>
        </footer>

        {/* API Management Modal */}
        <AnimatePresence>
          {showApiModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowApiModal(false)}
                className="absolute inset-0 bg-black/90 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 20 }}
                className="w-full max-w-lg bg-luxury-purple-dark border border-white/10 rounded-3xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.5)] z-10"
              >
                <div className="p-6 sm:p-8">
                  <div className="flex justify-between items-center mb-6 sm:mb-8">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-luxury-gold rounded-2xl flex items-center justify-center shadow-[0_0_20px_rgba(239,68,68,0.2)]">
                        <Key className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h2 className="text-xl font-serif font-bold text-white tracking-tight">Quản lý API Key</h2>
                        <p className="text-[10px] font-black text-luxury-gold uppercase tracking-[0.2em]">Tối ưu hóa hiệu suất AI</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setShowApiModal(false)}
                      className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-white/40 hover:bg-white/10 hover:text-white transition-all"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="space-y-6">
                    <div className="p-4 bg-luxury-gold/5 border border-luxury-gold/10 rounded-2xl flex items-start gap-3 sm:gap-4">
                      <AlertCircle className="w-5 h-5 text-luxury-gold shrink-0 mt-0.5" />
                      <div className="text-[10px] sm:text-[11px] text-white/60 leading-relaxed">
                        Nhập danh sách API Key của bạn (mỗi dòng một Key). Hệ thống sẽ <span className="text-luxury-gold font-bold italic">tự động chuyển sang Key dự phòng</span> nếu Key hiện tại hết lượt truy cập trong ngày.
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[9px] sm:text-[10px] font-black text-luxury-gold uppercase tracking-widest ml-1">Danh sách API Key</label>
                      <textarea 
                        value={tempKeys}
                        onChange={(e) => setTempKeys(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-2xl p-4 sm:p-5 text-[10px] sm:text-xs text-white font-mono min-h-[150px] sm:min-h-[200px] focus:border-luxury-gold/50 focus:ring-1 focus:ring-luxury-gold/50 transition-all outline-none leading-relaxed"
                        placeholder="Dán các API Key của bạn vào đây, mỗi dòng một Key..."
                      />
                    </div>

                    <button 
                      onClick={handleSaveKeys}
                      className="w-full py-4 bg-luxury-gold text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-red-600 transition-all shadow-[0_10px_20px_rgba(239,68,68,0.2)]"
                    >
                      <Save className="w-4 h-4" />
                      Lưu cấu hình API
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </ErrorBoundary>
  );
};

export default App;
