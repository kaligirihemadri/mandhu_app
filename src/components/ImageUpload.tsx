import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, CheckCircle2, Image as ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { uploadImage, type UploadKind } from '../lib/uploads';
import { useToast } from '../lib/toast';

export function ImageUpload({
  label,
  hint,
  kind,
  value,
  onChange,
  pendingToken,
  required = true,
  uploadsConfigured = true,
  capture = 'environment',
  gallery = false,
}: {
  label: string;
  hint?: string;
  kind: UploadKind;
  value: string;
  onChange: (url: string) => void;
  pendingToken?: string;
  required?: boolean;
  uploadsConfigured?: boolean;
  /** Which camera opens on a phone. Use 'user' for face photos. */
  capture?: 'environment' | 'user';
  /** Show a separate Gallery button (no forced camera) next to the Camera button. */
  gallery?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void pick(file);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { show } = useToast();

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!uploadsConfigured) {
      const message = 'Photo upload is not set up yet. Add Cloudinary keys to enable it.';
      setError(message);
      show(message, 'warning');
      return;
    }
    setBusy(true);
    try {
      const url = await uploadImage(file, kind, { pendingToken });
      onChange(url);
      show(`${label} uploaded.`, 'success');
    } catch (e: any) {
      const message = e?.message ?? 'Photo upload failed. Try again.';
      setError(message);
      show(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <span className="label">{label}{required ? ' *' : ''}</span>
      <div className={`rounded-2xl border p-3.5 transition ${value ? 'border-success/35 bg-success-soft/40' : 'border-line bg-page/50'}`}>
        {value ? (
          <div className="flex items-center gap-3">
            <img src={value} alt={label} className="h-16 w-16 shrink-0 rounded-xl border border-white bg-white object-cover shadow-sm" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-extrabold text-success"><CheckCircle2 size={16} /> Photo added</p>
              <p className="mt-0.5 truncate text-[11px] text-muted">Saved to Cloudinary</p>
            </div>
            <button
              type="button"
              onClick={() => { onChange(''); setError(''); }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-danger-soft hover:text-danger"
              aria-label={`Remove ${label}`}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-sm">
              {busy ? <Loader2 size={20} className="animate-spin" /> : <Camera size={20} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold">{busy ? 'Uploading…' : 'Add a real photo'}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">JPG, PNG or WebP · max 5 MB</p>
            </div>
            {gallery ? (
              <div className="flex shrink-0 flex-col gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => inputRef.current?.click()}
                  className="btn-secondary !min-h-10 px-3 text-xs disabled:opacity-50"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />} Camera
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => galleryRef.current?.click()}
                  className="btn-secondary !min-h-10 px-3 text-xs disabled:opacity-50"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={14} />} Gallery
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
                className="btn-secondary !min-h-10 shrink-0 px-3 text-xs disabled:opacity-50"
              >
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Upload
              </button>
            )}
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture={capture}
          className="sr-only"
          onChange={onFile}
        />
        {gallery && (
          <input
            ref={galleryRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={onFile}
          />
        )}
        {hint && !value && <p className="mt-2.5 text-[11px] leading-relaxed text-muted">{hint}</p>}
        {!uploadsConfigured && !value && (
          <p className="mt-2 rounded-xl bg-warn-soft px-3 py-2 text-[11px] font-semibold leading-relaxed text-warn">
            Cloudinary keys are not set on the server yet. Photo upload will work after the keys are added.
          </p>
        )}
        {error && (
          <p className="mt-2 rounded-xl bg-danger-soft px-3 py-2 text-[11px] font-semibold leading-relaxed text-danger" role="alert">{error}</p>
        )}
      </div>
    </div>
  );
}
