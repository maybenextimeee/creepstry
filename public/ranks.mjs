const names = ['Unranked','Herald','Guardian','Crusader','Archon','Legend','Ancient','Divine','Immortal']
const divisions = ['', 'I', 'II', 'III', 'IV', 'V']

export function medal(rank, place) {
  const tier = Math.floor(rank / 10)
  const stars = rank % 10
  const valid = Number.isInteger(rank) && tier >= 1 && tier <= 8 &&
    (tier === 8 ? stars === 0 : stars >= 1 && stars <= 5)
  if (!valid) return { icon: 'rank_icon_0.png', name: rank === 0 ? names[0] : 'Rank unavailable' }
  const ranked = tier === 8 && Number.isInteger(place) && place > 0
  const suffix = ranked && place <= 10 ? 'c' : ranked && place <= 100 ? 'b' : ''
  return {
    name: names[tier],
    division: divisions[stars],
    icon: 'rank_icon_' + tier + suffix + '.png',
    stars: stars ? 'rank_star_' + stars + '.png' : null,
    place: ranked ? place : null
  }
}
