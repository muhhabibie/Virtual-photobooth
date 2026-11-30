import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, RefreshCw, Timer, Disc, Camera, ArrowRight, 
  Sliders, Check, Trash2, X, ChevronRight, Image as ImageIcon,
  Crown, Flower2, Glasses, Star, Heart, Smile, Wand2, Sparkle, SlidersHorizontal,
  Infinity as InfinityIcon, Type, ChevronDown, Zap, ZapOff, Eye, Sparkles, Sun,
  Printer, RotateCcw, Download, CheckCircle2, Home
} from 'lucide-react';
import { useBooth } from '../../context/PhotoboothContext';
import { useCamera } from '../../hooks/useCamera';
import { useFaceMesh } from '../../hooks/useFaceMesh';
import { useToast } from '../ui/Toast';
import { AR_ACCESSORIES, drawAccessoryOverlay } from '../../config/accessories';
import { getEventHeaderTitle, getEventDisplayName, getEventFormattedDate } from '../../utils/eventHeader';
import { drawStripBotanicals, drawFrameOrnaments } from '../../config/frameOrnaments';
import { renderMasterPhotoStrip, renderBotanicalWeddingStrip } from '../../utils/stripRenderer';
import { getEventGraphicFrames, getCachedFrameImage } from '../../data/eventFrames';

const ACCESSORY_ICONS = {
  'none': { icon: Wand2, color: 'text-amber-200' },
  'royal-crown': { icon: Crown, color: 'text-amber-400' },
  'floral-tiara': { icon: Flower2, color: 'text-pink-300' },
  'gold-glasses': { icon: Glasses, color: 'text-amber-300' },
  'angel-halo': { icon: Star, color: 'text-yellow-300' },
  'pearl-ribbon': { icon: Sparkle, color: 'text-amber-200' },
  'heart-aura': { icon: Heart, color: 'text-rose-400 fill-rose-400/30' },
  'cat-ears': { icon: Smile, color: 'text-amber-300' },
};

const CAMERA_FILTERS = [
  { id: 'natural', label: 'Natural', short: 'NAT', gradient: 'from-amber-400 via-amber-500 to-yellow-600', icon: Sparkles },
  { id: 'soft-warm', label: 'Soft Warm', short: 'WARM', gradient: 'from-orange-400 via-amber-600 to-rose-700', icon: Sun },
  { id: 'mono-classic', label: 'Mono B&W', short: 'B&W', gradient: 'from-zinc-300 via-zinc-600 to-zinc-900', icon: SlidersHorizontal },
  { id: 'vintage', label: 'Vintage 90s', short: 'VINT', gradient: 'from-amber-600 via-yellow-700 to-stone-900', icon: Wand2 },
  { id: 'bright-glow', label: 'Bright Glow', short: 'GLOW', gradient: 'from-rose-400 via-pink-500 to-purple-800', icon: Sparkle },
];

const COLOR_THEMES = [
  { id: 'botanical', name: 'Botanical', hex: '#FFFFFF', borderHex: '#B89F88', textHex: '#22201E' },
  { id: 'burgundy', name: 'Burgundy', hex: '#6B111F', textHex: '#F5D77F' },
  { id: 'ivory', name: 'Ivory', hex: '#FDFBF7', borderHex: '#E2DDD5', textHex: '#6B111F' },
  { id: 'slate', name: 'Slate', hex: '#2D3748', textHex: '#E2E8F0' },
  { id: 'blush', name: 'Blush', hex: '#F3C5CB', textHex: '#6B111F' },
  { id: 'antique', name: 'Antique', hex: '#C4A46C', textHex: '#FFFFFF' },
];

// Web Audio API Synthesizer for Professional Mechanical Shutter & Photo Ejection ("Cekirek") Sound
const playProCekirekSound = () => {
  try {
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtxClass) return;
    const ctx = new AudioCtxClass();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const now = ctx.currentTime;

    // Helper: create short mechanical noise burst for authentic shutter transients
    const createClickBurst = (time, duration, filterFreq, gainLevel) => {
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
      }
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, time);
      filter.Q.setValueAtTime(3.0, time);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainLevel, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      source.start(time);
      source.stop(time + duration);
    };

    // 1. "CEK" - Primary Shutter Blade Release & Mirror Slap
    createClickBurst(now, 0.035, 2600, 0.65);
    const shutterOsc1 = ctx.createOscillator();
    const shutterGain1 = ctx.createGain();
    shutterOsc1.type = 'triangle';
    shutterOsc1.frequency.setValueAtTime(1450, now);
    shutterOsc1.frequency.exponentialRampToValueAtTime(160, now + 0.04);
    shutterGain1.gain.setValueAtTime(0.55, now);
    shutterGain1.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    shutterOsc1.connect(shutterGain1);
    shutterGain1.connect(ctx.destination);
    shutterOsc1.start(now);
    shutterOsc1.stop(now + 0.05);

    // 2. "IK" - Secondary Shutter Curtain Slap (40ms later)
    const curtainTime = now + 0.042;
    createClickBurst(curtainTime, 0.03, 1900, 0.45);
    const shutterOsc2 = ctx.createOscillator();
    const shutterGain2 = ctx.createGain();
    shutterOsc2.type = 'triangle';
    shutterOsc2.frequency.setValueAtTime(980, curtainTime);
    shutterOsc2.frequency.exponentialRampToValueAtTime(120, curtainTime + 0.035);
    shutterGain2.gain.setValueAtTime(0.4, curtainTime);
    shutterGain2.gain.exponentialRampToValueAtTime(0.001, curtainTime + 0.04);
    shutterOsc2.connect(shutterGain2);
    shutterGain2.connect(ctx.destination);
    shutterOsc2.start(curtainTime);
    shutterOsc2.stop(curtainTime + 0.045);

    // 3. "-REK" - Precision Stepper Motor Drive & Photo Paper Roller Slide
    const motorStartTime = now + 0.075;
    const motorDuration = 2.0;

    // Motor Gear Tone (Dual resonant oscillators for realistic mechanical gear action)
    const motorOsc = ctx.createOscillator();
    const motorGain = ctx.createGain();
    const motorFilter = ctx.createBiquadFilter();

    motorOsc.type = 'sawtooth';
    motorOsc.frequency.setValueAtTime(185, motorStartTime);
    motorOsc.frequency.linearRampToValueAtTime(235, motorStartTime + 0.35);
    motorOsc.frequency.linearRampToValueAtTime(210, motorStartTime + 1.5);
    motorOsc.frequency.linearRampToValueAtTime(165, motorStartTime + motorDuration);

    motorFilter.type = 'bandpass';
    motorFilter.frequency.setValueAtTime(580, motorStartTime);
    motorFilter.Q.setValueAtTime(2.6, motorStartTime);

    motorGain.gain.setValueAtTime(0.001, motorStartTime);
    motorGain.gain.exponentialRampToValueAtTime(0.24, motorStartTime + 0.06);
    motorGain.gain.setValueAtTime(0.24, motorStartTime + 1.6);
    motorGain.gain.exponentialRampToValueAtTime(0.001, motorStartTime + motorDuration);

    motorOsc.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(ctx.destination);
    motorOsc.start(motorStartTime);
    motorOsc.stop(motorStartTime + motorDuration + 0.05);

    // Paper Roller Friction Hiss (tactile photo strip slide)
    const rollerBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * motorDuration), ctx.sampleRate);
    const rollerData = rollerBuffer.getChannelData(0);
    for (let i = 0; i < rollerData.length; i++) {
      rollerData[i] = (Math.random() * 2 - 1) * 0.32;
    }
    const rollerSource = ctx.createBufferSource();
    rollerSource.buffer = rollerBuffer;

    const rollerFilter = ctx.createBiquadFilter();
    rollerFilter.type = 'bandpass';
    rollerFilter.frequency.setValueAtTime(1150, motorStartTime);
    rollerFilter.Q.setValueAtTime(1.8, motorStartTime);

    const rollerGain = ctx.createGain();
    rollerGain.gain.setValueAtTime(0.001, motorStartTime);
    rollerGain.gain.exponentialRampToValueAtTime(0.09, motorStartTime + 0.09);
    rollerGain.gain.setValueAtTime(0.09, motorStartTime + 1.5);
    rollerGain.gain.exponentialRampToValueAtTime(0.001, motorStartTime + motorDuration);

    rollerSource.connect(rollerFilter);
    rollerFilter.connect(rollerGain);
    rollerGain.connect(ctx.destination);
    rollerSource.start(motorStartTime);
    rollerSource.stop(motorStartTime + motorDuration + 0.05);

    // 4. Subtle Mechanical Latch Click at the finish
    const finishTime = motorStartTime + motorDuration - 0.05;
    createClickBurst(finishTime, 0.035, 1500, 0.3);

  } catch (err) {
    console.warn('Web Audio pro cekirek sound error:', err);
  }
};

