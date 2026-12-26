import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import {
  clearRecentFiles,
  listRecentFiles,
  MAX_ENTRIES,
  MAX_FILE_BYTES,
  readRecentDraft,
  readVideoDraft,
  rememberRecentFiles,
  removeRecentFiles,
  videoDraftProject,
  writeRecentDraft,
  writeVideoDraft,
} from './recentFiles';

const PHOTO = '/image/photo-editor';
const file = (name: string, body = name) => new File([body], name, { type: 'image/png', lastModified: 1 });
const names = async () => (await listRecentFiles()).map((entry) => entry.files[0].name);
const photoDraft = { version: 2, width: 1, height: 1, baseImage: null, layers: [] };

function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('loconvert-recent-files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function countStored(store: string) {
  const database = await openStore();
  const request = database.transaction(store).objectStore(store).count();
  const count = await new Promise<number>((resolve) => (request.onsuccess = () => resolve(request.result)));
  database.close();
  return count;
}

beforeEach(async () => {
  expect(await clearRecentFiles()).toBe(true);
});

it('lists the newest selection first and keeps one entry for a repeat', async () => {
  await rememberRecentFiles([file('a.png')], '/image/crop');
  await rememberRecentFiles([file('b.png')], '/image/crop');
  await rememberRecentFiles([file('a.png')], '/image/crop');
  expect(await names()).toEqual(['a.png', 'b.png']);
});

it('drops the oldest entry and its draft when the list is full', async () => {
  const oldest = file('oldest.png');
  await rememberRecentFiles([oldest], PHOTO);
  expect(await writeRecentDraft(oldest, PHOTO, photoDraft, 100)).toBe(true);
  for (let i = 0; i < MAX_ENTRIES; i++) await rememberRecentFiles([file(`${i}.png`)], '/image/crop');
  expect(await names()).toHaveLength(MAX_ENTRIES);
  expect(await names()).not.toContain('oldest.png');
  expect(await readRecentDraft(oldest, PHOTO)).toBeNull();
});

it('creates a missing entry when a draft is written', async () => {
  const photo = file('photo.png');
  expect(await writeRecentDraft(photo, PHOTO, photoDraft, 100)).toBe(true);
  expect(await names()).toEqual(['photo.png']);
  expect(await readRecentDraft(photo, PHOTO)).toEqual(photoDraft);
});

it('reports a draft that is too large to keep', async () => {
  expect(await writeRecentDraft(file('photo.png'), PHOTO, photoDraft, MAX_FILE_BYTES)).toBe(false);
  expect(await names()).toEqual([]);
});

it('deletes entries of tools that no longer exist', async () => {
  await rememberRecentFiles([file('a.png')], '/image/crop');
  await rememberRecentFiles([file('b.png')], '/image/removed');
  expect(await listRecentFiles((path) => path === '/image/crop')).toHaveLength(1);
  await expect.poll(() => countStored('entries')).toBe(1);
});

it('deletes a video project whose source is missing', async () => {
  const video = file('clip.mp4');
  const project = await videoDraftProject(video, 'project');
  expect(await writeVideoDraft(video, project, { edit: {} })).toBe('saved');
  expect(await names()).toEqual(['clip.mp4']);

  const database = await openStore();
  database.transaction('video-assets', 'readwrite').objectStore('video-assets').clear();
  database.close();
  expect(await names()).toEqual([]);
  await expect.poll(() => countStored('entries')).toBe(0);
  expect(await countStored('drafts')).toBe(0);
});

it('does not let a stale tab overwrite or recreate a video project', async () => {
  const video = file('clip.mp4');
  const first = await videoDraftProject(video, 'project');
  await writeVideoDraft(video, first, { edit: { step: 1 } });
  const second = await videoDraftProject(video, 'project');
  expect(await readVideoDraft(video, second)).toEqual({ edit: { step: 1 } });
  expect(await writeVideoDraft(video, second, { edit: { step: 2 } })).toBe('saved');
  expect(await writeVideoDraft(video, first, { edit: { step: 3 } })).toBe('conflict');

  const [entry] = await listRecentFiles();
  await removeRecentFiles(entry.id);
  expect(await writeVideoDraft(video, second, { edit: { step: 4 } })).toBe('conflict');
});
