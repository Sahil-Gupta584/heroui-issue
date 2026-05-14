import { trackEvent } from '@/lib/mixpanel';
import { UploadIcon } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';

interface FileUploadAreaProps {
  onFileSelect: (files: FileList) => void;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSize?: number; // in bytes
  disabled?: boolean;
}

export function FileUploadArea({
  onFileSelect,
  accept = '*',
  multiple = true,
  maxFiles = 10,
  maxSize,
  disabled = false,
}: FileUploadAreaProps) {
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateFiles = (files: FileList): FileList | null => {
    setError(null);

    const fileArray = Array.from(files);

    if (maxFiles && fileArray.length > maxFiles) {
      setError(`Maximum ${maxFiles} files allowed`);
      return null;
    }

    if (maxSize) {
      const oversized = fileArray.filter((f) => f.size > maxSize);
      if (oversized.length > 0) {
        setError(`File(s) exceed maximum size of ${maxSize / 1024 / 1024}MB`);
        return null;
      }
    }

    return files;
  };

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();

      if (disabled) return;
      const validated = validateFiles(e.dataTransfer.files);
      Object.values(e.dataTransfer.files).forEach((file) => {
        trackEvent('upload_clicked', { file_type: file.type.split('/')?.[0], file_size: file.size });
      });
      if (validated) {
        onFileSelect(validated);
      }
    },
    [onFileSelect, disabled, maxFiles, maxSize]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && !disabled) {
        const validated = validateFiles(e.target.files);
        if (validated) {
          onFileSelect(validated);
        }
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [onFileSelect, disabled, maxFiles, maxSize]
  );

  return (
    <div
      className={`
        border-2 border-default-400 border-dashed rounded-lg p-12
        flex flex-col items-center justify-center
        transition-all cursor-pointer bg-white hover:border-secondary
        ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
      `}
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
      onClick={() => {
        if (!disabled) fileInputRef.current?.click();
        trackEvent('upload_clicked', { upload_type: 'files' });
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple={multiple}
        accept={accept}
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled}
      />
      <UploadIcon className="w-10 h-10 text-gray-400 mb-4" strokeWidth={1.5} />
      <p className="text-sm mb-2 text-gray-700">
        Click to upload or drag and drop
      </p>
      <p className="text-[11px] text-gray-400 font-medium tracking-wide">
        Supported formats: MP3, WAV, M4A, FLAC, MP4
      </p>
      {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
    </div>
  );
}
