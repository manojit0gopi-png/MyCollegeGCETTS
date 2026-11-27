import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, QrCode, Upload, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { CampusLocation, QRCodeRecord } from '../types';

interface QRScannerModalProps {
  open: boolean;
  onClose: () => void;
  onLocationScanned: (location: CampusLocation) => void;
  availableQRCodes: QRCodeRecord[];
}

export function QRScannerModal({
  open,
  onClose,
  onLocationScanned,
  availableQRCodes,
}: QRScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject as MediaStream | null;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setError(null);
    }
    return () => {
      stopCamera();
    };
  }, [open]);

  const handleDecodedPayload = async (rawPayload: string) => {
    if (scanning) return;
    setScanning(true);
    setError(null);
    try {
      const res = await apiRequest<{ location: CampusLocation }>('/api/qr/scan', {
        method: 'POST',
        body: JSON.stringify({ rawPayload }),
      });
      stopCamera();
      onLocationScanned(res.location);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to recognize MyCollegeGCETTS QR code.'
      );
    } finally {
      setScanning(false);
    }
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable in this browser. Upload a QR image or choose a campus marker below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraActive(true);
      }
    } catch {
      setError('Camera permission denied or no camera detected. You can upload a QR image instead.');
    }
  };

  useEffect(() => {
    if (!cameraActive) return;
    let rafId = 0;
    const scanFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code?.data) {
            handleDecodedPayload(code.data);
            return;
          }
        }
      }
      rafId = requestAnimationFrame(scanFrame);
    };
    rafId = requestAnimationFrame(scanFrame);
    return () => cancelAnimationFrame(rafId);
  }, [cameraActive]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          handleDecodedPayload(decoded.data);
        } else {
          setError('No valid QR code found inside the uploaded image.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-blue-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Scan Campus Location QR Code
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-600">
            Point your camera at a posted classroom, lab, or washroom QR sticker—or upload a downloaded MyCollegeGCETTS QR image—to populate the complaint location automatically.
          </p>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={cameraActive ? stopCamera : startCamera}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>{cameraActive ? 'Stop Camera' : 'Start Camera Scanner'}</span>
            </button>

            <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              <span>Upload QR Image</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleImageUpload}
              />
            </label>
          </div>

          {cameraActive && (
            <div className="relative rounded-lg overflow-hidden border border-slate-300 bg-black aspect-video">
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                muted
                playsInline
              />
            </div>
          )}
          <canvas ref={canvasRef} className="hidden" />

          <div className="pt-3 border-t border-slate-200">
            <div className="text-xs font-medium text-slate-500 mb-2">
              Quick Scan Campus QR Tags (Direct Lookup)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
              {availableQRCodes.map((qr) => (
                <button
                  key={qr.id}
                  type="button"
                  onClick={() => handleDecodedPayload(qr.payloadUrl)}
                  className="flex items-start gap-2.5 p-2.5 text-left rounded-lg border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 transition-colors"
                >
                  <QrCode className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {qr.buildingName} · {qr.roomCode}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {qr.code}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
