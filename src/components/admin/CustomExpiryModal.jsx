import { useState, useEffect, useMemo } from 'react';
import { X, Clock, Calendar, Plus, Minus, Sparkles, Check, AlertCircle } from 'lucide-react';
import { PACKAGES } from '../../data/mockEvents';
import { useHardwareBackModal } from '../../hooks/useHardwareBackModal';

const DAY_MS = 24 * 60 * 60 * 1000;

function toLocalDateInputValue(timestamp) {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatIndoDate(timestamp) {
  if (!timestamp) return 'Belum ditentukan';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return 'Belum ditentukan';
  return d.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function computeAdjustedTimestamp(currentExpiresAt, deltaDays) {
  const now = Date.now();
  const baseTime =
    deltaDays > 0
      ? currentExpiresAt && currentExpiresAt > now
        ? currentExpiresAt
        : now
      : currentExpiresAt || now;
  return Math.max(0, baseTime + deltaDays * DAY_MS);
}

/**
 * Clean, user-friendly modal for customizing an event's active period
 * (quick presets, custom +/- days with live date preview, or exact calendar date).
 */
export default function CustomExpiryModal({
  event,
  onClose,
  onAdjustDays,
  onExtendPackage,
  onSetDate,
  onSetExpiredNow,
}) {
  const [activeTab, setActiveTab] = useState('days'); // 'days' | 'date'
  const [customDays, setCustomDays] = useState(1);
  const [dateInput, setDateInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useHardwareBackModal(Boolean(event), onClose, 'custom_expiry');

  useEffect(() => {
    if (!event) return;
    setCustomDays(1);
    setDateInput(toLocalDateInputValue(event.expiresAt || Date.now() + 7 * DAY_MS));
  }, [event?.id, event?.expiresAt]);

  const now = Date.now();
  const isExpired = !event?.expiresAt || now > event.expiresAt;
  const daysLeft = event?.expiresAt
    ? Math.max(0, Math.ceil((event.expiresAt - now) / DAY_MS))
    : 0;
  const pkgInfo = PACKAGES[event?.package] || PACKAGES.standard;

  const previewAddTs = useMemo(
    () => (event ? computeAdjustedTimestamp(event.expiresAt, customDays) : null),
    [event, customDays]
  );
  const previewSubTs = useMemo(
    () => (event ? computeAdjustedTimestamp(event.expiresAt, -customDays) : null),
    [event, customDays]
  );

  const selectedDatePreview = useMemo(() => {
    if (!dateInput) return null;
    const parts = dateInput.split('-');
    if (parts.length !== 3) return null;
    const d = new Date(
      parseInt(parts[0], 10),
      parseInt(parts[1], 10) - 1,
      parseInt(parts[2], 10),
      23,
      59,
      59
    );
    const ts = d.getTime();
    if (Number.isNaN(ts)) return null;
    const diffDays = Math.ceil((ts - Date.now()) / DAY_MS);
    return { ts, diffDays };
  }, [dateInput]);

  if (!event) return null;

  const runAction = async (fn) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await fn();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-3xl border border-[#E5DACB] shadow-2xl text-stone-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#FAF7F2] border-b border-[#E5DACB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#6B111F] text-[#F5D77F] flex items-center justify-center flex-shrink-0 shadow-xs">
              <Clock size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-serif font-bold text-stone-900 truncate">
                Atur Masa Aktif Event
              </h3>
              <p className="text-[11px] text-stone-500 truncate">
                {event.displayName} • {pkgInfo.name} ({pkgInfo.activeDays}h)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-stone-200/70 text-stone-500 hover:text-stone-800 flex items-center justify-center transition cursor-pointer"
            title="Tutup"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Current Status Card */}
          <div
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
              isExpired
                ? 'bg-rose-50/70 border-rose-200'
                : 'bg-emerald-50/70 border-emerald-200'
            }`}
          >
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-stone-500 block">
                Berlaku Hingga
              </span>
              <p className="text-xs sm:text-sm font-serif font-bold text-stone-900 mt-0.5 truncate">
                {formatIndoDate(event.expiresAt)}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap flex-shrink-0 ${
                isExpired
                  ? 'bg-rose-600 text-white'
                  : 'bg-emerald-700 text-white'
              }`}
            >
              {isExpired ? 'Kedaluwarsa' : `Sisa ${daysLeft} Hari`}
            </span>
          </div>

          {/* Segmented Tabs: Tambah/Kurangi Hari | Pilih Tanggal */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#FAF7F2] border border-[#E5DACB]">
            <button
              type="button"
              onClick={() => setActiveTab('days')}
              className={`py-2 px-3 rounded-xl text-xs font-serif font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'days'
                  ? 'bg-[#6B111F] text-[#F5D77F] shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Clock size={13} />
              <span>Tambah / Kurangi Hari</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('date')}
              className={`py-2 px-3 rounded-xl text-xs font-serif font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'date'
                  ? 'bg-[#6B111F] text-[#F5D77F] shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Calendar size={13} />
              <span>Pilih Tanggal</span>
            </button>
          </div>

          {activeTab === 'days' ? (
            <div className="space-y-4">
              {/* Custom Stepper */}
              <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E5DACB] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-serif font-bold text-stone-800">
                      Jumlah Hari Custom
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Ketik atau geser jumlah hari lalu pilih tambah/kurangi
                    </p>
                  </div>
                  <div className="inline-flex items-center rounded-xl bg-white border border-[#E5DACB] overflow-hidden shadow-2xs flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setCustomDays((prev) => Math.max(1, prev - 1))}
                      className="w-8 h-8 flex items-center justify-center text-stone-600 hover:bg-stone-100 hover:text-stone-900 font-bold text-sm transition cursor-pointer"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={customDays}
                      onChange={(e) =>
                        setCustomDays(Math.min(365, Math.max(1, parseInt(e.target.value, 10) || 1)))
                      }
                      className="w-12 h-8 text-center text-xs font-mono font-bold text-stone-900 border-x border-[#E5DACB] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomDays((prev) => Math.min(365, prev + 1))}
                      className="w-8 h-8 flex items-center justify-center text-stone-600 hover:bg-stone-100 hover:text-stone-900 font-bold text-sm transition cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Action Buttons with Live Date Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => runAction(() => onAdjustDays(event, customDays))}
                    className="p-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-left transition active:scale-95 cursor-pointer shadow-xs"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-serif font-bold">
                      <Plus size={14} />
                      <span>Tambah +{customDays} Hari</span>
                    </div>
                    <p className="text-[10px] text-emerald-100 mt-0.5 truncate">
                      Jadi: {formatIndoDate(previewAddTs)}
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => runAction(() => onAdjustDays(event, -customDays))}
                    className="p-2.5 rounded-2xl bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-left transition active:scale-95 cursor-pointer shadow-xs"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-serif font-bold">
                      <Minus size={14} />
                      <span>Kurangi −{customDays} Hari</span>
                    </div>
                    <p className="text-[10px] text-rose-100 mt-0.5 truncate">
                      Jadi: {formatIndoDate(previewSubTs)}
                    </p>
                  </button>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="space-y-2">
                <p className="text-[11px] font-serif font-bold text-stone-600">
                  Pilih Cepat Sekali Klik
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => runAction(() => onExtendPackage(event))}
                    className="px-3 py-1.5 rounded-xl bg-[#6B111F] hover:bg-[#8A1828] text-[#F5D77F] text-[11px] font-serif font-bold inline-flex items-center gap-1 transition active:scale-95 cursor-pointer shadow-2xs"
                  >
                    <Sparkles size={11} />
                    <span>+ Sesuai Paket ({pkgInfo.activeDays}h)</span>
                  </button>
                  {[1, 3, 7, 14, 30].map((d) => (
                    <button
                      key={`add-${d}`}
                      type="button"
                      disabled={isSaving}
                      onClick={() => runAction(() => onAdjustDays(event, d))}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-mono font-bold transition active:scale-95 cursor-pointer"
                    >
                      +{d}h
                    </button>
                  ))}
                  {[-1, -3, -7].map((d) => (
                    <button
                      key={`sub-${d}`}
                      type="button"
                      disabled={isSaving}
                      onClick={() => runAction(() => onAdjustDays(event, d))}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-mono font-bold transition active:scale-95 cursor-pointer"
                    >
                      {d}h
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Calendar Date Picker */}
              <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E5DACB] space-y-3">
                <div>
                  <label className="text-xs font-serif font-bold text-stone-800 block mb-1">
                    Tanggal Berakhir Event (23:59 WIB)
                  </label>
                  <input
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-white border border-[#E5DACB] text-sm font-mono font-bold text-stone-900 focus:outline-none focus:border-[#6B111F]"
                  />
                </div>

                {selectedDatePreview && (
                  <div className="text-[11px] text-stone-600 flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-[#E5DACB]/70">
                    <span>Preview: {formatIndoDate(selectedDatePreview.ts)}</span>
                    <span
                      className={`font-bold ${
                        selectedDatePreview.diffDays <= 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {selectedDatePreview.diffDays <= 0
                        ? 'Langsung Kedaluwarsa'
                        : `${selectedDatePreview.diffDays} hari dari sekarang`}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isSaving || !dateInput}
                  onClick={() => runAction(() => onSetDate(event, dateInput))}
                  className="w-full py-2.5 rounded-2xl bg-[#6B111F] hover:bg-[#8A1828] disabled:opacity-50 text-[#F5D77F] text-xs font-serif font-bold flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                >
                  <Check size={14} />
                  <span>Simpan Tanggal Berakhir</span>
                </button>
              </div>

              {/* Expire Immediately Shortcut */}
              {!isExpired && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => runAction(() => onSetExpiredNow(event))}
                  className="w-full py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-serif font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <AlertCircle size={13} />
                  <span>Nonaktifkan / Set Kedaluwarsa Sekarang</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
