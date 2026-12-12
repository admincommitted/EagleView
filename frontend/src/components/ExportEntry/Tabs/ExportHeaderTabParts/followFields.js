// Some boxes of the SB header start out as a copy of another one: the loading port is the customs location, and the
// discharge side (country and port) is the destination side. The copy follows its leader for as long as it is empty
// or still the same as the leader. Once it is given a value of its own it is left alone.
const FOLLOWERS = [
  { leader: ['customsPortCode', 'customsPortName'], follower: ['loadingPortCode', 'loadingPortName'] },
  { leader: ['destCountryCode', 'destCountryName'], follower: ['discCountryCode', 'discCountryName'] },
  { leader: ['destPortCode', 'destPortName'], follower: ['discPortCode', 'discPortName'] },
];

const textOf = (value) => String(value || '').trim().toUpperCase();
const same = (one, other) => textOf(one) === textOf(other);

// a follower still copies its leader when it holds the same code; with no code on either side, the same name
function isCopy(job, [leaderCode, leaderName], [followerCode, followerName]) {
  if (!same(job[followerCode], job[leaderCode])) return false;
  return Boolean(textOf(job[leaderCode])) || same(job[followerName], job[leaderName]);
}

/** The job with the changes, and every follower that was empty or still a copy of its leader taken along. */
export function withFollowers(job, changes) {
  const next = { ...job, ...changes };
  for (const { leader, follower } of FOLLOWERS) {
    const leaderChanged = leader.some((key) => !same(next[key], job[key]));
    if (!leaderChanged) continue;
    const isEmpty = follower.every((key) => !textOf(job[key]));
    if (isEmpty || isCopy(job, leader, follower)) follower.forEach((key, index) => { next[key] = next[leader[index]]; });
  }
  return next;
}
