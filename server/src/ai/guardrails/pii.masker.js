// Vietnam-aware PII signal extraction & in-RAM masking (CF-03, NFR-03)

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Matches Vietnamese mobile/landline numbers (+84, 84, 0 followed by 3/5/7/8/9 + 8 digits, optional spaces/dots/hyphens)
// Carefully avoids matching years (2022-2026), dates (03/2026), or tech versions (Java 21, React 19)
const VN_PHONE_REGEX =
  /(?<!\d)(?:\+?84[\s.-]?|0)(?:3[2-9]|5[25689]|7[06-9]|8[1-9]|9[0-9])(?:[\s.-]?\d){7}(?!\d)/g;

// Matches 12-digit Vietnamese CCCD standing alone
const VN_CCCD_REGEX = /(?<!\d)\d{12}(?!\d)/g;

// Matches labelled or structured street addresses (VI + EN) to end of line
const LABELLED_ADDRESS_REGEX =
  /(?:^|\n)([ \t]*(?:Địa chỉ|Address|Location|Nơi ở|Chỗ ở hiện tại)\s*[:：]\s*)([^\n]+)/gi;

const VN_STREET_ADDRESS_REGEX =
  /\b\d{1,4}(?:\/\d{1,3})?\s+(?:Đường|Duong|Phố|Pho|Ngõ|Ngo|Hẻm|Hem|Số|So)\s+[^\n,;]{3,60}(?:,\s*(?:Phường|Phuong|P\.|Quận|Quan|Q\.|Huyện|Huyen|TP\.?|Thành phố|Hà Nội|Hồ Chí Minh|Đà Nẵng)[^\n]{0,60})?/gi;

const GITHUB_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:github\.com|gitlab\.com)\/[A-Za-z0-9_.-]+/i;
const PORTFOLIO_REGEX =
  /(?:https?:\/\/)(?!.*(?:github\.com|gitlab\.com|linkedin\.com|facebook\.com))[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?/i;

export function extractPiiSignals(text = '') {
  const safeText = String(text || '');
  const hasEmail = EMAIL_REGEX.test(safeText);
  EMAIL_REGEX.lastIndex = 0;

  const hasPhone = VN_PHONE_REGEX.test(safeText);
  VN_PHONE_REGEX.lastIndex = 0;

  return {
    hasContactInfo: hasEmail || hasPhone,
    hasGithubLink: GITHUB_REGEX.test(safeText),
    hasPortfolioLink: PORTFOLIO_REGEX.test(safeText),
  };
}

export function maskPiiInRam(text = '') {
  if (typeof text !== 'string' || text.length === 0) {
    return text;
  }

  return text
    .replace(EMAIL_REGEX, '[EMAIL_REDACTED]')
    .replace(VN_PHONE_REGEX, '[PHONE_REDACTED]')
    .replace(VN_CCCD_REGEX, '[ID_REDACTED]')
    .replace(LABELLED_ADDRESS_REGEX, (_match, prefix) => `\n${prefix.trimStart()}[ADDRESS_REDACTED]`)
    .replace(VN_STREET_ADDRESS_REGEX, '[ADDRESS_REDACTED]');
}

export function maskParsedCvDataInRam(parsedData) {
  if (!parsedData || typeof parsedData !== 'object') {
    return parsedData;
  }

  return {
    summary: maskPiiInRam(parsedData.summary || ''),
    skills: (parsedData.skills || []).map((s) => maskPiiInRam(s)),
    projects: (parsedData.projects || []).map((p) => ({
      name: maskPiiInRam(p.name || ''),
      role: maskPiiInRam(p.role || ''),
      techStack: (p.techStack || []).map((t) => maskPiiInRam(t)),
      highlights: (p.highlights || []).map((h) => maskPiiInRam(h)),
    })),
    experiences: (parsedData.experiences || []).map((e) => ({
      company: maskPiiInRam(e.company || ''),
      title: maskPiiInRam(e.title || ''),
      duration: maskPiiInRam(e.duration || ''),
      highlights: (e.highlights || []).map((h) => maskPiiInRam(h)),
    })),
    education: (parsedData.education || []).map((ed) => ({
      school: maskPiiInRam(ed.school || ''),
      major: maskPiiInRam(ed.major || ''),
      gpa: ed.gpa ? maskPiiInRam(ed.gpa) : null,
      period: maskPiiInRam(ed.period || ''),
    })),
  };
}