export default function StepCamera() {
  const { 
    targetPhotoCount, 
    stripColor, 
    stripStyle,
    selectedTimer, 
    guestName,
    guestMessage,
    activeEvent,
    addPhoto, 
    capturedPhotos, 
    setCapturedPhotos,
    setCurrentStep, 
    goBack,
    closeBooth,
    selectedGraphicFrameId,
  } = useBooth();

  // Active Graphic Frame for Event (e.g. Mitufaya 8th Anniversary)
  const eventGraphicFrames = useMemo(() => getEventGraphicFrames(activeEvent), [activeEvent]);
  const activeGraphicFrame = (selectedGraphicFrameId)
    ? (eventGraphicFrames.find(f => f.id === selectedGraphicFrameId) || null)
    : null;
  const isGraphicFrameMode = Boolean(activeGraphicFrame);

  const { start, stop, toggle } = useCamera();
  const { toast } = useToast();

  const videoRef = useRef(null);
  const viewportRef = useRef(null);
  const arCanvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const frameCanvasRef = useRef(null);
  const frameContainerRef = useRef(null);
  const graphicOverlayCanvasRef = useRef(null);

  const [capturing, setCapturing] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState('natural');
  const [selectedAccessory, setSelectedAccessory] = useState('royal-crown'); // Default to Royal Crown
  const [controlTab, setControlTab] = useState('accessories'); // 'accessories' | 'filters'
  const [showPreviewModal, setShowPreviewModal] = useState(false); // Full photo strip preview modal
  const [isEjecting, setIsEjecting] = useState(false); // Instant camera photo strip ejection animation
  const [ejectPhase, setEjectPhase] = useState('printing'); // 'printing' | 'done'
  const [facingMode, setFacingMode] = useState('user'); // 'user' | 'environment'
  const [topNotice, setTopNotice] = useState(null);
  const topNoticeTimerRef = useRef(null);

  const triggerTopNotice = useCallback((msg) => {
    if (topNoticeTimerRef.current) clearTimeout(topNoticeTimerRef.current);
    setTopNotice(msg);
    topNoticeTimerRef.current = setTimeout(() => {
      setTopNotice(null);
    }, 1600);
  }, []);

  const accessoryRefs = useRef({});
  const filterRefs = useRef({});
  const modalCanvasRef = useRef({});
  const ejectCanvasRef = useRef(null);

  const accessoryCarouselRef = useRef(null);
  const filterCarouselRef = useRef(null);
  const isProgrammaticScrollRef = useRef(false);

  // Scroll swipe center detection for AR Accessories
  const handleAccessoryScroll = useCallback(() => {
    if (isProgrammaticScrollRef.current) return;
    const container = accessoryCarouselRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const containerCenter = containerRect.left + containerRect.width / 2;

    let closestId = null;
    let minDistance = Infinity;

    AR_ACCESSORIES.forEach(acc => {
      const el = accessoryRefs.current[acc.id];
      if (el) {
        const rect = el.getBoundingClientRect();
        const itemCenter = rect.left + rect.width / 2;
        const dist = Math.abs(itemCenter - containerCenter);
        if (dist < minDistance) {
          minDistance = dist;
          closestId = acc.id;
        }
      }
    });

    if (closestId && closestId !== selectedAccessory) {
      setSelectedAccessory(closestId);
    }
  }, [selectedAccessory]);

  // Scroll swipe center detection for Tone Filters
  const handleFilterScroll = useCallback(() => {
    if (isProgrammaticScrollRef.current) return;
    const container = filterCarouselRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const containerCenter = containerRect.left + containerRect.width / 2;

    let closestId = null;
    let minDistance = Infinity;

    CAMERA_FILTERS.forEach(filter => {
      const el = filterRefs.current[filter.id];
      if (el) {
        const rect = el.getBoundingClientRect();
        const itemCenter = rect.left + rect.width / 2;
        const dist = Math.abs(itemCenter - containerCenter);
        if (dist < minDistance) {
          minDistance = dist;
          closestId = filter.id;
        }
      }
    });

    if (closestId && closestId !== selectedFilter) {
      setSelectedFilter(closestId);
    }
  }, [selectedFilter]);

  // Click handlers with scrollIntoView
  const selectAccessoryByClick = (id) => {
    isProgrammaticScrollRef.current = true;
    setSelectedAccessory(id);
    const el = accessoryRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 500);
  };

  const selectFilterByClick = (id) => {
    isProgrammaticScrollRef.current = true;
    setSelectedFilter(id);
    const el = filterRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 500);
  };

  // Instagram-style swipe gesture directly on camera screen
  const [swipeToast, setSwipeToast] = useState(null);
  const swipeTimerRef = useRef(null);

  const touchStartXRef = useRef(null);
  const touchStartYRef = useRef(null);

  const triggerSwipeToast = (label) => {
    if (swipeTimerRef.current) clearTimeout(swipeTimerRef.current);
    setSwipeToast(label);
    swipeTimerRef.current = setTimeout(() => {
      setSwipeToast(null);
    }, 1200);
  };

  const goToNextItem = useCallback(() => {
    if (controlTab === 'accessories') {
      const idx = AR_ACCESSORIES.findIndex(a => a.id === selectedAccessory);
      const nextIdx = (idx + 1) % AR_ACCESSORIES.length;
      const nextObj = AR_ACCESSORIES[nextIdx];
      selectAccessoryByClick(nextObj.id);
      triggerSwipeToast(nextObj.name);
    } else {
      const idx = CAMERA_FILTERS.findIndex(f => f.id === selectedFilter);
      const nextIdx = (idx + 1) % CAMERA_FILTERS.length;
      const nextObj = CAMERA_FILTERS[nextIdx];
      selectFilterByClick(nextObj.id);
      triggerSwipeToast(nextObj.label);
    }
  }, [controlTab, selectedAccessory, selectedFilter, capturedPhotos.length, targetPhotoCount, capturing]);

  const goToPrevItem = useCallback(() => {
    if (controlTab === 'accessories') {
      const idx = AR_ACCESSORIES.findIndex(a => a.id === selectedAccessory);
      const prevIdx = (idx - 1 + AR_ACCESSORIES.length) % AR_ACCESSORIES.length;
      const prevObj = AR_ACCESSORIES[prevIdx];
      selectAccessoryByClick(prevObj.id);
      triggerSwipeToast(prevObj.name);
    } else {
      const idx = CAMERA_FILTERS.findIndex(f => f.id === selectedFilter);
      const prevIdx = (idx - 1 + CAMERA_FILTERS.length) % CAMERA_FILTERS.length;
      const prevObj = CAMERA_FILTERS[prevIdx];
      selectFilterByClick(prevObj.id);
      triggerSwipeToast(prevObj.label);
    }
  }, [controlTab, selectedAccessory, selectedFilter, capturedPhotos.length, targetPhotoCount, capturing]);

  const handleTouchStart = (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;

    const diffX = touchStartXRef.current - touchEndX;
    const diffY = touchStartYRef.current - touchEndY;

    if (Math.abs(diffX) > 35 && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX > 0) {
        goToNextItem();
      } else {
        goToPrevItem();
      }
    }

    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  const handleMouseDown = (e) => {
    touchStartXRef.current = e.clientX;
    touchStartYRef.current = e.clientY;
  };

  const handleMouseUp = (e) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const diffX = touchStartXRef.current - e.clientX;
    const diffY = touchStartYRef.current - e.clientY;

    if (Math.abs(diffX) > 35 && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX > 0) {
        goToNextItem();
      } else {
        goToPrevItem();
      }
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  // Active theme matched to the chosen stripColor
  const currentTheme = ((activeEvent?.customFrame && stripColor === activeEvent.customFrame.bgColor)
    ? {
        hex: activeEvent.customFrame.bgColor,
        textHex: activeEvent.customFrame.textColor || '#22201E',
        borderHex: activeEvent.customFrame.borderColor || '#B89F88'
      }
    : (COLOR_THEMES.find(c => c.hex.toLowerCase() === (stripColor || '').toLowerCase()) || {
        hex: stripColor || '#FFFFFF',
        borderHex: '#B89F88',
        textHex: '#22201E'
      }));
  const isLight = currentTheme.hex?.toLowerCase() === '#ffffff' || currentTheme.hex === '#FDFBF7' || currentTheme.hex === '#F3C5CB';
  const accentColor = isLight ? '#B89F88' : (activeEvent?.customFrame?.textColor || '#F5D77F');
  const primaryTextColor = isLight ? '#22201E' : '#FFFFFF';

  const isWedding = (activeEvent?.eventType || 'wedding') === 'wedding';
  const bride = activeEvent?.brideName;
  const groom = activeEvent?.groomName;
  const couple = (bride && groom) ? `${bride} & ${groom}` : (getEventDisplayName(activeEvent, activeEvent?.slug) || 'Sabrina & Raka');
  const topHeaderTitle = isWedding ? `THE WEDDING OF ${couple}`.toUpperCase() : (activeEvent?.eventName || activeEvent?.displayName || 'OFFICIAL EVENT PHOTOBOOTH').toUpperCase();
  const rawGuestName = guestName && guestName.trim() ? guestName.trim() : '';
  // Format all-caps input to Title Case so script calligraphy remains legible
  const formattedGuestName = useMemo(() => {
    if (!rawGuestName) return '';
    if (rawGuestName === rawGuestName.toUpperCase() && rawGuestName.length > 1) {
      return rawGuestName
        .toLowerCase()
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    }
    return rawGuestName;
  }, [rawGuestName]);

  const guestTitle = (rawGuestName || (isWedding ? 'Tamu Undangan' : 'Pengunjung Event')).toUpperCase();
  const venueText = (activeEvent?.venue || activeEvent?.location || activeEvent?.city || (isWedding ? 'PASADENA, CA' : 'SPECIAL EVENT PHOTOBOOTH')).toUpperCase();
  const rawMsg = guestMessage && guestMessage.trim() ? guestMessage.trim() : '';
  const hasCustomMsg = Boolean(rawMsg && rawMsg !== 'With Love' && !rawMsg.includes('With Love'));
  const customMessage = hasCustomMsg ? `\u201C${rawMsg.substring(0, 52)}\u201D` : '';

  // Real-time 60 FPS FaceMesh Tracking
  const { facesRef, isReady: isFaceMeshReady } = useFaceMesh(videoRef, selectedAccessory !== 'none');

    // Intercept phone back button when preview modal is active
  useEffect(() => {
    if (!showPreviewModal) return;
    try {
      window.history.pushState({ __sirklen__: true, type: 'camera_preview' }, '');
    } catch (e) {}

    const handlePreviewPop = () => {
      setShowPreviewModal(false);
    };

    window.addEventListener('popstate', handlePreviewPop, { once: true });
    return () => {
      window.removeEventListener('popstate', handlePreviewPop);
    };
  }, [showPreviewModal]);

  // Render photostrip canvas inside preview modal (100% Identical to StepResult Output)
  const renderModalStrip = useCallback(() => {
    const canvas = modalCanvasRef.current;
    if (!canvas || !showPreviewModal) return;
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
  }, [capturedPhotos, targetPhotoCount, stripColor, guestName, guestMessage, showPreviewModal, activeEvent, selectedGraphicFrameId]);

  useEffect(() => {
    renderModalStrip();
    if (document.fonts?.ready) {
      document.fonts.ready.then(renderModalStrip);
    }
  }, [renderModalStrip]);

  // Smoothly center the active AR accessory or tone filter in the carousel view (Instagram Style)
  useEffect(() => {
    if (isProgrammaticScrollRef.current) return;
    const timer = setTimeout(() => {
      if (controlTab === 'accessories' && selectedAccessory) {
        const el = accessoryRefs.current[selectedAccessory];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      } else if (controlTab === 'filters' && selectedFilter) {
        const el = filterRefs.current[selectedFilter];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [selectedAccessory, selectedFilter, controlTab]);

  // Initialize camera
  const initCamera = useCallback(async () => {
    setCameraError(false);
    setIsCameraReady(false);
    try {
      const stream = await start('user');
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play().then(() => {
            setIsCameraReady(true);
          }).catch(() => {
            setIsCameraReady(true);
          });
        };
        // Fallback timer in case onloadedmetadata fired early
        setTimeout(() => {
          if (videoRef.current?.readyState >= 2) {
            setIsCameraReady(true);
          }
        }, 300);
      }
    } catch (err) {
      setCameraError(true);
      setIsCameraReady(false);
    }
  }, [start]);

  useEffect(() => {
    initCamera();
    return () => {
      stop();
    };
  }, [initCamera, stop]);

  // Keep Canvas resolution synchronized ONLY on resize
  useEffect(() => {
    const canvas = arCanvasRef.current;
    const vp = viewportRef.current;
    if (!canvas || !vp) return;

    const updateCanvasSize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = vp.clientWidth || 360;
      const h = vp.clientHeight || 480;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };

    updateCanvasSize();
    const resizeObserver = new ResizeObserver(updateCanvasSize);
    resizeObserver.observe(vp);

    return () => resizeObserver.disconnect();
  }, []);

  // Synchronize Live Botanical & Custom Frame Ornaments on the Viewfinder Frame
  useEffect(() => {
    const canvas = frameCanvasRef.current;
    const container = frameContainerRef.current;
    if (!canvas || !container) return;

    const renderFrameDecorations = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w === 0 || h === 0) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);

      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Only draw classical botanicals if NOT in Graphic Frame Mode
      if (!isGraphicFrameMode) {
        // Proportionally scale botanical line art relative to base 600px reference
        const scale = Math.max(0.55, w / 600);
        drawStripBotanicals(ctx, w, h, accentColor, scale);

        // Custom bride/event ornaments if configured
        if (activeEvent?.customFrame?.ornaments && activeEvent.customFrame.ornaments.length > 0) {
          drawFrameOrnaments(ctx, w, h, activeEvent.customFrame.ornaments, accentColor, scale);
        }
      }

      ctx.restore();
    };

    renderFrameDecorations();
    const ro = new ResizeObserver(renderFrameDecorations);
    ro.observe(container);

    return () => ro.disconnect();
  }, [accentColor, activeEvent, currentTheme, isGraphicFrameMode]);

  // Synchronize Live WYSIWYG Graphic Frame Overlay onto Viewfinder
  useEffect(() => {
    if (!isGraphicFrameMode || !activeGraphicFrame) return;
    const canvas = graphicOverlayCanvasRef.current;
    const vp = viewportRef.current;
    if (!canvas || !vp) return;

    const renderOverlaySlice = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = vp.clientWidth || 360;
      const h = vp.clientHeight || 270;
      if (w === 0 || h === 0) return;

      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);

      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const overlayImg = getCachedFrameImage(activeGraphicFrame.overlayUrl);
      if (overlayImg && overlayImg.complete && overlayImg.naturalWidth > 0) {
        const currentIdx = Math.min(capturedPhotos.length, targetPhotoCount - 1);
        const slot = activeGraphicFrame.slotBoxes[currentIdx] || activeGraphicFrame.slotBoxes[0];
        const centerY = slot.y + slot.h / 2;
        const sw = 600;
        const sh = Math.round(600 * (h / w));
        const sx = 0;
        const sy = Math.max(0, Math.min(1800 - sh, Math.round(centerY - sh / 2)));

        ctx.drawImage(overlayImg, sx, sy, sw, sh, 0, 0, w, h);
      }
      ctx.restore();
    };

    renderOverlaySlice();

    const overlayImg = getCachedFrameImage(activeGraphicFrame.overlayUrl);
    if (overlayImg && !overlayImg.complete) {
      overlayImg.addEventListener('load', renderOverlaySlice, { once: true });
    }

    const ro = new ResizeObserver(renderOverlaySlice);
    ro.observe(vp);

    return () => ro.disconnect();
  }, [isGraphicFrameMode, activeGraphicFrame, capturedPhotos.length, targetPhotoCount]);

  // Silky Smooth 60 FPS AR Face Tracking Render Loop
  useEffect(() => {
    const canvas = arCanvasRef.current;
    const vp = viewportRef.current;
    const video = videoRef.current;
    if (!canvas || !vp) return;

    let isRunning = true;

    const renderLoop = () => {
      if (!isRunning) return;

      const dpr = window.devicePixelRatio || 1;
      const displayW = vp.clientWidth || 360;
      const displayH = vp.clientHeight || 480;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, displayW, displayH);

        if (selectedAccessory && selectedAccessory !== 'none') {
          const vw = video?.videoWidth || 640;
          const vh = video?.videoHeight || 480;
          const currentFaces = facesRef.current || [];

          drawAccessoryOverlay(ctx, displayW, displayH, selectedAccessory, currentFaces, vw, vh);
        }

        ctx.restore();
      }

      animFrameRef.current = requestAnimationFrame(renderLoop);
    };

    animFrameRef.current = requestAnimationFrame(renderLoop);

    return () => {
      isRunning = false;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [selectedAccessory, facesRef]);

  // Photography filter CSS string
  const getFilterCss = () => {
    switch (selectedFilter) {
      case 'soft-warm':
        return 'sepia(20%) saturate(120%) brightness(105%) contrast(102%)';
      case 'mono-classic':
        return 'grayscale(100%) contrast(118%) brightness(98%)';
      case 'vintage':
        return 'sepia(35%) contrast(110%) saturate(120%) brightness(102%)';
      case 'bright-glow':
        return 'brightness(112%) contrast(104%) saturate(112%)';
      default:
        return 'brightness(103%) contrast(102%) saturate(105%)';
    }
  };

  // Capture single photo from viewfinder with EXACT WYSIWYG object-cover crop + AR Face Tracking baked in
  // Canvas enforces strict 4:3 at minimum 1016x762px (matches stripRenderer's photoW:photoH = 4:3 at 2x retina)
  const doCapture = useCallback(() => {
    const video = videoRef.current;
    const vp = viewportRef.current;
    if (!vp) return;

    // Always enforce 4:3 aspect ratio identical to viewfinder slot & stripRenderer.js photoH = photoW * 0.75
    const dpr = window.devicePixelRatio || 1;
    const domW = vp.clientWidth || 360;
    // Minimum 1016px wide (508 * 2 retina) so stripRenderer has full resolution
    const captureW = Math.max(Math.round(domW * dpr * 2), 1016);
    // Strict 4:3 — identical to photoH = photoW * 0.75 in stripRenderer.js
    const captureH = Math.round(captureW * 0.75);

    const canvas = document.createElement('canvas');
    canvas.width = captureW;
    canvas.height = captureH;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.filter = getFilterCss();

    const vw = video?.videoWidth || 640;
    const vh = video?.videoHeight || 480;

    const isUserFacing = facingMode === 'user';

    if (video && video.videoWidth && video.videoHeight) {
      const scale = Math.max(canvas.width / vw, canvas.height / vh);
      const sWidth = canvas.width / scale;
      const sHeight = canvas.height / scale;
      const sx = (vw - sWidth) / 2;
      const sy = (vh - sHeight) / 2;

      ctx.save();
      if (isUserFacing) {
        ctx.scale(-1, 1);
        ctx.drawImage(video, sx, sy, sWidth, sHeight, -canvas.width, 0, canvas.width, canvas.height);
      } else {
        ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, canvas.width, canvas.height);
      }
      ctx.restore();
    } else if (video && video.srcObject) {
      ctx.save();
      if (isUserFacing) {
        ctx.scale(-1, 1);
        ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
      } else {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = '#1A050B';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.filter = 'none';

    if (selectedAccessory && selectedAccessory !== 'none') {
      const currentFaces = facesRef.current || [];
      drawAccessoryOverlay(ctx, canvas.width, canvas.height, selectedAccessory, currentFaces, vw, vh);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    addPhoto({ dataUrl, canvas });

    // Shutter flash animation
    const flash = document.createElement('div');
    flash.style.cssText = 'position:absolute;inset:0;background:white;z-index:50;animation:flashOut 0.35s forwards;pointer-events:none;';
    vp.appendChild(flash);
    setTimeout(() => flash.remove(), 380);
  }, [selectedFilter, selectedAccessory, addPhoto, facesRef, facingMode]);

  // Proceed directly to voice step (bypassing redundant review page)
  const handleContinueToVoice = useCallback(() => {
    stop();
    setCurrentStep('voice');
  }, [stop, setCurrentStep]);

  // Retake all photos and return to camera
  const handleRetakeAll = useCallback(() => {
    setCapturedPhotos([]);
    setIsEjecting(false);
    setEjectPhase('printing');
  }, [setCapturedPhotos]);

  // Quick direct download of ejected strip
  const handleQuickDownloadStrip = useCallback(() => {
    const canvas = ejectCanvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
      const link = document.createElement('a');
      link.download = `photostrip-${activeEvent?.slug || 'sirklen'}-${Date.now()}.jpg`;
      link.href = dataUrl;
      link.click();
      toast('Strip foto berhasil diunduh!', 'success');
    } catch (err) {
      console.error('Download strip error:', err);
      toast('Gagal mengunduh strip foto', 'error');
    }
  }, [activeEvent, toast]);

  // Render photostrip canvas inside ejection animation
  const renderEjectStrip = useCallback(() => {
    const canvas = ejectCanvasRef.current;
    if (!canvas || capturedPhotos.length === 0) return;

    if (stripStyle === 'botanical-wedding') {
      renderBotanicalWeddingStrip(canvas, {
        photos: capturedPhotos,
        targetCount: targetPhotoCount,
        guestName,
        guestMessage,
        activeEvent,
        scale: 2,
      });
    } else {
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
    }
  }, [capturedPhotos, targetPhotoCount, stripColor, guestName, guestMessage, activeEvent, stripStyle, selectedGraphicFrameId]);

  useEffect(() => {
    if (isEjecting) {
      renderEjectStrip();
      const raf = requestAnimationFrame(renderEjectStrip);
      if (document.fonts?.ready) {
        document.fonts.ready.then(renderEjectStrip);
      }
      return () => cancelAnimationFrame(raf);
    }
  }, [isEjecting, renderEjectStrip]);

  // Reset ejection state if photos are deleted or session reset
  useEffect(() => {
    if (capturedPhotos.length < targetPhotoCount) {
      setIsEjecting(false);
      setEjectPhase('printing');
    }
  }, [capturedPhotos.length, targetPhotoCount]);

  // Automatically start photo strip ejection animation when target photos reached
  useEffect(() => {
    if (capturedPhotos.length > 0 && targetPhotoCount > 0 && capturedPhotos.length >= targetPhotoCount && !capturing && !isEjecting) {
      setShowPreviewModal(false);
      const timer = setTimeout(() => {
        setIsEjecting(true);
        setEjectPhase('printing');
        playProCekirekSound();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [capturedPhotos.length, targetPhotoCount, capturing, isEjecting]);

  // Handle Photo Delete inside preview modal
  const handleDeletePhoto = (index) => {
    const updated = capturedPhotos.filter((_, i) => i !== index);
    setCapturedPhotos(updated);
    if (updated.length === 0) {
      setShowPreviewModal(false);
    }
    setIsEjecting(false);
    setEjectPhase('printing');
    toast(`Foto Pose ${index + 1} berhasil dihapus`, 'default');
  };

  // Instant Shutter Trigger (100% Instant Capture - Zero Countdown Delay)
  const handleShutterClick = useCallback(() => {
    if (capturing) return;

    if (capturedPhotos.length >= targetPhotoCount) {
      if (!isEjecting) {
        setIsEjecting(true);
        setEjectPhase('printing');
        playProCekirekSound();
      } else if (ejectPhase === 'done') {
        handleContinueToVoice();
      } else {
        setEjectPhase('done');
      }
      return;
    }

    if (!isCameraReady) {
      triggerTopNotice('Menyiapkan kamera...');
      return;
    }

    setCapturing(true);
    doCapture();

    const photoNum = capturedPhotos.length + 1;
    triggerTopNotice(`Foto Pose #${photoNum} Berhasil Diambil 📸`);

    setTimeout(() => {
      setCapturing(false);
    }, 200);
  }, [capturing, capturedPhotos.length, targetPhotoCount, isEjecting, ejectPhase, isCameraReady, handleContinueToVoice, doCapture, triggerTopNotice]);

  const handleToggleCamera = async () => {
    try {
      setIsCameraReady(false);
      const stream = await toggle();
      setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsCameraReady(true);
      }
    } catch (e) {
      toast('Gagal memutar kamera', 'error');
      setIsCameraReady(true);
    }
  };

  const currentCount = capturedPhotos.length;
  const isComplete = currentCount >= targetPhotoCount;
  const nextPhotoNum = Math.min(targetPhotoCount, currentCount + 1);

  return (
    <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] bg-black text-white select-none overflow-hidden flex flex-col justify-between p-1.5 sm:p-2.5 pb-[max(env(safe-area-inset-bottom),8px)] z-[100]">
      
      {/* ================= ðŸŒŸ ROMANTIC WEDDING STUDIO AMBIENT AURA ðŸŒŸ ================= */}
      <div 
        className="absolute inset-0 pointer-events-none z-0 opacity-75 blur-[90px] transition-all duration-700"
        style={{
          background: `radial-gradient(circle at center, ${currentTheme.hex}CC 0%, rgba(138, 24, 40, 0.40) 50%, rgba(10, 5, 8, 0.95) 85%)`
        }}
      />

      {/* ================= ðŸŒŸ 1. INSTAGRAM STORY TOP HEADER BAR ðŸŒŸ ================= */}
      <div className="relative z-30 flex items-center justify-between w-full max-w-sm sm:max-w-md mx-auto flex-shrink-0 pt-0.5 px-2 pb-0.5 gap-1.5">
        {/* Left: Kembali Arrow */}
        <button
          onClick={() => { stop(); goBack(); }}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center text-white active:scale-90 transition cursor-pointer shadow-md flex-shrink-0"
          title="Kembali ke Pilihan Bingkai"
        >
          <ArrowLeft size={16} />
        </button>

        {/* Center: Pose Counter Badge */}
        <div className="px-2.5 sm:px-3 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-amber-200 text-[10px] sm:text-[10.5px] font-mono font-bold tracking-widest uppercase flex items-center justify-center gap-1.5 shadow-md truncate">
          {isGraphicFrameMode && (
            <span className="text-[9px] text-amber-400 font-extrabold flex items-center gap-1">
              {activeGraphicFrame?.name} •
            </span>
          )}
          <span>POSE {nextPhotoNum} / {targetPhotoCount}</span>
        </div>

        {/* Right: Tombol Kembali ke Dashboard */}
        <button
          onClick={() => { stop(); closeBooth(); }}
          className="h-8 px-2.5 sm:px-3 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-amber-400/40 text-amber-200 text-[10px] sm:text-xs font-serif font-bold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-md flex-shrink-0"
          title="Kembali ke Dashboard"
        >
          <Home size={12} className="text-amber-300" />
          <span>Kembali ke Dashboard</span>
        </button>
      </div>

      {/* ================= ðŸŒŸ 2. INSTAGRAM STORY VIEWFINDER WITH ROMANTIC FRAME ðŸŒŸ ================= */}
      <div className="flex-1 min-h-0 w-full max-w-sm sm:max-w-md mx-auto relative flex flex-col justify-center items-center py-0.5 sm:py-1 overflow-hidden z-10">
        
        {/* Responsive Flex Frame Viewport Container (Matching Wendy & Mark Photostrip Frame) */}
        <div 
          ref={frameContainerRef}
          style={{ 
            backgroundColor: isGraphicFrameMode ? 'transparent' : currentTheme.hex,
            border: 'none',
            boxShadow: isGraphicFrameMode ? 'none' : undefined
          }}
          className={`relative w-full max-h-[calc(100dvh-225px)] sm:max-h-[500px] ${
            isGraphicFrameMode
              ? 'p-0 shadow-none bg-transparent'
              : 'rounded-2xl sm:rounded-3xl px-3 sm:px-5 pt-1.5 sm:pt-2 pb-2 sm:pb-2.5 shadow-2xl shadow-black'
          } flex flex-col items-center justify-center transition-all duration-300 overflow-hidden my-auto`}
        >
          {/* Live Master Botanical & Custom Frame Ornaments Canvas (Standard Paper Frame only) */}
          {!isGraphicFrameMode && (
            <canvas
              ref={frameCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none z-0"
            />
          )}

          {/* Top Frame Header Title (Standard Paper Frame only) */}
          {!isGraphicFrameMode && (
            <div className="relative z-20 w-full flex flex-col items-center justify-center px-2 pt-0.5 pb-1 flex-shrink-0">
              {/* Top Brand Header: N | sirklenice (Matching stripRenderer.js standard layout) */}
              <div className="flex items-center justify-center gap-1 pb-0.5" style={{ color: primaryTextColor }}>
                <span className="text-[11px] sm:text-[13px] font-mono font-black tracking-widest">N</span>
                <span className="text-[10px] sm:text-[12px] opacity-40">|</span>
                <span className="text-[12px] sm:text-[14px] font-semibold italic tracking-[0.14em]" style={{ fontFamily: "'Playfair Display', 'Cormorant Garamond', Georgia, serif" }}>sirklenice</span>
              </div>
              <h2 
                className="text-[9px] sm:text-[10.5px] font-bold tracking-[0.16em] uppercase text-center leading-none"
                style={{ 
                  color: primaryTextColor,
                  fontFamily: "'Playfair Display', 'Cinzel', 'Cormorant Garamond', Georgia, serif" 
                }}
              >
                {topHeaderTitle}
              </h2>
            </div>
          )}

          {/* Center Cutout Window (Full-width WYSIWYG Camera Stream with Solid Frame Border) */}
          <div 
            ref={viewportRef}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            style={{
              borderColor: isGraphicFrameMode ? 'transparent' : accentColor,
              border: isGraphicFrameMode ? 'none' : undefined
            }}
            className={`relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-black shadow-2xl flex items-center justify-center ${isGraphicFrameMode ? 'border-0 ring-0' : 'border-2 my-1'} touch-pan-y select-none cursor-grab active:cursor-grabbing group z-10`}
          >
            {/* Camera Video Stream */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover pointer-events-none"
              style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : 'none', filter: getFilterCss() }}
            />

            {/* Live 60 FPS AR Face-Tracked Canvas Overlay */}
            <canvas
              ref={arCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none z-20"
            />

            {/* Real-time WYSIWYG Graphic Frame Overlay (Clouds, Hearts, Stickers, Borders) */}
            {isGraphicFrameMode && (
              <canvas
                ref={graphicOverlayCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-25"
              />
            )}

            {/* Camera Connecting Overlay */}
            {!isCameraReady && !cameraError && (
              <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center gap-2.5 z-30 animate-fadeIn">
                <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center border border-amber-400/40">
                  <Camera size={20} className="text-amber-300 animate-pulse" />
                </div>
                <span className="text-xs font-mono font-bold tracking-wider text-amber-200">
                  Menghubungkan Kamera...
                </span>
                <span className="text-[10px] text-gray-400 font-sans">
                  Mohon izinkan akses kamera jika diminta
                </span>
              </div>
            )}

            {/* Camera Error / Permission Denied Fallback Overlay */}
            {cameraError && (
              <div className="absolute inset-0 bg-[#14070C]/95 flex flex-col items-center justify-center gap-2.5 p-4 text-center z-30">
                <div className="w-11 h-11 rounded-full bg-rose-950/80 flex items-center justify-center border border-rose-400/50">
                  <Camera size={20} className="text-rose-300" />
                </div>
                <div className="space-y-1 max-w-[260px]">
                  <p className="text-xs sm:text-sm font-serif font-bold text-amber-200">
                    Kamera Tidak Dapat Diakses
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-gray-300 font-sans leading-relaxed">
                    Pastikan izin kamera sudah diaktifkan. Jika membuka dari WA/IG/Scanner QR, salin link dan buka di Google Chrome atau Safari.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                  <button
                    type="button"
                    onClick={initCamera}
                    className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#6B111F] to-[#8A1828] border border-amber-400/50 text-[#F5D77F] text-[11px] font-serif font-bold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-md"
                  >
                    <RefreshCw size={12} />
                    <span>Coba Lagi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.href);
                      toast('Link disalin! Tempel & buka di Chrome / Safari.', 'info');
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white text-[11px] font-sans font-semibold active:scale-95 transition cursor-pointer"
                  >
                    Salin Link Browser
                  </button>
                </div>
              </div>
            )}

            {/* Instagram Style Swipe Toast / Floating Active Filter Toast */}
            {swipeToast ? (
              <div className="absolute inset-x-0 top-5 z-30 flex justify-center pointer-events-none animate-bounce">
                <div className="bg-black/75 backdrop-blur-md border border-amber-400/90 text-amber-200 px-3.5 py-1 rounded-full text-xs font-mono font-bold shadow-2xl tracking-wider uppercase flex items-center gap-2">
                  <span>{swipeToast}</span>
                </div>
              </div>
            ) : (
              <div className="absolute top-2 inset-x-0 z-30 flex justify-center pointer-events-none opacity-40 group-hover:opacity-100 transition duration-300">
                <span className="bg-black/60 backdrop-blur-xs text-amber-100/90 px-2.5 py-0.5 rounded-full text-[8px] font-mono tracking-widest uppercase shadow-md border border-white/10">
                  ‹ Swipe / Geser Layar untuk Ganti Filter ›
                </span>
              </div>
            )}

            {/* Top Notification Toast (Positioned at TOP of camera viewfinder, away from shutter button) */}
            {topNotice && (
              <div className="absolute top-2.5 inset-x-0 z-40 flex justify-center pointer-events-none animate-fadeIn">
                <div className="bg-emerald-950/90 backdrop-blur-md border border-emerald-400/80 text-emerald-200 px-3.5 py-1 rounded-full text-xs font-mono font-bold shadow-2xl tracking-wide flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{topNotice}</span>
                </div>
              </div>
            )}

          </div>

          {/* Bottom Frame Chin Preview: Classic Standard Paper Strip Only */}
          {!isGraphicFrameMode && (
            <div className="relative z-20 text-center pt-1 pb-1 flex-shrink-0 flex flex-col items-center w-full">
              {/* Guest Name in calligraphy */}
              <h3 
                style={{ 
                  color: primaryTextColor,
                  fontFamily: "'Parisienne', 'Alex Brush', 'Great Vibes', cursive",
                  textShadow: '0 1px 8px rgba(0,0,0,0.1)'
                }}
                className="text-xl sm:text-2xl font-normal leading-tight my-0.5 px-2 truncate max-w-full"
              >
                {formattedGuestName || (isWedding ? couple : (activeEvent?.eventName || 'Nama Tamu'))}
              </h3>

              {/* 3. Event Badge: WEDDING / CAR FREE DAY */}
              <span 
                className="text-[7.5px] sm:text-[9px] font-black tracking-[0.25em] uppercase leading-none mb-1 opacity-90"
                style={{ color: primaryTextColor, fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif" }}
              >
                {isWedding ? 'WEDDING' : (activeEvent?.eventName || 'EVENT').toUpperCase()}
              </span>

              {/* 4. Primary Divider Line with Center Diamond Accent */}
              <div className="flex items-center justify-center gap-1.5 w-full my-0.5">
                <span className="w-10 sm:w-14 h-[1px] rounded-full" style={{ backgroundColor: accentColor }} />
                <span className="w-1.5 h-1.5 rotate-45 flex-shrink-0" style={{ backgroundColor: accentColor }} />
                <span className="w-10 sm:w-14 h-[1px] rounded-full" style={{ backgroundColor: accentColor }} />
              </div>

              {/* 5. Date */}
              <div 
                className="text-[7.5px] sm:text-[8.5px] font-sans font-bold tracking-wider"
                style={{ color: primaryTextColor }}
              >
                <span>{getEventFormattedDate(activeEvent)}</span>
              </div>

              {/* 6. Venue / Location Text */}
              {activeEvent?.venue && (
                <div 
                  className="text-[7px] sm:text-[8px] font-bold tracking-wider uppercase mt-0.5 truncate max-w-[90%]"
                  style={{ 
                    color: primaryTextColor,
                    fontFamily: "'Playfair Display', 'Cinzel', sans-serif" 
                  }}
                >
                  <span>{venueText}</span>
                </div>
              )}

              {/* 7. Custom Message / Pesan Singkat */}
              {customMessage && (
                <p 
                  className="text-[8.5px] sm:text-[10px] font-medium italic truncate max-w-full px-2 mt-0.5 leading-tight tracking-normal"
                  style={{ 
                    color: primaryTextColor, 
                    fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" 
                  }}
                >
                  {customMessage}
                </p>
              )}
            </div>
          )}

        </div>

      </div>

      {/* ================= 🌟 3. UNIFIED BOTTOM CONTROLS PANEL (RESPONSIVE & NON-OVERLAPPING) 🌟 ================= */}
      <div className="relative z-30 w-full max-w-sm sm:max-w-md mx-auto flex-shrink-0 flex flex-col items-center gap-1 sm:gap-2 pt-1 pb-1 sm:pb-2">
        
        {/* Row 1: Tab Switcher Pills */}
        <div className="flex items-center gap-1 p-0.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 shadow-md">
          <button
            onClick={() => {
              isProgrammaticScrollRef.current = true;
              setControlTab('accessories');
              setTimeout(() => { isProgrammaticScrollRef.current = false; }, 500);
            }}
            className={`px-3 py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
              controlTab === 'accessories'
                ? 'bg-gradient-to-r from-amber-600 to-rose-900 text-white shadow-sm'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Smile size={12} />
            <span>Aksesoris AR</span>
          </button>

          <button
            onClick={() => {
              isProgrammaticScrollRef.current = true;
              setControlTab('filters');
              setTimeout(() => { isProgrammaticScrollRef.current = false; }, 500);
            }}
            className={`px-3 py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
              controlTab === 'filters'
                ? 'bg-gradient-to-r from-amber-600 to-rose-900 text-white shadow-sm'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal size={12} />
            <span>Tone Filter</span>
          </button>
        </div>

        {/* Row 2: Shutter Carousel (Dynamic AR Lenses or Tone Filters) */}
        {controlTab === 'accessories' ? (
          <div 
            ref={accessoryCarouselRef}
            onScroll={handleAccessoryScroll}
            className="w-full overflow-x-auto no-scrollbar py-1.5 sm:py-2 flex justify-start items-center touch-pan-x snap-x snap-mandatory scroll-smooth"
          >
            <div className="flex items-center gap-3 min-w-max px-[calc(50vw-28px)] sm:px-[calc(192px-28px)]">
              {AR_ACCESSORIES.map(acc => {
                const isActive = selectedAccessory === acc.id;
                const IconComp = ACCESSORY_ICONS[acc.id]?.icon || Crown;
                const iconColor = ACCESSORY_ICONS[acc.id]?.color || 'text-amber-300';
                return (
                  <button
                    key={acc.id}
                    ref={el => (accessoryRefs.current[acc.id] = el)}
                    onClick={() => {
                      if (isActive) {
                        handleShutterClick();
                      } else {
                        selectAccessoryByClick(acc.id);
                      }
                    }}
                    disabled={capturing}
                    className={`flex flex-col items-center gap-1 transition-all duration-300 cursor-pointer snap-center flex-shrink-0 ${
                      isActive ? 'scale-100 opacity-100 z-20' : 'scale-90 opacity-40 hover:opacity-80 hover:scale-95'
                    }`}
                    title={isActive ? "Ketuk untuk Memotret" : `Pilih ${acc.name}`}
                  >
                    <div
                      className={`rounded-full flex items-center justify-center transition-all duration-300 relative ${
                        isActive
                          ? capturing
                            ? 'w-14 h-14 sm:w-16 sm:h-16 ring-2 sm:ring-4 ring-rose-500 bg-rose-700 animate-pulse shadow-[0_0_20px_rgba(244,63,94,0.8)]'
                            : 'w-14 h-14 sm:w-16 sm:h-16 ring-2 sm:ring-4 ring-white ring-offset-2 ring-offset-black bg-gradient-to-br from-amber-500/70 via-amber-600/80 to-rose-950 shadow-[0_0_15px_rgba(255,255,255,0.6)] active:scale-95'
                          : 'w-10 h-10 sm:w-11 sm:h-11 bg-black/70 border border-white/20'
                      }`}
                    >
                      <IconComp size={isActive ? 24 : 17} className={isActive ? 'text-white drop-shadow-lg' : iconColor} />
                      {isActive && (
                        <span className="absolute inset-[-3px] rounded-full border border-white/40 pointer-events-none animate-pulse" />
                      )}
                    </div>
                    <span className={`text-[8px] sm:text-[8.5px] font-mono tracking-wider uppercase transition-colors truncate max-w-[70px] ${
                      isActive ? 'text-amber-200 font-bold drop-shadow-sm' : 'text-gray-500'
                    }`}>
                      {acc.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div 
            ref={filterCarouselRef}
            onScroll={handleFilterScroll}
            className="w-full overflow-x-auto no-scrollbar py-1.5 sm:py-2 flex justify-start items-center touch-pan-x snap-x snap-mandatory scroll-smooth"
          >
            <div className="flex items-center gap-3 min-w-max px-[calc(50vw-28px)] sm:px-[calc(192px-28px)]">
              {CAMERA_FILTERS.map(filter => {
                const isActive = selectedFilter === filter.id;
                const IconComp = filter.icon || Sparkles;
                return (
                  <button
                    key={filter.id}
                    ref={el => (filterRefs.current[filter.id] = el)}
                    onClick={() => {
                      if (isActive) {
                        handleShutterClick();
                      } else {
                        selectFilterByClick(filter.id);
                      }
                    }}
                    disabled={capturing}
                    className={`flex flex-col items-center gap-1 transition-all duration-300 cursor-pointer snap-center flex-shrink-0 ${
                      isActive ? 'scale-100 opacity-100 z-20' : 'scale-90 opacity-40 hover:opacity-80 hover:scale-95'
                    }`}
                    title={isActive ? "Ketuk untuk Memotret" : `Pilih filter ${filter.label}`}
                  >
                    <div
                      className={`rounded-full flex flex-col items-center justify-center transition-all duration-300 relative ${
                        isActive
                          ? capturing
                            ? 'w-14 h-14 sm:w-16 sm:h-16 ring-2 sm:ring-4 ring-rose-500 bg-rose-700 animate-pulse shadow-[0_0_20px_rgba(244,63,94,0.8)]'
                            : `w-14 h-14 sm:w-16 sm:h-16 ring-2 sm:ring-4 ring-white ring-offset-2 ring-offset-black bg-gradient-to-br ${filter.gradient} shadow-[0_0_15px_rgba(255,255,255,0.6)] active:scale-95`
                          : 'w-10 h-10 sm:w-11 sm:h-11 bg-black/70 border border-white/20'
                      }`}
                    >
                      <IconComp size={isActive ? 20 : 15} className="text-white drop-shadow-md" />
                      <span className="text-[7px] font-mono font-bold text-white tracking-widest uppercase drop-shadow-sm">
                        {filter.short}
                      </span>
                      {isActive && (
                        <span className="absolute inset-[-3px] rounded-full border border-white/40 pointer-events-none animate-pulse" />
                      )}
                    </div>
                    <span className={`text-[8px] sm:text-[8.5px] font-mono tracking-wider uppercase transition-colors truncate max-w-[70px] ${
                      isActive ? 'text-amber-200 font-bold drop-shadow-sm' : 'text-gray-500'
                    }`}>
                      {filter.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Row 3: Bottom Dock (Gallery Thumbnail, Status Hint, Flip Camera) */}
        <div className="w-full px-5 flex items-center justify-between">
          {/* Left: Gallery Thumbnail Button */}
          <button
            onClick={() => setShowPreviewModal(true)}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#1C1C1E] border border-amber-400/50 overflow-hidden flex items-center justify-center text-white text-xs font-mono font-bold shadow-lg active:scale-95 transition cursor-pointer relative group flex-shrink-0"
            title="Buka Preview Foto & Strip"
          >
            {capturedPhotos.length > 0 ? (
              <>
                <img 
                  src={capturedPhotos[capturedPhotos.length - 1].dataUrl} 
                  alt="Hasil Foto" 
                  className="w-full h-full object-cover group-hover:scale-110 transition duration-300" 
                />
                <div className="absolute bottom-0 right-0 bg-amber-400 text-black text-[8px] font-black px-1.5 py-0.2 rounded-tl-md font-mono shadow-sm">
                  {capturedPhotos.length}/{targetPhotoCount}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-bold text-amber-300 font-mono">0/{targetPhotoCount}</span>
              </div>
            )}
          </button>

          {/* Center: Tap Hint or Capturing Status */}
          <div className="text-center pointer-events-none px-2">
            <span className="text-[8px] sm:text-[9px] font-mono tracking-widest text-white/50 uppercase">
              {capturing ? 'Memotret...' : (cameraError ? 'Kamera Belum Terhubung' : (!isCameraReady ? 'Menyiapkan Kamera...' : 'Ketuk Lingkaran untuk Memotret'))}
            </span>
          </div>

          {/* Right: Next / Proceed Button or Flip Camera */}
          {isComplete ? (
            <button
              onClick={() => {
                if (!isEjecting) {
                  setIsEjecting(true);
                  setEjectPhase('printing');
                  playProCekirekSound();
                } else if (ejectPhase === 'done') {
                  handleContinueToVoice();
                } else {
                  setEjectPhase('done');
                }
              }}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-700 border border-emerald-300/60 text-white flex items-center justify-center shadow-lg active:scale-95 transition cursor-pointer flex-shrink-0"
              title="Lanjut ke Hasil Cetak"
            >
              <ArrowRight size={18} />
            </button>
          ) : (
            <button
              onClick={handleToggleCamera}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#1C1C1E] border border-white/20 text-white flex items-center justify-center shadow-lg active:scale-90 transition cursor-pointer flex-shrink-0"
              title="Putar Kamera"
            >
              <RefreshCw size={17} className="text-gray-300" />
            </button>
          )}
        </div>

      </div>

      {/* ================= 🌟 4. INSTANT CAMERA PHOTO STRIP EJECTION & "FOTO SIAP!" SCREEN 🌟 ================= */}
      <AnimatePresence>
        {isEjecting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="fixed inset-0 z-[180] bg-[#0E080C]/96 backdrop-blur-xl flex flex-col items-center justify-between p-3.5 sm:p-5 pb-[max(env(safe-area-inset-bottom),14px)] select-none overflow-hidden font-sans"
          >
            {/* Top Area: Mechanical Printer Housing (Permanently anchored at top throughout printing & done) */}
            <div className="w-full max-w-md flex flex-col items-center z-40 flex-shrink-0 pt-1">
              {/* Top Bar: Brand Badge & Skip / Status Pill */}
              <div className="w-full flex items-center justify-between px-1 mb-2">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[10.5px] sm:text-[11px] font-mono tracking-wider text-amber-200 uppercase shadow-sm">
                  <Camera size={13} className="text-amber-300" />
                  <span>Sirklenice Instant Cam</span>
                </div>

                {ejectPhase === 'printing' ? (
                  <button
                    onClick={() => setEjectPhase('done')}
                    className="text-[11px] sm:text-xs text-white/70 hover:text-white px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 transition cursor-pointer flex items-center gap-1 shadow-sm active:scale-95"
                    title="Lewati Animasi"
                  >
                    <span>Lewati</span>
                    <ChevronRight size={13} />
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10.5px] font-mono tracking-wider shadow-sm">
                    <CheckCircle2 size={12} className="text-emerald-400" />
                    <span>READY</span>
                  </div>
                )}
              </div>

              {/* Dispenser Slot Top Bar (Mechanical Housing) */}
              <div className="relative z-30 w-full max-w-[280px] xs:max-w-[310px] sm:max-w-[340px] bg-gradient-to-b from-[#2d2c31] via-[#1d1c21] to-[#121115] border border-white/20 rounded-2xl sm:rounded-3xl p-2.5 sm:p-3 shadow-[0_20px_50px_rgba(0,0,0,0.9)] flex flex-col items-center gap-1.5 sm:gap-2">
                <AnimatePresence mode="wait">
                  {ejectPhase === 'printing' ? (
                    <motion.div
                      key="status-printing"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center justify-center gap-2"
                    >
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
                      </span>
                      <span className="text-[11px] sm:text-xs font-mono font-bold tracking-wider text-amber-300 uppercase animate-pulse">
                        Mencetak Photo Strip...
                      </span>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="status-done"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3 }}
                      className="flex flex-col items-center justify-center gap-0.5"
                    >
                      <div className="flex items-center justify-center gap-2">
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60"></span>
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                        </span>
                        <span className="text-[11px] sm:text-xs font-mono font-bold tracking-wider text-emerald-400 uppercase">
                          Foto Selesai Dicetak
                        </span>
                      </div>
                      <span className="text-[9.5px] sm:text-[10px] text-amber-200/80 font-serif italic">
                        Strip foto siap diambil & disimpan
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* The Physical Aperture Slit (Mechanical slot from which paper hangs) */}
                <div className="relative w-full h-3 sm:h-3.5 bg-black rounded-full border border-white/15 shadow-[inset_0_3px_8px_rgba(0,0,0,0.95)] flex items-center justify-center overflow-hidden">
                  {ejectPhase === 'printing' ? (
                    <div className="w-1/2 h-[2px] bg-gradient-to-r from-transparent via-amber-300/40 to-transparent" />
                  ) : (
                    <div className="w-2/3 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />
                  )}
                </div>
              </div>
            </div>

            {/* Middle: Photo Strip Container (Permanently attached to and hanging from printer slit) */}
            <div className="relative z-20 w-full flex justify-center items-start flex-1 min-h-0 -mt-2.5 sm:-mt-3 overflow-hidden py-1">
              <motion.div
                initial={{ y: '-91%', rotate: 0 }}
                animate={{
                  y: '0%',
                  rotate: ejectPhase === 'done' ? [0, -0.5, 0.3, 0] : 0,
                }}
                transition={{
                  y: { duration: 2.2, ease: [0.15, 0.9, 0.25, 1] },
                  rotate: { duration: 0.5, ease: 'easeOut', delay: 2.15 }
                }}
                onAnimationComplete={() => {
                  setEjectPhase('done');
                }}
                className="relative flex flex-col items-center bg-[#FAF8F5] rounded-2xl p-1 sm:p-1.5 shadow-[0_25px_60px_rgba(0,0,0,0.95),0_0_20px_rgba(245,215,127,0.12)] border-2 border-white/40 ring-1 ring-black/40 transition-all duration-300"
              >
                {/* Photostrip Canvas */}
                <canvas
                  ref={ejectCanvasRef}
                  className="w-auto h-auto max-h-[50vh] xs:max-h-[54vh] sm:max-h-[58vh] max-w-[210px] xs:max-w-[240px] sm:max-w-[270px] block rounded-xl shadow-inner"
                />

                {/* Glossy Photo Paper Sheen Reflection */}
                <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/15 to-white/5 pointer-events-none rounded-2xl" />

                {/* Paper bottom edge shadow */}
                <div className="absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-black/10 to-transparent pointer-events-none rounded-b-xl" />
              </motion.div>
            </div>

            {/* Bottom Action Controls: Skip during printing OR Retake, Download, and Continue when done */}
            <div className="relative z-40 w-full max-w-md mx-auto flex items-center justify-center pt-1.5 pb-1 flex-shrink-0">
              <AnimatePresence mode="wait">
                {ejectPhase === 'printing' ? (
                  <motion.div
                    key="printing-btn"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="w-full flex justify-center"
                  >
                    <button
                      onClick={() => setEjectPhase('done')}
                      className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-gray-300 hover:text-white font-medium text-xs backdrop-blur-md border border-white/10 transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 shadow-md"
                    >
                      <span>Lewati Animasi Cetak</span>
                      <ChevronRight size={14} />
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="done-btns"
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35 }}
                    className="w-full flex items-center gap-2.5"
                  >
                    {/* Ulang Button (Retake) */}
                    <button
                      onClick={handleRetakeAll}
                      className="px-3.5 sm:px-4 py-3 sm:py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-md"
                      title="Foto Ulang Semua Pose"
                    >
                      <RotateCcw size={15} />
                      <span>Ulang</span>
                    </button>

                    {/* Quick Direct Download Button */}
                    <button
                      onClick={handleQuickDownloadStrip}
                      className="p-3 sm:p-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-amber-300 hover:text-amber-200 flex items-center justify-center active:scale-95 transition cursor-pointer shadow-md flex-shrink-0"
                      title="Unduh Strip Foto Langsung"
                    >
                      <Download size={16} />
                    </button>

                    {/* Lanjutkan Gold Button (Proceed to Voice / Result) */}
                    <button
                      onClick={handleContinueToVoice}
                      className="flex-1 py-3 sm:py-3.5 px-5 sm:px-7 rounded-xl bg-gradient-to-r from-[#B59150] via-[#C4A46C] to-[#B59150] hover:brightness-110 text-white font-serif font-bold text-xs sm:text-sm shadow-xl shadow-amber-950/40 flex items-center justify-center gap-2 active:scale-98 transition cursor-pointer border border-[#E5C158]/40"
                      title="Lanjutkan ke Rekam Ucapan"
                    >
                      <span>Lanjutkan</span>
                      <ArrowRight size={16} />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= 🌟 5. VERTICAL PHOTO STRIP PREVIEW MODAL 🌟 ================= */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-[160] bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <div className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-[#170A12] border border-amber-400/40 p-4 text-white shadow-2xl flex flex-col items-center gap-3 max-h-[92vh] overflow-y-auto no-scrollbar">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between w-full pb-2 border-b border-white/10">
              <div className="flex flex-col">
                <span className="text-xs font-serif font-bold text-amber-300 uppercase tracking-widest">
                  Preview Strip Foto
                </span>
                <span className="text-[10px] text-gray-400 font-mono">
                  {capturedPhotos.length} dari {targetPhotoCount} Pose Terambil
                </span>
              </div>
              <button
                onClick={() => {
                setShowPreviewModal(false);
                try {
                  if (window.history.state?.type === 'camera_preview') {
                    window.history.back();
                  }
                } catch (e) {}
              }}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white text-xs transition cursor-pointer"
                title="Tutup Preview"
              >
                <X size={16} />
              </button>
            </div>

            {/* Photo Strip Retina Canvas Preview - Scrollable Viewport */}
            <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden my-1 py-2 px-1 flex flex-col items-center no-scrollbar touch-pan-y border border-white/10 rounded-xl bg-black/50">
              <canvas 
                ref={modalCanvasRef} 
                className="w-full max-w-[260px] xs:max-w-[280px] sm:max-w-[300px] h-auto block shadow-2xl rounded-xl mx-auto border border-amber-400/40" 
              />
            </div>

            {/* Modal Bottom Action Button */}
            <div className="w-full pt-1">
              {!isComplete ? (
                <button
                  onClick={() => setShowPreviewModal(false)}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition cursor-pointer"
                >
                  <Camera size={14} />
                  <span>Lanjut Foto Pose {nextPhotoNum}</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    setShowPreviewModal(false);
                    if (!isEjecting) {
                      setIsEjecting(true);
                      setEjectPhase('printing');
                      playProCekirekSound();
                    } else if (ejectPhase === 'done') {
                      handleContinueToVoice();
                    } else {
                      setEjectPhase('done');
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition cursor-pointer"
                >
                  <Check size={14} />
                  <span>Selesai & Lihat Strip</span>
                </button>
              )}
            </div>

          </div>
        </div>
      )}

    </div>
  );
}