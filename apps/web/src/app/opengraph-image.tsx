import { ImageResponse } from 'next/og';

export const alt = 'doycha — AI bilan nemis tili';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Preview card for Telegram, Instagram and other link shares. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          backgroundColor: '#F6F4EE',
          color: '#141413',
        }}
      >
        <div style={{ fontSize: 48, fontWeight: 700 }}>doycha</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.1 }}>Nemis tilida AI bilan gaplashing</div>
          <div style={{ fontSize: 36, marginTop: 28, color: '#57534E' }}>
            Sprechen · Schreiben · Lesen · Hören
          </div>
        </div>
        <div style={{ fontSize: 32, color: '#B82D16' }}>2 daqiqalik bepul mini-test</div>
      </div>
    ),
    size
  );
}
