// Deterministic mock LLM adapter for automated tests and offline development

const NON_CV_HINTS = ['hóa đơn', 'invoice', 'biên lai', 'slide bài giảng', 'đề thi'];

function extractSkillsFromText(text) {
  const known = [
    'Node.js',
    'Express.js',
    'MongoDB',
    'React',
    'Tailwind CSS',
    'JavaScript',
    'TypeScript',
    'Docker',
    'Redis',
    'Git',
    'JWT',
    'REST API',
    'Jest',
    'SQL',
    'Java',
    'Spring Boot',
  ];
  const lower = text.toLowerCase();
  const found = known.filter((skill) => lower.includes(skill.toLowerCase()));
  return found.length > 0 ? found : ['JavaScript', 'Node.js', 'Git'];
}

export async function callMockStructured({
  taskType,
  userPrompt = '',
  inlinePdfBuffer = null,
}) {
  const lower = userPrompt.toLowerCase();

  // Optional test trigger to simulate provider failure (for Quota Refund tests)
  if (lower.includes('[trigger_llm_error]')) {
    const err = new Error('Simulated upstream LLM 503 error');
    err.status = 503;
    throw err;
  }

  if (taskType === 'PDF_PARSE' || taskType === 'CV_VALIDATE') {
    const isGarbage = NON_CV_HINTS.some((kw) => lower.includes(kw));
    if (isGarbage) {
      return {
        provider: 'mock',
        model: 'mock-deterministic-v1',
        rawText: JSON.stringify({
          isValidCv: false,
          rejectionReason: 'Tài liệu tải lên có vẻ là hóa đơn hoặc tài liệu học tập, không phải CV ứng tuyển.',
          layoutWarnings: [],
          parsedData: null,
        }),
        promptTokens: 180,
        completionTokens: 45,
      };
    }

    const skills = extractSkillsFromText(userPrompt);
    return {
      provider: 'mock',
      model: 'mock-deterministic-v1',
      rawText: JSON.stringify({
        isValidCv: true,
        rejectionReason: null,
        layoutWarnings: inlinePdfBuffer ? ['MULTI_COLUMN_LAYOUT'] : [],
        parsedData: {
          summary:
            'Sinh viên năm cuối ngành CNTT định hướng phát triển Backend Node.js và hệ thống web hiện đại.',
          skills,
          projects: [
            {
              name: 'E-Commerce REST API',
              role: 'Backend Developer',
              techStack: skills.slice(0, 4),
              highlights: [
                'Xây dựng hệ thống RESTful API quản lý giỏ hàng và xác thực JWT.',
                'Thiết kế lược đồ MongoDB và tối ưu truy vấn danh mục sản phẩm.',
              ],
            },
          ],
          experiences: [],
          education: [
            {
              school: 'Đại học Công nghệ Thông tin',
              major: 'Kỹ thuật Phần mềm',
              gpa: '3.45/4.0',
              period: '2022 - 2026',
            },
          ],
        },
      }),
      promptTokens: 320,
      completionTokens: 210,
    };
  }

  if (taskType === 'CV_ANALYZE') {
    const cvBlockMatch = userPrompt.match(
      /<candidate_cv_data>([\s\S]*?)<\/candidate_cv_data>/i
    );
    const cvOnlyText = cvBlockMatch ? cvBlockMatch[1] : userPrompt;
    const cvLower = cvOnlyText.toLowerCase();
    const skills = extractSkillsFromText(cvOnlyText);
    const hasJest = skills.some((s) => s.toLowerCase() === 'jest');
    const c1Score = skills.length >= 5 ? 5 : 4;
    const c3Score = cvLower.includes('p95') || cvLower.includes('ms') || cvLower.includes('%') ? 4 : 2;

    return {
      provider: 'mock',
      model: 'mock-deterministic-v1',
      rawText: JSON.stringify({
        cvSummary:
          'Ứng viên CNTT nắm vững Node.js, Express.js, MongoDB và có đồ án E-Commerce REST API triển khai xác thực JWT.',
        jdSummary:
          'Vị trí yêu cầu JavaScript ES6+, Node.js, Express.js, MongoDB, thiết kế RESTful API, Git workflow và ưu tiên có Unit Test.',
        criteriaScores: [
          {
            code: 'C1',
            evidence: `CV thể hiện các công nghệ cốt lõi: ${skills.join(', ')} khớp phần lớn yêu cầu JD.`,
            score: c1Score,
            feedback: 'Công nghệ lõi khớp tốt; nên bổ sung thêm kiểm thử tự động (Jest/Vitest) nếu đã thực hành.',
          },
          {
            code: 'C2',
            evidence: 'Có dự án E-Commerce REST API nêu rõ vai trò Backend Developer và stack thực tế.',
            score: 4,
            feedback: 'Làm rõ thêm phạm vi module tự tay đảm nhận và kiến trúc xử lý lỗi.',
          },
          {
            code: 'C3',
            evidence: 'Các gạch đầu dòng dự án chủ yếu mô tả tác vụ, còn ít chỉ số đo lường hiệu năng.',
            score: c3Score,
            feedback: 'Chuyển các gạch đầu dòng sang cấu trúc Google XYZ kèm số liệu đo thực tế.',
          },
          {
            code: 'C4',
            evidence: 'Có nền tảng học thuật Kỹ thuật Phần mềm với GPA 3.45/4.0.',
            score: 4,
            feedback: 'Bổ sung thêm các môn nền tảng cốt lõi (DSA, Hệ điều hành, CSDL) hoặc link bài tập GitHub.',
          },
          {
            code: 'C5',
            evidence: 'Cấu trúc CV rõ ràng theo các mục chuẩn, có tín hiệu thông tin liên hệ và GitHub.',
            score: 4,
            feedback: 'Giữ độ dài gói gọn 1–2 trang và gắn link demo triển khai thực tế.',
          },
        ],
        matchedSkills: skills,
        missingSkills: {
          required: hasJest ? ['SQL cơ bản'] : ['Unit Testing (Jest)', 'SQL cơ bản'],
          niceToHave: ['Docker Compose', 'CI/CD GitHub Actions'],
        },
        rewriteSuggestions: [
          {
            section: 'projects[0].highlights[0]',
            originalBullet: 'Xây dựng hệ thống RESTful API quản lý giỏ hàng và xác thực JWT.',
            suggestedBullet:
              'Thiết kế và triển khai [N] RESTful API cho module giỏ hàng và xác thực JWT (Access/Refresh Token), đáp ứng [M] người dùng thử nghiệm với độ trễ P95 dưới [X ms].',
            placeholdersNote: 'Thay [N], [M], [X ms] bằng số lượng endpoint và thông số đo thực tế từ dự án của bạn.',
          },
        ],
      }),
      promptTokens: 540,
      completionTokens: 420,
    };
  }

  throw new Error(`MockLlmAdapter does not support taskType: ${taskType}`);
}
