
import { GoogleGenAI } from "@google/genai";
import { ImageData } from "../types";

const buildPrompt = (viewLabel: string, hasReference: boolean) => {
  const referenceNote = hasReference
    ? `Reference Image 3 is the approved front-view composite. Use it to keep accessory placement, scale, and left/right orientation consistent across angles.`
    : '';

  return `
    You are a professional high-end fashion image compositor.
    
    INPUTS:
    1. IMAGE 1 (Source): An accessory (hat, mask, jewelry, glasses, etc.).
    2. IMAGE 2 (Canvas): A specific white styrofoam mannequin head on a textured white fabric background.
    ${hasReference ? '3. IMAGE 3 (Reference): Approved front-view composite.' : ''}
    View angle: ${viewLabel}.
    
    CRITICAL OBJECTIVE:
    Merge the accessory from Image 1 onto the mannequin head in Image 2.
    
    UNWAVERING CONSTRAINTS:
    - The output image MUST maintain the EXACT background from Image 2. No changes to the texture, wrinkles, or color of the white fabric.
    - The output image MUST maintain the EXACT mannequin from Image 2. No changes to its angle, size, lighting, or white styrofoam texture.
    - The ONLY difference between Image 2 and the output must be the presence of the accessory.
    - Scale the accessory realistically to fit the human-sized mannequin head.
    - Place the accessory at the natural height/angle for that item (e.g., hats on the crown, jewelry on the neck/ears, masks over the face).
    - Add subtle, realistic contact shadows where the accessory meets the styrofoam to ensure the merge looks physical and not "pasted".
    - Keep accessory placement consistent across angles (left/right sides must match the real-world orientation).
    ${referenceNote}
    - Output must be a high-fidelity, photorealistic single image.
  `;
};

const base64ToBlob = (base64: string, mimeType: string) => {
  const byteChars = atob(base64);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  return new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
};

export const generateMannequinView = async (
  itemImage: ImageData,
  baseMannequin: ImageData,
  viewLabel: string,
  model: string,
  referenceComposite?: ImageData
): Promise<string> => {
  const prompt = buildPrompt(viewLabel, Boolean(referenceComposite));

  if (model.startsWith('openai:')) {
    const apiKey = import.meta.env.OPENAI_KEY;
    if (!apiKey) {
      throw new Error("Missing OPENAI_KEY environment variable.");
    }

    const formData = new FormData();
    const openAiModel = model.replace('openai:', '').replace('-high', '');
    formData.append('model', openAiModel);
    if (model.endsWith('-high')) {
      formData.append('quality', 'high');
    }
    formData.append('prompt', prompt);
    formData.append('image[]', new File([base64ToBlob(itemImage.base64, itemImage.mimeType)], 'accessory.png', { type: itemImage.mimeType }));
    formData.append('image[]', new File([base64ToBlob(baseMannequin.base64, baseMannequin.mimeType)], 'mannequin.png', { type: baseMannequin.mimeType }));
    if (referenceComposite) {
      formData.append(
        'image[]',
        new File([base64ToBlob(referenceComposite.base64, referenceComposite.mimeType)], 'reference.png', {
          type: referenceComposite.mimeType,
        })
      );
    }

    const response = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const text = await response.text();
      console.error("OpenAI image generation error response:", text);
      throw new Error(`OpenAI image generation failed: ${text}`);
    }

    const data = await response.json();
    console.debug("OpenAI image generation response:", data);
    const imageBase64 = data?.data?.[0]?.b64_json;
    const imageUrl = data?.data?.[0]?.url;
    if (imageBase64) {
      return `data:image/png;base64,${imageBase64}`;
    }
    if (imageUrl) {
      return imageUrl;
    }
    throw new Error("OpenAI did not return an image.");
  }

  const apiKey = import.meta.env.GEMINI_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_KEY environment variable.");
  }
  const ai = new GoogleGenAI({ apiKey });

  try {
    const parts: Array<{ inlineData?: { data: string; mimeType: string }; text?: string }> = [
      {
        inlineData: {
          data: itemImage.base64,
          mimeType: itemImage.mimeType,
        },
      },
      {
        inlineData: {
          data: baseMannequin.base64,
          mimeType: baseMannequin.mimeType,
        },
      },
    ];

    if (referenceComposite) {
      parts.push({
        inlineData: {
          data: referenceComposite.base64,
          mimeType: referenceComposite.mimeType,
        },
      });
    }

    parts.push({ text: prompt });

    const response = await ai.models.generateContent({
      model,
      contents: {
        parts,
      },
    });

    let generatedImageUrl = '';
    
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        generatedImageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!generatedImageUrl) {
      throw new Error("Composite generation failed. Please try a different accessory image.");
    }

    return generatedImageUrl;
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};
