import {
  SensCritiqueAccount,
  fetchSensCritiqueUserId,
  parseReleaseDate,
  fetchSensCritiqueWatched,
  syncSensCritique,
  syncSensCritiqueActivity,
} from '../../src/index.senscritique.js'

type IProduct = { id: number; dateDone?: string; dateRelease?: string; yearOfProduction?: number }
type IFeed = { id: number; rating: number | null; dateCreation: string }

const url = 'https://sc'
const requests: { query: string; variables: Record<string, unknown> }[] = []

function respond(body: unknown) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response)
}

function mockSensCritique(collection: IProduct[], feeds: IFeed[] = [], total = collection.length) {
  requests.length = 0
  vi.spyOn(global, 'fetch').mockImplementation((_url, init) => {
    const { query, variables } = JSON.parse(String(init?.body))
    requests.push({ query, variables })
    if (query.includes('UserCollection')) {
      const page = total > 1000 ? (variables.offset ? collection.slice(1) : collection.slice(0, 1)) : collection
      const products = page.map(({ id, dateDone = null, dateRelease = null, yearOfProduction = null }) => ({
        id,
        dateRelease,
        dateReleaseOriginal: null,
        yearOfProduction,
        otherUserInfos: { dateDone },
      }))
      return respond({ data: { user: { id: 42, collection: { total, products } } } })
    }
    const items = feeds
      .slice(variables.offset, variables.offset + variables.limit)
      .map(({ id, rating, dateCreation }) => ({ dateCreation, rating, product: { id } }))
    return respond({ data: { feed: items.map((item) => ({ feeds: [item] })) } })
  })
}

function mockAccount(account: object | null) {
  vi.spyOn(SensCritiqueAccount, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(account) } as never)
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-02'), toFake: ['Date'] })
  vi.spyOn(SensCritiqueAccount, 'updateOne').mockResolvedValue({} as never)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('fetchSensCritiqueUserId', () => {
  it('should return the user id', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(() => respond({ data: { user: { id: 42 } } }))
    expect(await fetchSensCritiqueUserId(url, 'aaduduv')).toBe(42)
  })

  it('should fail on an unknown user', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(() => respond({ data: { user: null } }))
    await expect(fetchSensCritiqueUserId(url, 'nobody')).rejects.toThrow('Unknown SensCritique user nobody')
  })
})

describe('fetchSensCritiqueWatched', () => {
  it('should page through the seen movies', async () => {
    mockSensCritique([{ id: 1 }, { id: 2 }], [], 1001)
    const { watched } = await fetchSensCritiqueWatched(url, 'aaduduv')
    expect(Object.keys(watched)).toEqual(['1', '2'])
    expect(requests[1].variables).toEqual({
      username: 'aaduduv',
      limit: 1000,
      offset: 1000,
      universe: 'movie',
      action: 'DONE',
    })
  })

  it('should return the seen date, the latest rating date and the release date', async () => {
    mockSensCritique(
      [
        { id: 1, dateDone: '2018-05-01', dateRelease: '2010-01-01' },
        { id: 2, yearOfProduction: 1999 },
      ],
      [
        { id: 1, rating: null, dateCreation: '2022-01-01' },
        { id: 2, rating: 8, dateCreation: '2021-01-01' },
        { id: 2, rating: 6, dateCreation: '2019-01-01' },
      ],
    )
    expect(await fetchSensCritiqueWatched(url, 'aaduduv')).toEqual({
      userId: 42,
      latest: new Date('2022-01-01'),
      watched: {
        1: { dateDone: new Date('2018-05-01'), release: new Date('2010-01-01'), rated: undefined },
        2: { dateDone: null, release: new Date('1999-01-01'), rated: new Date('2021-01-01') },
      },
    })
  })
})

