import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const waifuDir = path.join(root, 'src', 'assets', 'waifus');
const audioDir = path.join(root, 'src', 'assets', 'audio');

const readUint24LE = (buffer, offset) =>
  buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);

const parseWebp = (file) => {
  const buffer = readFileSync(file);
  assert.equal(buffer.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(buffer.subarray(8, 12).toString('ascii'), 'WEBP');

  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const type = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const payload = offset + 8;
    if (type === 'VP8X') {
      assert.ok(size >= 10);
      return {
        width: readUint24LE(buffer, payload + 4) + 1,
        height: readUint24LE(buffer, payload + 7) + 1,
        alpha: Boolean(buffer[payload] & 0x10),
      };
    }
    offset = payload + size + (size % 2);
  }
  throw new Error(`${path.basename(file)} has no VP8X header`);
};

const mp3FrameHeader = (buffer) => {
  for (let offset = 0; offset <= buffer.length - 4; offset++) {
    if (buffer[offset] !== 0xff || (buffer[offset + 1] & 0xe0) !== 0xe0) continue;
    const header = buffer.readUInt32BE(offset);
    const version = (header >> 19) & 3;
    const layer = (header >> 17) & 3;
    const bitrateIndex = (header >> 12) & 15;
    const channelMode = (header >> 6) & 3;
    if (version !== 0 && version !== 1 && version !== 2 && version !== 3) continue;
    if (layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15) continue;
    return { offset, header, version, bitrateIndex, channelMode };
  }
  throw new Error('MP3 frame header not found');
};

const mp3Bitrate = ({ version, bitrateIndex }) => {
  const table = version === 3
    ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
    : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  return table[bitrateIndex];
};

test('referenced companion WebPs have reasonable dimensions and alpha', () => {
  const buddies = readFileSync(path.join(root, 'src', 'utils', 'buddies.js'), 'utf8');
  const assets = [...buddies.matchAll(/asset:\s*'([^']+\.webp)'/g)].map((match) => match[1]);
  assert.equal(assets.length, 14);

  for (const repositoryPath of assets) {
    const file = path.join(root, repositoryPath.replace(/\//g, path.sep));
    const { width, height, alpha } = parseWebp(file);
    assert.ok(Math.max(width, height) <= 192, `${repositoryPath} exceeds 192px`);
    assert.ok(Math.max(width, height) > 0);
    assert.equal(alpha, true, `${repositoryPath} lost alpha capability`);
  }
});

test('referenced companion MP3s are mono 64 kbps and metadata-free', () => {
  const buddies = readFileSync(path.join(root, 'src', 'utils', 'buddies.js'), 'utf8');
  const assets = new Set([
    ...buddies.matchAll(/audio(?:List)?[^[]*\[([^\]]*)\]/g).flatMap((match) =>
      [...match[1].matchAll(/'([^']+\.mp3)'/g)].map((item) => item[1]),
    ),
  ]);
  assert.ok(assets.size >= 28);

  for (const repositoryPath of assets) {
    const buffer = readFileSync(path.join(root, repositoryPath.replace(/\//g, path.sep)));
    assert.notEqual(buffer.subarray(0, 3).toString('ascii'), 'ID3', `${repositoryPath} has ID3`);
    assert.notEqual(buffer.subarray(buffer.length - 128, buffer.length - 125).toString('ascii'), 'TAG');
    assert.ok(!buffer.subarray(Math.max(0, buffer.length - 160)).includes(Buffer.from('APETAGEX')));
    const frame = mp3FrameHeader(buffer);
    assert.equal(mp3Bitrate(frame), 64, `${repositoryPath} is not 64 kbps`);
    assert.equal(frame.channelMode, 3, `${repositoryPath} is not mono`);
  }
});

test('waifu asset directory has no unconverted PNG companions', () => {
  const pngs = readdirSync(waifuDir).filter((name) => name.endsWith('.png'));
  assert.deepEqual(pngs, []);
});
