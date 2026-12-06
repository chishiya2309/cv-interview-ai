// Static sample data for Guest Landing Preview (FR-G01 — zero DB/LLM requests)
export const STATIC_SAMPLE_CV_REPORT = {
  workspaceTitle: 'Backend Intern (Node.js / Express / MongoDB)',
  targetLevel: 'Intern',
  versionNumber: 2,
  totalScore: 84.5,
  previousScore: 71.0,
  rubricVersion: 1,
  criteriaScores: [
    {
      code: 'C1',
      label: 'Độ khớp công nghệ cốt lõi',
      weight: '25%',
      score: 5,
      evidence: 'Nêu rõ Node.js, Express.js, MongoDB, JWT và Git workflow khớp yêu cầu JD.',
    },
    {
      code: 'C2',
      label: 'Chiều sâu dự án & Kinh nghiệm',
      weight: '30%',
      score: 4,
      evidence: 'Dự án E-Commerce API có tách tầng rõ ràng và đã triển khai bản demo.',
    },
    {
      code: 'C3',
      label: 'Tính định lượng (XYZ / STAR)',
      weight: '10%',
      score: 4,
      evidence: 'Có số liệu tải thử nghiệm và thời gian phản hồi API cụ thể.',
    },
    {
      code: 'C4',
      label: 'Nền tảng CS & Tiềm năng tự học',
      weight: '20%',
      score: 4,
      evidence: 'GPA 3.45/4.0, hoàn thành môn Cấu trúc dữ liệu & Cơ sở dữ liệu.',
    },
    {
      code: 'C5',
      label: 'Cấu trúc trình bày & ATS',
      weight: '15%',
      score: 4,
      evidence: 'Bố cục 1 trang gọn, có link GitHub và thông tin liên hệ chuẩn.',
    },
  ],
  matchedSkills: ['Node.js', 'Express.js', 'MongoDB', 'REST API', 'JWT', 'Git'],
  missingRequired: ['Unit Testing (Jest)'],
  rewriteSample: {
    before: 'Làm API đăng nhập và quản lý sản phẩm cho web bán hàng.',
    after:
      'Thiết kế [N] RESTful API cho module xác thực JWT (Access/Refresh Token) và quản lý sản phẩm trên MongoDB, đạt độ trễ P95 dưới [X ms] qua [M] request kiểm thử.',
  },
};

export const STATIC_SAMPLE_SCORECARD = {
  targetLevel: 'Intern',
  totalScore: 78.5,
  completedTopics: '5/5 chủ đề',
  axes: [
    { name: 'Độ chính xác kỹ thuật', weight: '45%', score: 4.0 },
    { name: 'Cấu trúc trình bày', weight: '30%', score: 4.0 },
    { name: 'Độ sát thực tế dự án', weight: '25%', score: 3.6 },
  ],
  weakTopics: [
    { tag: 'Database Indexing', avg: 62.0 },
    { tag: 'Auth / Token Revocation', avg: 71.5 },
  ],
};
