/** Everything the results page needs. A real ZIP parser should produce exactly this shape. */
export type Person = { username: string }

export type Insights = {
  account: { username: string; year: number }
  followers: number
  following: number
  mutuals: number
  /** You follow them, they don't follow you. */
  notFollowingBack: Person[]
  /** They follow you, you don't follow them. */
  youDontFollowBack: Person[]
  /** 12 values each, January to December. */
  monthly: { likes: number[]; storyReplies: number[]; messages: number[] }
  /** 7 rows (Monday to Sunday) by 24 hours, values from 0 to 1. */
  heatmap: number[][]
  stories: { viewed: number; reacted: number; replied: number }
  saved: number
  topAccounts: { username: string; interactions: number }[]
}
