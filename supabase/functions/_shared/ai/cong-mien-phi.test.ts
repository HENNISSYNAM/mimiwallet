import { describe, expect, it } from 'vitest';
import { cacCongMoHinh, MO_HINH_WORKFLOW } from './nha-cung-cap.ts';

describe('cổng cho việc dựng / sửa workflow', () => {
  it('không khoá nào → rỗng (người gọi rơi về luật)', () => {
    expect(cacCongMoHinh({})).toEqual([]);
    expect(cacCongMoHinh({ groq: '  ', cerebras: '' })).toEqual([]);
  });
  it('miễn phí thử trước, OpenRouter + Gemini Flash cuối; mô hình đổi được bằng biến môi trường', () => {
    const ds = cacCongMoHinh({ openrouter: 'or-key', groq: 'g-key', moHinhGroq: 'openai/gpt-oss-120b', cerebras: 'c-key' });
    expect(ds.map((c) => c.ten)).toEqual(['groq', 'cerebras', 'openrouter']);
    expect(ds[0].mo_hinh).toBe('openai/gpt-oss-120b');
    expect(ds[2].mo_hinh).toBe(MO_HINH_WORKFLOW);
    expect(ds[0].url).toMatch(/^https:\/\/api\.groq\.com\//);
  });
  it('tên mô hình lạ / có ký tự nguy hiểm bị bỏ, dùng mặc định', () => {
    const ds = cacCongMoHinh({ groq: 'g', moHinhGroq: 'x y; rm -rf' });
    expect(ds[0].mo_hinh).toBe('llama-3.3-70b-versatile');
  });
  it('không bao giờ có Stali / Bedrock / Google AI Studio bậc miễn phí trong đường này', () => {
    const ten = cacCongMoHinh({ openrouter: 'a', groq: 'b', cerebras: 'c' }).map((c) => `${c.ten} ${c.url}`).join(' ');
    expect(ten).not.toMatch(/stali|bedrock|generativelanguage/i);
  });
});
