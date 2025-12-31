
export enum AppState {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  GENERATING = 'GENERATING',
  RESULT = 'RESULT',
  ERROR = 'ERROR'
}

export interface ImageData {
  base64: string;
  mimeType: string;
  name?: string;
}

export interface GenerationResult {
  imageUrl: string;
  prompt: string;
}
