import { useRef, useState } from 'react';
import { Trash2, UploadCloud } from 'lucide-react';
import { getApiErrorMessage } from '../services/api';
import { mediaService } from '../services/mediaService';
import SecureImage from './SecureImage';

export default function ImageUploader({
  label,
  entityType,
  entityId,
  category,
  existingFile = null,
  onUploaded,
  onDeleted,
  hint = 'JPG, PNG, or WEBP (max 5 MB)',
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const data = await mediaService.upload(file, entityType, entityId, category);
      if (onUploaded) onUploaded(data.media);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not upload image.'));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = async () => {
    if (!existingFile) return;
    setError('');
    try {
      await mediaService.remove(existingFile.id);
      if (onDeleted) onDeleted(existingFile.id);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not remove image.'));
    }
  };

  return (
    <div className="uploader-card">
      <div className="uploader-head">
        <span className="uploader-label">{label}</span>
        {existingFile && onDeleted && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleRemove} aria-label={`Remove ${label}`}>
            <Trash2 size={14} />
          </button>
        )}
      </div>

      {existingFile ? (
        <SecureImage mediaId={existingFile.id} alt={label} className="uploader-preview" />
      ) : (
        <div className="uploader-empty">No photo uploaded</div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
      <button
        type="button"
        className="btn btn-secondary btn-sm btn-block"
        disabled={uploading || !entityId}
        onClick={() => inputRef.current?.click()}
      >
        <UploadCloud size={15} />
        {uploading ? 'Uploading...' : existingFile ? 'Replace Photo' : 'Upload Photo'}
      </button>
      {error && <span className="uploader-error">{error}</span>}
      {!error && <span className="form-hint" style={{ fontSize: '0.72rem' }}>{hint}</span>}
    </div>
  );
}
