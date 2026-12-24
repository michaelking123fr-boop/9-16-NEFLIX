export type ColorEtiqueta = 'rojo' | 'azul' | 'naranja' | 'verde' | 'violeta';

export type EstiloMapa = 'antiguo' | 'natural' | 'azul' | 'verde' | 'violeta' | 'naranja' | 'terror';

export type AspectMode = '9:16' | '16:9';

export type RGB = [number, number, number];

export interface Coordenada {
  lat: number;
  lon: number;
}

export interface FotoItem {
  archivo: string;
  pie?: string;
  circulo?: boolean;
}

export interface NotaItem {
  titulo?: string;
  lineas?: string[];
}

export interface LugarItem {
  nombre: string;
  dato?: string;
  lat?: number;
  lon?: number;
  x?: number;
  y?: number;
}

export interface TesisItem {
  tachado: string;
  respuesta: string;
}

export interface Escena {
  narracion: string;
  color?: ColorEtiqueta | string;
  etiqueta?: string;
  fecha?: string;
  lugar?: string;
  sello?: string;
  frase?: string;
  ubicacion?: Coordenada;
  fotos?: FotoItem[];
  nota?: NotaItem;
  lugares?: LugarItem[];
  tesis?: TesisItem;
}

export interface Guion {
  titulo?: string;
  subtitulo?: string;
  cierre?: string;
  ubicacion?: Coordenada;
  color?: EstiloMapa | string;
  mapa?: string;
  escenas: Escena[];
}

export type ElementoItem =
  | (FotoItem & { _tipo: 'foto' })
  | (NotaItem & { _tipo: 'nota' })
  | (LugarItem & { _tipo: 'lugar' });

export interface PlannedCard {
  pos: [number, number]; // world map coords
  pin: [number, number]; // world map coords
  rot: number; // degrees
  box: [number, number]; // max paper box in board units
  dato: ElementoItem;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  memoKey?: string;
  memoCanvas?: HTMLCanvasElement;
}

export interface PlannedScene {
  i: number;
  T: number; // start time (s)
  d: number; // duration (s)
  mapa: boolean;
  cosas: ElementoItem[];
  color: RGB;
  entradas: number[]; // absolute timestamps (s)
  t_sello: number; // absolute timestamp (s)
  vence: number; // eviction timestamp (s)
  escena: Escena;
  centro: [number, number];
  puntos: Array<[number, number]>;
  cartas: PlannedCard[];
  selloCanvas: HTMLCanvasElement | null;
}

export interface CameraKeyframe {
  t: number;
  x: number;
  y: number;
  vw: number;
  rot?: number;
}

export interface CameraRect {
  x0: number;
  y0: number;
  vw: number;
  vh: number;
  rot: number;
}

export interface SampleCase {
  id: string;
  nombre: string;
  periodo: string;
  descripcion: string;
  guion: Guion;
  sugerenciasFotos: Record<string, string>;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  missingPhotos: string[];
}

export interface PhotoAsset {
  fileName: string;
  url: string;
  image: HTMLImageElement;
  width: number;
  height: number;
}

export interface AudioState {
  fileName: string;
  duration: number;
  buffer: AudioBuffer;
  silences: number[];
  waveform: number[];
}

export interface ExportProgress {
  active: boolean;
  phase: 'preparando' | 'renderizando' | 'codificando' | 'listo' | 'error';
  currentFrame: number;
  totalFrames: number;
  percent: number;
  elapsedSec: number;
  formatLabel: string;
  error?: string;
}

export interface SubtitleToken {
  text: string;
  highlight: boolean;
}

export interface SubtitleCue {
  sceneIndex: number;
  start: number;
  end: number;
  tokens: SubtitleToken[];
  text: string;
}

