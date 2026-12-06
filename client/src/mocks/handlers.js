import { http, HttpResponse } from 'msw';

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

const mockUser = {
  id: '661a2b3c4d5e6f7a8b9c0d1e',
  fullName: 'Nguyễn Văn An (MSW Demo)',
  email: 'an.nguyen@example.com',
  role: 'candidate',
  status: 'active',
  createdAt: new Date().toISOString(),
};

let mockWorkspaces = [
  {
    id: '661b11114d5e6f7a8b9c0d22',
    title: 'Backend Intern Node.js — VNG',
    targetLevel: 'Intern',
    jdText:
      'Tìm kiếm Thực tập sinh Backend Node.js nắm vững JavaScript ES6+, Express.js, MongoDB, thiết kế RESTful API, Git workflow và có ít nhất 1 đồ án thực tế.',
    isJdLocked: true,
    latestCvVersion: 2,
    latestCvScore: 84.5,
    interviewCount: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const mockSampleJds = [
  {
    id: '661a00004d5e6f7a8b9c0001',
    title: 'Backend Intern (Node.js / Express / MongoDB)',
    roleCategory: 'Backend',
    targetLevel: 'Intern',
    jdText:
      'Vị trí Thực tập sinh Backend Node.js: phát triển RESTful API bằng Express.js và MongoDB, hiểu JWT, Git workflow và có đồ án web thực tế.',
  },
  {
    id: '661a00004d5e6f7a8b9c0002',
    title: 'Frontend Fresher (React / Tailwind CSS)',
    roleCategory: 'Frontend',
    targetLevel: 'Fresher',
    jdText:
      'Vị trí Frontend Fresher: xây dựng giao diện React Hooks, Tailwind CSS, tích hợp REST API bằng Axios, xử lý đầy đủ trạng thái Loading/Error/Empty.',
  },
];

const wrap = (data) => ({
  success: true,
  data,
  meta: { timestamp: new Date().toISOString(), requestId: 'req_msw_demo' },
});

export const handlers = [
  http.post(`${API_BASE}/auth/login`, () =>
    HttpResponse.json(
      wrap({ accessToken: 'msw_mock_access_token', expiresIn: 900, user: mockUser })
    )
  ),
  http.post(`${API_BASE}/auth/register`, () =>
    HttpResponse.json(
      wrap({ accessToken: 'msw_mock_access_token', expiresIn: 900, user: mockUser }),
      { status: 201 }
    )
  ),
  http.post(`${API_BASE}/auth/refresh`, () =>
    HttpResponse.json(
      wrap({ accessToken: 'msw_mock_access_token', expiresIn: 900, user: mockUser })
    )
  ),
  http.post(`${API_BASE}/auth/logout`, () => new HttpResponse(null, { status: 204 })),
  http.get(`${API_BASE}/users/me`, () =>
    HttpResponse.json(
      wrap({
        user: mockUser,
        quota: {
          dateKey: new Date().toISOString().slice(0, 10),
          resetsAt: `${new Date().toISOString().slice(0, 10)}T00:00:00+07:00`,
          cvAnalyze: { used: 1, limit: 5, remaining: 4 },
          interview: { used: 0, limit: 3, remaining: 3 },
          pdfParse: { used: 1, limit: 15, remaining: 14 },
        },
        activeInterview: null,
      })
    )
  ),
  http.get(`${API_BASE}/sample-jds`, () =>
    HttpResponse.json(wrap({ items: mockSampleJds }))
  ),
  http.get(`${API_BASE}/workspaces`, () =>
    HttpResponse.json(
      wrap({ items: mockWorkspaces, total: mockWorkspaces.length, maxAllowed: 20 })
    )
  ),
  http.post(`${API_BASE}/workspaces`, async ({ request }) => {
    const body = await request.json();
    const created = {
      id: `661b${Date.now().toString(16).padStart(20, '0').slice(0, 20)}`,
      ...body,
      isJdLocked: false,
      latestCvVersion: 0,
      latestCvScore: null,
      interviewCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockWorkspaces = [created, ...mockWorkspaces];
    return HttpResponse.json(wrap(created), { status: 201 });
  }),
  http.patch(`${API_BASE}/workspaces/:id`, async ({ params, request }) => {
    const body = await request.json();
    const target = mockWorkspaces.find((w) => w.id === params.id);
    if (!target) {
      return HttpResponse.json(
        { success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Không tìm thấy Workspace.' } },
        { status: 404 }
      );
    }
    if (
      target.isJdLocked &&
      ((body.jdText && body.jdText !== target.jdText) ||
        (body.targetLevel && body.targetLevel !== target.targetLevel))
    ) {
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: 'JD_LOCKED_AFTER_ANALYSIS',
            message: 'Workspace đã có CV được phân tích nên không thể sửa JD hoặc Cấp độ.',
            details: { suggestedAction: 'CLONE_WORKSPACE' },
          },
        },
        { status: 409 }
      );
    }
    Object.assign(target, body, { updatedAt: new Date().toISOString() });
    return HttpResponse.json(wrap(target));
  }),
  http.post(`${API_BASE}/workspaces/:id/clone`, ({ params }) => {
    const source = mockWorkspaces.find((w) => w.id === params.id);
    if (!source) {
      return HttpResponse.json(
        { success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Không tìm thấy Workspace.' } },
        { status: 404 }
      );
    }
    const cloned = {
      ...source,
      id: `661b${Date.now().toString(16).padStart(20, '0').slice(0, 20)}`,
      title: `${source.title} (Bản sao)`,
      isJdLocked: false,
      latestCvVersion: 0,
      latestCvScore: null,
      interviewCount: 0,
      updatedAt: new Date().toISOString(),
    };
    mockWorkspaces = [cloned, ...mockWorkspaces];
    return HttpResponse.json(wrap(cloned), { status: 201 });
  }),
  http.delete(`${API_BASE}/workspaces/:id`, ({ params }) => {
    mockWorkspaces = mockWorkspaces.filter((w) => w.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),
];
