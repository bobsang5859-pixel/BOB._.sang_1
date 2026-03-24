import { sanitizeFilename, isPathWithin } from './sanitize';
import path from 'path';

describe('sanitizeFilename', () => {
  it('passes through a normal filename unchanged', () => {
    expect(sanitizeFilename('report.pdf')).toBe('report.pdf');
  });

  it('passes through filenames with Korean characters', () => {
    expect(sanitizeFilename('보고서-2024.xlsx')).toBe('보고서-2024.xlsx');
  });

  it('extracts basename from a simple path', () => {
    expect(sanitizeFilename('uploads/items/photo.jpg')).toBe('photo.jpg');
  });

  it('strips path traversal sequences (../../etc/passwd)', () => {
    const result = sanitizeFilename('../../etc/passwd');
    expect(result).not.toContain('..');
    expect(result).not.toContain('/');
    // basename of "../../etc/passwd" is "passwd"
    expect(result).toBe('passwd');
  });

  it('removes null bytes', () => {
    expect(sanitizeFilename('file\x00.txt')).toBe('file.txt');
  });

  it('handles backslash path traversal (..\\..\\windows\\system32)', () => {
    const result = sanitizeFilename('..\\..\\windows\\system32');
    expect(result).not.toContain('\\');
    expect(result).not.toContain('..');
    // path.basename on Windows treats backslash as separator → "system32"
    expect(result).toBe('system32');
  });

  it('returns "unnamed" for an empty string', () => {
    expect(sanitizeFilename('')).toBe('unnamed');
  });

  it('returns "unnamed" for a string that becomes empty after sanitization', () => {
    // Only special characters that will be stripped
    expect(sanitizeFilename('$@!#%^&*()')).toBe('unnamed');
  });

  it('strips special characters not in the allow-list', () => {
    const result = sanitizeFilename('file<name>.txt');
    expect(result).not.toContain('<');
    expect(result).not.toContain('>');
    expect(result).toBe('filename.txt');
  });

  it('preserves hyphens, underscores, and dots', () => {
    expect(sanitizeFilename('my-file_v2.0.tar.gz')).toBe('my-file_v2.0.tar.gz');
  });

  it('preserves spaces in filenames', () => {
    expect(sanitizeFilename('my document.pdf')).toBe('my document.pdf');
  });
});

describe('isPathWithin', () => {
  it('returns true when the file is directly inside the allowed directory', () => {
    expect(isPathWithin('/uploads/items/file.jpg', '/uploads')).toBe(true);
  });

  it('returns true when the file is in a nested subdirectory', () => {
    expect(isPathWithin('/uploads/items/2024/photo.png', '/uploads')).toBe(true);
  });

  it('returns true when filePath equals the allowed directory', () => {
    expect(isPathWithin('/uploads', '/uploads')).toBe(true);
  });

  it('returns false for path traversal escaping the allowed directory', () => {
    expect(isPathWithin('/uploads/../etc/passwd', '/uploads')).toBe(false);
  });

  it('returns false when path is completely outside allowed directory', () => {
    expect(isPathWithin('/etc/shadow', '/uploads')).toBe(false);
  });

  it('returns false for a sibling directory with a matching prefix', () => {
    // "/uploads-backup" starts with "/uploads" but is not within it
    expect(isPathWithin('/uploads-backup/file.txt', '/uploads')).toBe(false);
  });

  it('returns false for double traversal', () => {
    expect(isPathWithin('/uploads/../../etc/passwd', '/uploads')).toBe(false);
  });

  it('handles relative paths by resolving them', () => {
    const cwd = process.cwd();
    const allowed = path.join(cwd, 'uploads');
    const filePath = path.join(cwd, 'uploads', 'file.txt');
    expect(isPathWithin(filePath, allowed)).toBe(true);
  });
});
