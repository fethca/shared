import { actorsSchema, directorsSchema } from '../../src/index.types.js'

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
