import { expect, it } from 'vitest';
import { packDeck, unpackDeck } from '../src/library/favorFile';

it('carries a presentation to another laptop unchanged', async () => {
  const notes = ['Welcome “everyone”', ''];
  const packed = packDeck({
    id: 'x', name: 'Église', from: 'PowerPoint', file: new Blob(['%PDF-1.7 body']), total: 2, notes,
    picture: '', addedAt: 0,
  });
  const { pdf, ...details } = await unpackDeck(new File([packed], 'talk.favor'));
  expect(details).toEqual({ name: 'Église', from: 'PowerPoint', notes });
  expect(await pdf.text()).toBe('%PDF-1.7 body');
});

it('refuses other files', async () => {
  await expect(unpackDeck(new File(['hello'], 'talk.favor'))).rejects.toThrow('not a Favor Slides');
});
