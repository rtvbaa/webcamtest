import { useState, useRef, useEffect, useCallback } from 'react';
import './App.css';

interface Snapshot {
  dataUrl: string;
  timestamp: string;
  id: number;
}

type StatusType = 'info' | 'error' | 'success';

export default function App() {
  const [isStreaming, setIsStreaming] = useState(false);
  const [status, setStatus] = useState<{ message: string; type: StatusType }>({
    message: 'Готово к работе. Разрешите доступ к камере для начала.',
    type: 'info',
  });
  const [resolution, setResolution] = useState('—');
  const [timer, setTimer] = useState('00:00:00');
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [isSupported, setIsSupported] = useState(true);
  const [isSecure, setIsSecure] = useState(true);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const facingModeRef = useRef<'user' | 'environment'>('user');
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsRef = useRef(0);

  // Проверка поддержки API
  useEffect(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setIsSupported(false);
      setStatus({
        message: '❌ Ваш браузер не поддерживает доступ к камере.',
        type: 'error',
      });
    }

    if (
      location.protocol !== 'https:' &&
      location.hostname !== 'localhost' &&
      location.hostname !== '127.0.0.1'
    ) {
      setIsSecure(false);
      setStatus({
        message: '⚠️ Для работы камеры нужна HTTPS. Откройте через GitHub Pages или localhost.',
        type: 'error',
      });
    }
  }, []);

  // Очистка при размонтировании
  useEffect(() => {
    return () => {
      stopTimer();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startTimer = () => {
    secondsRef.current = 0;
    setTimer('00:00:00');
    timerIntervalRef.current = setInterval(() => {
      secondsRef.current++;
      const h = String(Math.floor(secondsRef.current / 3600)).padStart(2, '0');
      const m = String(Math.floor((secondsRef.current % 3600) / 60)).padStart(2, '0');
      const s = String(secondsRef.current % 60).padStart(2, '0');
      setTimer(`${h}:${m}:${s}`);
    }, 1000);
  };

  const stopTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setIsStreaming(false);
    stopTimer();
    setStatus({ message: 'Камера остановлена.', type: 'info' });
  }, []);

  const startCamera = async () => {
    try {
      if (streamRef.current) {
        stopCamera();
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: facingModeRef.current,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        videoRef.current.onloadedmetadata = () => {
          const track = stream.getVideoTracks()[0];
          const settings = track.getSettings();
          setResolution(
            `${settings.width || videoRef.current!.videoWidth}×${settings.height || videoRef.current!.videoHeight}`
          );
        };
      }

      setIsStreaming(true);
      startTimer();
      setStatus({ message: 'Камера активна. Трансляция идёт.', type: 'success' });
    } catch (err: unknown) {
      const error = err as DOMException;
      console.error('Ошибка доступа к камере:', error);

      if (error.name === 'NotAllowedError') {
        setStatus({
          message: '❌ Доступ к камере запрещён. Разрешите доступ в настройках браузера.',
          type: 'error',
        });
      } else if (error.name === 'NotFoundError') {
        setStatus({
          message: '❌ Камера не найдена. Убедитесь, что камера подключена.',
          type: 'error',
        });
      } else if (error.name === 'NotReadableError') {
        setStatus({
          message: '❌ Камера используется другим приложением.',
          type: 'error',
        });
      } else {
        setStatus({ message: `❌ Ошибка: ${error.message}`, type: 'error' });
      }
    }
  };

  const takeSnapshot = () => {
    if (!streamRef.current || !videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/png');
    const timestamp = new Date().toLocaleTimeString('ru-RU');

    setSnapshots((prev) => [{ dataUrl, timestamp, id: Date.now() }, ...prev]);
    setStatus({ message: `📸 Снимок сделан в ${timestamp}`, type: 'success' });
  };

  const deleteSnapshot = (id: number) => {
    setSnapshots((prev) => prev.filter((s) => s.id !== id));
  };

  const downloadSnapshot = (snap: Snapshot) => {
    const link = document.createElement('a');
    link.download = `snapshot_${snap.timestamp.replace(/:/g, '-')}.png`;
    link.href = snap.dataUrl;
    link.click();
  };

  const switchCamera = async () => {
    facingModeRef.current = facingModeRef.current === 'user' ? 'environment' : 'user';
    await startCamera();
  };

  const isDisabled = !isSupported || !isSecure;

  return (
    <div className="app">
      <h1>📹 Веб-камера</h1>

      <div className="container">
        <div className="video-wrapper">
          <video ref={videoRef} autoPlay playsInline />
          <div className={`video-overlay ${isStreaming ? 'active' : ''}`}>
            <div className="rec-dot"></div>
            <span>LIVE</span>
          </div>
          <div className={`placeholder ${isStreaming ? 'hidden' : ''}`}>
            <div className="placeholder-icon">📷</div>
            <p>Нажмите «Запустить» для активации камеры</p>
          </div>
        </div>

        <div className="controls">
          <button
            className="btn btn-start"
            onClick={startCamera}
            disabled={isStreaming || isDisabled}
          >
            ▶️ Запустить
          </button>
          <button
            className="btn btn-stop"
            onClick={stopCamera}
            disabled={!isStreaming}
          >
            ⏹️ Остановить
          </button>
          <button
            className="btn btn-snapshot"
            onClick={takeSnapshot}
            disabled={!isStreaming}
          >
            📸 Снимок
          </button>
          <button
            className="btn btn-switch"
            onClick={switchCamera}
            disabled={!isStreaming}
          >
            🔄 Сменить камеру
          </button>
        </div>

        {isStreaming && (
          <div className="info-bar">
            <span>Разрешение: {resolution}</span>
            <span className="timer">{timer}</span>
          </div>
        )}

        <div className={`status ${status.type}`}>{status.message}</div>

        {snapshots.length > 0 && (
          <div className="snapshots">
            <h3>📸 Снимки</h3>
            <div className="snapshots-grid">
              {snapshots.map((snap) => (
                <div key={snap.id} className="snapshot-item">
                  <img
                    src={snap.dataUrl}
                    alt={`Снимок ${snap.timestamp}`}
                    title={snap.timestamp}
                    onClick={() => downloadSnapshot(snap)}
                  />
                  <button
                    className="delete-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSnapshot(snap.id);
                    }}
                    title="Удалить"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}
