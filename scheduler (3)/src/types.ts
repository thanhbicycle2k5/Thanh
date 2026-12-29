export type PlanColor = 'default' | 'green' | 'yellow' | 'gray' | 'red' | 'blue' | 'pink' | 'purple' | 'orange';
export type TaskApplyMode = 'none' | 'day' | 'week';

export interface Plan {
  id: string;
  title: string;
  date: string;
  startHour: number;
  startMinute?: number;
  endMinute?: number;
  duration: number;
  color: PlanColor;
  notes?: string;
  isSkipped?: boolean;
  tags?: string[];
  reminderMinutes?: number | null;
  applyMode?: TaskApplyMode;
  applyDays?: ('mon'|'tue'|'wed'|'thu'|'fri'|'sat'|'sun')[];
  applyWeekInterval?: number; // number of future weeks when applyMode === 'week'
  applyWeekDays?: ('mon'|'tue'|'wed'|'thu'|'fri'|'sat'|'sun')[]; // which weekdays to apply on weekly mode
  applyUntil?: string; // ISO date string: apply until this date (inclusive)
  recurrenceGroupId?: string;
  updatedAt?: string;
  serverUpdatedAt?: string;
  createdAt?: string;
  deviceId?: string;
  syncStatus?: 'pending' | 'synced';
  version?: number;
  isSynced?: boolean;
  deletedAt?: string;
  cosmicStarAwardedAt?: string;
}

export interface WeekMetadata {
  weekStarting: string;
  color?: string;
  note?: string;
  isImportant?: boolean;
}

export type Language = 'en' | 'vi';
export type Theme = 'light' | 'dark';
export type AIProvider = 'auto' | 'local' | 'device' | 'gemini';
export type LocalAIModel = 'qwen3:1.7b' | 'qwen3:4b';
export type NotificationSound = 'none' | 'bird' | 'wind' | 'bell' | 'chime';
export type MusicPlaybackMode = 'play_once' | 'loop_one' | 'loop_all' | 'shuffle';
export type CatMood = 'idle' | 'work' | 'gym' | 'medical' | 'shortBreak' | 'longBreak' | 'celebrating' | 'tired' | 'happy';
export type CatColor = 'orange' | 'pink' | 'blue' | 'green' | 'purple' | 'yellow' | 'teal' | 'red' | 'gray' | 'black' | 'white';
export type BackgroundType = 'color' | 'gradient' | 'image';
export type WeekTransitionEffect = 'none' | 'fade' | 'slide';

export interface Alarm {
  id: string;
  label: string;
  time: string;
  repeatDays: number[];
  enabled: boolean;
  oneTimeAt?: string;
  timerMode?: 'clock' | 'countdown';
}

export interface MusicTrack {
  id: string;
  name: string;
  url: string;
  isCustom?: boolean;
  source?: 'preset' | 'custom' | 'url';
  provider?: 'audio' | 'youtube';
  fileName?: string;
}

export interface BackgroundConfig {
  type: BackgroundType;
  value: string;
  opacity?: number;
}

export interface AppSettings {
  displayName: string;
  language: Language;
  theme: Theme;
  musicEnabled: boolean;
  musicVolume: number;
  musicTrackId: string;
  musicPlaybackMode: MusicPlaybackMode;
  customMusicDataUrl: string;
  customMusicName: string;
  notificationsEnabled: boolean;
  notificationSound: NotificationSound;
  startHour: number;
  endHour: number;
  backgroundConfig?: BackgroundConfig;
  boardOpacity?: number;
  catEnabled?: boolean;
  catNewsEnabled?: boolean;
  gymRestEnabled?: boolean;
  gymRestDurationSeconds?: number;
  gymRestSoundEnabled?: boolean;
  gymRestVibrationEnabled?: boolean;
  showLunarCalendar?: boolean;
  desktopSidebarEnabled?: boolean;
  desktopFontSize?: 'small' | 'medium' | 'large';
  desktopKeyboardShortcutsEnabled?: boolean;
  catColor?: CatColor;
  weekTransitionEffect?: WeekTransitionEffect;
  aiProvider?: AIProvider;
  localAIModel?: LocalAIModel;
  streakBest: number;
  streakDays: string[];
  cosmicStarsEarned?: number;
  alarms?: Alarm[];
  updatedAt?: string;
}

export interface WeeklySchedule {
  weekStarting: string;
  plans: Plan[];
}
