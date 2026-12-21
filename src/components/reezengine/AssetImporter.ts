export type ImportCategory = 'character' | 'snake' | 'environment';

export interface AssetLimits {
  character3dBytes: number; // 15 MB
  character2dBytes: number; // 3 MB
  environmentBytes: number; // 8 MB
  snakePresetBytes: number; // 512 KB
}

export const ASSET_LIMITS: AssetLimits = {
  character3dBytes: 15 * 1024 * 1024,
  character2dBytes: 3 * 1024 * 1024,
  environmentBytes: 8 * 1024 * 1024,
  snakePresetBytes: 512 * 1024,
};

export interface ImportedAsset {
  id: string;
  category: ImportCategory;
  name: string;
  format: 'glb' | 'gltf' | 'png' | 'webp' | 'jpg' | 'json';
  sizeBytes: number;
  url?: string;
  jsonData?: unknown;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function importAssetFile(
  file: File,
  category: ImportCategory,
  mode: '2d' | '3d'
): Promise<ImportedAsset> {
  const lower = file.name.toLowerCase();
  const ext = lower.split('.').pop() ?? '';

  if (category === 'snake') {
    if (ext !== 'json') throw new Error('Snake packs must be .json files.');
    if (file.size > ASSET_LIMITS.snakePresetBytes) {
      throw new Error(`Snake pack exceeds ${formatBytes(ASSET_LIMITS.snakePresetBytes)} limit.`);
    }
    const text = await file.text();
    return {
      id: `snake-${Date.now()}`,
      category,
      name: file.name.replace(/\.json$/i, ''),
      format: 'json',
      sizeBytes: file.size,
      jsonData: JSON.parse(text),
    };
  }

  if (category === 'character') {
    if (mode === '3d') {
      if (!['glb', 'gltf'].includes(ext)) {
        throw new Error('3D characters require .glb or .gltf.');
      }
      if (file.size > ASSET_LIMITS.character3dBytes) {
        throw new Error(`3D character exceeds ${formatBytes(ASSET_LIMITS.character3dBytes)} limit.`);
      }
      return {
        id: `char3d-${Date.now()}`,
        category,
        name: file.name.replace(/\.(glb|gltf)$/i, ''),
        format: ext as 'glb' | 'gltf',
        sizeBytes: file.size,
        url: URL.createObjectURL(file),
      };
    }

    if (!['png', 'webp', 'jpg', 'jpeg'].includes(ext)) {
      throw new Error('2D character sprites require .png, .webp, or .jpg.');
    }
    if (file.size > ASSET_LIMITS.character2dBytes) {
      throw new Error(`2D sprite exceeds ${formatBytes(ASSET_LIMITS.character2dBytes)} limit.`);
    }
    return {
      id: `char2d-${Date.now()}`,
      category,
      name: file.name.replace(/\.(png|webp|jpg|jpeg)$/i, ''),
      format: ext === 'jpeg' ? 'jpg' : (ext as 'png' | 'webp' | 'jpg'),
      sizeBytes: file.size,
      url: URL.createObjectURL(file),
    };
  }

  // environment
  if (ext === 'json') {
    if (file.size > ASSET_LIMITS.snakePresetBytes) {
      throw new Error(`Environment JSON exceeds ${formatBytes(ASSET_LIMITS.snakePresetBytes)} limit.`);
    }
    return {
      id: `env-${Date.now()}`,
      category,
      name: file.name.replace(/\.json$/i, ''),
      format: 'json',
      sizeBytes: file.size,
      jsonData: JSON.parse(await file.text()),
    };
  }

  if (!['glb', 'gltf', 'png', 'webp', 'jpg', 'jpeg'].includes(ext)) {
    throw new Error('Environment requires .glb, .gltf, .json, or image texture.');
  }
  if (file.size > ASSET_LIMITS.environmentBytes) {
    throw new Error(`Environment exceeds ${formatBytes(ASSET_LIMITS.environmentBytes)} limit.`);
  }

  return {
    id: `env-${Date.now()}`,
    category,
    name: file.name,
    format: (ext === 'jpeg' ? 'jpg' : ext) as ImportedAsset['format'],
    sizeBytes: file.size,
    url: URL.createObjectURL(file),
  };
}