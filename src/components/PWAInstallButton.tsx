import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  MoreVertical,
  QrCode,
  Share,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

type GuideTab = 'android' | 'ios' | 'other';

const FALLBACK_SHARED_URL =
  'https://ais-pre-lnbljdsrrlfbvhfdzuortz-421425214324.europe-west2.run.app';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact' | 'card' | 'share';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [tab, setTab] = useState<GuideTab>(isIOS ? 'ios' : 'android');
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return FALLBACK_SHARED_URL;
    const origin = window.location.origin;
    if (origin.includes('ais-dev-')) {
      return origin.replace('ais-dev-', 'ais-pre-');
    }
    if (origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
      return FALLBACK_SHARED_URL;
    }
    return origin;
  }, []);

  useEffect(() => {
    if (!showGuide || tab !== 'other') return;
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#09090B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showGuide, tab, shareUrl]);

  // Hide regular install triggers if already running in standalone mode,
  // but keep the "share" trigger visible so users can install on another phone.
  if (isInstalled && variant !== 'share') return null;

  const handlePrimaryClick = async () => {
    if (variant === 'share') {
      setTab('other');
      setShowGuide(true);
      return;
    }
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setTab(isIOS ? 'ios' : 'android');
        setShowGuide(true);
      }
    } else {
      setTab(isIOS ? 'ios' : 'android');
      setShowGuide(true);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'لَفَّة — ريلز بلا تكرار',
          text: 'افتح الرابط في المتصفح وثبّت تطبيق لَفَّة مباشرة على هاتفك:',
          url: shareUrl,
        });
        return;
      } catch {
        // user dismissed or share blocked
      }
    }
    await handleCopyLink();
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          onClick={handlePrimaryClick}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95 whitespace-nowrap shrink-0"
          aria-label="تثبيت التطبيق"
        >
          <Download className="h-3.5 w-3.5 text-[#FF2E5B]" />
          <span>تثبيت</span>
        </button>
      ) : variant === 'share' ? (
        <button
          onClick={handlePrimaryClick}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#2A2A32] bg-[#121215] px-4 py-2.5 text-xs font-bold text-white transition hover:border-white/25 hover:bg-[#1C1C22] active:scale-[0.98] whitespace-nowrap"
        >
          <QrCode className="h-4 w-4 text-[#FF2E5B]" />
          <span>تثبيت على تلفون ثاني (رابط / QR)</span>
        </button>
      ) : variant === 'card' ? (
        <button
          onClick={handlePrimaryClick}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF2E5B] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#FF4770] active:scale-[0.98] whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          <span>تنزيل التطبيق على تلفوني</span>
        </button>
      ) : (
        <button
          onClick={handlePrimaryClick}
          className="flex min-h-[44px] w-full items-center gap-3 rounded-xl bg-[#FF2E5B]/15 px-3.5 py-2.5 text-sm font-semibold text-[#FF5D80] transition hover:bg-[#FF2E5B]/25 active:scale-[0.98] whitespace-nowrap"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>تثبيت / مشاركة للهاتف</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="animate-sheet-up w-full max-w-md rounded-2xl border border-[#232329] bg-[#121215] p-5 text-[#FAFAFA] shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="لَفَّة"
                  className="h-11 w-11 rounded-xl border border-white/10 object-cover"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-white">تثبيت تطبيق لَفَّة</h3>
                  <p className="text-xs text-[#A1A1AA]">على تلفونك أو أي تلفون ثاني خلال ثوانٍ</p>
                </div>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-[#A1A1AA] transition hover:bg-white/10 hover:text-white"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Device / Method Tabs */}
            <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-[#232329] bg-[#0B0B0E] p-1">
              <button
                onClick={() => setTab('android')}
                className={`min-h-[36px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  tab === 'android' ? 'bg-[#FAFAFA] text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                أندرويد كروم
              </button>
              <button
                onClick={() => setTab('ios')}
                className={`min-h-[36px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  tab === 'ios' ? 'bg-[#FAFAFA] text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                آيفون
              </button>
              <button
                onClick={() => setTab('other')}
                className={`min-h-[36px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  tab === 'other' ? 'bg-[#FAFAFA] text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                تلفون ثاني
              </button>
            </div>

            {/* Tab Content */}
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#E4E4E7]">
              {tab === 'android' && (
                <>
                  {isInstallable && (
                    <button
                      onClick={() => install()}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF2E5B] text-sm font-bold text-white transition hover:bg-[#FF4770]"
                    >
                      <Download className="h-4 w-4" />
                      <span>تثبيت الآن بنقرة واحدة</span>
                    </button>
                  )}
                  <div className="flex items-start gap-3 rounded-xl bg-white/5 p-3">
                    <MoreVertical className="mt-0.5 h-5 w-5 shrink-0 text-[#FF2E5B]" />
                    <p>
                      <span className="font-semibold text-white">1.</span> افتح الرابط في متصفح{' '}
                      <span className="font-semibold text-white">قوقل كروم</span> واضغط النقاط الثلاث (⋮) بالأعلى.
                    </p>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl bg-white/5 p-3">
                    <Download className="mt-0.5 h-5 w-5 shrink-0 text-[#FF2E5B]" />
                    <p>
                      <span className="font-semibold text-white">2.</span> اختر{' '}
                      <span className="font-semibold text-white">تثبيت التطبيق</span> أو{' '}
                      <span className="font-semibold text-white">إضافة إلى الشاشة الرئيسية</span> ثم{' '}
                      <span className="font-semibold text-white">تثبيت</span>.
                    </p>
                  </div>
                </>
              )}

              {tab === 'ios' && (
                <>
                  <div className="flex items-start gap-3 rounded-xl bg-white/5 p-3">
                    <Share className="mt-0.5 h-5 w-5 shrink-0 text-[#FF2E5B]" />
                    <p>
                      <span className="font-semibold text-white">1.</span> افتح الرابط في متصفح{' '}
                      <span className="font-semibold text-white">سفاري</span> واضغط زر{' '}
                      <span className="font-semibold text-white">المشاركة</span> بالأسفل.
                    </p>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl bg-white/5 p-3">
                    <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[#FF2E5B]" />
                    <p>
                      <span className="font-semibold text-white">2.</span> انزل واختر{' '}
                      <span className="font-semibold text-white">إضافة إلى الشاشة الرئيسية</span> ثم اضغط{' '}
                      <span className="font-semibold text-white">إضافة</span>.
                    </p>
                  </div>
                </>
              )}

              {tab === 'other' && (
                <div className="space-y-3 text-center">
                  <div className="mx-auto flex h-48 w-48 items-center justify-center rounded-2xl bg-white p-2.5 shadow-inner">
                    {qrDataUrl ? (
                      <img src={qrDataUrl} alt="رمز QR لتثبيت تطبيق لَفَّة" className="h-full w-full" />
                    ) : (
                      <span className="text-xs text-[#52525B]">جارٍ تجهيز الرمز...</span>
                    )}
                  </div>
                  <p className="text-xs text-[#A1A1AA]">
                    وجّه كاميرا التلفون الثاني على الرمز ليفتح التطبيق مباشرة وتثبّته من المتصفح.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={handleCopyLink}
                      className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#2A2A32] bg-[#18181C] text-xs font-bold text-white transition hover:bg-[#222228]"
                    >
                      {copied ? (
                        <>
                          <Check className="h-4 w-4 text-[#10B981]" />
                          <span>تم النسخ!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 text-[#A1A1AA]" />
                          <span>نسخ الرابط</span>
                        </>
                      )}
                    </button>
                    <button
                      onClick={handleNativeShare}
                      className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#FF2E5B] text-xs font-bold text-white transition hover:bg-[#FF4770]"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>إرسال لتلفون ثاني</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[42px] w-full rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/15"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}
    </>
  );
};
