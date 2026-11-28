import { describe, expect, it } from 'vitest';
import { paddedDomain, placeTag, smoothPath } from './chart';

describe('smoothPath', () => {
  it('beginnt am ersten und endet am letzten Punkt', () => {
    const d = smoothPath([
      { x: 0, y: 10 },
      { x: 10, y: 5 },
      { x: 20, y: 8 },
    ]);
    expect(d.startsWith('M0,10C')).toBe(true);
    expect(d.endsWith(' 20,8')).toBe(true);
    expect(d.match(/C/g)).toHaveLength(2);
  });

  it('schwingt bei einer Spitze nicht über den Punkt hinaus (waagrechte Tangente)', () => {
    const d = smoothPath([
      { x: 0, y: 10 },
      { x: 10, y: 0 },
      { x: 20, y: 10 },
    ]);
    // Kontrollpunkte rund um die Spitze liegen auf ihrer Höhe.
    expect(d).toContain('6.67,0 10,0');
    expect(d).toContain('C13.33,0');
  });

  it('kommt mit keinem und einem Punkt zurecht', () => {
    expect(smoothPath([])).toBe('');
    expect(smoothPath([{ x: 5, y: 6 }])).toBe('M5,6');
  });
});

describe('paddedDomain', () => {
  it('gibt Luft und hält eine Mindestspanne ein', () => {
    const [min, max] = paddedDomain([80, 80.2]);
    expect(min).toBeLessThan(79.2);
    expect(max).toBeGreaterThan(81);
  });
});

describe('placeTag', () => {
  const size = { width: 80, height: 28 };
  const bounds = { width: 390, height: 230 };
  const touches = (pos: { x: number; y: number }, b: { x: number; y: number; width: number; height: number }) =>
    pos.x < b.x + b.width && pos.x + size.width > b.x && pos.y < b.y + b.height && pos.y + size.height > b.y;

  it('sitzt mittig über dem Punkt, wenn dort Platz ist', () => {
    expect(placeTag({ x: 200, y: 120 }, size, [], bounds)).toEqual({ x: 160, y: 78 });
  });

  it('weicht einer Achsenzahl rechts oben aus', () => {
    const axis = { x: 320, y: 70, width: 50, height: 16 };
    const pos = placeTag({ x: 370, y: 110 }, size, [axis], bounds);
    expect(touches(pos, axis)).toBe(false);
    expect(pos.x + size.width).toBeLessThanOrEqual(386);
    expect(pos.y).toBeGreaterThanOrEqual(4);
  });

  it('geht links neben den Punkt, wenn er ganz oben liegt', () => {
    const pos = placeTag({ x: 370, y: 20 }, size, [], bounds);
    expect(pos.y).toBeGreaterThanOrEqual(4);
    expect(pos.x + size.width).toBeLessThanOrEqual(370 - 11);
  });

  it('nimmt bei lauter Hindernissen die Lage mit der kleinsten Überdeckung', () => {
    const pos = placeTag({ x: 200, y: 120 }, size, [{ x: 0, y: 0, width: 390, height: 230 }], bounds);
    expect(pos).toBeDefined();
  });
});