describe('syncSensCritique', () => {
  it('should date a first import by seen date, else rating date, else release date', async () => {
    mockAccount({ username: 'aaduduv', watched: {} })
    mockSensCritique(
      [
        { id: 1, dateDone: '2018-05-01', dateRelease: '2010-01-01' },
        { id: 2, dateRelease: '2010-01-01' },
        { id: 3, dateRelease: '2010-01-01' },
        { id: 4 },
      ],
      [{ id: 2, rating: 7, dateCreation: '2021-01-01' }],
    )
    await syncSensCritique(url, 'aaduduv')
    expect(SensCritiqueAccount.updateOne).toHaveBeenCalledWith(
      { username: 'aaduduv' },
      {
        userId: 42,
        watched: { 1: new Date('2018-05-01'), 2: new Date('2021-01-01'), 3: new Date('2010-01-01'), 4: null },
        syncedAt: new Date('2026-12-02'),
        activityAt: new Date('2021-01-01'),
      },
      { upsert: true },
    )
  })

  it('should date newly seen movies to the sync day and keep known ones', async () => {
    mockAccount({ watched: { 1: new Date('2026-11-01'), 2: null }, syncedAt: new Date('2026-11-20') })
    mockSensCritique([{ id: 1 }, { id: 2, dateRelease: '2010-01-01' }, { id: 3, dateRelease: '2010-01-01' }])
    await syncSensCritique(url, 'aaduduv')
    expect(SensCritiqueAccount.updateOne).toHaveBeenCalledWith(
      { username: 'aaduduv' },
      expect.objectContaining({
        watched: { 1: new Date('2026-11-01'), 2: new Date('2010-01-01'), 3: new Date('2026-12-02') },
      }),
      { upsert: true },
    )
  })

  it('should keep the known movies when SensCritique returns none', async () => {
    mockAccount({ watched: { 1: null } })
    mockSensCritique([])
    await syncSensCritique(url, 'aaduduv')
    expect(SensCritiqueAccount.updateOne).not.toHaveBeenCalled()
  })
})

describe('syncSensCritiqueActivity', () => {
  const synced = {
    username: 'aaduduv',
    userId: 42,
    watched: { 1: new Date('2020-01-01') },
    syncedAt: new Date('2026-11-30'),
    activityAt: new Date('2026-11-29'),
  }

  it('should only add the movies rated since the last activity', async () => {
    mockAccount(synced)
    mockSensCritique(
      [],
      [
        { id: 3, rating: 7, dateCreation: '2026-12-01' },
        { id: 1, rating: 5, dateCreation: '2026-11-30' },
        { id: 2, rating: 8, dateCreation: '2026-11-28' },
      ],
    )
    await syncSensCritiqueActivity(url, 'aaduduv')
    expect(requests).toHaveLength(1)
    expect(requests[0].variables).toEqual({ limit: 50, offset: 0, universes: ['movie'], userId: 42 })
    expect(SensCritiqueAccount.updateOne).toHaveBeenCalledWith(
      { username: 'aaduduv' },
      { $set: { 'watched.3': new Date('2026-12-01'), activityAt: new Date('2026-12-01') } },
    )
  })

  it('should run a full sync once a week', async () => {
    mockAccount({ ...synced, syncedAt: new Date('2026-11-20') })
    mockSensCritique([{ id: 1 }])
    await syncSensCritiqueActivity(url, 'aaduduv')
    expect(requests[0].query).toContain('UserCollection')
  })

  it('should run a full sync for an account never imported', async () => {
    mockAccount({ username: 'aaduduv', watched: {} })
    mockSensCritique([{ id: 1 }])
    await syncSensCritiqueActivity(url, 'aaduduv')
    expect(requests[0].query).toContain('UserCollection')
  })
})

describe('parseReleaseDate', () => {
  it.each([
    ['2010-05-21', new Date('2010-05-21')],
    ['1968-10-00', new Date('1968-10-01')],
    ['1988-00-00', new Date('1988-01-01')],
    ['1999', new Date('1999-01-01')],
    ['unknown', null],
    [null, null],
  ])('should parse %s', (release, expected) => {
    expect(parseReleaseDate(release)).toEqual(expected)
  })
})
