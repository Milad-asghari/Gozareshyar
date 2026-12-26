import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2, Upload } from 'lucide-react';
import { formatDuration, getSupportedAudioMimeType } from '../lib/audio';

interface AudioRecorderBarProps {
  audioBlob: Blob | null;
  audioUrl: string | null;
  audioName: string;
  onAudioReady: (blob: Blob, name: string) => void;
  onClear: () => void;
  disabled?: boolean;
  compact?: boolean;
  allowUpload?: boolean;
  recordLabel?: string;
}

export const AudioRecorderBar: React.FC<AudioRecorderBarProps> = ({
  audioBlob,
  audioUrl,
  audioName,
  onAudioReady,
  onClear,
  disabled = false,
  compact = false,
  allowUpload = true,
  recordLabel = 'شروع ضبط صدا',
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopTracksAndViz = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      stopTracksAndViz();
    };
  }, []);

  const drawWaveform = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const render = () => {
      analyser.getByteFrequencyData(dataArray);
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const barCount = 36;
      const step = Math.floor(dataArray.length / barCount);
      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i++) {
        const val = dataArray[i * step] / 255;
        const barHeight = Math.max(4, val * (height - 6));
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;
        ctx.fillStyle = val > 0.35 ? '#0f766e' : '#5eead4';
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }
      rafRef.current = window.requestAnimationFrame(render);
    };
    render();
  };

  const startRecording = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyserRef.current = analyser;

      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        const ext = finalType.includes('mp4') ? 'm4a' : finalType.includes('ogg') ? 'ogg' : 'webm';
        stopTracksAndViz();
        setIsRecording(false);
        if (blob.size > 0) {
          onAudioReady(blob, `ضبط-صوتی-${formatDuration(elapsed).replace(':', '-')}.${ext}`);
        }
      };

      recorder.start();
      setIsRecording(true);
      setElapsed(0);
      timerRef.current = window.setInterval(() => {
        setElapsed((prev) => prev + 1);
      }, 1000);
      window.requestAnimationFrame(drawWaveform);
    } catch {
      setError('دسترسی به میکروفون امکان‌پذیر نیست. مجوز مرورگر را بررسی کنید یا فایل صوتی آپلود نمایید.');
      stopTracksAndViz();
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i.test(file.name)) {
      setError('لطفاً یک فایل صوتی معتبر (MP3, WAV, M4A, WebM, OGG) انتخاب کنید.');
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      setError('حجم فایل صوتی نباید بیشتر از ۱۸ مگابایت باشد.');
      return;
    }
    onAudioReady(file, file.name);
  };

  if (compact) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {!isRecording ? (
            <button
              type="button"
              disabled={disabled}
              onClick={startRecording}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span>{recordLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-red-700 text-white rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>توقف ضبط</span>
              <span className="font-mono text-xs tabular-nums">{formatDuration(elapsed)}</span>
            </button>
          )}

          {isRecording && (
            <canvas ref={canvasRef} width={160} height={32} className="h-8 w-40 rounded bg-teal-50/70" />
          )}

          {audioBlob && audioUrl && !isRecording && (
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <audio controls src={audioUrl} className="h-7 w-44" />
              <button
                type="button"
                onClick={onClear}
                className="p-1 text-slate-500 hover:text-red-700 transition-colors"
                title="حذف فایل صوتی"
                aria-label="حذف فایل صوتی"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
        {error && <p className="text-xs text-red-700">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (allowUpload && !isRecording) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (allowUpload && !isRecording) {
            handleFile(e.dataTransfer.files?.[0]);
          }
        }}
        className={`rounded-xl border border-dashed p-6 transition-colors text-center ${
          isDragging
            ? 'border-teal-600 bg-teal-50/50'
            : isRecording
              ? 'border-teal-400 bg-teal-50/30'
              : 'border-slate-300 bg-slate-50/60'
        }`}
      >
        {isRecording ? (
          <div className="flex flex-col items-center gap-4">
            <canvas ref={canvasRef} width={320} height={56} className="w-full max-w-xs h-14" />
            <div className="flex items-center gap-3 text-sm text-slate-700">
              <span>در حال ضبط صدا</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium tabular-nums text-teal-800">
                {formatDuration(elapsed)}
              </span>
            </div>
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-red-700 text-white rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>پایان و آماده بررسی</span>
            </button>
          </div>
        ) : audioBlob && audioUrl ? (
          <div className="flex flex-col items-center gap-3">
            <div className="text-sm font-medium text-slate-900 truncate max-w-full">
              {audioName}
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              {(audioBlob.size / 1024).toFixed(0)} کیلوبایت
              <span className="mx-2" aria-hidden="true">·</span>
              آماده تبدیل به گزارش فارسی
            </div>
            <audio controls src={audioUrl} className="w-full max-w-md h-10 mt-1" />
            <div className="flex items-center gap-3 mt-1">
              <button
                type="button"
                disabled={disabled}
                onClick={startRecording}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>ضبط مجدد</span>
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={onClear}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف فایل</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-white border border-slate-200 flex items-center justify-center text-teal-700">
              <Mic className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900">
                صدای گزارش را ضبط کنید یا فایل صوتی بکشید و رها کنید
              </p>
              <p className="text-xs text-slate-500">
                پشتیبانی از MP3، WAV، M4A، WebM و OGG تا حداکثر ۱۸ مگابایت
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={disabled}
                onClick={startRecording}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                <span>{recordLabel}</span>
              </button>
              {allowUpload && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac,.flac"
                    className="hidden"
                    onChange={(e) => {
                      handleFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4" />
                    <span>انتخاب فایل صوتی</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
};
