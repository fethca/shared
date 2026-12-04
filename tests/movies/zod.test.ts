import { actorsSchema, directorsSchema, movieSchema } from '../../src/index.types.js'

describe('directorsSchema', () => {
  it('should drop directors without a contact', () => {
    const directors = [
      { name: 'Agnès Varda', contact: { picture: 'varda.jpg', id: 1 } },
      { name: 'Unknown', contact: null },
    ]
    expect(directorsSchema.parse(directors)).toEqual([{ name: 'Agnès Varda', picture: 'varda.jpg', id: 1 }])
  })

  it('should return an empty list when there are no directors', () => {
    expect(directorsSchema.parse(null)).toEqual([])
  })
})

describe('actorsSchema', () => {
  it('should drop actors without a contact', () => {
    const actors = [
      { name: 'Delphine Seyrig', role: 'Jeanne', contact: { picture: 'seyrig.jpg', id: 2 } },
      { name: 'Unknown', role: null, contact: null },
    ]
    const actor = { name: 'Delphine Seyrig', picture: 'seyrig.jpg', id: 2 }
    expect(actorsSchema.parse(actors)).toEqual([{ actor, role: 'Jeanne' }])
  })
})

describe('movieSchema', () => {
  const senscritique = {
    actors: [],
    category: 'Film',
    countries: [],
    dateRelease: null,
    dateReleaseOriginal: null,
    directors: [],
    duration: null,
    frenchReleaseDate: null,
    genresInfos: [],
    id: 1,
    originalTitle: null,
    pictures: { backdrops: [], posters: [], screenshots: [] },
    polls: [],
    popularity: 0,
    rating: null,
    slug: 'cleo-de-5-a-7',
    stats: { ratingCount: 0, recommendCount: 0, reviewCount: 0, wishCount: 0 },
    synopsis: '',
    title: 'Cléo de 5 à 7',
    yearOfProduction: 1962,
  }

  it('should keep the letterboxd rating', () => {
    const letterboxd = { slug: 'cleo-from-5-to-7', value: 4.1, votes: 120000, lastUpdateDate: 1 }
    expect(movieSchema.parse({ id: 1, senscritique, letterboxd }).letterboxd).toEqual(letterboxd)
  })

  it('should leave letterboxd out when the movie has none, so other scrappers never overwrite it', () => {
    expect(movieSchema.parse({ id: 1, senscritique })).not.toHaveProperty('letterboxd')
  })
})
