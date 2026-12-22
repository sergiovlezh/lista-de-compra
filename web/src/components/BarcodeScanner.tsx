import { useEffect, useId, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { Camera, StopCircle } from 'lucide-react'
import { getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

const FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.QR_CODE,
]

const CONTINUOUS_DEBOUNCE_MS = 1600

function playTone(ctx: AudioContext | null) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(50)
  }
  if (!ctx) return
  try {
    const emit = () => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = 820
      gain.gain.value = 0.22
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1)
      osc.stop(ctx.currentTime + 0.1)
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().then(emit).catch(() => {})
    } else {
      emit()
    }
  } catch {
    // Ignore audio synthesis errors
  }
}

interface BarcodeScannerProps {
  onScan: (barcode: string) => void
  onClose?: () => void
  continuousDefault?: boolean
  showModeToggle?: boolean
}

/**
 * Hardened narrow adapter around html5-qrcode:
 * - Reuses and cleanly closes a single AudioContext per mount
 * - Prevents stop()/clear() race conditions on unmount
 * - Supports continuous scanning with per-code debounce
 * - Classifies HTTPS / permission / busy camera errors and logs last error for Diagnostics
 */
export function BarcodeScanner({
  onScan,
  onClose,
  continuousDefault = false,
  showModeToggle = true,
}: BarcodeScannerProps) {
  const locale = useAppStore((s) => s.data.settings.locale)
  const setLastScannerError = useAppStore((s) => s.setLastScannerError)
  const dict = getDict(locale)
  const reactId = useId().replace(/:/g, '')
  const elementId = `ldc-scanner-${reactId}`

  const [started, setStarted] = useState(false)
  const [continuous, setContinuous] = useState(continuousDefault)
  const [error, setError] = useState('')
  const [manualCode, setManualCode] = useState('')
  const [zoom, setZoom] = useState<{ min: number; max: number; step: number; value: number } | null>(null)

  const scannerRef = useRef<Html5Qrcode | null>(null)
  const audioRef = useRef<AudioContext | null>(null)
  const mountedRef = useRef(true)
  const continuousRef = useRef(continuous)
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 })
  const onScanRef = useRef(onScan)

  continuousRef.current = continuous
  onScanRef.current = onScan

  const safelyStopScanner = async () => {
    const instance = scannerRef.current
    scannerRef.current = null
    if (!instance) return
    try {
      await instance.stop()
    } catch {
      // May already be stopped
    }
    try {
      instance.clear()
    } catch {
      // Ignore DOM cleanup failures
    }
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      void safelyStopScanner()
      if (audioRef.current) {
        void audioRef.current.close().catch(() => {})
        audioRef.current = null
      }
    }
  }, [])

  const getAudioContext = (): AudioContext | null => {
    if (audioRef.current) return audioRef.current
    try {
      const Ctor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      audioRef.current = new Ctor()
      void audioRef.current.resume().catch(() => {})
      return audioRef.current
    } catch {
      return null
    }
  }

  const classifyError = (err: unknown): { userMsg: string; diag: string } => {
    if (!window.isSecureContext) {
      return { userMsg: dict.scanner.insecureContext, diag: 'Insecure context (not HTTPS/localhost)' }
    }
    const name = err instanceof Error ? err.name : ''
    const message = err instanceof Error ? err.message : String(err)
    if (name === 'NotAllowedError' || /permission/i.test(message)) {
      return { userMsg: dict.scanner.permissionDenied, diag: `${name}: ${message}` }
    }
    if (name === 'NotReadableError' || /in use|busy/i.test(message)) {
      return { userMsg: dict.scanner.cameraBusy, diag: `${name}: ${message}` }
    }
    return { userMsg: dict.scanner.genericError, diag: `${name || 'Error'}: ${message}` }
  }

  const start = async () => {
    setError('')
    setZoom(null)
    if (!window.isSecureContext) {
      setError(dict.scanner.insecureContext)
      setLastScannerError('Insecure context (not HTTPS/localhost)')
      return
    }

    try {
      getAudioContext()
      await safelyStopScanner()
      const qr = new Html5Qrcode(elementId, { formatsToSupport: FORMATS, verbose: false })
      scannerRef.current = qr
      lastScanRef.current = { code: '', at: 0 }
      setStarted(true)

      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 150 } },
        (decodedText) => {
          const code = decodedText.trim()
          if (!code) return
          const now = Date.now()
          if (
            continuousRef.current &&
            lastScanRef.current.code === code &&
            now - lastScanRef.current.at < CONTINUOUS_DEBOUNCE_MS
          ) {
            return
          }
          lastScanRef.current = { code, at: now }
          playTone(audioRef.current)
          if (!continuousRef.current) {
            void safelyStopScanner().then(() => {
              if (mountedRef.current) {
                setStarted(false)
                setZoom(null)
              }
            })
          }
          onScanRef.current(code)
        },
        () => {},
      )

      if (!mountedRef.current) {
        await safelyStopScanner()
        return
      }

      try {
        const caps = qr.getRunningTrackCapabilities() as unknown as {
          zoom?: { min?: number; max?: number; step?: number }
        }
        if (caps.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number' && caps.zoom.max > 1) {
          const settings = qr.getRunningTrackSettings() as MediaTrackSettings & { zoom?: number }
          setZoom({
            min: caps.zoom.min,
            max: caps.zoom.max,
            step: caps.zoom.step ?? 0.1,
            value: typeof settings.zoom === 'number' ? settings.zoom : caps.zoom.min,
          })
        }
      } catch {
        setZoom(null)
      }
    } catch (err) {
      await safelyStopScanner()
      const { userMsg, diag } = classifyError(err)
      setLastScannerError(diag)
      if (mountedRef.current) {
        setError(userMsg)
        setStarted(false)
        setZoom(null)
      }
    }
  }

  const stop = async () => {
    await safelyStopScanner()
    if (mountedRef.current) {
      setStarted(false)
      setZoom(null)
    }
    onClose?.()
  }

  const handleZoom = (val: number) => {
    setZoom((prev) => (prev ? { ...prev, value: val } : prev))
    scannerRef.current
      ?.applyVideoConstraints({ advanced: [{ zoom: val } as MediaTrackConstraintSet] })
      .catch(() => {})
  }

  return (
    <div className="space-y-3">
      {showModeToggle && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5">
            <button
              type="button"
              onClick={() => setContinuous(false)}
              className={`rounded-md px-2.5 py-1 font-medium ${
                !continuous ? 'bg-surface text-text shadow-sm' : 'text-text-muted'
              }`}
            >
              {dict.scanner.single}
            </button>
            <button
              type="button"
              onClick={() => setContinuous(true)}
              className={`rounded-md px-2.5 py-1 font-medium ${
                continuous ? 'bg-surface text-text shadow-sm' : 'text-text-muted'
              }`}
            >
              {dict.scanner.continuous}
            </button>
          </div>
        </div>
      )}

      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black min-h-[240px]">
        <div id={elementId} className="absolute inset-0 [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
        {started && (
          <div className="scanner-cutout">
            <div className="scanner-line" />
          </div>
        )}
        {!started && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 p-4 text-center text-white">
            <Camera className="h-8 w-8 text-accent" />
            <p className="text-sm text-white/85">{dict.scanner.hint}</p>
            <button
              type="button"
              onClick={() => void start()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-secondary touch-target"
            >
              <Camera className="h-4 w-4" />
              {dict.scanner.start}
            </button>
            {error && <p className="text-xs text-red-300 max-w-xs">{error}</p>}
          </div>
        )}
        {started && zoom && (
          <div className="absolute inset-x-0 bottom-0 bg-black/60 px-4 py-2 text-white">
            <label htmlFor={`${elementId}-zoom`} className="block text-xs mb-1">
              {interpolate(dict.scanner.zoom, { value: zoom.value.toFixed(1) })}
            </label>
            <input
              id={`${elementId}-zoom`}
              type="range"
              min={zoom.min}
              max={zoom.max}
              step={zoom.step}
              value={zoom.value}
              onChange={(e) => handleZoom(Number.parseFloat(e.target.value))}
              className="w-full"
            />
          </div>
        )}
      </div>

      {started && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void stop()}
            className="inline-flex items-center gap-2 rounded-xl bg-destructive px-5 py-2 text-sm font-medium text-white hover:bg-destructive-hover"
          >
            <StopCircle className="h-4 w-4" />
            {dict.scanner.stop}
          </button>
        </div>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const code = manualCode.trim()
          if (!code) return
          setManualCode('')
          onScan(code)
        }}
      >
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder={dict.scanner.manualCode}
          className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-muted"
        >
          {dict.scanner.submitCode}
        </button>
      </form>
    </div>
  )
}
