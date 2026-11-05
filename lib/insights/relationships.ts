import type { Account, SocialSection } from './types'

export interface DerivedRelationships {
  followers: number
  following: number
  mutuals: Account[]
  notFollowingBack: Account[]
  notFollowedBack: Account[]
  followersListComplete: boolean
  followingListComplete: boolean
}

function byUsername(accounts: Account[]): Map<string, Account> {
  const map = new Map<string, Account>()
  for (const account of accounts) map.set(account.username, account)
  return map
}

export function deriveRelationships(
  followers: Account[],
  following: Account[],
  followersListComplete: boolean,
  followingListComplete: boolean,
): DerivedRelationships {
  const followersByUsername = byUsername(followers)
  const followingByUsername = byUsername(following)

  const mutuals = following.filter((account) => followersByUsername.has(account.username))
  const notFollowingBack = following.filter((account) => !followersByUsername.has(account.username))
  const notFollowedBack = followers.filter((account) => !followingByUsername.has(account.username))

  return {
    followers: followers.length,
    following: following.length,
    mutuals,
    notFollowingBack,
    notFollowedBack,
    followersListComplete,
    followingListComplete,
  }
}

export function toSocialSection(relationships: DerivedRelationships): SocialSection {
  return {
    followers: relationships.followers,
    following: relationships.following,
    mutuals: relationships.mutuals,
    notFollowingBack: relationships.notFollowingBack,
    notFollowedBack: relationships.notFollowedBack,
    followersListComplete: relationships.followersListComplete,
    followingListComplete: relationships.followingListComplete,
  }
}
