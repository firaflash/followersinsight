// The ONLY shape the result pages depend on.
// Sample data builds it today; the real export parsers will build it later.
// Sections are null when the export doesn't contain enough to compute them.

export type Epoch = number; // milliseconds since 1970, UTC. Export timestamps in seconds must be multiplied by 1000.

export interface Account {
  username: string;
  followedAt: Epoch | null; // null when the export has no usable timestamp
}

export interface RankedAccount { username: string; interactions: number }

export interface MonthPoint {
  month: string; // "YYYY-MM"
  postLikes: number;
  commentLikes: number;
  storyLikes: number;
  storyViews: number;
}

export interface MessagePoint { month: string; sent: number; received: number }

export interface ConversationSummary {
  title: string;
  isGroup: boolean;
  sent: number;
  received: number;
  lastMessageAt: Epoch | null;
}

export interface SocialSection {
  followers: number;
  following: number;
  mutuals: Account[];
  notFollowingBack: Account[]; // you follow them, they don't follow you
  notFollowedBack: Account[]; // they follow you, you don't follow them
  followersListComplete: boolean; // false => "not following back" must show a warning
  followingListComplete: boolean; // false => derived lists that depend on following may be incomplete
}

export interface EngagementSection {
  totals: { postLikes: number; commentLikes: number; storyLikes: number; storyViews: number };
  monthly: MonthPoint[];
  byWeekday: number[]; // 7 values, Sunday first
  byHour: number[]; // 24 values, local time
  topAccounts: RankedAccount[];
  peakMonth: { month: string; total: number } | null;
}

export interface ConversationsSection {
  totalConversations: number;
  messagesSent: number;
  messagesReceived: number;
  top: ConversationSummary[]; // metadata only, never message text
  monthly: MessagePoint[];
}

export interface ContentSection {
  savedPosts: number;
  savedCollections: number;
  postsViewed: number;
  videosWatched: number;
}

export interface Milestone { id: string; title: string; detail: string }

export type SectionId = "social" | "engagement" | "conversations" | "content" | "milestones";

export type DataStatus = "absent" | "empty" | "unsupported" | "available" | "incomplete";

export interface SectionAvailability {
  status: DataStatus;
  note: string | null;
}

export interface InsightReport {
  meta: {
    source: "sample" | "export";
    ownerHandle: string | null;
    generatedAt: Epoch;
    rangeStart: Epoch | null;
    rangeEnd: Epoch | null;
    isFullYear: boolean; // false => never describe the range as "your year" without saying so
  };
  availability: Record<SectionId, SectionAvailability>;
  social: SocialSection | null;
  engagement: EngagementSection | null;
  conversations: ConversationsSection | null;
  content: ContentSection | null;
  milestones: Milestone[];
  notes: string[]; // data-quality caveats shown on the "About this data" tab
}

// View model for the /results showcase page. Sample data only; new work should
// build an `InsightReport` above and derive what a section needs from its parts.

export interface Person {
  username: string;
}

export interface Insights {
  account: { username: string; year: number };
  followers: number;
  following: number;
  mutuals: number;
  notFollowingBack: Person[]; // you follow them, they don't follow you
  youDontFollowBack: Person[]; // they follow you, you don't follow them
  monthly: {
    likes: number[]; // 12 values, January first
    storyReplies: number[];
    messages: number[];
  };
  heatmap: number[][]; // 7 rows, Sunday first; 24 normalized 0..1 values per row
  stories: { viewed: number; reacted: number; replied: number };
  saved: number;
  topAccounts: RankedAccount[];
}
