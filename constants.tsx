
export const MANNEQUIN_ANGLES = [
  {
    id: 'front',
    label: 'Front',
    url: new URL('./assets/mannequin_head_front.png', import.meta.url).toString(),
  },
  {
    id: 'left',
    label: 'Left',
    url: new URL('./assets/mannequin_head_left.png', import.meta.url).toString(),
  },
  {
    id: 'right',
    label: 'Right',
    url: new URL('./assets/mannequin_head_right.png', import.meta.url).toString(),
  },
  {
    id: 'rear',
    label: 'Rear',
    url: new URL('./assets/mannequin_head_rear.png', import.meta.url).toString(),
  },
  {
    id: 'three-quarter',
    label: 'Three-Quarter',
    url: new URL('./assets/mannequin_head_three_quarter.png', import.meta.url).toString(),
  },
];

export const FRONT_MANNEQUIN_ID = 'front';
export const MANNEQUIN_BASE_IMAGE_URL = MANNEQUIN_ANGLES[0].url;

export const MODEL_OPTIONS = [
  {
    id: 'gemini-2.5-flash-image',
    label: 'Gemini 2.5 Flash Image',
  },
  {
    id: 'gemini-3-pro-image-preview',
    label: 'Gemini 3 Pro Image Preview',
  },
];

export const LOADING_MESSAGES = [
  "Integrating accessory with mannequin geometry...",
  "Matching lighting and shadows...",
  "Preserving background textures...",
  "Rendering high-fidelity fusion...",
  "Finalizing image..."
];
