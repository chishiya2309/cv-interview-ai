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
        topHighlights: [
          'Kỹ năng Backend khớp trực tiếp JD với Node.js, Express.js, MongoDB và xác thực JWT.',
          'Đồ án E-Commerce REST API thể hiện rõ năng lực triển khai chức năng thực tế và tối ưu truy vấn.',
        ],
        sixSecondScanTip:
          'Đẩy nhóm Kỹ năng cốt lõi và dự án E-Commerce REST API lên 1/3 đầu trang kèm động từ hành động mạnh ở đầu mỗi gạch đầu dòng để HR nắm ngay thế mạnh trong 6 giây đầu.',
      }),
      promptTokens: 540,
      completionTokens: 420,
    };
  }

  if (taskType === 'INTERVIEW_INIT') {
    return {
      provider: 'mock',
      model: 'mock-deterministic-v1',
      rawText: JSON.stringify({
        interviewPlan: [
          {
            topicIndex: 0,
            topicName: 'Thiết kế xác thực JWT & Refresh Token trong dự án trên CV',
            topicTag: 'Auth/Security',
            sourceAnchor: 'E-Commerce REST API',
          },
          {
            topicIndex: 1,
            topicName: 'Thiết kế Schema & Đánh chỉ mục (Indexing) trong CSDL',
            topicTag: 'Database',
            sourceAnchor: 'MongoDB / SQL',
          },
          {
            topicIndex: 2,
            topicName: 'Thiết kế RESTful API, Validation & Xử lý lỗi đồng nhất',
            topicTag: 'REST API',
            sourceAnchor: 'RESTful APIs',
          },
          {
            topicIndex: 3,
            topicName: 'Bất đồng bộ, Event Loop & Xử lý Race Condition',
            topicTag: 'JavaScript/Node.js',
            sourceAnchor: 'Node.js / Async',
          },
          {
            topicIndex: 4,
            topicName: 'Chiến lược kiểm thử Unit Test / Integration Test & Triển khai',
            topicTag: 'Testing & QA',
            sourceAnchor: 'Testing & Deployment',
          },
        ],
        openingQuestion:
          'Trong dự án Backend bạn liệt kê trên CV, bạn đã triển khai cơ chế xác thực JWT. Hãy giải thích luồng hoạt động giữa Access Token và Refresh Token, cũng như cách bạn bảo vệ token phía client?',
      }),
      promptTokens: 420,
      completionTokens: 280,
    };
  }

  if (taskType === 'INTERVIEW_TURN') {
    const allowedMatch = userPrompt.match(/Hành động được phép:\s*\[([^\]]+)\]/);
    const allowed = allowedMatch
      ? allowedMatch[1].split(',').map((s) => s.trim())
      : ['NEXT_TOPIC'];
    const isHint = userPrompt.includes('Hành động của ứng viên: HINT');
    const isSkip = userPrompt.includes('Hành động của ứng viên: SKIP');
    const answerMatch = userPrompt.match(/<candidate_answer>([\s\S]*?)<\/candidate_answer>/i);
    const ansText = answerMatch ? answerMatch[1].trim() : '';

    let recommendedNextAction = allowed[0];
    if (isHint && allowed.includes('HINT')) {
      recommendedNextAction = 'HINT';
    } else if (isSkip) {
      recommendedNextAction = allowed.includes('NEXT_TOPIC') ? 'NEXT_TOPIC' : 'COMPLETE';
    } else if (ansText.length < 60 && allowed.includes('FOLLOW_UP')) {
      recommendedNextAction = 'FOLLOW_UP';
    } else if (allowed.includes('NEXT_TOPIC')) {
      recommendedNextAction = 'NEXT_TOPIC';
    } else if (allowed.includes('COMPLETE')) {
      recommendedNextAction = 'COMPLETE';
    }

    const nextTopicMatch = userPrompt.match(/Chủ đề kế tiếp \(#\d+\):\s*([^\n]+)/);
    const nextTopicLabel = nextTopicMatch ? nextTopicMatch[1].trim() : 'chủ đề tiếp theo';

    let nextMessageText = null;
    if (recommendedNextAction === 'HINT') {
      nextMessageText =
        'Gợi ý nhỏ: Hãy nghĩ về vòng đời của 2 loại token — một loại có hạn ngắn để gửi kèm mỗi request, còn loại kia lưu ở nơi JavaScript không đọc được để chống XSS.';
    } else if (recommendedNextAction === 'FOLLOW_UP') {
      nextMessageText =
        'Bạn có thể nói rõ hơn: nếu người dùng bị lộ Refresh Token hoặc bị Admin khóa tài khoản ngay lập tức, hệ thống của bạn sẽ thu hồi phiên đó bằng cách nào?';
    } else if (recommendedNextAction === 'NEXT_TOPIC') {
      nextMessageText = `Cảm ơn bạn. Chúng ta chuyển sang chủ đề tiếp theo (${nextTopicLabel}): Bạn hãy trình bày cách bạn thiết kế và xử lý tình huống thực tế cho chủ đề này trong dự án của mình?`;
    }

    return {
      provider: 'mock',
      model: 'mock-deterministic-v1',
      rawText: JSON.stringify({
        answerDepth: isSkip || isHint ? 'UNABLE' : ansText.length >= 60 ? 'DEEP' : 'SHALLOW',
        briefFeedback: isHint
          ? 'Không sao cả, mình gửi bạn một gợi ý ngắn để bạn định hướng lại ý trả lời nhé.'
          : isSkip
            ? 'Ghi nhận bạn muốn bỏ qua câu này, chúng ta cùng chuyển tiếp để giữ nhịp buổi phỏng vấn.'
            : 'Bạn đã nắm được ý chính và trình bày khá rõ ràng theo ngữ cảnh dự án.',
        recommendedNextAction,
        nextMessageText,
        updatedRollingSummary:
          'Ứng viên đã trình bày kiến thức nền tảng về xác thực, thiết kế API và liên hệ với dự án trên CV; cần đào sâu thêm về edge cases và trade-offs.',
      }),
      promptTokens: 390,
      completionTokens: 170,
    };
  }

  if (taskType === 'INTERVIEW_SCORE') {
    const indicesMatch = userPrompt.match(/answeredTopicIndices\):\s*\[([^\]]+)\]/);
    const topicIndices = indicesMatch
      ? indicesMatch[1]
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => !Number.isNaN(n))
      : [0, 1];

    return {
      provider: 'mock',
      model: 'mock-deterministic-v1',
      rawText: JSON.stringify({
        topicEvaluations: topicIndices.map((idx) => ({
          topicIndex: idx,
          axes: {
            technical: {
              evidence: `Ứng viên giải thích đúng các khái niệm cốt lõi ở chủ đề #${idx + 1} và nêu được cơ chế hoạt động.`,
              score: 4,
            },
            structure: {
              evidence: `Trình bày rõ ràng theo trình tự vấn đề → giải pháp ở chủ đề #${idx + 1}.`,
              score: 4,
            },
            practical: {
              evidence: `Có liên hệ thực tế với dự án trên CV ở chủ đề #${idx + 1}, cần bổ sung thêm kịch bản chịu tải/lỗi.`,
              score: 3,
            },
          },
          strengths: ['Nắm chắc nền tảng kỹ thuật và diễn đạt mạch lạc.'],
          improvements: ['Bổ sung thêm cách xử lý edge case và đánh đổi (trade-off) trong thực tế.'],
          idealAnswerOutline:
            '1. Định nghĩa ngắn gọn cơ chế cốt lõi. 2. Cách áp dụng cụ thể trong dự án trên CV. 3. Xử lý lỗi, bảo mật và tối ưu hiệu năng.',
          starOutline: {
            situation: `Trong đồ án Backend trên CV ở chủ đề #${idx + 1}, hệ thống gặp nút thắt về bảo mật và hiệu năng khi tăng số lượng request đồng thời.`,
            task: `Đảm nhận thiết kế lại luồng xử lý chính cho chủ đề #${idx + 1} đảm bảo ổn định trước hạn nộp dự án.`,
            action: `Thiết kế và triển khai cơ chế kiểm soát lỗi, chuẩn hóa schema và tối ưu truy vấn cho module #${idx + 1}.`,
            result: `Giảm thời gian phản hồi xuống dưới [X ms] và vượt qua [N] kịch bản kiểm thử tích hợp mà không phát sinh lỗi nghiêm trọng.`,
          },
        })),
        overallFeedback:
          'Ứng viên có nền tảng kỹ thuật tốt so với cấp độ mục tiêu, trình bày dễ hiểu. Nên luyện thêm phần phân tích trade-off và xử lý tình huống sự cố thực tế.',
      }),
      promptTokens: 610,
      completionTokens: 380,
    };
  }

  throw new Error(`MockLlmAdapter does not support taskType: ${taskType}`);
}
