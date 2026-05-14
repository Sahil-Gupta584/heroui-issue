/**
 * Audio file validation utilities
 */

export const MAX_AUDIO_DURATION_SECONDS = 3600; // 1 hour
export const MAX_FILE_SIZE_BYTES = 30 * 1024 * 1024; // 30 MB

/**
 * Get audio duration from a File object (browser only)
 */
export function getAudioDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    audio.src = URL.createObjectURL(file);

    audio.addEventListener("loadedmetadata", () => {
      URL.revokeObjectURL(audio.src);
      resolve(Math.round(audio.duration));
    });

    audio.addEventListener("error", () => {
      URL.revokeObjectURL(audio.src);
      reject(new Error("Failed to load audio metadata"));
    });
  });
}

/**
 * Get audio duration from a Buffer (server-side using ffprobe)
 */
export async function getAudioDurationFromBuffer(buffer: Buffer): Promise<number> {
  const ffmpeg = await import('fluent-ffmpeg');
  const ffmpegPath = await import('ffmpeg-static');

  // Set ffmpeg path
  if (ffmpegPath.default) {
    ffmpeg.default.setFfmpegPath(ffmpegPath.default as string);
  }

  return new Promise(async (resolve, reject) => {
    // Create a temporary file path (in-memory stream would be better but ffprobe needs a file)
    const { writeFileSync, unlinkSync } = await import('fs');
    const { tmpdir } = await import('os');
    const { join } = await import('path');
    const tempFile = join(tmpdir(), `audio-${Date.now()}.mp3`);

    try {
      // Write buffer to temp file
      writeFileSync(tempFile, buffer);

      // Use ffprobe to get duration
      ffmpeg.default.ffprobe(tempFile, (err, metadata) => {
        // Clean up temp file
        try {
          unlinkSync(tempFile);
        } catch (cleanupErr) {
          // Ignore cleanup errors
        }

        if (err) {
          console.error(err)
          reject(new Error('Failed to parse audio metadata'));
          return;
        }

        const duration = metadata.format.duration || 0;
        resolve(Math.round(duration));
      });
    } catch (error) {
      console.error(error);

      // Clean up temp file on error
      try {
        unlinkSync(tempFile);
      } catch (cleanupErr) {
        // Ignore cleanup errors
      }
      reject(new Error('Failed to parse audio metadata'));
    }
  });
}

/**
 * Validate audio file duration
 */
export function validateAudioDuration(
  durationSeconds: number,
  maxDurationSeconds: number = MAX_AUDIO_DURATION_SECONDS
): { valid: boolean; error?: string } {
  if (durationSeconds <= 0) {
    return { valid: false, error: 'Invalid audio duration' };
  }

  if (durationSeconds > maxDurationSeconds) {
    const maxMinutes = Math.floor(maxDurationSeconds / 60);
    return {
      valid: false,
      error: `Audio duration exceeds ${maxMinutes} minute${maxMinutes !== 1 ? 's' : ''} limit`,
    };
  }

  return { valid: true };
}

/**
 * Validate file size
 */
export function validateFileSize(
  sizeBytes: number,
  maxSizeBytes: number = MAX_FILE_SIZE_BYTES
): { valid: boolean; error?: string } {
  if (sizeBytes <= 0) {
    return { valid: false, error: 'Invalid file size' };
  }

  if (sizeBytes > maxSizeBytes) {
    const maxMB = Math.round(maxSizeBytes / (1024 * 1024));
    return {
      valid: false,
      error: `File size exceeds ${maxMB} MB limit`,
    };
  }

  return { valid: true };
}

/**
 * Format duration in seconds to MM:SS
 */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Format file size in bytes to human-readable format
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
