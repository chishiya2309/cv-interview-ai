import bcrypt from 'bcryptjs';
import { SystemConfig } from '../models/SystemConfig.model.js';
import { SampleJd } from '../models/SampleJd.model.js';
import { User } from '../models/User.model.js';
import { env } from '../config/env.js';

export const DEFAULT_SYSTEM_CONFIG = {
  _id: 'GLOBAL_CONFIG',
  quotas: {
    defaultDailyCvQuota: 5,
    defaultDailyInterviewQuota: 3,
    defaultDailyParseQuota: 15,
    maxTurnsPerInterview: 15,
  },
  rubricVersion: 1,
  rubrics: {
    Intern: {
      cvWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 },
      interviewWeights: { technical: 45, structure: 30, practical: 25 },
    },
    Fresher: {
      cvWeights: { C1: 30, C2: 30, C3: 15, C4: 15, C5: 10 },
      interviewWeights: { technical: 45, structure: 25, practical: 30 },
    },
    Junior: {
      cvWeights: { C1: 30, C2: 35, C3: 20, C4: 5, C5: 10 },
      interviewWeights: { technical: 40, structure: 20, practical: 40 },
    },
  },
};

const DEFAULT_SAMPLE_JDS = [
  {
    title: 'Backend Intern (Node.js / Express / MongoDB)',
    roleCategory: 'Backend',
    targetLevel: 'Intern',
    jdText:
      'Vị trí: Thực tập sinh Backend Node.js.\nMô tả công việc: Tham gia thiết kế và phát triển RESTful API bằng Node.js và Express.js; thiết kế schema và tối ưu truy vấn cơ bản trên MongoDB; phối hợp cùng team Frontend tích hợp API và viết unit test.\nYêu cầu bắt buộc: Sinh viên năm 3/4 chuyên ngành CNTT; nắm vững JavaScript ES6+, kiến thức nền tảng về OOP, cấu trúc dữ liệu, HTTP/REST và Git workflow; đã có ít nhất 1 đồ án web backend.\nĐiểm cộng: Biết xác thực JWT, Docker cơ bản hoặc có link GitHub dự án đã deploy.',
  },
  {
    title: 'Frontend Fresher (React / Tailwind CSS / TypeScript)',
    roleCategory: 'Frontend',
    targetLevel: 'Fresher',
    jdText:
      'Vị trí: Lập trình viên Frontend Fresher (React).\nMô tả công việc: Xây dựng giao diện web responsive tốc độ cao bằng React và Tailwind CSS; quản lý state và đồng bộ dữ liệu REST API; tối ưu trải nghiệm người dùng (Loading, Error, Empty state) và khả năng truy cập.\nYêu cầu bắt buộc: Tốt nghiệp hoặc sắp tốt nghiệp ngành CNTT; thành thạo React Hooks, React Router, HTML5/CSS3 và tích hợp REST API bằng Axios/Fetch; hiểu về trình duyệt, CORS và authentication flow.\nĐiểm cộng: Có kinh nghiệm với TypeScript, Vite, kiểm thử UI hoặc tối ưu Core Web Vitals.',
  },
  {
    title: 'Fullstack Junior (MERN Stack)',
    roleCategory: 'Fullstack',
    targetLevel: 'Junior',
    jdText:
      'Vị trí: Junior Fullstack Developer (MERN Stack).\nMô tả công việc: Phụ trách phát triển end-to-end các tính năng sản phẩm từ thiết kế cơ sở dữ liệu MongoDB (Aggregation Pipeline, Indexing), xây dựng API bảo mật bằng Express.js cho đến giao diện React hiện đại; rà soát hiệu năng, bảo mật OWASP và triển khai CI/CD.\nYêu cầu bắt buộc: 1–2 năm kinh nghiệm làm việc thực tế với Node.js, Express, MongoDB và React; hiểu rõ về authentication/authorization (JWT, RBAC), xử lý bất đồng bộ, quản lý lỗi tập trung và viết automated tests.\nĐiểm cộng: Kinh nghiệm Redis caching, Docker, tối ưu truy vấn lớn hoặc tích hợp LLM API có kiểm soát.',
  },
];

export async function seedInitialData() {
  // 1. Seed singleton GLOBAL_CONFIG idempotently
  await SystemConfig.updateOne(
    { _id: 'GLOBAL_CONFIG' },
    { $setOnInsert: DEFAULT_SYSTEM_CONFIG },
    { upsert: true }
  );

  // 2. Seed initial Admin account idempotently
  const adminEmail = env.SEED_ADMIN_EMAIL.trim().toLowerCase();
  let adminUser = await User.findOne({ email: adminEmail }).lean();
  if (!adminUser) {
    const passwordHash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 10);
    adminUser = await User.create({
      fullName: env.SEED_ADMIN_NAME,
      email: adminEmail,
      passwordHash,
      role: 'admin',
      status: 'active',
    });
  }

  // 3. Seed sample JDs only if collection is empty
  const existingJdCount = await SampleJd.countDocuments();
  if (existingJdCount === 0) {
    await SampleJd.insertMany(
      DEFAULT_SAMPLE_JDS.map((jd) => ({
        ...jd,
        isActive: true,
        createdBy: adminUser._id,
      }))
    );
  }
}
