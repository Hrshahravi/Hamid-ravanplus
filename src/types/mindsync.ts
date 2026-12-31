export type ScreenId = 'today' | 'pathways' | 'companion' | 'community' | 'rooms' | 'consult' | 'storyboard' | 'trust' | 'clinic';

export type LocaleCode = 'en' | 'fa';

export type MoodId = 'radiant' | 'calm' | 'anxious' | 'sad' | 'overwhelmed';

export type SoundscapeId = 'forest-rain' | 'deep-ocean' | 'night-breeze' | 'solfeggio-focus';

export type SpatialDirection = 'front' | 'back' | 'left' | 'right' | 'above' | 'below';

export type PathwayCategoryGroup =
  | 'all'
  | 'emotional'
  | 'nervous-system'
  | 'cognitive-sleep'
  | 'connection-identity';

export interface MoodPreset {
  id: MoodId;
  label: string;
  cue: string;
  reflectionTitle: string;
  reflectionNote: string;
  groundingAction: string;
  recommendedSoundscapeId: SoundscapeId;
  recommendedPathwayId: string;
  accentHex: string;
}

export interface SoundscapeTrack {
  id: SoundscapeId;
  title: string;
  subtitle: string;
  frequencyLabel: string;
  durationLabel: string;
  imagePath: string;
  baseFrequencyHz: number;
  harmonicHz: number;
  noiseType: 'pink' | 'brown' | 'sine';
}

export interface ClinicalPathway {
  id: string;
  title: string;
  group: Exclude<PathwayCategoryGroup, 'all'>;
  groupLabel: string;
  summary: string;
  readTime: string;
  modality: string;
  immediateReset: string;
  selfGuidedSteps: string[];
  clinicianNote: string;
  companionStarterPrompt: string;
  tags: string[];
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'companion';
  text: string;
  timestamp: string;
  /** Set when the message points the user to emergency / professional help. */
  urgent?: boolean;
  /**
   * Where the words came from: the real model, the local engine, or an error.
   *
   * A local answer is labelled as local in the UI and never shown as an AI
   * answer; an error is shown as an error, never as a reply.
   */
  source?: 'model' | 'local' | 'error' | 'safety';
  /** The room this turn belongs to, or null for the general companion. */
  room?: string | null;
  suggestedSchedule?: {
    title: string;
    timeSlot: string;
    cadence: string;
    category: 'Breathing' | 'Reflection' | 'Check-In' | 'Routine';
  };
}

export type ScheduleStatus = 'proposed' | 'accepted' | 'completed';

export interface ScheduleItem {
  id: string;
  title: string;
  timeSlot: string;
  cadence: string;
  category: 'Breathing' | 'Reflection' | 'Check-In' | 'Routine';
  status: ScheduleStatus;
  source: 'ai-agent' | 'user';
}

export type PeerRole =
  | 'Peer'
  | 'Support Seeker'
  | 'Facilitator'
  | 'Storyteller'
  | 'Advocate';

export type FriendStatus = 'none' | 'pending' | 'incoming' | 'connected';

export type FriendAction = 'send' | 'cancel' | 'accept' | 'decline' | 'remove';

export interface AudioRoom {
  id: string;
  title: string;
  topic: string;
  category: 'Calm & Breath' | 'Focus & ADHD' | 'Sleep' | 'Caregivers';
  host: string;
  region: string;
  listeners: number;
  scheduleLabel: string;
  isLive: boolean;
}

export interface SupportPeer {
  id: string;
  name: string;
  role: PeerRole;
  city: string;
  focusArea: string;
  languages: string;
  bio: string;
  friendStatus: FriendStatus;
}

export type SocialPostCategory = 'Check-In' | 'Milestone' | 'Story' | 'Advocacy';

export interface SocialComment {
  id: string;
  author: string;
  role: PeerRole;
  text: string;
  createdAt: string;
}

export interface SocialPost {
  id: string;
  author: string;
  role: PeerRole;
  city: string;
  category: SocialPostCategory;
  content: string;
  createdAt: string;
  likes: number;
  likedByMe?: boolean;
  hugs: number;
  huggedByMe?: boolean;
  comments: SocialComment[];
}

export interface SharedPodcast {
  id: string;
  title: string;
  speaker: string;
  durationSec: number;
  durationLabel: string;
  topic: string;
  summary: string;
}

export interface GratitudePost {
  id: string;
  message: string;
  theme: 'Gratitude' | 'Encouragement' | 'Quiet Win';
  region: string;
  createdAt: string;
  hearts: number;
  heartedByMe?: boolean;
}

export interface StoryboardStep {
  stageNumber: number;
  title: string;
  userGoal: string;
  uiScreenState: string;
  emotionalShift: string;
  targetScreen: ScreenId;
  contextHint: string;
  presetMood?: MoodId;
  presetSoundscape?: SoundscapeId;
  presetPathwayId?: string;
}
