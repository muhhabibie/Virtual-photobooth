import { useEffect, useRef, useCallback } from 'react';
import { ArrowLeft, Mic, Square, Pause, Play, X, Home } from 'lucide-react';
import { useBooth } from '../../context/PhotoboothContext';
import { useRecorder } from '../../hooks/useRecorder';
import { useToast } from '../ui/Toast';
import SpotifyVoicePlayer from '../ui/SpotifyVoicePlayer';
import { blobToBase64 } from '../../services/submissionService';
import { renderMasterPhotoStrip } from '../../utils/stripRenderer';

export default function StepVoice() {
  const {
    guestName,
    guestMessage,
    targetPhotoCount,
    stripColor,
    capturedPhotos,
    setVoiceBlob,
    setVoiceUrl,
    setVoiceDuration,
    setCurrentStep,
    goBack,
    activeEvent,
    closeBooth,
    selectedGraphicFrameId,
  } = useBooth();

  const {
    isRecording,
    isPaused,
    seconds,
    audioUrl,
    audioBlob,
    recorderError,
    start,
    stop,
    togglePause,
    reset,
    formatTime
  } = useRecorder();
  const { toast } = useToast();

  useEffect(() => {
    if (recorderError) {
      toast(recorderError, 'error');
    }
  }, [recorderError, toast]);

  const isWedding = (activeEvent?.eventType || 'wedding') === 'wedding' &&
    !(activeEvent?.slug || '').toLowerCase().includes('mitufaya');

  const canvasRef = useRef(null);

  const renderStrip = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || capturedPhotos.length === 0) return;

    renderMasterPhotoStrip(canvas, {
      photos: capturedPhotos,
      targetCount: targetPhotoCount,
      stripColor,
      guestName,
      guestMessage,
      activeEvent,
      graphicFrameId: selectedGraphicFrameId,
      scale: 2,
    });
  }, [capturedPhotos, targetPhotoCount, stripColor, guestName, guestMessage, activeEvent, selectedGraphicFrameId]);

  useEffect(() => {
    renderStrip();
  }, [renderStrip]);

  useEffect(() => {
    reset();
    // Only stop active mic stream on unmount; never call reset() here because
    // reset() revokes the blob URL that StepResult / DownloadFormatModal still needs.
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronize captured audio blob & durable base64 url to context state as soon as recorded
  useEffect(() => {
    let cancelled = false;
    if (audioBlob && audioUrl) {
      setVoiceBlob(audioBlob);
      setVoiceDuration(seconds || 15);
      blobToBase64(audioBlob)
        .then((dataUrl) => {
          if (!cancelled) setVoiceUrl(dataUrl || audioUrl);
        })
        .catch(() => {
          if (!cancelled) setVoiceUrl(audioUrl);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [audioBlob, audioUrl, seconds, setVoiceBlob, setVoiceUrl, setVoiceDuration]);

  const handleMainButtonClick = async () => {
    if (isRecording) {
      const res = await stop();
      if (res && res.blob) {
        setVoiceBlob(res.blob);
        setVoiceUrl(res.url);
        setVoiceDuration(seconds || 15);
      }
    } else {
      if (audioUrl) {
        reset();
        setVoiceBlob(null);
        setVoiceUrl(null);
        setVoiceDuration(0);
        toast('Mengambil ulang pesan suara...', 'info');
      }
      start();
    }
  };

  const handleFinish = async () => {
    let finalBlob = audioBlob;
    let finalUrl = audioUrl;

    if (isRecording) {
      try {
        const res = await stop();
        if (res && res.blob) {
          finalBlob = res.blob;
          finalUrl = res.url;
        }
      } catch (e) {
        console.warn('Error stopping recording in handleFinish:', e);
      }
    }

    if (finalBlob) {
      let durableUrl = finalUrl;
      try {
        durableUrl = await blobToBase64(finalBlob);
      } catch (_) {}
      setVoiceBlob(finalBlob);
      setVoiceUrl(durableUrl);
      setVoiceDuration(seconds || 15);
      toast('Pesan suara berhasil disimpan', 'success');
    } else {
      setVoiceBlob(null);
      setVoiceUrl(null);
      setVoiceDuration(0);
    }
    setCurrentStep('result');
  };

  return (
    <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] bg-black text-white select-none overflow-hidden flex flex-col justify-between p-1.5 sm:p-2.5 pb-[max(env(safe-area-inset-bottom),10px)] z-[100] font-sans">
      
      {/* ================= 🌟 1. INSTAGRAM STORY TOP BAR 🌟 ================= */}
      <div className="relative z-30 flex items-center justify-between w-full max-w-md mx-auto flex-shrink-0 pt-1 px-2 pb-1">
        {/* Back to Photo Review */}
        <button
          onClick={() => { reset(); goBack(); }}
          className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition cursor-pointer shadow-md"
          title="Foto Ulang"
        >
          <ArrowLeft size={18} />
        </button>

        {/* Center Title Badge */}
        <div className="px-4 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-amber-200 text-[11px] font-mono font-bold tracking-widest uppercase flex items-center justify-center shadow-md">
          <span>REKAM PESAN SUARA</span>
        </div>

        {/* Right: Tombol Kembali ke Dashboard */}
        <button
          onClick={closeBooth}
          className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-amber-400/40 text-amber-200 text-[10px] sm:text-xs font-serif font-bold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-md flex-shrink-0"
          title="Kembali ke Dashboard"
        >
          <Home size={13} className="text-amber-300" />
          <span>Kembali ke Dashboard</span>
        </button>
      </div>

      {/* ================= 🌟 2. CENTER CONTENT (PROMINENT CANVAS PHOTOSTRIP + RECORDING CARD) 🌟 ================= */}
      <div className="flex-1 min-h-0 w-full max-w-md mx-auto relative flex flex-col items-center justify-between py-1 overflow-y-auto no-scrollbar gap-2">
        
        {/* Prominent Canvas Photo Strip Preview (100% Identical to StepResult Output) */}
        <div className="flex-1 min-h-0 w-full flex items-center justify-center py-1 overflow-hidden">
          <canvas 
            ref={canvasRef} 
            className="h-full max-h-full w-auto max-w-full object-contain block shadow-[0_15px_40px_rgba(0,0,0,0.8),0_0_25px_rgba(245,215,127,0.15)] rounded-2xl mx-auto border border-white/20" 
          />
        </div>

        {/* Voice Recording Card */}
        <div className="w-full bg-[#160B12]/90 backdrop-blur-xl border border-white/15 rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 shadow-2xl text-center flex-shrink-0">
          
          <h2 className="text-sm sm:text-base font-serif text-amber-200 font-bold leading-tight">
            {isWedding ? 'Doa Restu & Pesan Suara' : 'Pesan Suara & Kesan Acara'}
          </h2>

          <p className="text-[10px] sm:text-xs text-gray-300 mt-0.5">
            {isWedding
              ? 'Rekam ucapan doa tulusmu, maks. 15 detik'
              : 'Rekam pesan suara keseruanmu (opsional), maks. 15 detik'}
          </p>

          {/* Dotted Waveform Visualizer */}
          <div className="flex items-center justify-center gap-1 sm:gap-1.5 my-2">
            {Array.from({ length: 18 }).map((_, idx) => (
              <span
                key={idx}
                className={`w-1 h-1 rounded-full transition-all duration-300 ${
                  isRecording 
                    ? isPaused
                      ? 'bg-amber-400/50 scale-95'
                      : 'bg-amber-300 scale-125 animate-pulse' 
                    : audioUrl 
                      ? 'bg-emerald-400' 
                      : 'bg-white/20'
                }`}
              />
            ))}
          </div>

          {/* Controls: Circular Timer Gauge | Tombol Utama (Mic/Stop/Ambil Ulang) | Tombol Pause */}
          <div className="flex items-center justify-center gap-3.5 sm:gap-4 my-2">
            
            {/* 1. Circular Timer Gauge */}
            <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border bg-black/60 flex flex-col items-center justify-center shadow-inner transition-colors ${
              isRecording 
                ? isPaused 
                  ? 'border-amber-400/60 ring-2 ring-amber-400/20' 
                  : 'border-red-500/60 ring-2 ring-red-500/20 animate-pulse'
                : 'border-white/20'
            }`}>
              <span className={`text-sm sm:text-base font-mono font-black tracking-wider ${
                isPaused 
                  ? 'text-amber-300' 
                  : isRecording 
                    ? 'text-red-300' 
                    : 'text-amber-200'
              }`}>
                {formatTime(seconds)}
              </span>
              <span className="text-[7.5px] sm:text-[8px] text-gray-400 font-mono leading-none mt-0.5">
                / 0:15
              </span>
            </div>

            {/* 2. Tombol Utama: Mulai Rekam (Burgundy) | Stop Selesai (Red) | Ambil Ulang (Emerald Mic) */}
            <button
              type="button"
              onClick={handleMainButtonClick}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center text-white text-xl shadow-2xl active:scale-95 transition-all cursor-pointer ${
                isRecording
                  ? 'bg-red-600 ring-4 ring-red-500/40 animate-pulse hover:bg-red-700'
                  : audioUrl
                    ? 'bg-emerald-600 ring-4 ring-emerald-500/40 hover:scale-105 hover:bg-emerald-500'
                    : 'bg-[#6B111F] ring-4 ring-amber-400/30 hover:bg-[#8A1828] hover:scale-105'
              }`}
              title={
                isRecording
                  ? 'Selesai & Simpan Rekaman'
                  : audioUrl
                    ? 'Ketuk untuk Ambil Ulang'
                    : (isWedding ? 'Mulai Rekam Doa' : 'Mulai Rekam Suara')
              }
            >
              {isRecording ? (
                <Square size={20} className="fill-white" />
              ) : (
                <Mic size={24} />
              )}
            </button>

            {/* 3. Tombol Pause / Lanjut (Untuk menjeda rekaman & bisa dilanjutkan lagi) */}
            <button
              type="button"
              onClick={togglePause}
              disabled={!isRecording}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex flex-col items-center justify-center transition-all ${
                isRecording
                  ? isPaused
                    ? 'bg-amber-500 border-2 border-amber-300 text-black active:scale-95 cursor-pointer shadow-lg ring-4 ring-amber-400/40 animate-pulse font-bold'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 border-2 border-amber-400 text-amber-200 active:scale-95 cursor-pointer shadow-lg'
                  : 'bg-white/5 border border-white/10 text-white/20 cursor-not-allowed opacity-30'
              }`}
              title={
                !isRecording
                  ? 'Jeda (Aktif saat merekam)'
                  : isPaused
                    ? 'Lanjutkan Rekaman (Resume)'
                    : 'Jeda Rekaman (Pause)'
              }
            >
              {isPaused ? (
                <>
                  <Play size={20} className="fill-current ml-0.5" />
                  <span className="text-[8px] font-sans font-bold leading-none mt-0.5">Lanjut</span>
                </>
              ) : (
                <>
                  <Pause size={20} />
                  <span className="text-[8px] font-sans font-semibold leading-none mt-0.5">Pause</span>
                </>
              )}
            </button>

          </div>

          {/* Status Text */}
          <p className="text-[10px] sm:text-xs text-gray-300 mt-1 font-medium leading-relaxed px-2">
            {isRecording
              ? isPaused
                ? '⏸️ Rekaman dijeda. Ketuk tombol "Lanjut" untuk meneruskan, atau tombol kotak untuk selesai.'
                : (isWedding
                    ? '🎙️ Sedang merekam doa... (Ketuk tombol "Pause" untuk menjeda, atau tombol kotak untuk selesai)'
                    : '🎙️ Sedang merekam suara... (Ketuk tombol "Pause" untuk menjeda, atau tombol kotak untuk selesai)')
              : audioUrl
                ? (isWedding
                    ? 'Doa suara tersimpan! (Ketuk mic hijau untuk ambil ulang)'
                    : 'Pesan suara tersimpan! (Ketuk mic hijau untuk ambil ulang)')
                : 'Ketuk tombol mic untuk mulai rekam, atau langsung lanjut simpan'}
          </p>

          {/* Audio Playback Player */}
          {audioUrl && (
            <div className="mt-2 w-full">
              <SpotifyVoicePlayer
                voiceUrl={audioUrl}
                guestName={guestName}
                totalDuration={seconds || 15}
              />
            </div>
          )}

        </div>

      </div>

      {/* ================= 🌟 3. INSTAGRAM ACTION DOCK (FULL WIDTH PRIMARY BUTTON) 🌟 ================= */}
      <div className="relative z-30 w-full max-w-md mx-auto pt-1 pb-1 px-2 flex-shrink-0">
        <button
          onClick={handleFinish}
          className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#6B111F] via-[#8A1828] to-[#6B111F] hover:from-[#520C16] hover:to-[#520C16] text-[#F5D77F] font-serif font-bold text-xs sm:text-sm border border-amber-400/50 shadow-2xl shadow-rose-950/60 flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer"
        >
          <span>Simpan & Lihat Photo Strip</span>
        </button>
      </div>

    </div>
  );
}