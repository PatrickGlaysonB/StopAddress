import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { X } from 'lucide-react';

type Props = {
  onResult: (text: string) => void;
  onClose: () => void;
  label: string;
  noCamera: string;
  noCameraHint: string;
  upload: string;
  fileError: string;
};

type CamState = 'starting' | 'on' | 'error';

/** Сканирует QR через камеру или картинку. Всё локально (jsQR), видео и файлы никуда не отправляются. */
const QrScanner: React.FC<Props> = ({ onResult, onClose, label, noCamera, noCameraHint, upload, fileError }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const camRef = useRef<CamState>('starting');
  const [cam, setCam] = useState<CamState>('starting');
  const [fileErr, setFileErr] = useState(false);
  const doneRef = useRef(false);

  useEffect(() => {
    camRef.current = 'starting';
    setCam('starting');
    let stream: MediaStream | null = null;
    let raf = 0;

    const tick = () => {
      if (doneRef.current || camRef.current !== 'on') return;
      const video = videoRef.current;
      if (video && video.readyState === 4) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx && w > 0 && h > 0) {
          ctx.drawImage(video, 0, 0, w, h);
          const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
          if (code?.data) {
            doneRef.current = true;
            onResult(code.data);
            return;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-camera');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (doneRef.current) return;
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (doneRef.current) return;
        camRef.current = 'on';
        setCam('on');
        raf = requestAnimationFrame(tick);
      } catch {
        if (doneRef.current) return;
        camRef.current = 'error';
        setCam('error');
      }
    };

    start();
    return () => {
      doneRef.current = true;
      cancelAnimationFrame(raf);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  /* Загрузка картинки с QR (fallback, когда камеры нет или доступ запрещён) */
  const onFile = (f: File | null) => {
    setFileErr(false);
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 1280 / img.width);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
        if (code?.data) onResult(code.data);
        else setFileErr(true);
      } else setFileErr(true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setFileErr(true);
    };
    img.src = url;
  };

  return (
    <div className="qr-overlay" role="dialog" aria-modal="true">
      <div className="qr-modal glass">
        {cam === 'error' ? (
          <div className="qr-fallback">
            <p className="qr-error">{noCamera}</p>
            <p className="qr-hint">{noCameraHint}</p>
            <label className="btn ghost qr-upload">
              {upload}
              <input
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                onChange={(e) => onFile(e.target.files?.[0] ?? null)}
                className="hidden-file"
              />
            </label>
            {fileErr && <p className="modal-err">{fileError}</p>}
            <button className="btn ghost" onClick={onClose}><X size={16} aria-hidden="true" /></button>
          </div>
        ) : (
          <>
            <video ref={videoRef} className="qr-video" playsInline muted />
            <div className="qr-frame" />
            {cam === 'starting' && <div className="qr-caption">…</div>}
            <button className="btn ghost qr-close" onClick={onClose}>✕</button>
          </>
        )}
      </div>
    </div>
  );
};

export default QrScanner;
