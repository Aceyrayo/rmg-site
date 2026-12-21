export type SnakeVariant = 'classic' | 'neon' | 'ribbon3d';

export interface EnvironmentConfig {
  preset: 'studio-day' | 'cobalt-grid' | 'sunset-track' | 'obsidian-arena';
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  floorColor: string;
  gridColor: string;
  lightIntensity: number;
  customFloorUrl?: string;
}

export interface AudioConfig {
  enabled: boolean;
  masterVolume: number;
  coinPitchBase: number;
  coinPitchStep: number;
  comboPitchBase: number;
  crashFreq: number;
}

export interface RunnerConfig {
  trackSpeed: number;
  spawnRate: number;
  obstacleScale: number;
}

export interface EngineSettings {
  cameraFov: number;
  followCamera: boolean;
  shadowsEnabled: boolean;
  showGrid: boolean;
  showLabels: boolean;
  gravity: number;
  runnerSpeed: number;
  snakeVariant: SnakeVariant;
  snakeTickMs: number;
  sfxEnabled: boolean;
  audio: AudioConfig;
  environment: EnvironmentConfig;
}

export const ENV_PRESETS: Record<EnvironmentConfig['preset'], EnvironmentConfig> = {
  'studio-day': {
    preset: 'studio-day',
    skyTop: '#f8fafc',
    skyBottom: '#e2e8f0',
    fogColor: '#eef2f6',
    fogDensity: 0.018,
    floorColor: '#e2e8f0',
    gridColor: '#cbd5e1',
    lightIntensity: 1.5,
  },
  'cobalt-grid': {
    preset: 'cobalt-grid',
    skyTop: '#eff6ff',
    skyBottom: '#dbeafe',
    fogColor: '#dbeafe',
    fogDensity: 0.02,
    floorColor: '#bfdbfe',
    gridColor: '#2563eb',
    lightIntensity: 1.35,
  },
  'sunset-track': {
    preset: 'sunset-track',
    skyTop: '#fff7ed',
    skyBottom: '#fed7aa',
    fogColor: '#ffedd5',
    fogDensity: 0.022,
    floorColor: '#fdba74',
    gridColor: '#c2410c',
    lightIntensity: 1.65,
  },
  'obsidian-arena': {
    preset: 'obsidian-arena',
    skyTop: '#090d16',
    skyBottom: '#111827',
    fogColor: '#090d16',
    fogDensity: 0.03,
    floorColor: '#1e293b',
    gridColor: '#38bdf8',
    lightIntensity: 1.8,
  },
};

export const defaultAudio: AudioConfig = {
  enabled: true,
  masterVolume: 0.12,
  coinPitchBase: 660,
  coinPitchStep: 40,
  comboPitchBase: 880,
  crashFreq: 160,
};

export const defaultSettings: EngineSettings = {
  cameraFov: 52,
  followCamera: true,
  shadowsEnabled: true,
  showGrid: true,
  showLabels: true,
  gravity: 25,
  runnerSpeed: 9.5,
  snakeVariant: 'classic',
  snakeTickMs: 155,
  sfxEnabled: true,
  audio: { ...defaultAudio },
  environment: { ...ENV_PRESETS['studio-day'] },
};
