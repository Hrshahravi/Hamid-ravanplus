export type AgeTier = 'child_supervised' | 'teen_13_15' | 'teen_16_17' | 'adult_18_plus';

export type PlatformRole = 'user' | 'expert' | 'moderator' | 'admin';

export type ClubRole = 'owner' | 'admin' | 'moderator' | 'expert' | 'member' | 'guest';

export type AppRoute =
  | 'universe'
  | 'connect'
  | 'clubs'
  | 'meditate'
  | 'learn'
  | 'wellness'
  | 'settings'
  | 'admin';

export interface UserPersona {
  id: string;
  handle: string;
  displayName: string;
  ageTier: AgeTier;
  role: PlatformRole;
  verifiedExpertBadge?: string;
  bio: string;
  languages: string[];
  interests: string[];
  profileVisibility: 'public' | 'friends' | 'private';
  approxRegion?: string;
  avatarColor: string;
  isMutualFriendWithCurrent?: boolean;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface PostComment {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  body: string;
  createdAt: string;
  parentId?: string;
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorRole?: PlatformRole;
  verifiedLabel?: string;
  postType: 'text' | 'image' | 'poll' | 'question' | 'audio';
  visibility: 'public' | 'followers' | 'friends' | 'draft';
  body: string;
  imageUrl?: string;
  tags: string[];
  pollQuestion?: string;
  pollOptions?: PollOption[];
  votedOptionId?: string;
  reactions: {
    heart: number;
    empathy: number;
    insightful: number;
  };
  userReaction?: 'heart' | 'empathy' | 'insightful';
  bookmarked?: boolean;
  comments: PostComment[];
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  body: string;
  kind: 'text' | 'voice' | 'system';
  durationSec?: number;
  replyToText?: string;
  reactions: string[];
  edited?: boolean;
  deleted?: boolean;
  pinned?: boolean;
  forwardedFrom?: string;
  status?: 'sent' | 'read';
  attachment?: {
    kind: 'image' | 'meditation' | 'file';
    label: string;
    imageUrl?: string;
    worldId?: MeditationWorldId;
  };
  createdAt: string;
}

export interface ConversationThread {
  id: string;
  title: string;
  participantId: string;
  participantAgeTier: AgeTier;
  isGroup: boolean;
  isE2EEEligible: boolean;
  isRequest?: boolean;
  keyFingerprint?: string;
  unreadCount: number;
  messages: ChatMessage[];
}

export interface ClubChannel {
  id: string;
  name: string;
  kind: 'text' | 'announcement' | 'resources' | 'meditation_room' | 'polls' | 'audio' | 'video';
  description: string;
  activeParticipants?: number;
  messages: {
    id: string;
    authorName: string;
    authorRole: ClubRole;
    body: string;
    createdAt: string;
  }[];
}

export interface Club {
  id: string;
  slug: string;
  name: string;
  category?: string;
  coverImageUrl?: string;
  accentColor?: string;
  description: string;
  visibility: 'public' | 'private' | 'restricted';
  minAgeTier: AgeTier;
  memberCount: number;
  joined: boolean;
  myRole: ClubRole;
  topics: string[];
  channels: ClubChannel[];
  feedPosts?: SocialPost[];
  auditLogs: {
    id: string;
    actor: string;
    action: string;
    detail: string;
    createdAt: string;
  }[];
}

export type MeditationWorldId =
  | 'forest'
  | 'ocean'
  | 'underwater'
  | 'mountain'
  | 'cosmic'
  | 'zen_garden'
  | 'rain'
  | 'aurora'
  | 'sunset_beach'
  | 'calm_interior';

export type BreathingPatternId = 'box_4444' | 'calm_478' | 'coherent_55';

export interface MeditationWorld {
  id: MeditationWorldId;
  name: string;
  subtitle: string;
  practiceDefault: string;
  ambientPreset: {
    rain: number;
    ocean: number;
    wind: number;
    bowl: number;
  };
  palette: {
    skyTop: string;
    skyHorizon: string;
    accent: string;
    fog: string;
  };
  previewImageUrl?: string;
  transcript: string[];
}

export interface ArticleReference {
  /** The organisation and page the statement comes from, as they name it. */
  label: string;
  /** The organisation's own address for it. */
  url: string;
}

export interface AcademyArticle {
  id: string;
  domain: string;
  title: string;
  summary: string;
  readMinutes: number;
  /** The day this article was published, as the academy shows it. */
  publishedAt: string;
  authorName: string;
  authorCredential: string;
  /** Carried over from the first articles; shown as printed. */
  citations: string[];
  /** The organisations' own pages a reader can open for themselves. */
  references: ArticleReference[];
  body: string[];
  quizQuestion: {
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export interface VerifiedExpert {
  id: string;
  name: string;
  specialty: 'Psychologist' | 'Psychiatrist' | 'Child Specialist' | 'Family Specialist';
  licenseCode: string;
  jurisdiction: string;
  languages: string[];
  verified: boolean;
  bio: string;
  nextSlots: string[];
}

export interface AppointmentBooking {
  id: string;
  expertId: string;
  expertName: string;
  slotLabel: string;
  mode: 'Video Sanctuary' | 'Audio Session';
  createdAt: string;
}

export interface CommunityEvent {
  id: string;
  title: string;
  category: 'Workshop' | 'Webinar' | 'Book Club' | 'Group Meditation' | 'Parenting Circle';
  mode: 'online' | 'local_approx';
  locationLabel: string;
  startsAt: string;
  hostName: string;
  ageTierMin: AgeTier;
  rsvpCount: number;
  isRsvped: boolean;
  description: string;
}

export interface JournalEntry {
  id: string;
  type: 'mood' | 'sleep' | 'gratitude' | 'note';
  moodScore?: number;
  sleepHours?: number;
  text: string;
  createdAt: string;
}

export interface WellnessHabit {
  id: string;
  title: string;
  cadence: string;
  streak: number;
  completedToday: boolean;
}

export interface MeditationLog {
  id: string;
  worldId: MeditationWorldId;
  worldName: string;
  durationMinutes: number;
  pattern: string;
  completedAt: string;
}

export interface SafetyReport {
  id: string;
  targetType: 'post' | 'user' | 'club' | 'message';
  targetLabel: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export type CompanionMode =
  | 'learning'
  | 'psychology'
  | 'meditation'
  | 'parenting'
  | 'discovery'
  | 'content'
  | 'search';

export interface CompanionMessage {
  id: string;
  sender: 'user' | 'companion';
  mode: CompanionMode;
  text: string;
  citations?: string[];
  crisisTriggered?: boolean;
  /** Where the answer came from: the Petros model, the local rule fallback, or safety. */
  source?: 'model' | 'local' | 'safety' | 'error';
  createdAt: string;
}

export interface MindverseAppState {
  hasCompletedArrival: boolean;
  theme: 'dark' | 'light';
  calmMode: boolean;
  currentUserId: string;
  users: UserPersona[];
  posts: SocialPost[];
  blockedUserIds: string[];
  mutedUserIds: string[];
  friendIds: string[];
  pendingFriendRequestIds: string[];
  incomingFriendRequestIds?: string[];
  clubInvites?: {
    id: string;
    clubId: string;
    clubName: string;
    invitedBy: string;
    createdAt: string;
  }[];
  notifications?: {
    id: string;
    title: string;
    detail: string;
    route: AppRoute;
    time: string;
    read: boolean;
  }[];
  conversations: ConversationThread[];
  clubs: Club[];
  bookings: AppointmentBooking[];
  events: CommunityEvent[];
  wellness: {
    journals: JournalEntry[];
    habits: WellnessHabit[];
    meditationLogs: MeditationLog[];
    goals: { id: string; title: string; progressPct: number }[];
  };
  reports: SafetyReport[];
  companionHistory: CompanionMessage[];
  /** The articles the reader kept, as article ids, in this browser only. */
  bookmarkedArticleIds: string[];
  featureFlags: {
    threeDWorldsEnabled: boolean;
    e2eeBadgeEnabled: boolean;
    localDiscoveryEnabled: boolean;
    aiCompanionEnabled: boolean;
  };
}
